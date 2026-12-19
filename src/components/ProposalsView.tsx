import React, { useEffect, useRef, useState } from 'react';
import { Briefcase, AlertCircle, Eye, GitCompare, Sparkles } from 'lucide-react';
import type { ClientRecord, ProposalRecord } from '../types';
import { apiRequest, formatDateTime } from '../lib/api';
import { useToast } from '../lib/toast';

interface ProposalsViewProps {
  client: ClientRecord | null;
  onMemoryActivity?: () => void;
}

export const ProposalsView: React.FC<ProposalsViewProps> = ({ client, onMemoryActivity }) => {
  const { pushToast } = useToast();
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [guidance, setGuidance] = useState('');
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showCompareId, setShowCompareId] = useState<string | null>(null);
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(null);
  const [newlyGeneratedId, setNewlyGeneratedId] = useState<string | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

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
    } catch (err) {
      setProposals([]);
      setError(err instanceof Error ? err.message : 'Failed to load client proposals');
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
      setNewlyGeneratedId(res.proposal.id);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => setNewlyGeneratedId(null), 2600);
      onMemoryActivity?.();
      if (res.hindsightError) {
        setError(`Hindsight notice: ${res.hindsightError}`);
        pushToast({ kind: 'warning', title: 'Proposal generated', detail: res.hindsightError });
      } else {
        pushToast({
          kind: 'success',
          title: 'Proposal updated',
          detail: `v${res.proposal.version} generated from recalled memory`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Proposal generation failed';
      setError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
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
      onMemoryActivity?.();
      pushToast({ kind: 'success', title: 'Proposal updated', detail: `Status set to ${status}` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update status';
      setError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    }
  };

  if (!client) {
    return (
      <div className="cm-card p-8 text-center text-sm text-[var(--cm-text-muted)]">
        Select a client in the top bar to generate outcome-informed proposals.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Proposal Intelligence — {client.name}
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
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
            className="px-3 py-1.5 text-xs font-medium text-[var(--cm-accent)] bg-[var(--cm-accent-soft)] border border-[var(--cm-accent-border)] rounded-[10px] hover:opacity-90 self-start whitespace-nowrap"
          >
            Load Demo Prompt 4
          </button>
        )}
      </div>

      <form
        onSubmit={handleGenerate}
        className={`cm-card p-5 flex flex-col sm:flex-row gap-3 ${generating ? 'cm-memory-scan' : ''}`}
      >
        <input
          value={guidance}
          onChange={(e) => setGuidance(e.target.value)}
          placeholder="Optional guidance (e.g. Emphasize phased delivery within ₹40,000 budget)"
          className="cm-input flex-1 px-3.5 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={generating}
          className="cm-btn-primary px-4 py-2 text-xs disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap"
        >
          <Briefcase className="w-4 h-4" />
          <span>{generating ? 'Synthesizing Proposal...' : 'Generate Smart Proposal'}</span>
        </button>
      </form>

      {generating && (
        <div className="cm-memory-loader" aria-label="Recalling memories and generating proposal" />
      )}

      {error && (
        <div className="cm-expand-enter p-3.5 bg-[var(--cm-warning-soft)] border border-[var(--cm-warning)]/30 rounded-xl text-xs text-[var(--cm-warning)] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <div className="cm-card p-6 space-y-4">
            <div className="cm-memory-loader" />
            <div className="h-5 w-60 rounded-lg cm-skeleton" />
            <div className="h-16 rounded-xl cm-skeleton" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="h-20 rounded-xl cm-skeleton" />
              <div className="h-20 rounded-xl cm-skeleton" />
            </div>
          </div>
        </div>
      ) : proposals.length === 0 ? (
        <div className="cm-card p-10 text-center text-xs text-[var(--cm-text-muted)]">
          No proposals created for {client.name} yet. Generate one above to see Hindsight-informed
          pricing, scope, and outcome adaptation.
        </div>
      ) : (
        <div className="space-y-6">
          {proposals.map((p, idx) => (
            <div
              key={p.id}
              className={`cm-card cm-card-interactive p-5 sm:p-6 space-y-5 min-w-0 cm-stagger-${Math.min(idx + 1, 6)} ${
                newlyGeneratedId === p.id ? 'cm-memory-confirmed' : ''
              }`}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--cm-border)] pb-4">
                <div>
                  <div className="text-xs font-mono text-[var(--cm-text-muted)]">
                    Version {p.version} · {formatDateTime(p.createdAt)} ·{' '}
                    {p.basedOnMemories.length} memory item(s) recalled
                  </div>
                  <h2 className="text-lg font-semibold text-[var(--cm-text)] mt-1">{p.title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={p.status}
                    onChange={(e) =>
                      handleStatusChange(p.id, e.target.value as ProposalRecord['status'])
                    }
                    className="cm-input px-3 py-1.5 text-xs"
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

              <div className="cm-surface-secondary border-[var(--cm-ai)]/30 p-4 text-xs space-y-1">
                <div className="font-semibold text-[var(--cm-ai)]">
                  How Client History & Outcomes Influenced This Proposal
                </div>
                <p className="text-[var(--cm-text)] leading-relaxed">
                  {p.outcomeInfluenceExplanation}
                </p>
              </div>

              <div className="space-y-2 text-xs">
                <h3 className="font-semibold text-[var(--cm-text-secondary)]">Executive Summary</h3>
                <p className="text-sm text-[var(--cm-text)] leading-relaxed">{p.executiveSummary}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                <div className="space-y-2">
                  <h3 className="font-semibold text-[var(--cm-text-secondary)]">Scope</h3>
                  <p className="text-[var(--cm-text-secondary)] leading-relaxed">{p.scope}</p>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-[var(--cm-text-secondary)]">Deliverables</h3>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--cm-text-secondary)]">
                    {p.deliverables.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-1">
                  <h3 className="font-semibold text-[var(--cm-text-secondary)]">Timeline</h3>
                  <p className="text-[var(--cm-text)] font-mono">{p.timeline}</p>
                </div>
                <div className="space-y-1">
                  <h3 className="font-semibold text-[var(--cm-text-secondary)]">Pricing Proposal</h3>
                  <p className="text-[var(--cm-accent)] font-mono tabular-nums">{p.pricingEstimate}</p>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-[var(--cm-text-secondary)]">Assumptions</h3>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--cm-text-muted)]">
                    {p.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div className="space-y-2">
                  <h3 className="font-semibold text-[var(--cm-text-secondary)]">Next Steps</h3>
                  <ul className="list-disc pl-4 space-y-1 text-[var(--cm-text-secondary)]">
                    {p.nextSteps.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-3 border-t border-[var(--cm-border)] flex flex-wrap items-center justify-between gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setShowCompareId(showCompareId === p.id ? null : p.id)}
                  className="text-[var(--cm-accent)] hover:opacity-80 flex items-center gap-1.5 font-medium"
                >
                  <GitCompare className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {showCompareId === p.id
                      ? 'Hide Side-by-Side Comparison'
                      : 'Compare vs. Generic Baseline'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedEvidenceId(expandedEvidenceId === p.id ? null : p.id)
                  }
                  className="text-[var(--cm-success)] hover:opacity-80 flex items-center gap-1.5 font-medium"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {expandedEvidenceId === p.id
                      ? 'Hide Memory Evidence'
                      : `Inspect Memory Evidence (${p.basedOnMemories.length})`}
                  </span>
                </button>
              </div>

              {showCompareId === p.id && (
                <div className="cm-expand-enter pt-3 border-t border-[var(--cm-border)] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="cm-surface-secondary p-4 space-y-2.5 min-w-0">
                    <div className="text-[11px] font-mono text-[var(--cm-warning)]">
                      WITHOUT MEMORY · GENERIC BASELINE
                    </div>
                    <h4 className="font-semibold text-[var(--cm-text)]">
                      Standard Non-Memory Proposal
                    </h4>
                    <p className="text-[var(--cm-text-secondary)] leading-relaxed break-words">
                      {p.genericBaselineSummary}
                    </p>
                    <div className="pt-2 border-t border-[var(--cm-border)] text-[11px] text-[var(--cm-text-muted)]">
                      Recalled memories used: <span className="font-mono tabular-nums">0</span>
                    </div>
                  </div>

                  <div className="cm-surface-elevated border border-[var(--cm-accent-border)] p-4 space-y-2.5 min-w-0">
                    <div className="text-[11px] font-mono text-[var(--cm-accent)] flex items-center gap-1.5">
                      <Sparkles className="w-3 h-3 shrink-0" />
                      <span>WITH HINDSIGHT MEMORY · VERSION {p.version}</span>
                    </div>
                    <h4 className="font-semibold text-[var(--cm-text)]">
                      Client-Informed Proposal ({client.name})
                    </h4>
                    <p className="text-[var(--cm-text)] leading-relaxed break-words">
                      {p.outcomeInfluenceExplanation}
                    </p>
                    <div className="pt-2 border-t border-[var(--cm-border)] grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                      <div className="min-w-0">
                        <div className="text-[var(--cm-text-muted)]">Pricing</div>
                        <div className="font-mono tabular-nums text-[var(--cm-accent)] truncate mt-0.5">
                          {p.pricingEstimate}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[var(--cm-text-muted)]">Timeline</div>
                        <div className="font-mono text-[var(--cm-text)] truncate mt-0.5">
                          {p.timeline}
                        </div>
                      </div>
                      <div className="min-w-0">
                        <div className="text-[var(--cm-text-muted)]">Memories</div>
                        <div className="font-mono tabular-nums text-[var(--cm-success)] mt-0.5">
                          {p.basedOnMemories.length} recalled
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {expandedEvidenceId === p.id && (
                <div className="pt-3 border-t border-[var(--cm-border)] space-y-2.5 text-xs cm-expand-enter">
                  <div className="font-medium text-[var(--cm-accent)]">
                    Retrieved Hindsight Evidence Used in Proposal v{p.version}
                  </div>
                  {p.basedOnMemories.length === 0 ? (
                    <p className="text-[var(--cm-text-muted)]">
                      No remote Hindsight memory items were returned when drafting this proposal.
                    </p>
                  ) : (
                    p.basedOnMemories.map((ev, eIdx) => {
                      const scorePct =
                        ev.score != null
                          ? Math.max(0, Math.min(100, Math.round(ev.score * 100)))
                          : null;
                      return (
                        <div
                          key={ev.id}
                          className="cm-surface-secondary cm-list-item-enter p-3.5 space-y-2.5 min-w-0"
                          style={{ animationDelay: `${Math.min(eIdx, 8) * 35}ms` }}
                        >
                          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 pb-2 border-b border-[var(--cm-border)] text-[11px]">
                            <div className="min-w-0">
                              <div className="text-[var(--cm-text-muted)]">Client</div>
                              <div className="font-medium text-[var(--cm-text)] truncate mt-0.5">
                                {ev.clientName || client.name}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-[var(--cm-text-muted)]">Source</div>
                              <div className="font-mono text-[var(--cm-accent)] truncate mt-0.5">
                                {ev.sourceInteraction || ev.context || ev.documentId || ev.type}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-[var(--cm-text-muted)]">Operation Status</div>
                              <div className="font-mono text-[var(--cm-success)] truncate mt-0.5">
                                {ev.operationStatus || 'Hindsight recall'}
                              </div>
                            </div>
                            <div className="min-w-0">
                              <div className="text-[var(--cm-text-muted)]">Relevance</div>
                              {scorePct != null && ev.score != null ? (
                                <div className="flex items-center gap-2 mt-0.5">
                                  <div className="flex-1 h-1.5 rounded-full bg-[var(--cm-bg)] overflow-hidden">
                                    <div
                                      className="h-full rounded-full bg-[var(--cm-accent)]"
                                      style={{ width: `${scorePct}%` }}
                                    />
                                  </div>
                                  <span className="font-mono tabular-nums text-[var(--cm-text)] shrink-0">
                                    {ev.score.toFixed(3)}
                                  </span>
                                </div>
                              ) : (
                                <div className="font-mono text-[var(--cm-text-muted)] truncate mt-0.5">
                                  {ev.id}
                                </div>
                              )}
                            </div>
                          </div>
                          <p className="text-[var(--cm-text)] leading-relaxed break-words">{ev.text}</p>
                          <div className="text-[11px] text-[var(--cm-text-secondary)]">
                            <span className="text-[var(--cm-text-muted)]">Influence: </span>
                            <span className="text-[var(--cm-text)]">
                              {ev.influenceExplanation || 'Informed proposal scope and budget fit.'}
                            </span>
                          </div>
                        </div>
                      );
                    })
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
