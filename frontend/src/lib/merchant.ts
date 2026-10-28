/**
 * Merchant, Payment Request, Refund and Revenue Helpers
 * Implements deterministic rules for:
 * 1. Payment code normalization and validation
 * 2. Refund validation (amount, reason, notes)
 * 3. Payment request creation validation
 * 4. Idempotency-key generation & reuse on network failures
 * 5. Friendly error mapping with correlation IDs
 * 6. Revenue metrics calculation
 */

import { formatINR } from './money';

export interface RefundAttemptParams {
  transactionId: string;
  amountMinor: number;
  reason: string;
  notes?: string;
}

export interface RefundAttemptState {
  params: RefundAttemptParams;
  idempotencyKey: string;
  failedDueToNetwork?: boolean;
}

export interface PayAttemptParams {
  code: string;
}

export interface PayAttemptState {
  params: PayAttemptParams;
  idempotencyKey: string;
  failedDueToNetwork?: boolean;
}

/**
 * Normalizes payment request code:
 * Trims whitespace, uppercases, removes internal hyphens and spaces.
 */
export function normalizePaymentCode(code: string | null | undefined): string {
  if (!code) return '';
  return code.trim().toUpperCase().replace(/[\s-]/g, '');
}

/**
 * Validates a normalized 12-character payment code.
 * Backend alphabet: uppercase letters and digits excluding 0, O, 1, I, L.
 */
export function validatePaymentCode(code: string | null | undefined): {
  valid: boolean;
  error?: string;
} {
  const normalized = normalizePaymentCode(code);
  if (!normalized) {
    return { valid: false, error: 'Payment code is required.' };
  }
  if (normalized.length !== 12) {
    return { valid: false, error: 'Payment code must be exactly 12 characters.' };
  }
  // Check unambiguous character set (no 0, O, 1, I, L)
  if (!/^[2-9A-HJKMNP-Z]{12}$/.test(normalized)) {
    return {
      valid: false,
      error: 'Invalid payment code format. Please check for typos.',
    };
  }
  return { valid: true };
}

/**
 * Validates refund amount against refundable minor balance.
 */
export function validateRefundAmount(
  amountPaise: number,
  refundablePaise: number
): { valid: boolean; error?: string } {
  if (!Number.isFinite(amountPaise) || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return { valid: false, error: 'Refund amount must be greater than zero.' };
  }
  if (amountPaise > refundablePaise) {
    return {
      valid: false,
      error: `Refund amount cannot exceed refundable balance (${formatINR(refundablePaise)}).`,
    };
  }
  return { valid: true };
}

/**
 * Validates refund reason. Required, 1 to 200 characters.
 */
export function validateRefundReason(reason: string | null | undefined): {
  valid: boolean;
  error?: string;
} {
  if (!reason || reason.trim().length === 0) {
    return { valid: false, error: 'Refund reason is required.' };
  }
  const trimmed = reason.trim();
  if (trimmed.length > 200) {
    return { valid: false, error: 'Refund reason cannot exceed 200 characters.' };
  }
  return { valid: true };
}

/**
 * Validates refund notes. Optional, max 500 characters.
 */
export function validateRefundNotes(notes: string | null | undefined): {
  valid: boolean;
  error?: string;
} {
  if (!notes || notes.trim().length === 0) {
    return { valid: true };
  }
  if (notes.trim().length > 500) {
    return { valid: false, error: 'Notes cannot exceed 500 characters.' };
  }
  return { valid: true };
}

/**
 * Validates payment request expiry in minutes. Allowed 5 to 1440 (default 60).
 */
export function validatePaymentRequestExpiry(minutes: number): {
  valid: boolean;
  error?: string;
} {
  if (!Number.isInteger(minutes) || minutes < 5 || minutes > 1440) {
    return { valid: false, error: 'Expiration must be between 5 and 1440 minutes (24 hours).' };
  }
  return { valid: true };
}

/**
 * Validates payment request reference. Required, 1 to 80 characters.
 */
export function validatePaymentRequestReference(ref: string | null | undefined): {
  valid: boolean;
  error?: string;
} {
  if (!ref || ref.trim().length === 0) {
    return { valid: false, error: 'Reference / Invoice number is required.' };
  }
  if (ref.trim().length > 80) {
    return { valid: false, error: 'Reference cannot exceed 80 characters.' };
  }
  return { valid: true };
}

/**
 * Validates payment request description. Optional, max 140 characters.
 */
export function validatePaymentRequestDescription(desc: string | null | undefined): {
  valid: boolean;
  error?: string;
} {
  if (!desc || desc.trim().length === 0) {
    return { valid: true };
  }
  if (desc.trim().length > 140) {
    return { valid: false, error: 'Description cannot exceed 140 characters.' };
  }
  return { valid: true };
}

/**
 * Determines whether a refund Idempotency-Key should be reused on network retry.
 */
export function shouldReuseRefundIdempotencyKey(
  previousAttempt: RefundAttemptState | null | undefined,
  newParams: RefundAttemptParams
): boolean {
  if (!previousAttempt || !previousAttempt.idempotencyKey) {
    return false;
  }
  if (!previousAttempt.failedDueToNetwork) {
    return false;
  }
  const prev = previousAttempt.params;
  return (
    prev.transactionId === newParams.transactionId &&
    prev.amountMinor === newParams.amountMinor &&
    prev.reason.trim() === newParams.reason.trim() &&
    (prev.notes?.trim() || '') === (newParams.notes?.trim() || '')
  );
}

/**
 * Resolves the Idempotency-Key for a refund attempt.
 */
export function resolveRefundIdempotencyKey(
  previousAttempt: RefundAttemptState | null | undefined,
  newParams: RefundAttemptParams,
  uuidGenerator: () => string = () => crypto.randomUUID()
): { idempotencyKey: string; reused: boolean } {
  if (shouldReuseRefundIdempotencyKey(previousAttempt, newParams)) {
    return { idempotencyKey: previousAttempt!.idempotencyKey, reused: true };
  }
  return { idempotencyKey: uuidGenerator(), reused: false };
}

/**
 * Determines whether a Pay Idempotency-Key should be reused on network retry.
 */
export function shouldReusePayIdempotencyKey(
  previousAttempt: PayAttemptState | null | undefined,
  newParams: PayAttemptParams
): boolean {
  if (!previousAttempt || !previousAttempt.idempotencyKey) {
    return false;
  }
  if (!previousAttempt.failedDueToNetwork) {
    return false;
  }
  return normalizePaymentCode(previousAttempt.params.code) === normalizePaymentCode(newParams.code);
}

/**
 * Resolves the Idempotency-Key for a pay attempt.
 */
export function resolvePayIdempotencyKey(
  previousAttempt: PayAttemptState | null | undefined,
  newParams: PayAttemptParams,
  uuidGenerator: () => string = () => crypto.randomUUID()
): { idempotencyKey: string; reused: boolean } {
  if (shouldReusePayIdempotencyKey(previousAttempt, newParams)) {
    return { idempotencyKey: previousAttempt!.idempotencyKey, reused: true };
  }
  return { idempotencyKey: uuidGenerator(), reused: false };
}

/**
 * Computes revenue totals: Net = Gross - Refunded (zero platform fees).
 */
export function computeRevenueSummary(
  grossMinor: number,
  refundedMinor: number
): { grossMinor: number; refundedMinor: number; netMinor: number } {
  const g = Number.isFinite(grossMinor) ? grossMinor : 0;
  const r = Number.isFinite(refundedMinor) ? refundedMinor : 0;
  return {
    grossMinor: g,
    refundedMinor: r,
    netMinor: g - r,
  };
}

/**
 * Maps backend error codes to user-friendly messages for merchant and payment operations.
 */
export function getMerchantErrorMessage(error: { code?: string; message?: string } | null | undefined): {
  title: string;
  message: string;
  isNetworkError: boolean;
} {
  const code = error?.code;
  switch (code) {
    case 'REFUND_EXCEEDS_REFUNDABLE':
      return {
        title: 'Refund Exceeds Refundable Balance',
        message: 'The requested refund amount exceeds the remaining refundable balance on this payment.',
        isNetworkError: false,
      };
    case 'INSUFFICIENT_FUNDS':
      return {
        title: 'Insufficient Balance',
        message: 'Your wallet does not have sufficient balance to fund this refund.',
        isNetworkError: false,
      };
    case 'PAYMENT_NOT_REFUNDABLE':
      return {
        title: 'Payment Not Refundable',
        message: 'Only settled, successful merchant payments can be refunded.',
        isNetworkError: false,
      };
    case 'PAYMENT_REQUEST_NOT_OPEN':
      return {
        title: 'Cannot Cancel Request',
        message: 'This payment request is no longer OPEN and cannot be cancelled.',
        isNetworkError: false,
      };
    case 'PAYMENT_REQUEST_NOT_FOUND':
      return {
        title: 'Payment Request Not Found',
        message: 'The payment code you entered could not be found. Please check for typos and try again.',
        isNetworkError: false,
      };
    case 'PAYMENT_REQUEST_EXPIRED':
      return {
        title: 'Payment Request Expired',
        message: 'This payment request has expired and cannot accept payments.',
        isNetworkError: false,
      };
    case 'PAYMENT_REQUEST_NOT_PAYABLE':
      return {
        title: 'Payment Request Unavailable',
        message: 'This payment request is already paid, cancelled, or currently processing.',
        isNetworkError: false,
      };
    case 'AMOUNT_OUT_OF_RANGE':
      return {
        title: 'Amount Out of Range',
        message: 'The amount is outside the allowed transaction limits (₹1.00 to ₹10,000.00).',
        isNetworkError: false,
      };
    case 'DAILY_LIMIT_EXCEEDED':
      return {
        title: 'Daily Limit Exceeded',
        message: 'This transaction exceeds your daily wallet spending limit.',
        isNetworkError: false,
      };
    case 'MAINTENANCE_MODE':
      return {
        title: 'Maintenance Mode',
        message: 'Payments are temporarily paused for maintenance',
        isNetworkError: false,
      };
    case 'RATE_LIMITED':
      return {
        title: 'Rate Limit Reached',
        message: 'Too many requests. Please wait a moment before trying again.',
        isNetworkError: false,
      };
    case 'NETWORK_ERROR':
      return {
        title: 'Connection Error',
        message: 'Unable to connect to the server. You can retry safely with the same idempotency key.',
        isNetworkError: true,
      };
    default:
      return {
        title: 'Operation Failed',
        message: error?.message || 'An unexpected error occurred while processing your request.',
        isNetworkError: false,
      };
  }
}
