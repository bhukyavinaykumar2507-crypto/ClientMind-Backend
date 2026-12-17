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

interface OutcomesViewProps {
  client: ClientRecord | null;
  onNavigate: (section: NavSection) => void;
}

export const OutcomesView: React.FC<OutcomesViewProps> = ({ client, onNavigate }) => {
  const [outcomes, setOutcomes] = useState<OutcomeRecord[]>([]);
  const [proposals, setProposals] = useState<ProposalRecord[]>([]);
  const [loopStages, setLoopStages] = useState<OutcomeLoopStage[]>([]);
  const [selectedStage, setSelectedStage] = useState<number>(1);
  const [outcomeType, setOutcomeType] = useState<OutcomeRecord['outcomeType']>('proposal_rejected');
  const [proposalId, setProposalId] = useState('');
  const [reason, setReason] = useState('');
  const [clientFeedback, setClientFeedback] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const loadData = async () => {
    if (!client) {
      setOutcomes([]);
      setProposals([]);
      setLoopStages([]);
      return;
    }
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
    } catch {
      setOutcomes([]);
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

      setBanner({
        type: res.hindsight.success ? 'success' : 'error',
        text: res.hindsight.success
          ? 'Outcome recorded and retained in Hindsight. Future proposals and assistant answers will adapt using this experience.'
          : `Outcome saved locally, but Hindsight retain failed: ${res.hindsight.error}`,
      });
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to record outcome',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (!client) {
    return (
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-8 text-center text-sm text-slate-400">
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
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Outcome Learning Engine — {client.name}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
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
              className="px-3 py-1.5 text-xs font-medium text-cyan-300 bg-cyan-500/10 border border-cyan-500/25 rounded-lg hover:bg-cyan-500/20 whitespace-nowrap"
            >
              Load Demo Rejection (Step 3)
            </button>
          )}
          <button
            type="button"
            onClick={loadData}
            className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#0f172a] hover:bg-slate-800 border border-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh Loop</span>
          </button>
        </div>
      </div>

      {/* Visual 7-Stage Outcome Learning Loop */}
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-white">
              Outcome Learning Loop Inspector
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Select any stage below to inspect live backend evidence and timestamps for {client.name}.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-cyan-300">
            {completedStagesCount} / {loopStages.length || 7} stages completed
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
          {loopStages.map((st, idx) => {
            const isSelected = st.stage === selectedStage;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => setSelectedStage(st.stage)}
                className={`text-left p-3 rounded-lg border transition-colors flex flex-col justify-between gap-2 ${
                  isSelected
                    ? 'bg-cyan-500/12 border-cyan-500/45'
                    : st.status === 'completed'
                      ? 'bg-[#080d18] border-teal-500/25 hover:border-teal-500/45'
                      : st.status === 'blocked'
                        ? 'bg-[#080d18] border-red-500/30 hover:border-red-500/50'
                        : 'bg-[#080d18] border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-xs font-mono">
                  <span className="text-slate-400">0{st.stage}</span>
                  {st.status === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                  ) : st.status === 'blocked' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                </div>
                <div className="text-xs font-medium text-slate-100 leading-snug">{st.label}</div>
                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span
                    className={
                      st.status === 'completed'
                        ? 'text-teal-400'
                        : st.status === 'blocked'
                          ? 'text-red-400'
                          : 'text-slate-500'
                    }
                  >
                    {st.status}
                  </span>
                  {idx < loopStages.length - 1 && (
                    <ArrowRight className="w-3 h-3 text-slate-600 hidden lg:inline" />
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {activeStageObj && (
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-white">
                Stage {activeStageObj.stage}: {activeStageObj.label}
              </div>
              <div className="font-mono tabular-nums text-slate-400">
                Status:{' '}
                <span
                  className={
                    activeStageObj.status === 'completed'
                      ? 'text-teal-400'
                      : activeStageObj.status === 'blocked'
                        ? 'text-red-400'
                        : 'text-amber-400'
                  }
                >
                  {activeStageObj.status.toUpperCase()}
                </span>
                {activeStageObj.timestamp ? ` · ${formatDateTime(activeStageObj.timestamp)}` : ''}
              </div>
            </div>

            <p className="text-slate-200 leading-relaxed">{activeStageObj.detail}</p>

            {activeStageObj.evidencePreview && (
              <div className="p-2.5 bg-[#0f172a] border border-slate-800/80 rounded-lg text-slate-300 font-mono break-words">
                Evidence: {activeStageObj.evidencePreview}
              </div>
            )}

            {getStageTargetNav(activeStageObj.key) && (
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate(getStageTargetNav(activeStageObj.key)!)}
                  className="text-cyan-400 hover:text-cyan-300 font-medium inline-flex items-center gap-1"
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
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
            banner.type === 'success'
              ? 'bg-teal-500/10 border-teal-500/30 text-teal-200'
              : 'bg-red-500/10 border-red-500/30 text-red-200'
          }`}
        >
          {banner.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-white flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-cyan-400" />
            <span>Record Business Outcome</span>
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('proposals')}
            className="text-xs text-cyan-400 hover:text-cyan-300"
          >
            Test Revised Proposal
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Outcome Type</label>
            <select
              value={outcomeType}
              onChange={(e) => setOutcomeType(e.target.value as OutcomeRecord['outcomeType'])}
              className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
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
            <label className="block text-xs text-slate-400 mb-1">Linked Proposal (Optional)</label>
            <select
              value={proposalId}
              onChange={(e) => setProposalId(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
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
          <label className="block text-xs text-slate-400 mb-1">Reason for Outcome</label>
          <textarea
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why the proposal or deal succeeded, failed, or was delayed..."
            className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Client Feedback (Optional)</label>
          <input
            value={clientFeedback}
            onChange={(e) => setClientFeedback(e.target.value)}
            placeholder="Direct quote or sentiment from the client"
            className="w-full px-3 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg"
          >
            {submitting ? 'Retaining Outcome...' : 'Record & Retain in Hindsight'}
          </button>
        </div>
      </form>

      {/* Recorded Outcomes History */}
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
        <h2 className="text-base font-semibold text-white">
          Outcome Memory Ledger ({outcomes.length})
        </h2>
        <p className="text-xs text-slate-400">
          Note: ClientMind AI improves recommendations through accumulated Hindsight memory recall and
          reflection, without claiming fine-tuning of underlying model weights.
        </p>

        {outcomes.length === 0 ? (
          <p className="text-xs text-slate-500 py-4">
            No outcomes recorded for {client.name} yet.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {outcomes.map((o) => (
              <div key={o.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-white uppercase tracking-wide">
                    {o.outcomeType.replace(/_/g, ' ')}
                  </span>
                  <span
                    className={`font-mono tabular-nums ${
                      o.hindsightStatus === 'retained' ? 'text-teal-400' : 'text-red-400'
                    }`}
                  >
                    Hindsight: {o.hindsightStatus} · {formatDateTime(o.createdAt)}
                  </span>
                </div>
                <p className="text-slate-200">{o.reason}</p>
                {o.clientFeedback && (
                  <p className="text-slate-400">Feedback: "{o.clientFeedback}"</p>
                )}
                <p className="text-cyan-300">{o.impactSummary}</p>
                {o.hindsightError && <p className="text-red-400">{o.hindsightError}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

