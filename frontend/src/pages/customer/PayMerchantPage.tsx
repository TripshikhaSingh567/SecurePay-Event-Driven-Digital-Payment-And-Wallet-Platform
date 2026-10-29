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
import { DISCLOSURE } from '@/lib/brand';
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
      const details = await customerPaymentRequestApi.lookup(normalized);
      setRequestDetails(details);

      // Check if expired
      const expired = new Date(details.expiresAt).getTime() <= Date.now();
      setIsRequestExpired(expired);

      setStep('REVIEW');
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      if (apiErr.status === 404 || apiErr.code === 'PAYMENT_REQUEST_NOT_FOUND') {
        setLookupError({
          title: 'Payment Code Not Found',
          message: 'The payment code you entered could not be found. Please verify the code with the business.',
          correlationId: apiErr.correlationId,
        });
      } else {
        const mapped = getMerchantErrorMessage(apiErr);
        setLookupError({
          title: mapped.title,
          message: mapped.message,
          correlationId: apiErr.correlationId,
        });
      }
    } finally {
      setLookupLoading(false);
    }
  };

  // Handle Initiating Payment
  const handleConfirmPay = async () => {
    if (!requestDetails) return;

    setIsConfirmDialogOpen(false);
    setPayError(null);
    setStep('PROCESSING');

    // Deterministically generate or reuse Idempotency-Key
    const { idempotencyKey } = resolvePayIdempotencyKey(lastPayAttempt, requestDetails.id);

    try {
      const payResponse = await customerPaymentRequestApi.pay(
        requestDetails.code,
        idempotencyKey
      );

      setResultTxId(payResponse.transactionId);

      // Poll transaction status
      const pollResult = await pollTransactionStatus(
        (id) => transactionApi.getTransaction(id),
        payResponse.transactionId,
        { intervalMs: 1500, maxWaitMs: 20000 }
      );

      setResultStatus(pollResult.status);
      refetchWallet();
      setStep('RESULT');
    } catch (err: unknown) {
      const apiErr = err as ApiError;
      const isNetwork = apiErr?.code === 'NETWORK_ERROR' || apiErr?.status === 0;

      if (apiErr?.status === 503 || apiErr?.code === 'MAINTENANCE_MODE') {
        setIsMaintenanceActive(true);
      }

      // Record attempt for idempotency retry
      setLastPayAttempt({
        paymentRequestId: requestDetails.id,
        idempotencyKey,
        failedDueToNetwork: isNetwork,
      });

      const mapped = getMerchantErrorMessage(apiErr);
      setPayError({
        title: mapped.title,
        message: mapped.message,
        correlationId: apiErr.correlationId,
      });
      setStep('REVIEW');
    }
  };

  const handleReset = () => {
    setPaymentCode('');
    setRequestDetails(null);
    setLookupError(null);
    setPayError(null);
    setResultTxId(null);
    setResultStatus('PENDING');
    setStep('INPUT_CODE');
  };

  const hasInsufficientBalance =
    requestDetails !== null && walletBalanceMinor < requestDetails.amountMinor;

  const isPayDisabled =
    isMaintenanceActive ||
    hasInsufficientBalance ||
    (requestDetails !== null && (requestDetails.status !== 'OPEN' || isRequestExpired));

  return (
    <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in-50">
      {/* Header Banner */}
      <div className="text-center space-y-1 pb-2 border-b border-border/60">
        <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center justify-center gap-2">
          <QrCode className="h-6 w-6 text-primary" />
          Pay a business
        </h1>
        <p className="text-sm text-muted-foreground">
          Enter the payment code you received
        </p>
      </div>

      {/* Step 1: Input Payment Code */}
      {step === 'INPUT_CODE' && (
        <Card className="border-border shadow-subtle">
          <CardHeader>
            <CardTitle className="text-base">Enter payment code</CardTitle>
            <CardDescription>
              Enter the code provided by the business to pay directly from your wallet.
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
                  />
                </div>
                <p className="text-[11px] text-muted-foreground mt-1.5 text-center">
                  12 alphanumeric characters
                </p>
              </div>

              <div className="pt-2 flex justify-end">
                <Button
                  type="submit"
                  disabled={lookupLoading || !paymentCode.trim()}
                  className="w-full sm:w-auto"
                >
                  {lookupLoading ? (
                    <>
                      <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                      Looking up code...
                    </>
                  ) : (
                    <>
                      Continue
                      <ArrowRight className="ml-2 h-4 w-4" />
                    </>
                  )}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Step 2: Review Payment Request */}
      {step === 'REVIEW' && requestDetails && (
        <Card className="border-border shadow-subtle">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base">Review Payment</CardTitle>
              <CardDescription>
                Confirm business and amount before authorizing.
              </CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setStep('INPUT_CODE')}>
              <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
              Change Code
            </Button>
          </CardHeader>
          <CardContent className="space-y-5">
            {isMaintenanceActive && (
              <MaintenanceBanner message="Payments are temporarily paused for maintenance" />
            )}

            {payError && (
              <ErrorCard
                title={payError.title}
                message={payError.message}
                correlationId={payError.correlationId}
              />
            )}

            {/* Request Summary Box */}
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-medium">Business</span>
                <span className="font-semibold text-foreground flex items-center gap-1.5 text-sm">
                  <Building2 className="h-4 w-4 text-primary" />
                  {requestDetails.merchantName}
                </span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-medium">Reference</span>
                <span className="font-medium text-foreground text-xs">{requestDetails.reference}</span>
              </div>

              <div className="flex items-center justify-between">
                <span className="text-xs text-muted-foreground font-medium">Payment Code</span>
                <span className="font-mono text-xs font-bold text-foreground">
                  {requestDetails.code}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border/60">
                <span className="text-xs text-muted-foreground font-medium">Expires At</span>
                <span
                  className={`text-xs font-medium flex items-center gap-1 ${
                    isRequestExpired ? 'text-destructive font-semibold' : 'text-muted-foreground'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  {new Date(requestDetails.expiresAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                  {isRequestExpired && ' (Expired)'}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <span className="text-xs font-bold text-foreground">Amount to Pay</span>
                <span className="text-2xl font-extrabold text-foreground tabular-nums">
                  {formatINR(requestDetails.amountMinor)}
                </span>
              </div>
            </div>

            {/* Customer Balance Check */}
            <div className="p-3 rounded-xl border border-border flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-primary" />
                <span className="text-muted-foreground">Available balance:</span>
                <span className="font-bold text-foreground tabular-nums">
                  {formatINR(walletBalanceMinor)}
                </span>
              </div>
              {hasInsufficientBalance && (
                <span className="text-destructive font-semibold flex items-center gap-1">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Insufficient balance
                </span>
              )}
            </div>

            {/* Status Checks Warning */}
            {requestDetails.status === 'PAID' && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                This payment request has already been paid.
              </div>
            )}

            {isRequestExpired && requestDetails.status === 'OPEN' && (
              <div className="p-3 rounded-xl bg-destructive-subtle/30 border border-destructive/20 text-xs text-destructive flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                This payment request has expired. Please ask the business for a new code.
              </div>
            )}

            {/* Pay Button */}
            <div className="flex justify-between items-center pt-2">
              <Button variant="outline" onClick={() => setStep('INPUT_CODE')}>
                Cancel
              </Button>
              <Button
                disabled={isPayDisabled}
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
        title="Confirm payment"
        description="Please confirm that you want to send this payment."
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

            <p className="text-xs text-muted-foreground text-center">
              {DISCLOSURE}
            </p>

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
            <h2 className="text-lg font-bold text-foreground">Processing payment...</h2>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto">
              Please wait while your payment is confirmed.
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
                  Payment successful
                </h2>
                <p className="text-xs text-muted-foreground">
                  Your payment was approved and sent to the business.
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
                    <span className="text-muted-foreground">Business:</span>
                    <span className="font-semibold text-foreground">{requestDetails.merchantName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Reference:</span>
                    <span className="text-foreground">{requestDetails.reference}</span>
                  </div>
                  {resultTxId && (
                    <div className="flex justify-between pt-1 border-t border-border/60">
                      <span className="text-muted-foreground">Reference ID:</span>
                      <span className="font-mono text-foreground text-[11px] select-all">
                        {resultTxId.slice(0, 8)}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {resultStatus === 'HELD' && (
            <>
              <div className="h-16 w-16 rounded-full bg-orange-100 text-orange-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="h-10 w-10 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                  Held for review
                </h2>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Held for a quick security review. Your money is safe and an administrator will review this payment.
                </p>
              </div>
            </>
          )}

          {(resultStatus === 'FAILED' || resultStatus === 'REVERSED') && (
            <>
              <div className="h-16 w-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <XCircle className="h-10 w-10 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                  {resultStatus === 'REVERSED' ? 'Returned to you' : 'Payment failed'}
                </h2>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  {resultStatus === 'REVERSED'
                    ? 'The payment could not be completed and the funds were returned to your wallet.'
                    : 'The payment could not be completed.'}
                </p>
              </div>
            </>
          )}

          {resultStatus === 'PENDING' && (
            <>
              <div className="h-16 w-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto">
                <Clock className="h-10 w-10 stroke-[2.5]" />
              </div>
              <div className="space-y-1">
                <h2 className="text-2xl font-extrabold tracking-tight text-foreground">
                  Payment pending
                </h2>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                  Your payment is still being processed. Please check Activity for updates.
                </p>
              </div>
            </>
          )}

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
            <Button variant="outline" onClick={handleReset} className="w-full sm:w-auto">
              Pay Another Business
            </Button>
            <Link to="/app/activity" className="w-full sm:w-auto">
              <Button className="w-full">
                View Activity
              </Button>
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
};

export default PayMerchantPage;
