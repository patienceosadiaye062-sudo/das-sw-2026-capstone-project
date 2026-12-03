# Gather Event Ticketing

A plain JavaScript event-ticketing app using Node.js, SQLite, and the built-in
HTTP server. Requires Node.js 22.13 or newer.

## Run locally

Set two independent, randomly generated secrets in your shell. Each must be
at least 32 bytes; never commit them.

```powershell
$env:TOKEN_SECRET = 'replace-with-a-random-login-secret-of-32-bytes-or-more'
$env:TICKET_TOKEN_SECRET = 'replace-with-a-different-random-ticket-secret'
npm start
```

Open `http://localhost:3000`. The app creates the SQLite database under
`data/` and ensures the published sample events are present at startup. The
required environment variable names are listed above; Node does not load
`.env` files automatically.

## Run tests

```powershell
npm test
```

The test suite uses Node's built-in test runner and SQLite support; no
third-party packages are required.

## Build 9 status

The Build 9 API, staff check-in, security controls, QR encoder, and tests are
implemented. Paid bookings display a signed check-in QR code on
`/tickets.html`. The staff browser flow was verified, including a successful
first scan and rejection of a repeated scan. The GitHub workflow must pass on
an explicit push before all external Build 9 acceptance items are complete.

## Demo flow

1. Sign up as an organizer at `/login.html`, create an event, add a tier, and
   publish it from `/organizer.html`.
2. Sign up as an attendee, book a ticket, and complete the mock payment.
3. Sign up as staff and open `/checkin.html`. Select the event and scan or
   paste the ticket code. A second scan must be rejected and show the original
   check-in time.

The separate React/Vite frontend is in [event-ui](./event-ui/); its setup is
documented in [event-ui/README.md](./event-ui/README.md).

See [Build 9](./docs/build-9.md) and the [security checklist](./docs/security-checklist.md)
for the acceptance criteria and demo safeguards.
