import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import {
  merchantApi,
  PaymentRequestResponse,
  ApiError,
} from '@/api/client';
import {
  validatePaymentRequestExpiry,
  validatePaymentRequestReference,
  validatePaymentRequestDescription,
  getMerchantErrorMessage,
} from '@/lib/merchant';
import { parseRupeesToPaise, formatINR } from '@/lib/money';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Input } from '@/components/ui/Input';
import {
  PlusCircle,
  Copy,
  Check,
  Ban,
  RefreshCw,
  QrCode,
  ChevronLeft,
  ChevronRight,
  Clock,
  AlertTriangle,
} from 'lucide-react';

export const PaymentRequestsPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [page, setPage] = useState<number>(0);
  const pageSize = 10;
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Create Request Modal State
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [amountRupees, setAmountRupees] = useState('');
  const [reference, setReference] = useState('');
  const [description, setDescription] = useState('');
  const [expiryMinutes, setExpiryMinutes] = useState('60');
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<{ title: string; message: string; correlationId?: string } | null>(null);

  // Success Created Modal State
  const [createdRequest, setCreatedRequest] = useState<PaymentRequestResponse | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Cancel Request Modal State
  const [cancellingRequest, setCancellingRequest] = useState<PaymentRequestResponse | null>(null);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelError, setCancelError] = useState<{ title: string; message: string; correlationId?: string } | null>(null);

  // Table row copy feedback
  const [copiedRowId, setCopiedRowId] = useState<string | null>(null);

  // Query payment requests
  const {
    data: pagedData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['paymentRequests', statusFilter, page, pageSize],
    queryFn: () => merchantApi.getPaymentRequests(statusFilter, page, pageSize, 'createdAt,desc'),
    enabled: isAuthReady,
    retry: 2,
  });

  const handleCopy = (code: string, rowId?: string) => {
    navigator.clipboard.writeText(code);
    if (rowId) {
      setCopiedRowId(rowId);
      setTimeout(() => setCopiedRowId(null), 2000);
    } else {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreateError(null);

    // Validate amount
    const parsedAmount = parseRupeesToPaise(amountRupees);
    if (!parsedAmount.valid) {
      setCreateError({
        title: 'Invalid amount',
        message: parsedAmount.error || 'Please enter a valid amount in rupees.',
      });
      return;
    }

    // Validate reference
    const refValidation = validatePaymentRequestReference(reference);
    if (!refValidation.valid) {
      setCreateError({
        title: 'Invalid reference',
        message: refValidation.error || 'Reference is required.',
      });
      return;
    }

    // Validate description
    const descValidation = validatePaymentRequestDescription(description);
    if (!descValidation.valid) {
      setCreateError({
        title: 'Invalid description',
        message: descValidation.error || 'Description is invalid.',
      });
      return;
    }

    // Validate expiry
    const minutes = parseInt(expiryMinutes, 10);
    const expValidation = validatePaymentRequestExpiry(minutes);
    if (!expValidation.valid) {
      setCreateError({
        title: 'Invalid expiration',
        message: expValidation.error || 'Expiry must be between 5 and 1440 minutes.',
      });
      return;
    }

    setCreateSubmitting(true);
    const idempotencyKey = crypto.randomUUID();

    try {
      const response = await merchantApi.createPaymentRequest(
        {
          amountMinor: parsedAmount.paise,
          reference: reference.trim(),
          description: description.trim() ? description.trim() : undefined,
          expiresInMinutes: minutes,
        },
        idempotencyKey
      );

      // Reset form and show creation modal with code
      setIsCreateOpen(false);
      setAmountRupees('');
      setReference('');
      setDescription('');
      setExpiryMinutes('60');
      setCreatedRequest(response);
      refetch();
    } catch (err) {
      const apiErr = err as ApiError;
      const friendly = getMerchantErrorMessage(apiErr);
      setCreateError({
        title: friendly.title,
        message: friendly.message,
        correlationId: apiErr.correlationId,
      });
    } finally {
      setCreateSubmitting(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancellingRequest) return;
    setCancelSubmitting(true);
    setCancelError(null);

    try {
      await merchantApi.cancelPaymentRequest(cancellingRequest.id);
      setCancellingRequest(null);
      refetch();
    } catch (err) {
      const apiErr = err as ApiError;
      const friendly = getMerchantErrorMessage(apiErr);
      setCancelError({
        title: friendly.title,
        message: friendly.message,
        correlationId: apiErr.correlationId,
      });
    } finally {
      setCancelSubmitting(false);
    }
  };

  const renderStatusBadge = (status: PaymentRequestResponse['status']) => {
    switch (status) {
      case 'OPEN':
        return (
          <Badge variant="pending" statusDot>
            Open
          </Badge>
        );
      case 'PROCESSING':
        return (
          <Badge variant="default" statusDot>
            Processing
          </Badge>
        );
      case 'PAID':
        return (
          <Badge variant="successful" statusDot>
            Paid
          </Badge>
        );
      case 'EXPIRED':
        return (
          <Badge variant="reversed" statusDot>
            Expired
          </Badge>
        );
      case 'CANCELLED':
        return (
          <Badge variant="failed" statusDot>
            Cancelled
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const filterOptions = [
    { key: 'ALL', label: 'All' },
    { key: 'OPEN', label: 'Open' },
    { key: 'PROCESSING', label: 'Processing' },
    { key: 'PAID', label: 'Paid' },
    { key: 'EXPIRED', label: 'Expired' },
    { key: 'CANCELLED', label: 'Cancelled' },
  ];

  const items = pagedData?.items || [];
  const totalPages = pagedData?.totalPages || 0;

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Payment requests
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Create and manage payment codes for your customers.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            onClick={() => {
              setCreateError(null);
              setIsCreateOpen(true);
            }}
          >
            <PlusCircle className="mr-1.5 h-4 w-4" />
            Create payment request
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching || isLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefetching ? 'animate-spin' : ''}`} />
          </Button>
        </div>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {filterOptions.map((opt) => (
          <Button
            key={opt.key}
            size="sm"
            variant={statusFilter === opt.key ? 'default' : 'outline'}
            onClick={() => {
              setStatusFilter(opt.key);
              setPage(0);
            }}
            className="text-xs h-8"
          >
            {opt.label}
          </Button>
        ))}
      </div>

      {/* Main Table Card */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">All requests</CardTitle>
              <CardDescription>
                Showing {items.length} of {pagedData?.totalElements ?? 0} payment requests
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isError ? (
            <div className="p-6">
              <ErrorCard
                title="Failed to load payment requests"
                message={
                  (error as ApiError)?.message ||
                  'Could not retrieve payment requests. Please try again.'
                }
                correlationId={(error as ApiError)?.correlationId}
                onRetry={() => refetch()}
              />
            </div>
          ) : isLoading ? (
            <div className="py-16 text-center text-muted-foreground text-sm space-y-2">
              <RefreshCw className="h-6 w-6 animate-spin mx-auto text-primary" />
              <p>Loading payment requests...</p>
            </div>
          ) : items.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={QrCode}
                title="No payment requests found"
                description={
                  statusFilter === 'ALL'
                    ? "You haven't created any payment requests yet. Create a request to collect payments from customers."
                    : `No payment requests matching status "${statusFilter}".`
                }
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setCreateError(null);
                      setIsCreateOpen(true);
                    }}
                  >
                    <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                    Create payment request
                  </Button>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Payment code</th>
                    <th className="py-3 px-4">Reference &amp; note</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Expires</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {items.map((req: PaymentRequestResponse) => (
                    <tr key={req.id} className="hover:bg-surface-hover/50 transition-colors">
                      <td className="py-3.5 px-4 font-mono font-bold text-foreground">
                        <div className="flex items-center gap-1.5">
                          <span className="text-primary tracking-wider">{req.code}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(req.code, req.id)}
                            className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-surface"
                            title="Copy code"
                          >
                            {copiedRowId === req.id ? (
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-foreground block">
                          {req.reference}
                        </span>
                        {req.description && (
                          <span className="text-xs text-muted-foreground block truncate max-w-xs">
                            {req.description}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-bold tabular-nums text-foreground">
                        {formatINR(req.amountMinor)}
                      </td>
                      <td className="py-3.5 px-4">{renderStatusBadge(req.status)}</td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {new Date(req.expiresAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(req.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {req.status === 'OPEN' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setCancelError(null);
                              setCancellingRequest(req);
                            }}
                            className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border-rose-200"
                          >
                            <Ban className="h-3 w-3 mr-1" />
                            Cancel
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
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

      {/* Create Payment Request Dialog */}
      <Dialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        title="Create payment request"
        description="Generate a payment code for your customer to pay from their wallet."
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4 pt-1">
          {createError && (
            <ErrorCard
              title={createError.title}
              message={createError.message}
              correlationId={createError.correlationId}
            />
          )}

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Amount (₹) <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. 500.00"
              value={amountRupees}
              onChange={(e) => setAmountRupees(e.target.value)}
              required
              disabled={createSubmitting}
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Min ₹1.00 · Max ₹10,000.00
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Reference or invoice <span className="text-rose-500">*</span>
            </label>
            <Input
              type="text"
              placeholder="e.g. INV-2026-001"
              maxLength={80}
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              required
              disabled={createSubmitting}
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Visible to the customer when paying (max 80 characters).
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Description (optional)
            </label>
            <Input
              type="text"
              placeholder="e.g. Monthly maintenance"
              maxLength={140}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={createSubmitting}
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              Optional note (max 140 characters).
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground mb-1">
              Expires in (minutes) <span className="text-rose-500">*</span>
            </label>
            <Input
              type="number"
              min={5}
              max={1440}
              value={expiryMinutes}
              onChange={(e) => setExpiryMinutes(e.target.value)}
              required
              disabled={createSubmitting}
            />
            <p className="text-[11px] text-muted-foreground mt-1">
              How long the customer has to pay (5 to 1440 minutes). Default 60 minutes.
            </p>
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsCreateOpen(false)}
              disabled={createSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={createSubmitting}>
              {createSubmitting ? (
                <>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create request'
              )}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Success Created Dialog showing Code Large in Monospace */}
      <Dialog
        open={Boolean(createdRequest)}
        onOpenChange={(open) => !open && setCreatedRequest(null)}
        title="Payment request created"
        description="Share this code with your customer."
      >
        {createdRequest && (
          <div className="space-y-4 pt-2">
            <div className="p-4 rounded-2xl bg-surface border border-border text-center space-y-2">
              <span className="text-xs uppercase tracking-wider font-semibold text-muted-foreground block">
                Payment code
              </span>
              <div className="font-mono text-3xl font-extrabold tracking-widest text-primary select-all">
                {createdRequest.code}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => handleCopy(createdRequest.code)}
                className="mt-2 text-xs"
              >
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                    Copied to clipboard
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 mr-1" />
                    Copy code
                  </>
                )}
              </Button>
            </div>

            <div className="space-y-2 text-xs divide-y divide-border">
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Amount</span>
                <span className="font-bold text-foreground tabular-nums">
                  {formatINR(createdRequest.amountMinor)}
                </span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Reference</span>
                <span className="font-medium text-foreground">{createdRequest.reference}</span>
              </div>
              {createdRequest.description && (
                <div className="flex justify-between py-1.5">
                  <span className="text-muted-foreground font-medium">Description</span>
                  <span className="text-foreground">{createdRequest.description}</span>
                </div>
              )}
              <div className="flex justify-between py-1.5">
                <span className="text-muted-foreground font-medium">Expires</span>
                <span className="text-muted-foreground">
                  {new Date(createdRequest.expiresAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  })}
                </span>
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <Button onClick={() => setCreatedRequest(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Cancel Request Confirmation Dialog */}
      <Dialog
        open={Boolean(cancellingRequest)}
        onOpenChange={(open) => !open && setCancellingRequest(null)}
        title="Cancel payment request"
        description="Are you sure you want to cancel this payment request? Your customer will no longer be able to pay it."
      >
        {cancellingRequest && (
          <div className="space-y-4 pt-1">
            {cancelError && (
              <ErrorCard
                title={cancelError.title}
                message={cancelError.message}
                correlationId={cancelError.correlationId}
              />
            )}

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <div>
                <p className="font-semibold">Cancelling code: {cancellingRequest.code}</p>
                <p className="mt-0.5">
                  Amount: {formatINR(cancellingRequest.amountMinor)} &bull; Reference: {cancellingRequest.reference}
                </p>
              </div>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancellingRequest(null)}
                disabled={cancelSubmitting}
              >
                Keep request
              </Button>
              <Button
                variant="destructive"
                onClick={handleConfirmCancel}
                disabled={cancelSubmitting}
              >
                {cancelSubmitting ? (
                  <>
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    Cancelling...
                  </>
                ) : (
                  'Cancel request'
                )}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};