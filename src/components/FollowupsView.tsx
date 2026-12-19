import React, { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { ClientRecord, FollowupRecord } from '../types';
import { apiRequest, formatShortDate } from '../lib/api';
import { useToast } from '../lib/toast';

interface FollowupsViewProps {
  clients: ClientRecord[];
  selectedClientId: string;
  onMemoryActivity?: () => void;
}

export const FollowupsView: React.FC<FollowupsViewProps> = ({
  clients,
  selectedClientId,
  onMemoryActivity,
}) => {
  const { pushToast } = useToast();
  const [followups, setFollowups] = useState<FollowupRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'completed'>('open');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FollowupRecord['category']>('followup');
  const [dueDate, setDueDate] = useState('');
  const [evidence, setEvidence] = useState('');
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadFollowups = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ followups: FollowupRecord[] }>('/api/followups');
      setFollowups(res.followups);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load follow-ups');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFollowups();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetClientId = selectedClientId || clients[0]?.id;
    if (!targetClientId) return;
    setError(null);
    try {
      await apiRequest('/api/followups', {
        method: 'POST',
        body: JSON.stringify({
          clientId: targetClientId,
          title,
          category,
          dueDate: dueDate || null,
          confirmedEvidence: evidence,
        }),
      });
      setTitle('');
      setDueDate('');
      setEvidence('');
      await loadFollowups();
      onMemoryActivity?.();
      pushToast({ kind: 'success', title: 'Follow-up created', detail: title });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to add commitment';
      setError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    }
  };

  const handleToggle = async (item: FollowupRecord) => {
    const nextStatus = item.status === 'completed' ? 'open' : 'completed';
    setBusyId(item.id);
    setError(null);
    try {
      await apiRequest(`/api/followups/${item.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadFollowups();
      onMemoryActivity?.();
      pushToast({
        kind: 'success',
        title: nextStatus === 'completed' ? 'Commitment completed' : 'Commitment reopened',
        detail: item.title,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to update commitment status';
      setError(msg);
      pushToast({ kind: 'error', title: 'Update failed', detail: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await apiRequest(`/api/followups/${id}`, { method: 'DELETE' });
      await loadFollowups();
      onMemoryActivity?.();
      pushToast({ kind: 'info', title: 'Follow-up removed' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to delete commitment';
      setError(msg);
      pushToast({ kind: 'error', title: 'Delete failed', detail: msg });
    } finally {
      setBusyId(null);
    }
  };

  const filtered = followups.filter((f) =>
    filterStatus === 'all' ? true : f.status === filterStatus
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Follow-ups & Commitments
          </h1>
          <p className="text-sm text-[var(--cm-text-muted)] mt-1">
            Tracks confirmed deliverables, explicit due dates, pending decisions, and client risks.
          </p>
        </div>

        <div className="cm-surface-secondary flex items-center gap-1 p-1 self-start">
          {(['open', 'completed', 'all'] as const).map((tab) => {
            const active = filterStatus === tab;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setFilterStatus(tab)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors capitalize"
                style={{
                  backgroundColor: active ? 'var(--cm-card)' : 'transparent',
                  color: active ? 'var(--cm-text)' : 'var(--cm-text-muted)',
                  boxShadow: active ? 'var(--cm-shadow)' : 'none',
                }}
              >
                {tab}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          className="p-3 rounded-xl border text-xs"
          style={{
            backgroundColor: 'var(--cm-error-soft)',
            borderColor: 'var(--cm-error)',
            color: 'var(--cm-error)',
          }}
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="cm-card p-5 grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Confirmed commitment or deliverable..."
          className="cm-input sm:col-span-4 px-3 py-2 text-sm"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as FollowupRecord['category'])}
          className="cm-input sm:col-span-2 px-3 py-2 text-sm"
        >
          <option value="followup">Follow-up</option>
          <option value="deliverable">Deliverable</option>
          <option value="decision">Pending Decision</option>
          <option value="objection">Unresolved Objection</option>
          <option value="risk">Client Risk</option>
        </select>
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="cm-input sm:col-span-2 px-3 py-2 text-sm"
        />
        <input
          required
          value={evidence}
          onChange={(e) => setEvidence(e.target.value)}
          placeholder="Confirmed source / meeting quote"
          className="cm-input sm:col-span-2 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={clients.length === 0}
          className="cm-btn-primary sm:col-span-2 px-3 py-2 text-xs disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </form>

      <div className="cm-card p-6">
        {loading ? (
          <div className="space-y-3">
            <div className="h-14 rounded-xl cm-skeleton" />
            <div className="h-14 rounded-xl cm-skeleton" />
            <div className="h-14 rounded-xl cm-skeleton" />
          </div>
        ) : filtered.length === 0 ? (
          <p key={filterStatus} className="cm-tab-panel text-xs text-[var(--cm-text-muted)] text-center py-8">
            No {filterStatus === 'all' ? '' : filterStatus} commitments found. Confirmed dates or
            promises captured in client interactions appear here automatically.
          </p>
        ) : (
          <div key={filterStatus} className="divide-y divide-[var(--cm-border)] cm-tab-panel">
            {filtered.map((item, idx) => (
              <div
                key={item.id}
                className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4 cm-list-item-enter"
                style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    disabled={busyId === item.id}
                    onClick={() => handleToggle(item)}
                    className="mt-0.5 w-5 h-5 rounded border flex items-center justify-center transition-all active:scale-90 shrink-0 disabled:opacity-50"
                    style={{
                      backgroundColor:
                        item.status === 'completed' ? 'var(--cm-success)' : 'transparent',
                      borderColor:
                        item.status === 'completed' ? 'var(--cm-success)' : 'var(--cm-border)',
                      color: item.status === 'completed' ? '#FFFFFF' : 'transparent',
                    }}
                    aria-label="Toggle commitment status"
                  >
                    {item.status === 'completed' && (
                      <Check className="w-3.5 h-3.5 cm-badge-enter" />
                    )}
                  </button>
                  <div>
                    <div
                      className={`text-sm font-medium transition-colors ${
                        item.status === 'completed'
                          ? 'line-through text-[var(--cm-text-muted)]'
                          : 'text-[var(--cm-text)]'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="text-xs text-[var(--cm-text-secondary)] mt-1">
                      {item.clientName || 'Client'} · {item.category} · Due:{' '}
                      <span className="font-mono tabular-nums">{formatShortDate(item.dueDate)}</span>
                    </div>
                    {item.confirmedEvidence && (
                      <div className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                        Source: {item.confirmedEvidence}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-[var(--cm-text-muted)] hover:text-[var(--cm-error)] transition-all active:scale-90 disabled:opacity-50"
                  aria-label="Delete commitment"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
