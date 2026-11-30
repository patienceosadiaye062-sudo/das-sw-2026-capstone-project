import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateRefund } from '../src/domain/refundPolicy.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const now = new Date('2027-01-01T00:00:00.000Z');

function refundAfter(milliseconds, amountCents = 1001) {
  return calculateRefund({
    amountCents,
    startsAt: new Date(now.getTime() + milliseconds),
    now,
  });
}

test('refund policy pays 100% at seven days and 50% at exactly two days', () => {
  assert.equal(refundAfter(7 * DAY_MS), 1001);
  assert.equal(refundAfter(2 * DAY_MS), 500);
});

test('refund policy crosses to 50% below seven days and 0% below two days', () => {
  assert.equal(refundAfter(6 * DAY_MS + 23 * 60 * 60 * 1000), 500);
  assert.equal(refundAfter(2 * DAY_MS - 60 * 60 * 1000), 0);
});

test('refund policy rejects started events and invalid money values', () => {
  assert.throws(() => calculateRefund({
    amountCents: 500,
    startsAt: now,
    now,
  }), { code: 'EVENT_STARTED' });
  assert.throws(() => calculateRefund({
    amountCents: 1.5,
    startsAt: new Date(now.getTime() + DAY_MS),
    now,
  }), { code: 'VALIDATION' });
});
