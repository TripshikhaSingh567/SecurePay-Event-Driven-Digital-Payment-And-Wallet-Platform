import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { profileApi, SecurityActivityItem } from '@/api/client';
import { normalizePage } from '@/lib/pagination';
import { useToast } from '@/components/ui/Toast';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { EmptyState } from '@/components/ui/EmptyState';
import { formatRelativeTime, formatDateTime } from '@/lib/time';
import {
  User,
  Shield,
  KeyRound,
  ExternalLink,
  History,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
} from 'lucide-react';

export const ProfileSettingsPage: React.FC = () => {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [fullName, setFullName] = useState('');
  const [nameError, setNameError] = useState('');

  const {
    data: profile,
    isLoading: isProfileLoading,
    isError: isProfileError,
    error: profileError,
    refetch: refetchProfile,
  } = useQuery({
    queryKey: ['profile'],
    queryFn: () => profileApi.getProfile(),
  });

  const {
    data: securityActivity,
    isLoading: isActivityLoading,
    isError: isActivityError,
    error: activityError,
    refetch: refetchActivity,
  } = useQuery({
    queryKey: ['security-activity'],
    queryFn: () => profileApi.getSecurityActivity(),
  });

  const [prevProfileName, setPrevProfileName] = useState<string | undefined>(profile?.fullName);
  if (profile?.fullName !== prevProfileName) {
    setPrevProfileName(profile?.fullName);
    setFullName(profile?.fullName || '');
  }

  const updateProfileMutation = useMutation({
    mutationFn: (name: string) => profileApi.updateProfile({ fullName: name }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['profile'], updated);
      queryClient.invalidateQueries({ queryKey: ['profile'] });
      showToast({
        title: 'Profile Updated',
        description: 'Your full name has been updated successfully.',
        variant: 'success',
      });
      setNameError('');
    },
    onError: (err: Error) => {
      showToast({
        title: 'Update Failed',
        description: err.message || 'Unable to update profile name.',
        variant: 'destructive',
      });
    },
  });

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fullName.trim();
    if (!trimmed) {
      setNameError('Full name cannot be empty');
      return;
    }
    if (trimmed.length < 2) {
      setNameError('Full name must be at least 2 characters');
      return;
    }
    setNameError('');
    updateProfileMutation.mutate(trimmed);
  };

  const isNameChanged = profile?.fullName ? fullName.trim() !== profile.fullName : false;

  return (
    <div className="space-y-8 max-w-4xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Profile & Security Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your personal details, verify account type, and review security settings.
        </p>
      </div>

      {isProfileError && (
        <ErrorCard
          title="Failed to load profile"
          message={profileError instanceof Error ? profileError.message : 'Unknown error'}
          onRetry={() => refetchProfile()}
        />
      )}

      {/* Profile Details Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-primary-subtle text-primary flex items-center justify-center shrink-0">
              <User className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>Personal Information</CardTitle>
              <CardDescription>
                Your public identity and contact information.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {isProfileLoading ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-10 bg-surface-subtle rounded-xl" />
              <div className="h-10 bg-surface-subtle rounded-xl" />
            </div>
          ) : (
            <>
              <form onSubmit={handleSaveName} className="space-y-4">
                <div>
                  <label htmlFor="fullName" className="block text-xs font-semibold text-foreground mb-1.5">
                    Full Name
                  </label>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <div className="flex-1">
                      <Input
                        id="fullName"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          if (nameError) setNameError('');
                        }}
                        placeholder="Your full name"
                        className={nameError ? 'border-destructive focus-visible:ring-destructive' : ''}
                      />
                      {nameError && (
                        <p className="text-xs text-destructive mt-1">{nameError}</p>
                      )}
                    </div>
                    <Button
                      type="submit"
                      disabled={!isNameChanged || updateProfileMutation.isPending}
                      className="shrink-0"
                    >
                      {updateProfileMutation.isPending ? 'Saving...' : 'Save Name'}
                    </Button>
                  </div>
                </div>
              </form>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-border/70">
                {/* Email Read-only */}
                <div>
                  <span className="block text-xs font-semibold text-foreground mb-1">
                    Email Address
                  </span>
                  <div className="p-2.5 rounded-xl bg-surface border border-border text-sm text-foreground font-mono">
                    {profile?.email || '—'}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Managed by Keycloak SSO. Email change is <em>Planned</em>.
                  </p>
                </div>

                {/* Account Type & Status */}
                <div>
                  <span className="block text-xs font-semibold text-foreground mb-1">
                    Account Classification
                  </span>
                  <div className="p-2.5 rounded-xl bg-surface border border-border flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="default" className="text-xs">
                        {profile?.accountType || 'CUSTOMER'}
                      </Badge>
                      <Badge variant="successful" className="text-xs">
                        ACTIVE
                      </Badge>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      Member since {profile?.createdAt ? formatDateTime(profile.createdAt).split(',')[0] : '—'}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1">
                    Classification determines ledger features and available portal routes.
                  </p>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Security & Multi-Factor Authentication Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>Account Security & Multi-Factor Auth</CardTitle>
              <CardDescription>
                Two-factor authentication status and security credentials.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <div className="p-4 rounded-2xl bg-surface border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="h-9 w-9 rounded-xl bg-card border border-border flex items-center justify-center shrink-0 mt-0.5">
                <KeyRound className="h-4 w-4 text-primary" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-semibold text-foreground">
                    TOTP Authenticator App (MFA)
                  </h4>
                  {profile?.mfaEnabled === true ? (
                    <Badge variant="successful" className="flex items-center gap-1 text-[11px]">
                      <CheckCircle2 className="h-3 w-3" /> Enabled
                    </Badge>
                  ) : profile?.mfaEnabled === false ? (
                    <Badge variant="held" className="flex items-center gap-1 text-[11px]">
                      <AlertTriangle className="h-3 w-3" /> Not enabled
                    </Badge>
                  ) : (
                    <Badge variant="secondary" className="flex items-center gap-1 text-[11px]">
                      <HelpCircle className="h-3 w-3" /> Unknown
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed max-w-xl">
                  {profile?.mfaEnabled === true
                    ? 'Your account is secured with time-based one-time password (TOTP) two-factor verification.'
                    : profile?.mfaEnabled === false
                    ? 'Two-factor authentication is required for browser login. Register or manage your TOTP authenticator app (Google Authenticator, Microsoft Authenticator, etc.) in the Keycloak console.'
                    : 'MFA status is currently unavailable from Keycloak. You can inspect or manage your security credentials in the Keycloak console.'}
                </p>
              </div>
            </div>

            <a
              href="http://localhost:8080/realms/securepay/account"
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0"
            >
              <Button variant="outline" size="sm" className="flex items-center gap-1.5 w-full sm:w-auto">
                <span>{profile?.mfaEnabled === true ? 'Manage Authenticator' : 'Set up Authenticator'}</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Recent Security Activity Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-surface-subtle text-muted-foreground flex items-center justify-center shrink-0">
              <History className="h-5 w-5" />
            </div>
            <div>
              <CardTitle>Recent Security Activity</CardTitle>
              <CardDescription>
                Auditable log of account events such as registration and profile updates.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {isActivityError && (
            <ErrorCard
              title="Failed to load security activity"
              message={activityError instanceof Error ? activityError.message : 'Unknown error'}
              onRetry={() => refetchActivity()}
            />
          )}

          {(() => {
            const activities = normalizePage<SecurityActivityItem>(securityActivity).items;
            const hasAnyIp = activities.some((act) => Boolean(act.ip));

            if (isActivityLoading) {
              return (
                <div className="space-y-3 animate-pulse">
                  <div className="h-10 bg-surface-subtle rounded-xl" />
                  <div className="h-10 bg-surface-subtle rounded-xl" />
                  <div className="h-10 bg-surface-subtle rounded-xl" />
                </div>
              );
            }

            if (!isActivityError && activities.length === 0) {
              return (
                <EmptyState
                  icon={Shield}
                  title="No security activity recorded"
                  description="Account lifecycle events (such as registration and profile updates) will appear here."
                />
              );
            }

            return (
              <div className="rounded-2xl border border-border overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-surface/70 border-b border-border text-muted-foreground font-semibold">
                      <tr>
                        <th className="py-3 px-4">Event</th>
                        <th className="py-3 px-4">Outcome</th>
                        {hasAnyIp && <th className="py-3 px-4">IP Address</th>}
                        <th className="py-3 px-4 text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/60">
                      {activities.map((act) => (
                        <tr key={act.id} className="hover:bg-surface/30 transition-colors">
                          <td className="py-3 px-4 font-medium text-foreground">
                            {act.eventType}
                          </td>
                          <td className="py-3 px-4">
                            <Badge
                              variant={act.outcome === 'SUCCESS' ? 'successful' : 'failed'}
                              className="text-[10px] px-1.5 py-0"
                            >
                              {act.outcome}
                            </Badge>
                          </td>
                          {hasAnyIp && (
                            <td className="py-3 px-4 font-mono text-muted-foreground">
                              {act.ip || '—'}
                            </td>
                          )}
                          <td
                            className="py-3 px-4 text-right text-muted-foreground whitespace-nowrap"
                            title={formatDateTime(act.createdAt)}
                          >
                            {formatRelativeTime(act.createdAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}
        </CardContent>
      </Card>
    </div>
  );
};
