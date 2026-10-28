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
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED' | 'HELD';
  amountMinor: number;
  currency: string;
  direction: 'CREDIT' | 'DEBIT';
  reference: string;
  counterpartyName?: string;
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
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED' | 'HELD';
  amountMinor: number;
  currency: string;
  direction: 'CREDIT' | 'DEBIT';
  reference: string;
  counterpartyName?: string;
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

export interface BeneficiaryResponse {
  id: string;
  beneficiaryUserId: string;
  fullName: string;
  maskedEmail: string;
  nickname?: string;
  status: 'ACTIVE' | 'BLOCKED';
  createdAt: string;
}

export interface BeneficiaryPageResponse {
  content: BeneficiaryResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface CreateBeneficiaryRequestPayload {
  email: string;
  nickname?: string;
}

export interface CreateTransferRequestPayload {
  beneficiaryId: string;
  amountMinor: number;
  note?: string;
}

export interface TransferInitResponse {
  transactionId: string;
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED' | 'HELD';
  sagaState: 'INITIATED' | 'RISK_PENDING' | 'APPROVED' | 'HELD_FOR_REVIEW' | 'COMPLETED' | 'REVERSED' | 'FAILED';
  amountMinor: number;
  currency: string;
}

export interface TriggeredRuleItem {
  code: string;
  points: number;
  explanation: string;
}

export interface AdminFraudAlertResponse {
  id: string;
  transactionId: string;
  amountMinor: number;
  currency: string;
  senderUserId: string;
  senderName: string;
  senderEmailMasked: string;
  recipientUserId: string;
  recipientName: string;
  recipientEmailMasked: string;
  riskScore: number;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  triggeredRules: TriggeredRuleItem[];
  status: 'OPEN' | 'APPROVED' | 'REJECTED';
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
  createdAt: string;
}

export interface AdminFraudAlertPageResponse {
  content: AdminFraudAlertResponse[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface AdminFraudDecisionPayload {
  note: string;
}

export const beneficiaryApi = {
  getBeneficiaries: (status?: 'ACTIVE' | 'BLOCKED', page = 0, size = 10, sort = 'createdAt,desc', token?: string) => {
    const params = new URLSearchParams({
      page: String(page),
      size: String(size),
      sort,
    });
    if (status) {
      params.set('status', status);
    }
    return apiClient<BeneficiaryPageResponse>(`/api/beneficiaries?${params.toString()}`, { token });
  },
  getBeneficiary: (id: string, token?: string) =>
    apiClient<BeneficiaryResponse>(`/api/beneficiaries/${id}`, { token }),
  addBeneficiary: (data: CreateBeneficiaryRequestPayload, token?: string) =>
    apiClient<BeneficiaryResponse>('/api/beneficiaries', {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),
  blockBeneficiary: (id: string, token?: string) =>
    apiClient<BeneficiaryResponse>(`/api/beneficiaries/${id}/block`, {
      method: 'POST',
      token,
    }),
  unblockBeneficiary: (id: string, token?: string) =>
    apiClient<BeneficiaryResponse>(`/api/beneficiaries/${id}/unblock`, {
      method: 'POST',
      token,
    }),
};

export const transferApi = {
  initiateTransfer: (data: CreateTransferRequestPayload, idempotencyKey: string, token?: string) =>
    apiClient<TransferInitResponse>('/api/transfers', {
      method: 'POST',
      idempotencyKey,
      token,
      body: JSON.stringify(data),
    }),
};

export const adminFraudAlertApi = {
  getFraudAlerts: (status?: 'OPEN' | 'APPROVED' | 'REJECTED', page = 0, size = 10, token?: string) => {
    const params = new URLSearchParams({
      page: String(page),
      size: String(size),
    });
    if (status) {
      params.set('status', status);
    }
    return apiClient<AdminFraudAlertPageResponse>(`/api/admin/fraud-alerts?${params.toString()}`, { token });
  },
  getFraudAlert: (id: string, token?: string) =>
    apiClient<AdminFraudAlertResponse>(`/api/admin/fraud-alerts/${id}`, { token }),
  approveAlert: (id: string, data: AdminFraudDecisionPayload, token?: string) =>
    apiClient<AdminFraudAlertResponse>(`/api/admin/fraud-alerts/${id}/approve`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),
  rejectAlert: (id: string, data: AdminFraudDecisionPayload, token?: string) =>
    apiClient<AdminFraudAlertResponse>(`/api/admin/fraud-alerts/${id}/reject`, {
      method: 'POST',
      token,
      body: JSON.stringify(data),
    }),
};


// ==========================================
// Merchant and Payment Request Interfaces & APIs
// ==========================================

export interface PaymentRequestResponse {
  id: string;
  code: string;
  amountMinor: number;
  currency: string;
  reference: string;
  description?: string;
  status: 'OPEN' | 'PROCESSING' | 'PAID' | 'EXPIRED' | 'CANCELLED';
  expiresAt: string;
  createdAt: string;
}

export interface PaymentRequestPageResponse {
  items: PaymentRequestResponse[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
}

export interface CreatePaymentRequestPayload {
  amountMinor: number;
  reference: string;
  description?: string;
  expiresInMinutes?: number;
}

export interface MerchantPaymentItemResponse {
  id: string;
  customerName: string;
  maskedCustomerEmail: string;
  amountMinor: number;
  refundedMinor: number;
  refundableMinor: number;
  status: 'PENDING' | 'SUCCESSFUL' | 'FAILED' | 'REVERSED' | 'HELD';
  reference: string;
  createdAt: string;
}

export interface MerchantPaymentPageResponse {
  items: MerchantPaymentItemResponse[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
}

export interface MerchantRefundItemResponse {
  id: string;
  amountMinor: number;
  reason: string;
  notes?: string;
  status: 'COMPLETED' | 'FAILED';
  createdAt: string;
}

export interface MerchantPaymentDetailResponse {
  id: string;
  customerName: string;
  maskedCustomerEmail: string;
  amountMinor: number;
  refundedMinor: number;
  refundableMinor: number;
  status: string;
  reference: string;
  paymentRequestReference: string;
  refunds: MerchantRefundItemResponse[];
  createdAt: string;
}

export interface MerchantRefundDetailResponse {
  id: string;
  originalTransactionId: string;
  refundTransactionId: string;
  customerName: string;
  maskedCustomerEmail: string;
  amountMinor: number;
  reason: string;
  notes?: string;
  status: 'COMPLETED' | 'FAILED';
  createdAt: string;
}

export interface MerchantRefundPageResponse {
  items: MerchantRefundDetailResponse[];
  pageNumber: number;
  pageSize: number;
  totalElements: number;
  totalPages: number;
}

export interface CreateRefundPayload {
  amountMinor: number;
  reason: string;
  notes?: string;
}

export interface MonthlyRevenueResponse {
  month: string;
  grossMinor: number;
  refundedMinor: number;
  netMinor: number;
}

export interface MerchantSummaryResponse {
  grossSuccessfulMinor: number;
  successfulCount: number;
  pendingCount: number;
  refundedMinor: number;
  netMinor: number;
  walletBalanceMinor: number;
  monthlySeries: MonthlyRevenueResponse[];
}

export interface CustomerPaymentRequestResponse {
  code: string;
  merchantName: string;
  amountMinor: number;
  currency: string;
  reference: string;
  description?: string;
  status: 'OPEN' | 'PROCESSING' | 'PAID' | 'EXPIRED' | 'CANCELLED';
  expiresAt: string;
}

export interface PayPaymentRequestResponse {
  transactionId: string;
  status: string;
}

export const merchantApi = {
  getSummary: (token?: string) =>
    apiClient<MerchantSummaryResponse>('/api/merchant/summary', { token }),

  getPaymentRequests: (status?: string, page = 0, size = 10, sort = 'createdAt,desc', token?: string) => {
    const params = new URLSearchParams({
      page: String(page),
      size: String(size),
      sort,
    });
    if (status && status !== 'ALL') {
      params.set('status', status);
    }
    return apiClient<PaymentRequestPageResponse>(`/api/merchant/payment-requests?${params.toString()}`, { token });
  },

  getPaymentRequest: (id: string, token?: string) =>
    apiClient<PaymentRequestResponse>(`/api/merchant/payment-requests/${id}`, { token }),

  createPaymentRequest: (data: CreatePaymentRequestPayload, idempotencyKey: string, token?: string) =>
    apiClient<PaymentRequestResponse>('/api/merchant/payment-requests', {
      method: 'POST',
      idempotencyKey,
      token,
      body: JSON.stringify(data),
    }),

  cancelPaymentRequest: (id: string, token?: string) =>
    apiClient<PaymentRequestResponse>(`/api/merchant/payment-requests/${id}/cancel`, {
      method: 'POST',
      token,
    }),

  getPayments: (
    params?: {
      status?: string;
      from?: string;
      to?: string;
      q?: string;
      page?: number;
      size?: number;
      sort?: string;
    },
    token?: string
  ) => {
    const searchParams = new URLSearchParams({
      page: String(params?.page ?? 0),
      size: String(params?.size ?? 10),
      sort: params?.sort ?? 'createdAt,desc',
    });
    if (params?.status && params.status !== 'ALL') searchParams.set('status', params.status);
    if (params?.from) searchParams.set('from', params.from);
    if (params?.to) searchParams.set('to', params.to);
    if (params?.q && params.q.trim()) searchParams.set('q', params.q.trim());
    return apiClient<MerchantPaymentPageResponse>(`/api/merchant/payments?${searchParams.toString()}`, { token });
  },

  getPayment: (id: string, token?: string) =>
    apiClient<MerchantPaymentDetailResponse>(`/api/merchant/payments/${id}`, { token }),

  createRefund: (transactionId: string, data: CreateRefundPayload, idempotencyKey: string, token?: string) =>
    apiClient<MerchantRefundDetailResponse>(`/api/merchant/payments/${transactionId}/refunds`, {
      method: 'POST',
      idempotencyKey,
      token,
      body: JSON.stringify(data),
    }),

  getRefunds: (page = 0, size = 10, sort = 'createdAt,desc', token?: string) => {
    const params = new URLSearchParams({
      page: String(page),
      size: String(size),
      sort,
    });
    return apiClient<MerchantRefundPageResponse>(`/api/merchant/refunds?${params.toString()}`, { token });
  },
};

export const customerPaymentRequestApi = {
  lookup: (code: string, token?: string) =>
    apiClient<CustomerPaymentRequestResponse>(`/api/payment-requests/${encodeURIComponent(code)}`, { token }),

  pay: (code: string, idempotencyKey: string, token?: string) =>
    apiClient<PayPaymentRequestResponse>(`/api/payment-requests/${encodeURIComponent(code)}/pay`, {
      method: 'POST',
      idempotencyKey,
      token,
    }),
};


// ==================== PLATFORM & NOTIFICATIONS ====================

export interface NotificationItem {
  id: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  read: boolean;
  relatedTransactionId?: string;
  createdAt: string;
}

export interface NotificationPageResponse {
  content: NotificationItem[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface UnreadCountResponse {
  unreadCount: number;
}

export const notificationApi = {
  getNotifications: (params?: { unread?: boolean; page?: number; size?: number }, token?: string) => {
    const searchParams = new URLSearchParams({
      page: String(params?.page ?? 0),
      size: String(params?.size ?? 20),
    });
    if (params?.unread !== undefined) {
      searchParams.set('unread', String(params.unread));
    }
    return apiClient<NotificationPageResponse>(`/api/notifications?${searchParams.toString()}`, { token });
  },

  getUnreadCount: (token?: string) =>
    apiClient<UnreadCountResponse>('/api/notifications/unread-count', { token }),

  markAsRead: (id: string, token?: string) =>
    apiClient<NotificationItem>(`/api/notifications/${id}/read`, {
      method: 'POST',
      token,
    }),

  markAllAsRead: (token?: string) =>
    apiClient<{ updatedCount: number }>('/api/notifications/read-all', {
      method: 'POST',
      token,
    }),
};

// ==================== PROFILE & SECURITY ACTIVITY ====================

export interface UserProfileData {
  id: string;
  email: string;
  fullName: string;
  accountType: 'CUSTOMER' | 'MERCHANT';
  createdAt: string;
  updatedAt: string;
  mfaEnabled: boolean | null;
}

export interface UpdateProfilePayload {
  fullName: string;
}

export interface SecurityActivityItem {
  id: number;
  eventType: string;
  outcome: string;
  ip: string;
  createdAt: string;
}

export const profileApi = {
  getProfile: (token?: string) =>
    apiClient<UserProfileData>('/api/profile', { token }),

  updateProfile: (data: UpdateProfilePayload, token?: string) =>
    apiClient<UserProfileData>('/api/profile', {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }),

  getSecurityActivity: (token?: string) =>
    apiClient<SecurityActivityItem[]>('/api/security/activity', { token }),
};

// ==================== ADMIN USERS ====================

export interface AdminUserListItem {
  id: string;
  fullName: string;
  email: string;
  accountType: string;
  status: string;
  createdAt: string;
  walletBalanceMinor: number;
}

export interface AdminUserPageResponse {
  content: AdminUserListItem[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface AdminUserDetail {
  profile: {
    id: string;
    fullName: string;
    email: string;
    accountType: string;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  walletBalanceMinor: number;
  transactionCount: number;
  openAlertCount: number;
}

export const adminUsersApi = {
  getUsers: (params?: { type?: string; q?: string; page?: number; size?: number }, token?: string) => {
    const searchParams = new URLSearchParams({
      page: String(params?.page ?? 0),
      size: String(params?.size ?? 20),
    });
    if (params?.type && params.type !== 'ALL') {
      searchParams.set('type', params.type);
    }
    if (params?.q && params.q.trim()) {
      searchParams.set('q', params.q.trim());
    }
    return apiClient<AdminUserPageResponse>(`/api/admin/users?${searchParams.toString()}`, { token });
  },

  getUserDetail: (id: string, token?: string) =>
    apiClient<AdminUserDetail>(`/api/admin/users/${id}`, { token }),
};

// ==================== ADMIN TRANSACTIONS ====================

export interface AdminTransactionItem {
  id: string;
  type: string;
  status: string;
  userId: string;
  counterpartyUserId?: string;
  amountMinor: number;
  currency: string;
  reference: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminTransactionPageResponse {
  content: AdminTransactionItem[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export interface LedgerEntryItem {
  entryId: string;
  journalId: string;
  journalKind: string;
  accountId: string;
  direction: 'DEBIT' | 'CREDIT';
  amountMinor: number;
  createdAt: string;
}

export interface AdminTransactionDetail {
  transaction: AdminTransactionItem;
  ledgerEntries: LedgerEntryItem[];
  fraudAlert?: {
    alertId: string;
    transactionId: string;
    riskScore: number;
    severity?: string;
    status?: string;
    triggeredRules?: string;
    createdAt: string;
    decidedAt?: string;
    decisionNote?: string;
  };
  auditLogs: AdminAuditLogItem[];
}

export const adminTransactionsApi = {
  getTransactions: (
    params?: {
      type?: string;
      status?: string;
      search?: string;
      q?: string;
      from?: string;
      to?: string;
      page?: number;
      size?: number;
    },
    token?: string
  ) => {
    const searchParams = new URLSearchParams({
      page: String(params?.page ?? 0),
      size: String(params?.size ?? 20),
    });
    if (params?.type && params.type !== 'ALL') searchParams.set('type', params.type);
    if (params?.status && params.status !== 'ALL') searchParams.set('status', params.status);
    const query = params?.q?.trim() || params?.search?.trim();
    if (query) searchParams.set('q', query);
    if (params?.from) searchParams.set('from', params.from);
    if (params?.to) searchParams.set('to', params.to);
    return apiClient<AdminTransactionPageResponse>(`/api/admin/transactions?${searchParams.toString()}`, { token });
  },

  getTransactionDetail: (id: string, token?: string) =>
    apiClient<AdminTransactionDetail>(`/api/admin/transactions/${id}`, { token }),
};

// ==================== ADMIN AUDIT LOGS ====================

export interface AdminAuditLogItem {
  id: number;
  actor?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  outcome: string;
  correlationId?: string;
  details?: string;
  createdAt: string;
}

export interface AdminAuditLogPageResponse {
  content: AdminAuditLogItem[];
  totalElements: number;
  totalPages: number;
  number: number;
  size: number;
  first: boolean;
  last: boolean;
  empty: boolean;
}

export const adminAuditLogsApi = {
  getAuditLogs: (
    params?: {
      action?: string;
      actorId?: string;
      resourceType?: string;
      outcome?: string;
      correlationId?: string;
      from?: string;
      to?: string;
      page?: number;
      size?: number;
    },
    token?: string
  ) => {
    const searchParams = new URLSearchParams({
      page: String(params?.page ?? 0),
      size: String(params?.size ?? 20),
    });
    if (params?.action && params.action !== 'ALL') searchParams.set('action', params.action);
    if (params?.actorId && params.actorId.trim()) searchParams.set('actorId', params.actorId.trim());
    if (params?.resourceType && params.resourceType !== 'ALL') searchParams.set('resourceType', params.resourceType);
    if (params?.outcome && params.outcome !== 'ALL') searchParams.set('outcome', params.outcome);
    if (params?.correlationId && params.correlationId.trim()) searchParams.set('correlationId', params.correlationId.trim());
    if (params?.from) searchParams.set('from', params.from);
    if (params?.to) searchParams.set('to', params.to);
    return apiClient<AdminAuditLogPageResponse>(`/api/admin/audit-logs?${searchParams.toString()}`, { token });
  },
};

// ==================== ADMIN HEALTH ====================

export interface ComponentHealth {
  status: 'UP' | 'DOWN' | 'DEGRADED';
  latencyMs?: number;
  details?: string;
}

export interface OutboxHealth {
  status: 'UP' | 'DOWN' | 'DEGRADED';
  unsentCount: number;
  failedCount: number;
  oldestAgeSeconds?: number;
}

export interface DeadLetterHealth {
  status: 'UP' | 'DOWN' | 'DEGRADED';
  countLast24Hours: number;
}

export interface OperationsHealth {
  pendingTopupsOlderThan10Min: number;
  heldTransfersCount: number;
  openFraudAlertsCount: number;
  lastFraudEvaluationAt?: string;
  lastReconciliationRunAt?: string;
}

export interface SystemInfo {
  version: string;
  uptimeSeconds: number;
}

export interface AdminHealthData {
  status: 'UP' | 'DOWN' | 'DEGRADED';
  database: ComponentHealth;
  kafka: ComponentHealth;
  outbox: OutboxHealth;
  deadLetter: DeadLetterHealth;
  operations: OperationsHealth;
  system: SystemInfo;
}

export const adminHealthApi = {
  getHealth: (token?: string) =>
    apiClient<AdminHealthData>('/api/admin/health', { token }),
};

// ==================== ADMIN CONFIG ====================

export interface AdminConfigItem {
  configKey: string;
  configValue: string;
  description?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export const adminConfigApi = {
  getAll: (token?: string) =>
    apiClient<AdminConfigItem[]>('/api/admin/config', { token }),

  get: (key: string, token?: string) =>
    apiClient<AdminConfigItem>(`/api/admin/config/${encodeURIComponent(key)}`, { token }),

  update: (key: string, data: { value: string }, token?: string) =>
    apiClient<AdminConfigItem>(`/api/admin/config/${encodeURIComponent(key)}`, {
      method: 'PUT',
      token,
      body: JSON.stringify(data),
    }),
};
