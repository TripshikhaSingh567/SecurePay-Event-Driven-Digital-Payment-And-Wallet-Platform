import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  apiClient,
  registerAuthInterceptors,
  AUTH_RETRY_SESSION_KEY,
  ApiError,
  AuthErrorInfo,
} from '@/api/client';

vi.mock('@/auth/authService', () => ({
  userManager: {
    getUser: vi.fn(),
  },
  getAccessToken: vi.fn(),
}));

import { getAccessToken } from '@/auth/authService';

describe('Auth Client & 401 Loop Guard', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    registerAuthInterceptors(null, () => {}, () => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('attaches the Authorization header on the first request after login from authService directly', async () => {
    const mockToken = 'jwt-token-from-auth-service-xyz';
    vi.mocked(getAccessToken).mockResolvedValue(mockToken);

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ balanceMinor: 50000, currency: 'INR' }),
    });
    global.fetch = mockFetch;

    const result = await apiClient<{ balanceMinor: number }>('/api/wallet/summary');

    expect(result.balanceMinor).toBe(50000);
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const callHeaders = mockFetch.mock.calls[0][1].headers as Headers;
    expect(callHeaders.get('Authorization')).toBe(`Bearer ${mockToken}`);
  });

  it('does NOT send fetch request for protected endpoint if token is not available', async () => {
    vi.mocked(getAccessToken).mockResolvedValue(null);

    const mockFetch = vi.fn();
    global.fetch = mockFetch;

    await expect(apiClient('/api/wallet/summary')).rejects.toThrow(ApiError);
    // Verified: fetch was not sent
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it('allows public requests to proceed without token', async () => {
    vi.mocked(getAccessToken).mockResolvedValue(null);

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ status: 'UP', message: 'pong' }),
    });
    global.fetch = mockFetch;

    const result = await apiClient<{ status: string }>('/api/public/ping');
    expect(result.status).toBe('UP');
    expect(mockFetch).toHaveBeenCalledTimes(1);
    const callHeaders = mockFetch.mock.calls[0][1].headers as Headers;
    expect(callHeaders.get('Authorization')).toBeNull();
  });

  it('loop guard: first 401 sets sessionStorage flag and triggers automatic re-login', async () => {
    vi.mocked(getAccessToken).mockResolvedValue('test-token');

    const unauthorizedHandler = vi.fn();
    const authErrorHandler = vi.fn();
    registerAuthInterceptors(null, unauthorizedHandler, authErrorHandler);

    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'X-Correlation-Id': 'corr-first-401' }),
      json: async () => ({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Token expired',
        correlationId: 'corr-first-401',
      }),
    });
    global.fetch = mockFetch;

    expect(sessionStorage.getItem(AUTH_RETRY_SESSION_KEY)).toBeNull();

    await expect(apiClient('/api/wallet/summary')).rejects.toThrow(ApiError);

    // One re-login triggered
    expect(unauthorizedHandler).toHaveBeenCalledTimes(1);
    expect(authErrorHandler).not.toHaveBeenCalled();
    // Session flag is set
    expect(sessionStorage.getItem(AUTH_RETRY_SESSION_KEY)).toBe('true');
  });

  it('loop guard: second 401 stops redirecting and triggers error screen handler with correlation ID', async () => {
    vi.mocked(getAccessToken).mockResolvedValue('test-token');

    // Simulate that re-login has already been attempted in this session
    sessionStorage.setItem(AUTH_RETRY_SESSION_KEY, 'true');

    const unauthorizedHandler = vi.fn();
    let capturedErrorInfo: AuthErrorInfo | undefined;
    const authErrorHandler = vi.fn((info: AuthErrorInfo) => {
      capturedErrorInfo = info;
    });
    registerAuthInterceptors(null, unauthorizedHandler, authErrorHandler);

    const mockFetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      headers: new Headers({ 'X-Correlation-Id': 'corr-loop-blocked-789' }),
      json: async () => ({
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'Second 401 error',
        correlationId: 'corr-loop-blocked-789',
      }),
    });
    global.fetch = mockFetch;

    await expect(apiClient('/api/wallet/summary')).rejects.toThrow(ApiError);

    // Stop redirecting: unauthorizedHandler must NOT be called
    expect(unauthorizedHandler).not.toHaveBeenCalled();
    // Error screen handler must be triggered with correlation ID
    expect(authErrorHandler).toHaveBeenCalledTimes(1);
    expect(capturedErrorInfo?.correlationId).toBe('corr-loop-blocked-789');
  });

  it('successful authenticated 200 response clears the sessionStorage re-login attempt flag', async () => {
    vi.mocked(getAccessToken).mockResolvedValue('test-token');

    // Session has flag set from a prior attempt
    sessionStorage.setItem(AUTH_RETRY_SESSION_KEY, 'true');

    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ balanceMinor: 10000 }),
    });
    global.fetch = mockFetch;

    await apiClient('/api/wallet/summary');

    // Flag cleared on successful authenticated response
    expect(sessionStorage.getItem(AUTH_RETRY_SESSION_KEY)).toBeNull();
  });
});
