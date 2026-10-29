import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { walletApi, transactionApi, TransactionItemResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardContent } from '@/components/ui/Card';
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
  ShieldCheck,
  Clock,
  RefreshCw,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const CustomerDashboard: React.FC = () => {
  const { profile, loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const firstName = profile?.fullName?.trim()?.split(/\s+/)[0] || 'there';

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

  const getTransactionLabel = (tx: TransactionItemResponse) => {
    const isCredit = tx.direction === 'CREDIT';
    switch (tx.type) {
      case 'TOP_UP':
        return 'Top-up';
      case 'TRANSFER':
        return isCredit ? 'Money received' : 'Money sent';
      case 'MERCHANT_PAYMENT':
        return tx.counterpartyName ? `Payment to ${tx.counterpartyName}` : 'Payment to business';
      case 'REFUND':
        return 'Refund received';
      default:
        return tx.type;
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESSFUL':
        return <Badge variant="successful" statusDot>Successful</Badge>;
      case 'PENDING':
        return <Badge variant="pending" statusDot>Pending</Badge>;
      case 'HELD':
        return <Badge variant="held" statusDot>Held for review</Badge>;
      case 'FAILED':
        return <Badge variant="failed" statusDot>Failed</Badge>;
      case 'REVERSED':
        return <Badge variant="reversed" statusDot>Returned to you</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Welcome back, {firstName}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Here is your wallet at a glance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline">
            Personal account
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

      {/* Financial Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Available Wallet Balance */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Available balance</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.balanceMinor ?? 0)}
            </div>
            <div className="mt-5 flex gap-2">
              <Link to="/app/wallet" className="flex-1">
                <Button size="sm" className="w-full text-xs font-semibold">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Add money
                </Button>
              </Link>
              <Link to="/app/transfer" className="flex-1">
                <Button size="sm" variant="outline" className="w-full text-xs font-semibold">
                  <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" />
                  Send money
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Added to wallet */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Added to wallet</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.totalTopupsMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Total of your confirmed top-ups
            </p>
          </CardContent>
        </Card>

        {/* Pending top-ups */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Pending top-ups</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : summary?.pendingTopupsCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              Waiting for payment confirmation
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Recent Activity Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Recent activity
            </h2>
            <p className="text-xs text-muted-foreground">
              Your latest payments and top-ups
            </p>
          </div>
          <Link to="/app/activity" className="text-xs font-semibold text-primary hover:underline">
            View full history &rarr;
          </Link>
        </div>

        {isTxError ? (
          <ErrorCard
            title="Failed to load recent activity"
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
            Loading recent activity...
          </div>
        ) : recentTransactions.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title="No activity yet"
            description="Your wallet is active. Once you add money or make transfers, your activity will appear here."
            action={
              <Link to="/app/wallet">
                <Button size="sm" variant="outline">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Add money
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
                                {getTransactionLabel(tx)}
                              </span>
                              {tx.counterpartyName && tx.type !== 'MERCHANT_PAYMENT' && (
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
                          {getStatusBadge(tx.status)}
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
