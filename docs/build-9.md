# Build 9: QR check-in, security, CI, demo-ready

Build 9 adds signed ticket tokens, staff check-in, replay protection, web
security controls, and CI to the Build 8 ticketing application.

## Acceptance criteria

- [x] A paid booking can receive a signed token containing only its booking
  reference and issued-at time.
- [x] Only staff can check in a ticket. Invalid signatures, wrong-event codes,
  cancelled bookings, and repeated scans are rejected.
- [x] SQLite check-in is one conditional update, so simultaneous scans admit
  exactly one staff request.
- [x] Login and check-in requests are rate-limited per IP. Security headers
  are set on HTTP responses.
- [x] GitHub Actions is configured to run `npm test` on pushes and pull
  requests.
- [x] Required environment variables, a security checklist, and this build's
  AI log entry are documented.
- [x] A paid booking displays its signed QR code in the browser.
- [x] The end-to-end attendee-to-staff browser scan flow succeeds, including
  rejection of a repeated scan.
- [x] Startup seeds 985 varied published sample events, including low-stock
  and sold-out events. The home page shows 20 at a time with a Show more
  button and total match count.
- [ ] The CI workflow has passed on a GitHub push.

## Remaining verification

The local QR encoder in `public/js/qr.js` supports byte-mode QR codes at
error-correction level L through version 10, with no runtime package. The
ticket page requests an owner's signed token and renders it to a canvas.
The React/Vite event UI also lives under `event-ui/`. The remaining external
acceptance item is confirming the GitHub Actions run after a push. No push
is made as part of the local Build 9 completion.

## Verification

`npm test` covers token forgery, wrong role, cancelled booking, duplicate
scan, simultaneous scan, rate limiting, and QR matrix rendering. All 93 tests
pass locally. Sample-event tests verify that all 985 seeded events are
published and that rerunning the seed does not duplicate them. The React/Vite
production build succeeds. A browser walkthrough verified attendee signup, a
paid booking and signed QR token, staff check-in, and rejection of a repeated
scan. The GitHub Actions workflow still needs a successful run after an
explicit push.