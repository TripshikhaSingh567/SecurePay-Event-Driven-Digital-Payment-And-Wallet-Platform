import React from 'react';
import { Button } from '@/components/ui/Button';
import { Logo } from '@/components/brand/Logo';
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
        <div className="flex justify-center mb-6">
          <Logo size={40} showWordmark={true} />
        </div>

        <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive-subtle text-destructive mb-4">
          <ShieldAlert className="h-6 w-6" aria-hidden="true" />
        </div>

        <h1 className="text-xl font-bold tracking-tight text-foreground">
          Unable to continue your session
        </h1>

        <p className="mt-2 text-sm text-muted-foreground leading-relaxed">
          {message || 'Your session expired or could not be renewed. Please sign in again.'}
        </p>

        {correlationId && (
          <div className="mt-4 p-2.5 bg-surface rounded-xl border border-border flex items-center justify-between text-left">
            <div className="overflow-hidden mr-2">
              <span className="text-[10px] uppercase font-semibold text-muted-foreground tracking-wider block">
                Reference ID
              </span>
              <span className="font-mono text-[11px] text-foreground truncate block font-medium">
                {correlationId}
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              className="h-7 px-2 text-xs shrink-0"
              title="Copy Reference ID"
            >
              {copied ? (
                <span className="flex items-center gap-1 text-emerald-600 font-medium text-[11px]">
                  <Check className="h-3 w-3" />
                  Copied
                </span>
              ) : (
                <span className="flex items-center gap-1 text-muted-foreground hover:text-foreground text-[11px]">
                  <Copy className="h-3 w-3" />
                  Copy
                </span>
              )}
            </Button>
          </div>
        )}

        <div className="mt-6 flex flex-col sm:flex-row gap-3">
          <Button variant="default" onClick={onRetry} className="flex-1">
            <RefreshCw className="mr-2 h-4 w-4" />
            Try Again
          </Button>
          <Button variant="outline" onClick={onSignOut} className="flex-1">
            <LogOut className="mr-2 h-4 w-4" />
            Sign Out
          </Button>
        </div>
      </div>
    </div>
  );
};
