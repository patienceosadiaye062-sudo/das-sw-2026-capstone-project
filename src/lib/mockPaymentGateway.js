import { newReference } from '../domain/ids.js';

export function createMockPaymentGateway() {
  const refunds = new Map();
  const charges = new Map();
  return {
    async charge({ decline = false, reference } = {}) {
      if (typeof decline !== 'boolean') {
        throw new TypeError('decline must be a boolean.');
      }
      if (decline) return { status: 'declined' };
      if (typeof reference !== 'string' || reference.trim() === '') {
        return { status: 'succeeded' };
      }
      const existing = charges.get(reference);
      if (existing) return existing;
      const result = { status: 'succeeded', reference: `PAY-${newReference()}` };
      charges.set(reference, result);
      return result;
    },
    async refund({ reference, amountCents } = {}) {
      if (typeof reference !== 'string' || reference.trim() === '') {
        throw new TypeError('A booking reference is required for a refund.');
      }
      if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
        throw new TypeError('Refund amount must be a non-negative whole number of cents.');
      }

      const existing = refunds.get(reference);
      if (existing) {
        if (existing.amountCents !== amountCents) {
          throw new Error('A booking cannot be refunded for two different amounts.');
        }
        return { status: 'succeeded', reference: existing.reference };
      }

      const result = { amountCents, reference: `REF-${newReference()}` };
      refunds.set(reference, result);
      return { status: 'succeeded', reference: result.reference };
    },
  };
}
