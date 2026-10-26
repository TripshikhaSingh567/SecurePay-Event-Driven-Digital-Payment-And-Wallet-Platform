import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { FileQuestion, ArrowRight } from 'lucide-react';

export const NotFoundPage: React.FC = () => {
  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="max-w-md w-full rounded-2xl border border-border bg-card p-8 shadow-elevated text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-subtle text-muted-foreground mb-6">
          <FileQuestion className="h-7 w-7" />
        </div>
        <span className="text-xs font-semibold uppercase tracking-wider text-primary">Error 404</span>
        <h1 className="text-2xl font-bold tracking-tight text-foreground mt-1">Page Not Found</h1>
        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          The page or resource you requested does not exist or has been moved.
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
