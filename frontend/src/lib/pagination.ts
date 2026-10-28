/**
 * Universal Paging Adapter for SecurePay
 * Normalizes Spring Data Page ({ content, totalElements, totalPages, number, size, ... })
 * and Merchant Page ({ items, pageNumber, pageSize, totalElements, totalPages, isFirst, isLast })
 * into one standard NormalizedPage shape everywhere in the frontend.
 */

export interface NormalizedPage<T> {
  items: T[];
  pageNumber: number; // 0-based
  pageSize: number;
  totalElements: number;
  totalPages: number;
  isFirst: boolean;
  isLast: boolean;
  isEmpty: boolean;
}

export function normalizePage<T>(raw: unknown): NormalizedPage<T> {
  if (!raw || typeof raw !== 'object') {
    return {
      items: [],
      pageNumber: 0,
      pageSize: 10,
      totalElements: 0,
      totalPages: 0,
      isFirst: true,
      isLast: true,
      isEmpty: true,
    };
  }

  const record = raw as Record<string, unknown>;

  // 1. Spring Data Page shape: { content: [...] }
  if (Array.isArray(record.content)) {
    const items = record.content as T[];
    const pageNumber =
      typeof record.number === 'number'
        ? record.number
        : typeof (record.pageable as Record<string, unknown>)?.pageNumber === 'number'
        ? ((record.pageable as Record<string, unknown>).pageNumber as number)
        : 0;
    const pageSize =
      typeof record.size === 'number'
        ? record.size
        : typeof (record.pageable as Record<string, unknown>)?.pageSize === 'number'
        ? ((record.pageable as Record<string, unknown>).pageSize as number)
        : 10;
    const totalElements =
      typeof record.totalElements === 'number' ? record.totalElements : items.length;
    const totalPages =
      typeof record.totalPages === 'number'
        ? record.totalPages
        : totalElements > 0 && pageSize > 0
        ? Math.ceil(totalElements / pageSize)
        : 0;
    const isFirst =
      typeof record.first === 'boolean' ? record.first : pageNumber === 0;
    const isLast =
      typeof record.last === 'boolean'
        ? record.last
        : totalPages <= 1 || pageNumber >= totalPages - 1;
    const isEmpty =
      typeof record.empty === 'boolean' ? record.empty : items.length === 0;

    return {
      items,
      pageNumber,
      pageSize,
      totalElements,
      totalPages,
      isFirst,
      isLast,
      isEmpty,
    };
  }

  // 2. Merchant Page shape: { items: [...] }
  if (Array.isArray(record.items)) {
    const items = record.items as T[];
    const pageNumber =
      typeof record.pageNumber === 'number' ? record.pageNumber : 0;
    const pageSize =
      typeof record.pageSize === 'number' ? record.pageSize : 10;
    const totalElements =
      typeof record.totalElements === 'number' ? record.totalElements : items.length;
    const totalPages =
      typeof record.totalPages === 'number'
        ? record.totalPages
        : totalElements > 0 && pageSize > 0
        ? Math.ceil(totalElements / pageSize)
        : 0;
    const isFirst =
      typeof record.isFirst === 'boolean' ? record.isFirst : pageNumber === 0;
    const isLast =
      typeof record.isLast === 'boolean'
        ? record.isLast
        : totalPages <= 1 || pageNumber >= totalPages - 1;
    const isEmpty = items.length === 0;

    return {
      items,
      pageNumber,
      pageSize,
      totalElements,
      totalPages,
      isFirst,
      isLast,
      isEmpty,
    };
  }

  // 3. Fallback for raw arrays
  if (Array.isArray(raw)) {
    const items = raw as T[];
    return {
      items,
      pageNumber: 0,
      pageSize: items.length,
      totalElements: items.length,
      totalPages: 1,
      isFirst: true,
      isLast: true,
      isEmpty: items.length === 0,
    };
  }

  return {
    items: [],
    pageNumber: 0,
    pageSize: 10,
    totalElements: 0,
    totalPages: 0,
    isFirst: true,
    isLast: true,
    isEmpty: true,
  };
}
