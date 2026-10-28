import React, { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import {
  adminFraudAlertApi,
  AdminFraudDecisionPayload,
  ApiError,
  TriggeredRuleItem,
} from '@/api/client';
import { formatINR } from '@/lib/money';
import { validateDecisionNote } from '@/lib/transfer';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  ShieldX,
  AlertCircle,
  Clock,
  User,
  RefreshCw,
  Copy,
  Check,
  AlertTriangle,
} from 'lucide-react';

export const AdminAlertDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  // Dialog State
  const [decisionType, setDecisionType] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [decisionNote, setDecisionNote] = useState<string>('');
  const [noteError, setNoteError] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const {
    data: alert,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['adminFraudAlertDetail', id],
    queryFn: () => (id ? adminFraudAlertApi.getFraudAlert(id) : null),
    enabled: isAuthReady && Boolean(id),
    retry: 2,
  });

  const decisionMutation = useMutation({
    mutationFn: async ({
      alertId,
      action,
      payload,
    }: {
      alertId: string;
      action: 'APPROVE' | 'REJECT';
      payload: AdminFraudDecisionPayload;
    }) => {
      if (action === 'APPROVE') {
        return adminFraudAlertApi.approveAlert(alertId, payload);
      } else {
        return adminFraudAlertApi.rejectAlert(alertId, payload);
      }
    },
    onSuccess: (updatedAlert) => {
      queryClient.setQueryData(['adminFraudAlertDetail', id], updatedAlert);
      queryClient.invalidateQueries({ queryKey: ['adminFraudAlerts'] });
      queryClient.invalidateQueries({ queryKey: ['adminFraudMetrics'] });
      setDecisionType(null);
      setDecisionNote('');
      setNoteError(null);
      setConflictMessage(null);
    },
    onError: (err: ApiError) => {
      if (err.status === 409 || err.code === 'ALERT_ALREADY_DECIDED') {
        setConflictMessage(
          'This alert has already been decided by an administrator. Refreshing latest record.'
        );
        refetch();
      } else {
        setNoteError(err.message || 'Failed to submit decision.');
      }
    },
  });

  const handleOpenDecisionDialog = (type: 'APPROVE' | 'REJECT') => {
    setDecisionType(type);
    setDecisionNote('');
    setNoteError(null);
    setConflictMessage(null);
  };

  const handleSubmitDecision = (e: React.FormEvent) => {
    e.preventDefault();
    if (!id || !decisionType) return;

    const validation = validateDecisionNote(decisionNote);
    if (!validation.valid) {
      setNoteError(validation.error || 'A decision note is required.');
      return;
    }

    decisionMutation.mutate({
      alertId: id,
      action: decisionType,
      payload: { note: decisionNote.trim() },
    });
  };

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(label);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const renderSeverityBadge = (severity: string) => {
    switch (severity) {
      case 'HIGH':
        return (
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
            HIGH SEVERITY
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            MEDIUM SEVERITY
          </span>
        );
      case 'LOW':
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            LOW SEVERITY
          </span>
        );
    }
  };

  const renderStatusBadge = (status: string) => {
    switch (status) {
      case 'OPEN':
        return (
          <Badge variant="held" statusDot>
            Open Review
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
            Rejected &amp; Reversed
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  // Safely extract triggered rules array
  let triggeredRulesList: TriggeredRuleItem[] = [];
  if (alert?.triggeredRules) {
    if (Array.isArray(alert.triggeredRules)) {
      triggeredRulesList = alert.triggeredRules as TriggeredRuleItem[];
    } else if (typeof alert.triggeredRules === 'string') {
      try {
        triggeredRulesList = JSON.parse(alert.triggeredRules);
      } catch {
        // ignore
      }
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  if (isError || !alert) {
    return (
      <div className="max-w-4xl mx-auto space-y-4">
        <Link
          to="/admin/alerts"
          className="inline-flex items-center text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5 mr-1" />
          Back to Fraud Alerts Queue
        </Link>
        <ErrorCard
          title="Alert Not Found"
          message={
            (error as ApiError)?.message ||
            'Could not find the requested fraud alert or the server returned an error.'
          }
          correlationId={(error as ApiError)?.correlationId}
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-in fade-in-50">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center justify-between text-xs text-muted-foreground border-b border-border/60 pb-3">
        <div className="flex items-center gap-2">
          <Link to="/admin" className="hover:text-foreground transition-colors">
            Admin
          </Link>
          <span>/</span>
          <Link to="/admin/alerts" className="hover:text-foreground transition-colors">
            Fraud Alerts
          </Link>
          <span>/</span>
          <span className="font-mono text-foreground font-semibold">{alert.id.slice(0, 8)}...</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching}
            className="h-7 text-xs"
          >
            <RefreshCw className={`h-3 w-3 mr-1 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => navigate('/admin/alerts')}
            className="h-7 text-xs"
          >
            <ArrowLeft className="h-3 w-3 mr-1" />
            Back to Queue
          </Button>
        </div>
      </div>

      {/* Conflict / Status Change Alert */}
      {conflictMessage && (
        <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 flex items-center gap-2 text-xs">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{conflictMessage}</span>
        </div>
      )}

      {/* Main Alert Header Banner */}
      <Card className="border-border overflow-hidden">
        <div className="p-6 bg-surface/50 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 mb-1.5">
              {renderSeverityBadge(alert.severity)}
              {renderStatusBadge(alert.status)}
            </div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">
              Fraud Alert #{alert.id.slice(0, 8)}
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Generated on {new Date(alert.createdAt).toLocaleString('en-IN')}
            </p>
          </div>

          {/* Action Buttons for OPEN Alerts */}
          {alert.status === 'OPEN' && (
            <div className="flex items-center gap-2">
              <Button
                variant="destructive"
                onClick={() => handleOpenDecisionDialog('REJECT')}
                disabled={decisionMutation.isPending}
              >
                <ShieldX className="h-4 w-4 mr-1.5" />
                Reject &amp; Reverse
              </Button>
              <Button
                onClick={() => handleOpenDecisionDialog('APPROVE')}
                disabled={decisionMutation.isPending}
              >
                <ShieldCheck className="h-4 w-4 mr-1.5" />
                Approve &amp; Release
              </Button>
            </div>
          )}
        </div>

        <CardContent className="p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-muted-foreground block font-medium">Transfer Amount</span>
            <span className="font-extrabold text-lg text-foreground block mt-0.5 tabular-nums">
              {formatINR(alert.amountMinor)}
            </span>
            <span className="text-[11px] font-mono text-muted-foreground">
              {alert.amountMinor.toLocaleString()} paise ({alert.currency})
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-muted-foreground block font-medium">Calculated Risk Score</span>
            <span className="font-extrabold text-lg text-foreground block mt-0.5 tabular-nums">
              {alert.riskScore} <span className="text-xs font-normal text-muted-foreground">/ 100</span>
            </span>
            <span className="text-[11px] text-muted-foreground">
              {alert.riskScore >= 50 ? 'Exceeds review threshold (50)' : 'Below hold threshold'}
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-muted-foreground block font-medium">Escrow State</span>
            <span className="font-semibold text-sm text-foreground block mt-0.5">
              {alert.status === 'OPEN'
                ? 'Held in Escrow'
                : alert.status === 'APPROVED'
                ? 'Released to Recipient'
                : 'Reversed to Sender'}
            </span>
            <span className="text-[11px] text-muted-foreground font-mono">
              TRANSFER_HOLD
            </span>
          </div>

          <div className="p-3.5 rounded-xl bg-surface border border-border">
            <span className="text-muted-foreground block font-medium">Transaction ID</span>
            <div className="flex items-center gap-1.5 mt-1">
              <span className="font-mono text-[11px] text-foreground truncate block">
                {alert.transactionId}
              </span>
              <Button
                size="sm"
                variant="ghost"
                className="h-5 w-5 p-0 shrink-0 text-muted-foreground hover:text-foreground"
                onClick={() => handleCopy(alert.transactionId, 'txId')}
                title="Copy Transaction ID"
              >
                {copiedId === 'txId' ? (
                  <Check className="h-3 w-3 text-emerald-600" />
                ) : (
                  <Copy className="h-3 w-3" />
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sender and Recipient Details */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Sender Card */}
        <Card className="border-border">
          <CardHeader className="pb-3 border-b border-border/60">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <User className="h-4 w-4 text-primary" />
              Sender Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground font-medium">Sender Name</span>
              <span className="font-semibold text-foreground">{alert.senderName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground font-medium">Masked Email</span>
              <span className="font-mono text-foreground">{alert.senderEmailMasked}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground font-medium">Sender User ID</span>
              <span className="font-mono text-[11px] text-muted-foreground truncate max-w-[180px]">
                {alert.senderUserId}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Recipient Card */}
        <Card className="border-border">
          <CardHeader className="pb-3 border-b border-border/60">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <User className="h-4 w-4 text-emerald-600" />
              Recipient Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground font-medium">Recipient Name</span>
              <span className="font-semibold text-foreground">{alert.recipientName}</span>
            </div>
            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground font-medium">Masked Email</span>
              <span className="font-mono text-foreground">{alert.recipientEmailMasked}</span>
            </div>
            <div className="flex justify-between py-1">
              <span className="text-muted-foreground font-medium">Recipient User ID</span>
              <span className="font-mono text-[11px] text-muted-foreground truncate max-w-[180px]">
                {alert.recipientUserId}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Triggered Rules Breakdown Card */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <CardTitle className="text-base flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-500" />
            Triggered Fraud Rules Breakdown
          </CardTitle>
          <CardDescription>
            Deterministic rules evaluated by the Kafka fraud consumer at transaction hold time.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {triggeredRulesList.length === 0 ? (
            <div className="p-6 text-center text-xs text-muted-foreground">
              No individual rules triggered.
            </div>
          ) : (
            <div className="divide-y divide-border">
              {triggeredRulesList.map((rule, idx) => (
                <div key={idx} className="p-4 flex items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold text-xs bg-surface border border-border px-2 py-0.5 rounded text-foreground">
                        {rule.code}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed pt-0.5">
                      {rule.explanation}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="font-bold text-sm text-amber-600 tabular-nums">
                      +{rule.points} pts
                    </span>
                    <span className="text-[10px] text-muted-foreground block font-medium">
                      Risk Contribution
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Decision Audit History Card (If Decided) */}
      {alert.status !== 'OPEN' && (
        <Card className="border-border">
          <CardHeader className="pb-3 border-b border-border/60">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Clock className="h-4 w-4 text-primary" />
              Administrative Decision Audit Record
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-3 text-xs">
            <div className="flex justify-between py-1 border-b border-border">
              <span className="text-muted-foreground font-medium">Outcome Decision</span>
              <span>{renderStatusBadge(alert.status)}</span>
            </div>
            {alert.decidedBy && (
              <div className="flex justify-between py-1 border-b border-border">
                <span className="text-muted-foreground font-medium">Decided By (Admin ID)</span>
                <span className="font-mono text-[11px] text-foreground">{alert.decidedBy}</span>
              </div>
            )}
            {alert.decidedAt && (
              <div className="flex justify-between py-1 border-b border-border">
                <span className="text-muted-foreground font-medium">Decision Timestamp</span>
                <span className="text-foreground">
                  {new Date(alert.decidedAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  })}
                </span>
              </div>
            )}
            <div className="py-1 space-y-1">
              <span className="text-muted-foreground font-medium block">Decision Note</span>
              <div className="p-3 rounded-xl bg-surface border border-border text-foreground font-mono text-xs leading-relaxed">
                {alert.decisionNote || 'No decision note recorded.'}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Decision Dialog (Approve or Reject) */}
      <Dialog
        open={Boolean(decisionType)}
        onOpenChange={(open) => {
          if (!open) {
            setDecisionType(null);
            setDecisionNote('');
            setNoteError(null);
          }
        }}
        title={
          decisionType === 'APPROVE'
            ? 'Approve Held Transfer'
            : 'Reject & Reverse Held Transfer'
        }
        description={
          decisionType === 'APPROVE'
            ? 'Confirm release of funds to recipient.'
            : 'Confirm rejection and return of funds to sender.'
        }
      >
        <form onSubmit={handleSubmitDecision} className="space-y-4">
          {/* Consequence Notification Box */}
          <div
            className={`p-3.5 rounded-xl border text-xs space-y-1 ${
              decisionType === 'APPROVE'
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800'
                : 'bg-destructive-subtle/20 border-destructive/30 text-destructive'
            }`}
          >
            <p className="font-semibold">
              {decisionType === 'APPROVE'
                ? 'Financial Consequence: Transfer Completion'
                : 'Financial Consequence: Transfer Reversal'}
            </p>
            <p className="leading-relaxed opacity-90">
              {decisionType === 'APPROVE'
                ? 'Approving this alert moves held funds from TRANSFER_HOLD to the recipient wallet. A balanced journal entry will be committed and the transaction marked SUCCESSFUL.'
                : 'Rejecting this alert reverses held funds from TRANSFER_HOLD back to the sender wallet. A reversing journal entry will be committed and the transaction marked REVERSED.'}
            </p>
          </div>

          {/* Decision Note Input (Required, 1-500 chars) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="admin-decision-note" className="font-semibold text-foreground">
                Administrative Decision Note <span className="text-destructive">*</span>
              </label>
              <span className="text-muted-foreground">{decisionNote.length} / 500</span>
            </div>
            <textarea
              id="admin-decision-note"
              rows={3}
              maxLength={500}
              required
              placeholder={
                decisionType === 'APPROVE'
                  ? 'e.g. Identity verified via telephone verification. Approved.'
                  : 'e.g. Suspected unauthorized account takeover. Transfer rejected and hold reversed.'
              }
              value={decisionNote}
              onChange={(e) => {
                setDecisionNote(e.target.value);
                setNoteError(null);
              }}
              className="w-full rounded-xl border border-input bg-background px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {noteError && (
              <p className="text-xs text-destructive flex items-center gap-1 mt-1 font-medium">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {noteError}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDecisionType(null)}
              disabled={decisionMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={decisionType === 'REJECT' ? 'destructive' : 'default'}
              disabled={decisionMutation.isPending}
            >
              {decisionMutation.isPending ? (
                <>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Recording Decision...
                </>
              ) : decisionType === 'APPROVE' ? (
                'Confirm Approval'
              ) : (
                'Confirm Rejection'
              )}
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
};

export default AdminAlertDetailPage;
