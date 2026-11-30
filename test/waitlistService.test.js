import test from 'node:test';
import assert from 'node:assert/strict';
import { MemoryRepository } from '../src/repositories/memory.js';
import { createClock } from '../src/lib/clock.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';

async function setup(t) {
  let time = new Date('2027-01-01T00:00:00.000Z');
  const clock = createClock(() => time);
  const repository = new MemoryRepository();
  const eventService = createEventService(repository);
  const waitlistService = createWaitlistService(repository, {
    clock,
    offerDurationMs: 10 * 60 * 1000,
  });
  const bookingService = createBookingService(repository, createMockPaymentGateway(), {
    clock,
    onSeatsFreed: waitlistService.offerSeats,
  });
  const event = await eventService.createEvent('organizer-1', {
    title: 'Waitlist Event',
    city: 'Lagos',
    venue: 'Test Hall',
    date: '2027-01-20T00:00:00.000Z',
  });
  const tier = await eventService.addTier('organizer-1', event.id, {
    name: 'General',
    priceCents: 2501,
    capacity: 1,
  });
  const availableTier = await eventService.addTier('organizer-1', event.id, {
    name: 'Balcony',
    priceCents: 5000,
    capacity: 2,
  });
  await eventService.publishEvent('organizer-1', event.id);
  const heldBooking = await bookingService.book('holder', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  return {
    clock,
    setTime(value) { time = new Date(value); },
    repository,
    event,
    tier,
    availableTier,
    waitlistService,
    bookingService,
    heldBooking,
  };
}

test('waitlist accepts only sold-out tiers and prevents duplicate active entries', async (t) => {
  const state = await setup(t);
  await assert.rejects(
    state.waitlistService.join('attendee-a', {
      eventId: state.event.id,
      tierId: state.availableTier.id,
      quantity: 1,
    }),
    { code: 'NOT_SOLD_OUT' },
  );
  const first = await state.waitlistService.join('attendee-a', {
    eventId: state.event.id,
    tierId: state.tier.id,
    quantity: 1,
  });
  assert.equal(first.status, 'waiting');
  await assert.rejects(
    state.waitlistService.join('attendee-a', {
      eventId: state.event.id,
      tierId: state.tier.id,
      quantity: 1,
    }),
    { code: 'ALREADY_ON_WAITLIST' },
  );

  await state.bookingService.cancel('holder', state.heldBooking.reference);
  const [entry] = await state.waitlistService.list('attendee-a');
  assert.equal(entry.status, 'offered');
  assert.equal((await state.repository.findTierById(state.tier.id)).remaining, 0);
});

test('expired offers release the held seat and pass it to the next attendee in order', async (t) => {
  const state = await setup(t);
  const first = await state.waitlistService.join('attendee-a', {
    eventId: state.event.id,
    tierId: state.tier.id,
    quantity: 1,
  });
  await state.waitlistService.join('attendee-b', {
    eventId: state.event.id,
    tierId: state.tier.id,
    quantity: 1,
  });
  await state.bookingService.cancel('holder', state.heldBooking.reference);
  assert.equal((await state.waitlistService.list('attendee-a'))[0].status, 'offered');

  state.setTime('2027-01-01T00:10:00.000Z');
  await state.waitlistService.expireOffers();
  assert.equal((await state.waitlistService.list('attendee-a'))[0].status, 'expired');
  assert.equal((await state.waitlistService.list('attendee-b'))[0].status, 'offered');
  assert.equal((await state.repository.findTierById(state.tier.id)).remaining, 0);

  await assert.rejects(state.waitlistService.accept('attendee-a', first.id), {
    code: 'INVALID_STATE',
  });
});

test('accepting an expired offer reports OFFER_EXPIRED and immediately offers the next seat', async (t) => {
  const state = await setup(t);
  const first = await state.waitlistService.join('attendee-a', {
    eventId: state.event.id,
    tierId: state.tier.id,
    quantity: 1,
  });
  await state.waitlistService.join('attendee-b', {
    eventId: state.event.id,
    tierId: state.tier.id,
    quantity: 1,
  });
  await state.bookingService.cancel('holder', state.heldBooking.reference);
  state.setTime('2027-01-01T00:10:00.000Z');

  await assert.rejects(state.waitlistService.accept('attendee-a', first.id), {
    code: 'OFFER_EXPIRED',
  });
  assert.equal((await state.waitlistService.list('attendee-b'))[0].status, 'offered');
});
