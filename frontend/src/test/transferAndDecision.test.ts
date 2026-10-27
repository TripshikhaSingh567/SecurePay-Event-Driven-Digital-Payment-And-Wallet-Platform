import { describe, it, expect, vi } from 'vitest';
import { parseRupeesToPaise } from '@/lib/money';
import {
  validateDecisionNote,
  shouldReuseIdempotencyKey,
  resolveIdempotencyKey,
  pollTransactionStatus,
  getTransferErrorMessage,
  TransferAttemptState,
  TransferAttemptParams,
} from '@/lib/transfer';

describe('Rupees to Paise Parsing & Validation', () => {
  it('parses valid integer and decimal amounts accurately into paise without float drift', () => {
    expect(parseRupeesToPaise('100')).toEqual({ valid: true, paise: 10000 });
    expect(parseRupeesToPaise('10.5')).toEqual({ valid: true, paise: 1050 });
    expect(parseRupeesToPaise('10.50')).toEqual({ valid: true, paise: 1050 });
    expect(parseRupeesToPaise('0.99')).toEqual({ valid: true, paise: 99 });
    expect(parseRupeesToPaise('1.14')).toEqual({ valid: true, paise: 114 });
    expect(parseRupeesToPaise('26000')).toEqual({ valid: true, paise: 2600000 });
    expect(parseRupeesToPaise(50)).toEqual({ valid: true, paise: 5000 });
  });

  it('rejects zero and negative amounts', () => {
    expect(parseRupeesToPaise('0')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount must be greater than zero',
    });
    expect(parseRupeesToPaise('0.00')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount must be greater than zero',
    });
    expect(parseRupeesToPaise('-50')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount must be greater than zero',
    });
    expect(parseRupeesToPaise('-0.01')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount must be greater than zero',
    });
  });

  it('rejects more than 2 decimal places', () => {
    expect(parseRupeesToPaise('10.555')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount cannot have more than 2 decimal places',
    });
    expect(parseRupeesToPaise('100.1234')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount cannot have more than 2 decimal places',
    });
  });

  it('rejects non-numeric inputs and empty values', () => {
    expect(parseRupeesToPaise('')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount is required',
    });
    expect(parseRupeesToPaise('   ')).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount is required',
    });
    expect(parseRupeesToPaise(null)).toEqual({
      valid: false,
      paise: 0,
      error: 'Amount is required',
    });
    expect(parseRupeesToPaise('abc')).toEqual({
      valid: false,
      paise: 0,
      error: 'Please enter a valid numeric amount',
    });
    expect(parseRupeesToPaise('$50')).toEqual({
      valid: false,
      paise: 0,
      error: 'Please enter a valid numeric amount',
    });
    expect(parseRupeesToPaise('10.2.3')).toEqual({
      valid: false,
      paise: 0,
      error: 'Please enter a valid numeric amount',
    });
  });
});

describe('Idempotency-Key Generation & Reuse Rules', () => {
  const initialParams: TransferAttemptParams = {
    beneficiaryId: 'ben-123',
    amountMinor: 50000,
    note: 'Dinner split',
  };

  it('generates a fresh key on the first attempt', () => {
    const fixedKey = 'uuid-fixed-1';
    const result = resolveIdempotencyKey(null, initialParams, () => fixedKey);
    expect(result.idempotencyKey).toBe(fixedKey);
    expect(result.reused).toBe(false);
  });

  it('reuses the previous key when retrying the exact same params after a network failure', () => {
    const prevAttempt: TransferAttemptState = {
      params: initialParams,
      idempotencyKey: 'idempotency-key-abc',
      failedDueToNetwork: true,
    };

    expect(shouldReuseIdempotencyKey(prevAttempt, initialParams)).toBe(true);

    const result = resolveIdempotencyKey(prevAttempt, initialParams, () => 'new-uuid');
    expect(result.idempotencyKey).toBe('idempotency-key-abc');
    expect(result.reused).toBe(true);
  });

  it('does NOT reuse the key if previous attempt failed for non-network reasons (e.g. 4xx/5xx)', () => {
    const prevAttempt: TransferAttemptState = {
      params: initialParams,
      idempotencyKey: 'idempotency-key-abc',
      failedDueToNetwork: false,
    };

    expect(shouldReuseIdempotencyKey(prevAttempt, initialParams)).toBe(false);

    const result = resolveIdempotencyKey(prevAttempt, initialParams, () => 'fresh-uuid-1');
    expect(result.idempotencyKey).toBe('fresh-uuid-1');
    expect(result.reused).toBe(false);
  });

  it('generates a fresh key if amount changes', () => {
    const prevAttempt: TransferAttemptState = {
      params: initialParams,
      idempotencyKey: 'idempotency-key-abc',
      failedDueToNetwork: true,
    };

    const newParams: TransferAttemptParams = {
      ...initialParams,
      amountMinor: 60000,
    };

    expect(shouldReuseIdempotencyKey(prevAttempt, newParams)).toBe(false);
    const result = resolveIdempotencyKey(prevAttempt, newParams, () => 'fresh-uuid-2');
    expect(result.idempotencyKey).toBe('fresh-uuid-2');
    expect(result.reused).toBe(false);
  });

  it('generates a fresh key if beneficiary changes', () => {
    const prevAttempt: TransferAttemptState = {
      params: initialParams,
      idempotencyKey: 'idempotency-key-abc',
      failedDueToNetwork: true,
    };

    const newParams: TransferAttemptParams = {
      ...initialParams,
      beneficiaryId: 'ben-456',
    };

    expect(shouldReuseIdempotencyKey(prevAttempt, newParams)).toBe(false);
    const result = resolveIdempotencyKey(prevAttempt, newParams, () => 'fresh-uuid-3');
    expect(result.idempotencyKey).toBe('fresh-uuid-3');
    expect(result.reused).toBe(false);
  });

  it('generates a fresh key if note changes', () => {
    const prevAttempt: TransferAttemptState = {
      params: initialParams,
      idempotencyKey: 'idempotency-key-abc',
      failedDueToNetwork: true,
    };

    const newParams: TransferAttemptParams = {
      ...initialParams,
      note: 'Different note',
    };

    expect(shouldReuseIdempotencyKey(prevAttempt, newParams)).toBe(false);
    const result = resolveIdempotencyKey(prevAttempt, newParams, () => 'fresh-uuid-4');
    expect(result.idempotencyKey).toBe('fresh-uuid-4');
    expect(result.reused).toBe(false);
  });
});

describe('Status Polling Logic', () => {
  it('stops polling as soon as status becomes non-PENDING (SUCCESSFUL)', async () => {
    let callCount = 0;
    const mockFetch = vi.fn().mockImplementation(async (id: string) => {
      callCount++;
      if (callCount < 3) {
        return { id, status: 'PENDING' };
      }
      return { id, status: 'SUCCESSFUL', amountMinor: 50000 };
    });

    const mockSleep = vi.fn().mockResolvedValue(undefined);

    const result = await pollTransactionStatus<{ id: string; status: string; amountMinor?: number }>(mockFetch, 'tx-123', {
      intervalMs: 1500,
      maxWaitMs: 20000,
      sleepFn: mockSleep,
    });

    expect(result.timedOut).toBe(false);
    expect(result.status).toBe('SUCCESSFUL');
    expect(result.transaction?.id).toBe('tx-123');
    expect(mockFetch).toHaveBeenCalledTimes(3);
    expect(mockSleep).toHaveBeenCalledTimes(3);
  });

  it('stops polling when status becomes HELD', async () => {
    const mockFetch = vi
      .fn()
      .mockResolvedValueOnce({ id: 'tx-456', status: 'PENDING' })
      .mockResolvedValueOnce({ id: 'tx-456', status: 'HELD' });

    const mockSleep = vi.fn().mockResolvedValue(undefined);

    const result = await pollTransactionStatus(mockFetch, 'tx-456', {
      intervalMs: 1500,
      maxWaitMs: 20000,
      sleepFn: mockSleep,
    });

    expect(result.timedOut).toBe(false);
    expect(result.status).toBe('HELD');
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it('times out after maxWaitMs if status remains PENDING', async () => {
    const mockFetch = vi.fn().mockResolvedValue({ id: 'tx-789', status: 'PENDING' });
    const mockSleep = vi.fn().mockResolvedValue(undefined);

    const result = await pollTransactionStatus(mockFetch, 'tx-789', {
      intervalMs: 1000,
      maxWaitMs: 3000,
      sleepFn: mockSleep,
    });

    expect(result.timedOut).toBe(true);
    expect(result.status).toBe('PENDING');
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });
});

describe('Decision-Note Validation', () => {
  it('rejects null, undefined, and empty/whitespace strings', () => {
    expect(validateDecisionNote(null)).toEqual({
      valid: false,
      error: 'A decision note is required.',
    });
    expect(validateDecisionNote(undefined)).toEqual({
      valid: false,
      error: 'A decision note is required.',
    });
    expect(validateDecisionNote('')).toEqual({
      valid: false,
      error: 'A decision note is required.',
    });
    expect(validateDecisionNote('   ')).toEqual({
      valid: false,
      error: 'A decision note is required.',
    });
  });

  it('accepts valid notes between 1 and 500 characters', () => {
    expect(validateDecisionNote('Approved after phone check')).toEqual({ valid: true });
    expect(validateDecisionNote('A'.repeat(500))).toEqual({ valid: true });
  });

  it('rejects notes exceeding 500 characters', () => {
    expect(validateDecisionNote('A'.repeat(501))).toEqual({
      valid: false,
      error: 'Decision note cannot exceed 500 characters.',
    });
  });
});

describe('Transfer Error Message Mapping', () => {
  it('maps known error codes to friendly messages', () => {
    expect(getTransferErrorMessage({ code: 'AMOUNT_OUT_OF_RANGE' }).title).toBe('Amount Out of Range');
    expect(getTransferErrorMessage({ code: 'DAILY_LIMIT_EXCEEDED' }).title).toBe('Daily Limit Exceeded');
    expect(getTransferErrorMessage({ code: 'INSUFFICIENT_FUNDS' }).title).toBe('Insufficient Balance');
    expect(getTransferErrorMessage({ code: 'BENEFICIARY_BLOCKED' }).title).toBe('Beneficiary Blocked');
    expect(getTransferErrorMessage({ code: 'RATE_LIMITED' }).title).toBe('Too Many Requests');
    expect(getTransferErrorMessage({ code: 'NETWORK_ERROR' }).isNetworkError).toBe(true);
  });
});
