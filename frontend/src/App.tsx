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

// Shared Feature Pages
import { NotificationsPage } from '@/pages/NotificationsPage';
import { ProfileSettingsPage } from '@/pages/ProfileSettingsPage';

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
import { AdminUsersPage } from '@/pages/admin/AdminUsersPage';
import { AdminTransactionsPage } from '@/pages/admin/AdminTransactionsPage';
import { AdminAuditLogsPage } from '@/pages/admin/AdminAuditLogsPage';
import { AdminHealthPage } from '@/pages/admin/AdminHealthPage';
import { AdminConfigPage } from '@/pages/admin/AdminConfigPage';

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
  { label: 'Wallet', path: '/app/wallet', icon: Wallet },
  { label: 'Send money', path: '/app/transfer', icon: ArrowLeftRight },
  { label: 'Pay a business', path: '/app/pay', icon: QrCode },
  { label: 'Recipients', path: '/app/beneficiaries', icon: Users },
  { label: 'Activity', path: '/app/activity', icon: History },
  { label: 'Settings', path: '/app/settings', icon: Settings },
];

const merchantNavItems: NavItem[] = [
  { label: 'Dashboard', path: '/merchant', icon: LayoutDashboard },
  { label: 'Payment requests', path: '/merchant/requests', icon: QrCode },
  { label: 'Payments', path: '/merchant/payments', icon: CreditCard },
  { label: 'Refunds', path: '/merchant/refunds', icon: RotateCcw },
  { label: 'Revenue', path: '/merchant/revenue', icon: TrendingUp },
  { label: 'Settings', path: '/merchant/settings', icon: Settings },
];

const adminNavItems: NavItem[] = [
  { label: 'Overview', path: '/admin', icon: LayoutDashboard },
  { label: 'System status', path: '/admin/health', icon: Activity },
  { label: 'Transfer reviews', path: '/admin/alerts', icon: ShieldAlert },
  { label: 'Transactions', path: '/admin/transactions', icon: CreditCard },
  { label: 'User Directory', path: '/admin/users', icon: Users },
  { label: 'Activity log', path: '/admin/audit', icon: FileText },
  { label: 'Settings & limits', path: '/admin/config', icon: Sliders },
  { label: 'Settings', path: '/admin/settings', icon: Settings },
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

              {/* Customer Routes (Requires CUSTOMER role) */}
              <Route
                path="/app"
                element={
                  <ProtectedRoute requiredRole="CUSTOMER">
                    <AppShell roleTitle="Customer" roleBadgeVariant="default" navItems={customerNavItems}>
                      <Outlet />
                    </AppShell>
                  </ProtectedRoute>
                }
              >
                <Route index element={<CustomerDashboard />} />
                <Route path="wallet" element={<WalletPage />} />
                <Route path="transfer" element={<SendMoneyPage />} />
                <Route path="beneficiaries" element={<BeneficiariesPage />} />
                <Route path="pay" element={<PayMerchantPage />} />
                <Route path="activity" element={<ActivityPage />} />
                <Route path="settings" element={<ProfileSettingsPage />} />
                <Route path="notifications" element={<NotificationsPage baseRoute="/app" />} />
              </Route>

              {/* Merchant Routes (Requires MERCHANT role) */}
              <Route
                path="/merchant"
                element={
                  <ProtectedRoute requiredRole="MERCHANT">
                    <AppShell roleTitle="Merchant" roleBadgeVariant="merchant" navItems={merchantNavItems}>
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
                <Route path="settings" element={<ProfileSettingsPage />} />
                <Route path="notifications" element={<NotificationsPage baseRoute="/merchant" />} />
              </Route>

              {/* Admin Routes (Requires ADMIN role) */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute requiredRole="ADMIN">
                    <AppShell roleTitle="Admin" roleBadgeVariant="admin" navItems={adminNavItems}>
                      <Outlet />
                    </AppShell>
                  </ProtectedRoute>
                }
              >
                <Route index element={<AdminDashboard />} />
                <Route path="health" element={<AdminHealthPage />} />
                <Route path="alerts" element={<AdminAlertsPage />} />
                <Route path="alerts/:id" element={<AdminAlertDetailPage />} />
                <Route path="transactions" element={<AdminTransactionsPage />} />
                <Route path="users" element={<AdminUsersPage />} />
                <Route path="audit" element={<AdminAuditLogsPage />} />
                <Route path="config" element={<AdminConfigPage />} />
                <Route path="settings" element={<ProfileSettingsPage />} />
                <Route path="notifications" element={<NotificationsPage baseRoute="/admin" />} />
              </Route>

              {/* 404 Catch-All */}
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </BrowserRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
