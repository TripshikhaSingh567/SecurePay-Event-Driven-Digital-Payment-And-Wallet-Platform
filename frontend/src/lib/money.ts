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
