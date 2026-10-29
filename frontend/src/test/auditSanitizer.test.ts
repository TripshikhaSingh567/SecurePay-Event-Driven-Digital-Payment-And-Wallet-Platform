import { describe, it, expect } from 'vitest';
import { sanitizeAndFormatDetails } from '@/lib/auditSanitizer';

describe('sanitizeAndFormatDetails', () => {
  it('returns fallback message for empty or blank input', () => {
    expect(sanitizeAndFormatDetails(undefined)).toBe('No payload details attached.');
    expect(sanitizeAndFormatDetails(null)).toBe('No payload details attached.');
    expect(sanitizeAndFormatDetails('')).toBe('No payload details attached.');
    expect(sanitizeAndFormatDetails('   ')).toBe('No payload details attached.');
  });

  it('formats valid JSON and masks sensitive keys', () => {
    const input = JSON.stringify({
      action: 'LOGIN_ATTEMPT',
      password: 'SuperSecretPassword!',
      api_secret: 'sec_123456789',
      user_token: 'tok_abcdef123',
      totp_code: '123456',
      safeField: 'normalValue',
      nested: {
        pin: '9999',
        card_cvv: '123',
        description: 'safe nested detail',
      },
    });

    const output = sanitizeAndFormatDetails(input);
    const parsed = JSON.parse(output);

    expect(parsed.action).toBe('LOGIN_ATTEMPT');
    expect(parsed.safeField).toBe('normalValue');
    expect(parsed.password).toBe('***REDACTED***');
    expect(parsed.api_secret).toBe('***REDACTED***');
    expect(parsed.user_token).toBe('***REDACTED***');
    expect(parsed.totp_code).toBe('***REDACTED***');
    expect(parsed.nested.pin).toBe('***REDACTED***');
    expect(parsed.nested.card_cvv).toBe('***REDACTED***');
    expect(parsed.nested.description).toBe('safe nested detail');
  });

  it('redacts raw Bearer tokens and JWT strings inside JSON values', () => {
    const input = JSON.stringify({
      header: 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy.sig',
      notes: 'User session started',
    });

    const output = sanitizeAndFormatDetails(input);
    const parsed = JSON.parse(output);

    expect(parsed.header).toBe('***REDACTED_TOKEN***');
    expect(parsed.notes).toBe('User session started');
  });

  it('masks Bearer tokens and password patterns in non-JSON raw strings', () => {
    const input = 'Request authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9 failed with password: SecretPassword123';
    const output = sanitizeAndFormatDetails(input);

    expect(output).not.toContain('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9');
    expect(output).not.toContain('SecretPassword123');
    expect(output).toContain('Bearer ***REDACTED***');
    expect(output).toContain('password: ***REDACTED***');
  });
});
