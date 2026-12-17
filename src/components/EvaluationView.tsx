import React, { useEffect, useState } from 'react';
import {
  Play,
  CheckCircle2,
  XCircle,
  MinusCircle,
  RefreshCw,
  FlaskConical,
} from 'lucide-react';
import type {
  ClientRecord,
  EndToEndVerificationResult,
  EvaluationTestCaseResult,
  MemoryScorecard,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';

interface EvaluationViewProps {
  client: ClientRecord | null;
}

const CATEGORY_FILTERS = [
  'All',
  'Hindsight Core',
  'Persistence',
  'AI Grounding',
  'Innovation',
  'Security',
  'Safety',
  'Reliability',
];

export const EvaluationView: React.FC<EvaluationViewProps> = ({ client }) => {
  const [results, setResults] = useState<EvaluationTestCaseResult[]>([]);
  const [scorecard, setScorecard] = useState<MemoryScorecard | null>(null);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [error, setError] = useState<string | null>(null);

  // 5-stage live end-to-end verification state
  const [e2eRunning, setE2eRunning] = useState(false);
  const [e2eResult, setE2eResult] = useState<EndToEndVerificationResult | null>(null);
  const [e2eError, setE2eError] = useState<string | null>(null);

  const loadLatest = async () => {
    try {
      const [latestRes, scorecardRes] = await Promise.all([
        apiRequest<{
          latestRun: {
            runId: string;
            createdAt: string;
            results: EvaluationTestCaseResult[];
          } | null;
        }>('/api/evaluation/latest'),
        apiRequest<{ scorecard: MemoryScorecard }>('/api/evaluation/scorecard'),
      ]);
      setScorecard(scorecardRes.scorecard);
      if (latestRes.latestRun) {
        setResults(latestRes.latestRun.results);
        setLastRunAt(latestRes.latestRun.createdAt);
      }
    } catch {
      // ignore initial load miss
    }
  };

  useEffect(() => {
    loadLatest();
  }, []);

  const handleRun = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await apiRequest<{
        runId: string;
        createdAt: string;
        results: EvaluationTestCaseResult[];
      }>('/api/evaluation/run', {
        method: 'POST',
        body: JSON.stringify({ clientId: client?.id }),
      });
      setResults(res.results);
      setLastRunAt(res.createdAt);
      const scRes = await apiRequest<{ scorecard: MemoryScorecard }>('/api/evaluation/scorecard');
      setScorecard(scRes.scorecard);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Evaluation run failed');
    } finally {
      setRunning(false);
    }
  };

  const handleRunE2e = async () => {
    setE2eRunning(true);
    setE2eError(null);
    try {
      const res = await apiRequest<EndToEndVerificationResult>('/api/verification/e2e', {
        method: 'POST',
        body: JSON.stringify({ clientId: client?.id }),
      });
      setE2eResult(res);
      await loadLatest();
    } catch (err) {
      setE2eError(err instanceof Error ? err.message : 'End-to-end verification failed');
    } finally {
      setE2eRunning(false);
    }
  };

  const passed = results.filter((r) => r.status === 'passed').length;
  const failed = results.filter((r) => r.status === 'failed').length;
  const skipped = results.filter((r) => r.status === 'skipped').length;

  const filteredResults =
    categoryFilter === 'All'
      ? results
      : results.filter((r) => r.category === categoryFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Evaluation Laboratory & Memory Scorecard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Repeatable test suite and 5-stage live proof verifying retain, recall, persistence, reflection, outcome adaptation, isolation, missing-memory guardrails, and failure handling.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start">
          <button
            type="button"
            onClick={loadLatest}
            className="px-3 py-2 text-xs font-medium text-slate-300 bg-[#0f172a] hover:bg-slate-800 border border-slate-800 rounded-lg flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>{running ? 'Running 10 Verification Cases...' : 'Run 10-Case Evaluation Suite'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-200">
          {error}
        </div>
      )}

      {/* Memory Intelligence Scorecard */}
      {scorecard && (
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-white">
                Memory Intelligence Scorecard
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Live telemetry derived strictly from executed Hindsight operations and test runs
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-400">
              Executed Suite Pass Rate:{' '}
              <span className="text-cyan-300 font-semibold">
                {scorecard.executedSuccessRatePct !== null
                  ? `${scorecard.executedSuccessRatePct}% (${scorecard.executedTestsPassed}/${scorecard.executedTestsPassed + scorecard.executedTestsFailed} non-skipped)`
                  : 'N/A (no executed tests yet)'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl">
              <div className="text-xs text-slate-400">Facts Retained</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-teal-400 mt-1.5">
                {scorecard.factsRetainedSuccessfully}
              </div>
            </div>
            <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl">
              <div className="text-xs text-slate-400">Memories Retrieved</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-cyan-400 mt-1.5">
                {scorecard.relevantMemoriesRetrieved}
              </div>
            </div>
            <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl">
              <div className="text-xs text-slate-400">Contextual Answers</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-white mt-1.5">
                {scorecard.contextualAnswersGenerated}
              </div>
            </div>
            <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl">
              <div className="text-xs text-slate-400">Outcome Proposals</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-white mt-1.5">
                {scorecard.outcomeInformedRecommendations}
              </div>
            </div>
            <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl">
              <div className="text-xs text-slate-400">Client Isolation</div>
              <div
                className={`text-lg font-mono font-semibold mt-2 ${
                  scorecard.crossClientIsolationStatus === 'passed'
                    ? 'text-teal-400'
                    : scorecard.crossClientIsolationStatus === 'failed'
                      ? 'text-red-400'
                      : 'text-amber-400'
                }`}
              >
                {scorecard.crossClientIsolationStatus === 'not_run'
                  ? 'NOT RUN'
                  : scorecard.crossClientIsolationStatus.toUpperCase()}
              </div>
            </div>
            <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl">
              <div className="text-xs text-slate-400">Hindsight Failures</div>
              <div
                className={`text-2xl font-mono tabular-nums font-semibold mt-1.5 ${
                  scorecard.memoryRetrievalFailures > 0 ? 'text-amber-400' : 'text-slate-200'
                }`}
              >
                {scorecard.memoryRetrievalFailures}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5-Stage End-to-End Hindsight Proof Runner */}
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <FlaskConical className="w-4 h-4 text-cyan-400" />
              <span>End-to-End 5-Stage Memory Proof</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Verifies live retain, new-conversation recall, stateless cross-restart listing, reflection insights, and outcome-adapted recommendations.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunE2e}
            disabled={e2eRunning}
            className="px-4 py-2 text-xs font-semibold text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 disabled:opacity-50 rounded-lg flex items-center gap-2 self-start whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{e2eRunning ? 'Verifying 5 Stages...' : 'Run Live 5-Stage Proof'}</span>
          </button>
        </div>

        {e2eError && (
          <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-200">
            {e2eError}
          </div>
        )}

        {e2eResult && (
          <div className="space-y-3 pt-2 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-300">
                Target: <span className="text-white">{e2eResult.clientName}</span> · Run ID: {e2eResult.runId}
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
                OVERALL: {e2eResult.overallStatus.toUpperCase()} · {formatDateTime(e2eResult.completedAt)}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
              {e2eResult.steps.map((st) => (
                <div
                  key={st.key}
                  className="p-3.5 bg-[#080d18] border border-slate-800 rounded-xl space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Step {st.step} · {st.durationMs}ms
                    </span>
                    {st.status === 'passed' ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                    ) : st.status === 'failed' ? (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <MinusCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                  </div>
                  <div className="font-medium text-white leading-snug">{st.title}</div>
                  <p className="text-slate-400 leading-relaxed text-[11px]">{st.details}</p>
                  <div className="text-[10px] font-mono tabular-nums text-slate-500">
                    {formatDateTime(st.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Passed</div>
            <div className="text-2xl font-mono tabular-nums font-semibold text-teal-400 mt-1">
              {passed}
            </div>
          </div>
          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Failed</div>
            <div className="text-2xl font-mono tabular-nums font-semibold text-red-400 mt-1">
              {failed}
            </div>
          </div>
          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Skipped (Dependent)</div>
            <div className="text-2xl font-mono tabular-nums font-semibold text-amber-400 mt-1">
              {skipped}
            </div>
          </div>
          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
            <div className="text-xs text-slate-400">Last Executed</div>
            <div className="text-xs font-mono tabular-nums text-slate-200 mt-2">
              {lastRunAt ? formatDateTime(lastRunAt) : '—'}
            </div>
          </div>
        </div>
      )}

      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
          <h2 className="text-sm font-semibold text-white">
            10-Case Automated Verification Laboratory
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_FILTERS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-2.5 py-1 text-[11px] rounded-md transition-colors ${
                  categoryFilter === cat
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'bg-[#080d18] text-slate-400 hover:text-slate-200 border border-slate-800'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {results.length === 0 ? (
          <div className="py-10 text-center space-y-2">
            <div className="text-sm font-medium text-slate-200">
              No evaluation run recorded yet
            </div>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Click "Run 10-Case Evaluation Suite" to test Retention, Recall, Cross-Session Persistence,
              Contextual Reasoning, Outcome Learning, Evidence, Isolation, Failure Handling,
              Hallucination Guardrails, and Repeatability.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/70">
            {filteredResults.map((tc) => (
              <div key={tc.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    {tc.status === 'passed' ? (
                      <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
                    ) : tc.status === 'failed' ? (
                      <XCircle className="w-4 h-4 text-red-400 shrink-0" />
                    ) : (
                      <MinusCircle className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <span className="text-sm font-medium text-white">{tc.name}</span>
                  </div>
                  <div className="text-xs font-mono tabular-nums text-slate-400">
                    {tc.category} ·{' '}
                    <span
                      className={
                        tc.status === 'passed'
                          ? 'text-teal-400'
                          : tc.status === 'failed'
                            ? 'text-red-400'
                            : 'text-amber-400'
                      }
                    >
                      {tc.status.toUpperCase()}
                    </span>{' '}
                    · {tc.durationMs}ms
                    {tc.executedAt ? ` · ${formatDateTime(tc.executedAt)}` : ''}
                  </div>
                </div>
                <p className="text-xs text-slate-300 pl-6.5 leading-relaxed">{tc.details}</p>
                {tc.evidence && tc.evidence.length > 0 && (
                  <div className="pl-6.5 text-xs text-slate-400 font-mono space-y-1">
                    {tc.evidence.map((ev, i) => (
                      <div key={i} className="truncate">
                        Evidence: {ev}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
