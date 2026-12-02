import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../src/http/app.js';
import { createClock } from '../src/lib/clock.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { signToken } from '../src/lib/token.js';
import { SQLiteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';

const LOGIN_SECRET = 'test-login-secret-that-is-long-enough-123';
const TICKET_SECRET = 'test-ticket-secret-that-is-long-enough-456';
const NOW = new Date('2029-01-01T00:00:00.000Z');

async function setup(t, rateLimits) {
  const repository = new SQLiteRepository({ databasePath: ':memory:' });
  const clock = createClock(() => NOW);
  const users = {
    organizer: { id: 'organizer-1', email: 'organizer@example.test', role: 'organizer' },
    attendee: { id: 'attendee-1', email: 'attendee@example.test', role: 'attendee' },
    staff: { id: 'staff-1', email: 'staff@example.test', role: 'staff' },
  };
  for (const user of Object.values(users)) {
    await repository.saveUser({ ...user, passwordHash: 'test-hash' });
  }
  const tokens = Object.fromEntries(Object.entries(users).map(([role, user]) => (
    [role, signToken(user, LOGIN_SECRET, { now: NOW.getTime() })]
  )));
  const eventService = createEventService(repository);
  const event = await eventService.createEvent(users.organizer.id, {
    title: 'Check-in Test',
    city: 'Lagos',
    venue: 'Test Hall',
    date: '2030-01-01T12:00:00.000Z',
  });
  const tier = await eventService.addTier(users.organizer.id, event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 3,
  });
  await eventService.publishEvent(users.organizer.id, event.id);
  const bookingService = createBookingService(repository, createMockPaymentGateway(), { clock });
  const server = createApp({
    repository,
    tokenSecret: LOGIN_SECRET,
    ticketTokenSecret: TICKET_SECRET,
    clock,
    rateLimits,
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => repository.close());
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return {
    baseUrl: `http://127.0.0.1:${server.address().port}`,
    bookingService,
    event,
    eventService,
    repository,
    tier,
    tokens,
  };
}

async function request(baseUrl, path, { token, method = 'GET', body } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { response, body: await response.json() };
}

async function createPaidTicket(state) {
  const booking = await state.bookingService.book('attendee-1', {
    eventId: state.event.id,
    tierId: state.tier.id,
    quantity: 1,
  });
  await state.bookingService.pay('attendee-1', booking.reference);
  const issued = await request(
    state.baseUrl,
    `/api/bookings/${booking.reference}/ticket-token`,
    { token: state.tokens.attendee },
  );
  assert.equal(issued.response.status, 200);
  return { booking, ticketToken: issued.body.ticketToken };
}

async function scan(state, ticketToken, eventId = state.event.id, token = state.tokens.staff) {
  return request(state.baseUrl, '/api/checkin', {
    method: 'POST',
    token,
    body: { ticketToken, eventId },
  });
}

test('ticket token is owner-only and check-in is staff-only', async (t) => {
  const state = await setup(t);
  const { booking, ticketToken } = await createPaidTicket(state);
  const deniedIssue = await request(
    state.baseUrl,
    `/api/bookings/${booking.reference}/ticket-token`,
    { token: state.tokens.organizer },
  );
  assert.equal(deniedIssue.response.status, 403);

  const deniedScan = await scan(state, ticketToken, state.event.id, state.tokens.attendee);
  assert.equal(deniedScan.response.status, 403);
  assert.equal(deniedScan.body.error.code, 'FORBIDDEN');
  assert.equal((await state.repository.findBookingByReference(booking.reference)).status, 'paid');
});

test('forged ticket codes and tickets for another event are rejected', async (t) => {
  const state = await setup(t);
  const { ticketToken } = await createPaidTicket(state);
  const [, signature] = ticketToken.split('.');
  const forgedPayload = Buffer.from(JSON.stringify({
    reference: 'MADE-UP-REFERENCE',
    issuedAt: Math.floor(NOW.getTime() / 1000),
  })).toString('base64url');
  const forged = await scan(state, `${forgedPayload}.${signature}`);
  assert.equal(forged.response.status, 400);
  assert.equal(forged.body.error.code, 'INVALID_TICKET');

  const otherEvent = await state.eventService.createEvent('organizer-1', {
    title: 'Another Event',
    city: 'Abuja',
    venue: 'Another Hall',
    date: '2030-02-01T12:00:00.000Z',
  });
  await state.eventService.addTier('organizer-1', otherEvent.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 1,
  });
  await state.eventService.publishEvent('organizer-1', otherEvent.id);
  const wrongEvent = await scan(state, ticketToken, otherEvent.id);
  assert.equal(wrongEvent.response.status, 409);
  assert.equal(wrongEvent.body.error.code, 'WRONG_EVENT');
});

test('cancelled bookings cannot be checked in', async (t) => {
  const state = await setup(t);
  const { booking, ticketToken } = await createPaidTicket(state);
  await state.bookingService.cancel('attendee-1', booking.reference);

  const result = await scan(state, ticketToken);
  assert.equal(result.response.status, 400);
  assert.equal(result.body.error.code, 'INVALID_TICKET');
});

test('repeated scans are rejected and show the first check-in time', async (t) => {
  const state = await setup(t);
  const { booking, ticketToken } = await createPaidTicket(state);
  const first = await scan(state, ticketToken);
  const repeated = await scan(state, ticketToken);

  assert.equal(first.response.status, 200);
  assert.equal(first.body.status, 'checked_in');
  assert.equal(first.body.reference, booking.reference);
  assert.equal(first.body.checkedInAt, NOW.toISOString());
  assert.equal(repeated.response.status, 409);
  assert.equal(repeated.body.error.code, 'ALREADY_CHECKED_IN');
  assert.match(repeated.body.error.message, new RegExp(NOW.toISOString()));
});

test('simultaneous scans admit exactly one staff request', async (t) => {
  const state = await setup(t);
  const { ticketToken } = await createPaidTicket(state);
  const results = await Promise.all([
    scan(state, ticketToken),
    scan(state, ticketToken),
  ]);
  const statuses = results.map(({ response }) => response.status).sort();

  assert.deepEqual(statuses, [200, 409]);
  assert.equal(results.filter(({ body }) => body.error?.code === 'ALREADY_CHECKED_IN').length, 1);
});

test('security headers are present and login and check-in attempts are rate limited', async (t) => {
  const state = await setup(t, {
    login: { limit: 1, windowMs: 60_000 },
    checkin: { limit: 1, windowMs: 60_000 },
  });
  const health = await fetch(`${state.baseUrl}/health`);
  assert.match(health.headers.get('content-security-policy'), /script-src 'self'/);
  assert.equal(health.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(health.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');

  const loginBody = { email: 'no-user@example.test', password: 'wrong-password' };
  const firstLogin = await request(state.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: loginBody,
  });
  const limitedLogin = await request(state.baseUrl, '/api/auth/login', {
    method: 'POST',
    body: loginBody,
  });
  assert.equal(firstLogin.response.status, 401);
  assert.equal(limitedLogin.response.status, 429);
  assert.ok(Number(limitedLogin.response.headers.get('retry-after')) >= 1);

  const firstCheckin = await scan(state, 'not-a-ticket');
  const limitedCheckin = await scan(state, 'not-a-ticket');
  assert.equal(firstCheckin.response.status, 400);
  assert.equal(limitedCheckin.response.status, 429);
});
