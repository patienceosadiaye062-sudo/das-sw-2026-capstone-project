import { useState } from 'react';
import EventCard from '../components/EventCard.jsx';
import useEvents from '../hooks/useEvents.js';

const DEFAULT_FILTERS = {
  q: '',
  city: '',
  sort: 'date',
  onlyAvailable: true,
};

export default function Home({ onSelectEvent }) {
  const [form, setForm] = useState(DEFAULT_FILTERS);
  const [criteria, setCriteria] = useState(DEFAULT_FILTERS);
  const { events, loading, error } = useEvents(criteria);

  function changeField(event) {
    const { name, value, checked, type } = event.target;
    setForm((current) => ({
      ...current,
      [name]: type === 'checkbox' ? checked : value,
    }));
  }

  function submitFilters(event) {
    event.preventDefault();
    setCriteria({ ...form });
  }

  return (
    <main className="page-shell">
      <section className="intro">
        <p className="eyebrow">Good things happen together</p>
        <h1>Find your next<br />favorite moment.</h1>
        <p>Discover local events and book a place in just a few clicks.</p>
      </section>

      <form className="filters" onSubmit={submitFilters}>
        <label className="field">
          <span>Search events</span>
          <input name="q" value={form.q} onChange={changeField} placeholder="Title or venue" />
        </label>
        <label className="field">
          <span>City</span>
          <input name="city" value={form.city} onChange={changeField} placeholder="Any city" />
        </label>
        <label className="field">
          <span>Sort by</span>
          <select name="sort" value={form.sort} onChange={changeField}>
            <option value="date">Date</option>
            <option value="price">Price</option>
            <option value="availability">Availability</option>
          </select>
        </label>
        <label className="available-toggle">
          <input
            name="onlyAvailable"
            type="checkbox"
            checked={form.onlyAvailable}
            onChange={changeField}
          />
          <span>Available tickets only</span>
        </label>
        <button className="button button-primary" type="submit">Search</button>
      </form>

      <section className="events-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">On the calendar</p>
            <h2>Upcoming events</h2>
          </div>
          <p className="muted">{loading ? 'Loading…' : `${events.length} found`}</p>
        </div>
        {error && <p className="notice error" role="alert">{error}</p>}
        {loading && <p className="muted">Finding events for you…</p>}
        {!loading && !error && !events.length && (
          <p className="empty-state">No events match these filters. Try another search.</p>
        )}
        <div className="event-grid">
          {events.map((event) => (
            <EventCard key={event.id} event={event} onSelect={onSelectEvent} />
          ))}
        </div>
      </section>
    </main>
  );
}
