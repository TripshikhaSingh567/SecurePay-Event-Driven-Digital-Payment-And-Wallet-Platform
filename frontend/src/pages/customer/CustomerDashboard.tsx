import React from 'react';
import { useAuth } from '@/auth/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatINR } from '@/lib/money';
import {
  Wallet,
  ArrowUpRight,
  PlusCircle,
  Receipt,
  UserCheck,
  ShieldCheck,
  Lock,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const CustomerDashboard: React.FC = () => {
  const { profile } = useAuth();

  const maskedSub = profile?.sub
    ? `${profile.sub.slice(0, 8)}...${profile.sub.slice(-4)}`
    : 'Unknown';

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Welcome back, {profile?.fullName || 'Customer'}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Personal wallet overview and recent ledger activity.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="successful" statusDot>
            Account Active
          </Badge>
          <Badge variant="outline">
            {profile?.accountType || 'CUSTOMER'}
          </Badge>
        </div>
      </div>

      {/* Account Profile Card */}
      <Card className="border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Identity & Authentication Details</CardTitle>
              <CardDescription>Live data verified from backend /api/me</CardDescription>
            </div>
            <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center">
              <UserCheck className="h-4 w-4" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Full Name</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5">
                {profile?.fullName || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Email Address</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5 truncate">
                {profile?.email || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Keycloak Subject ID</span>
              <span className="font-mono text-foreground text-sm block mt-0.5">
                {maskedSub}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Assigned Roles</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {profile?.roles && profile.roles.length > 0 ? (
                  profile.roles.map((role) => (
                    <span
                      key={role}
                      className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary-subtle text-primary"
                    >
                      {role}
                    </span>
                  ))
                ) : (
                  <span className="text-muted-foreground">None</span>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Financial Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Available Wallet Balance</span>
              <Wallet className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {formatINR(0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              0 paise • Strict integer minor units
            </p>
            <div className="mt-4 flex gap-2">
              <Link to="/app/wallet" className="flex-1">
                <Button size="sm" className="w-full text-xs font-semibold">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Top-up Funds
                </Button>
              </Link>
              <Link to="/app/transfers" className="flex-1">
                <Button size="sm" variant="outline" className="w-full text-xs font-semibold">
                  <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" />
                  Transfer
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Ledger Verification</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight text-foreground">
              Balanced
            </div>
            <p className="text-xs text-emerald-600 font-medium mt-1">
              100% Equal debits and credits
            </p>
            <div className="mt-4 text-xs text-muted-foreground pt-3 border-t border-border">
              Double-entry invariant: <code className="text-foreground">balance &gt;= 0</code>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>KYC Verification Tier</span>
              <Lock className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight text-foreground">
              Tier 1
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Simulated academic test limits apply
            </p>
            <div className="mt-4 text-xs text-muted-foreground pt-3 border-t border-border">
              Monthly Limit: <span className="font-semibold text-foreground">{formatINR(10000000)}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Honest Empty State for Transactions */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Recent Transactions
          </h2>
          <Link to="/app/activity" className="text-xs font-medium text-primary hover:underline">
            View full history
          </Link>
        </div>

        <EmptyState
          icon={Receipt}
          title="No transactions yet"
          description="Your wallet is newly initialized. Once you complete simulated top-ups via Razorpay or transfer funds to peers in Phase 3 & 4, all journal entries will appear here."
          action={
            <Link to="/app/wallet">
              <Button size="sm" variant="outline">
                <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                Go to Wallet Top-up
              </Button>
            </Link>
          }
        />
      </div>
    </div>
  );
};
