import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { Badge, badgeVariants } from '@/components/ui/Badge';
import { type VariantProps } from 'class-variance-authority';
import {
  Bell,
  LogOut,
  Menu,
  X,
  LucideIcon,
  ChevronRight,
  ShieldCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface NavItem {
  label: string;
  path: string;
  icon: LucideIcon;
  badge?: string;
}

export interface AppShellProps {
  roleTitle: 'Customer' | 'Merchant' | 'Admin';
  roleBadgeVariant?: VariantProps<typeof badgeVariants>['variant'];
  navItems: NavItem[];
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  roleTitle,
  roleBadgeVariant = 'default',
  navItems,
  children,
}) => {
  const { profile, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const notificationsRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  // Close popovers on click outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (notificationsRef.current && !notificationsRef.current.contains(e.target as Node)) {
        setNotificationsOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const getInitials = (name?: string) => {
    if (!name) return 'SP';
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  };

  const currentNavItem = navItems.find((item) => item.path === location.pathname);

  return (
    <div className="min-h-screen bg-surface flex flex-col md:flex-row selection:bg-primary-subtle selection:text-primary">
      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-foreground/40 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation (Desktop & Mobile Drawer) */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 bg-card border-r border-border flex flex-col transition-transform duration-200 ease-in-out md:static md:translate-x-0',
          mobileMenuOpen ? 'translate-x-0 shadow-elevated' : '-translate-x-full'
        )}
      >
        {/* Brand / Logo */}
        <div className="h-16 px-6 border-b border-border/80 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="h-8 w-8 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-soft">
              SP
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-foreground block leading-tight">
                SecurePay
              </span>
              <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider block">
                {roleTitle} Portal
              </span>
            </div>
          </Link>
          <button
            type="button"
            className="md:hidden p-1.5 rounded-lg text-muted-foreground hover:bg-surface"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              location.pathname === item.path ||
              (item.path !== '/app' &&
                item.path !== '/merchant' &&
                item.path !== '/admin' &&
                location.pathname.startsWith(item.path));

            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  'flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors group',
                  isActive
                    ? 'bg-primary-subtle text-primary font-semibold'
                    : 'text-muted-foreground hover:bg-surface hover:text-foreground'
                )}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={cn(
                      'h-4 w-4 transition-colors',
                      isActive ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground'
                    )}
                  />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-surface border border-border text-muted-foreground">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer Info */}
        <div className="p-4 border-t border-border/80 bg-surface/40">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="truncate">Test-Mode Platform • Minor Units</span>
          </div>
        </div>
      </aside>

      {/* Main Content Layout */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header Bar */}
        <header className="sticky top-0 z-30 h-16 bg-card/80 backdrop-blur-md border-b border-border/80 px-4 sm:px-6 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="md:hidden p-2 rounded-xl text-muted-foreground hover:bg-surface focus:outline-none"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Breadcrumbs */}
            <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <span>{roleTitle}</span>
              <ChevronRight className="h-3.5 w-3.5 opacity-60" />
              <span className="text-foreground font-semibold">
                {currentNavItem?.label || 'Dashboard'}
              </span>
            </div>
          </div>

          {/* Right Header Actions: Notification Bell + User Profile Menu */}
          <div className="flex items-center gap-3">
            {/* Notification Bell with empty state popup */}
            <div className="relative" ref={notificationsRef}>
              <button
                type="button"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                className="relative p-2 rounded-xl text-muted-foreground hover:bg-surface hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                aria-label="View notifications"
              >
                <Bell className="h-4 w-4" />
                <span className="sr-only">Notifications</span>
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-border bg-card p-4 shadow-elevated z-50 animate-in fade-in-0 zoom-in-95">
                  <div className="flex items-center justify-between pb-3 border-b border-border/80 mb-4">
                    <span className="text-sm font-semibold text-foreground">Notifications</span>
                    <span className="text-xs text-muted-foreground">0 unread</span>
                  </div>
                  <div className="py-6 text-center">
                    <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-surface-subtle text-muted-foreground mb-2">
                      <Bell className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-semibold text-foreground">No notifications yet</p>
                    <p className="text-[11px] text-muted-foreground mt-1 max-w-[200px] mx-auto leading-relaxed">
                      Transaction confirmations, risk flags, and ledger alerts will appear here.
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* User Avatar Menu */}
            <div className="relative" ref={userMenuRef}>
              <button
                type="button"
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2.5 p-1 rounded-xl hover:bg-surface transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
                aria-label="User account menu"
              >
                <div className="h-8 w-8 rounded-xl bg-primary-subtle text-primary font-bold text-xs flex items-center justify-center border border-primary/20">
                  {getInitials(profile?.fullName)}
                </div>
                <div className="hidden sm:block text-left">
                  <span className="text-xs font-semibold text-foreground block leading-tight">
                    {profile?.fullName || 'User'}
                  </span>
                  <span className="text-[10px] text-muted-foreground block truncate max-w-[120px]">
                    {profile?.email || 'authenticated'}
                  </span>
                </div>
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-card p-2 shadow-elevated z-50 animate-in fade-in-0 zoom-in-95">
                  <div className="px-3 py-2 border-b border-border/80 mb-1">
                    <p className="text-xs font-semibold text-foreground truncate">
                      {profile?.fullName || 'User'}
                    </p>
                    <p className="text-[11px] text-muted-foreground truncate">{profile?.email}</p>
                    <div className="mt-1.5">
                      <Badge variant={roleBadgeVariant}>
                        {roleTitle} Role
                      </Badge>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setUserMenuOpen(false);
                      logout();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-destructive hover:bg-destructive-subtle transition-colors"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Content Body */}
        <main className="flex-1 p-4 sm:p-6 md:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
