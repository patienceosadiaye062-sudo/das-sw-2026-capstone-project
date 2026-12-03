import { createDatabase } from '../db/connection.js';
import { DomainError } from '../domain/errors.js';

function eventFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    organizerId: row.organizerId,
    title: row.title,
    city: row.city,
    venue: row.venue,
    date: row.date,
    status: row.status,
  };
}

function tierFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    eventId: row.eventId,
    name: row.name,
    priceCents: row.priceCents,
    capacity: row.capacity,
    remaining: row.capacity - row.sold,
    sold: row.sold,
  };
}

function bookingFromRow(row) {
  if (!row) return undefined;
  const booking = {
    id: row.id,
    reference: row.reference,
    eventId: row.eventId,
    tierId: row.tierId,
    userId: row.userId,
    quantity: row.quantity,
    totalCents: row.totalCents,
    status: row.status,
    createdAt: row.createdAt,
  };
  if (row.paymentReference !== null) booking.paymentReference = row.paymentReference;
  if (row.expiredAt !== null) booking.expiredAt = row.expiredAt;
  if (row.refundAmountCents !== null) booking.refundAmountCents = row.refundAmountCents;
  if (row.refundReference !== null) booking.refundReference = row.refundReference;
  if (row.refundedAt !== null) booking.refundedAt = row.refundedAt;
  if (row.checkedInAt !== null) booking.checkedInAt = row.checkedInAt;
  return booking;
}

function waitlistEntryFromRow(row) {
  if (!row) return undefined;
  return {
    id: row.id,
    eventId: row.eventId,
    tierId: row.tierId,
    userId: row.userId,
    quantity: row.quantity,
    status: row.status,
    createdAt: row.createdAt,
    offerExpiresAt: row.offerExpiresAt,
    bookingReference: row.bookingReference,
    eventTitle: row.eventTitle,
    eventDate: row.eventDate,
    tierName: row.tierName,
  };
}

const BOOKING_COLUMNS = `
  id, reference, event_id AS eventId, tier_id AS tierId,
  user_id AS userId, quantity, total_cents AS totalCents, status,
  payment_reference AS paymentReference, created_at AS createdAt,
  expired_at AS expiredAt, refund_amount_cents AS refundAmountCents,
  refund_reference AS refundReference, refunded_at AS refundedAt,
  checked_in_at AS checkedInAt
`;

export class SQLiteRepository {
  #database;

  constructor({ databasePath, database } = {}) {
    this.#database = database ?? createDatabase({ databasePath });
    const userColumns = new Set(this.#database.prepare('PRAGMA table_info(users)').all().map(({ name }) => name));
    if (!userColumns.has('email')) this.#database.exec('ALTER TABLE users ADD COLUMN email TEXT');
    if (!userColumns.has('password_hash')) this.#database.exec('ALTER TABLE users ADD COLUMN password_hash TEXT');
    const bookingColumns = new Set(this.#database.prepare('PRAGMA table_info(bookings)').all().map(({ name }) => name));
    if (!bookingColumns.has('created_at')) this.#database.exec('ALTER TABLE bookings ADD COLUMN created_at TEXT');
    if (!bookingColumns.has('expired_at')) this.#database.exec('ALTER TABLE bookings ADD COLUMN expired_at TEXT');
    if (!bookingColumns.has('refund_amount_cents')) this.#database.exec('ALTER TABLE bookings ADD COLUMN refund_amount_cents INTEGER');
    if (!bookingColumns.has('refund_reference')) this.#database.exec('ALTER TABLE bookings ADD COLUMN refund_reference TEXT');
    if (!bookingColumns.has('refunded_at')) this.#database.exec('ALTER TABLE bookings ADD COLUMN refunded_at TEXT');
    if (!bookingColumns.has('checked_in_at')) this.#database.exec('ALTER TABLE bookings ADD COLUMN checked_in_at TEXT');
    this.#database.exec("UPDATE bookings SET created_at = CURRENT_TIMESTAMP WHERE created_at IS NULL");
    this.#database.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS users_email_unique
      ON users(email) WHERE email IS NOT NULL
    `);
  }

  async withTransaction(callback) {
    if (typeof callback !== 'function') {
      throw new TypeError('A transaction callback is required.');
    }

    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const result = await callback();
      this.#database.exec('COMMIT');
      return result;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async findUserByEmail(email) {
    return this.#database.prepare(`
      SELECT id, email, role, password_hash AS passwordHash
      FROM users WHERE email = ?
    `).get(email);
  }

  async findUserById(id) {
    return this.#database.prepare(`
      SELECT id, email, role FROM users WHERE id = ?
    `).get(id);
  }

  async saveUser(user) {
    const result = this.#database.prepare(`
      INSERT OR IGNORE INTO users (id, email, role, password_hash) VALUES (?, ?, ?, ?)
    `).run(user.id, user.email, user.role, user.passwordHash);
    if (Number(result.changes) !== 1) {
      throw new DomainError('An account with this email already exists.', 'EMAIL_TAKEN');
    }
    return { ...user };
  }

  async findEventById(id) {
    return eventFromRow(this.#database.prepare(`
      SELECT id, organizer_id AS organizerId, title, city, venue,
        event_date AS date, status
      FROM events WHERE id = ?
    `).get(id));
  }

  async listEvents() {
    return this.#database.prepare(`
      SELECT id, organizer_id AS organizerId, title, city, venue,
        event_date AS date, status
      FROM events ORDER BY rowid
    `).all().map(eventFromRow);
  }

  async saveEvent(event) {
    this.#database.prepare(
      'INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)',
    ).run(event.organizerId, 'organizer');
    this.#database.prepare(`
      INSERT INTO events (id, organizer_id, title, city, venue, event_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        organizer_id = excluded.organizer_id,
        title = excluded.title,
        city = excluded.city,
        venue = excluded.venue,
        event_date = excluded.event_date,
        status = excluded.status
    `).run(
      event.id,
      event.organizerId,
      event.title,
      event.city,
      event.venue,
      event.date,
      event.status,
    );
    return this.findEventById(event.id);
  }

  async findTierById(id) {
    return tierFromRow(this.#database.prepare(`
      SELECT id, event_id AS eventId, name, price_cents AS priceCents,
        capacity, sold
      FROM ticket_tiers WHERE id = ?
    `).get(id));
  }

  async findTierForEvent(eventId, tierId) {
    return tierFromRow(this.#database.prepare(`
      SELECT id, event_id AS eventId, name, price_cents AS priceCents,
        capacity, sold
      FROM ticket_tiers WHERE event_id = ? AND id = ?
    `).get(eventId, tierId));
  }

  async listTiersForEvent(eventId) {
    return this.#database.prepare(`
      SELECT id, event_id AS eventId, name, price_cents AS priceCents,
        capacity, sold
      FROM ticket_tiers WHERE event_id = ? ORDER BY rowid
    `).all(eventId).map(tierFromRow);
  }

  async saveTier(tier) {
    this.#database.prepare(`
      INSERT INTO ticket_tiers (id, event_id, name, price_cents, capacity, sold)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        event_id = excluded.event_id,
        name = excluded.name,
        price_cents = excluded.price_cents,
        capacity = excluded.capacity,
        sold = excluded.sold
    `).run(tier.id, tier.eventId, tier.name, tier.priceCents, tier.capacity, tier.sold);
    return this.findTierById(tier.id);
  }

  async findBookingByReference(reference) {
    return bookingFromRow(this.#database.prepare(`
      SELECT ${BOOKING_COLUMNS} FROM bookings WHERE reference = ?
    `).get(reference));
  }

  async listBookingsForUser(userId) {
    return this.#database.prepare(`
      SELECT b.id, b.reference, b.event_id AS eventId, b.tier_id AS tierId,
        b.user_id AS userId, b.quantity, b.total_cents AS totalCents, b.status,
        b.payment_reference AS paymentReference, b.created_at AS createdAt,
        b.expired_at AS expiredAt, b.refund_amount_cents AS refundAmountCents,
        b.refund_reference AS refundReference, b.refunded_at AS refundedAt,
        b.checked_in_at AS checkedInAt,
        e.title AS eventTitle, e.event_date AS eventDate, t.name AS tierName
      FROM bookings b
      JOIN events e ON e.id = b.event_id
      JOIN ticket_tiers t ON t.id = b.tier_id
      WHERE b.user_id = ?
      ORDER BY b.rowid DESC
    `).all(userId).map((row) => ({
      ...bookingFromRow(row),
      eventTitle: row.eventTitle,
      eventDate: row.eventDate,
      tierName: row.tierName,
    }));
  }

  async saveBooking(booking) {
    this.#database.prepare(
      'INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)',
    ).run(booking.userId, 'attendee');
    this.#database.prepare(`
      INSERT INTO bookings (
        id, reference, event_id, tier_id, user_id, quantity, total_cents,
        status, payment_reference, created_at, expired_at, refund_amount_cents,
        refund_reference, refunded_at, checked_in_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        reference = excluded.reference,
        event_id = excluded.event_id,
        tier_id = excluded.tier_id,
        user_id = excluded.user_id,
        quantity = excluded.quantity,
        total_cents = excluded.total_cents,
        status = excluded.status,
        payment_reference = excluded.payment_reference,
        created_at = excluded.created_at,
        expired_at = excluded.expired_at,
        refund_amount_cents = excluded.refund_amount_cents,
        refund_reference = excluded.refund_reference,
        refunded_at = excluded.refunded_at,
        checked_in_at = excluded.checked_in_at
    `).run(
      booking.id,
      booking.reference,
      booking.eventId,
      booking.tierId,
      booking.userId,
      booking.quantity,
      booking.totalCents,
      booking.status,
      booking.paymentReference ?? null,
      booking.createdAt ?? new Date().toISOString(),
      booking.expiredAt ?? null,
      booking.refundAmountCents ?? null,
      booking.refundReference ?? null,
      booking.refundedAt ?? null,
      booking.checkedInAt ?? null,
    );
    return this.findBookingByReference(booking.reference);
  }

  async saveBookingIfStatus(booking, expectedStatus) {
    const update = this.#database.prepare(`
      UPDATE bookings SET status = ?, payment_reference = ?
      WHERE reference = ? AND status = ? AND expired_at IS NULL
    `).run(
      booking.status,
      booking.paymentReference ?? null,
      booking.reference,
      expectedStatus,
    );
    if (Number(update.changes) !== 1) return undefined;
    return this.findBookingByReference(booking.reference);
  }

  async reserveAndSaveBooking(tierId, quantity, booking) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const reservation = this.#database.prepare(`
        UPDATE ticket_tiers
        SET sold = sold + ?
        WHERE id = ? AND sold + ? <= capacity
      `).run(quantity, tierId, quantity);
      if (Number(reservation.changes) !== 1) {
        this.#database.exec('ROLLBACK');
        return undefined;
      }

      this.#database.prepare(
        'INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)',
      ).run(booking.userId, 'attendee');
      this.#database.prepare(`
        INSERT INTO bookings (
          id, reference, event_id, tier_id, user_id, quantity, total_cents,
          status, payment_reference, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        booking.id,
        booking.reference,
        booking.eventId,
        booking.tierId,
        booking.userId,
        booking.quantity,
        booking.totalCents,
        booking.status,
        booking.paymentReference ?? null,
        booking.createdAt ?? new Date().toISOString(),
      );
      this.#database.exec('COMMIT');
      return { ...booking };
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async cancelBookingAndRelease(reference, {
    expectedStatus,
    status,
    cancelledAt,
    expiredAt = null,
    refundAmountCents = null,
    refundReference = null,
    refundedAt = null,
  }) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const current = this.#database.prepare(
        `SELECT ${BOOKING_COLUMNS} FROM bookings WHERE reference = ?`,
      ).get(reference);
      if (!current || current.status !== expectedStatus) {
        this.#database.exec('ROLLBACK');
        return undefined;
      }

      const update = this.#database.prepare(`
        UPDATE bookings SET status = ?, expired_at = ?, refund_amount_cents = ?,
          refund_reference = ?, refunded_at = ?
        WHERE reference = ? AND status = ?
      `).run(status, expiredAt, refundAmountCents, refundReference, refundedAt, reference, expectedStatus);
      if (Number(update.changes) !== 1) {
        this.#database.exec('ROLLBACK');
        return undefined;
      }

      const release = this.#database.prepare(`
        UPDATE ticket_tiers SET sold = sold - ?
        WHERE id = ? AND sold >= ?
      `).run(current.quantity, current.tierId, current.quantity);
      if (Number(release.changes) !== 1) {
        throw new Error('Booking inventory could not be released consistently.');
      }

      this.#database.exec('COMMIT');
      return this.findBookingByReference(reference);
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async expirePendingBookings(cutoff, expiredAt) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const pending = this.#database.prepare(`
        SELECT reference, tier_id AS tierId, quantity
        FROM bookings
        WHERE status = 'pending' AND julianday(created_at) <= julianday(?)
      `).all(cutoff);
      const expired = [];
      const update = this.#database.prepare(`
        UPDATE bookings SET status = 'cancelled', expired_at = ?
        WHERE reference = ? AND status = 'pending'
          AND julianday(created_at) <= julianday(?)
      `);
      const release = this.#database.prepare(`
        UPDATE ticket_tiers SET sold = sold - ?
        WHERE id = ? AND sold >= ?
      `);
      for (const booking of pending) {
        if (Number(update.run(expiredAt, booking.reference, cutoff).changes) !== 1) continue;
        if (Number(release.run(booking.quantity, booking.tierId, booking.quantity).changes) !== 1) {
          throw new Error('Expired booking inventory could not be released consistently.');
        }
        expired.push({ tierId: booking.tierId, reference: booking.reference });
      }
      this.#database.exec('COMMIT');
      return expired;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async joinWaitlist(entry) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const tier = this.#database.prepare(`
        SELECT capacity, sold FROM ticket_tiers WHERE id = ? AND event_id = ?
      `).get(entry.tierId, entry.eventId);
      if (!tier) throw new DomainError('Ticket tier was not found for this event.', 'NOT_FOUND');
      if (tier.capacity > tier.sold) {
        throw new DomainError('The ticket tier is not sold out.', 'NOT_SOLD_OUT');
      }
      const activeEntry = this.#database.prepare(`
        SELECT id FROM waitlist_entries
        WHERE tier_id = ? AND user_id = ? AND status IN ('waiting', 'offered')
      `).get(entry.tierId, entry.userId);
      if (activeEntry) {
        throw new DomainError('You are already on this waitlist.', 'ALREADY_ON_WAITLIST');
      }
      this.#database.prepare('INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)').run(entry.userId, 'attendee');
      this.#database.prepare(`
        INSERT INTO waitlist_entries (id, event_id, tier_id, user_id, quantity, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'waiting', ?)
      `).run(
        entry.id,
        entry.eventId,
        entry.tierId,
        entry.userId,
        entry.quantity,
        entry.createdAt,
      );
      this.#database.exec('COMMIT');
      return entry;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async listWaitlistForUser(userId) {
    return this.#database.prepare(`
      SELECT w.id, w.event_id AS eventId, w.tier_id AS tierId,
        w.user_id AS userId, w.quantity, w.status, w.created_at AS createdAt,
        w.offer_expires_at AS offerExpiresAt, w.booking_reference AS bookingReference,
        e.title AS eventTitle, e.event_date AS eventDate, t.name AS tierName
      FROM waitlist_entries w
      JOIN events e ON e.id = w.event_id
      JOIN ticket_tiers t ON t.id = w.tier_id
      WHERE w.user_id = ?
      ORDER BY w.rowid DESC
    `).all(userId).map(waitlistEntryFromRow);
  }

  async findWaitlistEntryById(id) {
    return waitlistEntryFromRow(this.#database.prepare(`
      SELECT w.id, w.event_id AS eventId, w.tier_id AS tierId,
        w.user_id AS userId, w.quantity, w.status, w.created_at AS createdAt,
        w.offer_expires_at AS offerExpiresAt, w.booking_reference AS bookingReference,
        e.title AS eventTitle, e.event_date AS eventDate, t.name AS tierName
      FROM waitlist_entries w
      JOIN events e ON e.id = w.event_id
      JOIN ticket_tiers t ON t.id = w.tier_id
      WHERE w.id = ?
    `).get(id));
  }

  async offerNextWaitlistEntry(tierId, now, offerExpiresAt) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const existingOffer = this.#database.prepare(`
        SELECT id FROM waitlist_entries WHERE tier_id = ? AND status = 'offered'
      `).get(tierId);
      if (existingOffer) {
        this.#database.exec('COMMIT');
        return undefined;
      }

      const next = this.#database.prepare(`
        SELECT id, event_id AS eventId, tier_id AS tierId, user_id AS userId,
          quantity, status, created_at AS createdAt
        FROM waitlist_entries
        WHERE tier_id = ? AND status = 'waiting'
        ORDER BY created_at, rowid
        LIMIT 1
      `).get(tierId);
      if (!next) {
        this.#database.exec('COMMIT');
        return undefined;
      }

      const reservation = this.#database.prepare(`
        UPDATE ticket_tiers SET sold = sold + ?
        WHERE id = ? AND capacity - sold >= ?
      `).run(next.quantity, tierId, next.quantity);
      if (Number(reservation.changes) !== 1) {
        this.#database.exec('COMMIT');
        return undefined;
      }
      this.#database.prepare(`
        UPDATE waitlist_entries SET status = 'offered', offer_expires_at = ?
        WHERE id = ? AND status = 'waiting'
      `).run(offerExpiresAt, next.id);
      this.#database.exec('COMMIT');
      return { ...next, status: 'offered', offerExpiresAt, offeredAt: now };
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async expireWaitlistOffers(now) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const offers = this.#database.prepare(`
        SELECT id, tier_id AS tierId, quantity FROM waitlist_entries
        WHERE status = 'offered' AND julianday(offer_expires_at) <= julianday(?)
      `).all(now);
      const expire = this.#database.prepare(`
        UPDATE waitlist_entries SET status = 'expired'
        WHERE id = ? AND status = 'offered'
          AND julianday(offer_expires_at) <= julianday(?)
      `);
      const release = this.#database.prepare(`
        UPDATE ticket_tiers SET sold = sold - ?
        WHERE id = ? AND sold >= ?
      `);
      const expired = [];
      for (const offer of offers) {
        if (Number(expire.run(offer.id, now).changes) !== 1) continue;
        if (Number(release.run(offer.quantity, offer.tierId, offer.quantity).changes) !== 1) {
          throw new Error('Expired waitlist inventory could not be released consistently.');
        }
        expired.push({ id: offer.id, tierId: offer.tierId });
      }
      this.#database.exec('COMMIT');
      return expired;
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async acceptWaitlistOffer(id, userId, now, booking) {
    this.#database.exec('BEGIN IMMEDIATE');
    try {
      const entry = this.#database.prepare(`
        SELECT id, event_id AS eventId, tier_id AS tierId, user_id AS userId,
          quantity, status, offer_expires_at AS offerExpiresAt
        FROM waitlist_entries WHERE id = ?
      `).get(id);
      if (!entry || entry.userId !== userId) {
        throw new DomainError('Waitlist offer was not found.', 'NOT_FOUND');
      }
      if (entry.status !== 'offered') {
        throw new DomainError('This waitlist entry has no active offer.', 'INVALID_STATE');
      }
      if (Date.parse(entry.offerExpiresAt) <= Date.parse(now)) {
        this.#database.prepare(`
          UPDATE waitlist_entries SET status = 'expired'
          WHERE id = ? AND status = 'offered'
        `).run(id);
        const release = this.#database.prepare(`
          UPDATE ticket_tiers SET sold = sold - ?
          WHERE id = ? AND sold >= ?
        `).run(entry.quantity, entry.tierId, entry.quantity);
        if (Number(release.changes) !== 1) {
          throw new Error('Expired waitlist inventory could not be released consistently.');
        }
        this.#database.exec('COMMIT');
        return { expired: true, tierId: entry.tierId };
      }

      this.#database.prepare('INSERT OR IGNORE INTO users (id, role) VALUES (?, ?)').run(userId, 'attendee');
      this.#database.prepare(`
        INSERT INTO bookings (
          id, reference, event_id, tier_id, user_id, quantity, total_cents,
          status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
      `).run(
        booking.id,
        booking.reference,
        booking.eventId,
        booking.tierId,
        booking.userId,
        booking.quantity,
        booking.totalCents,
        booking.createdAt,
      );
      this.#database.prepare(`
        UPDATE waitlist_entries SET status = 'accepted', booking_reference = ?
        WHERE id = ? AND status = 'offered'
      `).run(booking.reference, id);
      this.#database.exec('COMMIT');
      return { booking };
    } catch (error) {
      this.#database.exec('ROLLBACK');
      throw error;
    }
  }

  async checkInBooking(reference, eventId, checkedInAt) {
    const update = this.#database.prepare(`
      UPDATE bookings SET status = 'checked_in', checked_in_at = ?
      WHERE reference = ? AND event_id = ? AND status = 'paid'
    `).run(checkedInAt, reference, eventId);
    if (Number(update.changes) === 1) {
      return { outcome: 'checked_in', reference, eventId, checkedInAt };
    }

    const booking = this.#database.prepare(`
      SELECT event_id AS eventId, status, checked_in_at AS checkedInAt
      FROM bookings WHERE reference = ?
    `).get(reference);
    if (!booking) return { outcome: 'invalid' };
    if (booking.eventId !== eventId) return { outcome: 'wrong_event' };
    if (booking.status === 'checked_in') {
      return { outcome: 'already_checked_in', checkedInAt: booking.checkedInAt };
    }
    return { outcome: 'invalid' };
  }

  close() {
    this.#database.close();
  }
}