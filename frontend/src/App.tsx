import React from 'react';
import { BrowserRouter, Routes, Route, Outlet, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/auth/AuthContext';
import { ToastProvider } from '@/components/ui/Toast';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { AppShell, NavItem } from '@/components/layout/AppShell';

// Public Pages
import { HomePage } from '@/pages/HomePage';
import { LoginPage } from '@/pages/LoginPage';
import { RegisterPage } from '@/pages/RegisterPage';
import { AuthCallbackPage } from '@/pages/AuthCallbackPage';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { ComingSoonPage } from '@/pages/ComingSoonPage';

// Customer Pages
import { CustomerDashboard } from '@/pages/customer/CustomerDashboard';
import { WalletPage } from '@/pages/customer/WalletPage';
import { ActivityPage } from '@/pages/customer/ActivityPage';
import { BeneficiariesPage } from '@/pages/customer/BeneficiariesPage';
import { SendMoneyPage } from '@/pages/customer/SendMoneyPage';
import { PayMerchantPage } from '@/pages/customer/PayMerchantPage';

// Merchant Pages
import { MerchantDashboard } from '@/pages/merchant/MerchantDashboard';
import { PaymentRequestsPage } from '@/pages/merchant/PaymentRequestsPage';
import { MerchantPaymentsPage } from '@/pages/merchant/MerchantPaymentsPage';
import { MerchantRefundsPage } from '@/pages/merchant/MerchantRefundsPage';
import { MerchantRevenuePage } from '@/pages/merchant/MerchantRevenuePage';

// Admin Pages
import { AdminDashboard } from '@/pages/admin/AdminDashboard';
import { AdminAlertsPage } from '@/pages/admin/AdminAlertsPage';
import { AdminAlertDetailPage } from '@/pages/admin/AdminAlertDetailPage';

// Icons
import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  Users,
  History,
  Settings,
  CreditCard,
  QrCode,
  RotateCcw,
  TrendingUp,
  Activity,
  ShieldAlert,
  FileText,
  Sliders,
} from 'lucide-react';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Navigation item definitions
const customerNavItems: NavItem[] = [
  { label: 'Dashboard', path: '/app', icon: LayoutDashboard },
  { label: 'Wallet & Top-up', path: '/app/wallet', icon: Wallet },
  { label: 'P2P Transfers', path: '/app/transfer', icon: ArrowLeftRight },
  { label: 'Pay Merchant', path: '/app/pay', icon: QrCode },
  { label: 'Beneficiaries', path: '/app/beneficiaries', icon: Users },
  { label: 'Activity & Statements', path: '/app/activity', icon: History },
  { label: 'Account Settings', path: '/app/settings', icon: Settings },
];

const merchantNavItems: NavItem[] = [
  { label: 'Overview', path: '/merchant', icon: LayoutDashboard },
  { label: 'Payment Requests', path: '/merchant/requests', icon: QrCode },
  { label: 'Payments', path: '/merchant/payments', icon: CreditCard },
  { label: 'Refunds', path: '/merchant/refunds', icon: RotateCcw },
  { label: 'Revenue', path: '/merchant/revenue', icon: TrendingUp },
  { label: 'Merchant Settings', path: '/merchant/settings', icon: Settings },
];

const adminNavItems: NavItem[] = [
  { label: 'System Health', path: '/admin', icon: Activity },
  { label: 'Fraud Alerts', path: '/admin/alerts', icon: ShieldAlert },
  { label: 'User Directory', path: '/admin/users', icon: Users },
  { label: 'Audit Logs', path: '/admin/audit', icon: FileText },
  { label: 'Platform Config', path: '/admin/config', icon: Sliders },
];

export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/auth/callback" element={<AuthCallbackPage />} />

              {/* Customer Portal */}
              <Route
                path="/app"
                element={
                  <ProtectedRoute requiredRole="CUSTOMER">
                    <AppShell
                      roleTitle="Customer"
                      roleBadgeVariant="default"
                      navItems={customerNavItems}
                    >
                      <Outlet />
                    </AppShell>
                  </ProtectedRoute>
                }
              >
                <Route index element={<CustomerDashboard />} />
                <Route path="wallet" element={<WalletPage />} />
                <Route path="transfer" element={<SendMoneyPage />} />
                <Route path="transfers" element={<Navigate to="/app/transfer" replace />} />
                <Route path="pay" element={<PayMerchantPage />} />
                <Route path="beneficiaries" element={<BeneficiariesPage />} />
                <Route path="activity" element={<ActivityPage />} />
                <Route
                  path="settings"
                  element={
                    <ComingSoonPage
                      featureName="Account Settings & Security"
                      phase="Phase 2"
                      description="TOTP Multi-Factor Authentication management, active sessions, and notification preferences."
                      returnPath="/app"
                    />
                  }
                />
              </Route>

              {/* Merchant Portal */}
              <Route
                path="/merchant"
                element={
                  <ProtectedRoute requiredRole="MERCHANT">
                    <AppShell
                      roleTitle="Merchant"
                      roleBadgeVariant="refunded"
                      navItems={merchantNavItems}
                    >
                      <Outlet />
                    </AppShell>
                  </ProtectedRoute>
                }
              >
                <Route index element={<MerchantDashboard />} />
                <Route path="requests" element={<PaymentRequestsPage />} />
                <Route path="payments" element={<MerchantPaymentsPage />} />
                <Route path="refunds" element={<MerchantRefundsPage />} />
                <Route path="revenue" element={<MerchantRevenuePage />} />
                <Route path="links" element={<Navigate to="/merchant/requests" replace />} />
                <Route
                  path="apikeys"
                  element={
                    <ComingSoonPage
                      featureName="Developer API Keys"
                      phase="Planned"
                      description="API keys with hashed secret storage and permission scopes."
                      returnPath="/merchant"
                    />
                  }
                />
                <Route path="settlements" element={<Navigate to="/merchant/revenue" replace />} />
                <Route
                  path="settings"
                  element={
                    <ComingSoonPage
                      featureName="Merchant Settings"
                      phase="Planned"
                      description="Webhook endpoint registration, HMAC signature secrets, and business details."
                      returnPath="/merchant"
                    />
                  }
                />
              </Route>

              {/* Administrator Portal */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requiredRole="ADMIN">
                    <AppShell
                      roleTitle="Admin"
                      roleBadgeVariant="failed"
                      navItems={adminNavItems}
                    >
                      <Outlet />
                    </AppShell>
                  </ProtectedRoute>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="alerts" element={<AdminAlertsPage />} />
                <Route path="alerts/:id" element={<AdminAlertDetailPage />} />
                <Route path="fraud" element={<Navigate to="/admin/alerts" replace />} />
                <Route
                  path="users"
                  element={
                    <ComingSoonPage
                      featureName="User Directory"
                      phase="Phase 2"
                      description="User management, account freeze controls, and Keycloak role mappings."
                      returnPath="/admin"
                    />
                  }
                />
                <Route
                  path="audit"
                  element={
                    <ComingSoonPage
                      featureName="Platform Audit Trail"
                      phase="Phase 7"
                      description="Centralized audit log with correlation IDs, IP tracking, and tamper-evident event records."
                      returnPath="/admin"
                    />
                  }
                />
                <Route
                  path="config"
                  element={
                    <ComingSoonPage
                      featureName="Platform Configuration"
                      phase="Phase 7"
                      description="Dynamic system parameters, maintenance mode toggles, and risk thresholds."
                      returnPath="/admin"
                    />
                  }
                />
              </Route>

              {/* 404 Not Found Catch-All */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
