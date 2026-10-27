/**
 * Financial Currency Formatter for SecurePay
 * Rule: Money is always integer minor units (paise). Converted to INR only in this helper.
 */
const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatINR(paise: number | bigint): string {
  const numericPaise = typeof paise === 'bigint' ? Number(paise) : paise;
  if (!Number.isFinite(numericPaise)) {
    return '₹0.00';
  }
  const rupees = numericPaise / 100;
  return inrFormatter.format(rupees);
}

export function rupeesToPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function paiseToRupees(paise: number | bigint): number {
  const numericPaise = typeof paise === 'bigint' ? Number(paise) : paise;
  if (!Number.isFinite(numericPaise)) return 0;
  return numericPaise / 100;
}

export interface ParseRupeesResult {
  valid: boolean;
  paise: number;
  error?: string;
}

/**
 * Parses user-entered rupees (with at most 2 decimal places) into integer paise.
 * Strictly rejects zero, negative numbers, more than 2 decimal places, and non-numeric inputs.
 */
export function parseRupeesToPaise(input: string | number | null | undefined): ParseRupeesResult {
  if (input === null || input === undefined) {
    return { valid: false, paise: 0, error: 'Amount is required' };
  }

  const str = String(input).trim();
  if (str === '') {
    return { valid: false, paise: 0, error: 'Amount is required' };
  }

  // Check for negative sign or leading minus
  if (str.startsWith('-')) {
    return { valid: false, paise: 0, error: 'Amount must be greater than zero' };
  }

  // Check valid non-negative decimal format: integer or integer.fraction
  if (!/^\d+(\.\d+)?$/.test(str)) {
    return { valid: false, paise: 0, error: 'Please enter a valid numeric amount' };
  }

  const parts = str.split('.');
  const wholeStr = parts[0];
  const fracStr = parts[1] || '';

  if (fracStr.length > 2) {
    return { valid: false, paise: 0, error: 'Amount cannot have more than 2 decimal places' };
  }

  const whole = parseInt(wholeStr, 10);
  const frac = parseInt(fracStr.padEnd(2, '0'), 10);
  const paise = whole * 100 + frac;

  if (paise <= 0) {
    return { valid: false, paise: 0, error: 'Amount must be greater than zero' };
  }

  if (!Number.isSafeInteger(paise)) {
    return { valid: false, paise: 0, error: 'Amount is too large' };
  }

  return { valid: true, paise };
}
