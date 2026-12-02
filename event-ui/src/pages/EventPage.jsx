import useEvent from '../hooks/useEvent.js';
import { formatDate } from '../lib/format.js';
import TicketForm from '../components/TicketForm.jsx';

export default function EventPage({ eventId, user, onBack }) {
  const { event, loading, error } = useEvent(eventId);

  if (loading) return <main className="page-shell"><p className="muted">Loading event…</p></main>;
  if (error) {
    return (
      <main className="page-shell">
        <button className="text-button" type="button" onClick={onBack}>← All events</button>
        <p className="notice error" role="alert">{error}</p>
      </main>
    );
  }
  if (!event) return null;

  return (
    <main className="page-shell event-page">
      <button className="text-button" type="button" onClick={onBack}>← All events</button>
      <section className="event-hero">
        <p className="eyebrow">{event.city} · {formatDate(event.date)}</p>
        <h1>{event.title}</h1>
        <p className="event-meta">{event.venue}</p>
      </section>
      <TicketForm event={event} user={user} />
    </main>
  );
}
