import React from 'react';
import { AlertTriangle } from 'lucide-react';

interface MaintenanceBannerProps {
  message?: string;
  className?: string;
}

export const MaintenanceBanner: React.FC<MaintenanceBannerProps> = ({
  message = 'Payments are temporarily paused for maintenance',
  className = '',
}) => {
  return (
    <div
      role="alert"
      className={`p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-900 flex items-start gap-3 animate-in fade-in-50 ${className}`}
    >
      <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
      <div className="space-y-0.5">
        <h4 className="font-semibold text-sm text-amber-900">{message}</h4>
        <p className="text-xs text-amber-800/90 leading-relaxed">
          The platform administrator has temporarily paused money-moving operations. No funds will be deducted. Please check back shortly.
        </p>
      </div>
    </div>
  );
};

export default MaintenanceBanner;
