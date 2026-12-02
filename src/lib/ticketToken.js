import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const MAX_REFERENCE_LENGTH = 128;

function requireSecret(secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret) < 32) {
    throw new Error('TICKET_TOKEN_SECRET must contain at least 32 bytes.');
  }
}

function invalidTicket() {
  throw new DomainError('Ticket code is invalid.', 'INVALID_TICKET');
}

function timestampMilliseconds(value) {
  const timestamp = value instanceof Date ? value.getTime() : Number(value);
  if (!Number.isSafeInteger(timestamp) || timestamp < 0) {
    throw new TypeError('Ticket token time must be a non-negative whole number of milliseconds.');
  }
  return timestamp;
}

function decodeBase64Url(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) invalidTicket();
  const decoded = Buffer.from(value, 'base64url');
  if (decoded.toString('base64url') !== value) invalidTicket();
  return decoded;
}

export function signTicketToken(reference, secret, { now = Date.now() } = {}) {
  requireSecret(secret);
  if (
    typeof reference !== 'string' ||
    reference.trim() !== reference ||
    reference.length === 0 ||
    reference.length > MAX_REFERENCE_LENGTH
  ) {
    throw new TypeError('A valid booking reference is required.');
  }

  const issuedAt = Math.floor(timestampMilliseconds(now) / 1000);
  const payload = Buffer.from(JSON.stringify({ reference, issuedAt })).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyTicketToken(token, secret, { now = Date.now() } = {}) {
  requireSecret(secret);
  if (typeof token !== 'string' || token.length > 2048) invalidTicket();
  const parts = token.split('.');
  if (parts.length !== 2) invalidTicket();

  const payloadBytes = decodeBase64Url(parts[0]);
  const suppliedSignature = decodeBase64Url(parts[1]);
  const expectedSignature = createHmac('sha256', secret).update(parts[0]).digest();
  if (
    suppliedSignature.length !== expectedSignature.length ||
    !timingSafeEqual(suppliedSignature, expectedSignature)
  ) invalidTicket();

  let payload;
  try {
    payload = JSON.parse(payloadBytes.toString('utf8'));
  } catch {
    invalidTicket();
  }
  const keys = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? Object.keys(payload).sort()
    : [];
  if (
    keys.length !== 2 ||
    keys[0] !== 'issuedAt' ||
    keys[1] !== 'reference' ||
    typeof payload.reference !== 'string' ||
    payload.reference.trim() !== payload.reference ||
    payload.reference.length === 0 ||
    payload.reference.length > MAX_REFERENCE_LENGTH ||
    !Number.isSafeInteger(payload.issuedAt) ||
    payload.issuedAt < 0 ||
    payload.issuedAt > Math.floor(timestampMilliseconds(now) / 1000)
  ) invalidTicket();

  return { reference: payload.reference, issuedAt: payload.issuedAt };
}
