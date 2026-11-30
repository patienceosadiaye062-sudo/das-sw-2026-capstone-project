# Build 8: Refunds, waitlist, expiry

**Status: Complete**

## Deliverables

- Refund quotes and paid-booking cancellation with the 7-day / 2-day policy.
- A FIFO waitlist with 10-minute offers that reserve inventory until accepted or
  expired.
- Ten-minute unpaid booking holds, expired by a periodic maintenance job.
- Browser UI for cancellation confirmation, sold-out waitlist joins, and timed
  offer acceptance.
- Focused domain, repository, API, and frontend tests for the Build 8 rules.

## Definition of done

- Refund boundary tests cover exactly 7 days, 6 days 23 hours, exactly 2 days,
  and 1 day 23 hours; cents are rounded down.
- Tests cover cancellation twice, FIFO offers, offer expiry and promotion, and
  expiry of an unpaid booking without changing a paid booking.
- The attendee sees a refund amount before confirming cancellation.
- Sold-out event tiers provide a waitlist action, and attendees can see and
  accept a timed offer from My Tickets.
- Run `npm test` to verify the suite.

## Debugging exercise

### SQLite waitlist join failed for a new attendee

**Symptom:** A waitlist integration test failed when a direct service caller
joined with an attendee ID that had not been created through signup. The
in-memory repository accepted the entry, but SQLite rejected it.

**Investigation:** The test created and paid for a booking as one attendee,
then joined the waitlist as a different attendee. Unlike the authenticated
browser flow, this direct service call did not create an account row first.
The SQLite schema requires every `waitlist_entries.user_id` to reference an
existing `users.id`, so the test exposed a mismatch between the repository
implementations.

**Root cause:** SQLite's `joinWaitlist` persisted the waitlist entry without
first ensuring that its attendee existed in `users`. The foreign-key
constraint correctly prevented an orphaned waitlist entry.

**Fix:** Within the same transaction, `joinWaitlist` now inserts the attendee
with `INSERT OR IGNORE` before inserting the waitlist entry. Existing accounts
are left unchanged, while direct service callers get the same persistence
behavior as booking callers.

**Regression coverage:** `test/sqliteRepository.test.js` now exercises the
direct join, cancellation that offers the freed seat, and offer acceptance.
It verifies the offer is persisted, inventory remains reserved, and the
accepted booking belongs to the waitlisted attendee. The full `npm test` suite
is the final verification.
