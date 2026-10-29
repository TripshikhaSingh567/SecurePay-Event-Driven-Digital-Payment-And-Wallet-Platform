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

  // Monthly chart data: convert minor units to rupees for axis display
  const chartData = (summary?.monthlySeries || []).map((item) => ({
    month: item.month,
    grossRupees: item.grossMinor / 100,
    refundedRupees: item.refundedMinor / 100,
    grossMinor: item.grossMinor,
    refundedMinor: item.refundedMinor,
    netMinor: item.netMinor,
  }));

  const hasChartData =
    chartData.length > 0 &&
    chartData.some((d) => d.grossMinor > 0 || d.refundedMinor > 0);

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {profile?.fullName ? `Welcome back, ${profile.fullName}` : 'Welcome back'}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Business portal
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="refunded" statusDot>
            Business account
          </Badge>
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

      {/* Summary Error Card if request failed */}
      {isSummaryError && (
        <ErrorCard
          title="Failed to load dashboard metrics"
          message={
            (summaryError as ApiError)?.message ||
            'Could not retrieve your summary. Please try again.'
          }
          correlationId={(summaryError as ApiError)?.correlationId}
          onRetry={refetchSummary}
        />
      )}

      {/* 6 Core Financial Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* 1. Total collected */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Total collected</span>
              <TrendingUp className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.grossSuccessfulMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Total customer payments received
            </p>
          </CardContent>
        </Card>

        {/* 2. Net revenue */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Net revenue</span>
              <Receipt className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-emerald-600">
              {isSummaryLoading ? '...' : formatINR(summary?.netMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Total collected minus refunds
            </p>
          </CardContent>
        </Card>

        {/* 3. Wallet balance */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Wallet balance</span>
              <Wallet className="h-4 w-4 text-indigo-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : formatINR(summary?.walletBalanceMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Available balance
            </p>
          </CardContent>
        </Card>

        {/* 4. Successful payments */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Successful payments</span>
              <CreditCard className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : summary?.successfulCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Payments completed by customers
            </p>
          </CardContent>
        </Card>

        {/* 5. Refunded */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Refunded</span>
              <RotateCcw className="h-4 w-4 text-rose-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-rose-600">
              {isSummaryLoading ? '...' : formatINR(summary?.refundedMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Total returned to customers
            </p>
          </CardContent>
        </Card>

        {/* 6. Open requests */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Open requests</span>
              <Clock className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isSummaryLoading ? '...' : summary?.pendingCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Awaiting customer payment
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
              Monthly revenue
            </CardTitle>
            <CardDescription>
              Collections and refunds by month
            </CardDescription>
          </div>
          <Link to="/merchant/revenue">
            <Button size="sm" variant="outline" className="text-xs">
              View details
              <ChevronRight className="ml-1 h-3.5 w-3.5" />
            </Button>
          </Link>
        </CardHeader>
        <CardContent className="pt-6">
          {!hasChartData ? (
            <div className="py-8">
              <EmptyState
                icon={BarChart3}
                title="No revenue recorded yet"
                description="When customers pay your payment requests, monthly collections and refunds will appear here."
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
                              Collected: {formatINR(data.grossMinor)}
                            </p>
                            <p className="text-rose-600 font-medium">
                              Refunded: {formatINR(data.refundedMinor)}
                            </p>
                            <div className="pt-1 border-t border-border font-bold text-foreground">
                              Net: {formatINR(data.netMinor)}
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
                    name="Collected"
                    fill="#5B5BD6"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="refundedRupees"
                    name="Refunded"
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
              <CardTitle className="text-base">Recent payments</CardTitle>
              <CardDescription>Latest payments received from customers</CardDescription>
            </div>
            <Link to="/merchant/payments">
              <Button size="sm" variant="ghost" className="text-xs">
                View all &rarr;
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
                  description="When customers pay using your payment codes, payments will appear here."
                  action={
                    <Link to="/merchant/requests">
                      <Button size="sm" variant="outline" className="text-xs">
                        <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                        Create payment request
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
                          <span className="text-[10px] text-muted-foreground">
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
              <CardTitle className="text-base">Recent refunds</CardTitle>
              <CardDescription>Latest refunds issued to customers</CardDescription>
            </div>
            <Link to="/merchant/refunds">
              <Button size="sm" variant="ghost" className="text-xs">
                View all &rarr;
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
                  title="No refunds issued yet"
                  description="When you issue refunds to customers, they will appear here."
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
                          <span className="text-[10px] text-muted-foreground">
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