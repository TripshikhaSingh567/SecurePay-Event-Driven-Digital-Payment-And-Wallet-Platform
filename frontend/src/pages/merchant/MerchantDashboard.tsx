import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { merchantApi, MerchantPaymentItemResponse, MerchantRefundDetailResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { formatINR } from '@/lib/money';
import {
  TrendingUp,
  CreditCard,
  RotateCcw,
  Receipt,
  PlusCircle,
  Clock,
  Wallet,
  RefreshCw,
  Building2,
  ChevronRight,
  BarChart3,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';

export const MerchantDashboard: React.FC = () => {
  const { profile, loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const maskedSub = profile?.sub
    ? `${profile.sub.slice(0, 8)}...${profile.sub.slice(-4)}`
    : 'Unknown';

  // 1. Fetch real summary from /api/merchant/summary
  const {
    data: summary,
    isLoading: isSummaryLoading,
    isError: isSummaryError,
    error: summaryError,
    refetch: refetchSummary,
    isRefetching: isSummaryRefetching,
  } = useQuery({
    queryKey: ['merchantSummary'],
    queryFn: () => merchantApi.getSummary(),
    enabled: isAuthReady,
    retry: 2,
  });

  // 2. Fetch latest 5 payments from /api/merchant/payments
  const {
    data: paymentsData,
    isLoading: isPaymentsLoading,
    refetch: refetchPayments,
  } = useQuery({
    queryKey: ['merchantRecentPayments'],
    queryFn: () => merchantApi.getPayments({ size: 5, sort: 'createdAt,desc' }),
    enabled: isAuthReady,
    retry: 2,
  });

  // 3. Fetch latest 5 refunds from /api/merchant/refunds
  const {
    data: refundsData,
    isLoading: isRefundsLoading,
    refetch: refetchRefunds,
  } = useQuery({
    queryKey: ['merchantRecentRefunds'],
    queryFn: () => merchantApi.getRefunds(0, 5, 'createdAt,desc'),
    enabled: isAuthReady,
    retry: 2,
  });

  const refreshAll = () => {
    refetchSummary();
    refetchPayments();
    refetchRefunds();
  };

  const recentPayments = paymentsData?.items || [];
  const recentRefunds = refundsData?.items || [];

  // Monthly chart data: convert paise to rupees for axis display
  const chartData = (summary?.monthlySeries || []).map((item) => ({
    month: item.month,
    grossRupees: item.grossMinor / 100,
    refundedRupees: item.refundedMinor / 100,
    grossPaise: item.grossMinor,
    refundedPaise: item.refundedMinor,
    netPaise: item.netMinor,
  }));

  const hasChartData =
    chartData.length > 0 &&
    chartData.some((d) => d.grossPaise > 0 || d.refundedPaise > 0);

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Merchant Overview: {profile?.fullName || 'Business'}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Monitor verified customer payments, payment requests, revenue, and refunds.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="refunded" statusDot>
            Merchant Account
          </Badge>
          <Badge variant="outline">Test Mode Active</Badge>
          <Button
            size="sm"
            variant="ghost"
            title="Refresh dashboard data"
            onClick={refreshAll}
            disabled={isSummaryRefetching || isSummaryLoading}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isSummaryRefetching ? 'animate-spin' : ''}`}
            />
          </Button>
        </div>
      </div>

      {/* Profile & Business Credentials Card */}
      <Card className="border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Merchant Profile</CardTitle>
              <CardDescription>Verified business information from /api/me</CardDescription>
            </div>
            <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Business / Full Name</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5">
                {profile?.fullName || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Merchant Email</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5 truncate">
                {profile?.email || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Subject ID</span>
              <span className="font-mono text-foreground text-sm block mt-0.5">
                {maskedSub}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Role</span>
              <div className="flex flex-wrap gap-1 mt-1">
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  ROLE_MERCHANT
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Summary Error Card if request failed */}
      {isSummaryError && (
        <ErrorCard
          title="Failed to load merchant metrics"
          message={
            (summaryError as ApiError)?.message ||
            'Could not retrieve your merchant summary from the server. Please retry.'
          }
          correlationId={(summaryError as ApiError)?.correlationId}
          onRetry={refetchSummary}
        />
      )}

      {/* 6 Real Financial Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* Gross Successful Volume */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Gross Collections</span>
              <TrendingUp className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.grossSuccessfulMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Sum of all successful customer payments
            </p>
          </CardContent>
        </Card>

        {/* Net Revenue */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Net Revenue</span>
              <Receipt className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-emerald-600">
              {isSummaryLoading ? '...' : formatINR(summary?.netMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Gross collections minus refunds (₹0 fees)
            </p>
          </CardContent>
        </Card>

        {/* Wallet Balance */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Merchant Wallet Balance</span>
              <Wallet className="h-4 w-4 text-indigo-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.walletBalanceMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Live double-entry ledger balance
            </p>
          </CardContent>
        </Card>

        {/* Successful Payments Count */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Successful Payments</span>
              <CreditCard className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : summary?.successfulCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Completed customer transactions
            </p>
          </CardContent>
        </Card>

        {/* Total Refunded */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Total Refunded</span>
              <RotateCcw className="h-4 w-4 text-rose-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-rose-600">
              {isSummaryLoading ? '...' : formatINR(summary?.refundedMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Completed reversal journals
            </p>
          </CardContent>
        </Card>

        {/* Pending Requests */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Pending Requests</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : summary?.pendingCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              OPEN payment requests awaiting customer payment
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Revenue Bar Chart */}
      <Card className="border-border">
        <CardHeader className="pb-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-primary" />
              Monthly Revenue Performance
            </CardTitle>
            <CardDescription>
              Gross customer collections compared against completed refunds.
            </CardDescription>
          </div>
          <Link to="/merchant/revenue">
            <Button size="sm" variant="outline" className="text-xs">
              View Detailed Breakdown
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="pt-6">
          {!hasChartData ? (
            <div className="py-8">
              <EmptyState
                icon={BarChart3}
                title="No revenue history recorded yet"
                description="Once customers pay your payment requests, monthly gross volume and refunds will be visualised here."
              />
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 20, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 12, fill: '#64748b' }}
                    axisLine={{ stroke: '#cbd5e1' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(val) => `₹${val}`}
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="rounded-lg border border-border bg-card p-3 shadow-md text-xs space-y-1">
                            <p className="font-semibold text-foreground">{label}</p>
                            <p className="text-primary font-medium">
                              Gross: {formatINR(data.grossPaise)}
                            </p>
                            <p className="text-rose-600 font-medium">
                              Refunded: {formatINR(data.refundedPaise)}
                            </p>
                            <div className="pt-1 border-t border-border font-bold text-foreground">
                              Net: {formatINR(data.netPaise)}
                            </div>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend
                    wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }}
                  />
                  <Bar
                    dataKey="grossRupees"
                    name="Gross Collections"
                    fill="#5B5BD6"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="refundedRupees"
                    name="Completed Refunds"
                    fill="#f43f5e"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Latest 5 Payments & Latest 5 Refunds Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Latest Payments */}
        <Card className="border-border overflow-hidden">
          <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Recent Payments</CardTitle>
              <CardDescription>Latest customer collections received</CardDescription>
            </div>
            <Link to="/merchant/payments">
              <Button size="sm" variant="ghost" className="text-xs">
                View All &rarr;
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {isPaymentsLoading ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                <RefreshCw className="h-5 w-5 animate-spin mx-auto text-primary mb-1.5" />
                Loading recent payments...
              </div>
            ) : recentPayments.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Receipt}
                  title="No payments received yet"
                  description="When customers pay using your payment codes, completed payments appear here."
                  action={
                    <Link to="/merchant/requests">
                      <Button size="sm" variant="outline" className="text-xs">
                        <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                        Create Payment Request
                      </Button>
                    </Link>
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface text-[11px] font-semibold uppercase text-muted-foreground">
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Refundable</th>
                      <th className="py-2.5 px-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {recentPayments.map((p: MerchantPaymentItemResponse) => (
                      <tr key={p.id} className="hover:bg-surface-hover/50">
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-foreground block">
                            {p.customerName || 'Customer'}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {p.maskedCustomerEmail}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold tabular-nums text-emerald-600">
                          {formatINR(p.amountMinor)}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums text-muted-foreground">
                          {formatINR(p.refundableMinor)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground whitespace-nowrap">
                          {new Date(p.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Latest Refunds */}
        <Card className="border-border overflow-hidden">
          <CardHeader className="pb-3 border-b border-border/60 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Recent Refunds</CardTitle>
              <CardDescription>Latest reversal operations completed</CardDescription>
            </div>
            <Link to="/merchant/refunds">
              <Button size="sm" variant="ghost" className="text-xs">
                View All &rarr;
              </Button>
            </Link>
          </CardHeader>
          <CardContent className="p-0">
            {isRefundsLoading ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                <RefreshCw className="h-5 w-5 animate-spin mx-auto text-primary mb-1.5" />
                Loading recent refunds...
              </div>
            ) : recentRefunds.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={RotateCcw}
                  title="No refunds issued"
                  description="Refunds issued to customers from successful payments will be recorded here."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-border bg-surface text-[11px] font-semibold uppercase text-muted-foreground">
                      <th className="py-2.5 px-3">Customer</th>
                      <th className="py-2.5 px-3">Amount</th>
                      <th className="py-2.5 px-3">Reason</th>
                      <th className="py-2.5 px-3 text-right">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {recentRefunds.map((r: MerchantRefundDetailResponse) => (
                      <tr key={r.id} className="hover:bg-surface-hover/50">
                        <td className="py-2.5 px-3">
                          <span className="font-medium text-foreground block">
                            {r.customerName || 'Customer'}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {r.maskedCustomerEmail}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-bold tabular-nums text-rose-600">
                          - {formatINR(r.amountMinor)}
                        </td>
                        <td className="py-2.5 px-3 text-muted-foreground max-w-[140px] truncate" title={r.reason}>
                          {r.reason}
                        </td>
                        <td className="py-2.5 px-3 text-right text-muted-foreground whitespace-nowrap">
                          {new Date(r.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
