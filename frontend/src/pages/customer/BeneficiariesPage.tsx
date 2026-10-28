import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/auth/AuthContext';
import {
  beneficiaryApi,
  BeneficiaryResponse,
  CreateBeneficiaryRequestPayload,
  ApiError,
} from '@/api/client';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorCard } from '@/components/ui/ErrorCard';
import { Skeleton } from '@/components/ui/Skeleton';
import {
  Users,
  UserPlus,
  Send,
  Eye,
  ShieldBan,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Mail,
  User,
  AlertCircle,
} from 'lucide-react';

export const BeneficiariesPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { loading, isAuthenticated } = useAuth();
  const isAuthReady = !loading && isAuthenticated;

  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'BLOCKED'>('ACTIVE');
  const [page, setPage] = useState<number>(0);
  const pageSize = 10;

  // Dialog States
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedBen, setSelectedBen] = useState<BeneficiaryResponse | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [blockTarget, setBlockTarget] = useState<BeneficiaryResponse | null>(null);
  const [unblockTarget, setUnblockTarget] = useState<BeneficiaryResponse | null>(null);

  // Form State for Adding Beneficiary
  const [emailInput, setEmailInput] = useState('');
  const [nicknameInput, setNicknameInput] = useState('');
  const [addError, setAddError] = useState<{ message: string; correlationId?: string } | null>(null);

  // Query beneficiaries for current tab & page
  const {
    data: pagedData,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['beneficiaries', activeTab, page, pageSize],
    queryFn: () => beneficiaryApi.getBeneficiaries(activeTab, page, pageSize, 'createdAt,desc'),
    enabled: isAuthReady,
    retry: 2,
  });

  // Mutation to Add Beneficiary
  const addMutation = useMutation({
    mutationFn: (payload: CreateBeneficiaryRequestPayload) => beneficiaryApi.addBeneficiary(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] });
      setIsAddOpen(false);
      setEmailInput('');
      setNicknameInput('');
      setAddError(null);
    },
    onError: (err: ApiError) => {
      let friendlyMessage = err.message || 'Failed to add beneficiary.';
      if (err.code === 'RECIPIENT_NOT_AVAILABLE') {
        friendlyMessage = "We couldn't add this recipient. Check the email and try again.";
      } else if (err.status === 409 || err.code === 'DUPLICATE_BENEFICIARY') {
        friendlyMessage = 'This beneficiary has already been added to your account.';
      } else if (err.status === 429 || err.code === 'RATE_LIMITED') {
        friendlyMessage = 'Too many requests. Please wait a moment before trying again.';
      } else if (err.code === 'NETWORK_ERROR') {
        friendlyMessage = 'Unable to connect to the server. Please check your network connection.';
      }
      setAddError({
        message: friendlyMessage,
        correlationId: err.correlationId,
      });
    },
  });

  // Mutation to Block Beneficiary
  const blockMutation = useMutation({
    mutationFn: (id: string) => beneficiaryApi.blockBeneficiary(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] });
      setBlockTarget(null);
    },
  });

  // Mutation to Unblock Beneficiary
  const unblockMutation = useMutation({
    mutationFn: (id: string) => beneficiaryApi.unblockBeneficiary(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['beneficiaries'] });
      setUnblockTarget(null);
    },
  });

  const handleTabChange = (tab: 'ACTIVE' | 'BLOCKED') => {
    setActiveTab(tab);
    setPage(0);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAddError(null);
    if (!emailInput.trim()) {
      setAddError({ message: 'Recipient email address is required.' });
      return;
    }
    addMutation.mutate({
      email: emailInput.trim(),
      nickname: nicknameInput.trim() || undefined,
    });
  };

  const handleSendMoney = (ben: BeneficiaryResponse) => {
    navigate(`/app/transfer?beneficiaryId=${ben.id}`, {
      state: { beneficiaryId: ben.id, beneficiary: ben },
    });
  };

  const beneficiaries = pagedData?.content || [];
  const totalPages = pagedData?.totalPages || 0;

  return (
    <div className="space-y-8 animate-in fade-in-50">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Beneficiaries Directory
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage saved recipients for instant zero-loss peer-to-peer wallet transfers.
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
          <Button
            size="sm"
            onClick={() => {
              setAddError(null);
              setEmailInput('');
              setNicknameInput('');
              setIsAddOpen(true);
            }}
          >
            <UserPlus className="h-3.5 w-3.5 mr-1.5" />
            Add Beneficiary
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-border">
        <button
          type="button"
          onClick={() => handleTabChange('ACTIVE')}
          className={`pb-3 px-3 text-sm font-semibold transition-colors border-b-2 ${
            activeTab === 'ACTIVE'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Active Recipients
        </button>
        <button
          type="button"
          onClick={() => handleTabChange('BLOCKED')}
          className={`pb-3 px-3 text-sm font-semibold transition-colors border-b-2 ${
            activeTab === 'BLOCKED'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          Blocked Recipients
        </button>
      </div>

      {/* Beneficiaries Table Card */}
      <Card className="border-border overflow-hidden">
        <CardHeader className="border-b border-border/60">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">
                {activeTab === 'ACTIVE' ? 'Active Beneficiaries' : 'Blocked Beneficiaries'}
              </CardTitle>
              <CardDescription>
                Showing {beneficiaries.length} of {pagedData?.totalElements ?? 0} saved accounts
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          {isError ? (
            <div className="p-6">
              <ErrorCard
                title="Failed to load beneficiaries"
                message={
                  (error as ApiError)?.message ||
                  'Could not retrieve your saved beneficiaries from the server.'
                }
                correlationId={(error as ApiError)?.correlationId}
                onRetry={() => refetch()}
              />
            </div>
          ) : isLoading ? (
            <div className="p-6 space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-12 w-full" />
            </div>
          ) : beneficiaries.length === 0 ? (
            <div className="py-12">
              <EmptyState
                icon={Users}
                title={
                  activeTab === 'ACTIVE'
                    ? 'No active beneficiaries'
                    : 'No blocked beneficiaries'
                }
                description={
                  activeTab === 'ACTIVE'
                    ? "You haven't added any active recipients yet. Click 'Add Beneficiary' above to save an account by email."
                    : 'You do not have any blocked recipients in your account.'
                }
                action={
                  activeTab === 'ACTIVE' ? (
                    <Button
                      size="sm"
                      onClick={() => {
                        setAddError(null);
                        setEmailInput('');
                        setNicknameInput('');
                        setIsAddOpen(true);
                      }}
                    >
                      <UserPlus className="h-3.5 w-3.5 mr-1.5" />
                      Add Recipient
                    </Button>
                  ) : undefined
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <th className="py-3 px-4">Recipient</th>
                    <th className="py-3 px-4">Masked Email</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Added Date</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {beneficiaries.map((ben) => (
                    <tr
                      key={ben.id}
                      className="hover:bg-surface-hover/50 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-medium text-foreground">
                        <div className="flex items-center gap-2.5">
                          <div className="h-8 w-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 font-bold text-xs uppercase">
                            {ben.fullName?.charAt(0) || 'U'}
                          </div>
                          <div>
                            <span className="block font-semibold">{ben.fullName}</span>
                            {ben.nickname && (
                              <span className="text-xs text-muted-foreground">
                                &quot;{ben.nickname}&quot;
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-muted-foreground">
                        {ben.maskedEmail}
                      </td>
                      <td className="py-3.5 px-4">
                        {ben.status === 'ACTIVE' ? (
                          <Badge variant="successful" statusDot>
                            Active
                          </Badge>
                        ) : (
                          <Badge variant="failed" statusDot>
                            Blocked
                          </Badge>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(ben.createdAt).toLocaleDateString(undefined, {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="View details"
                            onClick={() => {
                              setSelectedBen(ben);
                              setIsDetailOpen(true);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5 mr-1" />
                            View
                          </Button>
                          {ben.status === 'ACTIVE' ? (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleSendMoney(ben)}
                              >
                                <Send className="h-3.5 w-3.5 mr-1" />
                                Send
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:text-destructive hover:bg-destructive-subtle/20"
                                onClick={() => setBlockTarget(ben)}
                              >
                                <ShieldBan className="h-3.5 w-3.5 mr-1" />
                                Block
                              </Button>
                            </>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => setUnblockTarget(ben)}
                            >
                              <ShieldCheck className="h-3.5 w-3.5 mr-1" />
                              Unblock
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-surface/40">
              <span className="text-xs text-muted-foreground">
                Page {page + 1} of {totalPages}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  disabled={page === 0 || isLoading}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  disabled={page >= totalPages - 1 || isLoading}
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Beneficiary Dialog */}
      <Dialog
        open={isAddOpen}
        onOpenChange={(open) => {
          setIsAddOpen(open);
          if (!open) setAddError(null);
        }}
        title="Add New Beneficiary"
        description="Enter the recipient's registered email address. For privacy protection, we only verify account existence upon submission."
      >
        <form onSubmit={handleAddSubmit} className="space-y-4">
          {addError && (
            <div className="p-3 rounded-xl bg-destructive-subtle/20 border border-destructive/30 text-xs text-destructive space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{addError.message}</span>
              </div>
              {addError.correlationId && (
                <p className="font-mono text-[11px] text-muted-foreground pl-5">
                  Correlation ID: {addError.correlationId}
                </p>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="ben-email" className="text-xs font-semibold text-foreground">
              Recipient Email Address <span className="text-destructive">*</span>
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="ben-email"
                type="email"
                required
                placeholder="customer@example.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ben-nickname" className="text-xs font-semibold text-foreground">
              Nickname <span className="text-muted-foreground font-normal">(Optional)</span>
            </label>
            <div className="relative">
              <User className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                id="ben-nickname"
                type="text"
                maxLength={100}
                placeholder="e.g. Alice College Roommate"
                value={nicknameInput}
                onChange={(e) => setNicknameInput(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsAddOpen(false)}
              disabled={addMutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={addMutation.isPending}>
              {addMutation.isPending ? (
                <>
                  <RefreshCw className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Verifying...
                </>
              ) : (
                'Add Beneficiary'
              )}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Beneficiary Details Dialog */}
      <Dialog
        open={isDetailOpen}
        onOpenChange={setIsDetailOpen}
        title="Beneficiary Details"
        description="Public recipient information stored for peer-to-peer transfers."
      >
        {selectedBen && (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-surface border border-border space-y-3">
              <div>
                <span className="text-xs text-muted-foreground block font-medium">Full Legal Name</span>
                <span className="font-semibold text-foreground text-sm block mt-0.5">
                  {selectedBen.fullName}
                </span>
              </div>
              <div>
                <span className="text-xs text-muted-foreground block font-medium">Masked Email</span>
                <span className="font-mono text-foreground text-sm block mt-0.5">
                  {selectedBen.maskedEmail}
                </span>
              </div>
              {selectedBen.nickname && (
                <div>
                  <span className="text-xs text-muted-foreground block font-medium">Nickname</span>
                  <span className="text-foreground text-sm block mt-0.5">
                    {selectedBen.nickname}
                  </span>
                </div>
              )}
              <div>
                <span className="text-xs text-muted-foreground block font-medium">Account Status</span>
                <div className="mt-1">
                  {selectedBen.status === 'ACTIVE' ? (
                    <Badge variant="successful" statusDot>
                      Active
                    </Badge>
                  ) : (
                    <Badge variant="failed" statusDot>
                      Blocked
                    </Badge>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDetailOpen(false)}
              >
                Close
              </Button>
              {selectedBen.status === 'ACTIVE' && (
                <Button
                  onClick={() => {
                    setIsDetailOpen(false);
                    handleSendMoney(selectedBen);
                  }}
                >
                  <Send className="mr-1.5 h-3.5 w-3.5" />
                  Send Money
                </Button>
              )}
            </div>
          </div>
        )}
      </Dialog>

      {/* Block Beneficiary Confirmation Dialog */}
      <Dialog
        open={Boolean(blockTarget)}
        onOpenChange={(open) => !open && setBlockTarget(null)}
        title="Block Beneficiary"
        description="Are you sure you want to block this beneficiary?"
      >
        {blockTarget && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Blocking <strong className="text-foreground">{blockTarget.fullName}</strong> will prevent any money transfers from your wallet to this recipient. You can unblock them at any time from the Blocked tab.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setBlockTarget(null)}
                disabled={blockMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => blockMutation.mutate(blockTarget.id)}
                disabled={blockMutation.isPending}
              >
                {blockMutation.isPending ? 'Blocking...' : 'Confirm Block'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      {/* Unblock Beneficiary Confirmation Dialog */}
      <Dialog
        open={Boolean(unblockTarget)}
        onOpenChange={(open) => !open && setUnblockTarget(null)}
        title="Unblock Beneficiary"
        description="Restore recipient to active status."
      >
        {unblockTarget && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Are you sure you want to unblock <strong className="text-foreground">{unblockTarget.fullName}</strong>? This recipient will immediately become available again for wallet transfers.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setUnblockTarget(null)}
                disabled={unblockMutation.isPending}
              >
                Cancel
              </Button>
              <Button
                onClick={() => unblockMutation.mutate(unblockTarget.id)}
                disabled={unblockMutation.isPending}
              >
                {unblockMutation.isPending ? 'Unblocking...' : 'Confirm Unblock'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
};

export default BeneficiariesPage;
