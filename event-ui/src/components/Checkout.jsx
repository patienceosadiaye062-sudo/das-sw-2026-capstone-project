import { useState } from 'react';
import { createBooking, pay } from '../api/api.js';
import { formatPrice } from '../lib/format.js';

export default function Checkout({ event, tier, quantity, user, onComplete }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState(null);
  const [bookingReference, setBookingReference] = useState(null);
  const totalCents = tier.priceCents * quantity;

  async function handleSubmit(eventObject) {
    eventObject.preventDefault();
    setError('');
    if (!user || user.role !== 'attendee') {
      setError('Sign in with an attendee account before booking.');
      return;
    }

    setLoading(true);
    try {
      let reference = bookingReference;
      if (!reference) {
        const booking = await createBooking({
          eventId: event.id,
          tierId: tier.id,
          quantity,
        });
        reference = booking.reference;
        setBookingReference(reference);
      }
      await pay(reference);
      setConfirmation(reference);
      onComplete?.();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  if (confirmation) {
    return (
      <section className="checkout-confirmation" aria-live="polite">
        <p className="eyebrow">Booking confirmed</p>
        <h3>You’re on the list.</h3>
        <p>Your reference is <strong>{confirmation}</strong>.</p>
        <p className="muted">Your QR check-in code is available in the main ticketing app.</p>
      </section>
    );
  }

  return (
    <form className="checkout-panel" onSubmit={handleSubmit}>
      <div>
        <p className="eyebrow">Checkout</p>
        <h3>{tier.name}</h3>
        <p className="muted">{quantity} ticket{quantity === 1 ? '' : 's'} · {formatPrice(totalCents)}</p>
        <p className="muted">Secure mock payment — no card details are collected.</p>
      </div>
      <div className="checkout-action">
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-primary" type="submit" disabled={loading}>
          {loading
            ? 'Confirming…'
            : `${bookingReference ? 'Retry payment' : 'Pay'} ${formatPrice(totalCents)}`}
        </button>
      </div>
    </form>
  );
}
