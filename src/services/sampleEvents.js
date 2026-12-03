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

const CITIES = [
  { city: 'Lagos', venues: ['Freedom Park', 'Terra Kulture', 'Landmark Centre'] },
  { city: 'Abuja', venues: ['Millennium Park', 'Thought Pyramid', 'Eagle Square'] },
  { city: 'Port Harcourt', venues: ['The Atrium', 'Civic Centre', 'Pleasure Park'] },
  { city: 'Ibadan', venues: ['Cocoa House', 'The Palms', 'Agodi Gardens'] },
  { city: 'Enugu', venues: ['Michael Okpara Square', 'Nike Lake Resort', 'Unity Park'] },
];
const EVENT_TYPES = [
  'Tech Meetup',
  'Design Workshop',
  'Street Food Festival',
  'Live Music Night',
  'Art Exhibition',
  'Startup Showcase',
  'Comedy Night',
  'Book Fair',
  'Film Screening',
  'Fashion Market',
  'Cultural Festival',
  'Wellness Retreat',
];
const SEEDED_REMAINING_SEATS = new Map([
  [5, 5],
  [6, 6],
  [7, 3],
  [8, 2],
  [9, 0],
  [13, 0],
  [17, 0],
  [21, 0],
]);
const SAMPLE_EVENT_COUNT = 985;

for (let index = SAMPLE_EVENTS.length; index < SAMPLE_EVENT_COUNT; index += 1) {
  const location = CITIES[index % CITIES.length];
  const number = String(index + 1).padStart(4, '0');
  const remaining = SEEDED_REMAINING_SEATS.get(index + 1);
  SAMPLE_EVENTS.push({
    title: `${location.city} ${EVENT_TYPES[index % EVENT_TYPES.length]} ${number}`,
    city: location.city,
    venue: location.venues[index % location.venues.length],
    date: new Date(Date.UTC(2027, 0, index + 1)).toISOString(),
    tier: {
      name: 'General',
      priceCents: 150000 + (index % 9) * 25000,
      capacity: 100 + (index % 401),
      ...(remaining === undefined ? {} : { remaining }),
    },
  });
}

export async function ensureSampleEvents(repository) {
  if (!repository || typeof repository.listEvents !== 'function') {
    throw new TypeError('An event repository is required.');
  }

  const seed = async () => {
    const eventService = createEventService(repository);
    const existingEvents = new Map(
      (await repository.listEvents()).map((event) => [event.organizerId, event]),
    );
    let added = 0;

    for (const [index, sample] of SAMPLE_EVENTS.entries()) {
      const organizerId = `seed-organizer-${index + 1}`;
      const existing = existingEvents.get(organizerId);
      let event;

      if (existing) {
        const updated = {
          ...existing,
          title: sample.title,
          city: sample.city,
          venue: sample.venue,
          date: sample.date,
        };
        if (
          updated.title !== existing.title ||
          updated.city !== existing.city ||
          updated.venue !== existing.venue ||
          updated.date !== existing.date
        ) {
          await repository.saveEvent(updated);
        }
        event = await eventService.getEvent(organizerId, existing.id);
      } else {
        const { tier, ...eventInput } = sample;
        event = await eventService.createEvent(organizerId, eventInput);
        added += 1;
      }

      let tier = event.tiers.find(({ name }) => name === sample.tier.name);
      if (!tier) {
        tier = await eventService.addTier(organizerId, event.id, sample.tier);
      }
      if (
        sample.tier.remaining !== undefined &&
        tier.sold === 0 &&
        tier.remaining !== sample.tier.remaining
      ) {
        await repository.saveTier({
          ...tier,
          sold: tier.capacity - sample.tier.remaining,
        });
      }
      if (event.status !== 'published') {
        await eventService.publishEvent(organizerId, event.id);
      }
    }

    return added;
  };

  return typeof repository.withTransaction === 'function'
    ? repository.withTransaction(seed)
    : seed();
}
