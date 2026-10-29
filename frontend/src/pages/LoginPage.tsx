import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/auth/AuthContext';
import { Button } from '@/components/ui/Button';
import { Card, CardContent } from '@/components/ui/Card';
import { Logo } from '@/components/brand/Logo';
import { Lock } from 'lucide-react';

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
        <Link to="/" className="inline-flex items-center gap-2.5 mb-2 group">
          <Logo size={40} showWordmark={true} />
        </Link>
      </div>

      <Card className="w-full max-w-md shadow-card relative z-10 border-border/80">
        <CardContent className="pt-8 pb-8 px-6 sm:px-8">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Welcome back</h1>
            <p className="text-sm text-muted-foreground mt-1.5">
              Sign in to continue to your account.
            </p>
          </div>

          <div className="space-y-4">
            <Button
              size="lg"
              className="w-full text-base font-semibold"
              onClick={handleSignIn}
              isLoading={isSubmitting}
            >
              <Lock className="mr-2 h-4 w-4 text-primary-foreground/80" />
              Sign in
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
                Create account
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
