import { describe, it, expect } from 'vitest';
import { formatRelativeTime, formatDuration } from '@/lib/time';

describe('time utilities', () => {
  const base = new Date('2026-10-28T12:00:00Z');

  it('handles null, undefined, and invalid inputs gracefully', () => {
    expect(formatRelativeTime(null)).toBe('—');
    expect(formatRelativeTime(undefined)).toBe('—');
    expect(formatRelativeTime('invalid-date')).toBe('—');
  });

  it('formats recent events as just now', () => {
    const d = new Date('2026-10-28T11:59:50Z');
    expect(formatRelativeTime(d, base)).toBe('just now');
  });

  it('formats seconds ago', () => {
    const d = new Date('2026-10-28T11:59:20Z');
    expect(formatRelativeTime(d, base)).toBe('40s ago');
  });

  it('formats minutes ago', () => {
    const d = new Date('2026-10-28T11:45:00Z');
    expect(formatRelativeTime(d, base)).toBe('15m ago');
  });

  it('formats hours ago', () => {
    const d = new Date('2026-10-28T09:00:00Z');
    expect(formatRelativeTime(d, base)).toBe('3h ago');
  });

  it('formats yesterday', () => {
    const d = new Date('2026-10-27T10:00:00Z');
    expect(formatRelativeTime(d, base)).toBe('yesterday');
  });

  it('formats days ago', () => {
    const d = new Date('2026-10-23T12:00:00Z');
    expect(formatRelativeTime(d, base)).toBe('5d ago');
  });

  it('formats duration', () => {
    expect(formatDuration(0)).toBe('0s');
    expect(formatDuration(45)).toBe('45s');
    expect(formatDuration(125)).toBe('2m 5s');
    expect(formatDuration(3665)).toBe('1h 1m 5s');
    expect(formatDuration(90065)).toBe('1d 1h 1m 5s');
  });
});
