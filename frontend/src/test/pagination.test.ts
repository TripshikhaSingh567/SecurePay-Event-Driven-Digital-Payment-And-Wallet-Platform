import { describe, it, expect } from 'vitest';
import { normalizePage } from '@/lib/pagination';

describe('pagination adapter', () => {
  it('normalizes Spring Data Page shape ({ content, totalElements, totalPages, number, size })', () => {
    const springPage = {
      content: [{ id: '1' }, { id: '2' }],
      totalElements: 12,
      totalPages: 6,
      number: 0,
      size: 2,
      first: true,
      last: false,
      empty: false,
    };

    const normalized = normalizePage<{ id: string }>(springPage);
    expect(normalized.items).toHaveLength(2);
    expect(normalized.pageNumber).toBe(0);
    expect(normalized.pageSize).toBe(2);
    expect(normalized.totalElements).toBe(12);
    expect(normalized.totalPages).toBe(6);
    expect(normalized.isFirst).toBe(true);
    expect(normalized.isLast).toBe(false);
    expect(normalized.isEmpty).toBe(false);
  });

  it('normalizes Merchant Page shape ({ items, totalElements, totalPages, pageNumber, pageSize, isFirst, isLast })', () => {
    const merchantPage = {
      items: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      pageNumber: 1,
      pageSize: 3,
      totalElements: 9,
      totalPages: 3,
      isFirst: false,
      isLast: false,
    };

    const normalized = normalizePage<{ id: string }>(merchantPage);
    expect(normalized.items).toHaveLength(3);
    expect(normalized.pageNumber).toBe(1);
    expect(normalized.pageSize).toBe(3);
    expect(normalized.totalElements).toBe(9);
    expect(normalized.totalPages).toBe(3);
    expect(normalized.isFirst).toBe(false);
    expect(normalized.isLast).toBe(false);
    expect(normalized.isEmpty).toBe(false);
  });

  it('normalizes raw arrays fallback', () => {
    const arr = [{ id: '1' }, { id: '2' }];
    const normalized = normalizePage<{ id: string }>(arr);
    expect(normalized.items).toHaveLength(2);
    expect(normalized.totalElements).toBe(2);
    expect(normalized.totalPages).toBe(1);
    expect(normalized.isFirst).toBe(true);
    expect(normalized.isLast).toBe(true);
    expect(normalized.isEmpty).toBe(false);
  });

  it('handles null and undefined gracefully', () => {
    const fromNull = normalizePage(null);
    expect(fromNull.items).toEqual([]);
    expect(fromNull.totalElements).toBe(0);
    expect(fromNull.totalPages).toBe(0);
    expect(fromNull.isEmpty).toBe(true);
  });
});
