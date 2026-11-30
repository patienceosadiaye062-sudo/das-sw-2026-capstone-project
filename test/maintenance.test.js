import test from 'node:test';
import assert from 'node:assert/strict';
import { createMaintenanceJob } from '../src/jobs/maintenance.js';
import { createClock } from '../src/lib/clock.js';
import { createMockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { MemoryRepository } from '../src/repositories/memory.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';
import { createWaitlistService } from '../src/services/waitlistService.js';

test('maintenance expires unpaid holds once, releases seats, and leaves paid bookings intact', async () => {
  let time = new Date('2027-01-01T00:00:00.000Z');
  const clock = createClock(() => time);
  const repository = new MemoryRepository();
  const eventService = createEventService(repository);
  const event = await eventService.createEvent('organizer-1', {
    title: 'Expiry Test',
    city: 'Lagos',
    venue: 'Test Hall',
    date: '2027-02-01T00:00:00.000Z',
  });
  const tier = await eventService.addTier('organizer-1', event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 2,
  });
  await eventService.publishEvent('organizer-1', event.id);
  const waitlistService = createWaitlistService(repository, { clock });
  const bookingService = createBookingService(repository, createMockPaymentGateway(), {
    clock,
    onSeatsFreed: waitlistService.offerSeats,
  });
  const pending = await bookingService.book('attendee-pending', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  const paid = await bookingService.book('attendee-paid', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  await bookingService.pay('attendee-paid', paid.reference);
  const waiter = await waitlistService.join('attendee-waiting', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  const job = createMaintenanceJob({ repository, waitlistService, clock });

  time = new Date('2027-01-01T00:10:00.000Z');
  assert.deepEqual(await job.run(), { offersExpired: 0, bookingsExpired: 1 });
  assert.equal((await repository.findBookingByReference(pending.reference)).expiredAt, time.toISOString());
  assert.equal((await repository.findBookingByReference(paid.reference)).status, 'paid');
  assert.equal((await waitlistService.list('attendee-waiting')).find(({ id }) => id === waiter.id).status, 'offered');
  await assert.rejects(
    bookingService.pay('attendee-pending', pending.reference),
    { code: 'BOOKING_EXPIRED' },
  );

  assert.deepEqual(await job.run(), { offersExpired: 0, bookingsExpired: 0 });
  assert.equal((await repository.findTierById(tier.id)).remaining, 0);
});

test('maintenance expires an offer and passes it to the next attendee', async () => {
  let time = new Date('2027-01-01T00:00:00.000Z');
  const clock = createClock(() => time);
  const repository = new MemoryRepository();
  const eventService = createEventService(repository);
  const event = await eventService.createEvent('organizer-1', {
    title: 'Offer Expiry Test',
    city: 'Lagos',
    venue: 'Test Hall',
    date: '2027-02-01T00:00:00.000Z',
  });
  const tier = await eventService.addTier('organizer-1', event.id, {
    name: 'General',
    priceCents: 2500,
    capacity: 1,
  });
  await eventService.publishEvent('organizer-1', event.id);
  const waitlistService = createWaitlistService(repository, { clock });
  const bookingService = createBookingService(repository, createMockPaymentGateway(), {
    clock,
    onSeatsFreed: waitlistService.offerSeats,
  });
  await bookingService.book('holder', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  const first = await waitlistService.join('attendee-a', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  await waitlistService.join('attendee-b', {
    eventId: event.id,
    tierId: tier.id,
    quantity: 1,
  });
  await bookingService.cancel('holder', (await repository.listBookingsForUser('holder'))[0].reference);
  const job = createMaintenanceJob({ repository, waitlistService, clock });

  time = new Date('2027-01-01T00:10:00.000Z');
  assert.deepEqual(await job.run(), { offersExpired: 1, bookingsExpired: 0 });
  assert.equal((await waitlistService.list('attendee-a')).find(({ id }) => id === first.id).status, 'expired');
  assert.equal((await waitlistService.list('attendee-b'))[0].status, 'offered');
  assert.equal((await repository.findTierById(tier.id)).remaining, 0);
});
