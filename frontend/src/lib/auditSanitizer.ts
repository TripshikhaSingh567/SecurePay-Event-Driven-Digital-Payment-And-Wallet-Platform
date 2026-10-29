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
