import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Clock, ArrowLeft, Layers } from 'lucide-react';

export interface ComingSoonPageProps {
  featureName: string;
  phase: string;
  description: string;
  returnPath: string;
}

export const ComingSoonPage: React.FC<ComingSoonPageProps> = ({
  featureName,
  phase: _phase,
  description,
  returnPath,
}) => {
  const navigate = useNavigate();

  return (
    <div className="py-8 max-w-2xl mx-auto animate-in fade-in-50">
      <Card className="shadow-card border-border/80">
        <CardContent className="pt-10 pb-10 px-6 sm:px-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-subtle text-primary mb-6 border border-primary/20">
            <Clock className="h-7 w-7" />
          </div>

          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-surface border border-border text-muted-foreground mb-3">
            <Layers className="h-3.5 w-3.5 text-primary" />
            <span>Planned feature</span>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            {featureName} is Coming Soon
          </h2>

          <p className="mt-3 text-sm text-muted-foreground leading-relaxed max-w-md mx-auto">
            {description}
          </p>

          <div className="mt-8">
            <Button variant="outline" onClick={() => navigate(returnPath)}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Return to Dashboard
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
