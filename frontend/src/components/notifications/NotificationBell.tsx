import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { notificationApi, NotificationItem } from '@/api/client';
import { isDocumentVisible } from '@/lib/polling';
import { formatRelativeTime } from '@/lib/time';
import {
  Bell,
  CheckCheck,
  Wallet,
  ArrowUpRight,
  ArrowDownLeft,
  ShieldAlert,
  RotateCcw,
  CreditCard,
  ExternalLink,
} from 'lucide-react';

interface NotificationBellProps {
  baseRoute: '/app' | '/merchant' | '/admin';
}

function getNotificationIcon(type: string) {
  switch (type) {
    case 'WALLET_CREDITED':
      return <Wallet className="h-4 w-4 text-emerald-600" />;
    case 'TRANSFER_SENT':
      return <ArrowUpRight className="h-4 w-4 text-indigo-600" />;
    case 'TRANSFER_RECEIVED':
      return <ArrowDownLeft className="h-4 w-4 text-emerald-600" />;
    case 'TRANSFER_HELD':
      return <ShieldAlert className="h-4 w-4 text-amber-600" />;
    case 'TRANSFER_REVERSED':
      return <RotateCcw className="h-4 w-4 text-red-600" />;
    case 'PAYMENT_RECEIVED':
      return <CreditCard className="h-4 w-4 text-emerald-600" />;
    case 'REFUND_RECEIVED':
      return <RotateCcw className="h-4 w-4 text-blue-600" />;
    default:
      return <Bell className="h-4 w-4 text-muted-foreground" />;
  }
}

export const NotificationBell: React.FC<NotificationBellProps> = ({ baseRoute }) => {
  const [open, setOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Close on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Poll unread count every 30s while document is visible
  const { data: unreadData } = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: () => notificationApi.getUnreadCount(),
    refetchInterval: () => (isDocumentVisible() ? 30_000 : false),
    refetchOnWindowFocus: true,
  });

  const unreadCount = unreadData?.unreadCount ?? 0;

  // Fetch latest 5 notifications when dropdown is open
  const { data: notificationsData, isLoading } = useQuery({
    queryKey: ['notifications', 'latest-5'],
    queryFn: () => notificationApi.getNotifications({ page: 0, size: 5 }),
    enabled: open,
    refetchInterval: false,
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

  const handleNotificationClick = useCallback(
    (notif: NotificationItem) => {
      if (!notif.read) {
        markAsReadMutation.mutate(notif.id);
      }
      setOpen(false);

      if (notif.relatedTransactionId) {
        if (baseRoute === '/merchant') {
          navigate(`/merchant/payments/${notif.relatedTransactionId}`);
        } else if (baseRoute === '/admin') {
          navigate('/admin/transactions');
        } else {
          navigate('/app/activity');
        }
      }
    },
    [baseRoute, markAsReadMutation, navigate]
  );

  const notifications = notificationsData?.content ?? [];

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="relative p-2 rounded-xl text-muted-foreground hover:bg-surface hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring transition-colors"
        aria-label={`Notifications (${unreadCount} unread)`}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute top-1 right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground shadow-soft animate-in zoom-in-50">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-border bg-card shadow-elevated z-50 overflow-hidden animate-in fade-in-0 zoom-in-95">
          {/* Header */}
          <div className="p-3.5 border-b border-border/80 flex items-center justify-between bg-surface/50">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-primary-subtle text-primary">
                  {unreadCount} unread
                </span>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllAsReadMutation.mutate()}
                disabled={markAllAsReadMutation.isPending}
                className="flex items-center gap-1 text-xs text-primary hover:text-primary-hover font-medium transition-colors disabled:opacity-50"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {/* List Body */}
          <div className="max-h-[360px] overflow-y-auto divide-y divide-border/60">
            {isLoading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                Loading notifications...
              </div>
            ) : notifications.length === 0 ? (
              <div className="py-8 px-4 text-center">
                <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-surface-subtle text-muted-foreground mb-2">
                  <Bell className="h-5 w-5" />
                </div>
                <p className="text-xs font-semibold text-foreground">No notifications yet</p>
                <p className="text-[11px] text-muted-foreground mt-1 max-w-[220px] mx-auto leading-relaxed">
                  Real-time transfer updates, top-ups, and security alerts will appear here.
                </p>
              </div>
            ) : (
              notifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleNotificationClick(notif)}
                  className={`p-3.5 flex items-start gap-3 cursor-pointer hover:bg-surface/60 transition-colors ${
                    !notif.read ? 'bg-primary-subtle/20' : ''
                  }`}
                >
                  <div className="h-8 w-8 rounded-xl bg-surface flex items-center justify-center shrink-0 border border-border mt-0.5">
                    {getNotificationIcon(notif.type)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1 mb-0.5">
                      <p className="text-xs font-semibold text-foreground truncate">
                        {notif.title}
                      </p>
                      <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                        {formatRelativeTime(notif.createdAt)}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-snug line-clamp-2">
                      {notif.message}
                    </p>
                    {notif.relatedTransactionId && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-medium text-primary mt-1">
                        View transaction <ExternalLink className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>
                  {!notif.read && (
                    <span className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1.5" />
                  )}
                </div>
              ))
            )}
          </div>

          {/* Footer Link to Full Notifications Page */}
          <div className="p-2.5 border-t border-border/80 bg-surface/30 text-center">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate(`${baseRoute}/notifications`);
              }}
              className="text-xs font-medium text-primary hover:text-primary-hover transition-colors"
            >
              View all notifications
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
