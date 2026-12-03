import test from 'node:test';
import assert from 'node:assert/strict';
import { SQLiteRepository } from '../src/repositories/sqlite.js';
import { createEventService } from '../src/services/eventService.js';
import { ensureSampleEvents } from '../src/services/sampleEvents.js';

test('985 sample events are available alongside existing events and are not duplicated', async (t) => {
  const repository = new SQLiteRepository({ databasePath: ':memory:' });
  t.after(() => repository.close());
  const eventService = createEventService(repository);
  const existing = await eventService.createEvent('organizer-existing', {
    title: 'My Event',
    city: 'Lagos',
    venue: 'My Venue',
    date: '2027-05-01T10:00:00Z',
  });

  assert.equal(await ensureSampleEvents(repository), 985);

  const publishedEvents = await eventService.searchPublishedEvents({}, 'date');
  assert.equal(publishedEvents.length, 985);
  assert.equal(new Set(publishedEvents.map(({ id }) => id)).size, 985);
  assert.ok(publishedEvents.some(({ title }) => title === 'Lagos Tech Meetup'));
  assert.ok(publishedEvents.some(({ title }) => title === 'Enugu Tech Meetup 0985'));
  assert.ok(publishedEvents.some(({ title }) => title.includes('Comedy Night')));
  const remainingSeats = new Map(
    publishedEvents.map(({ title, tiers }) => [title, tiers[0].remaining]),
  );
  assert.deepEqual(
    [
      remainingSeats.get('Enugu Art Exhibition 0005'),
      remainingSeats.get('Lagos Startup Showcase 0006'),
      remainingSeats.get('Abuja Comedy Night 0007'),
      remainingSeats.get('Port Harcourt Book Fair 0008'),
    ],
    [5, 6, 3, 2],
  );
  assert.equal(remainingSeats.get('Ibadan Film Screening 0009'), 0);
  assert.equal((await repository.findEventById(existing.id)).title, 'My Event');

  const lowStockEvent = publishedEvents.find(({ title }) => title === 'Enugu Art Exhibition 0005');
  const lowStockTier = lowStockEvent.tiers[0];
  await repository.saveTier({ ...lowStockTier, sold: lowStockTier.capacity - 1 });
  const legacySeed = (await repository.listEvents())
    .find(({ organizerId }) => organizerId === 'seed-organizer-985');
  await repository.saveEvent({ ...legacySeed, title: 'Community Experience 0985' });
  assert.equal(await ensureSampleEvents(repository), 0);
  assert.equal((await repository.findEventById(legacySeed.id)).title, 'Enugu Tech Meetup 0985');
  assert.equal(
    (await repository.listTiersForEvent(lowStockEvent.id))[0].remaining,
    1,
  );
  assert.equal((await repository.listEvents()).length, 986);
});
