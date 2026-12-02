import { DomainError } from '../domain/errors.js';

function copy(value) {
  return structuredClone(value);
}

export class MemoryRepository {
  #events = new Map();
  #tiers = new Map();
  #bookings = new Map();
  #users = new Map();
  #waitlistEntries = new Map();

  async findUserByEmail(email) {
    const user = [...this.#users.values()].find((item) => item.email === email);
    return user ? copy(user) : undefined;
  }

  async findUserById(id) {
    const user = this.#users.get(id);
    if (!user) return undefined;
    const { passwordHash, ...safeUser } = user;
    return copy(safeUser);
  }

  async saveUser(user) {
    if ([...this.#users.values()].some((item) => item.email === user.email)) {
      throw new DomainError('An account with this email already exists.', 'EMAIL_TAKEN');
    }
    this.#users.set(user.id, copy(user));
    return copy(user);
  }

  async findEventById(id) {
    const event = this.#events.get(id);
    return event ? copy(event) : undefined;
  }

  async listEvents() {
    return [...this.#events.values()].map(copy);
  }

  async saveEvent(event) {
    this.#events.set(event.id, copy(event));
    return copy(event);
  }

  async findTierById(id) {
    const tier = this.#tiers.get(id);
    return tier ? copy(tier) : undefined;
  }

  async findTierForEvent(eventId, tierId) {
    const tier = this.#tiers.get(tierId);
    return tier?.eventId === eventId ? copy(tier) : undefined;
  }

  async listTiersForEvent(eventId) {
    return [...this.#tiers.values()]
      .filter((tier) => tier.eventId === eventId)
      .map(copy);
  }

  async saveTier(tier) {
    this.#tiers.set(tier.id, copy(tier));
    return copy(tier);
  }

  async findBookingByReference(reference) {
    const booking = this.#bookings.get(reference);
    return booking ? copy(booking) : undefined;
  }

  async listBookingsForUser(userId) {
    return [...this.#bookings.values()]
      .filter((booking) => booking.userId === userId)
      .map((booking) => {
        const event = this.#events.get(booking.eventId);
        const tier = this.#tiers.get(booking.tierId);
        return copy({
          ...booking,
          eventTitle: event?.title,
          eventDate: event?.date,
          tierName: tier?.name,
        });
      });
  }

  async saveBooking(booking) {
    const saved = { createdAt: new Date().toISOString(), ...booking };
    this.#bookings.set(saved.reference, copy(saved));
    return copy(saved);
  }

  async saveBookingIfStatus(booking, expectedStatus) {
    const current = this.#bookings.get(booking.reference);
    if (!current || current.status !== expectedStatus || current.expiredAt) return undefined;
    this.#bookings.set(booking.reference, copy(booking));
    return copy(booking);
  }

  async reserveAndSaveBooking(tierId, quantity, booking) {
    const tier = this.#tiers.get(tierId);
    if (!tier || tier.remaining < quantity) return undefined;

    tier.remaining -= quantity;
    tier.sold += quantity;
    const saved = { createdAt: new Date().toISOString(), ...booking };
    this.#bookings.set(saved.reference, copy(saved));
    return copy(saved);
  }

  async cancelBookingAndRelease(reference, {
    expectedStatus,
    status,
    expiredAt = null,
    refundAmountCents = null,
    refundReference = null,
    refundedAt = null,
  }) {
    const booking = this.#bookings.get(reference);
    if (!booking || booking.status !== expectedStatus) return undefined;
    const tier = this.#tiers.get(booking.tierId);
    if (!tier || tier.sold < booking.quantity) {
      throw new Error('Booking inventory could not be released consistently.');
    }

    tier.sold -= booking.quantity;
    tier.remaining += booking.quantity;
    booking.status = status;
    if (expiredAt) booking.expiredAt = expiredAt;
    if (refundAmountCents !== null) booking.refundAmountCents = refundAmountCents;
    if (refundReference !== null) booking.refundReference = refundReference;
    if (refundedAt !== null) booking.refundedAt = refundedAt;
    this.#bookings.set(reference, booking);
    return copy(booking);
  }

  async expirePendingBookings(cutoff, expiredAt) {
    const cutoffTime = Date.parse(cutoff);
    const expired = [];
    for (const booking of this.#bookings.values()) {
      if (booking.status !== 'pending' || Date.parse(booking.createdAt) > cutoffTime) continue;
      const tier = this.#tiers.get(booking.tierId);
      if (!tier || tier.sold < booking.quantity) {
        throw new Error('Expired booking inventory could not be released consistently.');
      }
      tier.sold -= booking.quantity;
      tier.remaining += booking.quantity;
      booking.status = 'cancelled';
      booking.expiredAt = expiredAt;
      expired.push({ tierId: booking.tierId, reference: booking.reference });
    }
    return expired;
  }

  async joinWaitlist(entry) {
    const tier = this.#tiers.get(entry.tierId);
    if (!tier || tier.eventId !== entry.eventId) {
      throw new DomainError('Ticket tier was not found for this event.', 'NOT_FOUND');
    }
    if (tier.remaining > 0) {
      throw new DomainError('The ticket tier is not sold out.', 'NOT_SOLD_OUT');
    }
    const activeEntry = [...this.#waitlistEntries.values()].some((item) => (
      item.tierId === entry.tierId &&
      item.userId === entry.userId &&
      ['waiting', 'offered'].includes(item.status)
    ));
    if (activeEntry) {
      throw new DomainError('You are already on this waitlist.', 'ALREADY_ON_WAITLIST');
    }
    this.#waitlistEntries.set(entry.id, copy(entry));
    return copy(entry);
  }

  async listWaitlistForUser(userId) {
    return [...this.#waitlistEntries.values()]
      .filter((entry) => entry.userId === userId)
      .map((entry) => {
        const event = this.#events.get(entry.eventId);
        const tier = this.#tiers.get(entry.tierId);
        return copy({
          ...entry,
          eventTitle: event?.title,
          eventDate: event?.date,
          tierName: tier?.name,
        });
      });
  }

  async findWaitlistEntryById(id) {
    const entry = this.#waitlistEntries.get(id);
    if (!entry) return undefined;
    const event = this.#events.get(entry.eventId);
    const tier = this.#tiers.get(entry.tierId);
    return copy({
      ...entry,
      eventTitle: event?.title,
      eventDate: event?.date,
      tierName: tier?.name,
    });
  }

  async offerNextWaitlistEntry(tierId, now, offerExpiresAt) {
    if ([...this.#waitlistEntries.values()].some((entry) => (
      entry.tierId === tierId && entry.status === 'offered'
    ))) return undefined;

    const next = [...this.#waitlistEntries.values()]
      .find((entry) => entry.tierId === tierId && entry.status === 'waiting');
    if (!next) return undefined;

    const tier = this.#tiers.get(tierId);
    if (!tier || tier.remaining < next.quantity) return undefined;
    tier.remaining -= next.quantity;
    tier.sold += next.quantity;
    next.status = 'offered';
    next.offerExpiresAt = offerExpiresAt;
    next.offeredAt = now;
    return copy(next);
  }

  async expireWaitlistOffers(now) {
    const nowTime = Date.parse(now);
    const expired = [];
    for (const entry of this.#waitlistEntries.values()) {
      if (entry.status !== 'offered' || Date.parse(entry.offerExpiresAt) > nowTime) continue;
      const tier = this.#tiers.get(entry.tierId);
      if (!tier || tier.sold < entry.quantity) {
        throw new Error('Expired waitlist inventory could not be released consistently.');
      }
      tier.sold -= entry.quantity;
      tier.remaining += entry.quantity;
      entry.status = 'expired';
      expired.push({ id: entry.id, tierId: entry.tierId });
    }
    return expired;
  }

  async acceptWaitlistOffer(id, userId, now, booking) {
    const entry = this.#waitlistEntries.get(id);
    if (!entry || entry.userId !== userId) {
      throw new DomainError('Waitlist offer was not found.', 'NOT_FOUND');
    }
    if (entry.status !== 'offered') {
      throw new DomainError('This waitlist entry has no active offer.', 'INVALID_STATE');
    }
    if (Date.parse(entry.offerExpiresAt) <= Date.parse(now)) {
      const tier = this.#tiers.get(entry.tierId);
      if (!tier || tier.sold < entry.quantity) {
        throw new Error('Expired waitlist inventory could not be released consistently.');
      }
      tier.sold -= entry.quantity;
      tier.remaining += entry.quantity;
      entry.status = 'expired';
      return { expired: true, tierId: entry.tierId };
    }

    entry.status = 'accepted';
    entry.bookingReference = booking.reference;
    this.#bookings.set(booking.reference, copy(booking));
    return { booking: copy(booking) };
  }

  async checkInBooking(reference, eventId, checkedInAt) {
    const booking = this.#bookings.get(reference);
    if (!booking) return { outcome: 'invalid' };
    if (booking.eventId !== eventId) return { outcome: 'wrong_event' };
    if (booking.status === 'checked_in') {
      return { outcome: 'already_checked_in', checkedInAt: booking.checkedInAt };
    }
    if (booking.status !== 'paid') return { outcome: 'invalid' };

    booking.status = 'checked_in';
    booking.checkedInAt = checkedInAt;
    return {
      outcome: 'checked_in',
      reference: booking.reference,
      eventId: booking.eventId,
      checkedInAt,
    };
  }
}
