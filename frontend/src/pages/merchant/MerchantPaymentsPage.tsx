import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import {
  merchantApi,
  MerchantPaymentItemResponse,
  MerchantRefundItemResponse,
  ApiError,
} from '@/api/client';
import {
  validateRefundAmount,
  validateRefundReason,
  validateRefundNotes,
  resolveRefundIdempotencyKey,
  RefundAttemptState,
  getMerchantErrorMessage,
} from '@/lib/merchant';
import { parseRupeesToPaise, formatINR } from '@/lib/money';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { MaintenanceBanner } from '@/components/common/MaintenanceBanner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Input } from '@/components/ui/Input';
import {
  Search,
  RotateCcw,
  RefreshCw,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  User,
  AlertCircle,
} from 'lucide-react';

export const MerchantPaymentsPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  // Search & Filters
  const [page, setPage] = useState<number>(0);
  const pageSize = 10;
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  // Payment Detail Modal State
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  // Refund Modal State
  const [refundingPayment, setRefundingPayment] = useState<MerchantPaymentItemResponse | null>(null);
  const [refundAmountRupees, setRefundAmountRupees] = useState<string>('');
  const [refundReason, setRefundReason] = useState<string>('');
  const [refundNotes, setRefundNotes] = useState<string>('');
  const [refundSubmitting, setRefundSubmitting] = useState<boolean>(false);
  const [refundError, setRefundError] = useState<{
    title: string;
    message: string;
    correlationId?: string;
  } | null>(null);
  const [lastRefundAttempt, setLastRefundAttempt] = useState<RefundAttemptState | null>(null);
  const [isMaintenanceActive, setIsMaintenanceActive] = useState<boolean>(false);

  // Query payments
  const {
    data: pagedData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['merchantPayments', statusFilter, fromDate, toDate, searchQuery, page, pageSize],
    queryFn: () =>
      merchantApi.getPayments({
        status: statusFilter,
        from: fromDate || undefined,
        to: toDate || undefined,
        q: searchQuery || undefined,
        page,
        size: pageSize,
        sort: 'createdAt,desc',
      }),
    enabled: isAuthReady,
    retry: 2,
  });

  // Query payment details
  const {
    data: paymentDetail,
    isLoading: isDetailLoading,
    refetch: refetchDetail,
  } = useQuery({
    queryKey: ['merchantPaymentDetail', selectedTxId],
    queryFn: () => (selectedTxId ? merchantApi.getPayment(selectedTxId) : null),
    enabled: Boolean(selectedTxId),
  });

  const openRefundDialog = (payment: MerchantPaymentItemResponse) => {
    setRefundingPayment(payment);
    // Default to the full remaining refundable amount
    setRefundAmountRupees((payment.refundableMinor / 100).toFixed(2));
    setRefundReason('');
    setRefundNotes('');
    setRefundError(null);
    setLastRefundAttempt(null);
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundingPayment) return;
    setRefundError(null);

    // Validate amount
    const parsed = parseRupeesToPaise(refundAmountRupees);
    if (!parsed.valid) {
      setRefundError({
        title: 'Invalid Refund Amount',
        message: parsed.error || 'Please enter a valid amount.',
      });
      return;
    }

    const amountValidation = validateRefundAmount(parsed.paise, refundPaymentMinorLimit);
    if (!amountValidation.valid) {
      setRefundError({
        title: 'Amount Exceeds Refundable Limit',
        message: amountValidation.error || 'Invalid amount.',
      });
      return;
    }

    // Validate reason
    const reasonValidation = validateRefundReason(refundReason);
    if (!reasonValidation.valid) {
      setRefundError({
        title: 'Reason Required',
        message: reasonValidation.error || 'Refund reason is required.',
      });
      return;
    }

    // Validate notes
    const notesValidation = validateRefundNotes(refundNotes);
    if (!notesValidation.valid) {
      setRefundError({
        title: 'Notes Too Long',
        message: notesValidation.error || 'Notes cannot exceed 500 characters.',
      });
      return;
    }

    setRefundSubmitting(true);

    const refundParams = {
      transactionId: refundingPayment.id,
      amountMinor: parsed.paise,
      reason: refundReason.trim(),
      notes: refundNotes.trim() ? refundNotes.trim() : undefined,
    };

    const { idempotencyKey } = resolveRefundIdempotencyKey(lastRefundAttempt, refundParams);

    try {
      await merchantApi.createRefund(
        refundingPayment.id,
        {
          amountMinor: parsed.paise,
          reason: refundParams.reason,
          notes: refundParams.notes,
        },
        idempotencyKey
      );

      // Refund successful!
      setRefundingPayment(null);
      refetch();
      if (selectedTxId) {
        refetchDetail();
      }
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 503 || apiErr?.code === 'MAINTENANCE_MODE') {
        setIsMaintenanceActive(true);
      }
      const isNetwork = !apiErr.status || apiErr.status === 0 || apiErr.code === 'NETWORK_ERROR';
      setLastRefundAttempt({
        params: refundParams,
        idempotencyKey,
        failedDueToNetwork: isNetwork,
      });

      const friendly = getMerchantErrorMessage(apiErr);
      setRefundError({
        title: friendly.title,
        message: friendly.message,
        correlationId: apiErr.correlationId,
      });
    } finally {
      setRefundSubmitting(false);
    }
  };

  const refundPaymentMinorLimit = refundingPayment?.refundableMinor ?? 0;

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'SUCCESSFUL':
        return (
          <Badge variant="successful" statusDot>
            SUCCESSFUL
          </Badge>
        );
      case 'HELD':
        return (
          <Badge variant="held" statusDot>
            HELD
          </Badge>
        );
      case 'PENDING':
        return (
          <Badge variant="pending" statusDot>
            PENDING
          </Badge>
        );
      case 'FAILED':
        return (
          <Badge variant="failed" statusDot>
            FAILED
          </Badge>
        );
      case 'REVERSED':
        return (
          <Badge variant="reversed" statusDot>
            REVERSED
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const items = pagedData?.items || [];
  const totalPages = pagedData?.totalPages || 0;

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Customer Payments
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            View settled customer wallet transactions and initiate ledger-backed refunds.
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

      {/* Filter and Search Bar */}
      <Card className="border-border p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">
              Search Reference / ID
            </label>
            <div className="relative">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search payments..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(0);
                }}
                className="pl-9 h-9 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">
              Status Filter
            </label>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(0);
              }}
              className="w-full h-9 rounded-xl border border-input bg-card px-3 py-1.5 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              <option value="ALL">All Statuses</option>
              <option value="SUCCESSFUL">Successful</option>
              <option value="HELD">Held</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">
              From Date
            </label>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
                setPage(0);
              }}
              className="h-9 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1">
              To Date
            </label>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
                setPage(0);
              }}
              className="h-9 text-xs"
            />
          </div>
        </div>
      </Card>

      {/* Payments Table Card */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Payments Log</CardTitle>
              <CardDescription>
                Showing {items.length} of {pagedData?.totalElements ?? 0} transactions
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isError ? (
            <div className="p-6">
              <ErrorCard
                title="Failed to load payments"
                message={
                  (error as ApiError)?.message ||
                  'Could not retrieve payments list from the server.'
                }
                correlationId={(error as ApiError)?.correlationId}
                onRetry={() => refetch()}
              />
            </div>
          ) : isLoading ? (
            <div className="py-16 text-center text-muted-foreground text-sm space-y-2">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p>Loading payments...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={CreditCard}
                title="No customer payments found"
                description="When customers pay your payment requests, transactions will appear here with full refundable amounts."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Refunded</th>
                    <th className="py-3 px-4">Refundable</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((tx: MerchantPaymentItemResponse) => (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedTxId(tx.id)}
                      className="hover:bg-surface-hover/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3.5 px-4 font-medium text-foreground">
                        <span className="block font-semibold">
                          {tx.customerName || 'Customer'}
                        </span>
                        <span className="text-xs text-muted-foreground font-mono">
                          {tx.maskedCustomerEmail}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-mono text-muted-foreground">
                        {tx.reference || '—'}
                      </td>
                      <td className="py-3.5 px-4 font-bold tabular-nums text-foreground">
                        {formatINR(tx.amountMinor)}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-rose-600 text-xs">
                        {tx.refundedMinor > 0 ? `- ${formatINR(tx.refundedMinor)}` : '₹0.00'}
                      </td>
                      <td className="py-3.5 px-4 tabular-nums text-emerald-600 font-semibold text-xs">
                        {formatINR(tx.refundableMinor)}
                      </td>
                      <td className="py-3.5 px-4">{renderStatusBadge(tx.status)}</td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(tx.createdAt).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTxId(tx.id);
                          }}
                          className="h-7 text-xs"
                        >
                          Details
                        </Button>
                        {tx.refundableMinor > 0 && tx.status === 'SUCCESSFUL' && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={(e) => {
                              e.stopPropagation();
                              openRefundDialog(tx);
                            }}
                            className="h-7 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                          >
                            <RotateCcw className="h-3 w-3 mr-1" />
                            Refund
                          </Button>
                        )}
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

      {/* Payment Detail Dialog */}
      <Dialog
        open={Boolean(selectedTxId)}
        onOpenChange={(open) => !open && setSelectedTxId(null)}
        title="Payment Details"
        description="Detailed record of customer transaction and historical refunds."
      >
        {isDetailLoading || !paymentDetail ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary mb-2" />
            Loading transaction details...
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="p-3.5 rounded-xl bg-surface border border-border text-center space-y-1">
              <span className="text-muted-foreground font-medium block">Total Collected</span>
              <span className="text-2xl font-extrabold tabular-nums text-foreground block">
                {formatINR(paymentDetail.amountMinor)}
              </span>
              <div className="flex justify-center gap-4 text-[11px] pt-1">
                <span className="text-rose-600 font-medium">
                  Refunded: {formatINR(paymentDetail.refundedMinor)}
                </span>
                <span className="text-emerald-600 font-medium">
                  Refundable: {formatINR(paymentDetail.refundableMinor)}
                </span>
              </div>
            </div>

            <div className="space-y-2 divide-y divide-border pt-1">
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Customer</span>
                <span className="font-semibold text-foreground flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-primary" />
                  {paymentDetail.customerName} ({paymentDetail.maskedCustomerEmail})
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Reference</span>
                <span className="text-foreground font-mono">{paymentDetail.reference}</span>
              </div>
              {paymentDetail.paymentRequestReference && (
                <div className="flex justify-between py-1.5">
                  <span className="text-muted-foreground font-medium">Payment Request Ref</span>
                  <span className="text-foreground">{paymentDetail.paymentRequestReference}</span>
                </div>
              )}
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Status</span>
                <span>{renderStatusBadge(paymentDetail.status)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Transaction ID</span>
                <span className="font-mono text-[11px] text-foreground select-all">
                  {paymentDetail.id}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Created At</span>
                <span className="text-foreground">
                  {new Date(paymentDetail.createdAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  })}
                </span>
              </div>
            </div>

            {/* Refund History on this Transaction */}
            <div className="pt-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-1.5">
                <RotateCcw className="h-3.5 w-3.5" />
                Refund History ({paymentDetail.refunds?.length || 0})
              </h4>
              {!paymentDetail.refunds || paymentDetail.refunds.length === 0 ? (
                <p className="text-[11px] text-muted-foreground italic py-2">
                  No refunds have been issued for this payment.
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {paymentDetail.refunds.map((ref: MerchantRefundItemResponse) => (
                    <div
                      key={ref.id}
                      className="p-2.5 rounded-lg border border-border bg-surface text-[11px] space-y-1"
                    >
                      <div className="flex justify-between font-semibold">
                        <span className="text-rose-600 font-bold tabular-nums">
                          - {formatINR(ref.amountMinor)}
                        </span>
                        <Badge
                          variant={ref.status === 'COMPLETED' ? 'successful' : 'failed'}
                          className="text-[10px] h-5"
                        >
                          {ref.status}
                        </Badge>
                      </div>
                      <p className="text-foreground font-medium">Reason: {ref.reason}</p>
                      {ref.notes && <p className="text-muted-foreground">Notes: {ref.notes}</p>}
                      <p className="text-[10px] text-muted-foreground">
                        {new Date(ref.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-border">
              <Button size="sm" variant="outline" onClick={() => setSelectedTxId(null)}>
                Close
              </Button>
              {paymentDetail.refundableMinor > 0 && paymentDetail.status === 'SUCCESSFUL' && (
                <Button
                  size="sm"
                  onClick={() => {
                    const asItem: MerchantPaymentItemResponse = {
                      id: paymentDetail.id,
                      customerName: paymentDetail.customerName,
                      maskedCustomerEmail: paymentDetail.maskedCustomerEmail,
                      amountMinor: paymentDetail.amountMinor,
                      refundedMinor: paymentDetail.refundedMinor,
                      refundableMinor: paymentDetail.refundableMinor,
                      status: paymentDetail.status as MerchantPaymentItemResponse['status'],
                      reference: paymentDetail.reference,
                      createdAt: paymentDetail.createdAt,
                    };
                    openRefundDialog(asItem);
                  }}
                  className="bg-rose-600 hover:bg-rose-700 text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" />
                  Initiate Refund
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>

      {/* Initiate Refund Modal */}
      <Dialog
        open={Boolean(refundingPayment)}
        onOpenChange={(open) => !open && setRefundingPayment(null)}
        title="Initiate Customer Refund"
        description="Issue a full or partial refund to the customer's wallet via a double-entry ledger reversal."
      >
        {refundingPayment && (
          <form onSubmit={handleRefundSubmit} className="space-y-4 pt-1">
            {refundError && (
              <ErrorCard
                title={refundError.title}
                message={refundError.message}
                correlationId={refundError.correlationId}
              />
            )}

            {isMaintenanceActive && (
              <MaintenanceBanner message="Payments are temporarily paused for maintenance" />
            )}

            <div className="p-3 rounded-xl bg-surface border border-border text-xs flex justify-between items-center">
              <div>
                <span className="text-muted-foreground block font-medium">Customer</span>
                <span className="font-semibold text-foreground">
                  {refundingPayment.customerName} ({refundingPayment.maskedCustomerEmail})
                </span>
              </div>
              <div className="text-right">
                <span className="text-muted-foreground block font-medium">Max Refundable</span>
                <span className="font-bold text-emerald-600 tabular-nums text-sm">
                  {formatINR(refundingPayment.refundableMinor)}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Refund Amount (₹ Rupees) <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. 250.00"
                value={refundAmountRupees}
                onChange={(e) => setRefundAmountRupees(e.target.value)}
                required
                disabled={refundSubmitting || isMaintenanceActive}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Cannot exceed remaining refundable balance of {formatINR(refundingPayment.refundableMinor)}.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Refund Reason <span className="text-rose-500">*</span>
              </label>
              <Input
                type="text"
                placeholder="e.g. Customer requested cancellation / order returned"
                maxLength={200}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                required
                disabled={refundSubmitting || isMaintenanceActive}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Required audit reason (max 200 characters).
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Internal Notes (Optional)
              </label>
              <Input
                type="text"
                placeholder="Optional notes for internal tracking"
                maxLength={500}
                value={refundNotes}
                onChange={(e) => setRefundNotes(e.target.value)}
                disabled={refundSubmitting || isMaintenanceActive}
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Max 500 characters.
              </p>
            </div>

            {/* Clear confirmation warning */}
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <p>
                This will deduct funds from your merchant wallet and reverse them directly to the customer's wallet in a new double-entry ledger journal. This action is irreversible.
              </p>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setRefundingPayment(null)}
                disabled={refundSubmitting || isMaintenanceActive}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={refundSubmitting || isMaintenanceActive}
              >
                {refundSubmitting ? (
                  <>
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Processing Refund...
                  </>
                ) : (
                  'Confirm & Refund'
                )}
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
};
