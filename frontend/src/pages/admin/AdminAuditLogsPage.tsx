import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { adminAuditLogsApi, AdminAuditLogItem, ApiError } from '@/api/client';
import { normalizePage } from '@/lib/pagination';
import { formatDateTime } from '@/lib/time';
import { sanitizeAndFormatDetails } from '@/lib/auditSanitizer';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  FileText,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  Copy,
  Check,
} from 'lucide-react';

export const AdminAuditLogsPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [actionFilter, setActionFilter] = useState<string>('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState<string>('ALL');
  const [outcomeFilter, setOutcomeFilter] = useState<string>('ALL');
  const [correlationIdFilter, setCorrelationIdFilter] = useState<string>('');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const pageSize = 20;

  // Selected audit entry for inspect dialog
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogItem | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const {
    data: rawPageData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: [
      'adminAuditLogs',
      actionFilter,
      resourceTypeFilter,
      outcomeFilter,
      correlationIdFilter,
      fromDate,
      toDate,
      page,
      pageSize,
    ],
    queryFn: () =>
      adminAuditLogsApi.getAuditLogs({
        action: actionFilter.trim() || undefined,
        resourceType: resourceTypeFilter === 'ALL' ? undefined : resourceTypeFilter,
        outcome: outcomeFilter === 'ALL' ? undefined : outcomeFilter,
        correlationId: correlationIdFilter.trim() || undefined,
        from: fromDate ? new Date(fromDate).toISOString() : undefined,
        to: toDate ? new Date(toDate).toISOString() : undefined,
        page,
        size: pageSize,
      }),
    enabled: isAuthReady,
    retry: 2,
  });

  const paged = normalizePage<AdminAuditLogItem>(rawPageData);

  const handleCopy = (text: string, id: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleResetFilters = () => {
    setActionFilter('');
    setResourceTypeFilter('ALL');
    setOutcomeFilter('ALL');
    setCorrelationIdFilter('');
    setFromDate('');
    setToDate('');
    setPage(0);
  };

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            Platform Audit Trail
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Tamper-evident, trigger-protected security ledger of all platform administrative and financial actions.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="failed" statusDot>
            ROLE_ADMIN
          </Badge>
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
            {/* Resource Type */}
            <div>
              <label className="block text-muted-foreground font-medium mb-1">Resource Type</label>
              <select
                value={resourceTypeFilter}
                onChange={(e) => {
                  setResourceTypeFilter(e.target.value);
                  setPage(0);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">All Resource Types</option>
                <option value="TRANSACTION">TRANSACTION</option>
                <option value="USER">USER</option>
                <option value="FRAUD_ALERT">FRAUD_ALERT</option>
                <option value="CONFIG">CONFIG</option>
                <option value="WALLET">WALLET</option>
              </select>
            </div>

            {/* Outcome */}
            <div>
              <label className="block text-muted-foreground font-medium mb-1">Outcome</label>
              <select
                value={outcomeFilter}
                onChange={(e) => {
                  setOutcomeFilter(e.target.value);
                  setPage(0);
                }}
                className="w-full px-2.5 py-1.5 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="ALL">All Outcomes</option>
                <option value="SUCCESS">SUCCESS</option>
                <option value="FAILURE">FAILURE</option>
                <option value="DENIED">DENIED</option>
              </select>
            </div>

            {/* From Date */}
            <div>
              <label className="block text-muted-foreground font-medium mb-1">From Date</label>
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
              <label className="block text-muted-foreground font-medium mb-1">To Date</label>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {/* Action Text Search */}
            <div>
              <input
                type="text"
                placeholder="Filter by action (e.g. FRAUD_DECISION, CONFIG_UPDATED)..."
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(0);
                }}
                className="w-full px-3 py-1.5 text-xs rounded-xl border border-input bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>

            {/* Correlation ID Search */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Filter by correlation ID (UUID)..."
                value={correlationIdFilter}
                onChange={(e) => {
                  setCorrelationIdFilter(e.target.value);
                  setPage(0);
                }}
                className="w-full px-3 py-1.5 text-xs font-mono rounded-xl border border-input bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
              />
              {(actionFilter || resourceTypeFilter !== 'ALL' || outcomeFilter !== 'ALL' || correlationIdFilter || fromDate || toDate) && (
                <Button size="sm" variant="ghost" onClick={handleResetFilters} className="text-xs">
                  Reset
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Audit Logs Table or Error */}
      {isError ? (
        <ErrorCard
          title="Failed to load audit logs"
          message={(error as ApiError)?.message || 'Could not retrieve audit records.'}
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
          icon={FileText}
          title="No audit log entries found"
          description="No security audit events match the active filters. Clear or broaden filters to view the platform event log."
        />
      ) : (
        <Card className="border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Log ID</th>
                  <th className="py-3 px-4">Action</th>
                  <th className="py-3 px-4">Resource</th>
                  <th className="py-3 px-4">Outcome</th>
                  <th className="py-3 px-4">Correlation ID</th>
                  <th className="py-3 px-4">Timestamp</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paged.items.map((log) => (
                  <tr key={log.id} className="hover:bg-surface/50 transition-colors">
                    <td className="py-3 px-4 font-mono text-xs font-bold text-foreground">
                      #{log.id}
                    </td>
                    <td className="py-3 px-4 font-semibold text-xs text-foreground">
                      {log.action}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      <span className="font-semibold text-foreground">{log.resourceType}</span>
                      {log.resourceId && (
                        <span className="font-mono text-muted-foreground block text-[11px] truncate max-w-[120px]">
                          {log.resourceId}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-bold ${
                          log.outcome === 'SUCCESS'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {log.outcome}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                      {log.correlationId ? (
                        <span className="truncate max-w-[150px] inline-block align-middle">
                          {log.correlationId}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedLog(log)}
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

      {/* Inspect Audit Log Modal */}
      <Dialog
        open={!!selectedLog}
        onOpenChange={(open) => !open && setSelectedLog(null)}
        title="Audit Event Inspection"
        description="Immutable system audit record details."
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-muted-foreground text-[11px] block font-medium">Record ID</span>
                  <span className="font-mono font-bold text-sm text-foreground">
                    #{selectedLog.id}
                  </span>
                </div>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold ${
                    selectedLog.outcome === 'SUCCESS'
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}
                >
                  {selectedLog.outcome}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                <div>
                  <span className="text-muted-foreground block font-medium">Action</span>
                  <span className="font-semibold text-foreground block mt-0.5">{selectedLog.action}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block font-medium">Timestamp</span>
                  <span className="text-foreground block mt-0.5">{formatDateTime(selectedLog.createdAt)}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                <div>
                  <span className="text-muted-foreground block font-medium">Resource Type</span>
                  <span className="font-semibold text-foreground block mt-0.5">{selectedLog.resourceType}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block font-medium">Resource ID</span>
                  <span className="font-mono text-foreground block mt-0.5 break-all">
                    {selectedLog.resourceId || '—'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-border">
                <span className="text-muted-foreground block font-medium">Actor ID</span>
                <span className="font-mono text-foreground block mt-0.5 break-all">
                  {selectedLog.actor || 'SYSTEM'}
                </span>
              </div>

              {selectedLog.correlationId && (
                <div className="pt-2 border-t border-border">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground font-medium">Correlation ID</span>
                    <button
                      type="button"
                      onClick={() => handleCopy(selectedLog.correlationId!, 'corr')}
                      className="text-primary hover:underline inline-flex items-center gap-1 font-mono text-[11px]"
                    >
                      {copiedId === 'corr' ? (
                        <>
                          <Check className="h-3 w-3 text-emerald-600" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <span className="font-mono text-foreground text-[11px] block mt-0.5 break-all">
                    {selectedLog.correlationId}
                  </span>
                </div>
              )}
            </div>

            {/* Details Payload */}
            <div>
              <span className="text-muted-foreground block font-medium mb-1.5">Event Payload Details</span>
              <pre className="p-3 rounded-xl bg-surface border border-border font-mono text-[11px] text-foreground overflow-x-auto whitespace-pre-wrap break-all max-h-48">
                {sanitizeAndFormatDetails(selectedLog.details)}
              </pre>
            </div>

            <div className="flex justify-end pt-2">
              <Button size="sm" variant="outline" onClick={() => setSelectedLog(null)}>
                Close
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};

export default AdminAuditLogsPage;
