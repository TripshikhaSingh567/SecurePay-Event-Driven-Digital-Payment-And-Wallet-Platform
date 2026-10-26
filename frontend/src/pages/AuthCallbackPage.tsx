import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { handleCallback, popReturnUrl } from '@/auth/authService';
import { identityApi } from '@/api/client';
import { useAuth } from '@/auth/AuthContext';
import { Loader2, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';

export const AuthCallbackPage: React.FC = () => {
  const navigate = useNavigate();
  const { setUserFromCallback } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    async function processAuth() {
      try {
        const user = await handleCallback();
        if (!user || !user.access_token) {
          throw new Error('No access token received from authentication provider');
        }

        // Fetch user profile from backend /api/me
        const profile = await identityApi.getMe(user.access_token);
        setUserFromCallback(user, profile);

        // Check for preserved return URL
        const savedUrl = popReturnUrl();
        if (savedUrl && !savedUrl.startsWith('/login') && !savedUrl.startsWith('/auth/callback')) {
          navigate(savedUrl, { replace: true });
          return;
        }

        // Default role-based routing
        const roles = profile.roles || [];
        if (roles.includes('ADMIN')) {
          navigate('/admin', { replace: true });
        } else if (profile.accountType === 'MERCHANT' || roles.includes('MERCHANT')) {
          navigate('/merchant', { replace: true });
        } else {
          navigate('/app', { replace: true });
        }
      } catch (err: unknown) {
        console.error('Authentication callback failed:', err);
        const message = err instanceof Error ? err.message : 'An unexpected error occurred during sign-in';
        setError(message);
      }
    }

    processAuth();
  }, [navigate, setUserFromCallback]);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface p-4">
        <div className="max-w-md w-full rounded-2xl border border-destructive/20 bg-card p-8 shadow-elevated text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive-subtle text-destructive mb-4">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="text-xl font-bold text-foreground">Authentication Failed</h2>
          <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
            {error}
          </p>
          <div className="mt-6 flex flex-col gap-2">
            <Button onClick={() => navigate('/login', { replace: true })}>
              Return to Sign In
            </Button>
            <Button variant="ghost" onClick={() => navigate('/', { replace: true })}>
              Back to Home
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-surface p-4 text-center">
      <div className="h-12 w-12 rounded-2xl bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-soft mb-4">
        SP
      </div>
      <div className="flex items-center gap-2.5 text-base font-semibold text-foreground">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
        <span>Completing SecurePay sign-in...</span>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Setting up your secure in-memory session.
      </p>
    </div>
  );
};
