import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { publicApi, ApiError } from '@/api/client';
import { evaluatePassword, PasswordStrength } from '@/lib/passwordRules';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Card, CardContent } from '@/components/ui/Card';
import { Alert, AlertDescription } from '@/components/ui/Alert';
import {
  User,
  Building2,
  Check,
  CheckCircle2,
  Mail,
  ExternalLink,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export const RegisterPage: React.FC = () => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountType, setAccountType] = useState<'CUSTOMER' | 'MERCHANT'>('CUSTOMER');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successData, setSuccessData] = useState<{ email: string; fullName: string } | null>(null);

  const passwordEval = evaluatePassword(password, email);

  const getStrengthColor = (strength: PasswordStrength) => {
    switch (strength) {
      case 'strong':
        return 'bg-emerald-500';
      case 'good':
        return 'bg-primary';
      case 'fair':
        return 'bg-amber-500';
      case 'weak':
      default:
        return 'bg-red-500';
    }
  };

  const getStrengthLabel = (strength: PasswordStrength) => {
    switch (strength) {
      case 'strong':
        return 'Strong';
      case 'good':
        return 'Good';
      case 'fair':
        return 'Fair';
      case 'weak':
      default:
        return 'Weak';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!fullName.trim()) {
      setErrorMessage('Please enter your full name.');
      return;
    }
    if (!email.trim() || !email.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!passwordEval.allSatisfied) {
      setErrorMessage('Password does not satisfy all security requirements.');
      return;
    }

    setIsSubmitting(true);
    const submittedPassword = password;
    // Clear password state from memory immediately
    setPassword('');

    try {
      const response = await publicApi.register({
        fullName: fullName.trim(),
        email: email.trim().toLowerCase(),
        password: submittedPassword,
        accountType,
      });

      setSuccessData({
        email: response.email,
        fullName: response.fullName,
      });
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        switch (err.code) {
          case 'EMAIL_ALREADY_REGISTERED':
            setErrorMessage('An account with this email address already exists. Please sign in or use a different email.');
            break;
          case 'WEAK_PASSWORD':
            setErrorMessage('Password does not satisfy the security policy. Please check the rules below.');
            break;
          case 'INVALID_ACCOUNT_TYPE':
            setErrorMessage('Invalid account type. Please select either Customer or Merchant.');
            break;
          case 'RATE_LIMITED':
            setErrorMessage('Too many registration requests. Please wait a minute before trying again.');
            break;
          case 'IDENTITY_PROVIDER_UNAVAILABLE':
            setErrorMessage('The authentication service is temporarily unavailable. Please try again shortly.');
            break;
          default:
            setErrorMessage(err.message || 'Registration failed. Please check your details and try again.');
        }
      } else {
        setErrorMessage('Unable to connect to the SecurePay server. Please check your connection.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // Success Confirmation Screen
  if (successData) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface px-4 py-12">
        <Card className="w-full max-w-lg shadow-card border-border/80">
          <CardContent className="pt-8 pb-8 px-6 sm:px-8 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 mb-6 border border-emerald-100">
              <Mail className="h-8 w-8" />
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Check your inbox
            </h1>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
              We sent an email verification link to{' '}
              <span className="font-semibold text-foreground">{successData.email}</span>.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Please click the verification link in your email to activate your SecurePay account before signing in.
            </p>

            {/* Development-only Mailpit helper */}
            {import.meta.env.DEV && (
              <div className="mt-6 p-4 rounded-xl bg-surface border border-border/80 text-left">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-primary">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    Local Development Environment
                  </div>
                  <a
                    href="http://localhost:8025"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    Open Mailpit Web UI
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Verification emails are captured locally by Mailpit. Open Mailpit to verify your address with one click.
                </p>
              </div>
            )}

            <div className="mt-8 flex flex-col gap-3">
              <Link to="/login" className="w-full">
                <Button size="lg" className="w-full">
                  Proceed to Sign In
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </Link>
              <Link to="/" className="w-full">
                <Button variant="ghost" className="w-full">
                  Return to Home
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-surface px-4 py-12 relative overflow-hidden">
      {/* Background ambient gradient */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[350px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      {/* Brand Header */}
      <div className="mb-6 text-center relative z-10">
        <Link to="/" className="inline-flex items-center gap-2.5 mb-2 group">
          <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-soft group-hover:scale-105 transition-transform">
            SP
          </div>
          <span className="text-xl font-bold tracking-tight text-foreground">SecurePay</span>
        </Link>
        <p className="text-sm text-muted-foreground">Institutional-grade payment platform test environment</p>
      </div>

      <Card className="w-full max-w-lg shadow-card relative z-10 border-border/80">
        <CardContent className="pt-8 pb-8 px-6 sm:px-8">
          <div className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Create a test account</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Select your role and enter your details to initialize your simulated account.
            </p>
          </div>

          {errorMessage && (
            <Alert variant="destructive" className="mb-6">
              <AlertDescription>{errorMessage}</AlertDescription>
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Account Type Selector Cards */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Account Type
              </label>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setAccountType('CUSTOMER')}
                  className={cn(
                    'flex flex-col items-start p-4 rounded-xl border text-left transition-all relative focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1',
                    accountType === 'CUSTOMER'
                      ? 'border-primary bg-primary-subtle/50 shadow-soft ring-1 ring-primary'
                      : 'border-border bg-card hover:bg-surface text-muted-foreground'
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-2">
                    <div
                      className={cn(
                        'p-2 rounded-lg',
                        accountType === 'CUSTOMER'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-surface text-muted-foreground'
                      )}
                    >
                      <User className="h-4 w-4" />
                    </div>
                    {accountType === 'CUSTOMER' && (
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                    )}
                  </div>
                  <span className="text-sm font-semibold text-foreground">Customer</span>
                  <span className="text-xs text-muted-foreground mt-0.5">
                    Personal wallet, P2P transfers & top-up
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAccountType('MERCHANT')}
                  className={cn(
                    'flex flex-col items-start p-4 rounded-xl border text-left transition-all relative focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-1',
                    accountType === 'MERCHANT'
                      ? 'border-primary bg-primary-subtle/50 shadow-soft ring-1 ring-primary'
                      : 'border-border bg-card hover:bg-surface text-muted-foreground'
                  )}
                >
                  <div className="flex items-center justify-between w-full mb-2">
                    <div
                      className={cn(
                        'p-2 rounded-lg',
                        accountType === 'MERCHANT'
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-surface text-muted-foreground'
                      )}
                    >
                      <Building2 className="h-4 w-4" />
                    </div>
                    {accountType === 'MERCHANT' && (
                      <CheckCircle2 className="h-4 w-4 text-primary" />
                    )}
                  </div>
                  <span className="text-sm font-semibold text-foreground">Merchant</span>
                  <span className="text-xs text-muted-foreground mt-0.5">
                    Payment collection, API keys & settlements
                  </span>
                </button>
              </div>
            </div>

            {/* Full Name */}
            <Input
              label="Full Name"
              type="text"
              placeholder="e.g. Maya Sharma"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
              autoComplete="name"
            />

            {/* Email */}
            <Input
              label="Email Address"
              type="email"
              placeholder="e.g. maya@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />

            {/* Password */}
            <div className="space-y-2">
              <Input
                label="Password"
                type="password"
                placeholder="Create a strong password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
              />

              {/* Password Strength Indicator */}
              {password.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">Password Strength</span>
                    <span
                      className={cn(
                        'font-semibold capitalize',
                        passwordEval.strength === 'strong' && 'text-emerald-600',
                        passwordEval.strength === 'good' && 'text-primary',
                        passwordEval.strength === 'fair' && 'text-amber-600',
                        passwordEval.strength === 'weak' && 'text-red-600'
                      )}
                    >
                      {getStrengthLabel(passwordEval.strength)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-surface-subtle rounded-full overflow-hidden">
                    <div
                      className={cn(
                        'h-full transition-all duration-300 rounded-full',
                        getStrengthColor(passwordEval.strength)
                      )}
                      style={{ width: `${passwordEval.strengthPercent}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Password Rule Checklist */}
              <div className="rounded-xl border border-border/80 bg-surface/50 p-3.5 space-y-2 mt-2">
                <span className="block text-xs font-semibold text-foreground">
                  Security Requirements
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  {passwordEval.rules.map((rule) => (
                    <div
                      key={rule.id}
                      className={cn(
                        'flex items-center gap-1.5 transition-colors',
                        rule.satisfied ? 'text-emerald-700 font-medium' : 'text-muted-foreground'
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-3.5 w-3.5 items-center justify-center rounded-full text-[9px]',
                          rule.satisfied
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-muted text-muted-foreground'
                        )}
                      >
                        {rule.satisfied ? <Check className="h-2.5 w-2.5 stroke-[3]" /> : '•'}
                      </div>
                      <span>{rule.label}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <Button
              type="submit"
              size="lg"
              className="w-full text-base font-semibold"
              isLoading={isSubmitting}
              disabled={isSubmitting || !passwordEval.allSatisfied}
            >
              Register {accountType === 'CUSTOMER' ? 'Customer' : 'Merchant'} Account
            </Button>
          </form>

          <div className="mt-6 text-center text-xs text-muted-foreground">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-primary hover:underline">
              Sign in
            </Link>
          </div>

          <div className="mt-6 pt-5 border-t border-border/60 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Passwords are never logged or stored in plain text.</span>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
