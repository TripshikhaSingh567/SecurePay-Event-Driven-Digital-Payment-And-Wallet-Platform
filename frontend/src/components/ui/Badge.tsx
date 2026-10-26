import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground',
        secondary: 'bg-secondary text-secondary-foreground',
        outline: 'border border-border text-foreground',
        // Domain status variants
        successful: 'bg-emerald-50 text-emerald-700 border border-emerald-200/80',
        failed: 'bg-red-50 text-red-700 border border-red-200/80',
        pending: 'bg-amber-50 text-amber-700 border border-amber-200/80',
        refunded: 'bg-indigo-50 text-indigo-700 border border-indigo-200/80',
        held: 'bg-orange-50 text-orange-700 border border-orange-200/80',
        reversed: 'bg-slate-100 text-slate-700 border border-slate-200/80',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  statusDot?: boolean;
}

export function Badge({ className, variant, statusDot, children, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props}>
      {statusDot && (
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            variant === 'successful' && 'bg-emerald-500',
            variant === 'failed' && 'bg-red-500',
            variant === 'pending' && 'bg-amber-500 animate-pulse',
            variant === 'refunded' && 'bg-indigo-500',
            variant === 'held' && 'bg-orange-500',
            variant === 'reversed' && 'bg-slate-500',
            !variant && 'bg-primary'
          )}
          aria-hidden="true"
        />
      )}
      {children}
    </div>
  );
}
