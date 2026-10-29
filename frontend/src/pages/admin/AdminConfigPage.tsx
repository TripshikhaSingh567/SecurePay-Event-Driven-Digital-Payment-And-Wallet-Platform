import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import { useToast } from '@/components/ui/Toast';
import { adminConfigApi, AdminConfigItem, ApiError } from '@/api/client';
import {
  SUPPORTED_CONFIG_META,
  validateConfigValue,
  SupportedConfigKey,
  formatConfigDisplayValue,
  formatAllowedRange,
} from '@/lib/configValidation';
import { parseRupeesToPaise, formatINR } from '@/lib/money';
import { formatDateTime } from '@/lib/time';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  Sliders,
  RefreshCw,
  AlertTriangle,
  Edit,
  Power,
} from 'lucide-react';

export const AdminConfigPage: React.FC = () => {
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  // Queries
  const {
    data: configs,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['adminConfigs'],
    queryFn: () => adminConfigApi.getAll(),
    enabled: isAuthReady,
    retry: 2,
  });

  // Edit Modal State
  const [editingItem, setEditingItem] = useState<AdminConfigItem | null>(null);
  const [inputValue, setInputValue] = useState<string>('');
  const [validationError, setValidationError] = useState<string | null>(null);
  const [confirmingEdit, setConfirmingEdit] = useState<boolean>(false);
  const [pendingPaiseValue, setPendingPaiseValue] = useState<string>('');

  // Maintenance Toggle Warning Modal State
  const [maintenanceModalOpen, setMaintenanceModalOpen] = useState<boolean>(false);

  // Update Mutation
  const updateMutation = useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      adminConfigApi.update(key, { value }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['adminConfigs'] });
      const meta = SUPPORTED_CONFIG_META[updated.configKey as SupportedConfigKey];
      showToast({
        title: 'Settings updated',
        description: `Successfully updated ${meta?.label || updated.configKey}`,
        variant: 'success',
      });
      setEditingItem(null);
      setConfirmingEdit(false);
      setMaintenanceModalOpen(false);
    },
    onError: (err: ApiError) => {
      showToast({
        title: 'Update failed',
        description: err.message || 'Failed to update setting.',
        variant: 'destructive',
      });
    },
  });

  const maintenanceConfig = configs?.find((c) => c.configKey === 'ops.maintenance_mode');
  const isMaintenanceActive = maintenanceConfig?.configValue === 'true';

  const handleStartEdit = (item: AdminConfigItem) => {
    setEditingItem(item);
    setValidationError(null);
    setConfirmingEdit(false);

    const meta = SUPPORTED_CONFIG_META[item.configKey as SupportedConfigKey];
    if (meta?.type === 'money_minor') {
      const rupees = (Number(item.configValue) / 100).toFixed(2);
      setInputValue(rupees);
      setPendingPaiseValue(item.configValue);
    } else {
      setInputValue(item.configValue);
      setPendingPaiseValue(item.configValue);
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;

    const meta = SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey];

    let valueToSend = inputValue.trim();

    if (meta?.type === 'money_minor') {
      const parsed = parseRupeesToPaise(inputValue);
      if (!parsed.valid) {
        setValidationError(parsed.error || 'Please enter a valid amount in rupees.');
        return;
      }
      const validation = validateConfigValue(editingItem.configKey, String(parsed.paise));
      if (!validation.isValid) {
        setValidationError(validation.error || 'Invalid amount.');
        return;
      }
      valueToSend = String(parsed.paise);
      setPendingPaiseValue(valueToSend);
    } else {
      const validation = validateConfigValue(editingItem.configKey, valueToSend);
      if (!validation.isValid) {
        setValidationError(validation.error || 'Invalid value.');
        return;
      }
      setPendingPaiseValue(valueToSend);
    }

    if (!confirmingEdit) {
      setConfirmingEdit(true);
      return;
    }

    updateMutation.mutate({ key: editingItem.configKey, value: pendingPaiseValue });
  };

  const handleToggleMaintenance = () => {
    const nextVal = isMaintenanceActive ? 'false' : 'true';
    updateMutation.mutate({ key: 'ops.maintenance_mode', value: nextVal });
  };

  return (
    <div className="space-y-6 animate-in fade-in-50">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Sliders className="h-6 w-6 text-primary" />
            Settings &amp; limits
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Platform transfer limits, safety review rules, and maintenance controls.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isRefetching || isLoading}
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${isRefetching ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Prominent Maintenance Mode Control Card */}
      <Card
        className={`border-2 transition-colors ${
          isMaintenanceActive
            ? 'border-amber-500 bg-amber-500/10'
            : 'border-border bg-card'
        }`}
      >
        <CardContent className="p-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div
                className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                  isMaintenanceActive
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-surface text-muted-foreground'
                }`}
              >
                <Power className="h-5 w-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h3 className="font-semibold text-base text-foreground">
                    Pause payments (maintenance mode)
                  </h3>
                  <Badge variant={isMaintenanceActive ? 'held' : 'successful'} statusDot>
                    {isMaintenanceActive ? 'Active (payments paused)' : 'Inactive (normal)'}
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl">
                  Stops new transfers and payments while maintenance is underway.
                </p>
              </div>
            </div>

            <Button
              variant={isMaintenanceActive ? 'default' : 'destructive'}
              size="sm"
              onClick={() => setMaintenanceModalOpen(true)}
              disabled={updateMutation.isPending || isLoading}
              className="shrink-0"
            >
              <Power className="h-4 w-4 mr-1.5" />
              {isMaintenanceActive ? 'Resume payments' : 'Pause payments'}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Main Configurations Table */}
      {isError ? (
        <ErrorCard
          title="Failed to load settings"
          message={(error as ApiError)?.message || 'Could not retrieve settings. Please try again.'}
          correlationId={(error as ApiError)?.correlationId}
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <Card className="border-border p-6 space-y-3">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      ) : (
        <Card className="border-border overflow-hidden">
          <CardHeader className="pb-3 border-b border-border bg-surface">
            <CardTitle className="text-base">Limits &amp; review settings</CardTitle>
            <CardDescription>
              Changes take effect immediately without restarting the service.
            </CardDescription>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <th className="py-3 px-4">Setting</th>
                  <th className="py-3 px-4">Current value</th>
                  <th className="py-3 px-4">Allowed range</th>
                  <th className="py-3 px-4">Last updated</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {configs?.map((item) => {
                  const meta = SUPPORTED_CONFIG_META[item.configKey as SupportedConfigKey];
                  const displayValue = formatConfigDisplayValue(item.configKey, item.configValue);

                  return (
                    <tr key={item.configKey} className="hover:bg-surface/50 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-foreground text-sm">
                          {meta?.label || item.configKey}
                        </div>
                        <div className="font-mono text-xs text-muted-foreground mt-0.5">
                          {item.configKey}
                        </div>
                        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                          {meta?.description || item.description}
                        </p>
                      </td>

                      <td className="py-3 px-4">
                        <span className="font-bold text-foreground tabular-nums text-sm">
                          {displayValue}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {formatAllowedRange(meta)}
                      </td>

                      <td className="py-3 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        <div>{item.updatedAt ? formatDateTime(item.updatedAt) : 'Default'}</div>
                        <span className="text-[11px] block mt-0.5">
                          by: {item.updatedBy || 'System'}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleStartEdit(item)}
                        >
                          <Edit className="h-3.5 w-3.5 mr-1" />
                          Edit
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Edit Config Parameter Dialog */}
      <Dialog
        open={!!editingItem}
        onOpenChange={(open) => {
          if (!open) {
            setEditingItem(null);
            setConfirmingEdit(false);
          }
        }}
        title={`Edit ${SUPPORTED_CONFIG_META[editingItem?.configKey as SupportedConfigKey]?.label || 'Setting'}`}
        description="Verify the new value before saving."
      >
        {editingItem && (
          <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
            {/* Meta info */}
            <div className="p-3.5 rounded-xl bg-surface border border-border space-y-2">
              <div>
                <span className="font-semibold text-foreground text-sm block">
                  {SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey]?.label || editingItem.configKey}
                </span>
                <span className="font-mono text-[11px] text-muted-foreground block mt-0.5">
                  {editingItem.configKey}
                </span>
              </div>
              <p className="text-muted-foreground">
                {SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey]?.description || editingItem.description}
              </p>
              <div className="text-muted-foreground pt-1 border-t border-border flex justify-between">
                <span>Allowed range:</span>
                <span className="font-medium text-foreground">
                  {formatAllowedRange(SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey])}
                </span>
              </div>
            </div>

            {/* Input Value */}
            <div>
              <label className="block text-foreground font-semibold mb-1">
                {SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey]?.type === 'money_minor'
                  ? 'New amount (₹)'
                  : 'New value'}
              </label>
              {SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey]?.type === 'boolean' ? (
                <select
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    setValidationError(null);
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-xs"
                >
                  <option value="false">Inactive (normal operations)</option>
                  <option value="true">Active (payments paused)</option>
                </select>
              ) : (
                <input
                  type="text"
                  value={inputValue}
                  onChange={(e) => {
                    setInputValue(e.target.value);
                    setValidationError(null);
                  }}
                  placeholder={
                    SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey]?.type === 'money_minor'
                      ? 'e.g. 50000.00'
                      : 'Enter new value...'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-input bg-card text-foreground focus:outline-none focus:ring-2 focus:ring-ring text-xs font-mono"
                />
              )}

              {validationError && (
                <p className="mt-1.5 text-red-600 font-medium flex items-center gap-1">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  <span>{validationError}</span>
                </p>
              )}
            </div>

            {/* Confirmation Alert */}
            {confirmingEdit && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-700 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Confirm setting change</span>
                </div>
                <p>
                  You are about to change{' '}
                  <strong>
                    {SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey]?.label}
                  </strong>{' '}
                  from{' '}
                  <strong>{formatConfigDisplayValue(editingItem.configKey, editingItem.configValue)}</strong> to{' '}
                  <strong>
                    {SUPPORTED_CONFIG_META[editingItem.configKey as SupportedConfigKey]?.type === 'money_minor'
                      ? formatINR(Number(pendingPaiseValue))
                      : formatConfigDisplayValue(editingItem.configKey, pendingPaiseValue)}
                  </strong>
                  . This takes effect immediately.
                </p>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setEditingItem(null);
                  setConfirmingEdit(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant={confirmingEdit ? 'destructive' : 'default'}
                size="sm"
                disabled={updateMutation.isPending}
              >
                {updateMutation.isPending
                  ? 'Saving...'
                  : confirmingEdit
                  ? 'Confirm & save'
                  : 'Review change'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      {/* Maintenance Mode Confirmation Warning Modal */}
      <Dialog
        open={maintenanceModalOpen}
        onOpenChange={(open) => setMaintenanceModalOpen(open)}
        title={isMaintenanceActive ? 'Resume payments' : 'Pause payments'}
        description="Maintenance control confirmation."
      >
        <div className="space-y-4 text-xs">
          <div
            className={`p-4 rounded-xl border space-y-2 ${
              isMaintenanceActive
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-800'
            }`}
          >
            <div className="flex items-center gap-2 font-bold text-sm">
              <AlertTriangle className="h-5 w-5 shrink-0" />
              <span>
                {isMaintenanceActive
                  ? 'Resume normal payments?'
                  : 'Pause payments across the platform?'}
              </span>
            </div>
            <p className="leading-relaxed">
              {isMaintenanceActive
                ? 'Resuming payments will immediately re-enable customer top-ups, transfers, merchant payments, and refunds.'
                : 'Pausing payments stops new transfers, top-ups, payments, and refunds. Customers and businesses will see an amber notice that payments are paused for maintenance.'}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setMaintenanceModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant={isMaintenanceActive ? 'default' : 'destructive'}
              size="sm"
              onClick={handleToggleMaintenance}
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending
                ? 'Applying...'
                : isMaintenanceActive
                ? 'Resume payments'
                : 'Pause payments'}
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
};

export default AdminConfigPage;