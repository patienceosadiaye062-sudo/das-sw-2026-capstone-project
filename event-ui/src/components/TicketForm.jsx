import { useState } from 'react';
import { joinWaitlist } from '../api/api.js';
import { formatPrice } from '../lib/format.js';
import Checkout from './Checkout.jsx';

export default function TicketForm({ event, user }) {
  const [tierId, setTierId] = useState(event.tiers.find((tier) => tier.remaining > 0)?.id || '');
  const [quantity, setQuantity] = useState(1);
  const [notice, setNotice] = useState('');
  const [noticeType, setNoticeType] = useState('success');
  const [waiting, setWaiting] = useState(false);
  const tier = event.tiers.find((item) => item.id === tierId);
  const soldOutTiers = event.tiers.filter((item) => item.remaining === 0);

  async function handleJoinWaitlist(selectedTier) {
    setNotice('');
    if (!user || user.role !== 'attendee') {
      setNoticeType('error');
      setNotice('Sign in with an attendee account to join the waitlist.');
      return;
    }
    setWaiting(true);
    try {
      await joinWaitlist({ eventId: event.id, tierId: selectedTier.id, quantity });
      setNoticeType('success');
      setNotice(`You joined the ${selectedTier.name} waitlist.`);
    } catch (error) {
      setNoticeType('error');
      setNotice(error.message);
    } finally {
      setWaiting(false);
    }
  }

  return (
    <section className="ticket-section">
      <div className="section-heading">
        <div>
          <p className="eyebrow">Find your place</p>
          <h2>Tickets</h2>
        </div>
      </div>
      <div className="tier-list">
        {event.tiers.map((item) => (
          <article className="tier-card" key={item.id}>
            <div className="tier-copy">
              <h3>{item.name}</h3>
              <p>{formatPrice(item.priceCents)} · {item.remaining} remaining</p>
            </div>
            {item.remaining > 0 ? (
              <label className="tier-choice">
                <input
                  type="radio"
                  name="ticket-tier"
                  value={item.id}
                  checked={tierId === item.id}
                  onChange={() => {
                    setTierId(item.id);
                    setQuantity(1);
                  }}
                />
                <span>Select</span>
              </label>
            ) : (
              <button
                className="button button-secondary"
                type="button"
                disabled={waiting}
                onClick={() => handleJoinWaitlist(item)}
              >
                {waiting ? 'Joining…' : 'Join waitlist'}
              </button>
            )}
          </article>
        ))}
        {!event.tiers.length && <p className="empty-state">Tickets are not available yet.</p>}
      </div>

      {tier && tier.remaining > 0 && (
        <div className="booking-choice">
          <label htmlFor="ticket-quantity">Quantity</label>
          <input
            id="ticket-quantity"
            type="number"
            min="1"
            max={Math.min(10, tier.remaining)}
            value={quantity}
            onChange={(change) => setQuantity(Math.min(
              Math.min(10, tier.remaining),
              Math.max(1, Number(change.target.value) || 1),
            ))}
          />
          <Checkout
            event={event}
            tier={tier}
            quantity={Math.min(quantity, tier.remaining)}
            user={user}
          />
        </div>
      )}
      {notice && <p className={`notice ${noticeType}`} role="status">{notice}</p>}
      {soldOutTiers.length > 0 && (
        <p className="muted">A waitlist offer is time-limited, so check your tickets regularly.</p>
      )}
    </section>
  );
}
