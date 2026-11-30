import { createEventService } from './eventService.js';

const SAMPLE_EVENTS = [
  {
    title: 'Lagos Tech Meetup',
    city: 'Lagos',
    venue: 'Civic Centre',
    date: '2027-02-14T17:00:00Z',
    tier: { name: 'General', priceCents: 250000, capacity: 100 },
  },
  {
    title: 'Abuja Design Forum',
    city: 'Abuja',
    venue: 'Thought Pyramid Art Centre',
    date: '2027-03-08T10:00:00Z',
    tier: { name: 'Standard', priceCents: 400000, capacity: 75 },
  },
  {
    title: 'Port Harcourt Book Fair',
    city: 'Port Harcourt',
    venue: 'The Atrium',
    date: '2027-04-19T11:00:00Z',
    tier: { name: 'Entry', priceCents: 150000, capacity: 120 },
  },
];

export async function ensureSampleEvents(repository) {
  if (!repository || typeof repository.listEvents !== 'function') {
    throw new TypeError('An event repository is required.');
  }

  const eventService = createEventService(repository);
  const existingEvents = await repository.listEvents();
  let added = 0;

  for (const [index, sample] of SAMPLE_EVENTS.entries()) {
    const organizerId = `seed-organizer-${index + 1}`;
    const existing = existingEvents.find((event) => (
      event.organizerId === organizerId && event.title === sample.title
    ));
    let event;

    if (existing) {
      event = await eventService.getEvent(organizerId, existing.id);
    } else {
      const { tier, ...eventInput } = sample;
      event = await eventService.createEvent(organizerId, eventInput);
      added += 1;
    }

    if (!event.tiers.some(({ name }) => name === sample.tier.name)) {
      await eventService.addTier(organizerId, event.id, sample.tier);
    }
    if (event.status !== 'published') {
      await eventService.publishEvent(organizerId, event.id);
    }
  }

  return added;
}
