import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { adminHealthApi, AdminHealthData, ApiError } from '@/api/client';
import { shouldPoll } from '@/lib/polling';
import { formatDateTime, formatRelativeTime, formatDuration } from '@/lib/time';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  Activity,
  RefreshCw,
  Database,
  Radio,
  Send,
  AlertOctagon,
  Clock,
  Layers,
  ChevronDown,
} from 'lucide-react';

export const AdminHealthPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const {
    data: health,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
    dataUpdatedAt,
  } = useQuery<AdminHealthData, ApiError>({
    queryKey: ['adminHealth'],
    queryFn: () => adminHealthApi.getHealth(),
    enabled: isAuthReady,
    refetchInterval: () => (shouldPoll() ? 30_000 : false),
    retry: 2,
  });

  const mapStatusBadge = (status: 'Healthy' | 'Busy' | 'Attention needed' | 'Offline') => {
    switch (status) {
      case 'Healthy':
        return (
          <Badge variant="successful" statusDot>
            Healthy
          </Badge>
        );
      case 'Busy':
        return (
          <Badge variant="pending" statusDot>
            Busy
          </Badge>
        );
      case 'Attention needed':
        return (
          <Badge variant="held" statusDot>
            Attention needed
          </Badge>
        );
      case 'Offline':
      default:
        return (
          <Badge variant="failed" statusDot>
            Offline
          </Badge>
        );
    }
  };

  const getSystemStatus = (status?: string): 'Healthy' | 'Attention needed' | 'Offline' => {
    if (status === 'UP') return 'Healthy';
    if (status === 'DEGRADED') return 'Attention needed';
    return 'Offline';
  };

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Activity className="h-6 w-6 text-primary" />
            System status
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Operational status, messaging health, and background activity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dataUpdatedAt > 0 && (
            <span className="text-xs text-muted-foreground mr-2 flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Updated {formatRelativeTime(new Date(dataUpdatedAt).toISOString())}
            </span>
          )}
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

      {/* Main Content */}
      {isError ? (
        <ErrorCard
          title="Failed to retrieve system status"
          message={error?.message || 'Could not connect to system status service. Please try again.'}
          correlationId={error?.correlationId}
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <Card key={i} className="border-border p-6 space-y-4">
              <Skeleton className="h-5 w-1/3" />
              <Skeleton className="h-8 w-2/3" />
              <Skeleton className="h-4 w-full" />
            </Card>
          ))}
        </div>
      ) : health ? (
        <div className="space-y-6">
          {/* Overall Platform Banner */}
          <Card
            className={`border-2 ${
              health.status === 'UP'
                ? 'border-emerald-500/30 bg-emerald-500/5'
                : health.status === 'DEGRADED'
                ? 'border-amber-500/30 bg-amber-500/5'
                : 'border-red-500/30 bg-red-500/5'
            }`}
          >
            <CardContent className="p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div
                    className={`h-12 w-12 rounded-2xl flex items-center justify-center ${
                      health.status === 'UP'
                        ? 'bg-emerald-100 text-emerald-700'
                        : health.status === 'DEGRADED'
                        ? 'bg-amber-100 text-amber-700'
                        : 'bg-red-100 text-red-700'
                    }`}
                  >
                    <Activity className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-foreground">SecurePay platform status</h2>
                      {mapStatusBadge(getSystemStatus(health.status))}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Uptime:{' '}
                      <span className="font-semibold text-foreground">
                        {formatDuration(health.system.uptimeSeconds)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="text-xs text-muted-foreground bg-surface px-3 py-1.5 rounded-xl border border-border">
                  Platform version {health.system.version}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Component Checks Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* 1. Database Card */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Database</CardTitle>
                  </div>
                  {mapStatusBadge(
                    health.database.status === 'UP'
                      ? 'Healthy'
                      : health.database.status === 'DEGRADED'
                      ? 'Attention needed'
                      : 'Offline'
                  )}
                </div>
                <CardDescription>Stores accounts, wallets, payments, and settings.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs pt-1">
                <div className="p-2.5 rounded-lg bg-surface border border-border text-xs">
                  <span className="text-muted-foreground block">Status</span>
                  <span className="font-semibold text-foreground">
                    {health.database.status === 'UP' ? 'Connected and operational' : health.database.status}
                  </span>
                </div>

                {/* Technical details expandable */}
                <details className="group pt-2 border-t border-border">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground flex items-center justify-between list-none">
                    <span>Technical details</span>
                    <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="mt-2 space-y-1.5 text-[11px] font-mono text-muted-foreground bg-surface p-2.5 rounded-lg border border-border">
                    <div className="flex justify-between">
                      <span>Engine:</span>
                      <span className="text-foreground">PostgreSQL</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Ping latency:</span>
                      <span className="text-foreground">
                        {health.database.latencyMs !== undefined ? `${health.database.latencyMs} ms` : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Diagnostics:</span>
                      <span className="text-foreground">{health.database.details || 'Active'}</span>
                    </div>
                  </div>
                </details>
              </CardContent>
            </Card>

            {/* 2. Message queue Card */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Message queue</CardTitle>
                  </div>
                  {mapStatusBadge(
                    health.kafka.status === 'UP'
                      ? 'Healthy'
                      : health.kafka.status === 'DEGRADED'
                      ? 'Attention needed'
                      : 'Offline'
                  )}
                </div>
                <CardDescription>Coordinates background processing and notifications.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs pt-1">
                <div className="p-2.5 rounded-lg bg-surface border border-border text-xs">
                  <span className="text-muted-foreground block">Status</span>
                  <span className="font-semibold text-foreground">
                    {health.kafka.status === 'UP' ? 'Connected and operational' : health.kafka.status}
                  </span>
                </div>

                {/* Technical details expandable */}
                <details className="group pt-2 border-t border-border">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground flex items-center justify-between list-none">
                    <span>Technical details</span>
                    <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="mt-2 space-y-1.5 text-[11px] font-mono text-muted-foreground bg-surface p-2.5 rounded-lg border border-border">
                    <div className="flex justify-between">
                      <span>Engine:</span>
                      <span className="text-foreground">Kafka (KRaft)</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Cluster latency:</span>
                      <span className="text-foreground">
                        {health.kafka.latencyMs !== undefined ? `${health.kafka.latencyMs} ms` : '—'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Brokers:</span>
                      <span className="text-foreground">{health.kafka.details || 'Connected'}</span>
                    </div>
                  </div>
                </details>
              </CardContent>
            </Card>

            {/* 3. Pending events Card */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Send className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Pending events</CardTitle>
                  </div>
                  {mapStatusBadge(
                    health.outbox.failedCount > 0
                      ? 'Attention needed'
                      : health.outbox.unsentCount > 100
                      ? 'Busy'
                      : health.outbox.status === 'UP'
                      ? 'Healthy'
                      : 'Offline'
                  )}
                </div>
                <CardDescription>Events waiting to be delivered to background workers.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs pt-1">
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Waiting</span>
                    <span className="font-bold text-base text-foreground tabular-nums">
                      {health.outbox.unsentCount}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-lg bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Failed</span>
                    <span
                      className={`font-bold text-base tabular-nums ${
                        health.outbox.failedCount > 0 ? 'text-red-600' : 'text-foreground'
                      }`}
                    >
                      {health.outbox.failedCount}
                    </span>
                  </div>
                </div>

                {/* Technical details expandable */}
                <details className="group pt-2 border-t border-border">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground flex items-center justify-between list-none">
                    <span>Technical details</span>
                    <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="mt-2 space-y-1.5 text-[11px] font-mono text-muted-foreground bg-surface p-2.5 rounded-lg border border-border">
                    <div className="flex justify-between">
                      <span>Publisher queue:</span>
                      <span className="text-foreground">Transactional outbox</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Unsent events:</span>
                      <span className="text-foreground">{health.outbox.unsentCount}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Failed (retry &ge; 5):</span>
                      <span className="text-foreground">{health.outbox.failedCount}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Oldest unpublished:</span>
                      <span className="text-foreground">
                        {health.outbox.oldestAgeSeconds != null
                          ? formatDuration(health.outbox.oldestAgeSeconds)
                          : 'Queue clear'}
                      </span>
                    </div>
                  </div>
                </details>
              </CardContent>
            </Card>

            {/* 4. Failed events Card */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertOctagon className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Failed events</CardTitle>
                  </div>
                  {mapStatusBadge(
                    health.deadLetter.countLast24Hours > 0 ? 'Attention needed' : 'Healthy'
                  )}
                </div>
                <CardDescription>Events that could not be processed after multiple attempts.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs pt-1">
                <div className="p-2.5 rounded-lg bg-surface border border-border text-xs flex justify-between items-center">
                  <span className="text-muted-foreground">Failed in last 24h</span>
                  <span
                    className={`font-bold tabular-nums text-sm ${
                      health.deadLetter.countLast24Hours > 0 ? 'text-amber-600' : 'text-foreground'
                    }`}
                  >
                    {health.deadLetter.countLast24Hours}
                  </span>
                </div>

                {/* Technical details expandable */}
                <details className="group pt-2 border-t border-border">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground flex items-center justify-between list-none">
                    <span>Technical details</span>
                    <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="mt-2 space-y-1.5 text-[11px] font-mono text-muted-foreground bg-surface p-2.5 rounded-lg border border-border">
                    <div className="flex justify-between">
                      <span>Queue handler:</span>
                      <span className="text-foreground">Dead-letter queue (DLQ)</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Count (24h):</span>
                      <span className="text-foreground">{health.deadLetter.countLast24Hours}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Status:</span>
                      <span className="text-foreground">{health.deadLetter.status}</span>
                    </div>
                  </div>
                </details>
              </CardContent>
            </Card>

            {/* 5. Platform activity Card */}
            <Card className="border-border md:col-span-2">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Platform activity</CardTitle>
                  </div>
                  {mapStatusBadge(
                    health.operations.heldTransfersCount > 0 ||
                      health.operations.openFraudAlertsCount > 0
                      ? 'Attention needed'
                      : 'Healthy'
                  )}
                </div>
                <CardDescription>Ongoing transfers on hold, delayed top-ups, and review queues.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Transfers on hold</span>
                    <span
                      className={`text-lg font-bold block mt-1 tabular-nums ${
                        health.operations.heldTransfersCount > 0 ? 'text-amber-600' : 'text-foreground'
                      }`}
                    >
                      {health.operations.heldTransfersCount}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Top-ups waiting (&gt;10m)</span>
                    <span
                      className={`text-lg font-bold block mt-1 tabular-nums ${
                        health.operations.pendingTopupsOlderThan10Min > 0 ? 'text-amber-600' : 'text-foreground'
                      }`}
                    >
                      {health.operations.pendingTopupsOlderThan10Min}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Reviews waiting</span>
                    <span
                      className={`text-lg font-bold block mt-1 tabular-nums ${
                        health.operations.openFraudAlertsCount > 0 ? 'text-amber-600' : 'text-foreground'
                      }`}
                    >
                      {health.operations.openFraudAlertsCount}
                    </span>
                  </div>
                </div>

                {/* Technical details expandable */}
                <details className="group pt-2 border-t border-border">
                  <summary className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground flex items-center justify-between list-none">
                    <span>Technical details</span>
                    <ChevronDown className="h-3.5 w-3.5 group-open:rotate-180 transition-transform" />
                  </summary>
                  <div className="mt-2 space-y-1.5 text-[11px] font-mono text-muted-foreground bg-surface p-2.5 rounded-lg border border-border">
                    <div className="flex justify-between">
                      <span>Last safety evaluation:</span>
                      <span className="text-foreground">
                        {health.operations.lastFraudEvaluationAt
                          ? formatDateTime(health.operations.lastFraudEvaluationAt)
                          : 'None'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span>Last reconciliation run:</span>
                      <span className="text-foreground">
                        {health.operations.lastReconciliationRunAt
                          ? formatDateTime(health.operations.lastReconciliationRunAt)
                          : 'Not yet executed'}
                      </span>
                    </div>
                  </div>
                </details>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AdminHealthPage;