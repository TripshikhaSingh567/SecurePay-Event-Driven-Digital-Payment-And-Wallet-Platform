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

  Server,
  Clock,
  Layers,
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

  const renderStatusBadge = (status: 'UP' | 'DEGRADED' | 'DOWN' | string) => {
    switch (status) {
      case 'UP':
        return (
          <Badge variant="successful" statusDot>
            UP
          </Badge>
        );
      case 'DEGRADED':
        return (
          <Badge variant="held" statusDot>
            DEGRADED
          </Badge>
        );
      case 'DOWN':
        return (
          <Badge variant="failed" statusDot>
            DOWN
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Activity className="h-6 w-6 text-primary" />
            System Health &amp; Telemetry
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Real-time component statuses, transactional outbox backlog, and operational latency indicators. Auto-refreshes every 30s.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dataUpdatedAt > 0 && (
            <span className="text-xs text-muted-foreground mr-2 flex items-center gap-1">
              <Clock className="h-3 w-3" />
              Updated {formatRelativeTime(new Date(dataUpdatedAt).toISOString())}
            </span>
          )}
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

      {/* Main Content */}
      {isError ? (
        <ErrorCard
          title="Failed to retrieve system health"
          message={error?.message || 'Could not connect to health telemetry service.'}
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
                    <Server className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-lg font-bold text-foreground">SecurePay Platform Status</h2>
                      {renderStatusBadge(health.status)}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Application Version {health.system.version} &bull; Uptime:{' '}
                      <span className="font-semibold text-foreground">
                        {formatDuration(health.system.uptimeSeconds)}
                      </span>
                    </p>
                  </div>
                </div>

                <div className="text-xs font-mono text-muted-foreground bg-surface px-3 py-1.5 rounded-xl border border-border">
                  PID / Host: JVM 21 &bull; Boot 4.1
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Component Checks Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Database Component */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">PostgreSQL Database</CardTitle>
                  </div>
                  {renderStatusBadge(health.database.status)}
                </div>
                <CardDescription>Connection pool &amp; read/write ping</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs pt-1">
                <div className="flex justify-between items-center py-1 border-b border-border">
                  <span className="text-muted-foreground">Ping Latency</span>
                  <span className="font-bold tabular-nums text-foreground">
                    {health.database.latencyMs !== undefined ? `${health.database.latencyMs} ms` : '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-muted-foreground">Diagnostics</span>
                  <span className="font-medium text-foreground">{health.database.details || 'Active'}</span>
                </div>
              </CardContent>
            </Card>

            {/* Kafka Component */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Radio className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Kafka Cluster (KRaft)</CardTitle>
                  </div>
                  {renderStatusBadge(health.kafka.status)}
                </div>
                <CardDescription>Broker cluster connection &amp; describe API</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs pt-1">
                <div className="flex justify-between items-center py-1 border-b border-border">
                  <span className="text-muted-foreground">Cluster Ping Latency</span>
                  <span className="font-bold tabular-nums text-foreground">
                    {health.kafka.latencyMs !== undefined ? `${health.kafka.latencyMs} ms` : '—'}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-muted-foreground">Brokers Connected</span>
                  <span className="font-medium text-foreground">{health.kafka.details || 'Connected'}</span>
                </div>
              </CardContent>
            </Card>

            {/* Outbox Backlog */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Send className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Transactional Outbox</CardTitle>
                  </div>
                  {renderStatusBadge(health.outbox.status)}
                </div>
                <CardDescription>Asynchronous publisher queue &amp; backlog</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs pt-1">
                <div className="flex justify-between items-center py-1 border-b border-border">
                  <span className="text-muted-foreground">Unpublished Events</span>
                  <span className="font-bold tabular-nums text-foreground">
                    {health.outbox.unsentCount}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1 border-b border-border">
                  <span className="text-muted-foreground">Failed (Retry &ge; 5)</span>
                  <span
                    className={`font-bold tabular-nums ${
                      health.outbox.failedCount > 0 ? 'text-red-600' : 'text-foreground'
                    }`}
                  >
                    {health.outbox.failedCount}
                  </span>
                </div>
                <div className="flex justify-between items-center py-1">
                  <span className="text-muted-foreground">Oldest Unpublished Age</span>
                  <span className="font-medium text-foreground">
                    {health.outbox.oldestAgeSeconds != null
                      ? formatDuration(health.outbox.oldestAgeSeconds)
                      : 'None (Queue clear)'}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Dead Letter Queue */}
            <Card className="border-border">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <AlertOctagon className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Dead-Letter Queue</CardTitle>
                  </div>
                  {renderStatusBadge(health.deadLetter.status)}
                </div>
                <CardDescription>Failed consumer events in last 24 hours</CardDescription>
              </CardHeader>
              <CardContent className="space-y-2 text-xs pt-1">
                <div className="flex justify-between items-center py-1 border-b border-border">
                  <span className="text-muted-foreground">DLQ Count (24h)</span>
                  <span
                    className={`font-bold tabular-nums text-base ${
                      health.deadLetter.countLast24Hours > 0 ? 'text-amber-600' : 'text-foreground'
                    }`}
                  >
                    {health.deadLetter.countLast24Hours}
                  </span>
                </div>
                <p className="text-muted-foreground text-[11px] pt-1">
                  Consumers route unprocessable events here via DeadLetterPublishingRecoverer after bounded retries.
                </p>
              </CardContent>
            </Card>

            {/* Operational Signals */}
            <Card className="border-border md:col-span-2">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-primary" />
                    <CardTitle className="text-base">Operational Financial Signals</CardTitle>
                  </div>
                  <Badge variant="outline">Live Engine</Badge>
                </div>
                <CardDescription>Escrow holds, delayed top-ups, and reconciliation background jobs</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Pending Top-ups (&gt;10m)</span>
                    <span
                      className={`text-lg font-bold block mt-1 tabular-nums ${
                        health.operations.pendingTopupsOlderThan10Min > 0 ? 'text-amber-600' : 'text-foreground'
                      }`}
                    >
                      {health.operations.pendingTopupsOlderThan10Min}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Held Transfers (Escrow)</span>
                    <span
                      className={`text-lg font-bold block mt-1 tabular-nums ${
                        health.operations.heldTransfersCount > 0 ? 'text-amber-600' : 'text-foreground'
                      }`}
                    >
                      {health.operations.heldTransfersCount}
                    </span>
                  </div>

                  <div className="p-3 rounded-xl bg-surface border border-border">
                    <span className="text-muted-foreground block font-medium">Open Fraud Reviews</span>
                    <span
                      className={`text-lg font-bold block mt-1 tabular-nums ${
                        health.operations.openFraudAlertsCount > 0 ? 'text-amber-600' : 'text-foreground'
                      }`}
                    >
                      {health.operations.openFraudAlertsCount}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-muted-foreground text-[11px]">
                  <div className="flex justify-between p-2 rounded-lg bg-surface border border-border">
                    <span>Last Fraud Engine Evaluation:</span>
                    <span className="font-medium text-foreground">
                      {health.operations.lastFraudEvaluationAt
                        ? formatDateTime(health.operations.lastFraudEvaluationAt)
                        : 'No recent evaluations'}
                    </span>
                  </div>
                  <div className="flex justify-between p-2 rounded-lg bg-surface border border-border">
                    <span>Last Top-up Reconciliation Run:</span>
                    <span className="font-medium text-foreground">
                      {health.operations.lastReconciliationRunAt
                        ? formatDateTime(health.operations.lastReconciliationRunAt)
                        : 'Not yet executed'}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}
    </div>
  );
};

export default AdminHealthPage;
