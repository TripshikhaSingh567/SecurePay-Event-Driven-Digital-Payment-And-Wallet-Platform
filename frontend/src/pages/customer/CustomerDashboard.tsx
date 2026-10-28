import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { walletApi, transactionApi, TransactionItemResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { formatINR } from '@/lib/money';
import {
  Wallet,
  ArrowUp,
  ArrowDown,
  ArrowUpRight,
  PlusCircle,
  Receipt,
  UserCheck,
  ShieldCheck,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const CustomerDashboard: React.FC = () => {
  const { profile, loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const maskedSub = profile?.sub
    ? `${profile.sub.slice(0, 8)}...${profile.sub.slice(-4)}`
    : 'Unknown';

  // Fetch real summary from backend (gated on auth state, capped retries)
  const {
    data: summary,
    isLoading: isSummaryLoading,
    isError: isSummaryError,
    error: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ['walletSummary'],
    queryFn: () => walletApi.getSummary(),
    enabled: isAuthReady,
    retry: 2,
  });

  // Fetch recent 5 transactions from backend (gated on auth state, capped retries)
  const {
    data: txData,
    isLoading: isTxLoading,
    isError: isTxError,
    error: txError,
    refetch: refetchTx,
  } = useQuery({
    queryKey: ['recentTransactions'],
    queryFn: () => transactionApi.getTransactions(0, 5, 'createdAt,desc'),
    enabled: isAuthReady,
    retry: 2,
  });

  const recentTransactions = txData?.content || [];

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Welcome back, {profile?.fullName || 'Customer'}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Personal wallet overview and recent ledger activity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="successful" statusDot>
            Account Active
          </Badge>
          <Badge variant="outline">
            {profile?.accountType || 'CUSTOMER'}
          </Badge>
          <Button
            size="sm"
            variant="ghost"
            title="Refresh dashboard data"
            onClick={() => {
              refetchSummary();
              refetchTx();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* Account Profile Card */}
      <Card className="border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Identity &amp; Authentication Details</CardTitle>
              <CardDescription>Live data verified from backend /api/me</CardDescription>
            </div>
            <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Full Name</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5">
                {profile?.fullName || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Email Address</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5 truncate">
                {profile?.email || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Keycloak Subject ID</span>
              <span className="font-mono text-foreground text-sm block mt-0.5">
                {maskedSub}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Assigned Roles</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {profile?.roles && profile.roles.length > 0 ? (
                  profile.roles.map((role) => (
                    <span
                      key={role}
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary-subtle text-primary"
                    >
                      {role}
                    </span>
                  ))
                ) : (
                  <span className="text-muted-foreground">None</span>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Error Card if request failed */}
      {isSummaryError && (
        <ErrorCard
          title="Failed to load wallet metrics"
          message={
            (summaryError as ApiError)?.message ||
            'Could not retrieve your wallet balance. Please check your connection or retry.'
          }
          correlationId={(summaryError as ApiError)?.correlationId}
          onRetry={() => refetchSummary()}
        />
      )}

      {/* Real Financial Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Available Wallet Balance */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Available Wallet Balance</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.balanceMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {(summary?.balanceMinor ?? 0).toLocaleString()} paise • Strict integer minor units
            </p>
            <div className="mt-4 flex gap-2">
              <Link to="/app/wallet" className="flex-1">
                <Button size="sm" className="w-full text-xs font-semibold">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Top-up Funds
                </Button>
              </Link>
              <Link to="/app/transfer" className="flex-1">
                <Button size="sm" variant="outline" className="w-full text-xs font-semibold">
                  <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" />
                  Transfer
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Lifetime Top-ups */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Total Successful Top-ups</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.totalTopupsMinor ?? 0)}
            </div>
            <p className="text-xs text-emerald-600 font-medium mt-1">
              Verified server-side via Razorpay
            </p>
            <div className="mt-4 text-xs text-muted-foreground pt-3 border-t border-border">
              Persisted in double-entry ledger journals
            </div>
          </CardContent>
        </Card>

        {/* Pending Operations */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Pending Top-ups</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : summary?.pendingTopupsCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Auto-reconciled every 2 minutes
            </p>
            <div className="mt-4 text-xs text-muted-foreground pt-3 border-t border-border">
              Reconciles with Razorpay order status
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Recent Transactions Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Recent Transactions
            </h2>
            <p className="text-xs text-muted-foreground">
              Last 5 operations recorded on your ledger account.
            </p>
          </div>
          <Link to="/app/activity" className="text-xs font-semibold text-primary hover:underline">
            View full history &rarr;
          </Link>
        </div>

        {isTxError ? (
          <ErrorCard
            title="Failed to load recent transactions"
            message={
              (txError as ApiError)?.message ||
              'Could not retrieve recent transactions. Please retry.'
            }
            correlationId={(txError as ApiError)?.correlationId}
            onRetry={() => refetchTx()}
          />
        ) : isTxLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <RefreshCw className="h-5 w-5 animate-spin mx-auto text-primary mb-2" />
            Loading ledger activity...
          </div>
        ) : recentTransactions.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No transactions yet"
            description="Your wallet is active. Once you complete top-ups through Razorpay or transfer funds, all verified journal entries will appear here."
            action={
              <Link to="/app/wallet">
                <Button size="sm" variant="outline">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Top-up Wallet Now
                </Button>
              </Link>
            }
          />
        ) : (
          <Card className="border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Reference</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentTransactions.map((tx: TransactionItemResponse) => {
                    const isCredit = tx.direction === 'CREDIT';
                    return (
                      <tr key={tx.id} className="hover:bg-surface-hover/40 transition-colors">
                        <td className="py-3 px-4 font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <div
                              className={`h-7 w-7 rounded-full flex items-center justify-center shrink-0 ${
                                isCredit
                                  ? 'bg-emerald-50 text-emerald-600'
                                  : 'bg-rose-50 text-rose-600'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowUp className="h-3.5 w-3.5 stroke-[2.5]" />
                              ) : (
                                <ArrowDown className="h-3.5 w-3.5 stroke-[2.5]" />
                              )}
                            </div>
                            <div>
                              <span className="font-semibold text-xs block">
                                {tx.type === 'MERCHANT_PAYMENT'
                                  ? 'Merchant Payment'
                                  : tx.type === 'REFUND'
                                  ? 'Refund'
                                  : tx.type === 'TOP_UP'
                                  ? 'Wallet Top-up'
                                  : tx.type === 'TRANSFER'
                                  ? 'P2P Transfer'
                                  : tx.type}
                              </span>
                              {tx.counterpartyName && (
                                <span className="text-[11px] text-muted-foreground block truncate max-w-[140px]">
                                  {tx.counterpartyName}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground">
                          {tx.reference || '—'}
                        </td>
                        <td className="py-3 px-4 text-xs font-bold tabular-nums">
                          <span className={isCredit ? 'text-emerald-600' : 'text-foreground'}>
                            {isCredit ? '+' : '-'} {formatINR(tx.amountMinor)}
                          </span>
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={
                              tx.status === 'SUCCESSFUL'
                                ? 'successful'
                                : tx.status === 'PENDING'
                                ? 'pending'
                                : tx.status === 'HELD'
                                ? 'held'
                                : tx.status === 'FAILED'
                                ? 'failed'
                                : 'reversed'
                            }
                            statusDot
                          >
                            {tx.status}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-xs text-muted-foreground text-right">
                          {new Date(tx.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};
