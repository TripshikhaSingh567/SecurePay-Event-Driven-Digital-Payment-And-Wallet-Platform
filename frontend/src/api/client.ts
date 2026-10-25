/**
 * Centralized API Client for SecurePay
 * Base URL configured via VITE_API_BASE_URL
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

  // Authorization token (when authenticated)
  if (token) {
    requestHeaders.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...rest,
    headers: requestHeaders,
  });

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
    throw new ApiError(errorData);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return {} as T;
  }

  return response.json();
}

/**
 * Public API endpoints
 */
export const publicApi = {
  ping: () => apiClient<{ status: string; message: string; timestamp: string }>('/api/public/ping'),
};
