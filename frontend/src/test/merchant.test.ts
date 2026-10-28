import { describe, it, expect } from 'vitest';
import {
  normalizePaymentCode,
  validatePaymentCode,
  validateRefundAmount,
  validateRefundReason,
  validateRefundNotes,
  validatePaymentRequestExpiry,
  validatePaymentRequestReference,
  validatePaymentRequestDescription,
  resolveRefundIdempotencyKey,
  resolvePayIdempotencyKey,
  computeRevenueSummary,
  getMerchantErrorMessage,
  RefundAttemptState,
  PayAttemptState,
} from '@/lib/merchant';
import { parseRupeesToPaise } from '@/lib/money';

describe('Rupees-to-Paise Helper Reuse in Merchant Context', () => {
  it('parses typical rupee inputs into exact integer paise', () => {
    expect(parseRupeesToPaise('100')).toEqual({ valid: true, paise: 10000 });
    expect(parseRupeesToPaise('250.50')).toEqual({ valid: true, paise: 25050 });
    expect(parseRupeesToPaise('0.99')).toEqual({ valid: true, paise: 99 });
    expect(parseRupeesToPaise('10000.00')).toEqual({ valid: true, paise: 1000000 });
  });

  it('rejects zero or negative rupee amounts', () => {
    const zero = parseRupeesToPaise('0');
    expect(zero.valid).toBe(false);
    expect(zero.error).toContain('greater than zero');

    const negative = parseRupeesToPaise('-50.00');
    expect(negative.valid).toBe(false);
    expect(negative.error).toContain('greater than zero');
  });

  it('rejects fractional paise (more than 2 decimal places)', () => {
    const invalidDecimal = parseRupeesToPaise('10.555');
    expect(invalidDecimal.valid).toBe(false);
    expect(invalidDecimal.error).toContain('2 decimal places');
  });

  it('rejects non-numeric inputs', () => {
    expect(parseRupeesToPaise('abc').valid).toBe(false);
    expect(parseRupeesToPaise('10,00').valid).toBe(false);
    expect(parseRupeesToPaise(null).valid).toBe(false);
    expect(parseRupeesToPaise('').valid).toBe(false);
  });
});

describe('Refund Amount Validation', () => {
  const refundablePaise = 50000; // ₹500.00 refundable

  it('allows full refund matching refundable balance exactly', () => {
    const res = validateRefundAmount(50000, refundablePaise);
    expect(res.valid).toBe(true);
  });

  it('allows partial refund less than refundable balance', () => {
    const res = validateRefundAmount(20000, refundablePaise);
    expect(res.valid).toBe(true);
  });

  it('rejects refund amount of zero or negative', () => {
    expect(validateRefundAmount(0, refundablePaise).valid).toBe(false);
    expect(validateRefundAmount(-100, refundablePaise).valid).toBe(false);
  });

  it('rejects refund amount exceeding refundable balance with clear message', () => {
    const res = validateRefundAmount(50001, refundablePaise);
    expect(res.valid).toBe(false);
    expect(res.error).toContain('cannot exceed refundable balance');
    expect(res.error).toContain('500.00');
  });

  it('rejects non-finite or non-integer paise', () => {
    expect(validateRefundAmount(NaN, refundablePaise).valid).toBe(false);
    expect(validateRefundAmount(123.45, refundablePaise).valid).toBe(false);
  });
});

describe('Refund Reason and Notes Validation', () => {
  it('requires a non-empty refund reason within 200 characters', () => {
    expect(validateRefundReason('').valid).toBe(false);
    expect(validateRefundReason('   ').valid).toBe(false);
    expect(validateRefundReason(null).valid).toBe(false);

    expect(validateRefundReason('Customer requested cancellation.').valid).toBe(true);
    expect(validateRefundReason('a'.repeat(200)).valid).toBe(true);
    expect(validateRefundReason('a'.repeat(201)).valid).toBe(false);
  });

  it('validates optional refund notes up to 500 characters', () => {
    expect(validateRefundNotes(undefined).valid).toBe(true);
    expect(validateRefundNotes('').valid).toBe(true);
    expect(validateRefundNotes('Order #123 damaged in transit').valid).toBe(true);
    expect(validateRefundNotes('a'.repeat(500)).valid).toBe(true);
    expect(validateRefundNotes('a'.repeat(501)).valid).toBe(false);
  });
});

describe('Payment Code Normalization and Validation', () => {
  it('normalizes codes by trimming, uppercasing, and stripping whitespace and hyphens', () => {
    expect(normalizePaymentCode('  7k9p4m2x8j3n  ')).toBe('7K9P4M2X8J3N');
    expect(normalizePaymentCode('7K9P-4M2X-8J3N')).toBe('7K9P4M2X8J3N');
    expect(normalizePaymentCode('7k9p 4m2x 8j3n')).toBe('7K9P4M2X8J3N');
    expect(normalizePaymentCode('')).toBe('');
    expect(normalizePaymentCode(null)).toBe('');
  });

  it('validates 12-character unambiguous code alphabet (no 0, O, 1, I, L)', () => {
    // Valid 12-char code
    const valid = validatePaymentCode('7K9P4M2X8J3N');
    expect(valid.valid).toBe(true);

    // Too short / too long
    expect(validatePaymentCode('7K9P4M').valid).toBe(false);
    expect(validatePaymentCode('7K9P4M2X8J3N99').valid).toBe(false);

    // Disallowed ambiguous characters: 0, O, 1, I, L
    expect(validatePaymentCode('7K9P0M2X8J3N').valid).toBe(false); // contains 0
    expect(validatePaymentCode('7K9POM2X8J3N').valid).toBe(false); // contains O
    expect(validatePaymentCode('7K9P1M2X8J3N').valid).toBe(false); // contains 1
    expect(validatePaymentCode('7K9PIM2X8J3N').valid).toBe(false); // contains I
    expect(validatePaymentCode('7K9PLM2X8J3N').valid).toBe(false); // contains L
  });
});

describe('Payment Request Creation Parameters Validation', () => {
  it('validates expiration between 5 and 1440 minutes', () => {
    expect(validatePaymentRequestExpiry(60).valid).toBe(true);
    expect(validatePaymentRequestExpiry(5).valid).toBe(true);
    expect(validatePaymentRequestExpiry(1440).valid).toBe(true);
    expect(validatePaymentRequestExpiry(4).valid).toBe(false);
    expect(validatePaymentRequestExpiry(1441).valid).toBe(false);
  });

  it('validates reference required and up to 80 chars', () => {
    expect(validatePaymentRequestReference('').valid).toBe(false);
    expect(validatePaymentRequestReference('INV-2026-001').valid).toBe(true);
    expect(validatePaymentRequestReference('A'.repeat(80)).valid).toBe(true);
    expect(validatePaymentRequestReference('A'.repeat(81)).valid).toBe(false);
  });

  it('validates description optional up to 140 chars', () => {
    expect(validatePaymentRequestDescription(undefined).valid).toBe(true);
    expect(validatePaymentRequestDescription('').valid).toBe(true);
    expect(validatePaymentRequestDescription('A'.repeat(140)).valid).toBe(true);
    expect(validatePaymentRequestDescription('A'.repeat(141)).valid).toBe(false);
  });
});

describe('Revenue Figures Mapping', () => {
  it('correctly maps Gross, Refunded, and Net = Gross - Refunded with 0 fees', () => {
    const summary = computeRevenueSummary(500000, 125000); // Gross ₹5,000, Refunded ₹1,250
    expect(summary.grossMinor).toBe(500000);
    expect(summary.refundedMinor).toBe(125000);
    expect(summary.netMinor).toBe(375000); // ₹3,750 net
  });

  it('handles zero refunds correctly (Net equals Gross)', () => {
    const summary = computeRevenueSummary(250000, 0);
    expect(summary.grossMinor).toBe(250000);
    expect(summary.refundedMinor).toBe(0);
    expect(summary.netMinor).toBe(250000);
  });

  it('handles zero activity honestly', () => {
    const summary = computeRevenueSummary(0, 0);
    expect(summary.grossMinor).toBe(0);
    expect(summary.refundedMinor).toBe(0);
    expect(summary.netMinor).toBe(0);
  });
});

describe('Idempotency Key Reuse Rules', () => {
  const mockUuidGenerator = () => 'new-uuid-1234';

  it('reuses refund idempotency key on network failure with identical parameters', () => {
    const previousAttempt: RefundAttemptState = {
      params: {
        transactionId: 'tx-1',
        amountMinor: 5000,
        reason: 'Customer return',
        notes: 'Defective item',
      },
      idempotencyKey: 'existing-key-abcd',
      failedDueToNetwork: true,
    };

    const sameParams = {
      transactionId: 'tx-1',
      amountMinor: 5000,
      reason: 'Customer return',
      notes: 'Defective item',
    };

    const result = resolveRefundIdempotencyKey(previousAttempt, sameParams, mockUuidGenerator);
    expect(result.reused).toBe(true);
    expect(result.idempotencyKey).toBe('existing-key-abcd');
  });

  it('generates a fresh key if refund parameters change even after network failure', () => {
    const previousAttempt: RefundAttemptState = {
      params: {
        transactionId: 'tx-1',
        amountMinor: 5000,
        reason: 'Customer return',
      },
      idempotencyKey: 'existing-key-abcd',
      failedDueToNetwork: true,
    };

    const differentAmountParams = {
      transactionId: 'tx-1',
      amountMinor: 4000, // changed amount
      reason: 'Customer return',
    };

    const result = resolveRefundIdempotencyKey(previousAttempt, differentAmountParams, mockUuidGenerator);
    expect(result.reused).toBe(false);
    expect(result.idempotencyKey).toBe('new-uuid-1234');
  });

  it('reuses pay idempotency key on network retry with identical payment code', () => {
    const previousAttempt: PayAttemptState = {
      params: { code: '7K9P4M2X8J3N' },
      idempotencyKey: 'pay-key-9999',
      failedDueToNetwork: true,
    };

    const result = resolvePayIdempotencyKey(previousAttempt, { code: '7k9p-4m2x-8j3n' }, mockUuidGenerator);
    expect(result.reused).toBe(true);
    expect(result.idempotencyKey).toBe('pay-key-9999');
  });

  it('generates a fresh pay key if code changes', () => {
    const previousAttempt: PayAttemptState = {
      params: { code: '7K9P4M2X8J3N' },
      idempotencyKey: 'pay-key-9999',
      failedDueToNetwork: true,
    };

    const result = resolvePayIdempotencyKey(previousAttempt, { code: 'ABCD2345EFGH' }, mockUuidGenerator);
    expect(result.reused).toBe(false);
    expect(result.idempotencyKey).toBe('new-uuid-1234');
  });
});

describe('Merchant Error Code Mapping', () => {
  it('maps domain errors to friendly titles and messages', () => {
    const refundExceeds = getMerchantErrorMessage({ code: 'REFUND_EXCEEDS_REFUNDABLE' });
    expect(refundExceeds.title).toContain('Refund Exceeds');

    const insufficientFunds = getMerchantErrorMessage({ code: 'INSUFFICIENT_FUNDS' });
    expect(insufficientFunds.title).toBe('Insufficient Balance');

    const notFound = getMerchantErrorMessage({ code: 'PAYMENT_REQUEST_NOT_FOUND' });
    expect(notFound.title).toBe('Payment Request Not Found');

    const expired = getMerchantErrorMessage({ code: 'PAYMENT_REQUEST_EXPIRED' });
    expect(expired.title).toBe('Payment Request Expired');

    const network = getMerchantErrorMessage({ code: 'NETWORK_ERROR' });
    expect(network.isNetworkError).toBe(true);
  });
});
