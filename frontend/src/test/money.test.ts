import { describe, it, expect } from 'vitest';
import { formatINR } from '@/lib/money';

describe('formatINR money helper', () => {
  it('formats zero paise correctly', () => {
    expect(formatINR(0)).toBe('₹0.00');
  });

  it('formats 100 paise as 1 Rupee', () => {
    expect(formatINR(100)).toBe('₹1.00');
  });

  it('formats fractional Rupee (50 paise)', () => {
    expect(formatINR(50)).toBe('₹0.50');
  });

  it('formats typical multi-digit balance (2485000 paise = 24,850.00)', () => {
    const formatted = formatINR(2485000);
    expect(formatted).toContain('24,850.00');
    expect(formatted).toContain('₹');
  });

  it('formats BigInt values accurately', () => {
    const formatted = formatINR(BigInt(500000));
    expect(formatted).toContain('5,000.00');
  });

  it('handles negative amounts for reversing journals', () => {
    const formatted = formatINR(-125000);
    expect(formatted).toContain('1,250.00');
    expect(formatted).toMatch(/-|−/); // Match minus sign or unicode minus
  });

  it('returns ₹0.00 for non-finite values safely', () => {
    expect(formatINR(NaN)).toBe('₹0.00');
    expect(formatINR(Infinity)).toBe('₹0.00');
  });
});
