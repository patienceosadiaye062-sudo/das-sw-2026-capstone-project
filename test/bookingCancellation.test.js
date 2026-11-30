import test from 'node:test';
import assert from 'node:assert/strict';
import { createClock } from '../src/lib/clock.js';
import { MemoryRepository } from '../src/repositories/memory.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';

async function setup({ eventDate, amountCents = 2501 }) {
  const now = new Date('2027-01-01T00:00:00.000Z');
  const repository = new MemoryRepository();
  const eventService = createEventService(repository);
  const event = await eventService.createEvent('organizer-1', {
    title: 'Cancellation Test',
    city: 'Lagos',
    venue: 'Test Hall',
    date: eventDate,
  });
  const tier = await eventService.addTier('organizer-1', event.id, {
    name: 'General',
    priceCents: amountCents,
    capacity: 1,
  });
  await eventService.publishEvent('organizer-1', event.id);
  let refundCalls = 0;
  const paymentGateway = {
    async charge() {
      return { status: 'succeeded' };
    },
    async refund({ amountCents: refundedCents }) {
      refundCalls += 1;
      return { status: 'succeeded', reference: `refund-${refundedCents}` };
    },
  };
  const bookingService = createBookingService(repository, paymentGateway, {
    clock: createClock(() => now),
  });
  const booking = await bookingService.book('attendee-1', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  await bookingService.pay('attendee-1', booking.reference);
  return {
    bookingService,
    repository,
    booking,
    tier,
    refundCalls: () => refundCalls,
  };
}

test('paid cancellation previews and applies the exact half refund once', async () => {
  const state = await setup({ eventDate: '2027-01-04T00:00:00.000Z' });
  assert.deepEqual(await state.bookingService.quoteCancellation('attendee-1', state.booking.reference), {
    reference: state.booking.reference,
    amountCents: 1250,
  });

  const cancelled = await state.bookingService.cancel('attendee-1', state.booking.reference);
  assert.equal(cancelled.status, 'refunded');
  assert.equal(cancelled.refundAmountCents, 1250);
  assert.equal((await state.repository.findTierById(state.tier.id)).remaining, 1);
  await assert.rejects(
    state.bookingService.cancel('attendee-1', state.booking.reference),
    { code: 'INVALID_TRANSITION' },
  );
  assert.equal(state.refundCalls(), 1);
});

test('cancellation within two days gives no refund but still releases seats', async () => {
  const state = await setup({ eventDate: '2027-01-02T00:00:00.000Z' });
  const cancelled = await state.bookingService.cancel('attendee-1', state.booking.reference);

  assert.equal(cancelled.status, 'cancelled');
  assert.equal(cancelled.refundAmountCents, 0);
  assert.equal((await state.repository.findTierById(state.tier.id)).remaining, 1);
  assert.equal(state.refundCalls(), 1);
});

test('concurrent cancellation releases inventory and refunds only once', async () => {
  const state = await setup({ eventDate: '2027-01-20T00:00:00.000Z' });
  const results = await Promise.allSettled([
    state.bookingService.cancel('attendee-1', state.booking.reference),
    state.bookingService.cancel('attendee-1', state.booking.reference),
  ]);
  assert.equal(results.filter(({ status }) => status === 'fulfilled').length, 1);
  assert.equal(results.filter(({ status }) => status === 'rejected').length, 1);
  assert.equal((await state.repository.findTierById(state.tier.id)).remaining, 1);
  assert.equal(state.refundCalls(), 1);
});

test('a concurrent second payment cannot charge the same pending booking twice', async () => {
  const repository = new MemoryRepository();
  const eventService = createEventService(repository);
  const event = await eventService.createEvent('organizer-1', {
    title: 'Concurrent Payment Test',
    city: 'Lagos',
    venue: 'Test Hall',
    date: '2027-01-20T00:00:00.000Z',
  });
  const tier = await eventService.addTier('organizer-1', event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 1,
  });
  await eventService.publishEvent('organizer-1', event.id);
  let releaseCharge;
  let chargeStarted;
  const started = new Promise((resolve) => { chargeStarted = resolve; });
  const chargeGate = new Promise((resolve) => { releaseCharge = resolve; });
  let chargeCount = 0;
  const paymentGateway = {
    async charge() {
      chargeCount += 1;
      chargeStarted();
      await chargeGate;
      return { status: 'succeeded', reference: 'payment-1' };
    },
  };
  const bookingService = createBookingService(repository, paymentGateway, {
    clock: createClock(() => new Date('2027-01-01T00:00:00.000Z')),
  });
  const booking = await bookingService.book('attendee-1', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });

  const firstPayment = bookingService.pay('attendee-1', booking.reference);
  await started;
  await assert.rejects(
    bookingService.pay('attendee-1', booking.reference),
    { code: 'INVALID_TRANSITION' },
  );
  releaseCharge();
  assert.equal((await firstPayment).status, 'paid');
  assert.equal(chargeCount, 1);
});
