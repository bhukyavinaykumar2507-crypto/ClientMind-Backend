import React, { useEffect, useState } from 'react';
import {
  Presentation,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Clock,
  AlertCircle,
  ShieldCheck,
  Play,
  GitCompare,
  FlaskConical,
} from 'lucide-react';
import type {
  EndToEndVerificationResult,
  JudgingOverviewResponse,
  MemoryComparisonResponse,
  NavSection,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';

interface JudgingViewProps {
  onNavigate: (section: NavSection) => void;
  onSelectClient: (clientId: string) => void;
}

export const JudgingView: React.FC<JudgingViewProps> = ({
  onNavigate,
  onSelectClient,
}) => {
  const [overview, setOverview] = useState<JudgingOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Live 5-stage verification inside Judging View
  const [e2eRunning, setE2eRunning] = useState(false);
  const [e2eResult, setE2eResult] = useState<EndToEndVerificationResult | null>(null);
  const [e2eError, setE2eError] = useState<string | null>(null);

  // Inline Before-vs-After live demo inside Judging View
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<MemoryComparisonResponse | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  const loadOverview = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<JudgingOverviewResponse>('/api/judging/overview');
      setOverview(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load judging snapshot');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  const jumpToDemo = (section: NavSection) => {
    if (overview?.aaravClientId) {
      onSelectClient(overview.aaravClientId);
    }
    onNavigate(section);
  };

  const handleRunLiveDemo = async () => {
    setE2eRunning(true);
    setE2eError(null);
    try {
      const res = await apiRequest<EndToEndVerificationResult>('/api/verification/e2e', {
        method: 'POST',
        body: JSON.stringify({ clientId: overview?.aaravClientId || undefined }),
      });
      setE2eResult(res);
      await loadOverview();
    } catch (err) {
      setE2eError(err instanceof Error ? err.message : 'Live verification run failed');
    } finally {
      setE2eRunning(false);
    }
  };

  const handleRunComparison = async () => {
    if (!overview?.aaravClientId) {
      setCompareError('No Aarav Retail sample client found in workspace. Add or select a client first.');
      return;
    }
    setComparing(true);
    setCompareError(null);
    try {
      const res = await apiRequest<MemoryComparisonResponse>(
        `/api/clients/${overview.aaravClientId}/compare-memory`,
        {
          method: 'POST',
          body: JSON.stringify({
            question: 'What website design, budget constraint, and enquiry focus should we recommend for this client?',
          }),
        }
      );
      setComparison(res);
      await loadOverview();
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Before vs After comparison failed');
    } finally {
      setComparing(false);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-[var(--cm-accent)]">
            JUDGE PRESENTATION & VERIFICATION WORKSPACE
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)] mt-1 flex items-center gap-2.5">
            <Presentation className="w-6 h-6 text-[var(--cm-accent)] shrink-0" />
            <span>ClientMind AI — Judging Mode</span>
          </h1>
          <p className="text-sm text-[var(--cm-text-muted)] mt-1">
            Structured 9-part hackathon presentation with live Hindsight health, real scorecard counts, interactive 5-stage proof, and Before/After comparison.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="cm-btn-secondary px-3.5 py-2 text-xs flex items-center gap-2 self-start whitespace-nowrap"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'cm-ai-spin-slow' : ''}`} />
          <span>{loading ? 'Refreshing...' : 'Refresh Live Snapshot'}</span>
        </button>
      </div>

      {error && (
        <div
          className="cm-expand-enter p-3.5 rounded-xl border text-xs"
          style={{
            backgroundColor: 'var(--cm-error-soft)',
            borderColor: 'var(--cm-error)',
            color: 'var(--cm-error)',
          }}
        >
          {error}
        </div>
      )}

      {/* Live Environment Readiness Strip */}
      {loading && !overview ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-24 rounded-[14px] cm-skeleton" />
          <div className="h-24 rounded-[14px] cm-skeleton" />
          <div className="h-24 rounded-[14px] cm-skeleton" />
          <div className="h-24 rounded-[14px] cm-skeleton" />
        </div>
      ) : (
        overview && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="cm-card cm-card-interactive cm-stagger-1 p-4 space-y-1">
              <div className="text-xs text-[var(--cm-text-muted)]">Hindsight Cloud</div>
              <div
                className="text-sm font-mono font-semibold flex items-center gap-2"
                style={{
                  color: overview.hindsight.connected ? 'var(--cm-success)' : 'var(--cm-warning)',
                }}
              >
                {overview.hindsight.connected && <span className="cm-status-pulse" />}
                <span>
                  {overview.hindsight.connected
                    ? `CONNECTED (${overview.hindsight.latencyMs}ms)`
                    : 'ATTENTION NEEDED'}
                </span>
              </div>
              <div className="text-xs text-[var(--cm-text-muted)] font-mono truncate">
                Bank: {overview.hindsight.bankId}
              </div>
            </div>

            <div className="cm-card cm-card-interactive cm-stagger-2 p-4 space-y-1">
              <div className="text-xs text-[var(--cm-text-muted)]">Reasoning Engine</div>
              <div className="text-sm font-mono font-semibold text-[var(--cm-text)]">
                {overview.llm.activeProvider === 'groq'
                  ? 'Groq Primary'
                  : overview.llm.activeProvider === 'gemini-fallback'
                    ? 'Gemini Fallback'
                    : 'Unavailable'}
              </div>
              <div className="text-xs text-[var(--cm-text-muted)] font-mono truncate">
                Model: {overview.llm.primaryModel}
              </div>
            </div>

            <div className="cm-card cm-card-interactive cm-stagger-3 p-4 space-y-1">
              <div className="text-xs text-[var(--cm-text-muted)]">Retained / Recalled</div>
              <div className="text-sm font-mono tabular-nums font-semibold text-[var(--cm-accent)]">
                {overview.scorecard.factsRetainedSuccessfully} retained ·{' '}
                {overview.scorecard.relevantMemoriesRetrieved} recalled
              </div>
              <div className="text-xs text-[var(--cm-text-muted)] font-mono tabular-nums">
                Failures: {overview.scorecard.memoryRetrievalFailures}
              </div>
            </div>

            <div className="cm-card cm-card-interactive cm-stagger-4 p-4 space-y-1">
              <div className="text-xs text-[var(--cm-text-muted)]">Executed Suite & Isolation</div>
              <div className="text-sm font-mono tabular-nums font-semibold text-[var(--cm-text)]">
                {overview.scorecard.executedSuccessRatePct !== null
                  ? `${overview.scorecard.executedSuccessRatePct}% (${overview.scorecard.executedTestsPassed}/${overview.scorecard.executedTestsPassed + overview.scorecard.executedTestsFailed} run)`
                  : 'Not Run Yet'}
              </div>
              <div className="text-xs text-[var(--cm-text-muted)] font-mono">
                Isolation: {overview.scorecard.crossClientIsolationStatus.toUpperCase()}
              </div>
            </div>
          </div>
        )
      )}

      {/* 01 & 02: Problem & Solution + Business Use Case */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="cm-card cm-card-interactive cm-stagger-5 p-6 space-y-4">
          <div className="text-xs font-mono text-[var(--cm-accent)]">01 · PROBLEM & SOLUTION</div>
          <h2 className="text-lg font-semibold text-[var(--cm-text)]">
            From Context Amnesia to Longitudinal Memory
          </h2>
          <div className="space-y-3 text-xs text-[var(--cm-text-secondary)] leading-relaxed">
            <div>
              <span className="font-semibold text-[var(--cm-text)]">Problem: </span>
              Agencies, consultants, and sales teams lose vital client context across discovery calls, chats, proposals, and team handovers. Traditional CRMs store static records but fail to connect why a proposal was rejected or what design style a buyer prefers to future decisions.
            </div>
            <div>
              <span className="font-semibold text-[var(--cm-success)]">Solution: </span>
              ClientMind AI pairs a relational ledger with Hindsight persistent memory. Interactions, commitments, and outcomes are retained with strict client scoping, recalled with explainable evidence, reflected across sessions, and applied directly inside future answers, meeting briefs, and proposals.
            </div>
          </div>
        </section>

        <section className="cm-card cm-card-interactive cm-stagger-6 p-6 space-y-4">
          <div className="text-xs font-mono text-[var(--cm-success)]">02 · BUSINESS USE CASE</div>
          <h2 className="text-lg font-semibold text-[var(--cm-text)]">
            High-Trust SMB, Agency & Consulting Delivery
          </h2>
          <p className="text-xs text-[var(--cm-text-secondary)] leading-relaxed">
            Built for teams managing dozens of active client accounts where one forgotten constraint loses a renewal or proposal:
          </p>
          <ul className="space-y-1.5 text-xs text-[var(--cm-text-secondary)] list-disc pl-4 leading-relaxed">
            <li>
              <span className="text-[var(--cm-text)] font-medium">Aarav Retail Scenario:</span> Remember a ₹40,000 budget cap, minimal aesthetic preference, subtle animations, and retailer enquiry objective across separate sessions.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Zero-Friction Account Handover:</span> Generate evidence-backed Meeting Copilot briefs showing past objections, pending commitments, and knowledge gaps.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Outcome-Adaptive Quoting:</span> Prevent repeating rejected ₹60,000 scopes by adapting v2 proposals inside ₹40,000 automatically.
            </li>
          </ul>
        </section>
      </div>

      {/* 03: System Architecture */}
      <section className="cm-card cm-card-interactive p-6 space-y-5">
        <div>
          <div className="text-xs font-mono text-[var(--cm-accent)]">03 · SYSTEM ARCHITECTURE</div>
          <h2 className="text-lg font-semibold text-[var(--cm-text)] mt-0.5">
            Four-Layer Verifiable Memory Architecture
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="cm-surface-secondary p-4 space-y-2">
            <div className="font-mono text-[var(--cm-accent)]">1. Client SPA</div>
            <div className="font-semibold text-[var(--cm-text)]">React 19 + TypeScript</div>
            <p className="text-[var(--cm-text-muted)] leading-relaxed">
              In-memory Bearer auth tokens, client switcher, Before/After comparator, Copilot, and
              live Memory Intelligence Center. Zero keys in browser.
            </p>
          </div>

          <div className="cm-surface-secondary p-4 space-y-2">
            <div className="font-mono text-[var(--cm-secondary-accent)]">2. API & Guardrails</div>
            <div className="font-semibold text-[var(--cm-text)]">Express + Zod + HMAC</div>
            <p className="text-[var(--cm-text-muted)] leading-relaxed">
              Strict ownership validation on every route, scrypt passwords, email/PII log
              redaction, and untrusted-input XML boundaries.
            </p>
          </div>

          <div
            className="cm-surface-secondary p-4 space-y-2"
            style={{ borderColor: 'var(--cm-accent-border)' }}
          >
            <div className="font-mono text-[var(--cm-success)]">3. Memory Engine</div>
            <div className="font-semibold text-[var(--cm-text)]">Hindsight Cloud SDK</div>
            <p className="text-[var(--cm-text-muted)] leading-relaxed">
              Persistent <code className="text-[var(--cm-text)]">retain</code>,{' '}
              <code className="text-[var(--cm-text)]">recall</code>, and{' '}
              <code className="text-[var(--cm-text)]">reflect</code> scoped via{' '}
              <code className="text-[var(--cm-text)]">tagsMatch: all_strict</code> and fail-closed verification.
            </p>
          </div>

          <div className="cm-surface-secondary p-4 space-y-2">
            <div className="font-mono text-[var(--cm-ai)]">4. Persistence & LLM</div>
            <div className="font-semibold text-[var(--cm-text)]">SQLite + Groq / Gemini</div>
            <p className="text-[var(--cm-text-muted)] leading-relaxed">
              Node 22 <code className="text-[var(--cm-text)]">node:sqlite</code> ledger stores structured
              proposals, outcomes, and audit ops; Groq primary (Gemini fallback) outputs Zod-validated JSON.
            </p>
          </div>
        </div>
      </section>

      {/* 04: Hindsight Integration */}
      <section className="cm-card cm-card-interactive p-6 space-y-4">
        <div>
          <div className="text-xs font-mono text-[var(--cm-accent)]">04 · HINDSIGHT INTEGRATION</div>
          <h2 className="text-lg font-semibold text-[var(--cm-text)] mt-0.5">
            Retain, Recall, Reflect & Strict Multi-Tenant Isolation
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="cm-surface-secondary p-4 space-y-1.5">
            <div className="font-semibold text-[var(--cm-success)]">Retain (Write Path)</div>
            <p className="text-[var(--cm-text-secondary)] leading-relaxed">
              Every profile, extracted interaction, business outcome, and assistant insight is tagged with{' '}
              <code className="text-[var(--cm-accent)]">org:id</code>,{' '}
              <code className="text-[var(--cm-accent)]">user:id</code>, and{' '}
              <code className="text-[var(--cm-accent)]">client:id</code> via{' '}
              <code className="text-[var(--cm-text)]">hindsight.retain()</code>.
            </p>
          </div>
          <div className="cm-surface-secondary p-4 space-y-1.5">
            <div className="font-semibold text-[var(--cm-accent)]">Recall & Attribution (Read Path)</div>
            <p className="text-[var(--cm-text-secondary)] leading-relaxed">
              Queries run with <code className="text-[var(--cm-accent)]">tagsMatch: 'all_strict'</code>, pass through{' '}
              <code className="text-[var(--cm-text)]">verifyScopedMemories()</code>, and return client, source interaction, operation status, and influence explanation.
            </p>
          </div>
          <div className="cm-surface-secondary p-4 space-y-1.5">
            <div className="font-semibold text-[var(--cm-ai)]">Reflect (Synthesis Path)</div>
            <p className="text-[var(--cm-text-secondary)] leading-relaxed">
              Synthesizes longitudinal preferences, objections, and outcome lessons before generating Meeting Copilot briefs, Before/After comparisons, and Proposals.
            </p>
          </div>
        </div>
      </section>

      {/* 05: Live Memory Demonstration */}
      <section className={`cm-card p-6 space-y-5 ${e2eRunning ? 'cm-memory-scan' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-[var(--cm-accent)]">05 · LIVE MEMORY DEMONSTRATION</div>
            <h2 className="text-lg font-semibold text-[var(--cm-text)] mt-0.5 flex items-center gap-2">
              <FlaskConical
                className={`w-4 h-4 text-[var(--cm-accent)] ${e2eRunning ? 'cm-ai-spin-slow' : ''}`}
              />
              <span>Run Live 5-Stage End-to-End Hindsight Proof</span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRunLiveDemo}
              disabled={e2eRunning}
              className="cm-btn-primary px-3.5 py-1.5 text-xs disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{e2eRunning ? 'Executing Live Proof...' : 'Run 5-Stage E2E Proof'}</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('memory')}
              className="cm-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
            >
              Open Memory Center
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('clients')}
              className="cm-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
            >
              Open Clients
            </button>
          </div>
        </div>

        {e2eRunning && (
          <div className="cm-memory-loader" aria-label="Executing 5-stage live proof" />
        )}

        {e2eError && (
          <div
            className="cm-expand-enter p-3 rounded-lg border text-xs"
            style={{
              backgroundColor: 'var(--cm-error-soft)',
              borderColor: 'var(--cm-error)',
              color: 'var(--cm-error)',
            }}
          >
            {e2eError}
          </div>
        )}

        {e2eResult ? (
          <div className="space-y-3 cm-expand-enter">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-[var(--cm-text-secondary)]">
                Client: <span className="text-[var(--cm-text)] font-medium">{e2eResult.clientName}</span> · Run {e2eResult.runId}
              </span>
              <span
                className="font-semibold"
                style={{
                  color:
                    e2eResult.overallStatus === 'passed'
                      ? 'var(--cm-success)'
                      : e2eResult.overallStatus === 'partial'
                        ? 'var(--cm-warning)'
                        : 'var(--cm-error)',
                }}
              >
                STATUS: {e2eResult.overallStatus.toUpperCase()} · {formatDateTime(e2eResult.completedAt)}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              {e2eResult.steps.map((st) => (
                <div key={st.key} className="cm-surface-secondary p-3.5 space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-[var(--cm-text-muted)] tabular-nums">
                      0{st.step} · {st.durationMs}ms
                    </span>
                    {st.status === 'passed' ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--cm-success)] shrink-0" />
                    ) : st.status === 'failed' ? (
                      <XCircle className="w-4 h-4 text-[var(--cm-error)] shrink-0" />
                    ) : (
                      <MinusCircle className="w-4 h-4 text-[var(--cm-warning)] shrink-0" />
                    )}
                  </div>
                  <div className="font-medium text-[var(--cm-text)]">{st.title}</div>
                  <p className="text-[11px] text-[var(--cm-text-secondary)] leading-relaxed">
                    {st.details}
                  </p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
            {[
              { n: '01', t: 'Retain Interaction', d: 'Captures client requirements into Hindsight with strict client scope tags.' },
              { n: '02', t: 'New Conversation Recall', d: 'Queries Hindsight in a fresh request and grounds the AI answer.' },
              { n: '03', t: 'Cross-Restart Persistence', d: 'Lists persisted units remotely via Hindsight without relying on RAM.' },
              { n: '04', t: 'Hindsight Reflect', d: 'Synthesizes contextual observations across client records.' },
              { n: '05', t: 'Outcome Adaptation', d: 'Retains a rejection outcome and verifies v2 proposal adapts.' },
            ].map((item) => (
              <div key={item.n} className="cm-surface-secondary p-3.5 space-y-1 min-w-0">
                <div className="font-mono text-[11px] text-[var(--cm-accent)]">STAGE {item.n}</div>
                <div className="font-medium text-[var(--cm-text)]">{item.t}</div>
                <p className="text-[11px] text-[var(--cm-text-muted)] leading-relaxed">{item.d}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 06: Before-and-After Comparison */}
      <section className={`cm-card p-6 space-y-4 ${comparing ? 'cm-memory-scan' : ''}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-[var(--cm-accent)]">06 · BEFORE-AND-AFTER COMPARISON</div>
            <h2 className="text-lg font-semibold text-[var(--cm-text)] mt-0.5 flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-[var(--cm-accent)]" />
              <span>Generic Stateless Answer vs. Hindsight-Grounded Response</span>
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRunComparison}
              disabled={comparing}
              className="px-3.5 py-1.5 text-xs font-semibold rounded-[10px] disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap transition-transform active:scale-[0.98]"
              style={{
                backgroundColor: 'var(--cm-accent-soft)',
                color: 'var(--cm-accent)',
                border: '1px solid var(--cm-accent-border)',
              }}
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>{comparing ? 'Running 2 Passes...' : 'Run Live Comparison'}</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('assistant')}
              className="cm-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
            >
              Open Full Comparator
            </button>
          </div>
        </div>

        {comparing && (
          <div className="cm-memory-loader" aria-label="Executing Before vs After passes" />
        )}

        {compareError && (
          <div
            className="cm-expand-enter p-3 rounded-lg border text-xs"
            style={{
              backgroundColor: 'var(--cm-warning-soft)',
              borderColor: 'var(--cm-warning)',
              color: 'var(--cm-warning)',
            }}
          >
            {compareError}
          </div>
        )}

        {comparison ? (
          <div className="cm-expand-enter grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="cm-surface-secondary p-4 space-y-2">
              <div className="font-mono text-[var(--cm-warning)]">MODE A · WITHOUT MEMORY</div>
              <p className="text-[var(--cm-text-secondary)] leading-relaxed whitespace-pre-line">
                {comparison.withoutMemory.answer}
              </p>
            </div>
            <div
              className="cm-surface-secondary cm-memory-confirmed p-4 space-y-2"
              style={{ borderColor: 'var(--cm-accent-border)' }}
            >
              <div className="flex items-center justify-between font-mono">
                <span className="text-[var(--cm-success)]">MODE B · WITH HINDSIGHT MEMORY</span>
                <span className="text-[var(--cm-text-muted)]">
                  {comparison.withMemory.evidence.length} evidence item(s)
                </span>
              </div>
              <p className="text-[var(--cm-text)] leading-relaxed whitespace-pre-line">
                {comparison.withMemory.answer}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-[var(--cm-text-muted)]">
            Click "Run Live Comparison" to execute the identical client recommendation query twice on Aarav Retail — first with zero memory context (Mode A), then with live Hindsight recall + reflect evidence (Mode B).
          </p>
        )}
      </section>

      {/* 07: Outcome Learning Loop */}
      <section className="cm-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-[var(--cm-accent)]">07 · OUTCOME LEARNING LOOP</div>
            <h2 className="text-lg font-semibold text-[var(--cm-text)] mt-0.5">
              7-Stage Cause-and-Effect Cycle (Aarav Retail Live Telemetry)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => jumpToDemo('outcomes')}
              className="cm-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
            >
              Inspect Outcome Loop
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('proposals')}
              className="cm-btn-secondary px-3 py-1.5 text-xs whitespace-nowrap"
            >
              Open Adaptive Proposals
            </button>
          </div>
        </div>

        {overview && overview.aaravLoop.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 text-xs">
            {overview.aaravLoop.map((st) => (
              <div key={st.key} className="cm-surface-secondary p-2.5 space-y-1">
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-[var(--cm-text-muted)]">0{st.stage}</span>
                  {st.status === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-[var(--cm-success)]" />
                  ) : st.status === 'blocked' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-[var(--cm-error)]" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-[var(--cm-text-muted)]" />
                  )}
                </div>
                <div className="font-medium text-[var(--cm-text)] leading-tight">{st.label}</div>
                <p className="text-[11px] text-[var(--cm-text-secondary)] leading-snug line-clamp-2">
                  {st.detail}
                </p>
                {st.timestamp && (
                  <div className="text-[10px] font-mono text-[var(--cm-text-muted)] truncate">
                    {formatDateTime(st.timestamp)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--cm-text-muted)]">
            Capture an interaction and record an outcome for Aarav Retail to observe all 7 stages live.
          </p>
        )}
      </section>

      {/* 08 & 09: Security and Limitations + Real-World Impact */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <section className="cm-card p-6 space-y-3">
          <div className="text-xs font-mono text-[var(--cm-warning)] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>08 · SECURITY & HONEST LIMITATIONS</span>
          </div>
          <h2 className="text-base font-semibold text-[var(--cm-text)]">
            Isolation Guarantees & Operational Boundaries
          </h2>
          <ul className="space-y-1.5 text-[var(--cm-text-secondary)] list-disc pl-4 leading-relaxed">
            <li>
              <span className="text-[var(--cm-text)] font-medium">Zero Client Secrets:</span> Hindsight, Groq, and Gemini keys stay server-only; auth tokens stay in browser memory.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Fail-Closed Scope Guard:</span> <code className="text-[var(--cm-text)]">verifyScopedMemories()</code> blocks any item lacking matching org, user, and client tags.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Hindsight Cloud Dependency:</span> Live retain/recall/reflect require valid server <code className="text-[var(--cm-text)]">HINDSIGHT_API_KEY</code> credits; failures surface honestly without fabrication.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Single-Node Ledger:</span> Embedded SQLite fits demo/SMB scale (migrate to Postgres for multi-region deployment).
            </li>
          </ul>
          <button
            type="button"
            onClick={() => onNavigate('evaluation')}
            className="text-[var(--cm-accent)] hover:underline font-medium inline-flex items-center gap-1 pt-1"
          >
            <span>Open Evaluation Laboratory</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </section>

        <section className="cm-card p-6 space-y-3">
          <div className="text-xs font-mono text-[var(--cm-success)]">09 · REAL-WORLD IMPACT</div>
          <h2 className="text-base font-semibold text-[var(--cm-text)]">
            Measurable Value Across Client-Facing Teams
          </h2>
          <ul className="space-y-1.5 text-[var(--cm-text-secondary)] list-disc pl-4 leading-relaxed">
            <li>
              <span className="text-[var(--cm-text)] font-medium">Digital Agencies:</span> Eliminates out-of-budget proposals and protects margin by recalling past rejections automatically.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Account Handovers:</span> Cuts pre-meeting prep from 45 minutes of Slack/email searching to one evidence-cited brief.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Consultants & Freelancers:</span> Tracks subtle design preferences and unresolved promises across months of work.
            </li>
            <li>
              <span className="text-[var(--cm-text)] font-medium">Revenue Operations:</span> Connects client sentiment, deal outcomes, and next recommended actions into an auditable memory loop.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
