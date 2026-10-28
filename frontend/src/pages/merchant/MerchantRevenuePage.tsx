import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { merchantApi, MonthlyRevenueResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { formatINR } from '@/lib/money';
import {
  TrendingUp,
  Receipt,
  RotateCcw,
  Wallet,
  Info,
  RefreshCw,
  BarChart3,
  Calendar,
} from 'lucide-react';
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

export const MerchantRevenuePage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  // Single source of truth for revenue numbers: GET /api/merchant/summary
  const {
    data: summary,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['merchantRevenueSummary'],
    queryFn: () => merchantApi.getSummary(),
    enabled: isAuthReady,
    retry: 2,
  });

  const monthlySeries = summary?.monthlySeries || [];

  const chartData = monthlySeries.map((item) => ({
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
            Revenue &amp; Analytics
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Transparent revenue tracking derived directly from double-entry ledger transactions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching || isLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Definitions Callout Banner */}
      <div className="p-4 rounded-2xl bg-surface border border-border shadow-subtle space-y-2">
        <div className="flex items-center gap-2 text-foreground font-semibold text-sm">
          <Info className="h-4 w-4 text-primary" />
          Revenue Accounting Definitions
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-muted-foreground pt-1">
          <div className="p-2.5 rounded-lg bg-card border border-border">
            <span className="font-semibold text-foreground block">Gross Revenue</span>
            Sum of all settled, successful customer payments credited to your account.
          </div>
          <div className="p-2.5 rounded-lg bg-card border border-border">
            <span className="font-semibold text-foreground block">Refunds Deducted</span>
            Sum of all completed customer refunds reversed from your account.
          </div>
          <div className="p-2.5 rounded-lg bg-card border border-border">
            <span className="font-semibold text-emerald-600 block">Net Revenue (Gross - Refunds)</span>
            Strictly Gross minus Refunds. Test-mode platform fees are ₹0.00.
          </div>
        </div>
      </div>

      {/* Error Card */}
      {isError && (
        <ErrorCard
          title="Failed to load revenue summary"
          message={
            (error as ApiError)?.message ||
            'Could not retrieve revenue figures from the server.'
          }
          correlationId={(error as ApiError)?.correlationId}
          onRetry={() => refetch()}
        />
      )}

      {/* 4 Core Revenue Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Gross Collections</span>
              <TrendingUp className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isLoading ? '...' : formatINR(summary?.grossSuccessfulMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              From {summary?.successfulCount ?? 0} settled transactions
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Total Refunded</span>
              <RotateCcw className="h-4 w-4 text-rose-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums text-rose-600">
              {isLoading ? '...' : `- ${formatINR(summary?.refundedMinor ?? 0)}`}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Customer refunds reversed
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Net Revenue</span>
              <Receipt className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums text-emerald-600">
              {isLoading ? '...' : formatINR(summary?.netMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Gross minus completed refunds
            </p>
          </CardContent>
        </Card>

        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Merchant Wallet</span>
              <Wallet className="h-4 w-4 text-indigo-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isLoading ? '...' : formatINR(summary?.walletBalanceMinor ?? 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Current available ledger balance
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly Bar Chart */}
      <Card className="border-border">
        <CardHeader className="pb-2 border-b border-border/60">
          <CardTitle className="text-base flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" />
            Monthly Revenue Trends
          </CardTitle>
          <CardDescription>
            Gross volume and refunds comparison per calendar month.
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {!hasChartData ? (
            <div className="py-8">
              <EmptyState
                icon={BarChart3}
                title="No monthly revenue data"
                description="There are no completed payments or refunds recorded for the active period."
              />
            </div>
          ) : (
            <div className="h-72 w-full">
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
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                  <Bar
                    dataKey="grossRupees"
                    name="Gross Volume"
                    fill="#5B5BD6"
                    radius={[4, 4, 0, 0]}
                  />
                  <Bar
                    dataKey="refundedRupees"
                    name="Refunds"
                    fill="#f43f5e"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Month-by-Month Breakdown Table */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <CardTitle className="text-base flex items-center gap-2">
            <Calendar className="h-4 w-4 text-primary" />
            Monthly Revenue Breakdown
          </CardTitle>
          <CardDescription>
            Tabular view of gross receipts, refunds, and net margin per month.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {monthlySeries.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No historical monthly series available yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Billing Month</th>
                    <th className="py-3 px-4">Gross Collections</th>
                    <th className="py-3 px-4">Refunded</th>
                    <th className="py-3 px-4">Platform Fees</th>
                    <th className="py-3 px-4">Net Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border text-xs">
                  {monthlySeries.map((m: MonthlyRevenueResponse) => (
                    <tr key={m.month} className="hover:bg-surface-hover/50">
                      <td className="py-3.5 px-4 font-semibold text-foreground font-mono">
                        {m.month}
                      </td>
                      <td className="py-3.5 px-4 font-bold tabular-nums text-foreground">
                        {formatINR(m.grossMinor)}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-rose-600">
                        {m.refundedMinor > 0 ? `- ${formatINR(m.refundedMinor)}` : '₹0.00'}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-muted-foreground">
                        ₹0.00 (Test Mode)
                      </td>
                      <td className="py-3.5 px-4 font-bold tabular-nums text-emerald-600">
                        {formatINR(m.netMinor)}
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
  );
};
