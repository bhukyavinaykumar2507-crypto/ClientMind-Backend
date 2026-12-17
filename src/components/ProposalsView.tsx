import React, { useEffect, useState } from 'react';
import { Briefcase, AlertCircle, Eye } from 'lucide-react';
import type { ClientRecord, ProposalRecord } from '../types';
import { apiRequest, formatDateTime } from '../lib/api';

interface ProposalsViewProps {
  client: ClientRecord | null;
}

export const ProposalsView: React.FC<ProposalsViewProps> = ({ client }) => {
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [guidance, setGuidance] = useState('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCompareId, setShowCompareId] = useState<string | null>(null);
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(null);

  const loadProposals = async () => {
    if (!client) {
      setProposals([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ proposals: ProposalRecord[] }>(
        `/api/clients/${client.id}/proposals`
      );
      setProposals(res.proposals);
    } catch {
      setProposals([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setError(null);
    loadProposals();
  }, [client?.id]);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await apiRequest<{
        proposal: ProposalRecord;
        hindsightError?: string;
      }>(`/api/clients/${client.id}/proposals`, {
        method: 'POST',
        body: JSON.stringify({ guidance: guidance.trim() || undefined }),
      });
      setGuidance('');
      await loadProposals();
      if (res.hindsightError) {
        setError(`Hindsight notice: ${res.hindsightError}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Proposal generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const handleStatusChange = async (
    proposalId: string,
    status: ProposalRecord['status']
  ) => {
    try {
      await apiRequest(`/api/proposals/${proposalId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadProposals();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  if (!client) {
    return (
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-8 text-center text-sm text-slate-400">
        Select a client in the top bar to generate outcome-informed proposals.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Proposal Intelligence — {client.name}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Crafts proposals informed by requirements, budget, design preferences, and past outcomes.
          </p>
        </div>
        {client.name.includes('Aarav') && (
          <button
            type="button"
            onClick={() =>
              setGuidance(
                'Prepare a better proposal for this client based on everything we have learned.'
              )
            }
            className="px-3 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 rounded-lg hover:bg-cyan-500/20 self-start whitespace-nowrap"
          >
            Load Demo Prompt 4
          </button>
        )}
      </div>

      <form
        onSubmit={handleGenerate}
        className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-5 flex flex-col sm:flex-row gap-3"
      >
        <input
          value={guidance}
          onChange={(e) => setGuidance(e.target.value)}
          placeholder="Optional guidance (e.g. Emphasize phased delivery within ₹40,000 budget)"
          className="flex-1 px-3.5 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
        />
        <button
          type="submit"
          disabled={generating}
          className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Briefcase className="w-4 h-4" />
          <span>{generating ? 'Synthesizing Proposal...' : 'Generate Smart Proposal'}</span>
        </button>
      </form>

      {error && (
        <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-[#0f172a] border border-slate-800 rounded-xl p-8 text-xs text-slate-400">
          Loading proposals and recalled Hindsight evidence...
        </div>
      ) : proposals.length === 0 ? (
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-10 text-center text-xs text-slate-400">
          No proposals created for {client.name} yet. Generate one above to see Hindsight-informed
          pricing, scope, and outcome adaptation.
        </div>
      ) : (
        <div className="space-y-6">
          {proposals.map((p) => (
            <div
              key={p.id}
              className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div>
                  <div className="text-xs font-mono text-slate-400">
                    Version {p.version} · {formatDateTime(p.createdAt)} ·{' '}
                    {p.basedOnMemories.length} memory item(s) recalled
                  </div>
                  <h2 className="text-lg font-semibold text-white mt-1">{p.title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={p.status}
                    onChange={(e) =>
                      handleStatusChange(p.id, e.target.value as ProposalRecord['status'])
                    }
                    className="px-3 py-1.5 text-xs bg-[#080d18] border border-slate-700 rounded-lg text-slate-200"
                  >
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="accepted">Accepted</option>
                    <option value="rejected">Rejected</option>
                    <option value="won">Won</option>
                    <option value="lost">Lost</option>
                  </select>
                </div>
              </div>

              <div className="p-4 bg-[#090e1a] border border-cyan-500/25 rounded-lg text-xs space-y-1">
                <div className="font-semibold text-cyan-300">
                  How Client History & Outcomes Influenced This Proposal
                </div>
                <p className="text-slate-200 leading-relaxed">{p.outcomeInfluenceExplanation}</p>
              </div>

              <div className="space-y-2 text-xs">
                <h3 className="font-semibold text-slate-300">Executive Summary</h3>
                <p className="text-sm text-slate-200 leading-relaxed">{p.executiveSummary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-2">
                  <h3 className="font-semibold text-slate-300">Scope</h3>
                  <p className="text-slate-300 leading-relaxed">{p.scope}</p>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-slate-300">Deliverables</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-300">
                    {p.deliverables.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1">
                  <h3 className="font-semibold text-slate-300">Timeline</h3>
                  <p className="text-slate-200 font-mono">{p.timeline}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="font-semibold text-slate-300">Pricing Proposal</h3>
                  <p className="text-cyan-300 font-mono tabular-nums">{p.pricingEstimate}</p>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-slate-300">Assumptions</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-400">
                    {p.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-slate-300">Next Steps</h3>
                  <ul className="list-disc pl-4 space-y-1 text-slate-300">
                    {p.nextSteps.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setShowCompareId(showCompareId === p.id ? null : p.id)}
                  className="text-cyan-400 hover:text-cyan-300 flex items-center gap-1.5 font-medium"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {showCompareId === p.id
                      ? 'Hide Generic Baseline Comparison'
                      : 'Compare vs. Generic Memory-Less Proposal'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedEvidenceId(expandedEvidenceId === p.id ? null : p.id)
                  }
                  className="text-teal-400 hover:text-teal-300 flex items-center gap-1.5 font-medium"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>
                    {expandedEvidenceId === p.id
                      ? 'Hide Memory Evidence'
                      : `Inspect Memory Evidence (${p.basedOnMemories.length})`}
                  </span>
                </button>
              </div>

              {showCompareId === p.id && (
                <div className="p-4 bg-[#090e1a] border border-slate-800 rounded-lg text-xs space-y-1.5">
                  <div className="font-medium text-slate-400">
                    Generic Recommendation (Without Client History / Outcome Memory)
                  </div>
                  <p className="text-slate-400 leading-relaxed">{p.genericBaselineSummary}</p>
                </div>
              )}

              {expandedEvidenceId === p.id && (
                <div className="pt-3 border-t border-slate-800/80 space-y-2.5 text-xs">
                  <div className="font-medium text-cyan-400">
                    Retrieved Hindsight Evidence Used in Proposal v{p.version}
                  </div>
                  {p.basedOnMemories.length === 0 ? (
                    <p className="text-slate-500">
                      No remote Hindsight memory items were returned when drafting this proposal.
                    </p>
                  ) : (
                    p.basedOnMemories.map((ev) => (
                      <div
                        key={ev.id}
                        className="p-3.5 bg-[#090e1a] border border-slate-800 rounded-lg space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400 font-mono text-[11px]">
                          <span>
                            Client: <span className="text-slate-200">{ev.clientName || client.name}</span> · Source: <span className="text-cyan-300">{ev.sourceInteraction || ev.context || ev.documentId || ev.type}</span>
                          </span>
                          <span className="tabular-nums">
                            {ev.score != null ? `score: ${ev.score.toFixed(3)}` : ev.id}
                          </span>
                        </div>
                        <p className="text-slate-100 leading-relaxed">{ev.text}</p>
                        <div className="pt-1.5 border-t border-slate-800/70 grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                          <div className="text-slate-400">
                            Status: <span className="font-mono text-teal-400">{ev.operationStatus || 'Hindsight recall'}</span>
                          </div>
                          <div className="text-slate-300">
                            Influence: <span className="text-slate-200">{ev.influenceExplanation || 'Informed proposal scope and budget fit.'}</span>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
