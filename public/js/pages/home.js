import { listEvents } from '../api.js';
import { el, formatDate, formatPrice } from '../ui.js';

const filters = document.querySelector('#filters');
const eventList = document.querySelector('#events');
const resultsCount = document.querySelector('#results-count');
const citySelect = document.querySelector('#city');
const showMoreButton = document.querySelector('#show-more-events');
const MAX_EVENTS_SHOWN = 20;
let currentEvents = [];
let visibleCount = MAX_EVENTS_SHOWN;

function renderCard(event) {
  const available = event.tiers.reduce((sum, tier) => sum + tier.remaining, 0);
  const price = Math.min(...event.tiers.map((tier) => tier.priceCents));
  return el('article', { className: 'event-card' }, [
    el('div', { className: 'card-art', 'aria-hidden': 'true' }, [
      el('span', { className: 'card-art-label' }, event.city),
      el('span', { className: 'card-art-mark' }, 'G.'),
    ]),
    el('div', { className: 'card-content' }, [
      el('p', { className: 'card-date' }, formatDate(event.date)),
      el('h3', {}, event.title),
      el('p', { className: 'card-venue' }, `${event.venue} · ${event.city}`),
      el('div', { className: 'card-bottom' }, [
        el('p', { className: 'card-price' }, [
          el('span', { className: 'muted' }, 'From '),
          formatPrice(price),
        ]),
        el('p', { className: 'availability' }, available ? `${available} seats left` : 'Sold out'),
      ]),
      available
        ? el('a', { className: 'button button-secondary', href: `/event.html?id=${encodeURIComponent(event.id)}` }, 'Explore event')
        : el('button', { className: 'button button-secondary', type: 'button', disabled: true }, 'Sold out'),
    ]),
  ]);
}

function populateCities(events) {
  const selected = citySelect.value;
  const cities = [...new Set(events.map((event) => event.city))].sort();
  citySelect.replaceChildren(el('option', { value: '' }, 'All cities'));
  for (const city of cities) citySelect.append(el('option', { value: city }, city));
  citySelect.value = cities.includes(selected) ? selected : '';
}

function renderEvents(events, emptyMessage) {
  currentEvents = events;
  const visibleEvents = events.slice(0, visibleCount);
  eventList.replaceChildren(...visibleEvents.map(renderCard));
  resultsCount.textContent = `Showing ${visibleEvents.length} of ${events.length} event(s) found`;
  showMoreButton.hidden = visibleEvents.length >= events.length;

  if (!events.length) {
    eventList.append(el('p', { className: 'empty-state' }, emptyMessage));
  }
}

async function updateEvents() {
  const data = new FormData(filters);
  const maximum = data.get('maxPrice');
  const maxPriceCents = maximum === '' ? undefined : Math.round(Number(maximum) * 100);
  visibleCount = MAX_EVENTS_SHOWN;
  try {
    resultsCount.textContent = 'Loading events…';
    showMoreButton.hidden = true;
    const { events } = await listEvents({
      q: data.get('q'),
      city: data.get('city'),
      maxPriceCents,
      sort: data.get('sort'),
    });
    renderEvents(events, 'No events match those filters. Try broadening your search.');
  } catch (error) {
    resultsCount.textContent = error.error?.message ?? 'Events could not be loaded.';
    eventList.replaceChildren();
    currentEvents = [];
    showMoreButton.hidden = true;
  }
}

filters.addEventListener('submit', (event) => {
  event.preventDefault();
  updateEvents();
});

showMoreButton.addEventListener('click', () => {
  visibleCount = Math.min(visibleCount + MAX_EVENTS_SHOWN, currentEvents.length);
  renderEvents(currentEvents);
});

try {
  resultsCount.textContent = 'Loading events…';
  const { events: allEvents } = await listEvents();
  populateCities(allEvents);
  renderEvents(allEvents, 'No events are published yet.');
} catch (error) {
  resultsCount.textContent = error.message ?? 'Events could not be loaded.';
  showMoreButton.hidden = true;
}
