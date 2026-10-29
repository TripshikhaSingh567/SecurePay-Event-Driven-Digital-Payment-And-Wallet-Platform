import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import {
  adminTransactionsApi,
  AdminTransactionItem,
  LedgerEntryItem,
  ApiError,
} from '@/api/client';
import { normalizePage } from '@/lib/pagination';
import { formatINR } from '@/lib/money';
import { formatDateTime } from '@/lib/time';
import { formatAuditAction } from '@/lib/auditSanitizer';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  CreditCard,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  ExternalLink,
  ArrowRightLeft,
  History,
  CheckCircle2,
} from 'lucide-react';

export const AdminTransactionsPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const pageSize = 15;

  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  const {
    data: rawPageData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['adminTransactions', typeFilter, statusFilter, appliedSearch, fromDate, toDate, page, pageSize],
    queryFn: () =>
      adminTransactionsApi.getTransactions({
        type: typeFilter === 'ALL' ? undefined : typeFilter,
        status: statusFilter === 'ALL' ? undefined : statusFilter,
        q: appliedSearch || undefined,
        from: fromDate ? new Date(fromDate).toISOString() : undefined,
        to: toDate ? new Date(toDate).toISOString() : undefined,
        page,
        size: pageSize,
      }),
    enabled: isAuthReady,
    retry: 2,
  });

  const paged = normalizePage<AdminTransactionItem>(rawPageData);

  // Transaction detail query
  const {
    data: txDetail,
    isLoading: isDetailLoading,
    isError: isDetailError,
    error: detailError,
  } = useQuery({
    queryKey: ['adminTransactionDetail', selectedTxId],
    queryFn: () => (selectedTxId ? adminTransactionsApi.getTransactionDetail(selectedTxId) : null),
    enabled: isAuthReady && !!selectedTxId,
    retry: 1,
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchTerm.trim());
    setPage(0);
  };

  const handleClearFilters = () => {
    setTypeFilter('ALL');
    setStatusFilter('ALL');
    setSearchTerm('');
    setAppliedSearch('');
    setFromDate('');
    setToDate('');
    setPage(0);
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'COMPLETED':
        return <Badge variant="successful" statusDot>Completed</Badge>;
      case 'PENDING':
        return <Badge variant="pending" statusDot>Pending</Badge>;
      case 'FAILED':
        return <Badge variant="failed" statusDot>Failed</Badge>;
      case 'HELD':
        return <Badge variant="held" statusDot>Held for review</Badge>;
      case 'REVERSED':
        return <Badge variant="refunded" statusDot>Returned</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const formatTransactionType = (type: string) => {
    switch (type) {
      case 'TOPUP':
        return 'Top-up';
      case 'TRANSFER':
        return 'Transfer';
      case 'PAYMENT':
        return 'Payment';
      case 'REFUND':
        return 'Refund';
      default:
        return type;
    }
  };

  const formatAccountLabel = (_accountId: string, kind: string, direction: 'DEBIT' | 'CREDIT') => {
    if (kind === 'TOPUP') {
      return direction === 'DEBIT' ? 'Bank or card' : 'User wallet';
    }
    if (kind === 'TRANSFER') {
      return direction === 'DEBIT' ? 'Sender wallet' : 'Recipient wallet';
    }
    if (kind === 'TRANSFER_HOLD') {
      return direction === 'DEBIT' ? 'Sender wallet' : 'Security hold';
    }
    if (kind === 'TRANSFER_RELEASE') {
      return direction === 'DEBIT' ? 'Security hold' : 'Recipient wallet';
    }
    if (kind === 'TRANSFER_REVERSE') {
      return direction === 'DEBIT' ? 'Security hold' : 'Sender wallet';
    }
    if (kind === 'MERCHANT_PAYMENT') {
      return direction === 'DEBIT' ? 'Customer wallet' : 'Business wallet';
    }
    if (kind === 'MERCHANT_REFUND') {
      return direction === 'DEBIT' ? 'Business wallet' : 'Customer wallet';
    }
    return direction === 'DEBIT' ? 'Source account' : 'Destination account';
  };

  // Convert raw ledger entries to human-friendly money movements
  const getMoneyMovements = (entries: LedgerEntryItem[]) => {
    const journalsMap = new Map<
      string,
      { debits: LedgerEntryItem[]; credits: LedgerEntryItem[]; kind: string }
    >();

    entries.forEach((e) => {
      if (!journalsMap.has(e.journalId)) {
        journalsMap.set(e.journalId, { debits: [], credits: [], kind: e.journalKind });
      }
      const j = journalsMap.get(e.journalId)!;
      if (e.direction === 'DEBIT') {
        j.debits.push(e);
      } else {
        j.credits.push(e);
      }
    });

    const movements: { id: string; from: string; to: string; amountMinor: number }[] = [];

    journalsMap.forEach((j, journalId) => {
      const debit = j.debits[0];
      const credit = j.credits[0];
      const from = debit
        ? formatAccountLabel(debit.accountId, j.kind, 'DEBIT')
        : 'Source account';
      const to = credit
        ? formatAccountLabel(credit.accountId, j.kind, 'CREDIT')
        : 'Destination account';
      const amountMinor = debit?.amountMinor || credit?.amountMinor || 0;

      movements.push({
        id: journalId,
        from,
        to,
        amountMinor,
      });
    });

    return movements;
  };

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <CreditCard className="h-6 w-6 text-primary" />
            Transactions
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            All payments, transfers, top-ups, and refunds.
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

      {/* Filter Toolbar */}
      <Card className="border-border">
        <CardContent className="p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            {/* Type Filter */}
            <div>
              <label className="block text-muted-foreground font-medium mb-1">Type</label>
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  setPage(0);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">All types</option>
                <option value="TOPUP">Top-up</option>
                <option value="TRANSFER">Transfer</option>
                <option value="PAYMENT">Payment</option>
                <option value="REFUND">Refund</option>
              </select>
            </div>

            {/* Status Filter */}
            <div>
              <label className="block text-muted-foreground font-medium mb-1">Status</label>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(0);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">All statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="PENDING">Pending</option>
                <option value="HELD">Held for review</option>
                <option value="FAILED">Failed</option>
                <option value="REVERSED">Returned</option>
              </select>
            </div>

            {/* From Date */}
            <div>
              <label className="block text-muted-foreground font-medium mb-1">From date</label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => {
                  setFromDate(e.target.value);
                  setPage(0);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* To Date */}
            <div>
              <label className="block text-muted-foreground font-medium mb-1">To date</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => {
                  setToDate(e.target.value);
                  setPage(0);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
          </div>

          {/* Search bar & clear */}
          <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 pt-1">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search by reference..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-input bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <Button type="submit" size="sm" variant="secondary">
              Search
            </Button>
            {(appliedSearch || typeFilter !== 'ALL' || statusFilter !== 'ALL' || fromDate || toDate) && (
              <Button type="button" size="sm" variant="ghost" onClick={handleClearFilters}>
                Reset
              </Button>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Transactions Table or Error */}
      {isError ? (
        <ErrorCard
          title="Failed to load transactions"
          message={(error as ApiError)?.message || 'Could not retrieve transactions. Please try again.'}
          correlationId={(error as ApiError)?.correlationId}
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <Card className="border-border p-6 space-y-3">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : paged.isEmpty ? (
        <EmptyState
          icon={CreditCard}
          title="No transactions found"
          description="No transactions match the selected filters. Clear filters to view all records."
        />
      ) : (
        <Card className="border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Reference ID</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paged.items.map((tx) => (
                  <tr key={tx.id} className="hover:bg-surface/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-medium text-foreground">
                      {tx.id.slice(0, 8)}...
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant="outline">{formatTransactionType(tx.type)}</Badge>
                    </td>
                    <td className="py-3 px-4">{renderStatusBadge(tx.status)}</td>
                    <td className="py-3 px-4 font-bold tabular-nums text-foreground">
                      {formatINR(tx.amountMinor)}
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-muted-foreground truncate max-w-[140px]">
                      {tx.reference || '—'}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(tx.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedTxId(tx.id)}
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-surface text-xs text-muted-foreground">
            <div>
              Showing {paged.items.length} of {paged.totalElements} records
              (Page {paged.pageNumber + 1} of {Math.max(1, paged.totalPages)})
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={paged.isFirst}
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage((p) => p + 1)}
                disabled={paged.isLast}
              >
                Next
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* Transaction Detail Dialog */}
      <Dialog
        open={!!selectedTxId}
        onOpenChange={(open) => !open && setSelectedTxId(null)}
        title="Transaction details"
        description="Details of this transaction and money movement."
        className="max-w-2xl max-h-[85vh] overflow-y-auto"
      >
        {isDetailLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isDetailError ? (
          <ErrorCard
            title="Failed to load transaction details"
            message={(detailError as ApiError)?.message || 'Could not retrieve transaction details.'}
            correlationId={(detailError as ApiError)?.correlationId}
            onRetry={() => setSelectedTxId(selectedTxId)}
          />
        ) : txDetail ? (
          <div className="space-y-5 text-xs">
            {/* Header Card */}
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-muted-foreground text-[11px] block font-medium">Reference ID</span>
                  <span className="font-mono font-semibold text-sm text-foreground break-all">
                    {txDetail.transaction.id}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-muted-foreground text-[11px] block font-medium">Amount</span>
                  <span className="font-bold text-base text-foreground tabular-nums">
                    {formatINR(txDetail.transaction.amountMinor)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-border">
                <div>
                  <span className="text-muted-foreground block font-medium">Type</span>
                  <Badge variant="outline" className="mt-0.5">
                    {formatTransactionType(txDetail.transaction.type)}
                  </Badge>
                </div>
                <div>
                  <span className="text-muted-foreground block font-medium">Status</span>
                  <div className="mt-0.5">{renderStatusBadge(txDetail.transaction.status)}</div>
                </div>
                <div>
                  <span className="text-muted-foreground block font-medium">Reference</span>
                  <span className="text-foreground block mt-0.5 text-[11px] truncate">
                    {txDetail.transaction.reference || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block font-medium">Date</span>
                  <span className="text-foreground block mt-0.5 text-[11px]">
                    {formatDateTime(txDetail.transaction.createdAt)}
                  </span>
                </div>
              </div>
            </div>

            {/* Money Movement Section */}
            <div>
              <div className="flex items-center gap-1.5 font-semibold text-sm text-foreground mb-2">
                <ArrowRightLeft className="h-4 w-4 text-primary" />
                <span>Money movement</span>
              </div>
              {txDetail.ledgerEntries.length === 0 ? (
                <p className="text-muted-foreground text-xs italic p-3 bg-surface rounded-xl border border-border">
                  No money movement recorded for this transaction.
                </p>
              ) : (
                <div className="border border-border rounded-xl overflow-hidden">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-border bg-surface text-muted-foreground font-semibold uppercase tracking-wider text-[11px]">
                        <th className="py-2.5 px-3">From</th>
                        <th className="py-2.5 px-3">To</th>
                        <th className="py-2.5 px-3 text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {getMoneyMovements(txDetail.ledgerEntries).map((movement) => (
                        <tr key={movement.id} className="hover:bg-surface/50 text-xs">
                          <td className="py-2.5 px-3 font-medium text-foreground">
                            {movement.from}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-foreground">
                            {movement.to}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold tabular-nums text-foreground">
                            {formatINR(movement.amountMinor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Safety Review Section */}
            <div>
              <div className="flex items-center gap-1.5 font-semibold text-sm text-foreground mb-2">
                <ShieldAlert className="h-4 w-4 text-amber-500" />
                <span>Safety review</span>
              </div>
              {txDetail.fraudAlert ? (
                <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/50 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-amber-900">
                        Review #{txDetail.fraudAlert.alertId.slice(0, 8)}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                        Risk score: {txDetail.fraudAlert.riskScore}/100
                      </span>
                      <Badge variant="held">{txDetail.fraudAlert.status === 'APPROVED' ? 'Approved' : txDetail.fraudAlert.status === 'REJECTED' ? 'Declined' : 'Waiting for review'}</Badge>
                    </div>
                    <Link
                      to={`/admin/alerts/${txDetail.fraudAlert.alertId}`}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline text-xs"
                    >
                      <span>Open review</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                  {txDetail.fraudAlert.decisionNote && (
                    <p className="text-[11px] text-amber-900 italic">
                      <strong>Review note:</strong> {txDetail.fraudAlert.decisionNote}
                    </p>
                  )}
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-surface border border-border text-muted-foreground flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>No safety flags or holds. Cleared automatically.</span>
                </div>
              )}
            </div>

            {/* Related Audit Events */}
            <div>
              <div className="flex items-center gap-1.5 font-semibold text-sm text-foreground mb-2">
                <History className="h-4 w-4 text-primary" />
                <span>Activity history ({txDetail.auditLogs.length})</span>
              </div>
              {txDetail.auditLogs.length === 0 ? (
                <p className="text-muted-foreground text-xs italic p-3 bg-surface rounded-xl border border-border">
                  No activity history logged for this transaction.
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {txDetail.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="p-2.5 rounded-lg bg-surface border border-border flex items-center justify-between text-xs"
                    >
                      <div>
                        <div className="font-semibold text-foreground flex items-center gap-1.5">
                          <span>{formatAuditAction(log.action)}</span>
                          <span
                            className={`px-1.5 py-0.2 rounded text-[10px] font-bold ${
                              log.outcome === 'SUCCESS' ? 'text-emerald-700 bg-emerald-50' : 'text-red-700 bg-red-50'
                            }`}
                          >
                            {log.outcome === 'SUCCESS' ? 'Successful' : 'Failed'}
                          </span>
                        </div>
                      </div>
                      <span className="text-muted-foreground text-[11px] whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end pt-2">
              <Button size="sm" variant="outline" onClick={() => setSelectedTxId(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
};

export default AdminTransactionsPage;