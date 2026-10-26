import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { User } from 'oidc-client-ts';
import { userManager, loginRedirect, logoutRedirect } from './authService';
import { registerAuthInterceptors, identityApi, UserProfileResponse } from '@/api/client';

export interface AuthContextType {
  user: User | null;
  profile: UserProfileResponse | null;
  roles: string[];
  accountType: 'CUSTOMER' | 'MERCHANT' | 'ADMIN' | null;
  loading: boolean;
  isAuthenticated: boolean;
  login: (returnUrl?: string) => Promise<void>;
  logout: () => Promise<void>;
  setUserFromCallback: (user: User, profile: UserProfileResponse) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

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
    setUser(null);
    setProfile(null);
    await logoutRedirect();
  }, []);

  // Register in-memory token provider and 401 handler for central apiClient
  useEffect(() => {
    registerAuthInterceptors(
      () => user?.access_token || null,
      () => {
        // Trigger re-login on 401
        login(window.location.pathname);
      }
    );
  }, [user, login]);

  // Initial load check: since tokens are strictly in memory, user is null on initial page load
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

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        roles,
        accountType,
        loading,
        isAuthenticated: Boolean(user && !user.expired),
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
