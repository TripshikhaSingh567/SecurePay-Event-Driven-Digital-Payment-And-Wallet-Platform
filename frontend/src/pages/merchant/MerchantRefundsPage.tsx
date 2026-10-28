import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import {
  merchantApi,
  MerchantRefundDetailResponse,
  ApiError,
} from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { formatINR } from '@/lib/money';
import {
  RotateCcw,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  User,
} from 'lucide-react';

export const MerchantRefundsPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [page, setPage] = useState<number>(0);
  const pageSize = 10;
  const [selectedRefund, setSelectedRefund] = useState<MerchantRefundDetailResponse | null>(null);

  const {
    data: pagedData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['merchantRefunds', page, pageSize],
    queryFn: () => merchantApi.getRefunds(page, pageSize, 'createdAt,desc'),
    enabled: isAuthReady,
    retry: 2,
  });

  const items = pagedData?.items || [];
  const totalPages = pagedData?.totalPages || 0;

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Customer Refunds
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Audit log of all ledger reversals and customer refunds issued by your merchant account.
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

      {/* Refunds Table Card */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Refunds Log</CardTitle>
              <CardDescription>
                Showing {items.length} of {pagedData?.totalElements ?? 0} reversal records
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isError ? (
            <div className="p-6">
              <ErrorCard
                title="Failed to load refunds"
                message={
                  (error as ApiError)?.message ||
                  'Could not retrieve refunds from the server.'
                }
                correlationId={(error as ApiError)?.correlationId}
                onRetry={() => refetch()}
              />
            </div>
          ) : isLoading ? (
            <div className="py-16 text-center text-muted-foreground text-sm space-y-2">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p>Loading refunds...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={RotateCcw}
                title="No refunds recorded"
                description="When you issue refunds from customer payments, the double-entry reversal details will be listed here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Original Tx ID</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((r: MerchantRefundDetailResponse) => (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedRefund(r)}
                      className="hover:bg-surface-hover/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-medium text-foreground">
                        <span className="block font-semibold">
                          {r.customerName || 'Customer'}
                        </span>
                        <span className="text-xs text-muted-foreground font-mono">
                          {r.maskedCustomerEmail}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-bold tabular-nums text-rose-600">
                        - {formatINR(r.amountMinor)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground max-w-xs truncate" title={r.reason}>
                        {r.reason}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={r.status === 'COMPLETED' ? 'successful' : 'failed'}
                          statusDot
                        >
                          {r.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[11px] text-muted-foreground">
                        {r.originalTransactionId.slice(0, 8)}...
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(r.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedRefund(r);
                          }}
                          className="h-7 text-xs"
                        >
                          Details
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-surface text-xs text-muted-foreground">
              <span>
                Page {page + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0}
                  className="h-7 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1}
                  className="h-7 text-xs"
                >
                  Next
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Refund Detail Dialog */}
      <Dialog
        open={Boolean(selectedRefund)}
        onOpenChange={(open) => !open && setSelectedRefund(null)}
        title="Refund Details"
        description="Double-entry ledger reversal record."
      >
        {selectedRefund && (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-surface border border-border text-center space-y-1">
              <span className="text-muted-foreground font-medium block">Refunded Amount</span>
              <span className="text-2xl font-extrabold tabular-nums text-rose-600 block">
                - {formatINR(selectedRefund.amountMinor)}
              </span>
              <span className="text-[11px] text-muted-foreground font-mono">
                {selectedRefund.amountMinor.toLocaleString()} paise reversed to customer wallet
              </span>
            </div>

            <div className="space-y-2 divide-y divide-border pt-1">
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Customer</span>
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-primary" />
                  {selectedRefund.customerName} ({selectedRefund.maskedCustomerEmail})
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Status</span>
                <Badge
                  variant={selectedRefund.status === 'COMPLETED' ? 'successful' : 'failed'}
                  statusDot
                >
                  {selectedRefund.status}
                </Badge>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Refund Audit Reason</span>
                <span className="font-medium text-foreground max-w-xs text-right break-words">
                  {selectedRefund.reason}
                </span>
              </div>
              {selectedRefund.notes && (
                <div className="flex justify-between py-1.5">
                  <span className="text-muted-foreground font-medium">Internal Notes</span>
                  <span className="text-muted-foreground max-w-xs text-right break-words">
                    {selectedRefund.notes}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Refund Record ID</span>
                <span className="font-mono text-[11px] text-foreground select-all">
                  {selectedRefund.id}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Original Transaction ID</span>
                <span className="font-mono text-[11px] text-foreground select-all">
                  {selectedRefund.originalTransactionId}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Refund Ledger Tx ID</span>
                <span className="font-mono text-[11px] text-foreground select-all">
                  {selectedRefund.refundTransactionId}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Created At</span>
                <span className="text-foreground">
                  {new Date(selectedRefund.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  })}
                </span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setSelectedRefund(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};
