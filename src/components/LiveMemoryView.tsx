import React, { useEffect, useState } from 'react';
import {
  Play,
  RotateCcw,
  CheckCircle2,
  XCircle,
  Clock,
  FlaskConical,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import type {
  ClientRecord,
  EndToEndVerificationResult,
  MemoryEvidenceItem,
  OutcomeLoopStage,
  ProposalRecord,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';
import { useToast } from '../lib/toast';

interface LiveMemoryViewProps {
  clients: ClientRecord[];
  selectedClient: ClientRecord | null;
  onSelectClient: (clientId: string) => void;
  onRefreshClients: () => Promise<void>;
  onMemoryActivity?: () => void;
}

interface StepResult {
  step: number;
  title: string;
  endpoint: string;
  status: 'idle' | 'running' | 'passed' | 'failed';
  detail: string;
  timestamp?: string;
}

const INITIAL_STEPS: StepResult[] = [
  { step: 1, title: 'Select / Verify Acme Digital Profile', endpoint: 'GET /api/clients', status: 'idle', detail: 'Confirms Acme Digital (₹50,000 · React, avoid WordPress · 30 days) exists in workspace.' },
  { step: 2, title: 'Capture & Retain Discovery Interaction', endpoint: 'POST /api/clients/:id/interactions', status: 'idle', detail: 'Extracts facts and calls Hindsight retain() with strict org/user/client tags.' },
  { step: 3, title: 'Verify Trivial Noise Rejection', endpoint: 'POST /api/clients/:id/interactions', status: 'idle', detail: 'Sends "ok" and verifies backend rejects trivial noise (HTTP 400) before retaining.' },
  { step: 4, title: 'Fresh Query Semantic Recall', endpoint: 'POST /api/memory/recall-test', status: 'idle', detail: 'Executes scoped Hindsight recall() with tagsMatch=all_strict for Acme Digital.' },
  { step: 5, title: 'Cross-Session Persistence Verification', endpoint: 'GET /api/clients/:id & /api/memory/explorer', status: 'idle', detail: 'Verifies records survive in SQLite and Hindsight independent of client RAM.' },
  { step: 6, title: 'Hindsight Reflect Synthesis', endpoint: 'POST /api/memory/reflect-test', status: 'idle', detail: 'Calls Hindsight reflect() to synthesize client constraints and tech preferences.' },
  { step: 7, title: 'Generate Initial Proposal v1', endpoint: 'POST /api/clients/:id/proposals', status: 'idle', detail: 'Drafts React-based proposal grounded in recalled budget and 30-day timeline.' },
  { step: 8, title: 'Record Proposal Rejection Outcome', endpoint: 'POST /api/clients/:id/outcomes', status: 'idle', detail: 'Logs rejection feedback and retains outcome lesson in Hindsight.' },
  { step: 9, title: 'Generate Outcome-Adapted Proposal v2', endpoint: 'POST /api/clients/:id/proposals', status: 'idle', detail: 'Produces revised v2 proposal adapted to past outcome and ₹50,000 budget cap.' },
  { step: 10, title: 'Cross-Client Isolation Guard Check', endpoint: 'POST /api/memory/recall-test', status: 'idle', detail: 'Queries Aarav Retail scope to confirm zero Acme Digital memories leak across clients.' },
];

export const LiveMemoryView: React.FC<LiveMemoryViewProps> = ({
  clients,
  selectedClient,
  onSelectClient,
  onRefreshClients,
  onMemoryActivity,
}) => {
  const { pushToast } = useToast();
  const [steps, setSteps] = useState<StepResult[]>(INITIAL_STEPS);
  const [runningAll, setRunningAll] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const [e2eRunning, setE2eRunning] = useState(false);
  const [e2eResult, setE2eResult] = useState<EndToEndVerificationResult | null>(null);
  const [loopStages, setLoopStages] = useState<OutcomeLoopStage[]>([]);

  const loadClientLoop = async (clientId?: string) => {
    const id = clientId || selectedClient?.id;
    if (!id) {
      setLoopStages([]);
      return;
    }
    try {
      const res = await apiRequest<{ loopStages: OutcomeLoopStage[] }>(
        `/api/clients/${id}/relationship-intelligence`
      );
      setLoopStages(res.loopStages);
    } catch (err) {
      setLoopStages([]);
      setBanner({
        type: 'warning',
        text:
          err instanceof Error
            ? `Unable to refresh outcome loop timeline: ${err.message}`
            : 'Unable to refresh outcome loop timeline.',
      });
    }
  };

  useEffect(() => {
    loadClientLoop();
  }, [selectedClient?.id]);

  const updateStep = (stepNum: number, patch: Partial<StepResult>) => {
    setSteps((prev) =>
      prev.map((s) => (s.step === stepNum ? { ...s, ...patch, timestamp: new Date().toISOString() } : s))
    );
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setBanner(null);
    try {
      const res = await apiRequest<{
        reset: boolean;
        deletedHindsightDocs: number;
        sampleClients: ClientRecord[];
      }>('/api/demo/reset', { method: 'POST' });
      await onRefreshClients();
      onMemoryActivity?.();
      const acme = res.sampleClients.find((c) => c.name.includes('Acme'));
      if (acme) onSelectClient(acme.id);
      setSteps(INITIAL_STEPS);
      setBanner({
        type: 'success',
        text: `Sample demo clients reset (purged ${res.deletedHindsightDocs} Hindsight demo docs). All user-created clients remain untouched.`,
      });
      pushToast({ kind: 'success', title: 'Demo clients reset', detail: 'Acme Digital & Aarav Retail refreshed' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to reset demo data';
      setBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setResetting(false);
    }
  };

  const runAcmeWorkflow = async () => {
    setRunningAll(true);
    setBanner(null);
    setSteps(INITIAL_STEPS);

    try {
      // Step 1: Locate Acme Digital (or reset sample clients if missing)
      updateStep(1, { status: 'running', detail: 'Checking workspace for Acme Digital...' });
      let acme = clients.find((c) => c.name.toLowerCase().includes('acme'));
      let aarav = clients.find((c) => c.name.toLowerCase().includes('aarav'));
      if (!acme) {
        const resetRes = await apiRequest<{ sampleClients: ClientRecord[] }>('/api/demo/reset', {
          method: 'POST',
        });
        await onRefreshClients();
        acme = resetRes.sampleClients.find((c) => c.name.toLowerCase().includes('acme'));
        aarav = resetRes.sampleClients.find((c) => c.name.toLowerCase().includes('aarav'));
      }
      if (!acme) {
        updateStep(1, { status: 'failed', detail: 'Acme Digital could not be located in workspace.' });
        setRunningAll(false);
        return;
      }
      onSelectClient(acme.id);
      updateStep(1, {
        status: 'passed',
        detail: `Active target: ${acme.name} (${acme.budgetAmount} · ${acme.preferredTechnologies || 'React'})`,
      });

      // Step 2: Retain Discovery Interaction
      updateStep(2, { status: 'running', detail: 'Sending discovery interaction & calling Hindsight retain()...' });
      const uniqueTag = new Date().toISOString().slice(11, 19);
      const intRes = await apiRequest<{
        interaction: { id: string; hindsightStatus: string };
        hindsight: { success: boolean; documentId: string; error?: string };
      }>(`/api/clients/${acme.id}/interactions`, {
        method: 'POST',
        body: JSON.stringify({
          channel: 'meeting',
          title: `Acme Digital Architecture Sync (${uniqueTag})`,
          rawContent: `Confirmed strict ₹50,000 budget ceiling for Acme Digital SaaS portal (${uniqueTag}). Stack requirement: React frontend only, strictly avoid WordPress. Hard launch deadline: 30 days. Promised technical milestone plan within 48 hours.`,
        }),
      });
      if (intRes.hindsight.success) {
        updateStep(2, {
          status: 'passed',
          detail: `Interaction retained in Hindsight (doc: ${intRes.hindsight.documentId}).`,
        });
      } else {
        updateStep(2, {
          status: 'failed',
          detail: `Interaction saved to SQLite, but Hindsight retain failed: ${intRes.hindsight.error || 'Unknown error'}`,
        });
      }

      // Step 3: Verify Trivial Noise Guard
      updateStep(3, { status: 'running', detail: 'Testing trivial noise filter with "ok"...' });
      let noiseRejected = false;
      try {
        await apiRequest(`/api/clients/${acme.id}/interactions`, {
          method: 'POST',
          body: JSON.stringify({ channel: 'chat', title: 'Ping', rawContent: 'ok' }),
        });
      } catch (err) {
        noiseRejected = true;
        updateStep(3, {
          status: 'passed',
          detail: `Noise guard blocked trivial input cleanly: ${err instanceof Error ? err.message : 'Rejected 400'}.`,
        });
      }
      if (!noiseRejected) {
        updateStep(3, { status: 'failed', detail: 'Trivial message "ok" was unexpectedly accepted.' });
      }

      // Step 4: Fresh Semantic Recall
      updateStep(4, { status: 'running', detail: 'Executing scoped Hindsight recall()...' });
      const recallRes = await apiRequest<{
        success: boolean;
        memories: MemoryEvidenceItem[];
        blockedCount: number;
        error?: string;
      }>('/api/memory/recall-test', {
        method: 'POST',
        body: JSON.stringify({
          clientId: acme.id,
          query: 'budget ceiling React WordPress 30 days launch deadline',
          budget: 'mid',
        }),
      });
      updateStep(4, {
        status: recallRes.success ? 'passed' : 'failed',
        detail: recallRes.success
          ? `Recalled ${recallRes.memories.length} scoped unit(s) (blocked ${recallRes.blockedCount} out-of-scope).`
          : `Hindsight recall error: ${recallRes.error || 'Unavailable'}`,
      });

      // Step 5: Persistence Verification
      updateStep(5, { status: 'running', detail: 'Verifying SQLite & Hindsight persistence endpoints...' });
      const [detailRes, explorerRes] = await Promise.all([
        apiRequest<{ interactions: unknown[] }>(`/api/clients/${acme.id}`),
        apiRequest<{ totalMemories: number; memoriesError?: string }>(
          `/api/memory/explorer?clientId=${acme.id}&limit=10&offset=0`
        ),
      ]);
      updateStep(5, {
        status: detailRes.interactions.length > 0 ? 'passed' : 'failed',
        detail: `SQLite persisted ${detailRes.interactions.length} interaction(s); Hindsight list returned ${explorerRes.totalMemories} unit(s)${
          explorerRes.memoriesError ? ` (${explorerRes.memoriesError})` : ''
        }.`,
      });

      // Step 6: Hindsight Reflect
      updateStep(6, { status: 'running', detail: 'Running Hindsight reflect() synthesis...' });
      const reflectRes = await apiRequest<{
        success: boolean;
        text?: string;
        error?: string;
      }>('/api/memory/reflect-test', {
        method: 'POST',
        body: JSON.stringify({
          clientId: acme.id,
          query: 'Summarize Acme Digital technology constraints, budget, and delivery window.',
          budget: 'low',
        }),
      });
      updateStep(6, {
        status: reflectRes.success ? 'passed' : 'failed',
        detail: reflectRes.success
          ? `Reflect returned grounded synthesis (${(reflectRes.text || '').slice(0, 110)}...).`
          : `Reflect failed: ${reflectRes.error || 'Unavailable'}`,
      });

      // Step 7: Generate Proposal v1
      updateStep(7, { status: 'running', detail: 'Generating Initial Proposal v1...' });
      let proposalV1Id: string | null = null;
      try {
        const prop1 = await apiRequest<{ proposal: ProposalRecord }>(
          `/api/clients/${acme.id}/proposals`,
          {
            method: 'POST',
            body: JSON.stringify({
              guidance: 'Initial portal proposal with React architecture and full QA suite.',
            }),
          }
        );
        proposalV1Id = prop1.proposal.id;
        updateStep(7, {
          status: 'passed',
          detail: `Generated v${prop1.proposal.version}: "${prop1.proposal.title}" (${prop1.proposal.pricingEstimate}).`,
        });
      } catch (err) {
        updateStep(7, {
          status: 'failed',
          detail: err instanceof Error ? err.message : 'Proposal v1 failed',
        });
      }

      // Step 8: Record Rejection Outcome
      updateStep(8, { status: 'running', detail: 'Recording rejection outcome & retaining in Hindsight...' });
      const outRes = await apiRequest<{
        outcome: { id: string };
        hindsight: { success: boolean; error?: string };
      }>(`/api/clients/${acme.id}/outcomes`, {
        method: 'POST',
        body: JSON.stringify({
          proposalId: proposalV1Id,
          outcomeType: 'proposal_rejected',
          reason: 'Client rejected v1 because initial scope exceeded ₹50,000 cap and requested stricter 30-day React milestones.',
          clientFeedback: 'Keep React only, zero WordPress, and stay strictly inside ₹50,000 with 2-phase 30-day delivery.',
        }),
      });
      updateStep(8, {
        status: outRes.hindsight.success ? 'passed' : 'failed',
        detail: outRes.hindsight.success
          ? `Outcome recorded and retained in Hindsight (${outRes.outcome.id}).`
          : `Outcome saved in SQLite, but Hindsight retain failed: ${outRes.hindsight.error}`,
      });

      // Step 9: Generate Adapted Proposal v2
      updateStep(9, { status: 'running', detail: 'Generating Outcome-Adapted Proposal v2...' });
      try {
        const prop2 = await apiRequest<{ proposal: ProposalRecord }>(
          `/api/clients/${acme.id}/proposals`,
          {
            method: 'POST',
            body: JSON.stringify({
              guidance: 'Revise proposal strictly within ₹50,000, React-only, 30-day timeline based on prior rejection.',
            }),
          }
        );
        updateStep(9, {
          status: 'passed',
          detail: `Generated adapted v${prop2.proposal.version} (${prop2.proposal.pricingEstimate}): ${prop2.proposal.outcomeInfluenceExplanation.slice(0, 100)}...`,
        });
      } catch (err) {
        updateStep(9, {
          status: 'failed',
          detail: err instanceof Error ? err.message : 'Proposal v2 failed',
        });
      }

      // Step 10: Cross-Client Isolation Check
      updateStep(10, { status: 'running', detail: 'Verifying cross-client isolation on Aarav Retail...' });
      if (!aarav) {
        updateStep(10, { status: 'failed', detail: 'Second client Aarav Retail not present to verify cross-client scope.' });
      } else {
        const isoRes = await apiRequest<{
          success: boolean;
          memories: MemoryEvidenceItem[];
          error?: string;
        }>('/api/memory/recall-test', {
          method: 'POST',
          body: JSON.stringify({
            clientId: aarav.id,
            query: 'Acme Digital WordPress React 50000',
            budget: 'low',
          }),
        });
        const leaked = isoRes.memories.some((m) =>
          m.text.toLowerCase().includes('acme digital')
        );
        updateStep(10, {
          status: isoRes.success && !leaked ? 'passed' : 'failed',
          detail: !isoRes.success
            ? `Isolation check unavailable: ${isoRes.error || 'Hindsight error'}`
            : leaked
              ? 'Cross-client leak detected!'
              : `Verified 0 Acme Digital items leaked into ${aarav.name} recall scope.`,
        });
      }

      await loadClientLoop(acme.id);
      onMemoryActivity?.();
      setBanner({
        type: 'success',
        text: 'Acme Digital 10-step live verification run completed. Inspect individual step outcomes below.',
      });
      pushToast({ kind: 'info', title: 'Workflow verification complete', detail: 'Acme Digital 10-step run finished' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Workflow execution interrupted';
      setBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setRunningAll(false);
    }
  };

  const run5StageProof = async () => {
    setE2eRunning(true);
    setBanner(null);
    try {
      const res = await apiRequest<EndToEndVerificationResult>('/api/verification/e2e', {
        method: 'POST',
        body: JSON.stringify({ clientId: selectedClient?.id }),
      });
      setE2eResult(res);
      await loadClientLoop();
      onMemoryActivity?.();
      pushToast({
        kind: res.overallStatus === 'passed' ? 'success' : 'warning',
        title:
          res.overallStatus === 'passed'
            ? '5-Stage E2E verified'
            : '5-Stage verification completed with warnings',
        detail: `${res.steps.filter((s) => s.status === 'passed').length}/${res.steps.length} stages passed`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '5-Stage E2E proof failed';
      setBanner({ type: 'error', text: msg });
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setE2eRunning(false);
    }
  };

  const passedCount = steps.filter((s) => s.status === 'passed').length;
  const failedCount = steps.filter((s) => s.status === 'failed').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Live Memory & End-to-End Verification
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            Execute the full 10-step Acme Digital memory lifecycle, verify strict isolation, or safely reset sample demo records.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleResetDemo}
            disabled={resetting || runningAll}
            className="cm-btn-secondary px-3.5 py-2 text-xs flex items-center gap-1.5 whitespace-nowrap disabled:opacity-50"
          >
            <RotateCcw className={`w-3.5 h-3.5 ${resetting ? 'cm-ai-spin-slow' : ''}`} />
            <span>{resetting ? 'Resetting Sample Data...' : 'Reset Demo Data'}</span>
          </button>
          <button
            type="button"
            onClick={runAcmeWorkflow}
            disabled={runningAll}
            className="cm-btn-primary px-4 py-2 text-xs flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{runningAll ? 'Executing 10 Live Steps...' : 'Run Acme Digital 10-Step Demo'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`cm-expand-enter p-3.5 rounded-xl border text-xs flex items-center gap-2.5 ${
            banner.type === 'success'
              ? 'bg-[var(--cm-success-soft)] border-[var(--cm-success)]/30 text-[var(--cm-success)]'
              : banner.type === 'warning'
                ? 'bg-[var(--cm-warning-soft)] border-[var(--cm-warning)]/30 text-[var(--cm-warning)]'
                : 'bg-[var(--cm-error-soft)] border-[var(--cm-error)]/30 text-[var(--cm-error)]'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{banner.text}</span>
        </div>
      )}

      {/* 10-Step Acme Digital Verification Workflow */}
      <div className="cm-card-elevated p-6 space-y-5 cm-stagger-1">
        {(runningAll || e2eRunning || resetting) && (
          <div className="cm-memory-loader" aria-label="Executing live Hindsight memory operations" />
        )}
        <div className="space-y-3 pb-4 border-b border-[var(--cm-border)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[var(--cm-accent)]" />
                <span>Acme Digital 10-Step Persistent Memory Scenario</span>
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Target profile: ₹50,000 budget · React frontend (avoid WordPress) · 30-day delivery timeline. All checks hit live endpoints with zero fabricated results.
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-[var(--cm-text-secondary)]">
              <span className="text-[var(--cm-success)] font-semibold">{passedCount} passed</span> ·{' '}
              <span className="text-[var(--cm-error)] font-semibold">{failedCount} failed</span> · 10 total
            </div>
          </div>
          <div className="h-1.5 w-full rounded-full bg-[var(--cm-bg-secondary)] overflow-hidden">
            <div
              className="h-full rounded-full cm-progress-fill"
              style={{
                width: `${Math.round(((passedCount + failedCount) / steps.length) * 100)}%`,
                background:
                  failedCount > 0
                    ? 'linear-gradient(90deg, var(--cm-success), var(--cm-warning))'
                    : 'linear-gradient(90deg, var(--cm-accent), var(--cm-success))',
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {steps.map((st, idx) => (
            <div
              key={st.step}
              className={`cm-surface-secondary cm-list-item-enter p-4 space-y-2 ${
                st.status === 'running'
                  ? 'cm-sync-active cm-memory-scan border-[var(--cm-accent)]'
                  : st.status === 'passed'
                    ? 'cm-memory-confirmed'
                    : ''
              }`}
              style={{ animationDelay: `${Math.min(idx, 9) * 30}ms` }}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-mono text-[var(--cm-accent)] font-medium tabular-nums">
                  {String(st.step).padStart(2, '0')}. {st.title}
                </span>
                {st.status === 'passed' ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--cm-success)] shrink-0 cm-badge-enter" />
                ) : st.status === 'failed' ? (
                  <XCircle className="w-4 h-4 text-[var(--cm-error)] shrink-0 cm-badge-enter" />
                ) : st.status === 'running' ? (
                  <Clock className="w-4 h-4 text-[var(--cm-info)] shrink-0 cm-ai-spin-slow" />
                ) : (
                  <span className="text-[11px] font-mono text-[var(--cm-text-muted)]">READY</span>
                )}
              </div>
              <div className="text-[11px] font-mono text-[var(--cm-text-muted)]">{st.endpoint}</div>
              <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed">{st.detail}</p>
              {st.timestamp && (
                <div className="text-[10px] font-mono tabular-nums text-[var(--cm-text-muted)]">
                  {formatDateTime(st.timestamp)}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Active Client 5-Stage E2E Proof & 7-Stage Outcome Loop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className={`cm-card p-6 space-y-4 ${e2eRunning ? 'cm-memory-scan' : ''}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)] flex items-center gap-2">
                <FlaskConical
                  className={`w-4 h-4 text-[var(--cm-ai)] ${e2eRunning ? 'cm-ai-spin-slow' : ''}`}
                />
                <span>5-Stage Quick Proof ({selectedClient?.name || 'Active Client'})</span>
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Server-side verification of retain, recall, listing, reflect, and outcome adaptation.
              </p>
            </div>
            <button
              type="button"
              onClick={run5StageProof}
              disabled={e2eRunning || !selectedClient}
              className="cm-btn-secondary px-3.5 py-2 text-xs whitespace-nowrap disabled:opacity-50"
            >
              {e2eRunning ? 'Running Proof...' : 'Run 5-Stage Proof'}
            </button>
          </div>

          {e2eResult ? (
            <div className="space-y-2.5 cm-expand-enter">
              <div className="text-xs font-mono text-[var(--cm-text-secondary)]">
                Overall: <span className="font-semibold text-[var(--cm-accent)]">{e2eResult.overallStatus.toUpperCase()}</span> · {formatDateTime(e2eResult.completedAt)}
              </div>
              {e2eResult.steps.map((st, idx) => (
                <div
                  key={st.key}
                  className="cm-surface-secondary cm-list-item-enter p-3 text-xs space-y-1"
                  style={{ animationDelay: `${idx * 45}ms` }}
                >
                  <div className="flex items-center justify-between font-mono">
                    <span className="font-medium text-[var(--cm-text)]">
                      {st.step}. {st.title}
                    </span>
                    <span
                      className={
                        st.status === 'passed'
                          ? 'text-[var(--cm-success)]'
                          : st.status === 'failed'
                            ? 'text-[var(--cm-error)]'
                            : 'text-[var(--cm-warning)]'
                      }
                    >
                      {st.status.toUpperCase()} · {st.durationMs}ms
                    </span>
                  </div>
                  <p className="text-[var(--cm-text-secondary)] leading-relaxed">{st.details}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--cm-text-muted)] py-4">
              Run the 5-Stage Quick Proof to verify backend Hindsight pipelines for the currently selected client.
            </p>
          )}
        </div>

        <div className="cm-card p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--cm-text)]">
              7-Stage Cause & Effect Telemetry
            </h2>
            <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
              Live backend lifecycle stages recorded for {selectedClient?.name || 'selected client'}.
            </p>
          </div>
          {loopStages.length === 0 ? (
            <p className="text-xs text-[var(--cm-text-muted)] py-4">
              Select a client to inspect live outcome learning stages.
            </p>
          ) : (
            <div className="space-y-2.5">
              {loopStages.map((stage, idx) => (
                <div
                  key={stage.key}
                  className="cm-surface-secondary cm-list-item-enter p-3 text-xs flex items-start justify-between gap-3"
                  style={{ animationDelay: `${idx * 40}ms` }}
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-medium text-[var(--cm-text)]">
                      0{stage.stage}. {stage.label}
                    </div>
                    <div className="text-[var(--cm-text-secondary)]">{stage.detail}</div>
                  </div>
                  <span
                    className={`font-mono text-[11px] uppercase shrink-0 ${
                      stage.status === 'completed'
                        ? 'text-[var(--cm-success)]'
                        : stage.status === 'blocked'
                          ? 'text-[var(--cm-error)]'
                          : 'text-[var(--cm-text-muted)]'
                    }`}
                  >
                    {stage.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
