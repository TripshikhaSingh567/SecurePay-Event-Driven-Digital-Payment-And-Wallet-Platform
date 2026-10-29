import { describe, it, expect } from 'vitest';
import { validateConfigValue } from '@/lib/configValidation';

describe('configValidation', () => {
  it('rejects unknown configuration keys', () => {
    const res = validateConfigValue('unknown.key.foo', '123');
    expect(res.isValid).toBe(false);
    expect(res.error).toContain("Unsupported configuration key: 'unknown.key.foo'");
  });

  it('rejects empty values', () => {
    const res = validateConfigValue('transfer.max_amount_minor', '   ');
    expect(res.isValid).toBe(false);
    expect(res.error).toBe('Value cannot be empty');
  });

  describe('money_minor validation (transfer.max_amount_minor, transfer.daily_limit_minor, fraud.amount_threshold_minor)', () => {
    const keys = [
      'transfer.max_amount_minor',
      'transfer.daily_limit_minor',
      'fraud.amount_threshold_minor',
    ];

    keys.forEach((key) => {
      it(`validates positive integer paise for ${key}`, () => {
        const valid = validateConfigValue(key, '5000000');
        expect(valid.isValid).toBe(true);
        expect(valid.normalizedValue).toBe('5000000');
      });

      it(`rejects negative or zero values for ${key}`, () => {
        expect(validateConfigValue(key, '-500').isValid).toBe(false);
        expect(validateConfigValue(key, '0').isValid).toBe(false);
      });

      it(`rejects decimals for ${key}`, () => {
        const res = validateConfigValue(key, '500.50');
        expect(res.isValid).toBe(false);
        expect(res.error).toContain('Must be a positive whole integer (paise)');
      });

      it(`rejects non-numeric characters for ${key}`, () => {
        const res = validateConfigValue(key, '5000abc');
        expect(res.isValid).toBe(false);
      });

      it(`rejects values exceeding max allowed limit for ${key}`, () => {
        const res = validateConfigValue(key, '1000000000001');
        expect(res.isValid).toBe(false);
        expect(res.error).toContain('exceeds maximum allowed limit');
      });
    });
  });

  describe('integer validation (fraud.velocity_count, fraud.hold_score_threshold)', () => {
    it('validates velocity_count within 1-10000', () => {
      expect(validateConfigValue('fraud.velocity_count', '5').isValid).toBe(true);
      expect(validateConfigValue('fraud.velocity_count', '1').isValid).toBe(true);
      expect(validateConfigValue('fraud.velocity_count', '10000').isValid).toBe(true);

      expect(validateConfigValue('fraud.velocity_count', '0').isValid).toBe(false);
      expect(validateConfigValue('fraud.velocity_count', '10001').isValid).toBe(false);
      expect(validateConfigValue('fraud.velocity_count', '5.5').isValid).toBe(false);
    });

    it('validates hold_score_threshold within 1-100', () => {
      expect(validateConfigValue('fraud.hold_score_threshold', '50').isValid).toBe(true);
      expect(validateConfigValue('fraud.hold_score_threshold', '1').isValid).toBe(true);
      expect(validateConfigValue('fraud.hold_score_threshold', '100').isValid).toBe(true);

      expect(validateConfigValue('fraud.hold_score_threshold', '0').isValid).toBe(false);
      expect(validateConfigValue('fraud.hold_score_threshold', '101').isValid).toBe(false);
      expect(validateConfigValue('fraud.hold_score_threshold', 'not-a-number').isValid).toBe(false);
    });
  });

  describe('boolean validation (ops.maintenance_mode)', () => {
    it("validates 'true' and 'false' case-insensitively", () => {
      const resTrue = validateConfigValue('ops.maintenance_mode', 'TRUE');
      expect(resTrue.isValid).toBe(true);
      expect(resTrue.normalizedValue).toBe('true');

      const resFalse = validateConfigValue('ops.maintenance_mode', 'False');
      expect(resFalse.isValid).toBe(true);
      expect(resFalse.normalizedValue).toBe('false');
    });

    it('rejects non-boolean strings', () => {
      const res = validateConfigValue('ops.maintenance_mode', 'yes');
      expect(res.isValid).toBe(false);
      expect(res.error).toContain("Must be 'true' or 'false'");
    });
  });
});
