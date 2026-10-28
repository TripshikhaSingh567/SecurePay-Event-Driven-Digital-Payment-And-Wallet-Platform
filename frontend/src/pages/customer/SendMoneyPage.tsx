import React, { useState, useMemo } from 'react';
import { useLocation, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import {
  beneficiaryApi,
  transferApi,
  walletApi,
  transactionApi,
  BeneficiaryResponse,
  ApiError,
  TransactionDetailResponse,
} from '@/api/client';
import { formatINR, parseRupeesToPaise } from '@/lib/money';
import {
  resolveIdempotencyKey,
  pollTransactionStatus,
  getTransferErrorMessage,
  TransferAttemptState,
  TransferAttemptParams,
} from '@/lib/transfer';
import { MaintenanceBanner } from '@/components/common/MaintenanceBanner';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  Send,
  User,
  Users,
  Wallet,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  History,
} from 'lucide-react';

export const SendMoneyPage: React.FC = () => {
  const location = useLocation();
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const stateLocation = location.state as { beneficiaryId?: string; beneficiary?: BeneficiaryResponse } | null;
  const preselectedQueryId = useMemo(() => {
    return new URLSearchParams(location.search).get('beneficiaryId');
  }, [location.search]);

  // Track user-chosen beneficiary (starts with state/query)
  const [manualSelectedBen, setManualSelectedBen] = useState<BeneficiaryResponse | null>(
    () => (stateLocation?.beneficiary?.status === 'ACTIVE' ? stateLocation.beneficiary : null)
  );

  // Flow steps: 1 = Choose Beneficiary, 2 = Enter Amount & Note, 3 = Review & Submit, 4 = Result
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3 | 4>(
    () => (stateLocation?.beneficiary?.status === 'ACTIVE' || Boolean(preselectedQueryId) ? 2 : 1)
  );

  // Amount & Note inputs
  const [rupeesInput, setRupeesInput] = useState<string>('');
  const [noteInput, setNoteInput] = useState<string>('');
  const [amountError, setAmountError] = useState<string | null>(null);

  // Confirmation dialog open
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState<boolean>(false);

  // Submission & Polling state
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submittingPhase, setSubmittingPhase] = useState<string>('');
  const [transferError, setTransferError] = useState<{
    title: string;
    message: string;
    correlationId?: string;
    isNetworkError: boolean;
  } | null>(null);

  // Idempotency state tracker
  const [previousAttempt, setPreviousAttempt] = useState<TransferAttemptState | null>(null);

  // Result state
  const [completedTx, setCompletedTx] = useState<TransactionDetailResponse | null>(null);
  const [timedOut, setTimedOut] = useState<boolean>(false);
  const [copiedTxId, setCopiedTxId] = useState<boolean>(false);
  const [isMaintenanceActive, setIsMaintenanceActive] = useState<boolean>(false);

  // Fetch Wallet Balance
  const { data: walletSummary, isLoading: isWalletLoading } = useQuery({
    queryKey: ['walletSummary'],
    queryFn: () => walletApi.getSummary(),
    enabled: isAuthReady,
    retry: 2,
  });

  // Fetch Active Beneficiaries
  const { data: beneficiariesData, isLoading: isBenLoading } = useQuery({
    queryKey: ['activeBeneficiaries'],
    queryFn: () => beneficiaryApi.getBeneficiaries('ACTIVE', 0, 50, 'createdAt,desc'),
    enabled: isAuthReady,
    retry: 2,
  });

  const activeBeneficiaries = useMemo(() => {
    return beneficiariesData?.content || [];
  }, [beneficiariesData]);

  // Derived selected beneficiary
  const selectedBeneficiary = useMemo(() => {
    if (manualSelectedBen && manualSelectedBen.status === 'ACTIVE') {
      return manualSelectedBen;
    }
    if (preselectedQueryId && activeBeneficiaries.length > 0) {
      return activeBeneficiaries.find((b) => b.id === preselectedQueryId) || null;
    }
    return null;
  }, [manualSelectedBen, preselectedQueryId, activeBeneficiaries]);

  // Parsed Paise from input
  const parsedAmount = useMemo(() => {
    if (!rupeesInput.trim()) return null;
    return parseRupeesToPaise(rupeesInput);
  }, [rupeesInput]);

  const handleSelectBeneficiary = (ben: BeneficiaryResponse) => {
    setManualSelectedBen(ben);
    setAmountError(null);
    setCurrentStep(2);
  };

  const handleProceedToReview = (e: React.FormEvent) => {
    e.preventDefault();
    setAmountError(null);
    setTransferError(null);

    if (!selectedBeneficiary) {
      setAmountError('Please choose a recipient first.');
      setCurrentStep(1);
      return;
    }

    const parseResult = parseRupeesToPaise(rupeesInput);
    if (!parseResult.valid) {
      setAmountError(parseResult.error || 'Please enter a valid transfer amount.');
      return;
    }

    if (noteInput.length > 140) {
      setAmountError('Note cannot exceed 140 characters.');
      return;
    }

    setCurrentStep(3);
  };

  const handleExecuteTransfer = async () => {
    if (!selectedBeneficiary || !parsedAmount || !parsedAmount.valid) return;

    setIsConfirmDialogOpen(false);
    setIsSubmitting(true);
    setTransferError(null);
    setSubmittingPhase('Initiating transfer and hold saga...');

    const currentParams: TransferAttemptParams = {
      beneficiaryId: selectedBeneficiary.id,
      amountMinor: parsedAmount.paise,
      note: noteInput.trim() || undefined,
    };

    // Deterministically resolve Idempotency-Key
    const { idempotencyKey } = resolveIdempotencyKey(previousAttempt, currentParams);

    try {
      const initResp = await transferApi.initiateTransfer(
        currentParams,
        idempotencyKey
      );

      setSubmittingPhase('Processing via Kafka saga and fraud engine...');

      // Poll transaction status every 1.5s for up to 20s until non-PENDING
      const pollResult = await pollTransactionStatus<TransactionDetailResponse>(
        (id) => transactionApi.getTransaction(id),
        initResp.transactionId,
        { intervalMs: 1500, maxWaitMs: 20000 }
      );

      if (pollResult.timedOut) {
        setTimedOut(true);
        // Fetch last known snapshot if available
        try {
          const lastSnapshot = await transactionApi.getTransaction(initResp.transactionId);
          setCompletedTx(lastSnapshot);
        } catch {
          // ignore
        }
      } else if (pollResult.transaction) {
        setCompletedTx(pollResult.transaction);
        setTimedOut(false);
      }

      setPreviousAttempt(null);
      setCurrentStep(4);
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      const isNetwork = apiErr?.code === 'NETWORK_ERROR' || apiErr?.status === 0;

      if (apiErr?.status === 503 || apiErr?.code === 'MAINTENANCE_MODE') {
        setIsMaintenanceActive(true);
      }
      // Update attempt tracker to allow exact key reuse ONLY on network failure
      setPreviousAttempt({
        params: currentParams,
        idempotencyKey,
        failedDueToNetwork: isNetwork,
      });

      const mapped = getTransferErrorMessage(apiErr);
      setTransferError({
        title: mapped.title,
        message: mapped.message,
        correlationId: apiErr?.correlationId,
        isNetworkError: mapped.isNetworkError,
      });
    } finally {
      setIsSubmitting(false);
      setSubmittingPhase('');
    }
  };

  const handleCopyTxId = (id: string) => {
    navigator.clipboard.writeText(id);
    setCopiedTxId(true);
    setTimeout(() => setCopiedTxId(false), 2000);
  };

  const handleResetFlow = () => {
    setManualSelectedBen(null);
    setRupeesInput('');
    setNoteInput('');
    setAmountError(null);
    setTransferError(null);
    setPreviousAttempt(null);
    setCompletedTx(null);
    setTimedOut(false);
    setCurrentStep(1);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Send Money (P2P Transfer)
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Zero-loss instant transfer to saved beneficiaries with automated fraud protection.
          </p>
        </div>
        {/* Wallet Balance Chip */}
        <div className="flex items-center gap-2 p-2 px-3 rounded-xl bg-surface border border-border shrink-0">
          <Wallet className="h-4 w-4 text-primary" />
          <div className="text-xs">
            <span className="text-muted-foreground block font-medium">Available Balance</span>
            <span className="font-bold text-foreground tabular-nums">
              {isWalletLoading ? '...' : formatINR(walletSummary?.balanceMinor ?? 0)}
            </span>
          </div>
        </div>
      </div>

      {/* Step Progress Indicators */}
      {currentStep !== 4 && (
        <div className="grid grid-cols-3 gap-2 text-xs font-semibold">
          <div
            className={`p-2.5 rounded-xl border flex items-center gap-2 transition-colors ${
              currentStep === 1
                ? 'bg-primary/10 border-primary text-primary'
                : currentStep > 1
                ? 'bg-surface border-border text-muted-foreground'
                : 'border-border text-muted-foreground opacity-60'
            }`}
          >
            <span className="h-5 w-5 rounded-full bg-primary/20 flex items-center justify-center text-[11px] font-bold">
              1
            </span>
            <span>Recipient</span>
          </div>
          <div
            className={`p-2.5 rounded-xl border flex items-center gap-2 transition-colors ${
              currentStep === 2
                ? 'bg-primary/10 border-primary text-primary'
                : currentStep > 2
                ? 'bg-surface border-border text-muted-foreground'
                : 'border-border text-muted-foreground opacity-60'
            }`}
          >
            <span className="h-5 w-5 rounded-full bg-primary/20 flex items-center justify-center text-[11px] font-bold">
              2
            </span>
            <span>Amount</span>
          </div>
          <div
            className={`p-2.5 rounded-xl border flex items-center gap-2 transition-colors ${
              currentStep === 3
                ? 'bg-primary/10 border-primary text-primary'
                : 'border-border text-muted-foreground opacity-60'
            }`}
          >
            <span className="h-5 w-5 rounded-full bg-primary/20 flex items-center justify-center text-[11px] font-bold">
              3
            </span>
            <span>Review</span>
          </div>
        </div>
      )}

      {/* Submitting Loading Overlay */}
      {isSubmitting && (
        <Card className="border-border p-8 text-center space-y-4">
          <RefreshCw className="h-8 w-8 animate-spin mx-auto text-primary" />
          <div>
            <h3 className="text-base font-semibold text-foreground">Transfer in Progress</h3>
            <p className="text-xs text-muted-foreground mt-1">{submittingPhase}</p>
          </div>
          <div className="max-w-xs mx-auto text-[11px] text-muted-foreground font-mono bg-surface p-2 rounded-lg border border-border">
            Auditing double-entry escrow invariant...
          </div>
        </Card>
      )}

      {/* Maintenance Mode Banner */}
      {isMaintenanceActive && (
        <MaintenanceBanner message="Payments are temporarily paused for maintenance" />
      )}

      {/* Transfer Inline Error Display */}
      {transferError && !isSubmitting && (
        <div className="p-4 rounded-xl bg-destructive-subtle/20 border border-destructive/30 space-y-3">
          <div className="flex items-start gap-3">
            <AlertCircle className="h-5 w-5 text-destructive shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-foreground">{transferError.title}</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                {transferError.message}
              </p>
              {transferError.correlationId && (
                <p className="text-[11px] font-mono text-muted-foreground pt-1">
                  Correlation ID: {transferError.correlationId}
                </p>
              )}
            </div>
          </div>
          {transferError.isNetworkError && (
            <div className="pt-2 flex justify-end">
              <Button
                size="sm"
                variant="outline"
                onClick={handleExecuteTransfer}
                disabled={isSubmitting || isMaintenanceActive}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Retry Attempt (Reusing Idempotency Key)
              </Button>
            </div>
          )}
        </div>
      )}

      {/* STEP 1: Choose Active Beneficiary */}
      {currentStep === 1 && !isSubmitting && (
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="text-base">Select a Recipient</CardTitle>
            <CardDescription>
              Choose an active beneficiary from your saved directory to send money to.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {isBenLoading ? (
              <div className="space-y-3">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            ) : activeBeneficiaries.length === 0 ? (
              <EmptyState
                icon={Users}
                title="No active beneficiaries found"
                description="You must add and save a recipient before you can send money."
                action={
                  <Link to="/app/beneficiaries">
                    <Button size="sm">
                      <User className="h-3.5 w-3.5 mr-1.5" />
                      Go to Beneficiaries Directory
                    </Button>
                  </Link>
                }
              />
            ) : (
              <div className="divide-y divide-border border border-border rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                {activeBeneficiaries.map((ben) => {
                  const isSelected = selectedBeneficiary?.id === ben.id;
                  return (
                    <div
                      key={ben.id}
                      onClick={() => handleSelectBeneficiary(ben)}
                      className={`p-3.5 flex items-center justify-between cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-primary/10 border-l-4 border-l-primary'
                          : 'hover:bg-surface-hover/60'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                          {ben.fullName?.charAt(0) || 'U'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-foreground">
                              {ben.fullName}
                            </span>
                            {ben.nickname && (
                              <span className="text-xs text-muted-foreground font-normal">
                                ({ben.nickname})
                              </span>
                            )}
                          </div>
                          <span className="font-mono text-xs text-muted-foreground block">
                            {ben.maskedEmail}
                          </span>
                        </div>
                      </div>
                      <Button size="sm" variant={isSelected ? 'default' : 'ghost'}>
                        Select
                        <ArrowRight className="h-3.5 w-3.5 ml-1" />
                      </Button>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* STEP 2: Enter Amount & Note */}
      {currentStep === 2 && !isSubmitting && (
        <Card className="border-border">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Enter Amount &amp; Note</CardTitle>
                <CardDescription>
                  Specify the transfer amount in Indian Rupees (INR).
                </CardDescription>
              </div>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setCurrentStep(1)}
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                Change Recipient
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProceedToReview} className="space-y-5">
              {/* Recipient summary card */}
              {selectedBeneficiary && (
                <div className="p-3.5 rounded-xl bg-surface border border-border flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs">
                      {selectedBeneficiary.fullName?.charAt(0) || 'U'}
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground block font-medium">Paying To</span>
                      <span className="font-semibold text-sm text-foreground">
                        {selectedBeneficiary.fullName}
                      </span>
                      <span className="text-xs font-mono text-muted-foreground ml-2">
                        ({selectedBeneficiary.maskedEmail})
                      </span>
                    </div>
                  </div>
                  <Badge variant="successful" statusDot>
                    Verified
                  </Badge>
                </div>
              )}

              {/* Amount input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="transfer-amount" className="font-semibold text-foreground">
                    Transfer Amount (INR) <span className="text-destructive">*</span>
                  </label>
                  <span className="text-muted-foreground">
                    Available: {formatINR(walletSummary?.balanceMinor ?? 0)}
                  </span>
                </div>
                <div className="relative">
                  <span className="absolute left-3 top-2.5 text-base font-bold text-muted-foreground">
                    ₹
                  </span>
                  <Input
                    id="transfer-amount"
                    type="text"
                    inputMode="decimal"
                    placeholder="0.00"
                    value={rupeesInput}
                    onChange={(e) => {
                      setRupeesInput(e.target.value);
                      setAmountError(null);
                    }}
                    className="pl-8 text-lg font-bold tabular-nums"
                  />
                </div>
                {amountError ? (
                  <p className="text-xs text-destructive flex items-center gap-1 mt-1 font-medium">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    {amountError}
                  </p>
                ) : parsedAmount?.valid ? (
                  <p className="text-xs text-emerald-600 font-medium mt-1">
                    Equivalent to {parsedAmount.paise.toLocaleString()} paise (strict integer minor units)
                  </p>
                ) : (
                  <p className="text-[11px] text-muted-foreground">
                    Maximum 2 decimal places. Strict integer conversion enforced.
                  </p>
                )}
              </div>

              {/* Note input */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="transfer-note" className="font-semibold text-foreground">
                    Payment Note <span className="text-muted-foreground font-normal">(Optional)</span>
                  </label>
                  <span className="text-muted-foreground">
                    {noteInput.length} / 140
                  </span>
                </div>
                <Input
                  id="transfer-note"
                  type="text"
                  maxLength={140}
                  placeholder="e.g. Lunch split or project reimbursement"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(1)}
                >
                  <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                  Back
                </Button>
                <Button type="submit">
                  Review Transfer
                  <ArrowRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* STEP 3: Review Transfer Screen */}
      {currentStep === 3 && !isSubmitting && (
        <Card className="border-border">
          <CardHeader>
            <CardTitle className="text-base">Review Transfer Details</CardTitle>
            <CardDescription>
              Double check the recipient and amount before confirming your transfer.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3.5 text-sm">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-muted-foreground text-xs font-medium">Recipient</span>
                <div className="text-right">
                  <span className="font-semibold text-foreground block">
                    {selectedBeneficiary?.fullName}
                  </span>
                  <span className="text-xs font-mono text-muted-foreground">
                    {selectedBeneficiary?.maskedEmail}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-muted-foreground text-xs font-medium">Transfer Amount</span>
                <div className="text-right">
                  <span className="font-extrabold text-lg text-foreground tabular-nums">
                    {formatINR(parsedAmount?.paise ?? 0)}
                  </span>
                  <span className="text-[11px] text-muted-foreground block font-mono">
                    {(parsedAmount?.paise ?? 0).toLocaleString()} paise
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-muted-foreground text-xs font-medium">Payment Note</span>
                <span className="text-foreground text-xs font-medium italic">
                  {noteInput.trim() ? `"${noteInput.trim()}"` : 'None'}
                </span>
              </div>

              <div className="flex items-center justify-between pt-1">
                <span className="text-muted-foreground text-xs font-medium">Remaining Balance</span>
                <span className="text-foreground font-semibold tabular-nums text-xs">
                  {formatINR(
                    Math.max(0, (walletSummary?.balanceMinor ?? 0) - (parsedAmount?.paise ?? 0))
                  )}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCurrentStep(2)}
              >
                <ArrowLeft className="h-3.5 w-3.5 mr-1" />
                Edit Details
              </Button>
              <Button
                type="button"
                onClick={() => setIsConfirmDialogOpen(true)}
                disabled={isMaintenanceActive}
              >
                <Send className="h-3.5 w-3.5 mr-1.5" />
                Confirm &amp; Send Money
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirmation Dialog */}
      <Dialog
        open={isConfirmDialogOpen}
        onOpenChange={setIsConfirmDialogOpen}
        title="Confirm Transfer"
        description="Please confirm that you want to execute this money transfer."
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground leading-relaxed">
            You are about to transfer{' '}
            <strong className="text-foreground">{formatINR(parsedAmount?.paise ?? 0)}</strong> to{' '}
            <strong className="text-foreground">{selectedBeneficiary?.fullName}</strong>.
          </p>
          <div className="p-3 rounded-xl bg-surface border border-border text-xs text-muted-foreground space-y-1">
            <p>
              • Funds will be debited from your wallet immediately into escrow hold.
            </p>
            <p>
              • Low-risk transfers are completed in real time. If flagged for review, funds remain held until administrator approval.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsConfirmDialogOpen(false)}
              disabled={isSubmitting || isMaintenanceActive}
            >
              Cancel
            </Button>
            <Button
              onClick={handleExecuteTransfer}
              disabled={isSubmitting || isMaintenanceActive}
            >
              {isSubmitting ? 'Submitting...' : 'Authorize Transfer'}
            </Button>
          </div>
        </div>
      </Dialog>

      {/* STEP 4: Transfer Result Screen */}
      {currentStep === 4 && (
        <Card className="border-border">
          <CardHeader className="text-center pb-2">
            {timedOut ? (
              <div className="h-12 w-12 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto mb-2">
                <Clock className="h-6 w-6" />
              </div>
            ) : completedTx?.status === 'SUCCESSFUL' ? (
              <div className="h-12 w-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2">
                <CheckCircle2 className="h-6 w-6" />
              </div>
            ) : completedTx?.status === 'HELD' ? (
              <div className="h-12 w-12 rounded-full bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-2">
                <AlertTriangle className="h-6 w-6" />
              </div>
            ) : (
              <div className="h-12 w-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-2">
                <XCircle className="h-6 w-6" />
              </div>
            )}

            <CardTitle className="text-xl">
              {timedOut
                ? 'Transfer Still Processing'
                : completedTx?.status === 'SUCCESSFUL'
                ? 'Transfer Completed Successfully'
                : completedTx?.status === 'HELD'
                ? 'Transfer Held for Security Review'
                : 'Transfer Status: ' + (completedTx?.status || 'Unknown')}
            </CardTitle>
            <CardDescription className="max-w-md mx-auto pt-1">
              {timedOut ? (
                'Your transfer request is being orchestrated across the double-entry ledger. Please check Activity for the final status.'
              ) : completedTx?.status === 'HELD' ? (
                'Held for security review. Your funds are reserved and an administrator will review this transfer.'
              ) : completedTx?.status === 'SUCCESSFUL' ? (
                'The recipient has been credited and funds were transferred with zero loss.'
              ) : (
                'The transfer could not be completed and any held funds were safely reversed.'
              )}
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5 pt-3">
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3 text-sm">
              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-xs text-muted-foreground font-medium">Status</span>
                <div>
                  {timedOut ? (
                    <Badge variant="pending" statusDot>
                      Still Processing
                    </Badge>
                  ) : completedTx?.status === 'SUCCESSFUL' ? (
                    <Badge variant="successful" statusDot>
                      Successful
                    </Badge>
                  ) : completedTx?.status === 'HELD' ? (
                    <Badge variant="held" statusDot>
                      Held for Review
                    </Badge>
                  ) : completedTx?.status === 'REVERSED' ? (
                    <Badge variant="reversed" statusDot>
                      Reversed
                    </Badge>
                  ) : (
                    <Badge variant="failed" statusDot>
                      Failed
                    </Badge>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-xs text-muted-foreground font-medium">Amount</span>
                <span className="font-bold text-foreground text-base tabular-nums">
                  {completedTx ? formatINR(completedTx.amountMinor) : formatINR(parsedAmount?.paise ?? 0)}
                </span>
              </div>

              <div className="flex items-center justify-between pb-2 border-b border-border">
                <span className="text-xs text-muted-foreground font-medium">Recipient</span>
                <span className="font-semibold text-foreground">
                  {completedTx?.counterpartyName || selectedBeneficiary?.fullName}
                </span>
              </div>

              {completedTx?.id && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-muted-foreground font-medium">Transaction ID</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs text-foreground bg-background px-2 py-0.5 rounded border border-border">
                      {completedTx.id}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground"
                      onClick={() => handleCopyTxId(completedTx.id)}
                      title="Copy transaction ID"
                    >
                      {copiedTxId ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </Button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                onClick={handleResetFlow}
              >
                Send Another Transfer
              </Button>
              <Link to="/app/activity" className="w-full sm:w-auto">
                <Button className="w-full">
                  <History className="h-3.5 w-3.5 mr-1.5" />
                  View in Activity &amp; Statements
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
};

export default SendMoneyPage;
