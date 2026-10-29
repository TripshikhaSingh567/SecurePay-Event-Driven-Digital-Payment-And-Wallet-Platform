import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { adminFraudAlertApi, AdminFraudAlertResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatINR } from '@/lib/money';
import {
  ShieldAlert,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';

export const AdminAlertsPage: React.FC = () => {
  const navigate = useNavigate();
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [statusFilter, setStatusFilter] = useState<'OPEN' | 'APPROVED' | 'REJECTED'>('OPEN');
  const [page, setPage] = useState<number>(0);
  const pageSize = 10;

  const {
    data: pagedData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['adminFraudAlerts', statusFilter, page, pageSize],
    queryFn: () => adminFraudAlertApi.getFraudAlerts(statusFilter, page, pageSize),
    enabled: isAuthReady,
    retry: 2,
  });

  const alerts = pagedData?.content || [];
  const totalPages = pagedData?.totalPages || 0;

  const handleFilterChange = (status: 'OPEN' | 'APPROVED' | 'REJECTED') => {
    setStatusFilter(status);
    setPage(0);
  };

  const renderSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'HIGH':
        return (
          <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
            High
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Medium
          </span>
        );
      case 'LOW':
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Low
          </span>
        );
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return (
          <Badge variant="held" statusDot>
            Waiting for review
          </Badge>
        );
      case 'APPROVED':
        return (
          <Badge variant="successful" statusDot>
            Approved
          </Badge>
        );
      case 'REJECTED':
        return (
          <Badge variant="failed" statusDot>
            Declined
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Transfer reviews
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Transfers held for security review and manual decision.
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

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => handleFilterChange('OPEN')}
          className={`pb-3 px-3 text-sm font-semibold transition-colors border-b-2 ${
            statusFilter === 'OPEN'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Waiting for review
        </button>
        <button
          type="button"
          onClick={() => handleFilterChange('APPROVED')}
          className={`pb-3 px-3 text-sm font-semibold transition-colors border-b-2 ${
            statusFilter === 'APPROVED'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Approved
        </button>
        <button
          type="button"
          onClick={() => handleFilterChange('REJECTED')}
          className={`pb-3 px-3 text-sm font-semibold transition-colors border-b-2 ${
            statusFilter === 'REJECTED'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Declined
        </button>
      </div>

      {/* Alerts Table Card */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">
                {statusFilter === 'OPEN'
                  ? 'Transfers waiting for review'
                  : statusFilter === 'APPROVED'
                  ? 'Approved transfers'
                  : 'Declined transfers'}
              </CardTitle>
              <CardDescription>
                Showing {alerts.length} of {pagedData?.totalElements ?? 0} transfers
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isError ? (
            <div className="p-6">
              <ErrorCard
                title="Failed to load transfer reviews"
                message={
                  (error as ApiError)?.message ||
                  'Could not retrieve reviews. Please try again.'
                }
                correlationId={(error as ApiError)?.correlationId}
                onRetry={() => refetch()}
              />
            </div>
          ) : isLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : alerts.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={ShieldAlert}
                title={
                  statusFilter === 'OPEN'
                    ? 'No transfers waiting for review'
                    : statusFilter === 'APPROVED'
                    ? 'No approved transfers'
                    : 'No declined transfers'
                }
                description={
                  statusFilter === 'OPEN'
                    ? 'All transfers are clear. Unusual transfers will be held here for review.'
                    : `No transfers with status "${statusFilter === 'APPROVED' ? 'Approved' : 'Declined'}" were found.`
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Reference</th>
                    <th className="py-3 px-4">Parties</th>
                    <th className="py-3 px-4">Amount</th>
                    <th className="py-3 px-4">Severity</th>
                    <th className="py-3 px-4">Risk score</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {alerts.map((alert: AdminFraudAlertResponse) => {
                    const shortAlertId = alert.id ? `${alert.id.slice(0, 8)}...` : '—';
                    return (
                      <tr
                        key={alert.id}
                        onClick={() => navigate(`/admin/alerts/${alert.id}`)}
                        className="hover:bg-surface-hover/50 cursor-pointer transition-colors"
                      >
                        <td className="py-3.5 px-4 font-mono text-xs text-foreground font-semibold">
                          {shortAlertId}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span className="font-semibold text-foreground block">
                            {alert.senderName} &rarr; {alert.recipientName}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {alert.senderEmailMasked}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-bold tabular-nums text-foreground">
                          {formatINR(alert.amountMinor)}
                        </td>
                        <td className="py-3.5 px-4">{renderSeverityBadge(alert.severity)}</td>
                        <td className="py-3.5 px-4 font-semibold text-xs tabular-nums text-foreground">
                          {alert.riskScore} / 100
                        </td>
                        <td className="py-3.5 px-4">{renderStatusBadge(alert.status)}</td>
                        <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(alert.createdAt).toLocaleString('en-IN', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 text-xs font-medium"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/admin/alerts/${alert.id}`);
                            }}
                          >
                            Review
                            <ExternalLink className="h-3 w-3 ml-1" />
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
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || isLoading}
                  className="h-7 text-xs"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1 || isLoading}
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
    </div>
  );
};

export default AdminAlertsPage;