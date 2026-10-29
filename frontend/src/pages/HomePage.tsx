import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { formatINR } from '@/lib/money';
import { DISCLOSURE } from '@/lib/brand';
import { Logo } from '@/components/brand/Logo';
import {
  ArrowRight,
  Shield,
  Lock,
  Building2,
  FileText,
  CheckCircle2,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
  Zap,
  Users,
  RotateCcw,
} from 'lucide-react';

export const HomePage: React.FC = () => {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col selection:bg-primary-subtle selection:text-primary">
      {/* Navigation Header */}
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border/60">
        <div className="container mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <Logo size={32} showWordmark={true} />
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
            <a href="#for-customers" className="hover:text-foreground transition-colors">
              For customers
            </a>
            <a href="#for-businesses" className="hover:text-foreground transition-colors">
              For businesses
            </a>
            <a href="#security" className="hover:text-foreground transition-colors">
              Security
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm" className="font-semibold">
                Sign in
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm" className="font-semibold shadow-soft">
                Create account
              </Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-16 pb-20 md:pt-24 md:pb-32 overflow-hidden">
        {/* Ambient subtle gradient glow */}
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[1000px] h-[450px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />

        <div className="container mx-auto px-4 sm:px-6 relative z-10">
          <div className="max-w-3xl mx-auto text-center">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-primary-subtle border border-primary/20 text-primary mb-6 animate-in fade-in-50">
              <span className="h-1.5 w-1.5 rounded-full bg-primary" />
              Simple, secure digital payments
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-foreground leading-[1.15]">
              Your money, simple and safe.
            </h1>

            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Add money to your wallet, send it to people you trust and pay businesses in seconds. Businesses can accept payments and manage refunds, all in one place.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
              <Link to="/register" className="w-full sm:w-auto">
                <Button size="lg" className="w-full text-base font-semibold shadow-card group">
                  Create free account
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
              <Link to="/login" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full text-base font-semibold">
                  Sign in
                </Button>
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-6 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Add money in a few taps</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Every payment is checked for your safety</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>A clear record of all your activity</span>
              </div>
            </div>
          </div>

          {/* Product Preview Card */}
          <div className="mt-16 max-w-4xl mx-auto">
            <div className="rounded-2xl border border-border/80 bg-card shadow-elevated overflow-hidden">
              {/* Preview banner header */}
              <div className="bg-surface border-b border-border px-4 py-2.5 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <div className="flex gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-border" />
                    <span className="h-2.5 w-2.5 rounded-full bg-border" />
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-primary-subtle text-primary border border-primary/20">
                  Sample view
                </span>
              </div>

              {/* Preview Card Body */}
              <div className="p-6 sm:p-8 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Primary Balance Widget */}
                  <div className="md:col-span-2 p-6 rounded-xl bg-surface border border-border">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <span>Available balance</span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-foreground">
                        {formatINR(2485000)}
                      </span>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <Button size="sm" className="font-semibold text-xs">
                        + Add money
                      </Button>
                      <Button size="sm" variant="outline" className="text-xs font-semibold">
                        Send money
                      </Button>
                      <Button size="sm" variant="ghost" className="text-xs font-medium text-muted-foreground">
                        Activity
                      </Button>
                    </div>
                  </div>

                  {/* Summary Metric Widget */}
                  <div className="p-6 rounded-xl bg-surface border border-border flex flex-col justify-between">
                    <div>
                      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        30-Day Activity
                      </span>
                      <div className="mt-3 text-2xl font-bold tabular-nums text-foreground">
                        {formatINR(1850000)}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-xs text-emerald-600 font-medium">
                        <TrendingUp className="h-3.5 w-3.5" />
                        <span>All payments balanced</span>
                      </div>
                    </div>
                    <div className="pt-4 border-t border-border/60 text-xs text-muted-foreground">
                      Status: <Badge variant="successful" statusDot>Active account</Badge>
                    </div>
                  </div>
                </div>

                {/* Recent Activity List */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    <span>Recent activity</span>
                    <span>Status & Amount</span>
                  </div>

                  <div className="space-y-2">
                    <div className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                          <ArrowDownLeft className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Wallet Top-Up</p>
                          <p className="text-xs text-muted-foreground">Confirmed</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-emerald-600 tabular-nums">+{formatINR(500000)}</p>
                        <Badge variant="successful">Successful</Badge>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center">
                          <ArrowUpRight className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Money sent to Maya</p>
                          <p className="text-xs text-muted-foreground">Confirmed</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-foreground tabular-nums">-{formatINR(125000)}</p>
                        <Badge variant="successful">Successful</Badge>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                          <ArrowDownLeft className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Payment to Coffee House</p>
                          <p className="text-xs text-muted-foreground">Held for a quick security review</p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-bold text-amber-600 tabular-nums">{formatINR(350000)}</p>
                        <Badge variant="pending">Pending</Badge>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Features Section */}
      <section id="for-customers" className="py-20 bg-surface border-y border-border/80">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <Badge variant="secondary" className="mb-3">
              For customers
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Everything you need to manage your money.
            </h2>
            <p className="mt-3 text-base text-muted-foreground leading-relaxed">
              A simple wallet for everyday payments.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <Zap className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Add money easily</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Top up your wallet with UPI or a card in a few taps. Your balance updates as soon as the payment is confirmed.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <Users className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Send money to people you trust</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Save your recipients and send money in seconds. Unusual transfers are held for a quick security review.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">A clear record</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  See every top-up, payment and refund in one place, with the status of each.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Merchant Features Section */}
      <section id="for-businesses" className="py-20 bg-background">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <Badge variant="secondary" className="mb-3">
              For businesses
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Get paid, the simple way.
            </h2>
            <p className="mt-3 text-base text-muted-foreground leading-relaxed">
              Create a payment request, share its code and your customer pays from their wallet.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <Building2 className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Payment requests</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Set an amount and a reference, get a short code and share it. Requests expire automatically.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Refunds with confidence</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Refund all or part of a payment. You can never refund more than the customer paid.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Know your revenue</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  See what you collected, what you refunded and what you kept, month by month.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Security Section */}
      <section id="security" className="py-20 bg-surface border-y border-border/80">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <Badge variant="secondary" className="mb-3">
              Security
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Your account stays protected.
            </h2>
            <p className="mt-3 text-base text-muted-foreground leading-relaxed">
              We protect your account and transactions with multiple layers of security.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <Lock className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">Two-step sign-in</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Sign in with your password and a code from your authenticator app.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <Shield className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">Checked before money moves</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Every payment is checked, and unusual ones wait for a human review.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <CheckCircle2 className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">No double charges</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                If you tap twice or your connection drops, you are never charged twice.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <FileText className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">Complete history</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Important actions on your account are recorded so nothing goes unnoticed.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Call to Action Section */}
      <section className="py-16 bg-background">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="rounded-2xl border border-border bg-surface/50 p-8 sm:p-12 text-center max-w-3xl mx-auto space-y-4">
            <h3 className="text-2xl sm:text-3xl font-bold text-foreground">
              Ready to get started?
            </h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto">
              Create your account in minutes and start managing your payments.
            </p>
            <div className="pt-2">
              <Link to="/register">
                <Button size="lg" className="font-semibold shadow-soft">
                  Create free account
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-surface py-12 text-xs text-muted-foreground">
        <div className="container mx-auto px-4 sm:px-6 space-y-6">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
            <Logo size={24} showWordmark={true} />
            <div className="flex items-center gap-6">
              <a href="#for-customers" className="hover:text-foreground transition-colors">
                For customers
              </a>
              <a href="#for-businesses" className="hover:text-foreground transition-colors">
                For businesses
              </a>
              <a href="#security" className="hover:text-foreground transition-colors">
                Security
              </a>
              <Link to="/login" className="hover:text-foreground transition-colors">
                Sign in
              </Link>
            </div>
          </div>
          <div className="border-t border-border/60 pt-4 flex flex-col sm:flex-row items-center justify-between gap-2">
            <p className="text-muted-foreground text-center sm:text-left">
              {DISCLOSURE}
            </p>
            <p className="shrink-0 text-center sm:text-right">
              &copy; 2026 SecurePay
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
};
