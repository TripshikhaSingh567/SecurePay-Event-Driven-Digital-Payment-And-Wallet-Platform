import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { transactionApi, TransactionItemResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { formatINR } from '@/lib/money';
import {
  ArrowDown,
  ArrowUp,
  Receipt,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  User,
  ChevronDown,
} from 'lucide-react';

export const ActivityPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [page, setPage] = useState<number>(0);
  const pageSize = 10;
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState<boolean>(false);

  const {
    data: pagedData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['transactions', page, pageSize],
    queryFn: () => transactionApi.getTransactions(page, pageSize, 'createdAt,desc'),
    enabled: isAuthReady,
    retry: 2,
  });

  const { data: detailData, isLoading: isDetailLoading } = useQuery({
    queryKey: ['transactionDetail', selectedTxId],
    queryFn: () => (selectedTxId ? transactionApi.getTransaction(selectedTxId) : null),
    enabled: Boolean(selectedTxId),
  });

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESSFUL':
        return (
          <Badge variant="successful" statusDot>
            Successful
          </Badge>
        );
      case 'PENDING':
        return (
          <Badge variant="pending" statusDot>
            Pending
          </Badge>
        );
      case 'HELD':
        return (
          <Badge variant="held" statusDot>
            Held for review
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge variant="failed" statusDot>
            Failed
          </Badge>
        );
      case 'REVERSED':
        return (
          <Badge variant="reversed" statusDot>
            Returned to you
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const getTransactionLabel = (type: string, direction: string, counterpartyName?: string) => {
    const isCredit = direction === 'CREDIT';
    switch (type) {
      case 'TOP_UP':
        return 'Top-up';
      case 'TRANSFER':
        return isCredit ? 'Money received' : 'Money sent';
      case 'MERCHANT_PAYMENT':
        return isCredit ? 'Payment received' : (counterpartyName ? `Payment to ${counterpartyName}` : 'Payment to business');
      case 'REFUND':
        return 'Refund received';
      default:
        return type;
    }
  };

  const transactions = pagedData?.content || [];
  const totalPages = pagedData?.totalPages || 0;

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Activity
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            A clear record of all your payments, top-ups, and refunds.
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

      {/* Transactions Table Card */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Recent activity</CardTitle>
              <CardDescription>
                Showing {transactions.length} of {pagedData?.totalElements ?? 0} transactions
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isError ? (
            <div className="p-6">
              <ErrorCard
                title="Failed to load activity"
                message={
                  (error as ApiError)?.message ||
                  'Could not retrieve activity from the server.'
                }
                correlationId={(error as ApiError)?.correlationId}
                onRetry={() => refetch()}
              />
            </div>
          ) : isLoading ? (
            <div className="py-16 text-center text-muted-foreground text-sm space-y-2">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p>Loading activity...</p>
            </div>
          ) : transactions.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={Receipt}
                title="No activity yet"
                description="You haven't made any top-ups or transfers yet. When money moves, every record will appear here."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Type</th>
                    <th className="py-3 px-4">Counterparty / Note</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date &amp; Time</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {transactions.map((tx: TransactionItemResponse) => {
                    const isCredit = tx.direction === 'CREDIT';
                    return (
                      <tr
                        key={tx.id}
                        onClick={() => {
                          setSelectedTxId(tx.id);
                          setShowTechnicalDetails(false);
                        }}
                        className="hover:bg-surface-hover/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4 font-medium text-foreground">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`h-8 w-8 rounded-full flex items-center justify-center shrink-0 ${
                                isCredit
                                  ? 'bg-emerald-50 text-emerald-600'
                                  : 'bg-rose-50 text-rose-600'
                              }`}
                            >
                              {isCredit ? (
                                <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                              ) : (
                                <ArrowDown className="h-4 w-4 stroke-[2.5]" />
                              )}
                            </div>
                            <div>
                              <span className="block font-semibold">
                                {getTransactionLabel(tx.type, tx.direction, tx.counterpartyName)}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4">
                          {tx.counterpartyName && tx.type !== 'MERCHANT_PAYMENT' ? (
                            <div>
                              <span className="font-medium text-foreground block">
                                {tx.counterpartyName}
                              </span>
                              {tx.reference && (
                                <span className="text-xs text-muted-foreground truncate max-w-xs block">
                                  {tx.reference}
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">
                              {tx.reference || '—'}
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-bold tabular-nums">
                          <span className={isCredit ? 'text-emerald-600' : 'text-foreground'}>
                            {isCredit ? '+' : '-'} {formatINR(tx.amountMinor)}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">{renderStatusBadge(tx.status)}</td>
                        <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(tx.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <Button size="sm" variant="ghost" className="h-7 text-xs font-medium">
                            Details
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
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
                  onClick={(e) => {
                    e.stopPropagation();
                    setPage((p) => Math.max(0, p - 1));
                  }}
                  disabled={page === 0}
                  className="h-7 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPage((p) => Math.min(totalPages - 1, p + 1));
                  }}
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

      {/* Transaction Detail Dialog */}
      <Dialog
        open={Boolean(selectedTxId)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedTxId(null);
            setShowTechnicalDetails(false);
          }
        }}
        title="Payment details"
        description="Detailed information about this payment."
      >
        {isDetailLoading || !detailData ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary mb-2" />
            Loading details...
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-surface border border-border text-center space-y-1">
              <span className="text-muted-foreground font-medium block">Total Amount</span>
              <span
                className={`text-2xl font-extrabold tabular-nums block ${
                  detailData.direction === 'CREDIT' ? 'text-emerald-600' : 'text-foreground'
                }`}
              >
                {detailData.direction === 'CREDIT' ? '+' : '-'} {formatINR(detailData.amountMinor)}
              </span>
            </div>

            <div className="space-y-2 divide-y divide-border pt-1">
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Status</span>
                <span>{renderStatusBadge(detailData.status)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Type</span>
                <span className="font-semibold text-foreground">
                  {getTransactionLabel(detailData.type, detailData.direction, detailData.counterpartyName)}
                </span>
              </div>
              {detailData.counterpartyName && (
                <div className="flex justify-between py-1.5">
                  <span className="text-muted-foreground font-medium">Counterparty</span>
                  <span className="font-semibold text-foreground flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-primary" />
                    {detailData.counterpartyName}
                  </span>
                </div>
              )}
              {detailData.reference && (
                <div className="flex justify-between py-1.5">
                  <span className="text-muted-foreground font-medium">Reference</span>
                  <span className="text-foreground max-w-xs text-right break-words font-medium">
                    {detailData.reference}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Reference ID</span>
                <span className="font-mono text-[11px] text-foreground select-all">
                  {detailData.reference || detailData.id.slice(0, 8)}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Date</span>
                <span className="text-foreground">
                  {new Date(detailData.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  })}
                </span>
              </div>
            </div>

            {/* Collapsed Technical Details */}
            {(detailData.id || detailData.razorpayOrderId || detailData.razorpayPaymentId) && (
              <div className="pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setShowTechnicalDetails(!showTechnicalDetails)}
                  className="flex items-center justify-between w-full text-muted-foreground hover:text-foreground text-[11px] py-1 font-medium"
                >
                  <span>More details</span>
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform ${showTechnicalDetails ? 'rotate-180' : ''}`} />
                </button>
                {showTechnicalDetails && (
                  <div className="mt-2 p-2.5 rounded-lg bg-surface space-y-1.5 text-[11px] font-mono text-muted-foreground">
                    <div className="flex justify-between">
                      <span>Internal ID:</span>
                      <span className="text-foreground select-all">{detailData.id}</span>
                    </div>
                    {detailData.razorpayOrderId && (
                      <div className="flex justify-between">
                        <span>Gateway Order:</span>
                        <span className="text-foreground select-all">{detailData.razorpayOrderId}</span>
                      </div>
                    )}
                    {detailData.razorpayPaymentId && (
                      <div className="flex justify-between">
                        <span>Gateway Payment:</span>
                        <span className="text-foreground select-all">{detailData.razorpayPaymentId}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="pt-2 flex justify-end">
              <Button size="sm" variant="outline" onClick={() => setSelectedTxId(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};

export default ActivityPage;
