import { describe, it, expect } from 'vitest';
import { formatINR, paiseToRupees, rupeesToPaise } from '@/lib/money';

describe('Topup Amount Validation and Conversion', () => {
  it('converts quick selection amounts from rupees to minor units (paise)', () => {
    expect(rupeesToPaise(500)).toBe(50000);
    expect(rupeesToPaise(1000)).toBe(100000);
    expect(rupeesToPaise(2000)).toBe(200000);
    expect(rupeesToPaise(5000)).toBe(500000);
  });

  it('correctly converts paise back to rupees', () => {
    expect(paiseToRupees(1000)).toBe(10);
    expect(paiseToRupees(5000000)).toBe(50000);
    expect(paiseToRupees(250050)).toBe(2500.5);
  });

  it('formats currency correctly in Indian numbering system', () => {
    expect(formatINR(0)).toBe('₹0.00');
    expect(formatINR(1000)).toBe('₹10.00');
    expect(formatINR(50000)).toBe('₹500.00');
    expect(formatINR(100000)).toBe('₹1,000.00');
    expect(formatINR(5000000)).toBe('₹50,000.00');
  });

  it('validates minimum and maximum limits for top-ups', () => {
    const minPaise = 1000;
    const maxPaise = 5000000;

    const validateTopupAmount = (amtMinor: number): { valid: boolean; error?: string } => {
      if (isNaN(amtMinor) || amtMinor <= 0) {
        return { valid: false, error: 'Please enter a valid amount' };
      }
      if (amtMinor < minPaise) {
        return { valid: false, error: 'Minimum top-up is ₹10 (1,000 paise)' };
      }
      if (amtMinor > maxPaise) {
        return { valid: false, error: 'Maximum top-up is ₹50,000 (5,000,000 paise)' };
      }
      return { valid: true };
    };

    expect(validateTopupAmount(999).valid).toBe(false);
    expect(validateTopupAmount(999).error).toContain('Minimum top-up');
    expect(validateTopupAmount(1000).valid).toBe(true);
    expect(validateTopupAmount(5000000).valid).toBe(true);
    expect(validateTopupAmount(5000001).valid).toBe(false);
    expect(validateTopupAmount(5000001).error).toContain('Maximum top-up');
  });
});

describe('Transaction Status Mapping', () => {
  type TxStatus = 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED';

  const getStatusBadgeVariant = (status: TxStatus) => {
    switch (status) {
      case 'SUCCESSFUL':
        return 'successful';
      case 'PENDING':
        return 'pending';
      case 'FAILED':
        return 'failed';
      case 'REVERSED':
        return 'reversed';
      default:
        return 'outline';
    }
  };

  it('maps transaction statuses to appropriate domain badges', () => {
    expect(getStatusBadgeVariant('SUCCESSFUL')).toBe('successful');
    expect(getStatusBadgeVariant('PENDING')).toBe('pending');
    expect(getStatusBadgeVariant('FAILED')).toBe('failed');
    expect(getStatusBadgeVariant('REVERSED')).toBe('reversed');
  });
});
