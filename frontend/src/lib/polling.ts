/**
 * Polling and Tab Visibility Utilities
 */

export function isDocumentVisible(): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  return document.visibilityState === 'visible';
}

export function shouldPoll(isPageVisible: boolean = isDocumentVisible(), isEnabled: boolean = true): boolean {
  return isEnabled && isPageVisible;
}

export function useTabVisibility(): boolean {
  if (typeof document === 'undefined') {
    return true;
  }
  return document.visibilityState === 'visible';
}
