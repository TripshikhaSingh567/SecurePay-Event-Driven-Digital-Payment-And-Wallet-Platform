import { describe, it, expect } from 'vitest';
import { evaluatePassword } from '@/lib/passwordRules';

describe('evaluatePassword realm password policy helper', () => {
  it('detects short passwords under 10 characters', () => {
    const res = evaluatePassword('Short1!', 'user@example.com');
    expect(res.allSatisfied).toBe(false);
    expect(res.rules.find((r) => r.id === 'length')?.satisfied).toBe(false);
  });

  it('detects missing uppercase characters', () => {
    const res = evaluatePassword('lowercase123!@#', 'user@example.com');
    expect(res.rules.find((r) => r.id === 'uppercase')?.satisfied).toBe(false);
    expect(res.allSatisfied).toBe(false);
  });

  it('detects missing lowercase characters', () => {
    const res = evaluatePassword('UPPERCASE123!@#', 'user@example.com');
    expect(res.rules.find((r) => r.id === 'lowercase')?.satisfied).toBe(false);
    expect(res.allSatisfied).toBe(false);
  });

  it('detects missing numeric digits', () => {
    const res = evaluatePassword('NoDigitsHere!@#', 'user@example.com');
    expect(res.rules.find((r) => r.id === 'digit')?.satisfied).toBe(false);
    expect(res.allSatisfied).toBe(false);
  });

  it('detects missing special characters', () => {
    const res = evaluatePassword('OnlyLettersAnd123', 'user@example.com');
    expect(res.rules.find((r) => r.id === 'special')?.satisfied).toBe(false);
    expect(res.allSatisfied).toBe(false);
  });

  it('detects password containing email local name part', () => {
    const res = evaluatePassword('DevUser#Secret99!', 'devuser@example.com');
    expect(res.rules.find((r) => r.id === 'notEmail')?.satisfied).toBe(false);
    expect(res.allSatisfied).toBe(false);
  });

  it('evaluates fully compliant password as allSatisfied and strong', () => {
    const res = evaluatePassword('Dev_Test_P@ssw0rd_123!', 'test.user@example.com');
    expect(res.allSatisfied).toBe(true);
    expect(res.score).toBe(6);
    expect(res.strength).toBe('strong');
    expect(res.strengthPercent).toBe(100);
  });

  it('correctly tiers strength levels', () => {
    const weak = evaluatePassword('abc');
    expect(weak.strength).toBe('weak');

    const fair = evaluatePassword('abcdefghij'); // passes length + lowercase (2 rules)
    expect(fair.strength).toBe('fair');

    const good = evaluatePassword('Abcdefghij1'); // passes length + upper + lower + digit (4 rules)
    expect(good.strength).toBe('good');
  });
});
