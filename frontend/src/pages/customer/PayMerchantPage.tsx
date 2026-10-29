import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import {
  customerPaymentRequestApi,
  walletApi,
  transactionApi,
  CustomerPaymentRequestResponse,
  ApiError,
} from '@/api/client';
import {
  normalizePaymentCode,
  validatePaymentCode,
  resolvePayIdempotencyKey,
  PayAttemptState,
  getMerchantErrorMessage,
} from '@/lib/merchant';
import { pollTransactionStatus } from '@/lib/transfer';
import { formatINR } from '@/lib/money';
import { MaintenanceBanner } from '@/components/common/MaintenanceBanner';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Input } from '@/components/ui/Input';
import {
  QrCode,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Clock,
  RefreshCw,
  Wallet,
  ArrowLeft,
  Building2,
  AlertCircle,
} from 'lucide-react';

type FlowStep = 'INPUT_CODE' | 'REVIEW' | 'PROCESSING' | 'RESULT';

export const PayMerchantPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;
  const navigate = useNavigate();

  // Current flow step
  const [step, setStep] = useState<FlowStep>('INPUT_CODE');

  // Step 1: Input Code
  const [paymentCode, setPaymentCode] = useState<string>('');
  const [lookupLoading, setLookupLoading] = useState<boolean>(false);
  const [lookupError, setLookupError] = useState<{
    title: string;
    message: string;
    correlationId?: string;
  } | null>(null);

  // Step 2: Payment Request Data
  const [requestDetails, setRequestDetails] = useState<CustomerPaymentRequestResponse | null>(null);
  const [isRequestExpired, setIsRequestExpired] = useState<boolean>(false);
  const [isConfirmDialogOpen, setIsConfirmDialogOpen] = useState<boolean>(false);

  // Step 3: Pay & Polling State
  const [lastPayAttempt, setLastPayAttempt] = useState<PayAttemptState | null>(null);
  const [payError, setPayError] = useState<{
    title: string;
    message: string;
    correlationId?: string;
  } | null>(null);

  // Step 4: Result state
  const [resultTxId, setResultTxId] = useState<string | null>(null);
  const [resultStatus, setResultStatus] = useState<string>('PENDING');
  const [isMaintenanceActive, setIsMaintenanceActive] = useState<boolean>(false);

  // Customer wallet balance
  const { data: walletSummary, refetch: refetchWallet } = useQuery({
    queryKey: ['walletSummary'],
    queryFn: () => walletApi.getSummary(),
    enabled: isAuthReady,
  });

  const walletBalanceMinor = walletSummary?.balanceMinor ?? 0;

  // Handle Code Lookup
  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);

    const normalized = normalizePaymentCode(paymentCode);
    const validation = validatePaymentCode(normalized);
    if (!validation.valid) {
      setLookupError({
        title: 'Invalid Payment Code',
        message: validation.error || 'Please enter a valid 12-character payment code.',
      });
      return;
    }

    setLookupLoading(true);

    try {
      const data = await customerPaymentRequestApi.lookup(normalized);
      setRequestDetails(data);
      setIsRequestExpired(
        data.status !== 'OPEN' || new Date(data.expiresAt).getTime() <= Date.now()
      );
      setStep('REVIEW');
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr.status === 404 || apiErr.code === 'PAYMENT_REQUEST_NOT_FOUND') {
        setLookupError({
          title: 'Payment Request Not Found',
          message: `No payment request found matching code "${normalized}". Please verify the code with the merchant.`,
          correlationId: apiErr.correlationId,
        });
      } else {
        const friendly = getMerchantErrorMessage(apiErr);
        setLookupError({
          title: friendly.title,
          message: friendly.message,
          correlationId: apiErr.correlationId,
        });
      }
    } finally {
      setLookupLoading(false);
    }
  };

  // Handle Confirm & Execute Payment
  const handleConfirmPay = async () => {
    if (!requestDetails) return;
    setIsConfirmDialogOpen(false);
    setPayError(null);
    setStep('PROCESSING');

    const code = normalizePaymentCode(requestDetails.code);
    const { idempotencyKey } = resolvePayIdempotencyKey(lastPayAttempt, { code });

    try {
      const payResponse = await customerPaymentRequestApi.pay(code, idempotencyKey);
      setResultTxId(payResponse.transactionId);

      // If already non-pending
      if (payResponse.status && payResponse.status !== 'PENDING') {
        setResultStatus(payResponse.status);
        setStep('RESULT');
        refetchWallet();
        return;
      }

      // Otherwise poll transaction until non-PENDING (max 20s, interval 1.5s)
      const pollResult = await pollTransactionStatus(
        (id) => transactionApi.getTransaction(id),
        payResponse.transactionId,
        { intervalMs: 1500, maxWaitMs: 20000 }
      );

      setResultStatus(pollResult.status);
      setStep('RESULT');
      refetchWallet();
    } catch (err) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 503 || apiErr?.code === 'MAINTENANCE_MODE') {
        setIsMaintenanceActive(true);
      }
      const isNetwork = !apiErr.status || apiErr.status === 0 || apiErr.code === 'NETWORK_ERROR';
      setLastPayAttempt({
        params: { code },
        idempotencyKey,
        failedDueToNetwork: isNetwork,
      });

      const friendly = getMerchantErrorMessage(apiErr);
      setPayError({
        title: friendly.title,
        message: friendly.message,
        correlationId: apiErr.correlationId,
      });
      setStep('REVIEW');
    }
  };

  const resetFlow = () => {
    setStep('INPUT_CODE');
    setPaymentCode('');
    setRequestDetails(null);
    setIsRequestExpired(false);
    setLookupError(null);
    setPayError(null);
    setResultTxId(null);
    setResultStatus('PENDING');
    setLastPayAttempt(null);
  };

  const isInsufficientBalance =
    requestDetails !== null && walletBalanceMinor < requestDetails.amountMinor;

  const isRequestExpiredOrNotOpen =
    requestDetails !== null && (requestDetails.status !== 'OPEN' || isRequestExpired);

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in-50">
      {/* Header Banner */}
      <div className="text-center space-y-1 pb-2 border-b border-border/60">
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center justify-center gap-2">
          <QrCode className="h-6 w-6 text-primary" />
          Pay Merchant
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter a 12-character payment code from a merchant to pay directly from your wallet.
        </p>
      </div>

      {/* Step 1: Input Payment Code */}
      {step === 'INPUT_CODE' && (
        <Card className="border-border shadow-subtle">
          <CardHeader>
            <CardTitle className="text-base">Enter Payment Code</CardTitle>
            <CardDescription>
              Type or paste the 12-character code provided on your merchant invoice or checkout screen.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleLookup} className="space-y-4">
              {lookupError && (
                <ErrorCard
                  title={lookupError.title}
                  message={lookupError.message}
                  correlationId={lookupError.correlationId}
                />
              )}

              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Payment Code
                </label>
                <div className="relative">
                  <Input
                    type="text"
                    placeholder="e.g. 7K9P4M2X8J3N"
                    value={paymentCode}
                    onChange={(e) => setPaymentCode(normalizePaymentCode(e.target.value))}
                    maxLength={16}
                    autoFocus
                    className="font-mono text-lg font-bold tracking-widest text-center uppercase h-12"
                    disabled={lookupLoading}
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1 text-center">
                  Unambiguous 12-character code (excludes 0, O, 1, I, L)
                </p>
              </div>

              {/* Wallet Balance Info */}
              <div className="p-3 rounded-xl bg-surface border border-border flex items-center justify-between text-xs">
                <span className="text-muted-foreground flex items-center gap-1.5 font-medium">
                  <Wallet className="h-4 w-4 text-primary" />
                  Your Available Balance:
                </span>
                <span className="font-bold text-foreground tabular-nums">
                  {formatINR(walletBalanceMinor)}
                </span>
              </div>

              <Button
                type="submit"
                className="w-full h-11 text-sm font-semibold"
                disabled={lookupLoading || !paymentCode.trim()}
              >
                {lookupLoading ? (
                  <>
                    <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                    Looking up Request...
                  </>
                ) : (
                  <>
                    Lookup Payment Request
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Review Payment Details */}
      {step === 'REVIEW' && requestDetails && (
        <Card className="border-border shadow-subtle">
          <CardHeader className="border-b border-border/60">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Review Payment</CardTitle>
                <CardDescription>Confirm merchant and amount details before completing payment.</CardDescription>
              </div>
              <Badge
                variant={
                  requestDetails.status === 'OPEN'
                    ? 'pending'
                    : requestDetails.status === 'PAID'
                    ? 'successful'
                    : 'failed'
                }
                statusDot
              >
                {requestDetails.status}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="space-y-6 pt-6">
            {payError && (
              <ErrorCard
                title={payError.title}
                message={payError.message}
                correlationId={payError.correlationId}
              />
            )}

            {isMaintenanceActive && (
              <MaintenanceBanner message="Payments are temporarily paused for maintenance" />
            )}

            {/* Merchant & Amount Hero Box */}
            <div className="p-5 rounded-2xl bg-surface border border-border text-center space-y-2">
              <div className="flex items-center justify-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                <Building2 className="h-4 w-4 text-primary" />
                Merchant: {requestDetails.merchantName}
              </div>
              <div className="text-3xl font-extrabold tabular-nums text-foreground tracking-tight">
                {formatINR(requestDetails.amountMinor)}
              </div>
              <div className="font-mono text-xs text-muted-foreground">
                Code: <span className="text-primary font-bold">{requestDetails.code}</span>
              </div>
            </div>

            {/* Details Breakdown */}
            <div className="space-y-2 divide-y divide-border text-xs">
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground font-medium">Reference / Invoice</span>
                <span className="font-semibold text-foreground">{requestDetails.reference}</span>
              </div>
              {requestDetails.description && (
                <div className="flex justify-between py-2">
                  <span className="text-muted-foreground font-medium">Description</span>
                  <span className="text-foreground max-w-xs text-right break-words">
                    {requestDetails.description}
                  </span>
                </div>
              )}
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground font-medium">Expires At</span>
                <span className="text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {new Date(requestDetails.expiresAt).toLocaleString('en-IN', {
                    dateStyle: 'medium',
                    timeStyle: 'medium',
                  })}
                </span>
              </div>
              <div className="flex justify-between py-2">
                <span className="text-muted-foreground font-medium">Your Wallet Balance</span>
                <span className="font-bold text-foreground tabular-nums">
                  {formatINR(walletBalanceMinor)}
                </span>
              </div>
            </div>

            {/* Insufficient Funds Warning */}
            {isInsufficientBalance && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs space-y-2">
                <div className="flex items-center gap-2 font-semibold">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
                  Insufficient Wallet Balance
                </div>
                <p>
                  You need {formatINR(requestDetails.amountMinor)} to pay this request, but your available balance is {formatINR(walletBalanceMinor)}. Please top-up your wallet first.
                </p>
                <div>
                  <Link to="/app/wallet">
                    <Button size="sm" variant="outline" className="text-xs h-7 border-rose-300 text-rose-700 hover:bg-rose-100">
                      Top-up Wallet Now &rarr;
                    </Button>
                  </Link>
                </div>
              </div>
            )}

            {/* Expired or Not Open Warning */}
            {isRequestExpiredOrNotOpen && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <p>
                  This payment request is currently <strong>{requestDetails.status}</strong> and cannot accept payments.
                </p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={resetFlow}
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" />
                Back
              </Button>
              <Button
                type="button"
                className="flex-1"
                disabled={isInsufficientBalance || isRequestExpiredOrNotOpen || isMaintenanceActive}
                onClick={() => setIsConfirmDialogOpen(true)}
              >
                Pay {formatINR(requestDetails.amountMinor)}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Confirmation Dialog */}
      <Dialog
        open={isConfirmDialogOpen}
        onOpenChange={setIsConfirmDialogOpen}
        title="Confirm Merchant Payment"
        description="Please confirm you wish to transfer funds from your wallet to the merchant."
      >
        {requestDetails && (
          <div className="space-y-4 pt-1">
            <div className="p-4 rounded-xl bg-surface border border-border text-center space-y-1">
              <span className="text-xs uppercase tracking-wider font-semibold text-muted-foreground block">
                Total Deduction
              </span>
              <span className="text-3xl font-extrabold tabular-nums text-foreground block">
                {formatINR(requestDetails.amountMinor)}
              </span>
              <span className="text-xs text-muted-foreground block">
                to {requestDetails.merchantName} ({requestDetails.reference})
              </span>
            </div>

            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-900 text-xs flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
              <p>
                This transaction will be secured by double-entry ledger journals and risk evaluations. Funds will be deducted immediately upon approval.
              </p>
            </div>

            <div className="pt-3 flex justify-end gap-2 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsConfirmDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button onClick={handleConfirmPay} disabled={isMaintenanceActive}>
                Confirm &amp; Pay
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Step 3: Processing & Polling */}
      {step === 'PROCESSING' && (
        <Card className="border-border text-center py-12 px-6 space-y-4">
          <RefreshCw className="h-10 w-10 animate-spin text-primary mx-auto" />
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-foreground">Processing Payment...</h2>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Evaluating transaction risk rules and securing ledger journal entries with the merchant.
            </p>
          </div>
        </Card>
      )}

      {/* Step 4: Result Screen */}
      {step === 'RESULT' && (
        <Card className="border-border text-center p-8 space-y-6">
          {resultStatus === 'SUCCESSFUL' && (
            <>
              <div className="h-16 w-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="h-10 w-10 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                  Payment Successful!
                </h2>
                <p className="text-xs text-muted-foreground">
                  Your payment was approved and credited to the merchant's account.
                </p>
              </div>
              {requestDetails && (
                <div className="p-4 rounded-xl bg-surface border border-border max-w-sm mx-auto text-xs space-y-1.5 text-left">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Amount Paid:</span>
                    <span className="font-bold text-emerald-600 tabular-nums">
                      {formatINR(requestDetails.amountMinor)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Merchant:</span>
                    <span className="font-semibold text-foreground">
                      {requestDetails.merchantName}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Invoice Reference:</span>
                    <span className="text-foreground">{requestDetails.reference}</span>
                  </div>
                  {resultTxId && (
                    <div className="flex justify-between pt-1 border-t border-border">
                      <span className="text-muted-foreground">Transaction ID:</span>
                      <span className="font-mono text-[10px] select-all truncate max-w-[150px]">
                        {resultTxId}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {resultStatus === 'HELD' && (
            <>
              <div className="h-16 w-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="h-10 w-10 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                  Payment Held for Review
                </h2>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Our automated risk detection flagged this payment for manual review. Your funds remain safely reserved in your wallet until an administrator completes review.
                </p>
              </div>
            </>
          )}

          {resultStatus === 'FAILED' && (
            <>
              <div className="h-16 w-16 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
                <XCircle className="h-10 w-10 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                  Payment Failed
                </h2>
                <p className="text-xs text-muted-foreground">
                  The payment could not be processed. No funds were debited from your wallet.
                </p>
              </div>
            </>
          )}

          {resultStatus === 'PENDING' && (
            <>
              <div className="h-16 w-16 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center mx-auto">
                <Clock className="h-10 w-10 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                  Payment Processing
                </h2>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  Your transaction was accepted and is being finalized in the background. Please check your activity statement shortly.
                </p>
              </div>
            </>
          )}

          <div className="flex justify-center gap-3 pt-4">
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/app/activity')}
            >
              View in Activity
            </Button>
            <Button
              size="sm"
              onClick={resetFlow}
            >
              Pay Another Merchant
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
};
