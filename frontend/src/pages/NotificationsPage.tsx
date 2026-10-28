import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationApi, NotificationItem } from '@/api/client';
import { normalizePage } from '@/lib/pagination';
import { formatRelativeTime, formatDateTime } from '@/lib/time';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import {
  Bell,
  CheckCheck,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldAlert,
  RotateCcw,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from 'lucide-react';

interface NotificationsPageProps {
  baseRoute?: '/app' | '/merchant' | '/admin';
}

function getNotificationIcon(type: string) {
  switch (type) {
    case 'WALLET_CREDITED':
      return <Wallet className="h-5 w-5 text-emerald-600" />;
    case 'TRANSFER_SENT':
      return <ArrowUpRight className="h-5 w-5 text-indigo-600" />;
    case 'TRANSFER_RECEIVED':
      return <ArrowDownLeft className="h-5 w-5 text-emerald-600" />;
    case 'TRANSFER_HELD':
      return <ShieldAlert className="h-5 w-5 text-amber-600" />;
    case 'TRANSFER_REVERSED':
      return <RotateCcw className="h-5 w-5 text-red-600" />;
    case 'PAYMENT_RECEIVED':
      return <CreditCard className="h-5 w-5 text-emerald-600" />;
    case 'REFUND_RECEIVED':
      return <RotateCcw className="h-5 w-5 text-blue-600" />;
    default:
      return <Bell className="h-5 w-5 text-muted-foreground" />;
  }
}

export const NotificationsPage: React.FC<NotificationsPageProps> = ({
  baseRoute = '/app',
}) => {
  const [filterUnread, setFilterUnread] = useState<boolean | undefined>(undefined);
  const [page, setPage] = useState(0);
  const pageSize = 15;

  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    data: rawData,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['notifications', 'page', page, filterUnread],
    queryFn: () =>
      notificationApi.getNotifications({
        unread: filterUnread,
        page,
        size: pageSize,
      }),
  });

  const markAsReadMutation = useMutation({
    mutationFn: (id: string) => notificationApi.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: () => notificationApi.markAllAsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const normalized = normalizePage<NotificationItem>(rawData);

  const handleItemClick = (notif: NotificationItem) => {
    if (!notif.read) {
      markAsReadMutation.mutate(notif.id);
    }
    if (notif.relatedTransactionId) {
      if (baseRoute === '/merchant') {
        navigate(`/merchant/payments/${notif.relatedTransactionId}`);
      } else if (baseRoute === '/admin') {
        navigate('/admin/transactions');
      } else {
        navigate('/app/activity');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Notifications</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Real-time event notifications for transfers, wallet credits, and security alerts.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => markAllAsReadMutation.mutate()}
            disabled={markAllAsReadMutation.isPending || normalized.isEmpty}
            className="flex items-center gap-1.5"
          >
            <CheckCheck className="h-4 w-4" />
            <span>Mark all as read</span>
          </Button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-3">
        <button
          type="button"
          onClick={() => {
            setFilterUnread(undefined);
            setPage(0);
          }}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            filterUnread === undefined
              ? 'bg-primary text-primary-foreground shadow-soft'
              : 'text-muted-foreground hover:bg-surface hover:text-foreground'
          }`}
        >
          All Notifications
        </button>
        <button
          type="button"
          onClick={() => {
            setFilterUnread(true);
            setPage(0);
          }}
          className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
            filterUnread === true
              ? 'bg-primary text-primary-foreground shadow-soft'
              : 'text-muted-foreground hover:bg-surface hover:text-foreground'
          }`}
        >
          Unread Only
        </button>
      </div>

      {/* Error State */}
      {isError && (
        <ErrorCard
          title="Failed to load notifications"
          message={error instanceof Error ? error.message : 'Unknown error'}
          onRetry={() => refetch()}
        />
      )}

      {/* Loading Skeleton */}
      {isLoading && (
        <Card className="divide-y divide-border">
          {[1, 2, 3, 4, 5].map((idx) => (
            <div key={idx} className="p-4 flex items-center gap-4 animate-pulse">
              <div className="h-10 w-10 rounded-xl bg-surface-subtle" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-1/4 rounded bg-surface-subtle" />
                <div className="h-3 w-3/4 rounded bg-surface-subtle" />
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Notifications List */}
      {!isLoading && !isError && normalized.isEmpty && (
        <EmptyState
          icon={Bell}
          title={filterUnread ? 'No unread notifications' : 'No notifications yet'}
          description={
            filterUnread
              ? 'You have caught up with all your notifications.'
              : 'Transaction receipts, risk decisions, and ledger updates will appear here.'
          }
        />
      )}

      {!isLoading && !isError && !normalized.isEmpty && (
        <Card className="divide-y divide-border overflow-hidden">
          {normalized.items.map((notif) => (
            <div
              key={notif.id}
              onClick={() => handleItemClick(notif)}
              className={`p-4 sm:p-5 flex items-start gap-4 cursor-pointer hover:bg-surface/50 transition-colors ${
                !notif.read ? 'bg-primary-subtle/15' : ''
              }`}
            >
              <div className="h-10 w-10 rounded-xl bg-card border border-border flex items-center justify-center shrink-0 mt-0.5 shadow-soft">
                {getNotificationIcon(notif.type)}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground truncate">
                      {notif.title}
                    </h3>
                    {!notif.read && (
                      <Badge variant="default" className="text-[10px] px-1.5 py-0">
                        New
                      </Badge>
                    )}
                  </div>
                  <span
                    className="text-xs text-muted-foreground whitespace-nowrap"
                    title={formatDateTime(notif.createdAt)}
                  >
                    {formatRelativeTime(notif.createdAt)}
                  </span>
                </div>

                <p className="text-xs text-muted-foreground leading-relaxed">
                  {notif.message}
                </p>

                {notif.relatedTransactionId && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-primary">
                    <span>View transaction</span>
                    <ExternalLink className="h-3 w-3" />
                  </div>
                )}
              </div>
            </div>
          ))}
        </Card>
      )}

      {/* Pagination Footer */}
      {!isLoading && !isError && normalized.totalPages > 1 && (
        <div className="flex items-center justify-between pt-2">
          <p className="text-xs text-muted-foreground">
            Showing Page <span className="font-semibold">{normalized.pageNumber + 1}</span> of{' '}
            <span className="font-semibold">{normalized.totalPages}</span> ({normalized.totalElements} total)
          </p>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={normalized.isFirst}
              className="flex items-center gap-1"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Previous</span>
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={normalized.isLast}
              className="flex items-center gap-1"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
