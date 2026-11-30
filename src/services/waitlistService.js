import { DomainError } from '../domain/errors.js';
import { WAITLIST_OFFER_MS } from '../domain/durations.js';
import { newId, newReference } from '../domain/ids.js';
import { systemClock } from '../lib/clock.js';

const MAX_QUANTITY = 10;

export { WAITLIST_OFFER_MS };

function fail(message, code = 'VALIDATION') {
  throw new DomainError(message, code);
}

function requireUserId(userId) {
  if (typeof userId !== 'string' || userId.trim() === '') {
    fail('A valid user identity is required.', 'UNAUTHENTICATED');
  }
  return userId.trim();
}

function validateQuantity(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
    fail(`Quantity must be an integer from 1 to ${MAX_QUANTITY}.`);
  }
}

export function createWaitlistService(repository, {
  clock = systemClock,
  offerDurationMs = WAITLIST_OFFER_MS,
} = {}) {
  if (!repository) throw new TypeError('A waitlist repository is required.');
  if (!Number.isSafeInteger(offerDurationMs) || offerDurationMs <= 0) {
    throw new TypeError('offerDurationMs must be a positive whole number of milliseconds.');
  }

  async function offerNext(tierId) {
    const now = clock.now();
    return repository.offerNextWaitlistEntry(
      tierId,
      now.toISOString(),
      new Date(now.getTime() + offerDurationMs).toISOString(),
    );
  }

  return {
    async join(userId, input) {
      const attendeeId = requireUserId(userId);
      if (input === null || typeof input !== 'object' || Array.isArray(input)) {
        fail('Waitlist input must be an object.');
      }
      if (typeof input.eventId !== 'string' || input.eventId.trim() === '') {
        fail('Event id must be a non-empty string.');
      }
      if (typeof input.tierId !== 'string' || input.tierId.trim() === '') {
        fail('Ticket tier id must be a non-empty string.');
      }
      validateQuantity(input.quantity);

      const event = await repository.findEventById(input.eventId);
      if (!event) fail('Event was not found.', 'NOT_FOUND');
      if (event.status !== 'published') {
        fail('You can only join a waitlist for a published event.', 'INVALID_STATE');
      }

      return repository.joinWaitlist({
        id: newId(),
        eventId: event.id,
        tierId: input.tierId,
        userId: attendeeId,
        quantity: input.quantity,
        status: 'waiting',
        createdAt: clock.now().toISOString(),
      });
    },

    async list(userId) {
      return repository.listWaitlistForUser(requireUserId(userId));
    },

    async accept(userId, entryId) {
      const attendeeId = requireUserId(userId);
      const entry = await repository.findWaitlistEntryById(entryId);
      if (!entry || entry.userId !== attendeeId) {
        fail('Waitlist offer was not found.', 'NOT_FOUND');
      }
      const tier = await repository.findTierForEvent(entry.eventId, entry.tierId);
      if (!tier) throw new Error('The waitlist ticket tier is missing.');

      let reference = newReference();
      while (await repository.findBookingByReference(reference)) {
        reference = newReference();
      }
      const now = clock.now();
      const booking = {
        id: newId(),
        reference,
        eventId: entry.eventId,
        tierId: entry.tierId,
        userId: attendeeId,
        quantity: entry.quantity,
        totalCents: tier.priceCents * entry.quantity,
        status: 'pending',
        createdAt: now.toISOString(),
      };
      if (!Number.isSafeInteger(booking.totalCents)) {
        fail('Booking total must be a safe whole number of cents.');
      }

      const result = await repository.acceptWaitlistOffer(
        entry.id,
        attendeeId,
        now.toISOString(),
        booking,
      );
      if (result.expired) {
        await offerNext(result.tierId);
        fail('This waitlist offer has expired.', 'OFFER_EXPIRED');
      }
      return result.booking;
    },

    async offerSeats(tierId) {
      return offerNext(tierId);
    },

    async expireOffers() {
      const now = clock.now().toISOString();
      const expired = await repository.expireWaitlistOffers(now);
      for (const tierId of new Set(expired.map(({ tierId: id }) => id))) {
        await offerNext(tierId);
      }
      return expired;
    },
  };
}
