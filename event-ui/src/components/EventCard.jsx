import { formatDate, formatPrice } from '../lib/format.js';

export default function EventCard({ event, onSelect }) {
  const startingPrice = event.tiers.length
    ? Math.min(...event.tiers.map((tier) => tier.priceCents))
    : null;
  const remaining = event.tiers.reduce((sum, tier) => sum + tier.remaining, 0);

  return (
    <article className="event-card">
      <div className="event-card-art" aria-hidden="true">
        <span>{event.city}</span>
        <strong>{event.title.slice(0, 1)}</strong>
      </div>
      <div className="event-card-content">
        <p className="eyebrow">{formatDate(event.date)}</p>
        <h3>{event.title}</h3>
        <p className="muted">{event.venue} · {event.city}</p>
        <div className="event-card-meta">
          <strong>{startingPrice === null ? 'No tickets' : `From ${formatPrice(startingPrice)}`}</strong>
          <span>{remaining ? `${remaining} available` : 'Sold out'}</span>
        </div>
        <button className="button button-primary" type="button" onClick={() => onSelect(event.id)}>
          View event
        </button>
      </div>
    </article>
  );
}
