import { BOOKING_HOLD_MS } from '../domain/durations.js';
import { systemClock } from '../lib/clock.js';

export { BOOKING_HOLD_MS };

export function createMaintenanceJob({
  repository,
  waitlistService,
  clock = systemClock,
  holdDurationMs = BOOKING_HOLD_MS,
}) {
  if (!repository) throw new TypeError('A maintenance repository is required.');
  if (!waitlistService) throw new TypeError('A waitlist service is required.');
  if (!Number.isSafeInteger(holdDurationMs) || holdDurationMs <= 0) {
    throw new TypeError('holdDurationMs must be a positive whole number of milliseconds.');
  }

  let running;
  return {
    async run() {
      if (running) return running;
      running = (async () => {
        const now = clock.now();
        const expiredOffers = await waitlistService.expireOffers();
        const expiredBookings = await repository.expirePendingBookings(
          new Date(now.getTime() - holdDurationMs).toISOString(),
          now.toISOString(),
        );
        for (const tierId of new Set(expiredBookings.map(({ tierId }) => tierId))) {
          await waitlistService.offerSeats(tierId);
        }
        return {
          offersExpired: expiredOffers.length,
          bookingsExpired: expiredBookings.length,
        };
      })();
      try {
        return await running;
      } finally {
        running = undefined;
      }
    },
  };
}
