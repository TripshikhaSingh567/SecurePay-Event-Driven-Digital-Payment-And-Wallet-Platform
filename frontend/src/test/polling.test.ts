import { describe, it, expect } from 'vitest';
import { shouldPoll, isDocumentVisible } from '@/lib/polling';

describe('polling utilities', () => {
  it('returns true for shouldPoll when enabled and page is visible', () => {
    expect(shouldPoll(true, true)).toBe(true);
  });

  it('returns false for shouldPoll when page is not visible', () => {
    expect(shouldPoll(false, true)).toBe(false);
  });

  it('returns false for shouldPoll when polling is disabled', () => {
    expect(shouldPoll(true, false)).toBe(false);
  });

  it('returns false for shouldPoll when both are false', () => {
    expect(shouldPoll(false, false)).toBe(false);
  });

  it('checks document visibility in browser-like environments', () => {
    // In vitest/jsdom, document.visibilityState is 'visible' by default
    expect(typeof isDocumentVisible()).toBe('boolean');
  });
});
