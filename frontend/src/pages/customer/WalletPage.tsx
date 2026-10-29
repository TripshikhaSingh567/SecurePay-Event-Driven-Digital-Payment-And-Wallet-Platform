import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { walletApi, TopupInitResponse, ApiError } from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/Alert';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { useToast } from '@/components/ui/Toast';
import { MaintenanceBanner } from '@/components/common/MaintenanceBanner';
import { formatINR } from '@/lib/money';
import {
  Wallet,
  PlusCircle,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  Info,
  RefreshCw,
} from 'lucide-react';

interface RazorpayInstance {
  open: () => void;
  on: (event: string, callback: (resp: { error?: { description?: string } }) => void) => void;
}

interface RazorpayConstructor {
  new (options: Record<string, unknown>): RazorpayInstance;
}

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

const QUICK_AMOUNTS = [500, 1000, 2000, 5000];

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export const WalletPage: React.FC = () => {
  const { profile, loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [rupees, setRupees] = useState<string>('1000');
  const [formError, setFormError] = useState<string | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<
    'idle' | 'initializing' | 'awaiting_payment' | 'verifying' | 'success' | 'failed' | 'pending_confirmation'
  >('idle');
  const [lastPaymentId, setLastPaymentId] = useState<string | null>(null);
  const [isMaintenanceActive, setIsMaintenanceActive] = useState<boolean>(false);

  // Fetch live wallet balance
  const {
    data: wallet,
    isLoading: isWalletLoading,
    isError: isWalletError,
    error: walletError,
    refetch: refetchWallet,
  } = useQuery({
    queryKey: ['wallet'],
    queryFn: () => walletApi.getWallet(),
    enabled: isAuthReady,
    retry: 2,
  });

  // Fetch wallet summary
  const {
    data: summary,
    isError: isSummaryError,
    error: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: ['walletSummary'],
    queryFn: () => walletApi.getSummary(),
    enabled: isAuthReady,
    retry: 2,
  });

  const numericRupees = Number(rupees);
  const amountMinor = Math.round((numericRupees || 0) * 100);

  const handleQuickSelect = (amt: number) => {
    setRupees(amt.toString());
    setFormError(null);
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/[^0-9]/g, '');
    setRupees(val);
    setFormError(null);
  };

  const initMutation = useMutation({
    mutationFn: async () => {
      if (!numericRupees || numericRupees < 10) {
        throw new Error('Minimum top-up amount is ₹10 (1,000 paise)');
      }
      if (numericRupees > 50000) {
        throw new Error('Maximum top-up amount is ₹50,000 (5,000,000 paise)');
      }

      const isLoaded = await loadRazorpayScript();
      if (!isLoaded) {
        throw new Error('Unable to load payment gateway checkout. Please check your internet connection.');
      }

      const idempotencyKey = crypto.randomUUID();
      return walletApi.initTopup(amountMinor, idempotencyKey);
    },
    onSuccess: (data: TopupInitResponse) => {
      setPaymentStatus('awaiting_payment');
      openRazorpayCheckout(data);
    },
    onError: (err: unknown) => {
      const apiErr = err as ApiError;
      if (apiErr?.status === 503 || apiErr?.code === 'MAINTENANCE_MODE') {
        setIsMaintenanceActive(true);
      }
      const msg = err instanceof Error ? err.message : 'Could not initiate payment.';
      setPaymentStatus('failed');
      setFormError(msg);
      showToast({
        variant: 'destructive',
        title: 'Top-up Failed',
        description: msg,
      });
    },
  });

  const openRazorpayCheckout = (orderData: TopupInitResponse) => {
    if (!window.Razorpay) {
      setFormError('Razorpay script not ready');
      setPaymentStatus('failed');
      return;
    }

    const options: Record<string, unknown> = {
      key: orderData.razorpayKeyId,
      amount: orderData.amountMinor,
      currency: orderData.currency,
      name: 'SecurePay (Test Mode)',
      description: 'Wallet Balance Top-up',
      order_id: orderData.razorpayOrderId,
      prefill: {
        name: profile?.fullName || '',
        email: profile?.email || '',
      },
      theme: {
        color: '#5B5BD6',
      },
      handler: async function (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) {
        setPaymentStatus('verifying');
        setLastPaymentId(response.razorpay_payment_id);
        try {
          const verifyResult = await walletApi.verifyTopup(orderData.transactionId, {
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature,
          });

          if (verifyResult.status === 'SUCCESSFUL') {
            setPaymentStatus('success');
            queryClient.invalidateQueries({ queryKey: ['wallet'] });
            queryClient.invalidateQueries({ queryKey: ['walletSummary'] });
            queryClient.invalidateQueries({ queryKey: ['transactions'] });
            showToast({
              variant: 'success',
              title: 'Top-up Completed',
              description: `Successfully credited ${formatINR(orderData.amountMinor)} to your wallet.`,
            });
          } else {
            setPaymentStatus('pending_confirmation');
          }
        } catch (err: unknown) {
          const msg = err instanceof Error ? err.message : 'Signature verification failed.';
          setPaymentStatus('failed');
          setFormError(msg);
          showToast({
            variant: 'destructive',
            title: 'Verification Failed',
            description: msg,
          });
        }
      },
      modal: {
        ondismiss: function () {
          setPaymentStatus((prev) => (prev === 'awaiting_payment' ? 'idle' : prev));
        },
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', function (resp: { error?: { description?: string } }) {
      const msg = resp.error?.description || 'Payment was declined or cancelled.';
      setPaymentStatus('failed');
      setFormError(msg);
      showToast({
        variant: 'destructive',
        title: 'Payment Failed',
        description: msg,
      });
    });
    rzp.open();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setPaymentStatus('initializing');
    initMutation.mutate();
  };

  const handleReset = () => {
    setPaymentStatus('idle');
    setFormError(null);
    setLastPaymentId(null);
  };

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Wallet &amp; Funds Top-up
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            View live ledger balance and load funds securely via Razorpay test mode.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="font-mono text-xs">
            Test Mode Active
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              refetchWallet();
              refetchSummary();
            }}
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Wallet Balances & Metrics */}
        <div className="space-y-6 lg:col-span-1">
          {isWalletError && (
            <ErrorCard
              title="Failed to load balance"
              message={(walletError as ApiError)?.message || 'Unable to retrieve wallet balance.'}
              correlationId={(walletError as ApiError)?.correlationId}
              onRetry={() => refetchWallet()}
            />
          )}
          {isSummaryError && !isWalletError && (
            <ErrorCard
              title="Failed to load summary"
              message={(summaryError as ApiError)?.message || 'Unable to retrieve wallet summary metrics.'}
              correlationId={(summaryError as ApiError)?.correlationId}
              onRetry={() => refetchSummary()}
            />
          )}

          {/* Main Balance Card */}
          <Card className="border-border/80 bg-gradient-to-br from-card to-surface shadow-sm">
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Available Balance</span>
                <Wallet className="h-4 w-4 text-primary" />
              </div>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
                {isWalletLoading ? '...' : formatINR(wallet?.balanceMinor ?? 0)}
              </div>
              <p className="text-xs text-muted-foreground mt-1">
                {(wallet?.balanceMinor ?? 0).toLocaleString()} minor units (paise)
              </p>

              <div className="mt-6 pt-4 border-t border-border/60 space-y-2 text-xs">
                <div className="flex justify-between items-center text-muted-foreground">
                  <span>Currency</span>
                  <span className="font-mono font-semibold text-foreground">INR</span>
                </div>
                <div className="flex justify-between items-center text-muted-foreground">
                  <span>Ledger Status</span>
                  <span className="font-medium text-emerald-600 flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5" /> In Sync
                  </span>
                </div>
                <div className="flex justify-between items-center text-muted-foreground">
                  <span>Pending Top-ups</span>
                  <span className="font-semibold text-foreground">
                    {summary?.pendingTopupsCount ?? 0}
                  </span>
                </div>
                <div className="flex justify-between items-center text-muted-foreground">
                  <span>Lifetime Top-ups</span>
                  <span className="font-semibold text-foreground">
                    {formatINR(summary?.totalTopupsMinor ?? 0)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Test Mode Info Banner */}
          <Card className="border-border bg-surface text-xs text-muted-foreground p-4 space-y-2">
            <div className="flex items-center gap-1.5 text-foreground font-semibold">
              <Info className="h-4 w-4 text-primary" />
              Razorpay Simulation Mode
            </div>
            <p>
              This environment runs against Razorpay test mode. No real money or bank accounts are debited.
            </p>
            <div className="pt-2 border-t border-border text-[11px]">
              Simulated gateway test cards and mock UPI handles only.
            </div>
          </Card>
        </div>

        {/* Right Column: Top-up Form / Payment State */}
        <div className="lg:col-span-2">
          <Card className="border-border">
            <CardHeader>
              <CardTitle className="text-lg">Add Money to Wallet</CardTitle>
              <CardDescription>
                Select or enter an amount in INR. Server-side HMAC signature verification is enforced.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {paymentStatus === 'success' ? (
                <div className="py-8 text-center space-y-4 animate-in fade-in-50">
                  <div className="h-16 w-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h3 className="text-xl font-bold text-foreground">Payment Successful!</h3>
                  <p className="text-sm text-muted-foreground max-w-md mx-auto">
                    Your wallet balance has been credited with{' '}
                    <span className="font-semibold text-foreground">{formatINR(amountMinor)}</span>.
                    The transaction journal has been committed to the double-entry ledger.
                  </p>
                  {lastPaymentId && (
                    <div className="inline-block px-3 py-1 bg-surface border border-border rounded-lg text-xs font-mono text-muted-foreground">
                      Payment ID: {lastPaymentId}
                    </div>
                  )}
                  <div className="pt-4">
                    <Button onClick={handleReset} variant="outline" size="sm">
                      Make Another Top-up
                    </Button>
                  </div>
                </div>
              ) : paymentStatus === 'verifying' ? (
                <div className="py-12 text-center space-y-4 animate-in fade-in-50">
                  <Loader2 className="h-10 w-10 text-primary animate-spin mx-auto" />
                  <h3 className="text-lg font-semibold text-foreground">
                    Verifying Payment Signature...
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                    Sending cryptographic signature to backend for constant-time HMAC-SHA256 verification and ledger journal posting.
                  </p>
                </div>
              ) : paymentStatus === 'pending_confirmation' ? (
                <div className="py-8 text-center space-y-4">
                  <div className="h-14 w-14 bg-amber-50 text-amber-600 rounded-full flex items-center justify-center mx-auto">
                    <RefreshCw className="h-7 w-7 animate-spin" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">
                    Verification In Progress
                  </h3>
                  <p className="text-sm text-muted-foreground max-w-sm mx-auto">
                    Your payment was received and will be finalized momentarily by the reconciliation job.
                  </p>
                  <Button onClick={handleReset} variant="outline" size="sm">
                    Back to Top-up
                  </Button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-6">
                  {isMaintenanceActive && (
                    <MaintenanceBanner message="Payments are temporarily paused for maintenance" />
                  )}
                  {formError && (
                    <Alert variant="destructive">
                      <AlertTitle>Payment Notice</AlertTitle>
                      <AlertDescription>{formError}</AlertDescription>
                    </Alert>
                  )}

                  {/* Amount Input */}
                  <div className="space-y-2">
                    <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Amount to Add (₹)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-lg">
                        ₹
                      </span>
                      <Input
                        type="text"
                        value={rupees}
                        onChange={handleAmountChange}
                        placeholder="1,000"
                        className="pl-8 text-xl font-bold tabular-nums"
                        disabled={paymentStatus === 'initializing' || paymentStatus === 'awaiting_payment'}
                        required
                      />
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground px-1">
                      <span>Min: ₹10 (1,000 paise)</span>
                      <span>Max: ₹50,000 (5,000,000 paise)</span>
                    </div>
                  </div>

                  {/* Quick Chips */}
                  <div className="space-y-2">
                    <label className="text-xs font-medium text-muted-foreground">Quick Select</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {QUICK_AMOUNTS.map((amt) => {
                        const isSelected = numericRupees === amt;
                        return (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => handleQuickSelect(amt)}
                            className={`py-2 px-3 rounded-lg text-sm font-semibold border transition-all ${
                              isSelected
                                ? 'bg-primary text-white border-primary shadow-sm'
                                : 'bg-surface hover:bg-surface-hover text-foreground border-border'
                            }`}
                          >
                            + ₹{amt.toLocaleString('en-IN')}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Summary Box */}
                  <div className="p-4 rounded-xl bg-surface border border-border space-y-2 text-xs">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Top-up Amount</span>
                      <span className="font-semibold text-foreground">
                        {numericRupees ? `₹${numericRupees.toLocaleString('en-IN')}` : '₹0'}
                      </span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Minor Units (Stored in Database)</span>
                      <span className="font-mono text-foreground">{amountMinor.toLocaleString()} paise</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground">
                      <span>Processing Fee</span>
                      <span className="text-emerald-600 font-medium">₹0.00 (Free in test mode)</span>
                    </div>
                    <div className="pt-2 border-t border-border flex justify-between text-sm font-bold text-foreground">
                      <span>Total Payable</span>
                      <span className="text-primary tabular-nums">
                        {numericRupees ? `₹${numericRupees.toLocaleString('en-IN')}` : '₹0'}
                      </span>
                    </div>
                  </div>

                  {/* Submit Button */}
                  <Button
                    type="submit"
                    className="w-full text-sm font-semibold py-2.5"
                    disabled={
                      !numericRupees ||
                      numericRupees < 10 ||
                      numericRupees > 50000 ||
                      paymentStatus === 'initializing' ||
                      paymentStatus === 'awaiting_payment' || isMaintenanceActive
                    }
                  >
                    {paymentStatus === 'initializing' ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Initiating Razorpay Order...
                      </>
                    ) : (
                      <>
                        <PlusCircle className="mr-2 h-4 w-4" />
                        Proceed to Pay ₹{(numericRupees || 0).toLocaleString('en-IN')}
                      </>
                    )}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
