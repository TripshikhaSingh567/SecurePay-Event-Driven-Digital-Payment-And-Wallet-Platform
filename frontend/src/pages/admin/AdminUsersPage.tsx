import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { adminUsersApi, AdminUserListItem, ApiError } from '@/api/client';
import { normalizePage } from '@/lib/pagination';
import { formatINR } from '@/lib/money';
import { formatDateTime } from '@/lib/time';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  Users,
  Search,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ShieldAlert,
  Wallet,
  Activity,

} from 'lucide-react';

export const AdminUsersPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [typeFilter, setTypeFilter] = useState<'ALL' | 'CUSTOMER' | 'MERCHANT'>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [appliedSearch, setAppliedSearch] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const pageSize = 15;

  // Selected user for detail modal
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const {
    data: rawPageData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['adminUsers', typeFilter, appliedSearch, page, pageSize],
    queryFn: () =>
      adminUsersApi.getUsers({
        type: typeFilter === 'ALL' ? undefined : typeFilter,
        q: appliedSearch || undefined,
        page,
        size: pageSize,
      }),
    enabled: isAuthReady,
    retry: 2,
  });

  const paged = normalizePage<AdminUserListItem>(rawPageData);

  // User detail query
  const {
    data: userDetail,
    isLoading: isDetailLoading,
    isError: isDetailError,
    error: detailError,
  } = useQuery({
    queryKey: ['adminUserDetail', selectedUserId],
    queryFn: () => (selectedUserId ? adminUsersApi.getUserDetail(selectedUserId) : null),
    enabled: isAuthReady && !!selectedUserId,
    retry: 1,
  });

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchTerm.trim());
    setPage(0);
  };

  const handleTabChange = (type: 'ALL' | 'CUSTOMER' | 'MERCHANT') => {
    setTypeFilter(type);
    setPage(0);
  };

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Users className="h-6 w-6 text-primary" />
            User Directory
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Registered customer and merchant profiles with real-time wallet balances and risk signals.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="failed" statusDot>
            ROLE_ADMIN
          </Badge>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching || isLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Filter Tabs & Search */}
      <Card className="border-border">
        <CardContent className="p-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {/* Tabs */}
            <div className="inline-flex rounded-xl bg-surface p-1 border border-border">
              {(['ALL', 'CUSTOMER', 'MERCHANT'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => handleTabChange(tab)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                    typeFilter === tab
                      ? 'bg-card text-foreground shadow-subtle font-semibold'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {tab === 'ALL' ? 'All Users' : tab === 'CUSTOMER' ? 'Customers' : 'Merchants'}
                </button>
              ))}
            </div>

            {/* Search Form */}
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 max-w-sm w-full">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search name or email..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-input bg-card text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
              <Button type="submit" size="sm" variant="secondary">
                Search
              </Button>
              {appliedSearch && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSearchTerm('');
                    setAppliedSearch('');
                    setPage(0);
                  }}
                >
                  Clear
                </Button>
              )}
            </form>
          </div>
        </CardContent>
      </Card>

      {/* Main Content Table or Error */}
      {isError ? (
        <ErrorCard
          title="Failed to load user directory"
          message={(error as ApiError)?.message || 'Could not retrieve users from backend.'}
          correlationId={(error as ApiError)?.correlationId}
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <Card className="border-border p-6 space-y-3">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : paged.isEmpty ? (
        <EmptyState
          icon={Users}
          title="No users match the criteria"
          description={
            appliedSearch
              ? `No user records matched search term "${appliedSearch}". Try clearing the search.`
              : 'There are currently no registered users matching the selected account filter.'
          }
        />
      ) : (
        <Card className="border-border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Masked Email</th>
                  <th className="py-3 px-4">Account Type</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Balance</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paged.items.map((user) => (
                  <tr key={user.id} className="hover:bg-surface/50 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-medium text-foreground text-sm">{user.fullName}</div>
                      <div className="text-xs font-mono text-muted-foreground">
                        {user.id.slice(0, 8)}...{user.id.slice(-4)}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-muted-foreground">
                      {user.email}
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={user.accountType === 'MERCHANT' ? 'refunded' : 'default'}>
                        {user.accountType}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      <Badge variant={user.status === 'ACTIVE' ? 'successful' : 'outline'} statusDot>
                        {user.status}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 font-semibold tabular-nums text-foreground">
                      {formatINR(user.walletBalanceMinor)}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(user.createdAt)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setSelectedUserId(user.id)}
                      >
                        Inspect
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex items-center justify-between px-4 py-3 border-t border-border bg-surface text-xs text-muted-foreground">
            <div>
              Showing {paged.items.length} of {paged.totalElements} records
              (Page {paged.pageNumber + 1} of {Math.max(1, paged.totalPages)})
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                disabled={paged.isFirst}
              >
                <ChevronLeft className="h-4 w-4 mr-1" />
                Previous
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPage((p) => p + 1)}
                disabled={paged.isLast}
              >
                Next
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        </Card>
      )}

      {/* User Detail Dialog */}
      <Dialog
        open={!!selectedUserId}
        onOpenChange={(open) => !open && setSelectedUserId(null)}
        title="User Account Details"
        description="Comprehensive profile, wallet ledger state, and risk investigation telemetry."
      >
        {isDetailLoading ? (
          <div className="p-6 space-y-3">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        ) : isDetailError ? (
          <ErrorCard
            title="Failed to load user details"
            message={(detailError as ApiError)?.message || 'Could not retrieve user details.'}
            correlationId={(detailError as ApiError)?.correlationId}
            onRetry={() => setSelectedUserId(selectedUserId)}
          />
        ) : userDetail ? (
          <div className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-semibold text-sm text-foreground">
                    {userDetail.profile.fullName}
                  </h4>
                  <span className="font-mono text-muted-foreground text-[11px] block mt-0.5">
                    ID: {userDetail.profile.id}
                  </span>
                </div>
                <Badge variant={userDetail.profile.accountType === 'MERCHANT' ? 'refunded' : 'default'}>
                  {userDetail.profile.accountType}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 border-t border-border">
                <div>
                  <span className="text-muted-foreground block font-medium">Masked Email</span>
                  <span className="font-mono text-foreground font-medium block mt-0.5">
                    {userDetail.profile.email}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block font-medium">Account Status</span>
                  <div className="mt-1">
                    <Badge variant={userDetail.profile.status === 'ACTIVE' ? 'successful' : 'outline'} statusDot>
                      {userDetail.profile.status}
                    </Badge>
                  </div>
                </div>
              </div>
            </div>

            {/* Metrics Grid */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-surface border border-border">
                <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <Wallet className="h-3.5 w-3.5 text-primary" />
                  <span>Wallet Balance</span>
                </div>
                <div className="text-sm font-bold text-foreground mt-1 tabular-nums">
                  {formatINR(userDetail.walletBalanceMinor)}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-border">
                <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <Activity className="h-3.5 w-3.5 text-emerald-600" />
                  <span>Transactions</span>
                </div>
                <div className="text-sm font-bold text-foreground mt-1 tabular-nums">
                  {userDetail.transactionCount}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-surface border border-border">
                <div className="flex items-center gap-1.5 text-muted-foreground font-medium">
                  <ShieldAlert className="h-3.5 w-3.5 text-amber-500" />
                  <span>Open Alerts</span>
                </div>
                <div className="text-sm font-bold text-foreground mt-1 tabular-nums">
                  {userDetail.openAlertCount}
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-surface border border-border space-y-1 text-muted-foreground text-[11px]">
              <div className="flex justify-between">
                <span>Created At:</span>
                <span className="font-medium text-foreground">{formatDateTime(userDetail.profile.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>Last Updated:</span>
                <span className="font-medium text-foreground">{formatDateTime(userDetail.profile.updatedAt)}</span>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button size="sm" variant="outline" onClick={() => setSelectedUserId(null)}>
                Close
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
};

export default AdminUsersPage;
