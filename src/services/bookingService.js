import { assertTransition } from '../domain/bookingStateMachine.js';
import { BOOKING_HOLD_MS } from '../domain/durations.js';
import { DomainError } from '../domain/errors.js';
import { calculateRefund } from '../domain/refundPolicy.js';
import { newId, newReference } from '../domain/ids.js';
import { systemClock } from '../lib/clock.js';

const MAX_QUANTITY = 10;

function fail(message, code = 'VALIDATION') {
  throw new DomainError(message, code);
}

function requireUserId(userId) {
  if (typeof userId !== 'string' || userId.trim() === '') {
    fail('A valid user identity is required.', 'UNAUTHENTICATED');
  }
  return userId.trim();
}

function requireObject(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    fail(`${label} must be an object.`);
  }
}

function requireBookingOwner(booking, userId) {
  if (booking.userId !== userId) {
    fail('Booking was not found.', 'NOT_FOUND');
  }
}

function bookingOrFail(booking) {
  if (!booking) fail('Booking was not found.', 'NOT_FOUND');
  return booking;
}

export function createBookingService(repository, paymentGateway, {
  clock = systemClock,
  holdDurationMs = BOOKING_HOLD_MS,
  onSeatsFreed = async () => {},
} = {}) {
  if (!repository) throw new TypeError('A booking repository is required.');
  if (!paymentGateway || typeof paymentGateway.charge !== 'function') {
    throw new TypeError('A payment gateway with a charge method is required.');
  }
  if (!Number.isSafeInteger(holdDurationMs) || holdDurationMs <= 0) {
    throw new TypeError('holdDurationMs must be a positive whole number of milliseconds.');
  }
  const paymentInProgress = new Set();
  const cancellationInProgress = new Set();

  return {
    async book(userId, input) {
      const attendeeId = requireUserId(userId);
      requireObject(input, 'Booking input');
      if (typeof input.eventId !== 'string' || input.eventId.trim() === '') {
        fail('Event id must be a non-empty string.');
      }
      if (typeof input.tierId !== 'string' || input.tierId.trim() === '') {
        fail('Tier id must be a non-empty string.');
      }
      if (!Number.isSafeInteger(input.quantity) || input.quantity < 1 || input.quantity > MAX_QUANTITY) {
        fail(`Quantity must be an integer from 1 to ${MAX_QUANTITY}.`);
      }

      const event = await repository.findEventById(input.eventId);
      if (!event) fail(`Event "${input.eventId}" was not found.`, 'NOT_FOUND');
      if (event.status !== 'published') {
        fail('Tickets can only be booked for published events.', 'INVALID_STATE');
      }
      const tier = await repository.findTierForEvent(event.id, input.tierId);
      if (!tier) fail(`Ticket tier "${input.tierId}" was not found for this event.`, 'NOT_FOUND');

      const totalCents = tier.priceCents * input.quantity;
      if (!Number.isSafeInteger(totalCents)) {
        fail('Booking total must be a safe whole number of cents.');
      }

      let reference = newReference();
      while (await repository.findBookingByReference(reference)) {
        reference = newReference();
      }
      const booking = {
        id: newId(),
        reference,
        eventId: event.id,
        tierId: tier.id,
        userId: attendeeId,
        quantity: input.quantity,
        totalCents,
        status: 'pending',
        createdAt: clock.now().toISOString(),
      };

      const reservedBooking = await repository.reserveAndSaveBooking(
        tier.id,
        input.quantity,
        booking,
      );
      if (!reservedBooking) {
        fail(`Tickets are no longer available in "${tier.name}".`, 'SOLD_OUT');
      }
      return reservedBooking;
    },

    async getBooking(userId, reference) {
      const attendeeId = requireUserId(userId);
      const booking = bookingOrFail(await repository.findBookingByReference(reference));
      requireBookingOwner(booking, attendeeId);
      return booking;
    },

    async listBookings(userId) {
      const attendeeId = requireUserId(userId);
      return repository.listBookingsForUser(attendeeId);
    },

    async pay(userId, reference, input = {}) {
      const attendeeId = requireUserId(userId);
      const booking = bookingOrFail(await repository.findBookingByReference(reference));
      requireBookingOwner(booking, attendeeId);
      if (booking.expiredAt) {
        fail('This booking hold has expired.', 'BOOKING_EXPIRED');
      }
      const now = clock.now();
      if (
        booking.status === 'pending' &&
        Number.isFinite(Date.parse(booking.createdAt)) &&
        Date.parse(booking.createdAt) + holdDurationMs <= now.getTime()
      ) {
        const expired = await repository.cancelBookingAndRelease(booking.reference, {
          expectedStatus: 'pending',
          status: 'cancelled',
          expiredAt: now.toISOString(),
        });
        if (expired) await onSeatsFreed(booking.tierId);
        fail('This booking hold has expired.', 'BOOKING_EXPIRED');
      }
      assertTransition(booking.status, 'paid');
      if (input !== undefined) requireObject(input, 'Payment input');
      if (input?.decline !== undefined && typeof input.decline !== 'boolean') {
        fail('decline must be a boolean.');
      }
      if (paymentInProgress.has(booking.reference)) {
        fail('A payment is already in progress for this booking.', 'INVALID_TRANSITION');
      }
      paymentInProgress.add(booking.reference);
      try {
        const result = await paymentGateway.charge({
          decline: input?.decline === true,
          reference: booking.reference,
        });
        if (result?.status === 'declined') {
          fail('The mock payment was declined.', 'PAYMENT_DECLINED');
        }
        if (result?.status !== 'succeeded') {
          throw new Error('The payment gateway returned an invalid result.');
        }

        booking.status = 'paid';
        if (result.reference) booking.paymentReference = result.reference;
        const paid = await repository.saveBookingIfStatus(booking, 'pending');
        if (paid) return paid;
        const current = await repository.findBookingByReference(booking.reference);
        if (current?.status === 'paid') {
          fail('Booking cannot be paid in its current state.', 'INVALID_TRANSITION');
        }
        if (typeof paymentGateway.refund !== 'function') {
          throw new Error('Payment completed after the booking changed state, and the gateway cannot reverse it.');
        }
        const refund = await paymentGateway.refund({
          reference: booking.reference,
          amountCents: booking.totalCents,
        });
        if (refund?.status !== 'succeeded') {
          throw new Error('Payment completed after the booking changed state and could not be reversed.');
        }
        if (current?.expiredAt) fail('This booking hold has expired.', 'BOOKING_EXPIRED');
        fail('Booking cannot be paid in its current state.', 'INVALID_TRANSITION');
      } finally {
        paymentInProgress.delete(booking.reference);
      }
    },

    async quoteCancellation(userId, reference) {
      const attendeeId = requireUserId(userId);
      const booking = bookingOrFail(await repository.findBookingByReference(reference));
      requireBookingOwner(booking, attendeeId);
      if (booking.status !== 'paid') {
        fail('Only paid bookings can receive a cancellation refund quote.', 'INVALID_STATE');
      }
      const event = await repository.findEventById(booking.eventId);
      if (!event) throw new Error('The booking event is missing.');
      return {
        reference: booking.reference,
        amountCents: calculateRefund({
          amountCents: booking.totalCents,
          startsAt: event.date,
          now: clock.now(),
        }),
      };
    },

    async cancel(userId, reference) {
      const attendeeId = requireUserId(userId);
      const booking = bookingOrFail(await repository.findBookingByReference(reference));
      requireBookingOwner(booking, attendeeId);
      if (cancellationInProgress.has(booking.reference)) {
        fail('Cancellation is already in progress for this booking.', 'INVALID_TRANSITION');
      }
      cancellationInProgress.add(booking.reference);
      try {
        const paid = booking.status === 'paid';

        let refundAmountCents = 0;
        let refundReference = null;
        const now = clock.now().toISOString();
        if (paid) {
          const event = await repository.findEventById(booking.eventId);
          if (!event) throw new Error('The booking event is missing.');
          refundAmountCents = calculateRefund({
            amountCents: booking.totalCents,
            startsAt: event.date,
            now,
          });
          assertTransition(booking.status, refundAmountCents > 0 ? 'refunded' : 'cancelled');
          if (typeof paymentGateway.refund !== 'function') {
            throw new TypeError('The payment gateway does not support refunds.');
          }
          const result = await paymentGateway.refund({
            reference: booking.reference,
            amountCents: refundAmountCents,
          });
          if (result?.status !== 'succeeded') {
            throw new Error('The payment gateway did not confirm the refund.');
          }
          refundReference = result.reference ?? null;
        } else {
          assertTransition(booking.status, 'cancelled');
        }

        const cancelled = await repository.cancelBookingAndRelease(booking.reference, {
          expectedStatus: booking.status,
          status: paid && refundAmountCents > 0 ? 'refunded' : 'cancelled',
          refundAmountCents: paid ? refundAmountCents : null,
          refundReference,
          refundedAt: paid ? now : null,
        });
        if (!cancelled) {
          fail('Booking cannot be cancelled in its current state.', 'INVALID_TRANSITION');
        }
        await onSeatsFreed(booking.tierId);
        return cancelled;
      } finally {
        cancellationInProgress.delete(booking.reference);
      }
    },
  };
}
