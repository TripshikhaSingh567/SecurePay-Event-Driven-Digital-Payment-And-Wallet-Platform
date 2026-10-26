import React, { useEffect, useRef } from 'react';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/ui/Button';
import { ShieldAlert, LogOut, ArrowRight, Loader2 } from 'lucide-react';
import { Link } from 'react-router-dom';

export interface ProtectedRouteProps {
  requiredRole?: 'CUSTOMER' | 'MERCHANT' | 'ADMIN' | string;
  children: React.ReactNode;
}

export const ForbiddenPage: React.FC<{
  requiredRole?: string;
  userRoles: string[];
  accountType: string | null;
  onLogout: () => void;
}> = ({ requiredRole, accountType, onLogout }) => {
  const getDestination = () => {
    if (accountType === 'ADMIN') return '/admin';
    if (accountType === 'MERCHANT') return '/merchant';
    return '/app';
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="max-w-md w-full bg-card rounded-2xl border border-border p-8 shadow-elevated text-center animate-in fade-in-50">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive-subtle text-destructive mb-6">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          403 - Access Denied
        </h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          Your current account role does not have authorization to view this area.
          {requiredRole && (
            <span className="block mt-1 font-medium text-foreground">
              Required access level: <code className="bg-surface px-1.5 py-0.5 rounded text-xs">{requiredRole}</code>
            </span>
          )}
        </p>

        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Link to={getDestination()} className="flex-1">
            <Button variant="default" className="w-full">
              Go to Your Dashboard
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
          <Button variant="outline" onClick={onLogout} className="flex-1">
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </div>

        <p className="mt-6 text-xs text-muted-foreground">
          Backend authorization enforced. If you require this role, please contact an administrator.
        </p>
      </div>
    </div>
  );
};

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ requiredRole, children }) => {
  const { isAuthenticated, loading, roles, accountType, login, logout } = useAuth();
  const hasTriggeredLogin = useRef(false);

  useEffect(() => {
    // If auth loading finished and user is not authenticated in memory,
    // trigger redirect to Keycloak SSO session
    if (!loading && !isAuthenticated && !hasTriggeredLogin.current) {
      hasTriggeredLogin.current = true;
      const returnUrl = window.location.pathname + window.location.search;
      login(returnUrl);
    }
  }, [loading, isAuthenticated, login]);

  if (loading || !isAuthenticated) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-surface p-4 text-center">
        <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-soft mb-4">
          SP
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          <span>Verifying SecurePay session...</span>
        </div>
      </div>
    );
  }

  // Role validation check
  if (requiredRole) {
    const hasRole =
      roles.map((r) => r.toUpperCase()).includes(requiredRole.toUpperCase()) ||
      (accountType && accountType.toUpperCase() === requiredRole.toUpperCase());

    if (!hasRole) {
      return (
        <ForbiddenPage
          requiredRole={requiredRole}
          userRoles={roles}
          accountType={accountType}
          onLogout={logout}
        />
      );
    }
  }

  return <>{children}</>;
};
