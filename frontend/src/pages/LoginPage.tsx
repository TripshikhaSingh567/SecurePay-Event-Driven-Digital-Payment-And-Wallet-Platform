import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { ShieldCheck, ArrowRight, Lock, CheckCircle2 } from 'lucide-react';

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSignIn = async () => {
    setIsSubmitting(true);
    try {
      await login();
    } catch (err) {
      console.error('Failed to initiate login redirect:', err);
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center bg-surface px-4 py-12 relative overflow-hidden">
      {/* Background soft glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[350px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />

      {/* Brand Header */}
      <div className="mb-8 text-center relative z-10">
        <Link to="/" className="inline-flex items-center gap-2.5 mb-3 group">
          <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center text-primary-foreground font-bold shadow-soft group-hover:scale-105 transition-transform">
            SP
          </div>
          <span className="text-xl font-bold tracking-tight text-foreground">SecurePay</span>
        </Link>
        <p className="text-sm text-muted-foreground">High-reliability digital wallet & payment platform</p>
      </div>

      <Card className="w-full max-w-md shadow-card relative z-10 border-border/80">
        <CardContent className="pt-8 pb-8 px-6 sm:px-8">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Sign in to your account</h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Secure authentication via Keycloak OpenID Connect & PKCE S256
            </p>
          </div>

          {/* Email verification notice */}
          <div className="mb-6 flex items-start gap-3 rounded-xl bg-primary-subtle/70 border border-primary/20 p-3.5 text-xs text-foreground">
            <CheckCircle2 className="h-4 w-4 text-primary shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold text-primary">Verified your email?</span>{' '}
              Click below to proceed to the secure authentication portal.
            </div>
          </div>

          <div className="space-y-4">
            <Button
              size="lg"
              className="w-full text-base font-semibold group"
              onClick={handleSignIn}
              isLoading={isSubmitting}
            >
              <Lock className="mr-2 h-4 w-4 text-primary-foreground/80" />
              Sign in with Keycloak SSO
              <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Button>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-card px-3 text-muted-foreground font-medium">New to SecurePay?</span>
              </div>
            </div>

            <Link to="/register" className="block w-full">
              <Button variant="outline" size="lg" className="w-full">
                Create a test account
              </Button>
            </Link>
          </div>

          <div className="mt-8 pt-6 border-t border-border/60 text-center">
            <div className="flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-primary" />
              <span>Strict in-memory token security. No tokens stored on disk.</span>
            </div>
          </div>
        </CardContent>
      </Card>

      <footer className="mt-8 text-center text-xs text-muted-foreground relative z-10">
        Test-mode demonstration platform. No real money or banking rails involved.
      </footer>
    </div>
  );
};
