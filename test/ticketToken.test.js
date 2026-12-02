import test from 'node:test';
import assert from 'node:assert/strict';
import { signTicketToken, verifyTicketToken } from '../src/lib/ticketToken.js';

const SECRET = 'a-ticket-signing-secret-that-is-different-and-long';
const NOW = new Date('2029-01-01T00:00:00.000Z');

test('ticket tokens sign only the booking reference and issued-at time', () => {
  const token = signTicketToken('ABCD-2345', SECRET, { now: NOW });
  const [encodedPayload] = token.split('.');
  const payload = JSON.parse(Buffer.from(encodedPayload, 'base64url').toString('utf8'));

  assert.deepEqual(payload, {
    reference: 'ABCD-2345',
    issuedAt: Math.floor(NOW.getTime() / 1000),
  });
  assert.deepEqual(verifyTicketToken(token, SECRET, { now: NOW }), payload);
});

test('ticket tokens reject edits, malformed payloads, future times and other secrets', () => {
  const token = signTicketToken('ABCD-2345', SECRET, { now: NOW });
  const [payload, signature] = token.split('.');
  const editedPayload = Buffer.from(JSON.stringify({
    reference: 'WXYZ-9876',
    issuedAt: Math.floor(NOW.getTime() / 1000),
  })).toString('base64url');

  assert.throws(() => verifyTicketToken(`${editedPayload}.${signature}`, SECRET, { now: NOW }), {
    code: 'INVALID_TICKET',
  });
  assert.throws(() => verifyTicketToken(token, `${SECRET}-wrong`, { now: NOW }), {
    code: 'INVALID_TICKET',
  });

  const futureToken = signTicketToken('ABCD-2345', SECRET, {
    now: new Date(NOW.getTime() + 1000),
  });
  assert.throws(() => verifyTicketToken(futureToken, SECRET, { now: NOW }), {
    code: 'INVALID_TICKET',
  });

  const extraField = Buffer.from(JSON.stringify({
    reference: 'ABCD-2345',
    issuedAt: Math.floor(NOW.getTime() / 1000),
    email: 'person@example.test',
  })).toString('base64url');
  assert.throws(() => verifyTicketToken(
    `${extraField}.${signature}`,
    SECRET,
    { now: NOW },
  ), { code: 'INVALID_TICKET' });
});
