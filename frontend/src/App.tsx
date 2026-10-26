import React from 'react';
import { BrowserRouter, Routes, Route, Outlet } from 'react-router-dom';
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

// Dashboards
import { CustomerDashboard } from '@/pages/customer/CustomerDashboard';
import { MerchantDashboard } from '@/pages/merchant/MerchantDashboard';
import { AdminDashboard } from '@/pages/admin/AdminDashboard';

// Icons
import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  Users,
  History,
  Settings,
  CreditCard,
  Link2,
  Key,
  Receipt,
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
  { label: 'P2P Transfers', path: '/app/transfers', icon: ArrowLeftRight },
  { label: 'Beneficiaries', path: '/app/beneficiaries', icon: Users },
  { label: 'Activity & Statements', path: '/app/activity', icon: History },
  { label: 'Account Settings', path: '/app/settings', icon: Settings },
];

const merchantNavItems: NavItem[] = [
  { label: 'Overview', path: '/merchant', icon: LayoutDashboard },
  { label: 'Customer Payments', path: '/merchant/payments', icon: CreditCard },
  { label: 'Payment Links', path: '/merchant/links', icon: Link2 },
  { label: 'API Keys', path: '/merchant/apikeys', icon: Key },
  { label: 'Settlements', path: '/merchant/settlements', icon: Receipt },
  { label: 'Merchant Settings', path: '/merchant/settings', icon: Settings },
];

const adminNavItems: NavItem[] = [
  { label: 'System Health', path: '/admin', icon: Activity },
  { label: 'Fraud & Risk Engine', path: '/admin/fraud', icon: ShieldAlert },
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
                <Route
                  path="wallet"
                  element={
                    <ComingSoonPage
                      featureName="Wallet & Top-up"
                      phase="Phase 4"
                      description="Simulated Razorpay payment gateway top-up with cryptographic server-side signature verification."
                      returnPath="/app"
                    />
                  }
                />
                <Route
                  path="transfers"
                  element={
                    <ComingSoonPage
                      featureName="P2P Transfers"
                      phase="Phase 4"
                      description="Zero-loss peer-to-peer transfers with orchestrated hold sagas, idempotency keys, and automated compensation."
                      returnPath="/app"
                    />
                  }
                />
                <Route
                  path="beneficiaries"
                  element={
                    <ComingSoonPage
                      featureName="Beneficiary Directory"
                      phase="Phase 4"
                      description="Saved recipient address book with account lookup privacy protection and risk validation."
                      returnPath="/app"
                    />
                  }
                />
                <Route
                  path="activity"
                  element={
                    <ComingSoonPage
                      featureName="Activity & Ledger Statements"
                      phase="Phase 3"
                      description="Full double-entry transaction history with journal audit numbers and download capabilities."
                      returnPath="/app"
                    />
                  }
                />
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
                <Route
                  path="payments"
                  element={
                    <ComingSoonPage
                      featureName="Customer Payments"
                      phase="Phase 4"
                      description="Live feed of received customer wallet payments with status transition tracking."
                      returnPath="/merchant"
                    />
                  }
                />
                <Route
                  path="links"
                  element={
                    <ComingSoonPage
                      featureName="Payment Links"
                      phase="Phase 4"
                      description="Generate single-use payment request links with customizable expiration and reference IDs."
                      returnPath="/merchant"
                    />
                  }
                />
                <Route
                  path="apikeys"
                  element={
                    <ComingSoonPage
                      featureName="API Keys"
                      phase="Phase 4"
                      description="Generate developer API keys with hashed secret storage and permission scopes."
                      returnPath="/merchant"
                    />
                  }
                />
                <Route
                  path="settlements"
                  element={
                    <ComingSoonPage
                      featureName="Settlement Engine"
                      phase="Phase 6"
                      description="Automated gross-to-net settlement calculations, refund deductions, and batch transfers."
                      returnPath="/merchant"
                    />
                  }
                />
                <Route
                  path="settings"
                  element={
                    <ComingSoonPage
                      featureName="Merchant Settings"
                      phase="Phase 2"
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
                <Route
                  path="fraud"
                  element={
                    <ComingSoonPage
                      featureName="Fraud & Risk Engine"
                      phase="Phase 5"
                      description="Real-time Kafka event processor with velocity checks, volume threshold rules, and manual case review queues."
                      returnPath="/admin"
                    />
                  }
                />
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
