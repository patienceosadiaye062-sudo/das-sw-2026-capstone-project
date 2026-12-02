## Build 1 — Domain core

### Prompt 1 — Read the project brief

- **Asked:** Read `README.md` and `docs/build-1.md` before writing anything.
- **What came back:** `README.md` was not present in the workspace, and `docs/build-1.md` was empty.
- **What was wrong or changed:** The requested brief files did not provide readable requirements, so the Build 1 description supplied in the task was used as the specification.

### Prompt 2 — Build the domain core

- **Asked:** Implement the Build 1 terminal domain core: validated events, tiers, bookings and cancellations; a linked-list FIFO waitlist; secure IDs/references; a demo; and a Map-versus-Array lookup benchmark.
- **What came back:** Added the domain modules and both scripts. The existing `package.json` already had `"type": "module"` and the requested npm scripts.
- **What was wrong or changed:** Focused checks caught `null` inputs causing native `TypeError`s instead of `DomainError`s, so the inventory entry points now validate object inputs. Booking totals are also checked for safe-integer overflow. Added an explicit next-waitlist lookup so the demo can name the first person without removing them from the queue.

## Build 2 — Search, sorting, backlog, first tests

### Prompt 1 — Implement Build 2

- **Asked:** Add event creation/publication and summaries, stable merge sort, pure event search/filter/sort functions, Build 2 acceptance tests, and an `npm test` script, following the Build 2 brief supplied in the task.
- **What came back:** Added the event search and sorting modules, completed the inventory lifecycle for Build 2, and added automated tests.
- **What was wrong or changed:** The workspace's `docs/build-2.md` was empty, and `README.md` and `docs/user-stories.md` were absent. Used the acceptance criteria supplied in the prompt, wrote them into `docs/build-2.md`, and logged the missing inputs here. The terminal demo now creates an event with the required Build 2 fields.

### Prompt 2 — Review, separate tests, and verify Build 2

- **Asked:** Read the Build 2 code and supplied specification, align `docs/build-2.md` with its required sections, separate tests into individual files, and verify the behavior.
- **What came back:** The implementation and demo passed their checks, but booking did not require a published event and all tests were combined in one file.
- **What was wrong or changed:** Added an `INVALID_STATE` rejection for draft-event bookings with an inventory-unchanged test, and updated the demo to publish before selling. Organized the tests into `inventory.test.js`, `eventSearch.test.js`, and `sorting.test.js`, with descriptive test names and no story-code prefixes. Rewrote `docs/build-2.md` to match the supplied specification. A backlog document was added and later removed at the user's request. `npm test` discovers and passes all 27 tests across the three files.

## Build 3 — Architecture, state machine, server skeleton

### Prompt 1 — Implement Build 3

- **Asked:** Add architecture and state diagrams, a booking transition state machine, a Node HTTP router/server with `/health`, safe static files, JSON 400/404 errors, a configurable port, and built-in tests.
- **What came back:** Added the Build 3 domain, HTTP, config, server, documentation, static page, and test files.
- **What was wrong or changed:** The existing `docs/build-3.md` was empty, and `README.md` and `docs/user-stories.md` were not present (the latter had been removed at the user's request). Followed the Build 3 specification included in the prompt and documented that Build 3 introduces no new product stories.

### Prompt 2 — Review and verify Build 3

- **Asked:** Check every state transition and server requirement, run the tests, and verify the actual `npm start` server responds on `/health`.
- **What came back:** All required behaviors passed; the live health endpoint returned HTTP 200 with `{"status":"ok"}`.
- **What was wrong or changed:** Review found inherited JavaScript object property names could be treated as booking states. Transition lookup now checks own keys, and tests cover those names. Added a check that internal errors do not expose stack details. All 42 tests pass; the Build 1 demo and whitespace/syntax checks pass as well.

## Build 4 — Working REST API (in memory)

### Prompt 1 — Implement Build 4

- **Asked:** Add an asynchronous in-memory repository, event and booking
  services, mock payment, REST routes, API examples, and API-level tests while
  following the project layer rules.
- **What came back:** Added the repository, services, mock payment gateway,
  route registration and OpenAPI document, connected them to the HTTP server,
  and added API tests and `curl` examples.
- **What was wrong or changed:** The requested `README.md` and
  `docs/user-stories.md` files do not exist in this workspace. The supplied
  Build 4 prompt and the existing Build 2 criteria were used as the
  specification, and the missing-input note was recorded in `docs/build-4.md`.
  The mock gateway accepts only a boolean `decline` flag and no card details.
- **Follow-up:** Build 4 initially documented only `curl` examples. The user
  noted Hoppscotch should be included; expanded the served OpenAPI document and
  added Hoppscotch import instructions to the API examples and Build 4 checklist.
- **Follow-up:** The user clarified they expected Hoppscotch import files.
  Added a Hoppscotch collection and local environment at the repository root,
  documented their import/use, and added a test that checks the files and
  workflow requests.
- **Correction:** The user clarified both Hoppscotch files should be under
  `docs/hoppscotch/`; moved them there and updated their links and test paths.

## Build 5 — SQLite and the overselling fix

### Prompt 1 — Move API data to SQLite and fix overselling

- **Asked:** Read the project brief and all of `src/`, add a constrained SQLite schema and repository, persist API data, seed sample events, and demonstrate 50 simultaneous requests for one seat. Then make the reservation atomic and add a test that fails if the fix is removed.
- **What came back:** This workspace has no `README.md` or `docs/user-stories.md`, and `docs/build-5.md` was empty. The API still used only `MemoryRepository`; booking checked the tier and saved it in a later operation. Node 24.21.0 supports the built-in `node:sqlite` module.
- **What was wrong or changed:** Added SQLite storage with parameterized statements and schema constraints. Booking reservation and booking insertion now run transactionally around one conditional capacity update. The memory repository also implements atomic reservation for API tests. Added a 50-request oversell test and a demo that compares the old read/check/write behavior with the fixed SQLite behavior, a seed command, and close/reopen persistence tests. The database creates organizer and attendee user rows as records are written because the current API identifies users by `x-user-id` and does not yet have signup or user creation routes. The supplied Build 5 brief was used instead of the missing project files.

## Build 6 — Frontend on mock data

### Prompt 1 — Build the attendee website

- **Asked:** Read `README.md`, `docs/user-stories.md`, `docs/build-6.md` and
  `docs/api-examples.md`, then build the plain HTML/CSS/ES-module frontend
  with browsing, event details, booking, countdown and mock payment.
- **What came back:** `README.md` and `docs/user-stories.md` are absent, and
  `docs/build-6.md` was empty. The provided task text and the existing
  `docs/api-examples.md` were used as the specification.
- **What was wrong or changed:** The backend's real mock-payment API accepts a
  `decline` boolean and does not accept card details. The frontend maps a
  test-card number ending in `0000` to that boolean locally; no card number is
  sent or stored. Prices are formatted from cents, so `250000` displays as
  NGN 2,500.00. Added the missing Build 6 checklist and tests for event
  filtering, invalid quantities, sold-out tiers, and declined-payment retry.

## Build 7 — Login, roles and connected app

### Prompt 1 — Implement Build 7

- **Asked:** Add password hashing, signed expiring tokens, authentication,
  server-enforced roles and ownership, authenticated booking lists, and connect
  the browser to the API with login, tickets, and organizer screens.
- **What came back:** Added the authentication modules and routes, extended both
  repositories for accounts and user booking lists, replaced the mock browser
  API with `fetch`, and added the requested pages and tests.
- **What was wrong or changed:** `README.md` and `docs/user-stories.md` are
  absent, and `docs/build-7.md` was empty. Used the Build 7 criteria provided
  in the task and recorded them in `docs/build-7.md`. Existing user rows are
  migrated by adding nullable email/hash columns so prior event/booking data
  remains intact. The server requires `TOKEN_SECRET` (at least 32 bytes); the
  mock card UI sends only the gateway's boolean decline flag.

## Build 8 — Refunds, waitlist, and expiry

### Prompt 1 — Implement Build 8

- **Asked:** Read the Build 8 requirements and all source/test files; implement
  the refund policy, paid cancellation, FIFO timed waitlist offers, unpaid
  booking expiry, browser controls, and focused tests.
- **What came back:** Added an injectable clock, 7-day / 2-day refund policy,
  idempotent mock refunds, atomic booking cancellation and inventory release,
  persisted waitlist state and reserved seat offers, a maintenance job, and
  attendee UI for cancellation preview, joining and accepting offers, and
  paying accepted bookings. Both booking holds and waitlist offers are ten
  minutes, confirmed by the user.
- **What was wrong or changed:** The workspace has no `README.md`,
  `docs/user-stories.md`, or instructor-provided debugging exercise file, and
  `docs/build-8.md` was empty. Used the complete requirements supplied in the
  prompt and documented the missing debugging exercise in `docs/build-8.md`.
  The first SQLite waitlist integration test exposed that direct service
  callers could submit an attendee identity without an existing users row;
  the repository now creates that attendee row consistently with its booking
  behavior.
- **Verification:** `npm test` passes all 77 tests. A browser walkthrough
  signed up an organizer, published a one-seat event, booked and paid as an
  attendee, joined the sold-out waitlist as a second attendee, cancelled to
  release the seat, accepted the timed offer, and paid the resulting booking.

## Build 9 — QR check-in, security, CI, demo-ready

### Prompt 1 — Implement Build 9

- **Asked:** Add signed QR ticket tokens, staff-only check-in with rejection
  of forged, wrong-event, cancelled and repeated scans, atomic duplicate
  protection, security headers, IP rate limiting, CI, and demo documentation.
- **What came back:** Added the signed ticket-token API, check-in service and
  page, atomic SQLite admission, security headers, rate limiting, CI workflow,
  environment example, and security checklist.
- **What was wrong or changed:** The requested vendored `public/js/qr.js` was
  missing. After the user asked for it to be created, added a self-contained
  byte-mode QR encoder (versions 1–10, level L) and wired paid tickets to
  render signed tokens on a canvas. A finder-pattern test caught an offset in
  the initial drawing coordinates; corrected the placement before proceeding.
  The first check-in test run also exposed a mismatch between the repository's
  internal outcome and the public API response; the route now returns the
  documented `status` shape. A wrong-role test initially expected 404, but the
  role guard correctly returns 403, so the test now asserts the intended
  authorization response.
- **Verification:** All 93 root test-suite tests pass locally. The React/Vite
  app builds, and browser walkthroughs completed signup, event browsing,
  booking, and mock payment. A browser staff flow verified a successful first
  scan and an `ALREADY_CHECKED_IN` response on a repeated scan. The GitHub
  Actions workflow still needs verification after an explicit push; no push was
  made during local completion.