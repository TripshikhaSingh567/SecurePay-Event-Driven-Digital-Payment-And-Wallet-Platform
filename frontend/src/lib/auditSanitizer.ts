/**
 * Defense-in-depth sanitizer and formatter for audit log payload details.
 * Prevents accidental rendering of tokens, secrets, or sensitive credentials in the admin UI.
 */
export function sanitizeAndFormatDetails(rawDetails?: string | null): string {
  if (!rawDetails || !rawDetails.trim()) {
    return 'No payload details attached.';
  }

  try {
    const parsed = JSON.parse(rawDetails);
    const maskSensitive = (obj: unknown): unknown => {
      if (obj === null || obj === undefined) return obj;
      if (typeof obj !== 'object') return obj;
      if (Array.isArray(obj)) return obj.map(maskSensitive);

      const cleaned: Record<string, unknown> = {};
      const sensitiveKeyRegex = /password|secret|token|totp|pin|cvv|authorization|cookie|key/i;

      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (sensitiveKeyRegex.test(k)) {
          cleaned[k] = '***REDACTED***';
        } else if (typeof v === 'object' && v !== null) {
          cleaned[k] = maskSensitive(v);
        } else if (
          typeof v === 'string' &&
          /^(Bearer\s+|ey[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)/i.test(v)
        ) {
          cleaned[k] = '***REDACTED_TOKEN***';
        } else {
          cleaned[k] = v;
        }
      }
      return cleaned;
    };

    const sanitized = maskSensitive(parsed);
    return JSON.stringify(sanitized, null, 2);
  } catch {
    return rawDetails
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***REDACTED***')
      .replace(
        /(["']?(?:password|secret|token|totp|pin|cvv)["']?\s*[:=]\s*["']?)([^"',\s}]+)(["']?)/gi,
        '$1***REDACTED***$3'
      );
  }
}

/**
 * Formats machine action codes into clear, human-readable descriptions.
 */
export function formatAuditAction(action?: string | null): string {
  if (!action) return '—';

  const KNOWN_ACTIONS: Record<string, string> = {
    TRANSFER_INITIATED: 'Transfer started',
    TRANSFER_COMPLETED: 'Transfer completed',
    TRANSFER_FAILED: 'Transfer failed',
    TRANSFER_HELD: 'Transfer held for review',
    TRANSFER_APPROVED: 'Transfer approved',
    TRANSFER_REJECTED: 'Transfer declined',
    FRAUD_DECISION: 'Transfer review decision',
    TOPUP_INITIATED: 'Top-up started',
    TOPUP_COMPLETED: 'Top-up completed',
    TOPUP_FAILED: 'Top-up failed',
    PAYMENT_REQUEST_CREATED: 'Payment code created',
    PAYMENT_REQUEST_CANCELLED: 'Payment code cancelled',
    PAYMENT_COMPLETED: 'Payment completed',
    PAYMENT_FAILED: 'Payment failed',
    REFUND_COMPLETED: 'Refund completed',
    REFUND_FAILED: 'Refund failed',
    CONFIG_UPDATED: 'Settings updated',
    USER_REGISTERED: 'Account created',
    USER_LOGIN: 'Signed in',
    BENEFICIARY_ADDED: 'Recipient added',
    BENEFICIARY_DELETED: 'Recipient removed',
  };

  if (KNOWN_ACTIONS[action]) {
    return KNOWN_ACTIONS[action];
  }

  // Prettify unknown SCREAMING_SNAKE_CASE: "UNKNOWN_ACTION_NAME" -> "Unknown action name"
  return action
    .toLowerCase()
    .split('_')
    .map((word, idx) => (idx === 0 ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(' ');
}
