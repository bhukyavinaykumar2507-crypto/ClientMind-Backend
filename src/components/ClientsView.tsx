import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  Archive,
  Trash2,
  Edit3,
  MessageSquarePlus,
  RotateCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Search,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  ClientRecord,
  FollowupRecord,
  InteractionRecord,
  MeetingBriefRecord,
  NavSection,
  OutcomeRecord,
  ProposalRecord,
  RelationshipIntelligenceData,
} from '../types';
import { apiRequest, formatDateTime, formatShortDate } from '../lib/api';
import { useToast } from '../lib/toast';

interface ClientsViewProps {
  clients: ClientRecord[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onRefreshClients: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
  onMemoryActivity?: () => void;
}

const AARAV_SAMPLE_INTERACTION = {
  title: 'Discovery Call — Business Website Requirements',
  channel: 'meeting' as const,
  rawContent:
    'Met with Aarav Mehta from Aarav Retail (Indian retail). Confirmed total project budget is strictly ₹40,000. Target audience is Indian retailers across Tier-1 and Tier-2 cities. They want a business website whose primary objective is generating qualified enquiries. Design preference: premium minimal design with subtle, restrained animations (not excessive). Promised to send initial scope proposal by next Tuesday.',
};

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  selectedClientId,
  onSelectClient,
  onRefreshClients,
  onNavigate,
  onMemoryActivity,
}) => {
  const { pushToast } = useToast();
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [closingCreateForm, setClosingCreateForm] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [interactions, setInteractions] = useState<InteractionRecord[]>([]);
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [outcomes, setOutcomes] = useState<OutcomeRecord[]>([]);
  const [followups, setFollowups] = useState<FollowupRecord[]>([]);
  const [briefs, setBriefs] = useState<MeetingBriefRecord[]>([]);
  const [historyTab, setHistoryTab] = useState<'interactions' | 'proposals' | 'briefs' | 'decisions'>('interactions');
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [newlyRetainedId, setNewlyRetainedId] = useState<string | null>(null);
  const [expandedInteractionIds, setExpandedInteractionIds] = useState<Set<string>>(
    () => new Set()
  );

  const toggleInteractionText = (id: string) => {
    setExpandedInteractionIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  // Directory search & status filter
  const [directoryClients, setDirectoryClients] = useState<ClientRecord[]>(clients);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'active' | 'archived' | 'all'>('active');

  // Data retention confirmation modal state
  const [retentionAction, setRetentionAction] = useState<{
    mode: 'archive' | 'delete';
    client: ClientRecord;
  } | null>(null);
  const [closingRetention, setClosingRetention] = useState(false);
  const animTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  useEffect(() => {
    const timers = animTimersRef.current;
    return () => {
      timers.forEach((t) => clearTimeout(t));
      timers.clear();
    };
  }, []);

  const closeCreateFormAnimated = () => {
    if (!showCreateForm || closingCreateForm) return;
    setClosingCreateForm(true);
    const t = setTimeout(() => {
      animTimersRef.current.delete(t);
      setShowCreateForm(false);
      setClosingCreateForm(false);
    }, 190);
    animTimersRef.current.add(t);
  };

  const closeRetentionModal = () => {
    if (!retentionAction || closingRetention) return;
    setClosingRetention(true);
    const t = setTimeout(() => {
      animTimersRef.current.delete(t);
      setRetentionAction(null);
      setClosingRetention(false);
    }, 190);
    animTimersRef.current.add(t);
  };

  // Client form state
  const [formState, setFormState] = useState({
    name: '',
    company: '',
    industry: '',
    contactName: '',
    contactEmail: '',
    budgetAmount: '',
    budgetCurrency: 'INR',
    objectives: '',
    requirements: '',
    projectDescription: '',
    preferredTechnologies: '',
    communicationPreferences: '',
    designPreferences: '',
    nextFollowupDate: '',
  });

  // Interaction capture form
  const [intChannel, setIntChannel] = useState<'meeting' | 'call' | 'email' | 'chat' | 'note'>('meeting');
  const [intTitle, setIntTitle] = useState('');
  const [intContent, setIntContent] = useState('');
  const [submittingInt, setSubmittingInt] = useState(false);

  // Relationship intelligence synthesis
  const [relIntel, setRelIntel] = useState<RelationshipIntelligenceData | null>(null);
  const [relProvider, setRelProvider] = useState<string | null>(null);
  const [relHindsightNotice, setRelHindsightNotice] = useState<string | null>(null);
  const [relLoading, setRelLoading] = useState(false);

  // Quick natural-language intake
  const [quickText, setQuickText] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const fetchFiltered = async () => {
      setDirectoryError(null);
      try {
        const params = new URLSearchParams({ status: statusFilter });
        if (searchQuery.trim()) params.set('search', searchQuery.trim());
        const res = await apiRequest<{ clients: ClientRecord[] }>(`/api/clients?${params.toString()}`);
        if (!cancelled) setDirectoryClients(res.clients);
      } catch (err) {
        if (!cancelled) {
          setDirectoryClients(clients);
          setDirectoryError(
            err instanceof Error ? err.message : 'Unable to filter clients from server'
          );
        }
      }
    };
    fetchFiltered();
    return () => {
      cancelled = true;
    };
  }, [clients, searchQuery, statusFilter]);

  const selectedClient =
    directoryClients.find((c) => c.id === selectedClientId) ||
    clients.find((c) => c.id === selectedClientId) ||
    null;

  const loadClientDetail = async (id: string) => {
    if (!id) {
      setInteractions([]);
      setProposals([]);
      setOutcomes([]);
      setFollowups([]);
      setBriefs([]);
      setDetailError(null);
      return;
    }
    setLoadingDetail(true);
    setDetailError(null);
    try {
      const res = await apiRequest<{
        interactions: InteractionRecord[];
        proposals: ProposalRecord[];
        outcomes: OutcomeRecord[];
        followups: FollowupRecord[];
        briefs?: MeetingBriefRecord[];
      }>(`/api/clients/${id}`);
      setInteractions(res.interactions);
      setProposals(res.proposals);
      setOutcomes(res.outcomes);
      setFollowups(res.followups);
      setBriefs(res.briefs || []);
    } catch (err) {
      setInteractions([]);
      setProposals([]);
      setOutcomes([]);
      setFollowups([]);
      setBriefs([]);
      setDetailError(err instanceof Error ? err.message : 'Failed to load client 360° history');
    } finally {
      setLoadingDetail(false);
    }
  };

  useEffect(() => {
    setRelIntel(null);
    setRelProvider(null);
    setRelHindsightNotice(null);
    loadClientDetail(selectedClientId);
  }, [selectedClientId]);

  const openNewForm = () => {
    setEditingClient(null);
    setFormState({
      name: '',
      company: '',
      industry: '',
      contactName: '',
      contactEmail: '',
      budgetAmount: '',
      budgetCurrency: 'INR',
      objectives: '',
      requirements: '',
      projectDescription: '',
      preferredTechnologies: '',
      communicationPreferences: '',
      designPreferences: '',
      nextFollowupDate: '',
    });
    setShowCreateForm(true);
  };

  const openEditForm = (client: ClientRecord) => {
    setEditingClient(client);
    setFormState({
      name: client.name,
      company: client.company,
      industry: client.industry,
      contactName: client.contactName,
      contactEmail: client.contactEmail,
      budgetAmount: client.budgetAmount,
      budgetCurrency: client.budgetCurrency,
      objectives: client.objectives,
      requirements: client.requirements,
      projectDescription: client.projectDescription || '',
      preferredTechnologies: client.preferredTechnologies || '',
      communicationPreferences: client.communicationPreferences,
      designPreferences: client.designPreferences,
      nextFollowupDate: client.nextFollowupDate || '',
    });
    setShowCreateForm(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    const payload = {
      ...formState,
      nextFollowupDate: formState.nextFollowupDate.trim() || null,
    };
    try {
      if (editingClient) {
        await apiRequest(`/api/clients/${editingClient.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        setStatusBanner({ type: 'success', text: `Updated ${formState.name} and synced changes.` });
        pushToast({ kind: 'success', title: 'Client updated', detail: formState.name });
      } else {
        const res = await apiRequest<{
          client: ClientRecord;
          hindsightResult: { success: boolean; error?: string };
        }>('/api/clients', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        onSelectClient(res.client.id);
        setStatusBanner({
          type: res.hindsightResult.success ? 'success' : 'error',
          text: res.hindsightResult.success
            ? `Created ${res.client.name} and retained baseline profile in Hindsight.`
            : `Created ${res.client.name} locally, but Hindsight retain failed: ${res.hindsightResult.error}`,
        });
        pushToast({
          kind: res.hindsightResult.success ? 'success' : 'warning',
          title: res.hindsightResult.success ? 'Memory saved' : 'Saved locally (Hindsight failed)',
          detail: res.hindsightResult.success
            ? `${res.client.name} profile retained`
            : res.hindsightResult.error,
        });
      }
      setClosingCreateForm(false);
      setShowCreateForm(false);
      await onRefreshClients();
      onMemoryActivity?.();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to save client';
      setStatusBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    }
  };

  const executeArchiveClient = async (client: ClientRecord) => {
    const nextStatus = client.status === 'active' ? 'archived' : 'active';
    try {
      await apiRequest(`/api/clients/${client.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setClosingRetention(false);
      setRetentionAction(null);
      await onRefreshClients();
      onMemoryActivity?.();
      setStatusBanner({
        type: 'success',
        text:
          nextStatus === 'archived'
            ? `${client.name} archived (isolated Hindsight memories preserved for future recall).`
            : `${client.name} restored to active pipeline.`,
      });
      pushToast({
        kind: 'success',
        title: nextStatus === 'archived' ? 'Client archived' : 'Client restored',
        detail: client.name,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update client status';
      setStatusBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    }
  };

  const executeDeleteClient = async (client: ClientRecord) => {
    try {
      const res = await apiRequest<{ hindsightCleanup: { deleted: number } }>(
        `/api/clients/${client.id}`,
        { method: 'DELETE' }
      );
      setClosingRetention(false);
      setRetentionAction(null);
      await onRefreshClients();
      onMemoryActivity?.();
      setStatusBanner({
        type: 'success',
        text: `Permanently deleted ${client.name} and purged ${res.hindsightCleanup.deleted} Hindsight document(s).`,
      });
      pushToast({ kind: 'success', title: 'Client purged', detail: client.name });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete client';
      setStatusBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    }
  };

  const handleLogInteraction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient) return;
    setSubmittingInt(true);
    setStatusBanner(null);

    try {
      const res = await apiRequest<{
        interaction: InteractionRecord;
        hindsight: { success: boolean; documentId: string; bankId: string; error?: string };
        createdFollowupsCount: number;
        llmWarning?: string;
      }>(`/api/clients/${selectedClient.id}/interactions`, {
        method: 'POST',
        body: JSON.stringify({
          channel: intChannel,
          title: intTitle,
          rawContent: intContent,
        }),
      });

      setIntTitle('');
      setIntContent('');
      await loadClientDetail(selectedClient.id);
      onMemoryActivity?.();

      if (res.hindsight.success) {
        setNewlyRetainedId(res.interaction.id);
        setStatusBanner({
          type: 'success',
          text: `Interaction retained in Hindsight bank "${res.hindsight.bankId}" (doc: ${res.hindsight.documentId}). Created ${res.createdFollowupsCount} confirmed follow-up(s).`,
        });
        pushToast({
          kind: 'success',
          title: 'Memory saved',
          detail: `${selectedClient.name} interaction retained in Hindsight`,
        });
      } else {
        setStatusBanner({
          type: 'error',
          text: `Saved locally, but Hindsight retain failed: ${res.hindsight.error}`,
        });
        pushToast({
          kind: 'error',
          title: 'Operation failed',
          detail: res.hindsight.error || 'Hindsight retain failed',
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to log interaction';
      setStatusBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setSubmittingInt(false);
    }
  };

  const handleRetryRetain = async (interactionId: string) => {
    if (!selectedClient) return;
    try {
      const res = await apiRequest<{ hindsight: { success: boolean; error?: string } }>(
        `/api/clients/${selectedClient.id}/interactions/${interactionId}/retry-retain`,
        { method: 'POST' }
      );
      await loadClientDetail(selectedClient.id);
      onMemoryActivity?.();
      if (res.hindsight.success) {
        setNewlyRetainedId(interactionId);
      }
      setStatusBanner({
        type: res.hindsight.success ? 'success' : 'error',
        text: res.hindsight.success
          ? 'Successfully retained interaction in Hindsight.'
          : res.hindsight.error || 'Hindsight retry failed.',
      });
      pushToast({
        kind: res.hindsight.success ? 'success' : 'error',
        title: res.hindsight.success ? 'Memory saved' : 'Operation failed',
        detail: res.hindsight.success ? 'Retry retain succeeded' : res.hindsight.error,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Retry failed';
      setStatusBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    }
  };

  const handleSynthesizeIntelligence = async () => {
    if (!selectedClient) return;
    setRelLoading(true);
    setRelHindsightNotice(null);
    setStatusBanner(null);
    try {
      const res = await apiRequest<{
        intelligence: RelationshipIntelligenceData;
        providerInfo: string;
        hindsightStatus: { recallSuccess: boolean; recallError?: string };
      }>(`/api/clients/${selectedClient.id}/relationship-intelligence`, {
        method: 'POST',
      });
      setRelIntel(res.intelligence);
      setRelProvider(res.providerInfo);
      onMemoryActivity?.();
      if (!res.hindsightStatus.recallSuccess && res.hindsightStatus.recallError) {
        setRelHindsightNotice(
          `Hindsight recall notice: ${res.hindsightStatus.recallError} Synthesized from local interaction/outcome records.`
        );
      } else {
        pushToast({
          kind: 'info',
          title: 'Memory recalled',
          detail: `Relationship intelligence updated for ${selectedClient.name}`,
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to synthesize relationship intelligence';
      setStatusBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setRelLoading(false);
    }
  };

  const handleQuickIntake = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickText.trim()) return;
    setQuickSaving(true);
    setStatusBanner(null);
    try {
      const res = await apiRequest<{
        client: ClientRecord;
        createdClient: boolean;
        hindsight: { success: boolean; documentId: string; error?: string };
      }>('/api/quick-memory', {
        method: 'POST',
        body: JSON.stringify({ text: quickText }),
      });

      setQuickText('');
      await onRefreshClients();
      onSelectClient(res.client.id);
      await loadClientDetail(res.client.id);
      onMemoryActivity?.();

      setStatusBanner({
        type: res.hindsight.success ? 'success' : 'error',
        text: res.hindsight.success
          ? `${res.createdClient ? 'Created' : 'Updated'} ${res.client.name} and retained requirements in Hindsight (doc: ${res.hindsight.documentId}).`
          : `${res.createdClient ? 'Created' : 'Updated'} ${res.client.name} and saved requirements locally, but Hindsight retain failed: ${res.hindsight.error}`,
      });
      pushToast({
        kind: res.hindsight.success ? 'success' : 'error',
        title: res.hindsight.success ? 'Memory saved' : 'Saved locally (Hindsight failed)',
        detail: res.client.name,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Quick intake failed';
      setStatusBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setQuickSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Clients & Interaction Capture
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            Manage client profiles, capture conversations, and persist structured memories into Hindsight.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="cm-btn-primary px-4 py-2 text-xs flex items-center gap-2 self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Client</span>
        </button>
      </div>

      {/* Quick Natural-Language Client & Memory Intake */}
      <form onSubmit={handleQuickIntake} className="cm-card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-[var(--cm-text)]">
              Quick Remember (Natural-Language Client Intake)
            </h2>
            <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
              Paste a requirement note — ClientMind AI extracts client details, updates the workspace, and retains memories in Hindsight.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setQuickText(
                'Our new client Aarav Retail needs a business website. Their budget is ₹40,000. They prefer a premium minimal design with subtle animations and want to generate enquiries from Indian retailers. Remember these requirements for future discussions.'
              )
            }
            className="text-xs font-medium text-[var(--cm-accent)] hover:opacity-80 whitespace-nowrap"
          >
            Fill Aarav Retail Intake
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            value={quickText}
            onChange={(e) => setQuickText(e.target.value)}
            placeholder="e.g. Our new client Aarav Retail needs a business website. Budget ₹40,000..."
            disabled={quickSaving}
            className="cm-input flex-1 px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={quickSaving || quickText.trim().length < 8}
            className="cm-btn-primary px-4 py-2 text-xs disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {quickSaving ? 'Extracting & Retaining...' : 'Extract & Remember'}
          </button>
        </div>
        {quickSaving && (
          <div className="cm-memory-loader" aria-label="Retaining intake in Hindsight" />
        )}
      </form>

      {statusBanner && (
        <div
          className={`cm-expand-enter p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            statusBanner.type === 'success'
              ? 'bg-[var(--cm-success-soft)] border-[var(--cm-success)]/30 text-[var(--cm-success)] cm-memory-confirmed'
              : 'bg-[var(--cm-error-soft)] border-[var(--cm-error)]/30 text-[var(--cm-error)]'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 cm-badge-enter" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleSaveClient}
          className={`cm-card-elevated ${
            closingCreateForm ? 'cm-modal-exit' : 'cm-modal-enter'
          } p-6 space-y-4`}
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">
              {editingClient ? `Edit ${editingClient.name}` : 'New Client Profile'}
            </h2>
            <button
              type="button"
              onClick={closeCreateFormAnimated}
              className="text-xs text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] transition-colors"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">Client Name</label>
              <input
                required
                value={formState.name}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">Company</label>
              <input
                required
                value={formState.company}
                onChange={(e) => setFormState({ ...formState, company: e.target.value })}
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">Industry</label>
              <input
                required
                value={formState.industry}
                onChange={(e) => setFormState({ ...formState, industry: e.target.value })}
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">Contact Name</label>
              <input
                required
                value={formState.contactName}
                onChange={(e) => setFormState({ ...formState, contactName: e.target.value })}
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">Contact Email</label>
              <input
                type="email"
                value={formState.contactEmail}
                onChange={(e) => setFormState({ ...formState, contactEmail: e.target.value })}
                placeholder="contact@client.com"
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">Budget Amount</label>
              <input
                value={formState.budgetAmount}
                onChange={(e) => setFormState({ ...formState, budgetAmount: e.target.value })}
                placeholder="e.g. ₹50,000"
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                Preferred Technologies
              </label>
              <input
                value={formState.preferredTechnologies}
                onChange={(e) =>
                  setFormState({ ...formState, preferredTechnologies: e.target.value })
                }
                placeholder="e.g. React (avoid WordPress)"
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                Design Preferences
              </label>
              <input
                value={formState.designPreferences}
                onChange={(e) => setFormState({ ...formState, designPreferences: e.target.value })}
                placeholder="e.g. Premium minimal, subtle animations"
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                Next Follow-Up Date
              </label>
              <input
                type="date"
                value={formState.nextFollowupDate}
                onChange={(e) => setFormState({ ...formState, nextFollowupDate: e.target.value })}
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                Communication Preferences
              </label>
              <input
                value={formState.communicationPreferences}
                onChange={(e) =>
                  setFormState({ ...formState, communicationPreferences: e.target.value })
                }
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                Project Description
              </label>
              <textarea
                rows={2}
                value={formState.projectDescription}
                onChange={(e) =>
                  setFormState({ ...formState, projectDescription: e.target.value })
                }
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                Business Objectives
              </label>
              <textarea
                rows={2}
                value={formState.objectives}
                onChange={(e) => setFormState({ ...formState, objectives: e.target.value })}
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                Project Requirements
              </label>
              <textarea
                rows={2}
                value={formState.requirements}
                onChange={(e) => setFormState({ ...formState, requirements: e.target.value })}
                className="cm-input w-full px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={closeCreateFormAnimated}
              className="cm-btn-secondary px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button type="submit" className="cm-btn-primary px-4 py-2 text-xs">
              {editingClient ? 'Save Changes' : 'Create Client'}
            </button>
          </div>
        </form>
      )}

      {/* Data Retention Policy Confirmation Modal */}
      {retentionAction && (
        <div
          className={`fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4 ${
            closingRetention ? 'cm-backdrop-exit' : 'cm-backdrop-enter'
          }`}
        >
          <div
            className={`cm-card-elevated ${
              closingRetention ? 'cm-modal-exit' : 'cm-modal-enter'
            } max-w-md w-full p-6 space-y-4`}
          >
            <div className="flex items-center gap-2.5 text-[var(--cm-warning)]">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <h3 className="text-base font-semibold text-[var(--cm-text)]">
                {retentionAction.mode === 'delete'
                  ? `Delete ${retentionAction.client.name}?`
                  : retentionAction.client.status === 'active'
                    ? `Archive ${retentionAction.client.name}?`
                    : `Restore ${retentionAction.client.name}?`}
              </h3>
            </div>
            <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed">
              {retentionAction.mode === 'delete'
                ? 'Data Retention Policy: Permanent deletion removes all client interactions, proposals, briefs, outcomes, and purges associated scoped documents from Hindsight Cloud. This cannot be undone.'
                : retentionAction.client.status === 'active'
                  ? 'Data Retention Policy: Archiving hides this client from active pipeline views while preserving all isolated Hindsight memories, proposals, and decision history.'
                  : 'Restoring moves this client back into your active pipeline with full Hindsight memory intact.'}
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={closeRetentionModal}
                className="cm-btn-secondary px-3.5 py-2 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() =>
                  retentionAction.mode === 'delete'
                    ? executeDeleteClient(retentionAction.client)
                    : executeArchiveClient(retentionAction.client)
                }
                className={`px-3.5 py-2 text-xs font-semibold rounded-[10px] ${
                  retentionAction.mode === 'delete'
                    ? 'cm-btn-danger bg-[#DC2626] hover:opacity-90 text-white'
                    : 'cm-btn-primary'
                }`}
              >
                {retentionAction.mode === 'delete'
                  ? 'Permanently Delete & Purge'
                  : retentionAction.client.status === 'active'
                    ? 'Confirm Archive'
                    : 'Restore Active'}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Client Directory with Search & Status Filter */}
        <div className="lg:col-span-4 cm-card p-4 space-y-3 h-fit min-w-0">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-sm font-semibold text-[var(--cm-text)]">
              Clients ({directoryClients.length})
            </h2>
            <div className="flex items-center gap-1 cm-surface-secondary p-0.5 text-[11px]">
              {(['active', 'archived', 'all'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2 py-0.5 rounded-md capitalize transition-colors ${
                    statusFilter === st
                      ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] font-medium'
                      : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--cm-text-muted)] absolute left-3 top-2.5" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, tech, industry..."
              className="cm-input w-full pl-8 pr-3 py-1.5 text-xs"
            />
          </div>

          {directoryError && (
            <div className="p-2.5 rounded-lg bg-[var(--cm-warning-soft)] border border-[var(--cm-warning)]/30 text-[11px] text-[var(--cm-warning)]">
              {directoryError}
            </div>
          )}

          {directoryClients.length === 0 ? (
            <p className="text-xs text-[var(--cm-text-muted)] p-4 text-center">
              No clients match this filter.
            </p>
          ) : (
            <div className="space-y-1.5 max-h-[540px] overflow-y-auto pr-1">
              {directoryClients.map((c, idx) => {
                const active = c.id === selectedClientId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectClient(c.id)}
                    style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                    className={`cm-list-item-enter w-full text-left p-3 rounded-[10px] border transition-all duration-150 ${
                      active
                        ? 'bg-[var(--cm-accent-soft)] border-[var(--cm-accent-border)] text-[var(--cm-text)] shadow-xs'
                        : 'bg-transparent border-transparent hover:bg-[var(--cm-bg-secondary)] hover:translate-x-0.5 text-[var(--cm-text-secondary)]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate text-[var(--cm-text)] flex items-center gap-2">
                        {active && (
                          <span className="cm-status-pulse text-[var(--cm-accent)] shrink-0" aria-hidden="true" />
                        )}
                        <span className="truncate">
                          {c.name}
                          {c.status === 'archived' ? ' (Archived)' : ''}
                        </span>
                      </span>
                      <span className="text-xs font-mono tabular-nums text-[var(--cm-accent)] shrink-0">
                        {c.budgetAmount || '—'}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--cm-text-muted)] mt-1 truncate">
                      {c.industry} · {c.contactName}
                      {c.isSample ? ' · Demo Sample' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Client Profile + Capture Interaction */}
        <div className="lg:col-span-8 space-y-6 min-w-0">
          {!selectedClient ? (
            <div className="cm-card p-8 text-center text-sm text-[var(--cm-text-muted)]">
              Select a client from the directory to inspect their profile and log interactions.
            </div>
          ) : (
            <>
              <div className="cm-card p-5 sm:p-6 space-y-5 min-w-0">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="text-xs text-[var(--cm-text-muted)] break-words">
                      {selectedClient.company} · {selectedClient.industry}
                      {selectedClient.isSample ? ' · Demo Sample' : ''}
                      {selectedClient.status === 'archived' ? ' · Archived' : ''}
                    </div>
                    <h2 className="text-xl font-semibold text-[var(--cm-text)] mt-1 break-words">
                      {selectedClient.name}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(selectedClient)}
                      className="cm-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRetentionAction({ mode: 'archive', client: selectedClient })}
                      className="cm-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>{selectedClient.status === 'active' ? 'Archive' : 'Restore'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setRetentionAction({ mode: 'delete', client: selectedClient })}
                      className="px-3 py-1.5 text-xs bg-[var(--cm-error-soft)] text-[var(--cm-error)] border border-[var(--cm-error)]/25 rounded-[10px] hover:opacity-90 flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {/* Real Loaded Snapshot Counts */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  <div className="cm-surface-secondary px-3.5 py-2.5">
                    <div className="text-[11px] text-[var(--cm-text-muted)]">Interactions</div>
                    <div className="text-lg font-mono tabular-nums font-semibold text-[var(--cm-text)] mt-0.5">
                      {loadingDetail ? '—' : interactions.length}
                    </div>
                  </div>
                  <div className="cm-surface-secondary px-3.5 py-2.5">
                    <div className="text-[11px] text-[var(--cm-text-muted)]">Proposals</div>
                    <div className="text-lg font-mono tabular-nums font-semibold text-[var(--cm-accent)] mt-0.5">
                      {loadingDetail ? '—' : proposals.length}
                    </div>
                  </div>
                  <div className="cm-surface-secondary px-3.5 py-2.5">
                    <div className="text-[11px] text-[var(--cm-text-muted)]">Follow-ups</div>
                    <div className="text-lg font-mono tabular-nums font-semibold text-[var(--cm-secondary-accent)] mt-0.5">
                      {loadingDetail ? '—' : followups.length}
                    </div>
                  </div>
                  <div className="cm-surface-secondary px-3.5 py-2.5">
                    <div className="text-[11px] text-[var(--cm-text-muted)]">Outcomes</div>
                    <div className="text-lg font-mono tabular-nums font-semibold text-[var(--cm-ai)] mt-0.5">
                      {loadingDetail ? '—' : outcomes.length}
                    </div>
                  </div>
                </div>

                {/* Overview & Commercials */}
                <div className="space-y-4 pt-4 border-t border-[var(--cm-border)] text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Primary Contact</span>
                      <div className="text-[var(--cm-text)] mt-1 font-medium break-words">
                        {selectedClient.contactName}
                      </div>
                      {selectedClient.contactEmail && (
                        <div className="text-[11px] text-[var(--cm-text-muted)] truncate mt-0.5">
                          {selectedClient.contactEmail}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Stated Budget</span>
                      <div className="text-[var(--cm-accent)] mt-1 font-mono tabular-nums font-medium break-words">
                        {selectedClient.budgetAmount || 'Not specified'} ({selectedClient.budgetCurrency})
                      </div>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Next Follow-Up Date</span>
                      <div className="text-[var(--cm-text)] mt-1 font-mono tabular-nums">
                        {selectedClient.nextFollowupDate
                          ? formatShortDate(selectedClient.nextFollowupDate)
                          : 'Not scheduled'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Preferred Technologies</span>
                      <div className="text-[var(--cm-text)] mt-1 break-words">
                        {selectedClient.preferredTechnologies || 'Not specified'}
                      </div>
                    </div>
                  </div>

                  {/* Objectives & Requirements */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--cm-border)]/70">
                    <div className="min-w-0 md:col-span-2">
                      <span className="text-[var(--cm-text-muted)]">Project Description</span>
                      <div className="text-[var(--cm-text-secondary)] mt-1 leading-relaxed break-words">
                        {selectedClient.projectDescription || 'Not specified'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Business Objectives</span>
                      <div className="text-[var(--cm-text-secondary)] mt-1 leading-relaxed break-words">
                        {selectedClient.objectives || 'Not specified'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Requirements</span>
                      <div className="text-[var(--cm-text-secondary)] mt-1 leading-relaxed break-words">
                        {selectedClient.requirements || 'Not specified'}
                      </div>
                    </div>
                  </div>

                  {/* Preferences */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-[var(--cm-border)]/70">
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Design & Animation Preferences</span>
                      <div className="text-[var(--cm-text-secondary)] mt-1 leading-relaxed break-words">
                        {selectedClient.designPreferences || 'Not specified'}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <span className="text-[var(--cm-text-muted)]">Communication Preferences</span>
                      <div className="text-[var(--cm-text-secondary)] mt-1 leading-relaxed break-words">
                        {selectedClient.communicationPreferences || 'Not specified'}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--cm-border)] flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('assistant')}
                    className="px-3 py-1.5 text-xs font-medium bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] border border-[var(--cm-accent-border)] rounded-[10px] hover:opacity-90"
                  >
                    Ask AI Assistant
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('memory')}
                    className="cm-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Inspect Hindsight Memories
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('proposals')}
                    className="cm-btn-secondary px-3 py-1.5 text-xs"
                  >
                    Proposal Intelligence
                  </button>
                  <button
                    type="button"
                    onClick={handleSynthesizeIntelligence}
                    disabled={relLoading}
                    className="cm-btn-secondary px-3 py-1.5 text-xs font-medium bg-[var(--cm-ai-soft)] text-[var(--cm-ai)] border border-[var(--cm-ai)]/30 rounded-[10px] flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className={`w-3.5 h-3.5 ${relLoading ? 'cm-ai-spin-slow' : ''}`} />
                    <span>
                      {relLoading
                        ? 'Analyzing Relationship...'
                        : 'Analyze Relationship Intelligence'}
                    </span>
                  </button>
                </div>
                {relLoading && (
                  <div className="cm-memory-loader" aria-label="Analyzing relationship intelligence" />
                )}
              </div>

              {/* Client Relationship Intelligence Panel */}
              {relIntel && (
                <div className="cm-card-elevated cm-expand-enter p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--cm-border)]">
                    <div>
                      <h3 className="text-base font-semibold text-[var(--cm-text)]">
                        Client Relationship Intelligence — {selectedClient.name}
                      </h3>
                      <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                        Preference evolution, objections, unresolved commitments, decision patterns, risks, and actions grounded in memory evidence.
                      </p>
                    </div>
                    {relProvider && (
                      <span className="text-xs font-mono text-[var(--cm-text-muted)]">{relProvider}</span>
                    )}
                  </div>

                  {relHindsightNotice && (
                    <div className="p-3 bg-[var(--cm-warning-soft)] border border-[var(--cm-warning)]/30 rounded-lg text-xs text-[var(--cm-warning)]">
                      {relHindsightNotice}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                    <div className="space-y-2.5">
                      <div className="font-semibold text-[var(--cm-accent)]">Preference Evolution</div>
                      {relIntel.preferenceEvolution.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">No preference timeline recorded.</p>
                      ) : (
                        relIntel.preferenceEvolution.map((p, i) => (
                          <div key={i} className="cm-surface-secondary p-3 space-y-1">
                            <div className="font-medium text-[var(--cm-text)]">
                              {p.stage} — {p.preference}
                            </div>
                            <div className="text-[var(--cm-text-secondary)]">
                              Evidence: {p.supportingMemoryText}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-[var(--cm-warning)]">Previous Objections</div>
                      {relIntel.previousObjections.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">No objections recorded.</p>
                      ) : (
                        relIntel.previousObjections.map((o, i) => (
                          <div key={i} className="cm-surface-secondary p-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[var(--cm-text)]">{o.objection}</span>
                              <span className="font-mono text-[var(--cm-text-muted)]">{o.status}</span>
                            </div>
                            <div className="text-[var(--cm-text-secondary)]">
                              Evidence: {o.supportingMemoryText}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-[var(--cm-success)]">Unresolved Commitments</div>
                      {relIntel.unresolvedCommitments.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">No unresolved commitments.</p>
                      ) : (
                        relIntel.unresolvedCommitments.map((c, i) => (
                          <div key={i} className="cm-surface-secondary p-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[var(--cm-text)]">{c.commitment}</span>
                              {c.dueDate && (
                                <span className="font-mono text-[var(--cm-text-muted)]">{c.dueDate}</span>
                              )}
                            </div>
                            <div className="text-[var(--cm-text-secondary)]">
                              Evidence: {c.supportingMemoryText}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-[var(--cm-text)]">Historical Decision Patterns</div>
                      {relIntel.decisionPatterns.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">No decision patterns identified yet.</p>
                      ) : (
                        relIntel.decisionPatterns.map((d, i) => (
                          <div key={i} className="cm-surface-secondary p-3 space-y-1">
                            <div className="font-medium text-[var(--cm-text)]">{d.pattern}</div>
                            <div className="text-[var(--cm-text-secondary)]">
                              Evidence: {d.supportingMemoryText}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-[var(--cm-error)]">Project Risk Indicators</div>
                      {relIntel.riskIndicators.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">No elevated risks flagged.</p>
                      ) : (
                        relIntel.riskIndicators.map((r, i) => (
                          <div key={i} className="cm-surface-secondary p-3 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[var(--cm-text)]">{r.risk}</span>
                              <span
                                className={`font-mono uppercase ${
                                  r.severity === 'high'
                                    ? 'text-[var(--cm-error)]'
                                    : r.severity === 'medium'
                                      ? 'text-[var(--cm-warning)]'
                                      : 'text-[var(--cm-success)]'
                                }`}
                              >
                                {r.severity}
                              </span>
                            </div>
                            <div className="text-[var(--cm-text-secondary)]">
                              Evidence: {r.supportingMemoryText}
                            </div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-[var(--cm-ai)]">Recommended Next Actions</div>
                      {relIntel.recommendedNextActions.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">No next actions generated.</p>
                      ) : (
                        relIntel.recommendedNextActions.map((a, i) => (
                          <div key={i} className="cm-surface-secondary p-3 space-y-1">
                            <div className="font-medium text-[var(--cm-text)]">{a.action}</div>
                            <div className="text-[var(--cm-text-secondary)]">{a.rationale}</div>
                            <div className="text-[var(--cm-text-muted)]">
                              Evidence: {a.supportingMemoryText}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Capture Interaction Form */}
              <form onSubmit={handleLogInteraction} className="cm-card p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-[var(--cm-text)] flex items-center gap-2">
                      <MessageSquarePlus className="w-4 h-4 text-[var(--cm-accent)]" />
                      <span>Capture Interaction & Retain in Hindsight</span>
                    </h3>
                    <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                      AI extracts structured client facts and persists scoped memories in Hindsight.
                    </p>
                  </div>
                  {selectedClient.name.includes('Aarav') && (
                    <button
                      type="button"
                      onClick={() => {
                        setIntChannel(AARAV_SAMPLE_INTERACTION.channel);
                        setIntTitle(AARAV_SAMPLE_INTERACTION.title);
                        setIntContent(AARAV_SAMPLE_INTERACTION.rawContent);
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-[var(--cm-accent)] bg-[var(--cm-accent-soft)] border border-[var(--cm-accent-border)] rounded-[10px] hover:opacity-90 whitespace-nowrap self-start"
                    >
                      Load Demo Interaction 1
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">Channel</label>
                    <select
                      value={intChannel}
                      onChange={(e) => setIntChannel(e.target.value as typeof intChannel)}
                      className="cm-input w-full px-3 py-2 text-sm"
                    >
                      <option value="meeting">Meeting</option>
                      <option value="call">Phone / Video Call</option>
                      <option value="email">Email</option>
                      <option value="chat">WhatsApp / Chat</option>
                      <option value="note">Internal Note</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                      Interaction Title
                    </label>
                    <input
                      required
                      value={intTitle}
                      onChange={(e) => setIntTitle(e.target.value)}
                      placeholder="e.g. Initial discovery meeting on website redesign"
                      className="cm-input w-full px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[var(--cm-text-secondary)] mb-1">
                    Conversation / Meeting Notes
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={intContent}
                    onChange={(e) => setIntContent(e.target.value)}
                    placeholder="Paste meeting notes, requirements, budget constraints, objections, or commitments..."
                    className="cm-input w-full px-3 py-2 text-sm"
                  />
                </div>

                {submittingInt && (
                  <div className="cm-memory-loader" aria-label="Retaining interaction in Hindsight" />
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingInt}
                    className="cm-btn-primary px-4 py-2 text-xs disabled:opacity-50"
                  >
                    {submittingInt ? 'Extracting & Retaining...' : 'Extract Facts & Retain Memory'}
                  </button>
                </div>
              </form>

              {/* Client 360 History Tabs */}
              <div className="cm-card p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--cm-border)]">
                  <h3 className="text-base font-semibold text-[var(--cm-text)]">
                    Client 360° History
                  </h3>
                  <div className="flex flex-wrap items-center gap-1 cm-surface-secondary p-1 text-xs">
                    {(
                      [
                        { key: 'interactions', label: `Interactions (${interactions.length})` },
                        { key: 'proposals', label: `Proposals (${proposals.length})` },
                        { key: 'briefs', label: `Meetings (${briefs.length})` },
                        {
                          key: 'decisions',
                          label: `Decisions & Follow-ups (${outcomes.length + followups.length})`,
                        },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => setHistoryTab(t.key)}
                        className={`px-2.5 py-1 rounded-md transition-all duration-150 whitespace-nowrap ${
                          historyTab === t.key
                            ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] font-medium shadow-xs'
                            : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)]'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {loadingDetail ? (
                  <div className="space-y-3">
                    <div className="h-16 rounded-xl cm-skeleton" />
                    <div className="h-16 rounded-xl cm-skeleton" />
                  </div>
                ) : detailError ? (
                  <div className="p-3 rounded-lg bg-[var(--cm-error-soft)] border border-[var(--cm-error)]/30 text-xs text-[var(--cm-error)] flex items-center justify-between gap-3">
                    <span>{detailError}</span>
                    <button
                      type="button"
                      onClick={() => loadClientDetail(selectedClient.id)}
                      className="cm-btn-secondary px-2.5 py-1 text-xs shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                ) : historyTab === 'interactions' ? (
                  interactions.length === 0 ? (
                    <p className="text-xs text-[var(--cm-text-muted)] cm-tab-panel">
                      No interactions captured for {selectedClient.name} yet. Log one above to begin
                      building persistent memory.
                    </p>
                  ) : (
                    <div key="tab-interactions" className="divide-y divide-[var(--cm-border)] cm-tab-panel">
                      {interactions.map((item, idx) => {
                        const isLongInt = item.rawContent.length > 280;
                        const isIntExpanded = expandedInteractionIds.has(item.id);
                        return (
                        <div
                          key={item.id}
                          style={{ animationDelay: `${Math.min(idx, 6) * 40}ms` }}
                          className={`cm-list-item-enter py-4 first:pt-0 last:pb-0 space-y-2.5 rounded-xl transition-all min-w-0 ${
                            newlyRetainedId === item.id ? 'cm-memory-confirmed px-3 border border-[var(--cm-success)]/40' : ''
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-[var(--cm-text)] break-words">
                                {item.title}
                              </div>
                              <div className="text-xs text-[var(--cm-text-muted)] mt-0.5 font-mono tabular-nums">
                                <span className="uppercase">{item.channel}</span> · {formatDateTime(item.createdAt)} ·{' '}
                                <span
                                  className={
                                    item.hindsightStatus === 'retained'
                                      ? 'text-[var(--cm-success)]'
                                      : 'text-[var(--cm-error)]'
                                  }
                                >
                                  Hindsight: {item.hindsightStatus}
                                </span>
                              </div>
                            </div>
                            {item.hindsightStatus !== 'retained' && (
                              <button
                                type="button"
                                onClick={() => handleRetryRetain(item.id)}
                                className="cm-btn-secondary px-2.5 py-1 text-xs flex items-center gap-1.5 shrink-0"
                              >
                                <RotateCw className="w-3 h-3" />
                                <span>Retry Retain</span>
                              </button>
                            )}
                          </div>

                          <div className="space-y-1">
                            <p className="text-xs text-[var(--cm-text-secondary)] whitespace-pre-line leading-relaxed break-words">
                              {isLongInt && !isIntExpanded
                                ? `${item.rawContent.slice(0, 280)}…`
                                : item.rawContent}
                            </p>
                            {isLongInt && (
                              <button
                                type="button"
                                onClick={() => toggleInteractionText(item.id)}
                                className="text-[11px] font-medium text-[var(--cm-accent)] hover:opacity-80 inline-flex items-center gap-1"
                              >
                                {isIntExpanded ? (
                                  <>
                                    <ChevronUp className="w-3 h-3" />
                                    <span>Collapse notes</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3 h-3" />
                                    <span>Read full interaction</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>

                          {item.extractedFacts && (
                            <div className="pt-2 text-xs text-[var(--cm-text-muted)] space-y-1">
                              <div>
                                <span className="text-[var(--cm-text)] font-medium">
                                  Extracted Summary:{' '}
                                </span>
                                {item.extractedFacts.summary}
                              </div>
                              {item.extractedFacts.requirements.length > 0 && (
                                <div>
                                  <span className="text-[var(--cm-text)] font-medium">
                                    Requirements:{' '}
                                  </span>
                                  {item.extractedFacts.requirements.join(' · ')}
                                </div>
                              )}
                              {item.extractedFacts.preferences.length > 0 && (
                                <div>
                                  <span className="text-[var(--cm-text)] font-medium">
                                    Preferences:{' '}
                                  </span>
                                  {item.extractedFacts.preferences.join(' · ')}
                                </div>
                              )}
                            </div>
                          )}

                          {item.hindsightError && (
                            <div className="text-xs text-[var(--cm-error)] break-words">
                              {item.hindsightError}
                            </div>
                          )}
                        </div>
                        );
                      })}
                    </div>
                  )
                ) : historyTab === 'proposals' ? (
                  proposals.length === 0 ? (
                    <p className="text-xs text-[var(--cm-text-muted)] cm-tab-panel">
                      No proposals generated for {selectedClient.name} yet.
                    </p>
                  ) : (
                    <div key="tab-proposals" className="divide-y divide-[var(--cm-border)] text-xs cm-tab-panel">
                      {proposals.map((p) => (
                        <div key={p.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-medium text-[var(--cm-text)]">
                              v{p.version} · {p.title}
                            </span>
                            <span className="font-mono text-[var(--cm-accent)]">
                              {p.pricingEstimate} · {p.status.toUpperCase()}
                            </span>
                          </div>
                          <p className="text-[var(--cm-text-secondary)]">{p.executiveSummary}</p>
                          <div className="text-[var(--cm-text-muted)]">
                            Outcome Influence: {p.outcomeInfluenceExplanation}
                          </div>
                        </div>
                      ))}
                    </div>
                  )
                ) : historyTab === 'briefs' ? (
                  briefs.length === 0 ? (
                    <p className="text-xs text-[var(--cm-text-muted)] cm-tab-panel">
                      No meeting intelligence briefs generated yet.
                    </p>
                  ) : (
                    <div key="tab-briefs" className="divide-y divide-[var(--cm-border)] text-xs cm-tab-panel">
                      {briefs.map((b) => (
                        <div key={b.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1.5">
                          <div className="flex items-center justify-between text-[var(--cm-text-muted)] font-mono">
                            <span>Meeting Brief · {b.evidence.length} memories cited</span>
                            <span>{formatDateTime(b.createdAt)}</span>
                          </div>
                          <p className="text-[var(--cm-text)]">{b.brief.clientBackground}</p>
                          {b.brief.suggestedNextActions.length > 0 && (
                            <div className="text-[var(--cm-text-secondary)]">
                              Next Actions: {b.brief.suggestedNextActions.join(' · ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )
                ) : outcomes.length === 0 && followups.length === 0 ? (
                  <p className="text-xs text-[var(--cm-text-muted)] cm-tab-panel">
                    No recorded outcomes or follow-up decisions yet.
                  </p>
                ) : (
                  <div key="tab-decisions" className="space-y-4 text-xs cm-tab-panel">
                    {outcomes.length > 0 && (
                      <div className="space-y-2">
                        <div className="font-semibold text-[var(--cm-warning)]">
                          Feedback & Business Outcomes ({outcomes.length})
                        </div>
                        {outcomes.map((o) => (
                          <div key={o.id} className="cm-surface-secondary p-3 space-y-1">
                            <div className="flex items-center justify-between font-mono">
                              <span className="text-[var(--cm-text)] uppercase">
                                {o.outcomeType.replace(/_/g, ' ')}
                              </span>
                              <span
                                className={
                                  o.hindsightStatus === 'retained'
                                    ? 'text-[var(--cm-success)]'
                                    : 'text-[var(--cm-error)]'
                                }
                              >
                                Hindsight: {o.hindsightStatus}
                              </span>
                            </div>
                            <p className="text-[var(--cm-text-secondary)]">{o.reason}</p>
                            {o.clientFeedback && (
                              <p className="text-[var(--cm-text-muted)]">Feedback: {o.clientFeedback}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {followups.length > 0 && (
                      <div className="space-y-2">
                        <div className="font-semibold text-[var(--cm-accent)]">
                          Commitments & Follow-ups ({followups.length})
                        </div>
                        {followups.map((f) => (
                          <div
                            key={f.id}
                            className="cm-surface-secondary p-3 flex items-center justify-between gap-2"
                          >
                            <div>
                              <div className="text-[var(--cm-text)] font-medium">{f.title}</div>
                              <div className="text-[var(--cm-text-muted)]">{f.confirmedEvidence}</div>
                            </div>
                            <span className="font-mono text-[var(--cm-text-secondary)] shrink-0">
                              {f.status.toUpperCase()}
                              {f.dueDate ? ` · ${formatShortDate(f.dueDate)}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
