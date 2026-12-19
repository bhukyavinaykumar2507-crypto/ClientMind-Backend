import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import type {
  ClientRecord,
  OutcomeRecord,
  ProposalRecord,
  OutcomeLoopStage,
  NavSection,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';
import { useToast } from '../lib/toast';

interface OutcomesViewProps {
  client: ClientRecord | null;
  onNavigate: (section: NavSection) => void;
  onMemoryActivity?: () => void;
}

export const OutcomesView: React.FC<OutcomesViewProps> = ({
  client,
  onNavigate,
  onMemoryActivity,
}) => {
  const { pushToast } = useToast();
  const [outcomes, setOutcomes] = useState<OutcomeRecord[]>([]);
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [loopStages, setLoopStages] = useState<OutcomeLoopStage[]>([]);
  const [selectedStage, setSelectedStage] = useState<number>(1);
  const [outcomeType, setOutcomeType] = useState<OutcomeRecord['outcomeType']>('proposal_rejected');
  const [proposalId, setProposalId] = useState('');
  const [reason, setReason] = useState('');
  const [clientFeedback, setClientFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    if (!client) {
      setOutcomes([]);
      setProposals([]);
      setLoopStages([]);
      return;
    }
    setRefreshing(true);
    try {
      const [outRes, propRes, relRes] = await Promise.all([
        apiRequest<{ outcomes: OutcomeRecord[] }>(`/api/clients/${client.id}/outcomes`),
        apiRequest<{ proposals: ProposalRecord[] }>(`/api/clients/${client.id}/proposals`),
        apiRequest<{ loopStages: OutcomeLoopStage[] }>(
          `/api/clients/${client.id}/relationship-intelligence`
        ),
      ]);
      setOutcomes(outRes.outcomes);
      setProposals(propRes.proposals);
      setLoopStages(relRes.loopStages);
      const latestActive =
        [...relRes.loopStages].reverse().find((s) => s.status !== 'pending')?.stage ?? 1;
      setSelectedStage(latestActive);
    } catch (err) {
      setOutcomes([]);
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to load outcome learning history',
      });
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setBanner(null);
    loadData();
  }, [client?.id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client) return;
    setSubmitting(true);
    setBanner(null);

    try {
      const res = await apiRequest<{
        outcome: OutcomeRecord;
        hindsight: { success: boolean; error?: string };
      }>(`/api/clients/${client.id}/outcomes`, {
        method: 'POST',
        body: JSON.stringify({
          proposalId: proposalId || null,
          outcomeType,
          reason,
          clientFeedback,
        }),
      });

      setReason('');
      setClientFeedback('');
      await loadData();
      onMemoryActivity?.();

      setBanner({
        type: res.hindsight.success ? 'success' : 'error',
        text: res.hindsight.success
          ? 'Outcome recorded and retained in Hindsight. Future proposals and assistant answers will adapt using this experience.'
          : `Outcome saved locally, but Hindsight retain failed: ${res.hindsight.error}`,
      });
      pushToast({
        kind: res.hindsight.success ? 'success' : 'error',
        title: res.hindsight.success ? 'Memory saved' : 'Operation failed',
        detail: res.hindsight.success ? 'Outcome lesson retained in Hindsight' : res.hindsight.error,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to record outcome';
      setBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setSubmitting(false);
    }
  };

  if (!client) {
    return (
      <div className="cm-card p-8 text-center text-sm text-[var(--cm-text-muted)]">
        Select a client in the top bar to record business outcomes and inspect the Hindsight learning loop.
      </div>
    );
  }

  const activeStageObj = loopStages.find((s) => s.stage === selectedStage) || loopStages[0] || null;
  const completedStagesCount = loopStages.filter((s) => s.status === 'completed').length;

  const getStageTargetNav = (key: string): NavSection | null => {
    if (key === 'interaction') return 'clients';
    if (key === 'retain_context' || key === 'recall_context' || key === 'retain_outcome')
      return 'memory';
    if (key === 'ai_recommendation' || key === 'future_recommendation') return 'proposals';
    return null;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Outcome Learning Engine — {client.name}
          </h1>
          <p className="text-sm text-[var(--cm-text-muted)] mt-1">
            Full closed-loop memory lifecycle: interaction capture, Hindsight retention, recall, recommendation, real outcome, and future adaptation.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          {client.name.includes('Aarav') && (
            <button
              type="button"
              onClick={() => {
                setOutcomeType('proposal_rejected');
                setReason(
                  'The proposal was rejected because the client felt the package exceeded the available budget.'
                );
                setClientFeedback(
                  'We like the minimal direction, but need a focused website package strictly within ₹40,000.'
                );
              }}
              className="px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors"
              style={{
                backgroundColor: 'var(--cm-accent-soft)',
                color: 'var(--cm-accent)',
                border: '1px solid var(--cm-accent-border)',
              }}
            >
              Load Demo Rejection (Step 3)
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            className="cm-btn-secondary px-3 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'cm-ai-spin-slow' : ''}`} />
            <span>Refresh Loop</span>
          </button>
        </div>
      </div>

      {/* Visual 7-Stage Outcome Learning Loop */}
      <div className="cm-card p-6 space-y-5">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)]">
                Outcome Learning Loop Inspector
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Select any stage below to inspect live backend evidence and timestamps for {client.name}.
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums font-medium text-[var(--cm-accent)]">
              {completedStagesCount} / {loopStages.length || 7} stages completed
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--cm-bg-secondary)] overflow-hidden">
            <div
              className="h-full rounded-full cm-progress-fill"
              style={{
                width: `${Math.round((completedStagesCount / (loopStages.length || 7)) * 100)}%`,
                background: 'linear-gradient(90deg, var(--cm-accent), var(--cm-success))',
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-2.5">
          {loopStages.map((st, idx) => {
            const isSelected = st.stage === selectedStage;
            const borderColor = isSelected
              ? 'var(--cm-accent)'
              : st.status === 'completed'
                ? 'var(--cm-success)'
                : st.status === 'blocked'
                  ? 'var(--cm-error)'
                  : 'var(--cm-border)';
            const bgColor = isSelected ? 'var(--cm-accent-soft)' : 'var(--cm-bg-secondary)';

            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setSelectedStage(st.stage)}
                className={`text-left p-3 rounded-[10px] border transition-all hover:-translate-y-0.5 active:scale-[0.98] flex flex-col justify-between gap-2 min-w-0 cm-stagger-${Math.min(idx + 1, 7)}`}
                style={{
                  backgroundColor: bgColor,
                  borderColor,
                }}
              >
                <div className="flex items-center justify-between gap-1 text-xs font-mono">
                  <span className="text-[var(--cm-text-muted)]">0{st.stage}</span>
                  {st.status === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--cm-success)] shrink-0 cm-badge-enter" />
                  ) : st.status === 'blocked' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-[var(--cm-error)] shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-[var(--cm-text-muted)] shrink-0" />
                  )}
                </div>
                <div className="text-xs font-medium text-[var(--cm-text)] leading-snug">
                  {st.label}
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span
                    style={{
                      color:
                        st.status === 'completed'
                          ? 'var(--cm-success)'
                          : st.status === 'blocked'
                            ? 'var(--cm-error)'
                            : 'var(--cm-text-muted)',
                    }}
                  >
                    {st.status}
                  </span>
                  {idx < loopStages.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-[var(--cm-text-muted)] hidden lg:inline" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {activeStageObj && (
          <div
            key={activeStageObj.stage}
            className="cm-surface-secondary cm-expand-enter p-4 space-y-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-[var(--cm-text)]">
                Stage {activeStageObj.stage}: {activeStageObj.label}
              </div>
              <div className="font-mono tabular-nums text-[var(--cm-text-muted)]">
                Status:{' '}
                <span
                  style={{
                    color:
                      activeStageObj.status === 'completed'
                        ? 'var(--cm-success)'
                        : activeStageObj.status === 'blocked'
                          ? 'var(--cm-error)'
                          : 'var(--cm-warning)',
                  }}
                >
                  {activeStageObj.status.toUpperCase()}
                </span>
                {activeStageObj.timestamp ? ` · ${formatDateTime(activeStageObj.timestamp)}` : ''}
              </div>
            </div>

            <p className="text-[var(--cm-text-secondary)] leading-relaxed">{activeStageObj.detail}</p>

            {activeStageObj.evidencePreview && (
              <div className="p-2.5 bg-[var(--cm-card)] border border-[var(--cm-border)] rounded-lg text-[var(--cm-text-secondary)] font-mono break-words">
                Evidence: {activeStageObj.evidencePreview}
              </div>
            )}

            {getStageTargetNav(activeStageObj.key) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate(getStageTargetNav(activeStageObj.key)!)}
                  className="text-[var(--cm-accent)] hover:underline font-medium inline-flex items-center gap-1"
                >
                  <span>Open Stage Workspace</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {banner && (
        <div
          className={`cm-expand-enter p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
            banner.type === 'success' ? 'cm-memory-confirmed' : ''
          }`}
          style={{
            backgroundColor:
              banner.type === 'success' ? 'var(--cm-success-soft)' : 'var(--cm-error-soft)',
            borderColor: banner.type === 'success' ? 'var(--cm-success)' : 'var(--cm-error)',
            color: banner.type === 'success' ? 'var(--cm-success)' : 'var(--cm-error)',
          }}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 cm-badge-enter" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="cm-card p-6 space-y-4">
        {submitting && (
          <div className="cm-memory-loader" aria-label="Retaining outcome in Hindsight" />
        )}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--cm-text)] flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[var(--cm-accent)]" />
            <span>Record Business Outcome</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('proposals')}
            className="text-xs font-medium text-[var(--cm-accent)] hover:underline"
          >
            Test Revised Proposal
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-[var(--cm-text-muted)] mb-1">Outcome Type</label>
            <select
              value={outcomeType}
              onChange={(e) => setOutcomeType(e.target.value as OutcomeRecord['outcomeType'])}
              className="cm-input w-full px-3 py-2 text-sm"
            >
              <option value="proposal_rejected">Proposal Rejected</option>
              <option value="proposal_accepted">Proposal Accepted</option>
              <option value="deal_won">Deal Won</option>
              <option value="deal_lost">Deal Lost</option>
              <option value="project_completed">Project Completed</option>
              <option value="project_delayed">Project Delayed</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--cm-text-muted)] mb-1">
              Linked Proposal (Optional)
            </label>
            <select
              value={proposalId}
              onChange={(e) => setProposalId(e.target.value)}
              className="cm-input w-full px-3 py-2 text-sm"
            >
              <option value="">None / General Outcome</option>
              {proposals.map((p) => (
                <option key={p.id} value={p.id}>
                  v{p.version}: {p.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs text-[var(--cm-text-muted)] mb-1">
            Reason for Outcome
          </label>
          <textarea
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why the proposal or deal succeeded, failed, or was delayed..."
            className="cm-input w-full px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs text-[var(--cm-text-muted)] mb-1">
            Client Feedback (Optional)
          </label>
          <input
            value={clientFeedback}
            onChange={(e) => setClientFeedback(e.target.value)}
            placeholder="Direct quote or sentiment from the client"
            className="cm-input w-full px-3 py-2 text-sm"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="cm-btn-primary px-4 py-2 text-xs disabled:opacity-50"
          >
            {submitting ? 'Retaining Outcome...' : 'Record & Retain in Hindsight'}
          </button>
        </div>
      </form>

      {/* Recorded Outcomes History */}
      <div className="cm-card p-6 space-y-4">
        <h2 className="text-base font-semibold text-[var(--cm-text)]">
          Outcome Memory Ledger ({outcomes.length})
        </h2>
        <p className="text-xs text-[var(--cm-text-muted)]">
          Note: ClientMind AI improves recommendations through accumulated Hindsight memory recall and
          reflection, without claiming fine-tuning of underlying model weights.
        </p>

        {outcomes.length === 0 ? (
          <p className="text-xs text-[var(--cm-text-muted)] py-4">
            No outcomes recorded for {client.name} yet.
          </p>
        ) : (
          <div className="divide-y divide-[var(--cm-border)]">
            {outcomes.map((o, idx) => (
              <div
                key={o.id}
                className="py-4 first:pt-0 last:pb-0 space-y-1.5 text-xs cm-list-item-enter"
                style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--cm-text)] uppercase tracking-wide">
                    {o.outcomeType.replace(/_/g, ' ')}
                  </span>
                  <span
                    className="font-mono tabular-nums"
                    style={{
                      color:
                        o.hindsightStatus === 'retained'
                          ? 'var(--cm-success)'
                          : 'var(--cm-error)',
                    }}
                  >
                    Hindsight: {o.hindsightStatus} · {formatDateTime(o.createdAt)}
                  </span>
                </div>
                <p className="text-[var(--cm-text-secondary)]">{o.reason}</p>
                {o.clientFeedback && (
                  <p className="text-[var(--cm-text-muted)]">Feedback: "{o.clientFeedback}"</p>
                )}
                <p className="text-[var(--cm-accent)]">{o.impactSummary}</p>
                {o.hindsightError && (
                  <p className="text-[var(--cm-error)]">{o.hindsightError}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
