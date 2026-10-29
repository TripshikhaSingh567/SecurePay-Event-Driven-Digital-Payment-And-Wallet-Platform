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
  Lock,
  RefreshCw,
  ExternalLink,
  Activity,
  Send,
  Layers,

} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';

export const AdminDashboard: React.FC = () => {
  const navigate = useNavigate();
  const { profile, loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const maskedSub = profile?.sub
    ? `${profile.sub.slice(0, 8)}...${profile.sub.slice(-4)}`
    : 'Unknown';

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

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Platform Administration
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Operational dashboard and real-time fraud alert intervention queue.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="failed" statusDot>
            ROLE_ADMIN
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

      {/* Administrator Profile Card */}
      <Card className="border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Administrator Credentials</CardTitle>
              <CardDescription>Live session identity verified from /api/me</CardDescription>
            </div>
            <div className="h-8 w-8 rounded-lg bg-red-50 text-red-600 flex items-center justify-center">
              <Lock className="h-4 w-4" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Administrator Name</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5">
                {profile?.fullName || 'System Administrator'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Admin Email</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5 truncate">
                {profile?.email || 'test.admin@example.com'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Keycloak Admin Sub</span>
              <span className="font-mono text-foreground text-sm block mt-0.5">
                {maskedSub}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Access Tier</span>
              <div className="flex items-center gap-1.5 mt-1">
                <Badge variant="successful">Root Privileges</Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Real Fraud Alert Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Open Alerts Metric */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Open Fraud Alerts</span>
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isOpenLoading ? '...' : openCount}
            </div>
            <p className="text-xs text-amber-600 font-medium mt-1">
              Awaiting administrative review
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Escrow funds held</span>
              <Link to="/admin/alerts" className="font-semibold text-primary hover:underline">
                Review queue &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Approved Alerts Metric */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Approved Decisions</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isApprovedLoading ? '...' : approvedCount}
            </div>
            <p className="text-xs text-emerald-600 font-medium mt-1">
              Funds released to recipients
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Historical decisions</span>
              <Link to="/admin/alerts" className="font-semibold text-primary hover:underline">
                View history &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Rejected Alerts Metric */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Rejected &amp; Reversed</span>
              <ShieldX className="h-4 w-4 text-red-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isRejectedLoading ? '...' : rejectedCount}
            </div>
            <p className="text-xs text-red-600 font-medium mt-1">
              Funds returned to senders
            </p>
            <div className="mt-4 pt-3 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Reversals committed</span>
              <Link to="/admin/alerts" className="font-semibold text-primary hover:underline">
                View history &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Real Platform & Operations Telemetry Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Overall System Health Card */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Platform Health</span>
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
                {isHealthLoading ? '...' : healthData?.status || 'UNKNOWN'}
              </Badge>
              {healthData?.system && (
                <span className="text-xs text-muted-foreground">
                  v{healthData.system.version}
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground mt-1.5">
              {healthData?.system ? `Uptime: ${formatDuration(healthData.system.uptimeSeconds)}` : 'Connecting...'}
            </p>
            <div className="mt-3 pt-2.5 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Live Telemetry</span>
              <Link to="/admin/health" className="font-semibold text-primary hover:underline">
                View health &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Held Transfers Card */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Held Transfers</span>
              <ShieldAlert className="h-4 w-4 text-amber-500" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isHealthLoading ? '...' : healthData?.operations.heldTransfersCount ?? 0}
            </div>
            <p className="text-xs text-amber-600 font-medium mt-1">
              Escrow funds on hold
            </p>
            <div className="mt-3 pt-2.5 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Fraud queue</span>
              <Link to="/admin/transactions?status=HELD" className="font-semibold text-primary hover:underline">
                Inspect &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Pending Top-ups Card */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Pending Top-ups (&gt;10m)</span>
              <Layers className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isHealthLoading ? '...' : healthData?.operations.pendingTopupsOlderThan10Min ?? 0}
            </div>
            <p className="text-xs text-muted-foreground font-medium mt-1">
              Delayed provider callbacks
            </p>
            <div className="mt-3 pt-2.5 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Auto-reconciliation</span>
              <Link to="/admin/transactions?type=TOPUP" className="font-semibold text-primary hover:underline">
                View top-ups &rarr;
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Outbox Backlog Card */}
        <Card className="border-border">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Outbox Backlog</span>
              <Send className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-extrabold tracking-tight tabular-nums text-foreground">
              {isHealthLoading ? '...' : healthData?.outbox.unsentCount ?? 0}
            </div>
            <p className="text-xs text-muted-foreground font-medium mt-1">
              {healthData?.outbox.failedCount
                ? `${healthData.outbox.failedCount} failed events`
                : 'Kafka publisher queue'}
            </p>
            <div className="mt-3 pt-2.5 border-t border-border flex justify-between items-center text-xs">
              <span className="text-muted-foreground">Publisher status</span>
              <Link to="/admin/health" className="font-semibold text-primary hover:underline">
                Diagnostics &rarr;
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
              Latest Pending Fraud Reviews
            </h2>
            <p className="text-xs text-muted-foreground">
              Recent transactions held by the Kafka fraud engine requiring manual decision.
            </p>
          </div>
          <Link to="/admin/alerts" className="text-xs font-semibold text-primary hover:underline">
            View all open alerts &rarr;
          </Link>
        </div>

        {isOpenError || isLatestError ? (
          <ErrorCard
            title="Failed to load fraud metrics"
            message={
              (openError as ApiError)?.message ||
              (latestError as ApiError)?.message ||
              'Could not retrieve alert metrics from backend.'
            }
            correlationId={(openError as ApiError)?.correlationId || (latestError as ApiError)?.correlationId}
            onRetry={handleRefreshAll}
          />
        ) : isLatestLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <RefreshCw className="h-5 w-5 animate-spin mx-auto text-primary mb-2" />
            Loading pending review queue...
          </div>
        ) : latestOpenAlerts.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="No pending fraud investigations"
            description="The real-time Kafka fraud engine has cleared all recent transfers. Any transfer exceeding threshold or velocity limits will be queued here automatically."
            action={
              <Link to="/admin/alerts">
                <Button size="sm" variant="outline">
                  View Alert History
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
                    <th className="py-2.5 px-4">Alert ID</th>
                    <th className="py-2.5 px-4">Parties</th>
                    <th className="py-2.5 px-4">Amount</th>
                    <th className="py-2.5 px-4">Risk Score</th>
                    <th className="py-2.5 px-4">Severity</th>
                    <th className="py-2.5 px-4">Time</th>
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
                        <span className="text-[11px] font-mono text-muted-foreground">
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
                          {alert.severity}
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
