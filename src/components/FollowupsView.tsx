import React, { useEffect, useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react';
import type { ClientRecord, FollowupRecord } from '../types';
import { apiRequest, formatShortDate } from '../lib/api';

interface FollowupsViewProps {
  clients: ClientRecord[];
  selectedClientId: string;
}

export const FollowupsView: React.FC<FollowupsViewProps> = ({ clients, selectedClientId }) => {
  const [followups, setFollowups] = useState<FollowupRecord[]>([]);
  const [filterStatus, setFilterStatus] = useState<'all' | 'open' | 'completed'>('open');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<FollowupRecord['category']>('followup');
  const [dueDate, setDueDate] = useState('');
  const [evidence, setEvidence] = useState('');
  const [loading, setLoading] = useState(true);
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add commitment');
    }
  };

  const handleToggle = async (item: FollowupRecord) => {
    const nextStatus = item.status === 'completed' ? 'open' : 'completed';
    await apiRequest(`/api/followups/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: nextStatus }),
    });
    await loadFollowups();
  };

  const handleDelete = async (id: string) => {
    await apiRequest(`/api/followups/${id}`, { method: 'DELETE' });
    await loadFollowups();
  };

  const filtered = followups.filter((f) =>
    filterStatus === 'all' ? true : f.status === filterStatus
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Follow-ups & Commitments
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Tracks confirmed deliverables, explicit due dates, pending decisions, and client risks.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#0f172a] border border-slate-800 rounded-lg self-start">
          {(['open', 'completed', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilterStatus(tab)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize ${
                filterStatus === tab
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-200">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <input
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Confirmed commitment or deliverable..."
          className="sm:col-span-4 px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
        />
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as FollowupRecord['category'])}
          className="sm:col-span-2 px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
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
          className="sm:col-span-2 px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
        />
        <input
          required
          value={evidence}
          onChange={(e) => setEvidence(e.target.value)}
          placeholder="Confirmed source / meeting quote"
          className="sm:col-span-2 px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
        />
        <button
          type="submit"
          disabled={clients.length === 0}
          className="sm:col-span-2 px-3 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Add</span>
        </button>
      </form>

      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6">
        {loading ? (
          <div className="text-xs text-slate-500">Loading commitments...</div>
        ) : filtered.length === 0 ? (
          <p className="text-xs text-slate-500 text-center py-8">
            No {filterStatus === 'all' ? '' : filterStatus} commitments found. Confirmed dates or
            promises captured in client interactions appear here automatically.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {filtered.map((item) => (
              <div
                key={item.id}
                className="py-3.5 first:pt-0 last:pb-0 flex items-start justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggle(item)}
                    className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center transition-colors ${
                      item.status === 'completed'
                        ? 'bg-teal-500 border-teal-500 text-slate-950'
                        : 'border-slate-600 hover:border-cyan-400'
                    }`}
                    aria-label="Toggle commitment status"
                  >
                    {item.status === 'completed' && <Check className="w-3.5 h-3.5" />}
                  </button>
                  <div>
                    <div
                      className={`text-sm font-medium ${
                        item.status === 'completed' ? 'line-through text-slate-500' : 'text-white'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                      {item.clientName || 'Client'} · {item.category} · Due:{' '}
                      <span className="font-mono tabular-nums">{formatShortDate(item.dueDate)}</span>
                    </div>
                    {item.confirmedEvidence && (
                      <div className="text-xs text-slate-500 mt-0.5">
                        Source: {item.confirmedEvidence}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className="p-1.5 text-slate-500 hover:text-red-400"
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
