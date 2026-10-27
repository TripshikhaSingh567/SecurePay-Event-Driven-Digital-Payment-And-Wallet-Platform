/**
 * Centralized API Client for SecurePay
 * Maps standard API errors, attaches Bearer token, and handles 401 re-authentication.
 */

export interface ApiErrorResponse {
  status: number;
  code: string;
  message: string;
  correlationId?: string;
  timestamp?: string;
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

// Token provider and 401 handler registrations
let tokenProvider: (() => string | null) | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function registerAuthInterceptors(
  getToken: () => string | null,
  onUnauthorized: () => void
) {
  tokenProvider = getToken;
  unauthorizedHandler = onUnauthorized;
}

export async function apiClient<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { token, idempotencyKey, headers = {}, ...rest } = options;

  const url = `${BASE_URL}${endpoint.startsWith('/') ? endpoint : `/${endpoint}`}`;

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

  // In-memory Bearer token
  const activeToken = token || (tokenProvider ? tokenProvider() : null);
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
    if (response.status === 401 && unauthorizedHandler) {
      unauthorizedHandler();
    }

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
    throw new ApiError(errorData);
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
