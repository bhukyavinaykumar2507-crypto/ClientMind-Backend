import React, { useEffect, useState } from 'react';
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
} from 'lucide-react';
import type {
  ClientRecord,
  InteractionRecord,
  NavSection,
  RelationshipIntelligenceData,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';

interface ClientsViewProps {
  clients: ClientRecord[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onRefreshClients: () => Promise<void>;
  onNavigate: (section: NavSection) => void;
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
}) => {
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingClient, setEditingClient] = useState<ClientRecord | null>(null);
  const [interactions, setInteractions] = useState<InteractionRecord[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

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
    communicationPreferences: '',
    designPreferences: '',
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

  const selectedClient = clients.find((c) => c.id === selectedClientId) || null;

  const loadClientDetail = async (id: string) => {
    if (!id) {
      setInteractions([]);
      return;
    }
    setLoadingDetail(true);
    try {
      const res = await apiRequest<{ interactions: InteractionRecord[] }>(
        `/api/clients/${id}/interactions`
      );
      setInteractions(res.interactions);
    } catch {
      setInteractions([]);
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
      communicationPreferences: '',
      designPreferences: '',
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
      communicationPreferences: client.communicationPreferences,
      designPreferences: client.designPreferences,
    });
    setShowCreateForm(true);
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusBanner(null);
    try {
      if (editingClient) {
        await apiRequest(`/api/clients/${editingClient.id}`, {
          method: 'PATCH',
          body: JSON.stringify(formState),
        });
        setStatusBanner({ type: 'success', text: `Updated ${formState.name}.` });
      } else {
        const res = await apiRequest<{
          client: ClientRecord;
          hindsightResult: { success: boolean; error?: string };
        }>('/api/clients', {
          method: 'POST',
          body: JSON.stringify(formState),
        });
        onSelectClient(res.client.id);
        setStatusBanner({
          type: res.hindsightResult.success ? 'success' : 'error',
          text: res.hindsightResult.success
            ? `Created ${res.client.name} and retained baseline profile in Hindsight.`
            : `Created ${res.client.name} locally, but Hindsight retain failed: ${res.hindsightResult.error}`,
        });
      }
      setShowCreateForm(false);
      await onRefreshClients();
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save client',
      });
    }
  };

  const handleArchiveClient = async (client: ClientRecord) => {
    try {
      await apiRequest(`/api/clients/${client.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: client.status === 'active' ? 'archived' : 'active' }),
      });
      await onRefreshClients();
      setStatusBanner({ type: 'success', text: `${client.name} archived.` });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to archive client',
      });
    }
  };

  const handleDeleteClient = async (client: ClientRecord) => {
    try {
      const res = await apiRequest<{ hindsightCleanup: { deleted: number } }>(
        `/api/clients/${client.id}`,
        { method: 'DELETE' }
      );
      await onRefreshClients();
      setStatusBanner({
        type: 'success',
        text: `Deleted ${client.name} and removed ${res.hindsightCleanup.deleted} Hindsight document(s).`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete client',
      });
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

      if (res.hindsight.success) {
        setStatusBanner({
          type: 'success',
          text: `Interaction retained in Hindsight bank "${res.hindsight.bankId}" (doc: ${res.hindsight.documentId}). Created ${res.createdFollowupsCount} confirmed follow-up(s).`,
        });
      } else {
        setStatusBanner({
          type: 'error',
          text: `Saved locally, but Hindsight retain failed: ${res.hindsight.error}`,
        });
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to log interaction',
      });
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
      setStatusBanner({
        type: res.hindsight.success ? 'success' : 'error',
        text: res.hindsight.success
          ? 'Successfully retained interaction in Hindsight.'
          : res.hindsight.error || 'Hindsight retry failed.',
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Retry failed',
      });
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
      if (!res.hindsightStatus.recallSuccess && res.hindsightStatus.recallError) {
        setRelHindsightNotice(
          `Hindsight recall notice: ${res.hindsightStatus.recallError} Synthesized from local interaction/outcome records.`
        );
      }
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text:
          err instanceof Error ? err.message : 'Unable to synthesize relationship intelligence',
      });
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

      setStatusBanner({
        type: res.hindsight.success ? 'success' : 'error',
        text: res.hindsight.success
          ? `${res.createdClient ? 'Created' : 'Updated'} ${res.client.name} and retained requirements in Hindsight (doc: ${res.hindsight.documentId}).`
          : `${res.createdClient ? 'Created' : 'Updated'} ${res.client.name} and saved requirements locally, but Hindsight retain failed: ${res.hindsight.error}`,
      });
    } catch (err) {
      setStatusBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Quick intake failed',
      });
    } finally {
      setQuickSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Clients & Interaction Capture
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Manage client profiles, capture conversations, and persist structured memories into Hindsight.
          </p>
        </div>
        <button
          type="button"
          onClick={openNewForm}
          className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 rounded-lg flex items-center gap-2 transition-colors self-start whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add Client</span>
        </button>
      </div>

      {/* Quick Natural-Language Client & Memory Intake */}
      <form
        onSubmit={handleQuickIntake}
        className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-white">
              Quick Remember (Natural-Language Client Intake)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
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
            className="text-xs text-cyan-400 hover:text-cyan-300 whitespace-nowrap"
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
            className="flex-1 px-3.5 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
          />
          <button
            type="submit"
            disabled={quickSaving || quickText.trim().length < 8}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg whitespace-nowrap shrink-0"
          >
            {quickSaving ? 'Extracting & Retaining...' : 'Extract & Remember'}
          </button>
        </div>
      </form>

      {statusBanner && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start gap-2.5 ${
            statusBanner.type === 'success'
              ? 'bg-teal-500/10 border-teal-500/30 text-teal-200'
              : 'bg-red-500/10 border-red-500/30 text-red-200'
          }`}
        >
          {statusBanner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {showCreateForm && (
        <form
          onSubmit={handleSaveClient}
          className="bg-[#0f172a] border border-slate-800 rounded-xl p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-white">
              {editingClient ? `Edit ${editingClient.name}` : 'New Client Profile'}
            </h2>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="text-xs text-slate-400 hover:text-white"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Client Name</label>
              <input
                required
                value={formState.name}
                onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Company</label>
              <input
                required
                value={formState.company}
                onChange={(e) => setFormState({ ...formState, company: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Industry</label>
              <input
                required
                value={formState.industry}
                onChange={(e) => setFormState({ ...formState, industry: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Contact Name</label>
              <input
                required
                value={formState.contactName}
                onChange={(e) => setFormState({ ...formState, contactName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Budget Amount</label>
              <input
                value={formState.budgetAmount}
                onChange={(e) => setFormState({ ...formState, budgetAmount: e.target.value })}
                placeholder="e.g. ₹40,000"
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Design Preferences</label>
              <input
                value={formState.designPreferences}
                onChange={(e) => setFormState({ ...formState, designPreferences: e.target.value })}
                placeholder="e.g. Premium minimal, subtle animations"
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Business Objectives</label>
              <textarea
                rows={2}
                value={formState.objectives}
                onChange={(e) => setFormState({ ...formState, objectives: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Project Requirements</label>
              <textarea
                rows={2}
                value={formState.requirements}
                onChange={(e) => setFormState({ ...formState, requirements: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">Communication Preferences</label>
            <input
              value={formState.communicationPreferences}
              onChange={(e) =>
                setFormState({ ...formState, communicationPreferences: e.target.value })
              }
              className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-4 py-2 text-xs text-slate-300 bg-slate-800 rounded-lg"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 rounded-lg"
            >
              {editingClient ? 'Save Changes' : 'Create Client'}
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Client Directory */}
        <div className="lg:col-span-4 bg-[#0f172a] border border-slate-800/80 rounded-xl p-4 space-y-2 h-fit">
          <h2 className="text-sm font-semibold text-white px-2 pb-2 border-b border-slate-800/80">
            Active Clients ({clients.length})
          </h2>
          {clients.length === 0 ? (
            <p className="text-xs text-slate-500 p-4 text-center">
              No active clients yet. Click "Add Client" to start.
            </p>
          ) : (
            <div className="space-y-1">
              {clients.map((c) => {
                const active = c.id === selectedClientId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectClient(c.id)}
                    className={`w-full text-left p-3 rounded-lg border transition-colors ${
                      active
                        ? 'bg-cyan-500/10 border-cyan-500/30 text-white'
                        : 'bg-transparent border-transparent hover:bg-slate-800/40 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-sm truncate">{c.name}</span>
                      <span className="text-xs font-mono tabular-nums text-cyan-400 shrink-0">
                        {c.budgetAmount || '—'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 truncate">
                      {c.industry} · {c.contactName}
                      {c.isSample ? ' · Sample Data' : ''}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Client Profile + Capture Interaction */}
        <div className="lg:col-span-8 space-y-6">
          {!selectedClient ? (
            <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-8 text-center text-sm text-slate-400">
              Select a client from the directory to inspect their profile and log interactions.
            </div>
          ) : (
            <>
              <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div>
                    <div className="text-xs text-slate-400">
                      {selectedClient.company} · {selectedClient.industry}
                      {selectedClient.isSample ? ' · Sample Client Record' : ''}
                    </div>
                    <h2 className="text-xl font-semibold text-white mt-1">
                      {selectedClient.name}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditForm(selectedClient)}
                      className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleArchiveClient(selectedClient)}
                      className="px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg flex items-center gap-1.5"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClient(selectedClient)}
                      className="px-3 py-1.5 text-xs bg-red-500/10 hover:bg-red-500/20 text-red-300 border border-red-500/20 rounded-lg flex items-center gap-1.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-800/80 text-xs">
                  <div>
                    <span className="text-slate-400">Primary Contact</span>
                    <div className="text-slate-200 mt-1 font-medium">
                      {selectedClient.contactName}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Stated Budget</span>
                    <div className="text-cyan-300 mt-1 font-mono tabular-nums font-medium">
                      {selectedClient.budgetAmount || 'Not specified'} ({selectedClient.budgetCurrency})
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Business Objectives</span>
                    <div className="text-slate-200 mt-1">
                      {selectedClient.objectives || 'Not specified'}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400">Design & Animation Preferences</span>
                    <div className="text-slate-200 mt-1">
                      {selectedClient.designPreferences || 'Not specified'}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-400">Requirements</span>
                    <div className="text-slate-200 mt-1">
                      {selectedClient.requirements || 'Not specified'}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-400">Communication Preferences</span>
                    <div className="text-slate-200 mt-1">
                      {selectedClient.communicationPreferences || 'Not specified'}
                    </div>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-800/80 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('assistant')}
                    className="px-3 py-1.5 text-xs font-medium bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 rounded-lg hover:bg-cyan-500/25"
                  >
                    Ask AI Assistant
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('memory')}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 rounded-lg hover:bg-slate-700"
                  >
                    Inspect Hindsight Memories
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('proposals')}
                    className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 rounded-lg hover:bg-slate-700"
                  >
                    Proposal Intelligence
                  </button>
                  <button
                    type="button"
                    onClick={handleSynthesizeIntelligence}
                    disabled={relLoading}
                    className="px-3 py-1.5 text-xs font-medium bg-teal-500/15 text-teal-300 border border-teal-500/30 rounded-lg hover:bg-teal-500/25 flex items-center gap-1.5 disabled:opacity-50"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>
                      {relLoading
                        ? 'Analyzing Relationship...'
                        : 'Analyze Relationship Intelligence'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Client Relationship Intelligence Panel */}
              {relIntel && (
                <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                    <div>
                      <h3 className="text-base font-semibold text-white">
                        Client Relationship Intelligence — {selectedClient.name}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Preference evolution, objections, unresolved commitments, decision patterns, risks, and actions grounded in memory evidence.
                      </p>
                    </div>
                    {relProvider && (
                      <span className="text-xs font-mono text-slate-400">{relProvider}</span>
                    )}
                  </div>

                  {relHindsightNotice && (
                    <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-200">
                      {relHindsightNotice}
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                    <div className="space-y-2.5">
                      <div className="font-semibold text-cyan-300">Preference Evolution</div>
                      {relIntel.preferenceEvolution.length === 0 ? (
                        <p className="text-slate-500">No preference timeline recorded.</p>
                      ) : (
                        relIntel.preferenceEvolution.map((p, i) => (
                          <div
                            key={i}
                            className="p-3 bg-[#080d18] border border-slate-800 rounded-lg space-y-1"
                          >
                            <div className="font-medium text-white">
                              {p.stage} — {p.preference}
                            </div>
                            <div className="text-slate-400">Evidence: {p.supportingMemoryText}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-amber-300">Previous Objections</div>
                      {relIntel.previousObjections.length === 0 ? (
                        <p className="text-slate-500">No objections recorded.</p>
                      ) : (
                        relIntel.previousObjections.map((o, i) => (
                          <div
                            key={i}
                            className="p-3 bg-[#080d18] border border-slate-800 rounded-lg space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-white">{o.objection}</span>
                              <span className="font-mono text-slate-400">{o.status}</span>
                            </div>
                            <div className="text-slate-400">Evidence: {o.supportingMemoryText}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-teal-300">Unresolved Commitments</div>
                      {relIntel.unresolvedCommitments.length === 0 ? (
                        <p className="text-slate-500">No unresolved commitments.</p>
                      ) : (
                        relIntel.unresolvedCommitments.map((c, i) => (
                          <div
                            key={i}
                            className="p-3 bg-[#080d18] border border-slate-800 rounded-lg space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-white">{c.commitment}</span>
                              {c.dueDate && (
                                <span className="font-mono text-slate-400">{c.dueDate}</span>
                              )}
                            </div>
                            <div className="text-slate-400">Evidence: {c.supportingMemoryText}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-slate-200">Historical Decision Patterns</div>
                      {relIntel.decisionPatterns.length === 0 ? (
                        <p className="text-slate-500">No decision patterns identified yet.</p>
                      ) : (
                        relIntel.decisionPatterns.map((d, i) => (
                          <div
                            key={i}
                            className="p-3 bg-[#080d18] border border-slate-800 rounded-lg space-y-1"
                          >
                            <div className="font-medium text-white">{d.pattern}</div>
                            <div className="text-slate-400">Evidence: {d.supportingMemoryText}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-red-300">Project Risk Indicators</div>
                      {relIntel.riskIndicators.length === 0 ? (
                        <p className="text-slate-500">No elevated risks flagged.</p>
                      ) : (
                        relIntel.riskIndicators.map((r, i) => (
                          <div
                            key={i}
                            className="p-3 bg-[#080d18] border border-slate-800 rounded-lg space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-white">{r.risk}</span>
                              <span
                                className={`font-mono uppercase ${
                                  r.severity === 'high'
                                    ? 'text-red-400'
                                    : r.severity === 'medium'
                                      ? 'text-amber-400'
                                      : 'text-teal-400'
                                }`}
                              >
                                {r.severity}
                              </span>
                            </div>
                            <div className="text-slate-400">Evidence: {r.supportingMemoryText}</div>
                          </div>
                        ))
                      )}
                    </div>

                    <div className="space-y-2.5">
                      <div className="font-semibold text-cyan-300">Recommended Next Actions</div>
                      {relIntel.recommendedNextActions.length === 0 ? (
                        <p className="text-slate-500">No next actions generated.</p>
                      ) : (
                        relIntel.recommendedNextActions.map((a, i) => (
                          <div
                            key={i}
                            className="p-3 bg-[#080d18] border border-slate-800 rounded-lg space-y-1"
                          >
                            <div className="font-medium text-white">{a.action}</div>
                            <div className="text-slate-300">{a.rationale}</div>
                            <div className="text-slate-400">Evidence: {a.supportingMemoryText}</div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Capture Interaction Form */}
              <form
                onSubmit={handleLogInteraction}
                className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-semibold text-white flex items-center gap-2">
                      <MessageSquarePlus className="w-4 h-4 text-cyan-400" />
                      <span>Capture Interaction & Retain in Hindsight</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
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
                      className="px-3 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 rounded-lg hover:bg-cyan-500/20 whitespace-nowrap self-start"
                    >
                      Load Demo Interaction 1
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Channel</label>
                    <select
                      value={intChannel}
                      onChange={(e) =>
                        setIntChannel(e.target.value as typeof intChannel)
                      }
                      className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
                    >
                      <option value="meeting">Meeting</option>
                      <option value="call">Phone / Video Call</option>
                      <option value="email">Email</option>
                      <option value="chat">WhatsApp / Chat</option>
                      <option value="note">Internal Note</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs text-slate-400 mb-1">Interaction Title</label>
                    <input
                      required
                      value={intTitle}
                      onChange={(e) => setIntTitle(e.target.value)}
                      placeholder="e.g. Initial discovery meeting on website redesign"
                      className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-slate-400 mb-1">
                    Conversation / Meeting Notes
                  </label>
                  <textarea
                    required
                    rows={4}
                    value={intContent}
                    onChange={(e) => setIntContent(e.target.value)}
                    placeholder="Paste meeting notes, requirements, budget constraints, objections, or commitments..."
                    className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submittingInt}
                    className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg transition-colors"
                  >
                    {submittingInt ? 'Extracting & Retaining...' : 'Extract Facts & Retain Memory'}
                  </button>
                </div>
              </form>

              {/* Interaction History */}
              <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
                <h3 className="text-base font-semibold text-white">
                  Interaction History ({interactions.length})
                </h3>
                {loadingDetail ? (
                  <div className="text-xs text-slate-500">Loading interactions...</div>
                ) : interactions.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No interactions captured for {selectedClient.name} yet. Log one above to begin
                    building persistent memory.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-800/80">
                    {interactions.map((item) => (
                      <div key={item.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-medium text-white">{item.title}</div>
                            <div className="text-xs text-slate-400 mt-0.5">
                              {item.channel} · {formatDateTime(item.createdAt)} ·{' '}
                              <span
                                className={
                                  item.hindsightStatus === 'retained'
                                    ? 'text-teal-400'
                                    : 'text-red-400'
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
                              className="px-2.5 py-1 text-xs bg-slate-800 hover:bg-slate-700 text-cyan-300 rounded-md flex items-center gap-1.5"
                            >
                              <RotateCw className="w-3 h-3" />
                              <span>Retry Retain</span>
                            </button>
                          )}
                        </div>

                        <p className="text-xs text-slate-300 whitespace-pre-line leading-relaxed">
                          {item.rawContent}
                        </p>

                        {item.extractedFacts && (
                          <div className="pt-2 text-xs text-slate-400 space-y-1">
                            <div>
                              <span className="text-slate-300 font-medium">Extracted Summary: </span>
                              {item.extractedFacts.summary}
                            </div>
                            {item.extractedFacts.requirements.length > 0 && (
                              <div>
                                <span className="text-slate-300 font-medium">Requirements: </span>
                                {item.extractedFacts.requirements.join(' · ')}
                              </div>
                            )}
                            {item.extractedFacts.preferences.length > 0 && (
                              <div>
                                <span className="text-slate-300 font-medium">Preferences: </span>
                                {item.extractedFacts.preferences.join(' · ')}
                              </div>
                            )}
                          </div>
                        )}

                        {item.hindsightError && (
                          <div className="text-xs text-red-400">{item.hindsightError}</div>
                        )}
                      </div>
                    ))}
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
