import { DomainError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function timestamp(value, label) {
  const date = value instanceof Date ? value : new Date(value);
  const result = date.getTime();
  if (!Number.isFinite(result)) {
    throw new DomainError(`${label} must be a valid date.`, 'VALIDATION');
  }
  return result;
}

export function calculateRefund({ amountCents, startsAt, now }) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new DomainError('Refund amount must be a non-negative whole number of cents.', 'VALIDATION');
  }

  const startTime = timestamp(startsAt, 'Event start');
  const currentTime = timestamp(now, 'Current time');
  const timeUntilStart = startTime - currentTime;
  if (timeUntilStart <= 0) {
    throw new DomainError('An event that has started cannot be cancelled for a refund.', 'EVENT_STARTED');
  }
  if (timeUntilStart >= 7 * DAY_MS) return amountCents;
  if (timeUntilStart >= 2 * DAY_MS) return Math.floor(amountCents / 2);
  return 0;
}
