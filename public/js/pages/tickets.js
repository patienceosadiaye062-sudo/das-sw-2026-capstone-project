import {
  acceptWaitlistOffer,
  cancelBooking,
  getCancellationQuote,
  getTicketToken,
  listMyBookings,
  listMyWaitlist,
  pay,
} from '../api.js';
import { clearSession, getUser } from '../session.js';
import { el, formatDate, formatPrice } from '../ui.js';
import { renderQrCode } from '../qr.js';

const message = document.querySelector('#tickets-message');
const ticketList = document.querySelector('#tickets');
const offerList = document.querySelector('#waitlist-offers');
let offerTimers = [];

function showMessage(text, type = 'error') {
  message.textContent = text;
  message.className = `notice ${type}`;
}

function signIn() {
  location.assign('/login.html?returnTo=%2Ftickets.html');
}

function renderBooking(booking) {
  const card = el('article', { className: 'ticket-card' }, [
    el('div', {}, [
      el('p', { className: 'eyebrow' }, booking.status),
      el('h2', {}, booking.eventTitle ?? 'Event'),
      el('p', { className: 'muted' }, `${booking.tierName ?? 'Ticket'} · ${booking.quantity} ticket(s)`),
      booking.eventDate ? el('p', { className: 'muted' }, formatDate(booking.eventDate)) : undefined,
    ]),
    el('div', {}, [
      el('strong', {}, formatPrice(booking.totalCents)),
      el('p', { className: 'muted' }, `Reference ${booking.reference}`),
    ]),
  ]);
  const actions = el('div', { className: 'ticket-actions' });

  if (booking.status === 'pending') {
    const payButton = el('button', { className: 'button button-primary', type: 'button' }, 'Pay now');
    payButton.addEventListener('click', async () => {
      payButton.disabled = true;
      try {
        await pay(booking.reference);
        await loadTickets();
        showMessage('Payment complete. Your booking is confirmed.', 'success');
      } catch (error) {
        showMessage(error.message);
        payButton.disabled = false;
        if (error.error?.code === 'BOOKING_EXPIRED') await loadTickets();
      }
    });
    actions.append(payButton);
  } else if (booking.status === 'paid') {
    const qrCanvas = document.createElement('canvas');
    qrCanvas.className = 'ticket-qr';
    qrCanvas.setAttribute('role', 'img');
    qrCanvas.setAttribute('aria-label', `Check-in QR code for booking ${booking.reference}`);
    const qrStatus = el('p', { className: 'muted' }, 'Preparing your check-in code…');
    card.append(el('section', { className: 'ticket-qr-panel' }, [
      el('h3', {}, 'Your check-in QR code'),
      qrCanvas,
      qrStatus,
      el('p', { className: 'muted' }, 'Show this code to event staff. Keep it private.'),
    ]));
    getTicketToken(booking.reference)
      .then(({ ticketToken }) => {
        renderQrCode(qrCanvas, ticketToken);
        qrStatus.textContent = '';
      })
      .catch((error) => {
        qrStatus.textContent = `Could not load your check-in code: ${error.message}`;
        qrStatus.className = 'payment-error';
      });

    const cancelButton = el('button', { className: 'button button-secondary', type: 'button' }, 'Cancel booking');
    cancelButton.addEventListener('click', async () => {
      cancelButton.disabled = true;
      try {
        const quote = await getCancellationQuote(booking.reference);
        const confirmButton = el('button', {
          className: 'button button-primary',
          type: 'button',
        }, `Confirm cancellation · refund ${formatPrice(quote.amountCents)}`);
        const confirmation = el('div', { className: 'cancel-confirmation' }, [
          el('p', {}, `You will receive ${formatPrice(quote.amountCents)} back.`),
          confirmButton,
        ]);
        confirmButton.addEventListener('click', async () => {
          confirmButton.disabled = true;
          try {
            const result = await cancelBooking(booking.reference);
            await loadTickets();
            showMessage(`Booking cancelled. Refund: ${formatPrice(result.refundAmountCents ?? 0)}.`, 'success');
          } catch (error) {
            showMessage(error.message);
            confirmButton.disabled = false;
          }
        });
        actions.replaceChildren(confirmation);
      } catch (error) {
        showMessage(error.message);
        cancelButton.disabled = false;
      }
    });
    actions.append(cancelButton);
  }

  if (actions.childNodes.length) card.append(actions);
  return card;
}

function renderWaitlistEntry(entry) {
  const card = el('article', { className: 'ticket-card' }, [
    el('div', {}, [
      el('p', { className: 'eyebrow' }, entry.status),
      el('h2', {}, entry.eventTitle),
      el('p', { className: 'muted' }, `${entry.tierName} · ${entry.quantity} ticket(s)`),
    ]),
  ]);

  if (entry.status !== 'offered') {
    card.append(el('p', { className: 'muted' }, entry.status === 'waiting'
      ? 'You are in line. We will show your offer here if a seat opens.'
      : entry.bookingReference
        ? `Accepted as booking ${entry.bookingReference}.`
        : 'This waitlist entry is no longer active.'));
    return card;
  }

  const countdown = el('p', { className: 'countdown', role: 'timer', 'aria-live': 'off' });
  const acceptButton = el('button', {
    className: 'button button-primary',
    type: 'button',
  }, 'Accept offer');
  let timer;
  const updateCountdown = () => {
    const secondsLeft = Math.max(0, Math.ceil((Date.parse(entry.offerExpiresAt) - Date.now()) / 1000));
    countdown.textContent = secondsLeft
      ? `Offer expires in ${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
      : 'This offer has expired.';
    if (!secondsLeft) {
      acceptButton.disabled = true;
      window.clearInterval(timer);
    }
  };
  updateCountdown();
  if (!acceptButton.disabled) {
    timer = window.setInterval(updateCountdown, 1000);
    offerTimers.push(timer);
  }
  acceptButton.addEventListener('click', async () => {
    acceptButton.disabled = true;
    try {
      await acceptWaitlistOffer(entry.id);
      window.clearInterval(timer);
      await loadTickets();
      showMessage('Offer accepted. Pay your booking from this page.', 'success');
    } catch (error) {
      showMessage(error.message);
      await loadTickets();
    }
  });
  card.append(el('div', {}, [countdown, acceptButton]));
  return card;
}

async function loadTickets() {
  const user = getUser();
  if (!user) {
    showMessage('Log in to see your tickets.');
    ticketList.replaceChildren(el('a', {
      className: 'button button-primary',
      href: '/login.html?returnTo=%2Ftickets.html',
    }, 'Log in'));
    offerList.replaceChildren();
    return;
  }
  if (user.role !== 'attendee') {
    showMessage('This page is for attendee accounts.');
    return;
  }

  offerTimers.forEach((timer) => window.clearInterval(timer));
  offerTimers = [];
  showMessage('Loading your tickets…', 'success');
  try {
    const [{ bookings }, { entries }] = await Promise.all([listMyBookings(), listMyWaitlist()]);
    message.textContent = '';
    ticketList.replaceChildren(...bookings.map(renderBooking));
    offerList.replaceChildren(...entries.map(renderWaitlistEntry));
    if (!bookings.length) {
      ticketList.append(el('p', { className: 'empty-state' }, 'You have no bookings yet.'));
    }
    if (!entries.length) {
      offerList.append(el('p', { className: 'empty-state' }, 'You have no waitlist entries.'));
    }
  } catch (error) {
    if (error.status === 401) {
      clearSession();
      signIn();
      return;
    }
    showMessage(error.message);
  }
}

loadTickets();
