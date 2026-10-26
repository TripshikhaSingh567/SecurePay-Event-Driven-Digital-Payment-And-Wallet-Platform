import React from 'react';
import { useAuth } from '@/auth/AuthContext';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatINR } from '@/lib/money';
import {
  Building2,
  Key,
  CreditCard,
  PlusCircle,
  Receipt,
  Link2,
} from 'lucide-react';
import { Link } from 'react-router-dom';

export const MerchantDashboard: React.FC = () => {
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
            Merchant Overview: {profile?.fullName || 'Business'}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Monitor customer collections, payment links, and test API credentials.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="refunded" statusDot>
            Merchant Account
          </Badge>
          <Badge variant="outline">
            Test Mode Active
          </Badge>
        </div>
      </div>

      {/* Profile & Business Credentials Card */}
      <Card className="border-border/80">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Merchant Profile Details</CardTitle>
              <CardDescription>Verified business information from /api/me</CardDescription>
            </div>
            <div className="h-8 w-8 rounded-lg bg-primary-subtle text-primary flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Business / Full Name</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5">
                {profile?.fullName || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Merchant Email</span>
              <span className="font-semibold text-foreground text-sm block mt-0.5 truncate">
                {profile?.email || '—'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Merchant UUID</span>
              <span className="font-mono text-foreground text-sm block mt-0.5">
                {maskedSub}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-surface border border-border">
              <span className="text-muted-foreground block font-medium">Account Role</span>
              <div className="flex flex-wrap gap-1 mt-1">
                <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                  ROLE_MERCHANT
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Merchant Financial Metrics */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Net Settlement Balance</span>
              <CreditCard className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight tabular-nums text-foreground">
              {formatINR(0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Gross collections minus completed refunds
            </p>
            <div className="mt-4 flex gap-2">
              <Link to="/merchant/links" className="flex-1">
                <Button size="sm" className="w-full text-xs font-semibold">
                  <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                  Create Link
                </Button>
              </Link>
              <Link to="/merchant/apikeys" className="flex-1">
                <Button size="sm" variant="outline" className="w-full text-xs font-semibold">
                  <Key className="mr-1.5 h-3.5 w-3.5" />
                  API Keys
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Active Payment Links</span>
              <Link2 className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight text-foreground">
              0
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              No single-use links currently awaiting customer payment
            </p>
            <div className="mt-4 text-xs text-muted-foreground pt-3 border-t border-border">
              Configured expiration: <span className="font-semibold text-foreground">15 minutes</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <span>Developer API Keys</span>
              <Key className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-extrabold tracking-tight text-foreground">
              0
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Public key id & hashed secret storage
            </p>
            <div className="mt-4 text-xs text-muted-foreground pt-3 border-t border-border">
              Security: <span className="font-medium text-emerald-600">Secrets shown once at creation</span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Honest Empty State for Merchant Collections */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Customer Payments & Checkout Activity
          </h2>
          <Link to="/merchant/payments" className="text-xs font-medium text-primary hover:underline">
            View all payments
          </Link>
        </div>

        <EmptyState
          icon={Receipt}
          title="No customer payments received yet"
          description="Your merchant account is initialized and ready. Once you create test payment requests or customers complete checkout in Phase 4, transactions and automated settlements will be tracked here."
          action={
            <Link to="/merchant/links">
              <Button size="sm" variant="outline">
                <PlusCircle className="mr-1.5 h-3.5 w-3.5" />
                Generate First Payment Link
              </Button>
            </Link>
          }
        />
      </div>
    </div>
  );
};
