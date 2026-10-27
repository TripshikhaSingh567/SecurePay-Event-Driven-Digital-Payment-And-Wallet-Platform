import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from 'oidc-client-ts';
import { userManager, loginRedirect, logoutRedirect } from './authService';
import {
  registerAuthInterceptors,
  identityApi,
  UserProfileResponse,
  AuthErrorInfo,
  AUTH_RETRY_SESSION_KEY,
} from '@/api/client';
import { SessionErrorScreen } from '@/components/auth/SessionErrorScreen';

export interface AuthContextType {
  user: User | null;
  profile: UserProfileResponse | null;
  roles: string[];
  accountType: 'CUSTOMER' | 'MERCHANT' | 'ADMIN' | null;
  loading: boolean;
  isAuthenticated: boolean;
  sessionLoopError: AuthErrorInfo | null;
  clearSessionLoopError: () => void;
  login: (returnUrl?: string) => Promise<void>;
  logout: () => Promise<void>;
  setUserFromCallback: (user: User, profile: UserProfileResponse) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [sessionLoopError, setSessionLoopError] = useState<AuthErrorInfo | null>(null);

  // Extract roles from profile or token claims
  const roles: string[] = React.useMemo(() => {
    if (profile?.roles && profile.roles.length > 0) {
      return profile.roles;
    }
    if (user?.profile) {
      const realmAccess = (user.profile as Record<string, unknown>).realm_access as { roles?: string[] } | undefined;
      if (realmAccess?.roles) {
        return realmAccess.roles;
      }
    }
    return [];
  }, [profile, user]);

  // Derive active account type
  const accountType: 'CUSTOMER' | 'MERCHANT' | 'ADMIN' | null = React.useMemo(() => {
    if (roles.includes('ADMIN')) return 'ADMIN';
    if (profile?.accountType) return profile.accountType;
    if (roles.includes('MERCHANT')) return 'MERCHANT';
    if (roles.includes('CUSTOMER')) return 'CUSTOMER';
    return null;
  }, [roles, profile]);

  const login = useCallback(async (returnUrl?: string) => {
    await loginRedirect(returnUrl);
  }, []);

  const logout = useCallback(async () => {
    try {
      sessionStorage.removeItem(AUTH_RETRY_SESSION_KEY);
    } catch {
      // ignore
    }
    setUser(null);
    setProfile(null);
    setSessionLoopError(null);
    await logoutRedirect();
  }, []);

  const clearSessionLoopError = useCallback(() => {
    try {
      sessionStorage.removeItem(AUTH_RETRY_SESSION_KEY);
    } catch {
      // ignore
    }
    setSessionLoopError(null);
  }, []);

  // Register central 401 interceptor & loop guard handler
  useEffect(() => {
    registerAuthInterceptors(
      null, // uses getAccessToken directly from userManager at request time
      () => {
        // Trigger re-login on first 401 in session
        login(window.location.pathname);
      },
      (errorInfo) => {
        // On second 401 in session: STOP redirecting and display error screen
        setSessionLoopError(errorInfo);
      }
    );
  }, [login]);

  // Initial load check: load stored user from in-memory userManager
  useEffect(() => {
    userManager.getUser().then((storedUser) => {
      if (storedUser && !storedUser.expired) {
        setUser(storedUser);
        identityApi
          .getMe(storedUser.access_token)
          .then((prof) => setProfile(prof))
          .catch(() => {
            // Error loading profile; will rely on token claims
          })
          .finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });
  }, []);

  const setUserFromCallback = useCallback((newUser: User, newProfile: UserProfileResponse) => {
    setUser(newUser);
    setProfile(newProfile);
    setLoading(false);
  }, []);

  // If a second 401 occurred in this session, render the Loop Guard error screen
  if (sessionLoopError) {
    return (
      <SessionErrorScreen
        correlationId={sessionLoopError.correlationId}
        message={sessionLoopError.message}
        onRetry={async () => {
          clearSessionLoopError();
          await login(window.location.pathname);
        }}
        onSignOut={logout}
      />
    );
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        roles,
        accountType,
        loading,
        isAuthenticated: Boolean(user && !user.expired),
        sessionLoopError,
        clearSessionLoopError,
        login,
        logout,
        setUserFromCallback,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
