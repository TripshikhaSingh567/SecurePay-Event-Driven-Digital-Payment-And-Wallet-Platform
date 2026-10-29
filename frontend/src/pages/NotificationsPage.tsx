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
            Updates on your payments, transfers, and account security.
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
          Unread
        </button>
      </div>

      {/* Content */}
      {isError && (
        <ErrorCard
          title="Failed to load notifications"
          message={error instanceof Error ? error.message : 'Unknown error occurred'}
          onRetry={() => refetch()}
        />
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="h-16 rounded-xl bg-card border border-border animate-pulse" />
          ))}
        </div>
      ) : normalized.isEmpty ? (
        <EmptyState
          icon={Bell}
          title={filterUnread ? 'No unread notifications' : 'No notifications yet'}
          description={
            filterUnread
              ? 'You have caught up with all your notifications.'
              : 'When you send or receive money, your notifications will appear here.'
          }
        />
      ) : (
        <div className="space-y-2">
          {normalized.items.map((notif) => (
            <Card
              key={notif.id}
              onClick={() => handleItemClick(notif)}
              className={`p-4 transition-all duration-150 cursor-pointer hover:shadow-card hover:border-primary/30 ${
                notif.read ? 'bg-card opacity-80' : 'bg-primary-subtle/20 border-primary/20'
              }`}
            >
              <div className="flex items-start gap-3.5">
                <div className="p-2 rounded-xl bg-card border border-border shrink-0 mt-0.5">
                  {getNotificationIcon(notif.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-foreground truncate">
                      {notif.title}
                    </h3>
                    <div className="flex items-center gap-2 shrink-0">
                      {!notif.read && (
                        <Badge variant="default" className="text-[10px] px-1.5 py-0">
                          New
                        </Badge>
                      )}
                      <span
                        className="text-xs text-muted-foreground whitespace-nowrap"
                        title={formatDateTime(notif.createdAt)}
                      >
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                    {notif.message}
                  </p>

                  {notif.relatedTransactionId && (
                    <div className="mt-2 flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline">
                      <span>View details</span>
                      <ExternalLink className="h-3 w-3" />
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {normalized.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-4">
          <p className="text-xs text-muted-foreground">
            Page {normalized.pageNumber + 1} of {normalized.totalPages} ({normalized.totalElements} total)
          </p>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={normalized.isFirst || isLoading}
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => p + 1)}
              disabled={normalized.isLast || isLoading}
            >
              Next
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
