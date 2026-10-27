/**
 * Centralized API Client for SecurePay
 * Maps standard API errors, attaches Bearer token directly from auth service,
 * and guards against infinite 401 re-authentication loops.
 */
import { getAccessToken } from '@/auth/authService';

export const AUTH_RETRY_SESSION_KEY = 'securepay_auth_relogin_attempted';

export interface ApiErrorResponse {
  status: number;
  code: string;
  message: string;
  correlationId?: string;
  timestamp?: string;
}

export interface AuthErrorInfo {
  correlationId?: string;
  message?: string;
  status?: number;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly correlationId?: string;

  constructor(error: ApiErrorResponse) {
    super(error.message || `API Error: ${error.status} ${error.code}`);
    this.name = 'ApiError';
    this.status = error.status;
    this.code = error.code;
    this.correlationId = error.correlationId;
  }
}

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8081').replace(/\/+$/, '');

export interface RequestOptions extends RequestInit {
  token?: string;
  idempotencyKey?: string;
}

// Token provider and 401 / loop guard handler registrations
type TokenProviderFn = () => Promise<string | null> | string | null;
type UnauthorizedHandlerFn = (correlationId?: string) => void;
type AuthErrorHandlerFn = (info: AuthErrorInfo) => void;

let customTokenProvider: TokenProviderFn | null = null;
let unauthorizedHandler: UnauthorizedHandlerFn | null = null;
let authErrorHandler: AuthErrorHandlerFn | null = null;

export function registerAuthInterceptors(
  getToken: TokenProviderFn | null,
  onUnauthorized: UnauthorizedHandlerFn,
  onAuthError?: AuthErrorHandlerFn
) {
  customTokenProvider = getToken;
  unauthorizedHandler = onUnauthorized;
  if (onAuthError) {
    authErrorHandler = onAuthError;
  }
}

/**
 * Loop guard: a 401 may trigger at most ONE automatic re-login per browser session.
 * On a second 401, stop redirecting and trigger the error screen handler.
 */
export function handle401LoopGuard(errorData: ApiErrorResponse): boolean {
  let alreadyRetried = false;
  try {
    alreadyRetried = sessionStorage.getItem(AUTH_RETRY_SESSION_KEY) === 'true';
  } catch {
    // SessionStorage may not be accessible in all environments
  }

  if (!alreadyRetried) {
    try {
      sessionStorage.setItem(AUTH_RETRY_SESSION_KEY, 'true');
    } catch {
      // ignore
    }
    if (unauthorizedHandler) {
      unauthorizedHandler(errorData.correlationId);
    }
    return true;
  } else {
    // Second 401: stop redirecting and trigger error display
    if (authErrorHandler) {
      authErrorHandler({
        correlationId: errorData.correlationId,
        message: errorData.message,
        status: errorData.status,
      });
    }
    return false;
  }
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { token, idempotencyKey, headers = {}, ...rest } = options;

  const url = `${BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;
  const isPublic = endpoint.startsWith('/api/public');

  const requestHeaders = new Headers(headers);
  if (!requestHeaders.has('Content-Type') && !(rest.body instanceof FormData)) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  // Correlation ID tracking
  if (!requestHeaders.has('X-Correlation-Id')) {
    requestHeaders.set('X-Correlation-Id', crypto.randomUUID());
  }

  // Idempotency key for state-mutating requests
  if (idempotencyKey) {
    requestHeaders.set('Idempotency-Key', idempotencyKey);
  }

  // Obtain active token at request time:
  // 1. Explicit token in options
  // 2. Custom token provider (if registered)
  // 3. Directly from authService (userManager.getUser())
  let activeToken: string | null = token || null;
  if (!activeToken) {
    if (customTokenProvider) {
      activeToken = await customTokenProvider();
    } else {
      activeToken = await getAccessToken();
    }
  }

  // If endpoint is not public and no token is available, do NOT send the request
  if (!isPublic && !activeToken) {
    const correlationId = requestHeaders.get('X-Correlation-Id') || crypto.randomUUID();
    const errorData: ApiErrorResponse = {
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'Authentication token not available. Please sign in.',
      correlationId,
    };
    handle401LoopGuard(errorData);
    throw new ApiError(errorData);
  }

  if (activeToken) {
    requestHeaders.set('Authorization', `Bearer ${activeToken}`);
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...rest,
      headers: requestHeaders,
    });
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Network error';
    throw new ApiError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: `Unable to connect to SecurePay server: ${errorMsg}`,
    });
  }

  if (!response.ok) {
    let errorData: ApiErrorResponse;
    try {
      errorData = await response.json();
    } catch {
      errorData = {
        status: response.status,
        code: 'HTTP_ERROR',
        message: response.statusText || 'An unexpected error occurred',
        correlationId: response.headers.get('X-Correlation-Id') || undefined,
      };
    }

    if (response.status === 401) {
      handle401LoopGuard(errorData);
    }

    throw new ApiError(errorData);
  }

  // On successful authenticated 200/2xx, clear the re-login attempt flag
  if (activeToken) {
    try {
      sessionStorage.removeItem(AUTH_RETRY_SESSION_KEY);
    } catch {
      // ignore
    }
  }

  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

export interface RegisterRequestPayload {
  fullName: string;
  email: string;
  password: string;
  accountType: 'CUSTOMER' | 'MERCHANT';
}

export interface RegisterResponsePayload {
  id: string;
  email: string;
  fullName: string;
  accountType: 'CUSTOMER' | 'MERCHANT';
  message: string;
}

export interface UserProfileResponse {
  sub: string;
  email: string;
  fullName: string;
  accountType: 'CUSTOMER' | 'MERCHANT';
  roles: string[];
  onboardingCompleted: boolean;
}

export const publicApi = {
  ping: () => apiClient<{ status: string; message: string; timestamp: string }>('/api/public/ping'),
  register: (data: RegisterRequestPayload) =>
    apiClient<RegisterResponsePayload>('/api/public/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
};

export const identityApi = {
  getMe: (token?: string) => apiClient<UserProfileResponse>('/api/me', { token }),
};

export interface WalletResponse {
  id: string;
  balanceMinor: number;
  currency: string;
}

export interface WalletSummaryResponse {
  balanceMinor: number;
  currency: string;
  totalTopupsMinor: number;
  pendingTopupsCount: number;
}

export interface TopupInitResponse {
  transactionId: string;
  razorpayOrderId: string;
  amountMinor: number;
  currency: string;
  razorpayKeyId: string;
}

export interface TopupVerifyRequestPayload {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export interface TopupVerifyResponse {
  transactionId: string;
  status: string;
  balanceMinor: number;
  currency: string;
}

export interface TransactionItemResponse {
  id: string;
  type: string;
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED';
  amountMinor: number;
  currency: string;
  direction: 'CREDIT' | 'DEBIT';
  reference: string;
  createdAt: string;
}

export interface TransactionPageResponse {
  content: TransactionItemResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface TransactionDetailResponse {
  id: string;
  type: string;
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED';
  amountMinor: number;
  currency: string;
  direction: 'CREDIT' | 'DEBIT';
  reference: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  createdAt: string;
  updatedAt: string;
}

export const walletApi = {
  getWallet: (token?: string) => apiClient<WalletResponse>('/api/wallet', { token }),
  getSummary: (token?: string) => apiClient<WalletSummaryResponse>('/api/wallet/summary', { token }),
  initTopup: (amountMinor: number, idempotencyKey: string, token?: string) =>
    apiClient<TopupInitResponse>('/api/wallet/topups', {
      method: 'POST',
      idempotencyKey,
      token,
      body: JSON.stringify({ amountMinor }),
    }),
  verifyTopup: (transactionId: string, data: TopupVerifyRequestPayload, token?: string) =>
    apiClient<TopupVerifyResponse>(`/api/wallet/topups/${transactionId}/verify`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),
};

export const transactionApi = {
  getTransactions: (page = 0, size = 10, sort = 'createdAt,desc', token?: string) =>
    apiClient<TransactionPageResponse>(`/api/transactions?page=${page}&size=${size}&sort=${encodeURIComponent(sort)}`, {
      token,
    }),
  getTransaction: (id: string, token?: string) =>
    apiClient<TransactionDetailResponse>(`/api/transactions/${id}`, { token }),
};
