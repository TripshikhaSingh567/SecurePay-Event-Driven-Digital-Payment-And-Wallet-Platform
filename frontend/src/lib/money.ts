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
