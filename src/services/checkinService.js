import { DomainError } from '../domain/errors.js';
import { systemClock } from '../lib/clock.js';
import { verifyTicketToken } from '../lib/ticketToken.js';

function fail(message, code = 'VALIDATION') {
  throw new DomainError(message, code);
}

export function createCheckinService(repository, ticketTokenSecret, {
  clock = systemClock,
} = {}) {
  if (!repository || typeof repository.checkInBooking !== 'function') {
    throw new TypeError('A check-in repository is required.');
  }

  return {
    async checkIn(input) {
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        fail('Check-in input must be an object.');
      }
      if (typeof input.eventId !== 'string' || input.eventId.trim() === '') {
        fail('Event id must be a non-empty string.');
      }

      const { reference } = verifyTicketToken(input.ticketToken, ticketTokenSecret, {
        now: clock.now(),
      });
      const checkedInAt = clock.now().toISOString();
      const result = await repository.checkInBooking(reference, input.eventId, checkedInAt);

      if (result.outcome === 'wrong_event') {
        fail('This ticket is for a different event.', 'WRONG_EVENT');
      }
      if (result.outcome === 'already_checked_in') {
        fail(`This ticket was already checked in at ${result.checkedInAt}.`, 'ALREADY_CHECKED_IN');
      }
      if (result.outcome !== 'checked_in') {
        fail('This ticket is invalid or is not for a paid booking.', 'INVALID_TICKET');
      }
      return {
        status: 'checked_in',
        reference: result.reference,
        eventId: result.eventId,
        checkedInAt: result.checkedInAt,
      };
    },
  };
}
