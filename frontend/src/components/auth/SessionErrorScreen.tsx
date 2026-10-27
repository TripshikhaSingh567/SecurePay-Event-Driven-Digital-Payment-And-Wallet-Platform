import React from 'react';
import { Button } from '@/components/ui/Button';
import { ShieldAlert, LogOut, RefreshCw, Copy, Check } from 'lucide-react';

export interface SessionErrorScreenProps {
  correlationId?: string;
  message?: string;
  onRetry: () => void;
  onSignOut: () => void;
}

export const SessionErrorScreen: React.FC<SessionErrorScreenProps> = ({
  correlationId,
  message,
  onRetry,
  onSignOut,
}) => {
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    if (correlationId) {
      navigator.clipboard.writeText(correlationId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-surface p-4">
      <div className="max-w-md w-full bg-card rounded-2xl border border-destructive/20 p-8 shadow-elevated text-center animate-in fade-in-50">
        <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-destructive-subtle text-destructive mb-6">
          <ShieldAlert className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Session Authentication Error
        </h1>

        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          {message ||
            'Your session could not be renewed automatically. Automatic redirects have been stopped to prevent an infinite loop.'}
        </p>

        {correlationId && (
          <div className="mt-4 p-3 bg-surface rounded-xl border border-border flex items-center justify-between text-left">
            <div className="overflow-hidden mr-2">
              <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider block">
                Correlation ID
              </span>
              <span className="font-mono text-xs text-foreground truncate block font-medium">
                {correlationId}
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              className="h-8 px-2 text-xs shrink-0"
              title="Copy correlation ID"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        )}

        <div className="mt-8 flex flex-col sm:flex-row gap-3">
          <Button variant="default" onClick={onRetry} className="flex-1">
            <RefreshCw className="mr-2 h-4 w-4" />
            Retry
          </Button>
          <Button variant="outline" onClick={onSignOut} className="flex-1">
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </div>

        <p className="mt-6 text-xs text-muted-foreground">
          Tokens are kept strictly in memory for security. If the problem persists, please sign out and log back in.
        </p>
      </div>
    </div>
  );
};
