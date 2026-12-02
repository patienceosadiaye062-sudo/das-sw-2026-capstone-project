# Security checklist

- [x] Keep `TOKEN_SECRET` and `TICKET_TOKEN_SECRET` out of Git; use separate,
  randomly generated values of at least 32 bytes.
- [x] The login token contains account identity and role. A ticket QR token
  contains only its booking reference and issued-at time, signed with
  HMAC-SHA256 and verified with a constant-time signature comparison.
- [x] Require the staff role for check-in. Accept only paid bookings for the
  selected event, and atomically change `paid` to `checked_in` so simultaneous
  scans cannot both succeed.
- [x] Apply a same-origin Content Security Policy, `X-Content-Type-Options`,
  and `Referrer-Policy` to API and static responses.
- [x] Rate-limit login and check-in attempts by the connecting IP address.
- [x] Store passwords as salted scrypt hashes. Do not send or store mock payment
  card numbers.
- [x] Keep the vendored QR encoder isolated: treat it as a rendering dependency
  and pass it only the signed ticket token.

Before a demo, confirm `.env` is ignored, both secrets are present and
different, `npm test` passes, and a paid ticket can be scanned only once at
the correct event.
