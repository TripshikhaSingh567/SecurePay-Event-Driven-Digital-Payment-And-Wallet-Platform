/**
 * Transfer, Polling, Idempotency and Decision Helpers
 * Implements deterministic rules for:
 * 1. Rupees-to-paise conversion (re-exported from money.ts)
 * 2. Idempotency-key generation & reuse on network failures
 * 3. Status polling with non-PENDING stop and timeout
 * 4. Decision note validation (1-500 chars required)
 * 5. Friendly error code mapping
 */

export interface TransferAttemptParams {
  beneficiaryId: string;
  amountMinor: number;
  note?: string;
}

export interface TransferAttemptState {
  params: TransferAttemptParams;
  idempotencyKey: string;
  failedDueToNetwork?: boolean;
}

/**
 * Validates admin fraud alert decision notes.
 * Rule: Note is REQUIRED, must be 1 to 500 characters after trimming.
 */
export function validateDecisionNote(note: string | null | undefined): {
  valid: boolean;
  error?: string;
} {
  if (note === null || note === undefined) {
    return { valid: false, error: 'A decision note is required.' };
  }

  const trimmed = note.trim();
  if (trimmed.length === 0) {
    return { valid: false, error: 'A decision note is required.' };
  }

  if (trimmed.length > 500) {
    return { valid: false, error: 'Decision note cannot exceed 500 characters.' };
  }

  return { valid: true };
}

/**
 * Determines whether an Idempotency-Key should be reused.
 * Rule: Reuse the key ONLY when retrying after a network failure with IDENTICAL parameters.
 * Any change of beneficiary, amount, or note requires a fresh key.
 */
export function shouldReuseIdempotencyKey(
  previousAttempt: TransferAttemptState | null | undefined,
  newParams: TransferAttemptParams
): boolean {
  if (!previousAttempt || !previousAttempt.idempotencyKey) {
    return false;
  }
  if (!previousAttempt.failedDueToNetwork) {
    return false;
  }
  const prev = previousAttempt.params;
  return (
    prev.beneficiaryId === newParams.beneficiaryId &&
    prev.amountMinor === newParams.amountMinor &&
    (prev.note || '') === (newParams.note || '')
  );
}

/**
 * Resolves the Idempotency-Key for a transfer attempt.
 */
export function resolveIdempotencyKey(
  previousAttempt: TransferAttemptState | null | undefined,
  newParams: TransferAttemptParams,
  uuidGenerator: () => string = () => crypto.randomUUID()
): { idempotencyKey: string; reused: boolean } {
  if (shouldReuseIdempotencyKey(previousAttempt, newParams)) {
    return { idempotencyKey: previousAttempt!.idempotencyKey, reused: true };
  }
  return { idempotencyKey: uuidGenerator(), reused: false };
}

export interface PollResult<T = unknown> {
  status: string;
  timedOut: boolean;
  transaction?: T;
}

export interface PollOptions {
  intervalMs?: number;
  maxWaitMs?: number;
  sleepFn?: (ms: number) => Promise<void>;
}

/**
 * Polls transaction status until it is no longer PENDING or maxWaitMs has elapsed.
 */
export async function pollTransactionStatus<T extends { status: string }>(
  fetchTransactionFn: (id: string) => Promise<T>,
  transactionId: string,
  options: PollOptions = {}
): Promise<PollResult<T>> {
  const intervalMs = options.intervalMs ?? 1500;
  const maxWaitMs = options.maxWaitMs ?? 20000;
  const sleep = options.sleepFn ?? ((ms: number) => new Promise((resolve) => setTimeout(resolve, ms)));

  let elapsed = 0;

  while (elapsed < maxWaitMs) {
    await sleep(intervalMs);
    elapsed += intervalMs;

    try {
      const tx = await fetchTransactionFn(transactionId);
      if (tx && tx.status && tx.status !== 'PENDING') {
        return { status: tx.status, timedOut: false, transaction: tx };
      }
    } catch {
      // Continue polling on transient errors during the wait window
    }
  }

  return { status: 'PENDING', timedOut: true };
}

/**
 * Maps backend error codes to user-friendly messages for transfers.
 */
export function getTransferErrorMessage(error: { code?: string; message?: string } | null | undefined): {
  title: string;
  message: string;
  isNetworkError: boolean;
} {
  const code = error?.code;
  switch (code) {
    case 'AMOUNT_OUT_OF_RANGE':
      return {
        title: 'Amount Out of Range',
        message: 'The transfer amount is outside the allowed single-transaction limits.',
        isNetworkError: false,
      };
    case 'DAILY_LIMIT_EXCEEDED':
      return {
        title: 'Daily Limit Exceeded',
        message: 'This transfer exceeds your remaining daily transfer limit.',
        isNetworkError: false,
      };
    case 'INSUFFICIENT_FUNDS':
      return {
        title: 'Insufficient Balance',
        message: 'Your wallet does not have sufficient funds for this transfer.',
        isNetworkError: false,
      };
    case 'BENEFICIARY_BLOCKED':
      return {
        title: 'Beneficiary Blocked',
        message: 'This beneficiary is blocked and cannot receive transfers.',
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
        title: 'Too Many Requests',
        message: 'Too many transfer attempts. Please wait a moment before trying again.',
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
        title: 'Transfer Failed',
        message: error?.message || 'An unexpected error occurred while processing your transfer.',
        isNetworkError: false,
      };
  }
}
