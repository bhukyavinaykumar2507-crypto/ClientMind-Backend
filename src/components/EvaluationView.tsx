import React, { useEffect, useState } from 'react';
import {
  Play,
  CheckCircle2,
  XCircle,
  MinusCircle,
  RefreshCw,
  FlaskConical,
  ChevronDown,
  ChevronUp,
  Clock,
} from 'lucide-react';
import type {
  ClientRecord,
  EndToEndVerificationResult,
  EvaluationTestCaseResult,
  MemoryScorecard,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';
import { useToast } from '../lib/toast';

interface EvaluationViewProps {
  client: ClientRecord | null;
  onMemoryActivity?: () => void;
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

export const EvaluationView: React.FC<EvaluationViewProps> = ({ client, onMemoryActivity }) => {
  const { pushToast } = useToast();
  const [results, setResults] = useState<EvaluationTestCaseResult[]>([]);
  const [scorecard, setScorecard] = useState<MemoryScorecard | null>(null);
  const [lastRunAt, setLastRunAt] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [expandedTestIds, setExpandedTestIds] = useState<Set<string>>(() => new Set());
  const [error, setError] = useState<string | null>(null);

  const toggleTestEvidence = (id: string) => {
    setExpandedTestIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load previous evaluation scorecard'
      );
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
      onMemoryActivity?.();
      pushToast({
        kind: 'info',
        title: 'Evaluation suite finished',
        detail: `${res.results.filter((r) => r.status === 'passed').length}/${res.results.length} passed`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Evaluation run failed';
      setError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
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
      onMemoryActivity?.();
      pushToast({
        kind: res.overallStatus === 'passed' ? 'success' : 'warning',
        title:
          res.overallStatus === 'passed'
            ? '5-Stage E2E passed'
            : '5-Stage verification completed',
        detail: `${res.steps.filter((s) => s.status === 'passed').length}/${res.steps.length} passed`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'End-to-end verification failed';
      setE2eError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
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
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Evaluation Laboratory & Memory Scorecard
          </h1>
          <p className="text-sm text-[var(--cm-text-muted)] mt-1">
            Repeatable test suite and 5-stage live proof verifying retain, recall, persistence, reflection, outcome adaptation, isolation, missing-memory guardrails, and failure handling.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          <button
            type="button"
            onClick={loadLatest}
            className="cm-btn-secondary px-3 py-2 text-xs flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={handleRun}
            disabled={running}
            className="cm-btn-primary px-4 py-2 text-xs disabled:opacity-50 flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <Play className="w-4 h-4" />
            <span>{running ? 'Running 10 Verification Cases...' : 'Run 10-Case Evaluation Suite'}</span>
          </button>
        </div>
      </div>

      {(running || e2eRunning) && (
        <div className="cm-memory-loader" aria-label="Executing Hindsight verification suite" />
      )}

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

      {/* Memory Intelligence Scorecard */}
      {scorecard && (
        <div className="cm-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)]">
                Memory Intelligence Scorecard
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Live telemetry derived strictly from executed Hindsight operations and test runs
              </p>
            </div>
            <div className="text-xs font-mono tabular-nums text-[var(--cm-text-muted)]">
              Executed Suite Pass Rate:{' '}
              <span className="text-[var(--cm-accent)] font-semibold">
                {scorecard.executedSuccessRatePct !== null
                  ? `${scorecard.executedSuccessRatePct}% (${scorecard.executedTestsPassed}/${scorecard.executedTestsPassed + scorecard.executedTestsFailed} non-skipped)`
                  : 'N/A (no executed tests yet)'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            <div className="cm-surface-secondary cm-card-interactive cm-stagger-1 p-4">
              <div className="text-xs text-[var(--cm-text-muted)]">Facts Retained</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-success)] mt-1.5">
                {scorecard.factsRetainedSuccessfully}
              </div>
            </div>
            <div className="cm-surface-secondary cm-card-interactive cm-stagger-2 p-4">
              <div className="text-xs text-[var(--cm-text-muted)]">Memories Retrieved</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-accent)] mt-1.5">
                {scorecard.relevantMemoriesRetrieved}
              </div>
            </div>
            <div className="cm-surface-secondary cm-card-interactive cm-stagger-3 p-4">
              <div className="text-xs text-[var(--cm-text-muted)]">Contextual Answers</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-secondary-accent)] mt-1.5">
                {scorecard.contextualAnswersGenerated}
              </div>
            </div>
            <div className="cm-surface-secondary cm-card-interactive cm-stagger-4 p-4">
              <div className="text-xs text-[var(--cm-text-muted)]">Outcome Proposals</div>
              <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-ai)] mt-1.5">
                {scorecard.outcomeInformedRecommendations}
              </div>
            </div>
            <div className="cm-surface-secondary cm-card-interactive cm-stagger-5 p-4">
              <div className="text-xs text-[var(--cm-text-muted)]">Client Isolation</div>
              <div
                className="text-lg font-mono font-semibold mt-2"
                style={{
                  color:
                    scorecard.crossClientIsolationStatus === 'passed'
                      ? 'var(--cm-success)'
                      : scorecard.crossClientIsolationStatus === 'failed'
                        ? 'var(--cm-error)'
                        : 'var(--cm-warning)',
                }}
              >
                {scorecard.crossClientIsolationStatus === 'not_run'
                  ? 'NOT RUN'
                  : scorecard.crossClientIsolationStatus.toUpperCase()}
              </div>
            </div>
            <div className="cm-surface-secondary cm-card-interactive cm-stagger-6 p-4">
              <div className="text-xs text-[var(--cm-text-muted)]">Hindsight Failures</div>
              <div
                className="text-2xl font-mono tabular-nums font-semibold mt-1.5"
                style={{
                  color:
                    scorecard.memoryRetrievalFailures > 0
                      ? 'var(--cm-warning)'
                      : 'var(--cm-text)',
                }}
              >
                {scorecard.memoryRetrievalFailures}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5-Stage End-to-End Hindsight Proof Runner */}
      <div className={`cm-card p-6 space-y-4 ${e2eRunning ? 'cm-memory-scan' : ''}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--cm-text)] flex items-center gap-2">
              <FlaskConical
                className={`w-4 h-4 text-[var(--cm-accent)] ${e2eRunning ? 'cm-ai-spin-slow' : ''}`}
              />
              <span>End-to-End 5-Stage Memory Proof</span>
            </h2>
            <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
              Verifies live retain, new-conversation recall, stateless cross-restart listing, reflection insights, and outcome-adapted recommendations.
            </p>
          </div>
          <button
            type="button"
            onClick={handleRunE2e}
            disabled={e2eRunning}
            className="px-4 py-2 text-xs font-semibold rounded-[10px] disabled:opacity-50 flex items-center gap-2 self-start whitespace-nowrap transition-transform active:scale-[0.98]"
            style={{
              backgroundColor: 'var(--cm-accent-soft)',
              color: 'var(--cm-accent)',
              border: '1px solid var(--cm-accent-border)',
            }}
          >
            <Play className="w-3.5 h-3.5" />
            <span>{e2eRunning ? 'Verifying 5 Stages...' : 'Run Live 5-Stage Proof'}</span>
          </button>
        </div>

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

        {e2eResult && (
          <div className="cm-expand-enter space-y-3 pt-3 border-t border-[var(--cm-border)]">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-[var(--cm-text-secondary)]">
                Target: <span className="text-[var(--cm-text)] font-medium">{e2eResult.clientName}</span> · Run ID:{' '}
                {e2eResult.runId}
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
                OVERALL: {e2eResult.overallStatus.toUpperCase()} · {formatDateTime(e2eResult.completedAt)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {e2eResult.steps.map((st, idx) => (
                <div
                  key={st.key}
                  className="cm-surface-secondary cm-list-item-enter p-3.5 space-y-2 text-xs min-w-0"
                  style={{ animationDelay: `${idx * 45}ms` }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] text-[var(--cm-text-muted)] tabular-nums">
                      Step {st.step} · {st.durationMs}ms
                    </span>
                    {st.status === 'passed' ? (
                      <CheckCircle2 className="w-4 h-4 text-[var(--cm-success)] shrink-0 cm-badge-enter" />
                    ) : st.status === 'failed' ? (
                      <XCircle className="w-4 h-4 text-[var(--cm-error)] shrink-0 cm-badge-enter" />
                    ) : (
                      <MinusCircle className="w-4 h-4 text-[var(--cm-warning)] shrink-0" />
                    )}
                  </div>
                  <div className="font-medium text-[var(--cm-text)] leading-snug">{st.title}</div>
                  <p className="text-[var(--cm-text-secondary)] leading-relaxed text-[11px]">
                    {st.details}
                  </p>
                  <div className="text-[10px] font-mono tabular-nums text-[var(--cm-text-muted)]">
                    {formatDateTime(st.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {results.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          <div className="cm-card cm-card-interactive cm-stagger-1 p-4 min-w-0">
            <div className="text-xs text-[var(--cm-text-muted)]">Total Executed</div>
            <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-text)] mt-1">
              {results.length}
            </div>
          </div>
          <div className="cm-card cm-card-interactive cm-stagger-2 p-4 min-w-0">
            <div className="text-xs text-[var(--cm-text-muted)]">Passed</div>
            <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-success)] mt-1">
              {passed}
            </div>
          </div>
          <div className="cm-card cm-card-interactive cm-stagger-3 p-4 min-w-0">
            <div className="text-xs text-[var(--cm-text-muted)]">Failed</div>
            <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-error)] mt-1">
              {failed}
            </div>
          </div>
          <div className="cm-card cm-card-interactive cm-stagger-4 p-4 min-w-0">
            <div className="text-xs text-[var(--cm-text-muted)]">Blocked / Skipped</div>
            <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-warning)] mt-1">
              {skipped}
            </div>
          </div>
          <div className="cm-card cm-card-interactive cm-stagger-5 p-4 min-w-0 col-span-2 sm:col-span-1">
            <div className="text-xs text-[var(--cm-text-muted)] flex items-center gap-1">
              <Clock className="w-3 h-3 shrink-0" />
              <span>Last Executed</span>
            </div>
            <div className="text-xs font-mono tabular-nums text-[var(--cm-text-secondary)] mt-2 break-words">
              {lastRunAt ? formatDateTime(lastRunAt) : '—'}
            </div>
          </div>
        </div>
      )}

      <div className="cm-card p-5 sm:p-6 space-y-4 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-[var(--cm-border)]">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--cm-text)]">
              10-Case Automated Verification Laboratory
            </h2>
            {results.length > 0 && (
              <p className="text-[11px] font-mono tabular-nums text-[var(--cm-text-muted)] mt-0.5">
                Showing {filteredResults.length} of {results.length} test case(s)
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className="px-2.5 py-1 text-[11px] font-medium rounded-lg border transition-all active:scale-95 whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--cm-accent-soft)' : 'var(--cm-bg-secondary)',
                    color: active ? 'var(--cm-accent)' : 'var(--cm-text-muted)',
                    borderColor: active ? 'var(--cm-accent-border)' : 'var(--cm-border)',
                  }}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {results.length === 0 ? (
          <div className="py-10 text-center space-y-2.5">
            <div className="w-10 h-10 rounded-xl mx-auto flex items-center justify-center bg-[var(--cm-accent-soft)] text-[var(--cm-accent)]">
              <FlaskConical className="w-5 h-5" />
            </div>
            <div className="text-sm font-medium text-[var(--cm-text)]">
              No evaluation run recorded yet
            </div>
            <p className="text-xs text-[var(--cm-text-muted)] max-w-md mx-auto leading-relaxed">
              Click "Run 10-Case Evaluation Suite" to test Retention, Recall, Cross-Session Persistence,
              Contextual Reasoning, Outcome Learning, Evidence, Isolation, Failure Handling,
              Hallucination Guardrails, and Repeatability.
            </p>
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="py-8 text-center text-xs text-[var(--cm-text-muted)]">
            No test cases in category "{categoryFilter}".
          </div>
        ) : (
          <div key={categoryFilter} className="divide-y divide-[var(--cm-border)] cm-tab-panel">
            {filteredResults.map((tc, idx) => {
              const hasEvidence = Boolean(tc.evidence && tc.evidence.length > 0);
              const isExpanded = expandedTestIds.has(tc.id);
              const statusLabel =
                tc.status === 'passed'
                  ? 'PASSED'
                  : tc.status === 'failed'
                    ? 'FAILED'
                    : 'BLOCKED / SKIPPED';
              return (
                <div
                  key={tc.id}
                  className="py-4 first:pt-0 last:pb-0 space-y-2 cm-list-item-enter min-w-0"
                  style={{ animationDelay: `${Math.min(idx, 9) * 30}ms` }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                      {tc.status === 'passed' ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--cm-success)] shrink-0 mt-0.5 sm:mt-0 cm-badge-enter" />
                      ) : tc.status === 'failed' ? (
                        <XCircle className="w-4 h-4 text-[var(--cm-error)] shrink-0 mt-0.5 sm:mt-0 cm-badge-enter" />
                      ) : (
                        <MinusCircle className="w-4 h-4 text-[var(--cm-warning)] shrink-0 mt-0.5 sm:mt-0" />
                      )}
                      <span className="text-sm font-medium text-[var(--cm-text)] break-words">
                        {tc.name}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[var(--cm-text-muted)] pl-6 sm:pl-0 shrink-0">
                      {tc.category} ·{' '}
                      <span
                        className="font-semibold"
                        style={{
                          color:
                            tc.status === 'passed'
                              ? 'var(--cm-success)'
                              : tc.status === 'failed'
                                ? 'var(--cm-error)'
                                : 'var(--cm-warning)',
                        }}
                      >
                        {statusLabel}
                      </span>{' '}
                      · {tc.durationMs}ms
                      {tc.executedAt ? ` · ${formatDateTime(tc.executedAt)}` : ''}
                    </div>
                  </div>
                  <p className="text-xs text-[var(--cm-text-secondary)] pl-6 leading-relaxed break-words">
                    {tc.details}
                  </p>
                  {hasEvidence && tc.evidence && (
                    <div className="pl-6 space-y-2">
                      <button
                        type="button"
                        onClick={() => toggleTestEvidence(tc.id)}
                        className="text-[11px] font-medium text-[var(--cm-accent)] hover:opacity-80 inline-flex items-center gap-1"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Hide Evidence ({tc.evidence.length})</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>Inspect Evidence ({tc.evidence.length})</span>
                          </>
                        )}
                      </button>
                      {isExpanded && (
                        <div className="cm-surface-secondary cm-expand-enter p-3 space-y-1.5 text-[11px] font-mono text-[var(--cm-text-secondary)]">
                          {tc.evidence.map((ev, i) => (
                            <div
                              key={i}
                              className="break-words whitespace-pre-wrap leading-relaxed border-b last:border-b-0 border-[var(--cm-border)] pb-1.5 last:pb-0"
                            >
                              {ev}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
