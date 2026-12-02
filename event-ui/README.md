# Gather Event UI

This React/Vite app is a separate frontend for the ticketing API in the
repository root. It supports event search, event details, attendee sign-in,
ticket booking, mock payment, and joining a sold-out tier's waitlist.

## Run it

1. Start the API from the repository root. Set `TOKEN_SECRET` and
   `TICKET_TOKEN_SECRET` as described in the root [README](../README.md), then
   run `npm start`.
2. In this directory, install the UI dependencies and start Vite:

   ```powershell
   npm install
   npm run dev
   ```

3. Open the local URL printed by Vite. Its `/api` requests are proxied to
   `http://127.0.0.1:3000`.

The UI uses the API's mock payment endpoint and never requests card details.
