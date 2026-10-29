import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { adminFraudAlertApi, adminHealthApi, AdminFraudAlertResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { formatINR } from '@/lib/money';
import { formatDuration } from '@/lib/time';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  RefreshCw,
  ExternalLink,
  Activity,
  Layers,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { profile, loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  // Query Real Counts: OPEN, APPROVED, REJECTED
  const {
    data: openData,
    isLoading: isOpenLoading,
    isError: isOpenError,
    error: openError,
    refetch: refetchOpen,
  } = useQuery({
    queryKey: ['adminMetrics', 'OPEN'],
    queryFn: () => adminFraudAlertApi.getFraudAlerts('OPEN', 0, 1),
    enabled: isAuthReady,
    retry: 2,
  });

  const {
    data: approvedData,
    isLoading: isApprovedLoading,
    refetch: refetchApproved,
  } = useQuery({
    queryKey: ['adminMetrics', 'APPROVED'],
    queryFn: () => adminFraudAlertApi.getFraudAlerts('APPROVED', 0, 1),
    enabled: isAuthReady,
    retry: 2,
  });

  const {
    data: rejectedData,
    isLoading: isRejectedLoading,
    refetch: refetchRejected,
  } = useQuery({
    queryKey: ['adminMetrics', 'REJECTED'],
    queryFn: () => adminFraudAlertApi.getFraudAlerts('REJECTED', 0, 1),
    enabled: isAuthReady,
    retry: 2,
  });

  // Query 5 Latest OPEN Alerts
  const {
    data: latestOpenData,
    isLoading: isLatestLoading,
    isError: isLatestError,
    error: latestError,
    refetch: refetchLatest,
    isRefetching,
  } = useQuery({
    queryKey: ['adminLatestOpenAlerts'],
    queryFn: () => adminFraudAlertApi.getFraudAlerts('OPEN', 0, 5),
    enabled: isAuthReady,
    retry: 2,
  });

  // Query Real System Health Telemetry
  const {
    data: healthData,
    isLoading: isHealthLoading,
    refetch: refetchHealth,
  } = useQuery({
    queryKey: ['adminHealth'],
    queryFn: () => adminHealthApi.getHealth(),
    enabled: isAuthReady,
    retry: 2,
  });

  const openCount = openData?.totalElements ?? 0;
  const approvedCount = approvedData?.totalElements ?? 0;
  const rejectedCount = rejectedData?.totalElements ?? 0;
  const latestOpenAlerts = latestOpenData?.content || [];

  const handleRefreshAll = () => {
    refetchOpen();
    refetchApproved();
    refetchRejected();
    refetchLatest();
    refetchHealth();
  };

  const renderHealthStatusText = (status?: string) => {
    if (!status) return 'Connecting...';
    switch (status) {
      case 'UP':
        return 'Healthy';
      case 'DEGRADED':
        return 'Attention needed';
      case 'DOWN':
        return 'Offline';
      default:
        return status;
    }
  };

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            {profile?.fullName ? `Welcome back, ${profile.fullName}` : 'Administration'}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Staff dashboard and transfer reviews.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="failed" statusDot>
            Staff account
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={handleRefreshAll}
            disabled={isRefetching || isOpenLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* 6 Core Dashboard Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {/* 1. Reviews waiting */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Reviews waiting</span>
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isOpenLoading ? '...' : openCount}
            </div>
            <p className="text-xs text-amber-600 font-medium mt-1">
              Awaiting staff review
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Pending decisions</span>
              <Link to="/admin/alerts" className="font-semibold text-primary hover:underline">
                Review queue &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* 2. Approved */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Approved</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isApprovedLoading ? '...' : approvedCount}
            </div>
            <p className="text-xs text-emerald-600 font-medium mt-1">
              Transfers approved
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Approved transfers</span>
              <Link to="/admin/alerts" className="font-semibold text-primary hover:underline">
                View history &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* 3. Declined */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Declined</span>
              <ShieldX className="h-4 w-4 text-red-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isRejectedLoading ? '...' : rejectedCount}
            </div>
            <p className="text-xs text-red-600 font-medium mt-1">
              Transfers returned to senders
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Declined transfers</span>
              <Link to="/admin/alerts" className="font-semibold text-primary hover:underline">
                View history &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* 4. Transfers on hold */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Transfers on hold</span>
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isHealthLoading ? '...' : healthData?.operations.heldTransfersCount ?? 0}
            </div>
            <p className="text-xs text-amber-600 font-medium mt-1">
              Held for review
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Held transfers</span>
              <Link to="/admin/transactions?status=HELD" className="font-semibold text-primary hover:underline">
                Inspect &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* 5. Top-ups waiting */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Top-ups waiting</span>
              <Layers className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isHealthLoading ? '...' : healthData?.operations.pendingTopupsOlderThan10Min ?? 0}
            </div>
            <p className="text-xs text-muted-foreground font-medium mt-1">
              Waiting for confirmation (&gt;10m)
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Pending top-ups</span>
              <Link to="/admin/transactions?type=TOPUP" className="font-semibold text-primary hover:underline">
                View top-ups &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* 6. System status */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>System status</span>
              <Activity className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge
                variant={
                  healthData?.status === 'UP'
                    ? 'successful'
                    : healthData?.status === 'DEGRADED'
                    ? 'held'
                    : 'failed'
                }
                statusDot
              >
                {isHealthLoading ? '...' : renderHealthStatusText(healthData?.status)}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground mt-2">
              {healthData?.system ? `Uptime: ${formatDuration(healthData.system.uptimeSeconds)}` : 'Connecting...'}
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">System telemetry</span>
              <Link to="/admin/health" className="font-semibold text-primary hover:underline">
                View status &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 5 Latest OPEN Alerts Table Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold tracking-tight text-foreground">
              Recent transfers waiting for review
            </h2>
            <p className="text-xs text-muted-foreground">
              Transfers held for safety that need a decision.
            </p>
          </div>
          <Link to="/admin/alerts" className="text-xs font-semibold text-primary hover:underline">
            View all waiting &rarr;
          </Link>
        </div>

        {isOpenError || isLatestError ? (
          <ErrorCard
            title="Failed to load review queue"
            message={
              (openError as ApiError)?.message ||
              (latestError as ApiError)?.message ||
              'Could not retrieve transfers waiting for review. Please try again.'
            }
            correlationId={(openError as ApiError)?.correlationId || (latestError as ApiError)?.correlationId}
            onRetry={handleRefreshAll}
          />
        ) : isLatestLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <RefreshCw className="h-5 w-5 animate-spin mx-auto text-primary mb-2" />
            Loading review queue...
          </div>
        ) : latestOpenAlerts.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No transfers waiting for review"
            description="All recent transfers have been cleared."
            action={
              <Link to="/admin/alerts">
                <Button size="sm" variant="outline">
                  View review history
                </Button>
              </Link>
            }
          />
        ) : (
          <Card className="border-border overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-2.5 px-4">Reference</th>
                    <th className="py-2.5 px-4">Parties</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Risk score</th>
                    <th className="py-2.5 px-4">Severity</th>
                    <th className="py-2.5 px-4">Date</th>
                    <th className="py-2.5 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {latestOpenAlerts.map((alert: AdminFraudAlertResponse) => (
                    <tr
                      key={alert.id}
                      onClick={() => navigate(`/admin/alerts/${alert.id}`)}
                      className="hover:bg-surface-hover/50 cursor-pointer transition-colors"
                    >
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-foreground">
                        {alert.id.slice(0, 8)}...
                      </td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-semibold text-foreground block">
                          {alert.senderName} &rarr; {alert.recipientName}
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {alert.senderEmailMasked}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs font-bold tabular-nums text-foreground">
                        {formatINR(alert.amountMinor)}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold tabular-nums text-amber-600">
                        {alert.riskScore} pts
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                            alert.severity === 'HIGH'
                              ? 'bg-red-50 text-red-700 border border-red-200'
                              : alert.severity === 'MEDIUM'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          }`}
                        >
                          {alert.severity === 'HIGH' ? 'High' : alert.severity === 'MEDIUM' ? 'Medium' : 'Low'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(alert.createdAt).toLocaleString('en-IN', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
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
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </div>
  );
};

export default AdminDashboard;