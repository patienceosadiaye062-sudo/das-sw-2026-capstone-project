import test from 'node:test';
import assert from 'node:assert/strict';
import { SQLiteRepository } from '../src/repositories/sqlite.js';
import { createEventService } from '../src/services/eventService.js';
import { ensureSampleEvents } from '../src/services/sampleEvents.js';

test('sample events are available alongside existing events and are not duplicated', async (t) => {
  const repository = new SQLiteRepository({ databasePath: ':memory:' });
  t.after(() => repository.close());
  const eventService = createEventService(repository);
  const existing = await eventService.createEvent('organizer-existing', {
    title: 'My Event',
    city: 'Lagos',
    venue: 'My Venue',
    date: '2027-05-01T10:00:00Z',
  });

  assert.equal(await ensureSampleEvents(repository), 3);

  const publishedEvents = await eventService.searchPublishedEvents({}, 'date');
  assert.deepEqual(
    publishedEvents.map(({ title }) => title),
    ['Lagos Tech Meetup', 'Abuja Design Forum', 'Port Harcourt Book Fair'],
  );
  assert.equal((await repository.findEventById(existing.id)).title, 'My Event');
  assert.equal(await ensureSampleEvents(repository), 0);
  assert.equal((await repository.listEvents()).length, 4);
});
