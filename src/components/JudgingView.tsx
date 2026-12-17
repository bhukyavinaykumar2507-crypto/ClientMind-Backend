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
          <div className="text-xs font-mono text-cyan-400">
            JUDGE PRESENTATION & VERIFICATION WORKSPACE
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white mt-1 flex items-center gap-2.5">
            <Presentation className="w-6 h-6 text-cyan-400 shrink-0" />
            <span>ClientMind AI — Judging Mode</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Structured 9-part hackathon presentation with live Hindsight health, real scorecard counts, interactive 5-stage proof, and Before/After comparison.
          </p>
        </div>

        <button
          type="button"
          onClick={loadOverview}
          disabled={loading}
          className="px-3.5 py-2 text-xs font-medium text-slate-300 bg-[#0f172a] hover:bg-slate-800 border border-slate-800 rounded-lg flex items-center gap-2 self-start whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{loading ? 'Refreshing...' : 'Refresh Live Snapshot'}</span>
        </button>
      </div>

      {error && (
        <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Live Environment Readiness Strip */}
      {overview && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4 space-y-1">
            <div className="text-xs text-slate-400">Hindsight Cloud</div>
            <div
              className={`text-sm font-mono font-semibold ${
                overview.hindsight.connected ? 'text-teal-400' : 'text-amber-400'
              }`}
            >
              {overview.hindsight.connected
                ? `CONNECTED (${overview.hindsight.latencyMs}ms)`
                : 'ATTENTION NEEDED'}
            </div>
            <div className="text-xs text-slate-500 font-mono truncate">
              Bank: {overview.hindsight.bankId}
            </div>
          </div>

          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4 space-y-1">
            <div className="text-xs text-slate-400">Reasoning Engine</div>
            <div className="text-sm font-mono font-semibold text-white">
              {overview.llm.activeProvider === 'groq'
                ? 'Groq Primary'
                : overview.llm.activeProvider === 'gemini-fallback'
                  ? 'Gemini Fallback'
                  : 'Unavailable'}
            </div>
            <div className="text-xs text-slate-500 font-mono truncate">
              Model: {overview.llm.primaryModel}
            </div>
          </div>

          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4 space-y-1">
            <div className="text-xs text-slate-400">Retained / Recalled</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-cyan-300">
              {overview.scorecard.factsRetainedSuccessfully} retained ·{' '}
              {overview.scorecard.relevantMemoriesRetrieved} recalled
            </div>
            <div className="text-xs text-slate-500 font-mono tabular-nums">
              Failures: {overview.scorecard.memoryRetrievalFailures}
            </div>
          </div>

          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4 space-y-1">
            <div className="text-xs text-slate-400">Executed Suite & Isolation</div>
            <div className="text-sm font-mono tabular-nums font-semibold text-white">
              {overview.scorecard.executedSuccessRatePct !== null
                ? `${overview.scorecard.executedSuccessRatePct}% (${overview.scorecard.executedTestsPassed}/${overview.scorecard.executedTestsPassed + overview.scorecard.executedTestsFailed} run)`
                : 'Not Run Yet'}
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Isolation: {overview.scorecard.crossClientIsolationStatus.toUpperCase()}
            </div>
          </div>
        </div>
      )}

      {/* 01 & 02: Problem & Solution + Business Use Case */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div className="text-xs font-mono text-cyan-400">01 · PROBLEM & SOLUTION</div>
          <h2 className="text-lg font-semibold text-white">
            From Context Amnesia to Longitudinal Memory
          </h2>
          <div className="space-y-3 text-xs text-slate-300 leading-relaxed">
            <div>
              <span className="font-semibold text-white">Problem: </span>
              Agencies, consultants, and sales teams lose vital client context across discovery calls, chats, proposals, and team handovers. Traditional CRMs store static records but fail to connect why a proposal was rejected or what design style a buyer prefers to future decisions.
            </div>
            <div>
              <span className="font-semibold text-teal-400">Solution: </span>
              ClientMind AI pairs a relational ledger with Hindsight persistent memory. Interactions, commitments, and outcomes are retained with strict client scoping, recalled with explainable evidence, reflected across sessions, and applied directly inside future answers, meeting briefs, and proposals.
            </div>
          </div>
        </section>

        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div className="text-xs font-mono text-teal-400">02 · BUSINESS USE CASE</div>
          <h2 className="text-lg font-semibold text-white">
            High-Trust SMB, Agency & Consulting Delivery
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Built for teams managing dozens of active client accounts where one forgotten constraint loses a renewal or proposal:
          </p>
          <ul className="space-y-1.5 text-xs text-slate-300 list-disc pl-4 leading-relaxed">
            <li>
              <span className="text-white font-medium">Aarav Retail Scenario:</span> Remember a ₹40,000 budget cap, minimal aesthetic preference, subtle animations, and retailer enquiry objective across separate sessions.
            </li>
            <li>
              <span className="text-white font-medium">Zero-Friction Account Handover:</span> Generate evidence-backed Meeting Copilot briefs showing past objections, pending commitments, and knowledge gaps.
            </li>
            <li>
              <span className="text-white font-medium">Outcome-Adaptive Quoting:</span> Prevent repeating rejected ₹60,000 scopes by adapting v2 proposals inside ₹40,000 automatically.
            </li>
          </ul>
        </section>
      </div>

      {/* 03: System Architecture */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5">
        <div>
          <div className="text-xs font-mono text-cyan-400">03 · SYSTEM ARCHITECTURE</div>
          <h2 className="text-lg font-semibold text-white mt-0.5">
            Four-Layer Verifiable Memory Architecture
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2">
            <div className="font-mono text-cyan-300">1. Client SPA</div>
            <div className="font-semibold text-white">React 19 + TypeScript</div>
            <p className="text-slate-400 leading-relaxed">
              In-memory Bearer auth tokens, client switcher, Before/After comparator, Copilot, and
              live Memory Intelligence Center. Zero keys in browser.
            </p>
          </div>

          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2">
            <div className="font-mono text-cyan-300">2. API & Guardrails</div>
            <div className="font-semibold text-white">Express + Zod + HMAC</div>
            <p className="text-slate-400 leading-relaxed">
              Strict ownership validation on every route, scrypt passwords, email/PII log
              redaction, and untrusted-input XML boundaries.
            </p>
          </div>

          <div className="p-4 bg-[#080d18] border border-teal-500/35 rounded-xl space-y-2">
            <div className="font-mono text-teal-300">3. Memory Engine</div>
            <div className="font-semibold text-white">Hindsight Cloud SDK</div>
            <p className="text-slate-400 leading-relaxed">
              Persistent <code className="text-slate-200">retain</code>,{' '}
              <code className="text-slate-200">recall</code>, and{' '}
              <code className="text-slate-200">reflect</code> scoped via{' '}
              <code className="text-slate-200">tagsMatch: all_strict</code> and fail-closed verification.
            </p>
          </div>

          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2">
            <div className="font-mono text-cyan-300">4. Persistence & LLM</div>
            <div className="font-semibold text-white">SQLite + Groq / Gemini</div>
            <p className="text-slate-400 leading-relaxed">
              Node 22 <code className="text-slate-200">node:sqlite</code> ledger stores structured
              proposals, outcomes, and audit ops; Groq primary (Gemini fallback) outputs Zod-validated JSON.
            </p>
          </div>
        </div>
      </section>

      {/* 04: Hindsight Integration */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div>
          <div className="text-xs font-mono text-cyan-400">04 · HINDSIGHT INTEGRATION</div>
          <h2 className="text-lg font-semibold text-white mt-0.5">
            Retain, Recall, Reflect & Strict Multi-Tenant Isolation
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-semibold text-teal-400">Retain (Write Path)</div>
            <p className="text-slate-300 leading-relaxed">
              Every profile, extracted interaction, business outcome, and assistant insight is tagged with{' '}
              <code className="text-cyan-300">org:id</code>,{' '}
              <code className="text-cyan-300">user:id</code>, and{' '}
              <code className="text-cyan-300">client:id</code> via{' '}
              <code className="text-slate-200">hindsight.retain()</code>.
            </p>
          </div>
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-semibold text-cyan-400">Recall & Attribution (Read Path)</div>
            <p className="text-slate-300 leading-relaxed">
              Queries run with <code className="text-cyan-300">tagsMatch: 'all_strict'</code>, pass through{' '}
              <code className="text-slate-200">verifyScopedMemories()</code>, and return client, source interaction, operation status, and influence explanation.
            </p>
          </div>
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-semibold text-slate-200">Reflect (Synthesis Path)</div>
            <p className="text-slate-300 leading-relaxed">
              Synthesizes longitudinal preferences, objections, and outcome lessons before generating Meeting Copilot briefs, Before/After comparisons, and Proposals.
            </p>
          </div>
        </div>
      </section>

      {/* 05: Live Memory Demonstration */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-cyan-400">05 · LIVE MEMORY DEMONSTRATION</div>
            <h2 className="text-lg font-semibold text-white mt-0.5 flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-cyan-400" />
              <span>Run Live 5-Stage End-to-End Hindsight Proof</span>
            </h2>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRunLiveDemo}
              disabled={e2eRunning}
              className="px-3.5 py-1.5 text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{e2eRunning ? 'Executing Live Proof...' : 'Run 5-Stage E2E Proof'}</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('memory')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Open Memory Center
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('clients')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Open Clients
            </button>
          </div>
        </div>

        {e2eError && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-200">
            {e2eError}
          </div>
        )}

        {e2eResult ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-300">
                Client: <span className="text-white">{e2eResult.clientName}</span> · Run {e2eResult.runId}
              </span>
              <span
                className={
                  e2eResult.overallStatus === 'passed'
                    ? 'text-teal-400 font-semibold'
                    : e2eResult.overallStatus === 'partial'
                      ? 'text-amber-400 font-semibold'
                      : 'text-red-400 font-semibold'
                }
              >
                STATUS: {e2eResult.overallStatus.toUpperCase()} · {formatDateTime(e2eResult.completedAt)}
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
              {e2eResult.steps.map((st) => (
                <div
                  key={st.key}
                  className="p-3.5 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      0{st.step} · {st.durationMs}ms
                    </span>
                    {st.status === 'passed' ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                    ) : st.status === 'failed' ? (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <MinusCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <div className="font-medium text-white">{st.title}</div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{st.details}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
            {[
              { n: '01', t: 'Retain Interaction', d: 'Captures client requirements into Hindsight with strict client scope tags.' },
              { n: '02', t: 'New Conversation Recall', d: 'Queries Hindsight in a fresh request and grounds the AI answer.' },
              { n: '03', t: 'Cross-Restart Persistence', d: 'Lists persisted units remotely via Hindsight without relying on RAM.' },
              { n: '04', t: 'Hindsight Reflect', d: 'Synthesizes contextual observations across client records.' },
              { n: '05', t: 'Outcome Adaptation', d: 'Retains a rejection outcome and verifies v2 proposal adapts.' },
            ].map((item) => (
              <div
                key={item.n}
                className="p-3.5 bg-[#080d18] border border-slate-800 rounded-xl space-y-1"
              >
                <div className="font-mono text-[11px] text-cyan-400">STAGE {item.n}</div>
                <div className="font-medium text-white">{item.t}</div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{item.d}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 06: Before-and-After Comparison */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-cyan-400">06 · BEFORE-AND-AFTER COMPARISON</div>
            <h2 className="text-lg font-semibold text-white mt-0.5 flex items-center gap-2">
              <GitCompare className="w-4 h-4 text-cyan-400" />
              <span>Generic Stateless Answer vs. Hindsight-Grounded Response</span>
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleRunComparison}
              disabled={comparing}
              className="px-3.5 py-1.5 text-xs font-semibold bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 disabled:opacity-50 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
            >
              <GitCompare className="w-3.5 h-3.5" />
              <span>{comparing ? 'Running 2 Passes...' : 'Run Live Comparison'}</span>
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('assistant')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Open Full Comparator
            </button>
          </div>
        </div>

        {compareError && (
          <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs text-amber-200">
            {compareError}
          </div>
        )}

        {comparison ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2">
              <div className="font-mono text-amber-400">MODE A · WITHOUT MEMORY</div>
              <p className="text-slate-300 leading-relaxed whitespace-pre-line">
                {comparison.withoutMemory.answer}
              </p>
            </div>
            <div className="p-4 bg-[#080d18] border border-cyan-500/35 rounded-xl space-y-2">
              <div className="flex items-center justify-between font-mono">
                <span className="text-teal-400">MODE B · WITH HINDSIGHT MEMORY</span>
                <span className="text-slate-400">
                  {comparison.withMemory.evidence.length} evidence item(s)
                </span>
              </div>
              <p className="text-slate-100 leading-relaxed whitespace-pre-line">
                {comparison.withMemory.answer}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Click "Run Live Comparison" to execute the identical client recommendation query twice on Aarav Retail — first with zero memory context (Mode A), then with live Hindsight recall + reflect evidence (Mode B).
          </p>
        )}
      </section>

      {/* 07: Outcome Learning Loop */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-cyan-400">07 · OUTCOME LEARNING LOOP</div>
            <h2 className="text-lg font-semibold text-white mt-0.5">
              7-Stage Cause-and-Effect Cycle (Aarav Retail Live Telemetry)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => jumpToDemo('outcomes')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Inspect Outcome Loop
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('proposals')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Open Adaptive Proposals
            </button>
          </div>
        </div>

        {overview && overview.aaravLoop.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2 text-xs">
            {overview.aaravLoop.map((st) => (
              <div
                key={st.key}
                className="p-2.5 bg-[#080d18] border border-slate-800 rounded-lg space-y-1"
              >
                <div className="flex items-center justify-between font-mono text-[11px]">
                  <span className="text-slate-500">0{st.stage}</span>
                  {st.status === 'completed' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-400" />
                  ) : st.status === 'blocked' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </div>
                <div className="font-medium text-slate-200 leading-tight">{st.label}</div>
                <p className="text-[11px] text-slate-400 leading-snug line-clamp-2">{st.detail}</p>
                {st.timestamp && (
                  <div className="text-[10px] font-mono text-slate-500 truncate">
                    {formatDateTime(st.timestamp)}
                  </div>
                )}
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400">
            Capture an interaction and record an outcome for Aarav Retail to observe all 7 stages live.
          </p>
        )}
      </section>

      {/* 08 & 09: Security and Limitations + Real-World Impact */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
          <div className="text-xs font-mono text-amber-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>08 · SECURITY & HONEST LIMITATIONS</span>
          </div>
          <h2 className="text-base font-semibold text-white">
            Isolation Guarantees & Operational Boundaries
          </h2>
          <ul className="space-y-1.5 text-slate-300 list-disc pl-4 leading-relaxed">
            <li>
              <span className="text-white font-medium">Zero Client Secrets:</span> Hindsight, Groq, and Gemini keys stay server-only; auth tokens stay in browser memory.
            </li>
            <li>
              <span className="text-white font-medium">Fail-Closed Scope Guard:</span> <code className="text-slate-200">verifyScopedMemories()</code> blocks any item lacking matching org, user, and client tags.
            </li>
            <li>
              <span className="text-white font-medium">Hindsight Cloud Dependency:</span> Live retain/recall/reflect require valid server <code className="text-slate-200">HINDSIGHT_API_KEY</code> credits; failures surface honestly without fabrication.
            </li>
            <li>
              <span className="text-white font-medium">Single-Node Ledger:</span> Embedded SQLite fits demo/SMB scale (migrate to Postgres for multi-region deployment).
            </li>
          </ul>
          <button
            type="button"
            onClick={() => onNavigate('evaluation')}
            className="text-cyan-400 hover:text-cyan-300 font-medium inline-flex items-center gap-1 pt-1"
          >
            <span>Open Evaluation Laboratory</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </section>

        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
          <div className="text-xs font-mono text-teal-400">09 · REAL-WORLD IMPACT</div>
          <h2 className="text-base font-semibold text-white">
            Measurable Value Across Client-Facing Teams
          </h2>
          <ul className="space-y-1.5 text-slate-300 list-disc pl-4 leading-relaxed">
            <li>
              <span className="text-white font-medium">Digital Agencies:</span> Eliminates out-of-budget proposals and protects margin by recalling past rejections automatically.
            </li>
            <li>
              <span className="text-white font-medium">Account Handovers:</span> Cuts pre-meeting prep from 45 minutes of Slack/email searching to one evidence-cited brief.
            </li>
            <li>
              <span className="text-white font-medium">Consultants & Freelancers:</span> Tracks subtle design preferences and unresolved promises across months of work.
            </li>
            <li>
              <span className="text-white font-medium">Revenue Operations:</span> Connects client sentiment, deal outcomes, and next recommended actions into an auditable memory loop.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
};
