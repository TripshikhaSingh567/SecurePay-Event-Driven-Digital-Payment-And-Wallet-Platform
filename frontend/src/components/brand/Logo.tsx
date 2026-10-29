import React, { useId } from 'react';
import { cn } from '@/lib/utils';

export interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  tone?: 'default' | 'light';
  caption?: string;
  className?: string;
}

export const Logo: React.FC<LogoProps> = ({
  size = 32,
  showWordmark = true,
  tone = 'default',
  caption,
  className,
}) => {
  const rawId = useId();
  const gradId = `sp-bg-${rawId.replace(/:/g, '')}`;
  const isLight = tone === 'light';

  return (
    <div className={cn('inline-flex items-center gap-2.5', className)}>
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 48 48"
        width={size}
        height={size}
        role="img"
        aria-label="SecurePay"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={gradId} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#7B7BF7" />
            <stop offset="1" stopColor="#4A3FD0" />
          </linearGradient>
        </defs>
        <rect width="48" height="48" rx="13" fill={`url(#${gradId})`} />
        <path
          d="M24 8.5 36.5 13.4V24.2C36.5 31.3 31.4 37.1 24 39.5 16.6 37.1 11.5 31.3 11.5 24.2V13.4Z"
          fill="#FFFFFF"
          fillOpacity="0.16"
        />
        <path
          d="M30.6 18.2C30.6 15.4 27.7 14 24 14 20.2 14 17.4 15.6 17.4 18.5 17.4 21.6 20.5 22.4 24 23.4 27.6 24.4 30.6 25.4 30.6 28.7 30.6 31.7 27.6 33.4 24 33.4 20.2 33.4 17.4 31.9 17.4 29.4"
          fill="none"
          stroke="#FFFFFF"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="35.2" cy="12.8" r="3.4" fill="#34D399" stroke="#4A3FD0" strokeWidth="1.6" />
      </svg>
      {showWordmark && (
        <div className="flex flex-col leading-tight">
          <span
            className={cn(
              'font-semibold tracking-tight',
              size >= 40 ? 'text-2xl' : size >= 32 ? 'text-xl' : 'text-lg'
            )}
          >
            <span className={isLight ? 'text-white' : 'text-foreground'}>Secure</span>
            <span className={isLight ? 'text-white' : 'text-primary'}>Pay</span>
          </span>
          {caption && (
            <span
              className={cn(
                'text-[10px] font-semibold uppercase tracking-wider',
                isLight ? 'text-white/70' : 'text-muted-foreground'
              )}
            >
              {caption}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
