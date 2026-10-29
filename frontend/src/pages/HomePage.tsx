import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent } from '@/components/ui/Card';
import { formatINR } from '@/lib/money';
import {
  ArrowRight,
  Shield,
  Layers,
  Zap,
  Lock,
  Building2,
  FileText,

  Database,
  GitBranch,
  Activity,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  ArrowDownLeft,
  ArrowUpRight,
} from 'lucide-react';

export const HomePage: React.FC = () => {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col selection:bg-primary-subtle selection:text-primary">
      {/* Top Academic & Test-Mode Notice Bar */}
      <div className="bg-surface-subtle border-b border-border/80 px-4 py-2 text-center text-xs text-muted-foreground font-medium">
        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground mr-1">
          <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
          Test-Mode Demonstration Platform:
        </span>
        No real money or banking partnerships. All balances are simulated minor currency units (paise).
      </div>

      {/* Navigation Header */}
      <header className="sticky top-0 z-40 bg-background/80 backdrop-blur-md border-b border-border/60">
        <div className="container mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-soft group-hover:scale-105 transition-transform">
              SP
            </div>
            <span className="text-lg font-bold tracking-tight text-foreground">SecurePay</span>
            <span className="hidden sm:inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-surface border border-border text-muted-foreground">
              v0.1.0 • Test Mode
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-muted-foreground">
            <a href="#customer-features" className="hover:text-foreground transition-colors">
              Customer Wallet
            </a>
            <a href="#merchant-features" className="hover:text-foreground transition-colors">
              Merchant Suite
            </a>
            <a href="#security" className="hover:text-foreground transition-colors">
              Security & Invariants
            </a>
            <a href="#architecture" className="hover:text-foreground transition-colors">
              Architecture
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/login">
              <Button variant="ghost" size="sm" className="font-semibold">
                Sign In
              </Button>
            </Link>
            <Link to="/register">
              <Button size="sm" className="font-semibold shadow-soft">
                Create Account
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
              Test-Mode Digital Wallet Architecture
            </div>

            <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-foreground leading-[1.15]">
              Engineered for double-entry ledger integrity and verifiable test payments.
            </h1>

            <p className="mt-6 text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              A high-reliability digital wallet and payment platform combining double-entry ledger accounting,
              transactional outbox event streaming with Kafka KRaft, and Keycloak OpenID Connect authentication.
            </p>

            <div className="mt-8 flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-4">
              <Link to="/register" className="w-full sm:w-auto">
                <Button size="lg" className="w-full text-base font-semibold shadow-card group">
                  Open Free Test Account
                  <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
              <Link to="/login" className="w-full sm:w-auto">
                <Button variant="outline" size="lg" className="w-full text-base font-semibold">
                  Sign In via Keycloak
                </Button>
              </Link>
            </div>

            <div className="mt-8 flex items-center justify-center gap-6 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Zero Float Math (Strict Paise)</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>Double-Entry Journals</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                <span>PKCE S256 Auth</span>
              </div>
            </div>
          </div>

          {/* Product Preview Card (Static Illustrative UI clearly labelled) */}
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
                  <span className="text-muted-foreground font-mono text-[11px] ml-2">securepay.local / app / dashboard</span>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-primary-subtle text-primary border border-primary/20">
                  SIMULATED ACCOUNT PREVIEW • ILLUSTRATIVE ONLY
                </span>
              </div>

              {/* Preview Card Body */}
              <div className="p-6 sm:p-8 space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Primary Balance Widget */}
                  <div className="md:col-span-2 p-6 rounded-xl bg-surface border border-border">
                    <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <span>Available Wallet Balance</span>
                      <span className="font-mono text-[11px] text-primary">ACCOUNT #WLT-9402</span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-2">
                      <span className="text-3xl sm:text-4xl font-extrabold tracking-tight tabular-nums text-foreground">
                        {formatINR(2485000)}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">
                        (2,485,000 paise • INR)
                      </span>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2.5">
                      <Button size="sm" className="font-semibold text-xs">
                        + Top-up Test Funds
                      </Button>
                      <Button size="sm" variant="outline" className="text-xs font-semibold">
                        Transfer Funds
                      </Button>
                      <Button size="sm" variant="ghost" className="text-xs font-medium text-muted-foreground">
                        View Ledger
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
                        <span>All journals balanced</span>
                      </div>
                    </div>
                    <div className="pt-4 border-t border-border/60 text-xs text-muted-foreground">
                      Status: <Badge variant="successful" statusDot>Active Account</Badge>
                    </div>
                  </div>
                </div>

                {/* Simulated Recent Journal Entries */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    <span>Recent Simulated Transactions</span>
                    <span>Status & Amount</span>
                  </div>

                  <div className="space-y-2">
                    <div className="p-3.5 rounded-xl border border-border bg-card flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                          <ArrowDownLeft className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground">Wallet Top-Up (Razorpay Test)</p>
                          <p className="text-xs text-muted-foreground font-mono">ORDER #ord_live_8392 • Verified Signature</p>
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
                          <p className="text-sm font-semibold text-foreground">P2P Transfer to Test Customer</p>
                          <p className="text-xs text-muted-foreground font-mono">TXN #sga_9201 • Saga Completed</p>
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
                          <p className="text-sm font-semibold text-foreground">Merchant Payment Hold</p>
                          <p className="text-xs text-muted-foreground font-mono">HOLD #hld_4810 • Under Risk Review</p>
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
      <section id="customer-features" className="py-20 bg-surface border-y border-border/80">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <Badge variant="secondary" className="mb-3">
              Customer Wallet
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Precision digital payments designed for zero loss.
            </h2>
            <p className="mt-3 text-base text-muted-foreground leading-relaxed">
              Every wallet transaction is committed as a cryptographic double-entry journal with strict non-negative balance enforcement.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <Database className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Double-Entry Ledger</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Debits and credits always balance. No floating-point rounding errors—all arithmetic is strictly executed in 64-bit integer paise.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <GitBranch className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Saga Transfer Orchestration</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  P2P transfers execute across an orchestrated state machine with automated hold journals and compensation rollbacks on technical failures.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <Zap className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Verified Gateway Top-Up</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Simulated card & UPI deposits via Razorpay test mode. Funds credit only after server-side cryptographic signature verification.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Merchant Features Section */}
      <section id="merchant-features" className="py-20 bg-background">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <Badge variant="secondary" className="mb-3">
              Merchant Suite
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Payment requests &amp; revenue analytics for test merchants.
            </h2>
            <p className="mt-3 text-base text-muted-foreground leading-relaxed">
              Designed to help test merchants create payment requests, accept wallet payments via 12-character codes, process capped refunds, and track revenue.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <Building2 className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Payment Requests with 12-Char Code</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Create payment requests with a unique 12-character code, reference, and expiration timer. Customers pay the code directly from their wallet.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Revenue Analytics</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Real-time ledger analytics. Gross, refunded, and net amounts computed strictly in integer paise with zero floating-point imprecision.
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="pt-6 space-y-3">
                <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="text-lg font-semibold text-foreground">Capped Refund Journals</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Refunds are recorded as reversing ledger journals. Row locks prevent cumulative refunds from exceeding the original order total.
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>

      {/* Security & Reliability Section */}
      <section id="security" className="py-20 bg-surface border-y border-border/80">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-12">
            <Badge variant="secondary" className="mb-3">
              Platform Security &amp; Invariants
            </Badge>
            <h2 className="text-3xl font-bold tracking-tight text-foreground">
              Built with zero-trust principles at every layer.
            </h2>
            <p className="mt-3 text-base text-muted-foreground leading-relaxed">
              Security is enforced by the backend on every request. Tokens are held in-memory; credentials and secrets are never committed.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <Lock className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">Keycloak & TOTP MFA</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                OpenID Connect PKCE S256 with realm role mapping and mandatory TOTP multi-factor authentication for all user roles.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <Layers className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">Transactional Outbox</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Kafka events are written atomically with database mutations, guaranteeing at-least-once distributed delivery.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <Shield className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">Idempotency Locks</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Unique constraint on (user_id, idempotency_key). Prevents accidental double debits on network retries.
              </p>
            </div>

            <div className="p-6 rounded-xl bg-card border border-border space-y-2">
              <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center mb-3">
                <Activity className="h-4 w-4" />
              </div>
              <h4 className="font-semibold text-foreground text-base">Audit Correlation</h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Correlation IDs tracked across HTTP headers, logs, and security activity records for complete observability.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Academic Project Disclaimer */}
      <section className="py-12 bg-background">
        <div className="container mx-auto px-4 sm:px-6">
          <div className="rounded-2xl border border-border bg-surface/50 p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div className="space-y-1 max-w-2xl">
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Academic Project Notice
              </span>
              <h4 className="text-lg font-bold text-foreground">
                SecurePay is an academic major project demonstration platform.
              </h4>
              <p className="text-xs text-muted-foreground leading-relaxed">
                It operates exclusively in test mode with simulated currency units (paise). It holds no real funds,
                maintains no banking licenses or partnerships, and connects to no production banking networks.
              </p>
            </div>
            <Link to="/register" className="shrink-0">
              <Button size="lg" className="font-semibold shadow-soft">
                Get Started with Test Account
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-surface py-12 text-xs text-muted-foreground">
        <div className="container mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="h-6 w-6 rounded-lg bg-primary flex items-center justify-center text-primary-foreground font-bold text-[10px]">
              SP
            </div>
            <span className="font-semibold text-foreground">SecurePay</span>
            <span>• Solo Major College Project</span>
          </div>
          <div className="flex items-center gap-6">
            <Link to="/login" className="hover:text-foreground transition-colors">
              Sign In
            </Link>
            <Link to="/register" className="hover:text-foreground transition-colors">
              Create Account
            </Link>
            <a
              href="http://localhost:8081/swagger-ui.html"
              target="_blank"
              rel="noreferrer"
              className="hover:text-foreground transition-colors"
            >
              API Docs
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
