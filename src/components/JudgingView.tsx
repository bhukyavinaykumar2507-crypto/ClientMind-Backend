import React, { useEffect, useState } from 'react';
import {
  Presentation,
  RefreshCw,
  ArrowRight,
  CheckCircle2,
  Clock,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react';
import type { JudgingOverviewResponse, NavSection } from '../types';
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

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="text-xs font-mono text-cyan-400">
            HACKATHON PRESENTATION & DEMO MODE
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-white mt-1 flex items-center gap-2.5">
            <Presentation className="w-6 h-6 text-cyan-400 shrink-0" />
            <span>ClientMind AI — Judging Mode</span>
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Structured 9-part evaluation walkthrough with live Hindsight health, real scorecard telemetry, and repeatable Aarav Retail demo links.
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
                ? `${overview.scorecard.executedSuccessRatePct}% (${overview.scorecard.executedTestsPassed}/${overview.scorecard.executedTestsTotal})`
                : 'Not Run Yet'}
            </div>
            <div className="text-xs text-slate-500 font-mono">
              Isolation: {overview.scorecard.crossClientIsolationStatus.toUpperCase()}
            </div>
          </div>
        </div>
      )}

      {/* 1 & 2: Problem Statement & Proposed Solution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
          <div className="text-xs font-mono text-cyan-400">01 · PROBLEM STATEMENT</div>
          <h2 className="text-lg font-semibold text-white">
            Context Loss Across Client Lifecycles
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            Agencies, consultants, and B2B delivery teams repeatedly lose critical context across
            discovery calls, chat threads, proposals, and team handovers. Traditional CRMs store
            static fields and timestamps, but fail to connect past budget constraints, design
            objections, and proposal rejections to future decisions—causing repeated questioning,
            missed commitments, and tone-deaf follow-up pitches.
          </p>
        </section>

        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
          <div className="text-xs font-mono text-teal-400">02 · PROPOSED SOLUTION</div>
          <h2 className="text-lg font-semibold text-white">
            Longitudinal Cause-and-Effect Client Memory
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed">
            ClientMind AI pairs structured relational ledgers with Hindsight persistent memory.
            Instead of stateless chat or generic CRM logs, every client interaction, commitment,
            and deal outcome is extracted, retained with strict multi-tenant client scoping, recalled
            with semantic + keyword scores, reflected across time, and cited inside every AI answer,
            meeting copilot brief, and revised proposal.
          </p>
        </section>
      </div>

      {/* 3: Architecture Diagram */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5">
        <div>
          <div className="text-xs font-mono text-cyan-400">03 · SYSTEM ARCHITECTURE</div>
          <h2 className="text-lg font-semibold text-white mt-0.5">
            End-to-End Persistent Memory Architecture
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 text-xs">
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2">
            <div className="font-mono text-cyan-300">1. Client SPA</div>
            <div className="font-semibold text-white">React 19 + TypeScript</div>
            <p className="text-slate-400 leading-relaxed">
              In-memory Bearer auth tokens, client switcher, Before/After comparator, Copilot, and
              live Memory Intelligence Center. No secrets in browser.
            </p>
          </div>

          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2">
            <div className="font-mono text-cyan-300">2. API & Guardrails</div>
            <div className="font-semibold text-white">Express + Zod + HMAC</div>
            <p className="text-slate-400 leading-relaxed">
              Strict ownership validation on every route, scrypt credentials, email/PII log
              redaction, and prompt-injection delimiters around client inputs.
            </p>
          </div>

          <div className="p-4 bg-[#080d18] border border-teal-500/35 rounded-xl space-y-2">
            <div className="font-mono text-teal-300">3. Memory Engine</div>
            <div className="font-semibold text-white">Hindsight Cloud SDK</div>
            <p className="text-slate-400 leading-relaxed">
              Persistent <code className="text-slate-200">retain</code>,{' '}
              <code className="text-slate-200">recall</code>, and{' '}
              <code className="text-slate-200">reflect</code> scoped via{' '}
              <code className="text-slate-200">tagsMatch: all_strict</code> and fail-closed
              server verification.
            </p>
          </div>

          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2">
            <div className="font-mono text-cyan-300">4. Persistence & LLM</div>
            <div className="font-semibold text-white">SQLite + Groq / Gemini</div>
            <p className="text-slate-400 leading-relaxed">
              Node 22 <code className="text-slate-200">node:sqlite</code> ledger stores structured
              proposals, outcomes, audit ops; Groq primary (Gemini fallback) returns schema-checked
              JSON.
            </p>
          </div>
        </div>
      </section>

      {/* 4: Hindsight Memory Workflow */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div>
          <div className="text-xs font-mono text-cyan-400">04 · HINDSIGHT MEMORY WORKFLOW</div>
          <h2 className="text-lg font-semibold text-white mt-0.5">
            Retain, Recall, Reflect & Strict Multi-Tenant Isolation
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-semibold text-teal-400">Retain (Write Path)</div>
            <p className="text-slate-300 leading-relaxed">
              Every client profile, extracted interaction, business outcome, and saved assistant
              insight is tagged with <code className="text-cyan-300">org:id</code>,{' '}
              <code className="text-cyan-300">user:id</code>, and{' '}
              <code className="text-cyan-300">client:id</code> before calling{' '}
              <code className="text-slate-200">hindsight.retain()</code>.
            </p>
          </div>
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-semibold text-cyan-400">Recall (Read Path)</div>
            <p className="text-slate-300 leading-relaxed">
              Queries execute with <code className="text-cyan-300">tagsMatch: 'all_strict'</code>,
              then pass through <code className="text-slate-200">verifyScopedMemories()</code> which
              drops and logs any memory unit missing the exact client scope tag.
            </p>
          </div>
          <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-semibold text-slate-200">Reflect (Synthesis Path)</div>
            <p className="text-slate-300 leading-relaxed">
              Synthesizes multi-session preferences, objections, and outcome lessons before
              generating Meeting Copilot briefs, Before/After comparisons, and Proposals.
            </p>
          </div>
        </div>
      </section>

      {/* 5 & 6: Live Client Memory Demo & Outcome Learning Demo */}
      <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-mono text-cyan-400">
              05 & 06 · LIVE CLIENT MEMORY & OUTCOME LEARNING DEMO
            </div>
            <h2 className="text-lg font-semibold text-white mt-0.5">
              Repeatable Demo Flow — Aarav Retail (₹40,000 Budget Scenario)
            </h2>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => jumpToDemo('clients')}
              className="px-3 py-1.5 text-xs font-medium bg-cyan-500 text-slate-950 hover:bg-cyan-400 rounded-lg whitespace-nowrap"
            >
              Start at Clients
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('assistant')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Before vs After
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('proposals')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Proposals
            </button>
            <button
              type="button"
              onClick={() => jumpToDemo('outcomes')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-800 text-slate-200 hover:bg-slate-700 rounded-lg whitespace-nowrap"
            >
              Outcome Loop
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-mono text-cyan-400">STEP 1 · CAPTURE</div>
            <div className="font-medium text-white">Log Discovery Call</div>
            <p className="text-slate-400">
              In Clients, select Aarav Retail, click "Load Demo Interaction 1" (₹40,000 budget,
              minimal design, subtle animations, Tuesday scope promise), and retain.
            </p>
          </div>
          <div className="p-3.5 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-mono text-cyan-400">STEP 2 · COMPARE</div>
            <div className="font-medium text-white">Before vs After Memory</div>
            <p className="text-slate-400">
              Open AI Assistant &rarr; "Before vs After Memory" to see generic advice vs. exact
              ₹40,000 enquiry-focused minimal website advice with recalled evidence.
            </p>
          </div>
          <div className="p-3.5 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-mono text-cyan-400">STEP 3 · LEARN OUTCOME</div>
            <div className="font-medium text-white">Record Rejection</div>
            <p className="text-slate-400">
              In Outcome Learning, click "Load Demo Rejection (Step 3)" to retain why v1 was
              rejected (exceeded ₹40,000) into Hindsight.
            </p>
          </div>
          <div className="p-3.5 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
            <div className="font-mono text-teal-400">STEP 4 · ADAPT</div>
            <div className="font-medium text-white">Generate Revised Proposal v2</div>
            <p className="text-slate-400">
              In Proposals, click "Generate Adaptive Proposal" to observe v2 constrain scope strictly
              inside ₹40,000 and explain which recalled memories changed it.
            </p>
          </div>
        </div>

        {overview && overview.aaravLoop.length > 0 && (
          <div className="pt-2 space-y-2">
            <div className="text-xs font-medium text-slate-300">
              Live Aarav Retail Loop Status
            </div>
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
                  {st.timestamp && (
                    <div className="text-[10px] font-mono text-slate-500 truncate">
                      {formatDateTime(st.timestamp)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 7, 8 & 9: Technical Implementation, Real-World Applications, Limitations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-xs">
        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
          <div className="text-xs font-mono text-cyan-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>07 · TECHNICAL IMPLEMENTATION</span>
          </div>
          <h2 className="text-base font-semibold text-white">Security & Verification</h2>
          <ul className="space-y-1.5 text-slate-300 list-disc pl-4 leading-relaxed">
            <li>Zero client-side secrets: Hindsight, Groq, and Gemini keys stay server-only.</li>
            <li>Cross-client isolation via strict Hindsight tags + SQLite ownership checks.</li>
            <li>PII protection: contact emails redacted from operation query logs.</li>
            <li>Live 10-case Evaluation Suite + automated isolation tests.</li>
          </ul>
          <button
            type="button"
            onClick={() => onNavigate('evaluation')}
            className="text-cyan-400 hover:text-cyan-300 font-medium inline-flex items-center gap-1 pt-1"
          >
            <span>Open Evaluation Scorecard</span>
            <ArrowRight className="w-3 h-3" />
          </button>
        </section>

        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
          <div className="text-xs font-mono text-cyan-400">08 · REAL-WORLD IMPACT</div>
          <h2 className="text-base font-semibold text-white">Target Workflows</h2>
          <ul className="space-y-1.5 text-slate-300 list-disc pl-4 leading-relaxed">
            <li>Digital Agencies: prevent out-of-budget scope creep after discovery calls.</li>
            <li>Account Handovers: instant Copilot briefs replace scattered Slack/email archaeology.</li>
            <li>B2B Consultants: track unspoken client preferences & design tolerances over time.</li>
            <li>Revenue Teams: retain why deals lost so next proposals directly address objections.</li>
          </ul>
        </section>

        <section className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-3">
          <div className="text-xs font-mono text-amber-400">09 · LIMITATIONS & FUTURE SCOPE</div>
          <h2 className="text-base font-semibold text-white">Honest Boundaries</h2>
          <ul className="space-y-1.5 text-slate-300 list-disc pl-4 leading-relaxed">
            <li>
              Requires server <code className="text-slate-200">HINDSIGHT_API_KEY</code> and{' '}
              <code className="text-slate-200">GROQ_API_KEY</code> (or Gemini fallback) for live
              remote recall & reasoning.
            </li>
            <li>Single-node SQLite ledger suited for demo/SMB scale (migrate to Postgres for multi-region).</li>
            <li>Future scope: email/calendar webhooks, multi-seat RBAC approvals, and CRM two-way sync.</li>
          </ul>
        </section>
      </div>
    </div>
  );
};
