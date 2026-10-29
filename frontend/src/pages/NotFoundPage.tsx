import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/brand/Logo';
import { FileQuestion, ArrowRight } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 shadow-elevated text-center">
        <div className="flex justify-center mb-6">
          <Logo size={40} showWordmark={true} />
        </div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-subtle text-muted-foreground mb-4">
          <FileQuestion className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Page Not Found</h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          The page you requested does not exist or has been moved.
        </p>

        <div className="mt-8 flex justify-center">
          <Link to="/">
            <Button>
              Return to Homepage
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
};
