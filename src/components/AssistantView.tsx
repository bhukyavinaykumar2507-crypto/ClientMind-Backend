import React, { useEffect, useState } from 'react';
import {
  Send,
  BookmarkPlus,
  Eye,
  AlertCircle,
  CheckCircle2,
  GitCompare,
  MessageSquare,
} from 'lucide-react';
import type {
  AssistantMessageRecord,
  ClientRecord,
  MemoryComparisonResponse,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';

interface AssistantViewProps {
  client: ClientRecord | null;
}

const SUGGESTED_QUESTIONS = [
  'What website design should we recommend for Aarav Retail?',
  "What is this client's budget and primary objective?",
  'What objections did they raise earlier?',
  'What did we promise during the previous meeting?',
  'Why was the previous proposal rejected and what should our next proposal emphasize?',
];

const COMPARISON_SCENARIOS = [
  'What website design and package should we recommend for this client?',
  'How should we price our next proposal to avoid past objections?',
  'What commitments and risks must we cover in our next meeting?',
];

export const AssistantView: React.FC<AssistantViewProps> = ({ client }) => {
  const [mode, setMode] = useState<'chat' | 'compare'>('chat');
  const [messages, setMessages] = useState<AssistantMessageRecord[]>([]);
  const [question, setQuestion] = useState('');
  const [includeComparison, setIncludeComparison] = useState(true);
  const [useReflect, setUseReflect] = useState(true);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(null);

  // Before vs After comparison state
  const [compareQuestion, setCompareQuestion] = useState(COMPARISON_SCENARIOS[0]);
  const [comparing, setComparing] = useState(false);
  const [comparison, setComparison] = useState<MemoryComparisonResponse | null>(null);
  const [compareError, setCompareError] = useState<string | null>(null);

  const loadHistory = async () => {
    if (!client) {
      setMessages([]);
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ messages: AssistantMessageRecord[] }>(
        `/api/clients/${client.id}/assistant`
      );
      setMessages(res.messages);
    } catch {
      setMessages([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setError(null);
    setSaveBanner(null);
    setComparison(null);
    setCompareError(null);
    loadHistory();
  }, [client?.id]);

  const askQuestion = async (textToAsk?: string) => {
    const q = (textToAsk ?? question).trim();
    if (!client || !q) return;

    setSending(true);
    setError(null);
    setSaveBanner(null);
    if (!textToAsk) setQuestion('');

    try {
      const res = await apiRequest<{
        message: AssistantMessageRecord;
        hindsightStatus: {
          recallSuccess: boolean;
          recallError?: string;
          blockedCrossClientCount: number;
          reflectUsed: boolean;
          retainedNewMemory?: boolean;
          retainSuccess?: boolean;
          retainError?: string;
        };
      }>(`/api/clients/${client.id}/assistant`, {
        method: 'POST',
        body: JSON.stringify({
          question: q,
          includeComparison,
          useReflect,
        }),
      });

      await loadHistory();
      if (res.hindsightStatus.retainedNewMemory) {
        if (res.hindsightStatus.retainSuccess) {
          setSaveBanner('Requirements saved as an interaction and retained in Hindsight memory.');
        } else {
          setError(
            `Saved locally, but Hindsight retain failed: ${res.hindsightStatus.retainError || 'Check Hindsight configuration'}`
          );
        }
      } else if (!res.hindsightStatus.recallSuccess && res.hindsightStatus.recallError) {
        setError(`Hindsight recall notice: ${res.hindsightStatus.recallError}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant request failed');
    } finally {
      setSending(false);
    }
  };

  const runComparison = async (promptOverride?: string) => {
    const q = (promptOverride ?? compareQuestion).trim();
    if (!client || !q) return;
    if (promptOverride) setCompareQuestion(promptOverride);

    setComparing(true);
    setCompareError(null);
    try {
      const res = await apiRequest<MemoryComparisonResponse>(
        `/api/clients/${client.id}/compare-memory`,
        {
          method: 'POST',
          body: JSON.stringify({ question: q }),
        }
      );
      setComparison(res);
    } catch (err) {
      setCompareError(err instanceof Error ? err.message : 'Memory comparison failed');
    } finally {
      setComparing(false);
    }
  };

  const handleSaveToMemory = async (content: string) => {
    if (!client) return;
    try {
      await apiRequest(`/api/clients/${client.id}/assistant/save-memory`, {
        method: 'POST',
        body: JSON.stringify({ content, category: 'assistant_insight' }),
      });
      setSaveBanner('Insight saved to Hindsight persistent memory.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save memory');
    }
  };

  if (!client) {
    return (
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-8 text-center text-sm text-slate-400">
        Select a client in the top bar to start a grounded conversation with Hindsight memory.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            AI Client Assistant — {client.name}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Recalls client-scoped Hindsight memories, separates verified facts from assumptions, and proves memory impact side-by-side.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#0f172a] border border-slate-800 rounded-lg p-1 self-start">
          <button
            type="button"
            onClick={() => setMode('chat')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'chat'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>Assistant Chat</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('compare')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'compare'
                ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                : 'text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            <GitCompare className="w-3.5 h-3.5" />
            <span>Before vs After Memory</span>
          </button>
        </div>
      </div>

      {mode === 'chat' ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => askQuestion(q)}
                  className="px-3 py-1.5 text-xs bg-[#0f172a] hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-lg transition-colors text-left"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <label className="flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={useReflect}
                  onChange={(e) => setUseReflect(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-500"
                />
                <span>Use Hindsight Reflect</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={includeComparison}
                  onChange={(e) => setIncludeComparison(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 text-cyan-500"
                />
                <span>Compare vs. No-Memory Baseline</span>
              </label>
            </div>
          </div>

          {error && (
            <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-xl text-xs text-red-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {saveBanner && (
            <div className="p-3.5 bg-teal-500/10 border border-teal-500/30 rounded-xl text-xs text-teal-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-teal-400 shrink-0" />
              <span>{saveBanner}</span>
            </div>
          )}

          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-6 min-h-[380px]">
            {loading ? (
              <div className="text-xs text-slate-500">Loading conversation history...</div>
            ) : messages.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <div className="text-sm font-medium text-slate-300">
                  No assistant turns recorded yet for {client.name}
                </div>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Ask a question below or pick a prompt above. The assistant will recall scoped Hindsight
                  memories before answering.
                </p>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.role === 'user'
                        ? 'ml-auto max-w-2xl bg-cyan-500/10 border border-cyan-500/25 rounded-xl p-4'
                        : 'bg-[#090e1a] border border-slate-800/90 rounded-xl p-5 space-y-4'
                    }
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
                      <span className="font-medium text-slate-200">
                        {m.role === 'user' ? 'You' : 'ClientMind AI'}
                      </span>
                      <span className="font-mono tabular-nums">
                        {m.providerInfo ? `${m.providerInfo} · ` : ''}
                        {formatDateTime(m.createdAt)}
                      </span>
                    </div>

                    <div className="text-sm text-slate-100 whitespace-pre-line leading-relaxed">
                      {m.content}
                    </div>

                    {m.role === 'assistant' && (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-slate-800/80 text-xs">
                          <div>
                            <div className="font-medium text-teal-400 mb-1.5">
                              Confirmed Facts ({m.confirmedFacts.length})
                            </div>
                            {m.confirmedFacts.length === 0 ? (
                              <span className="text-slate-500">None recalled</span>
                            ) : (
                              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                                {m.confirmedFacts.map((f, i) => (
                                  <li key={i}>{f}</li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div>
                            <div className="font-medium text-amber-400 mb-1.5">
                              Assumptions ({m.assumptions.length})
                            </div>
                            {m.assumptions.length === 0 ? (
                              <span className="text-slate-500">None</span>
                            ) : (
                              <ul className="space-y-1 text-slate-300 list-disc pl-4">
                                {m.assumptions.map((a, i) => (
                                  <li key={i}>{a}</li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div>
                            <div className="font-medium text-slate-300 mb-1.5">
                              Missing Information ({m.missingInformation.length})
                            </div>
                            {m.missingInformation.length === 0 ? (
                              <span className="text-slate-500">No gaps flagged</span>
                            ) : (
                              <ul className="space-y-1 text-slate-400 list-disc pl-4">
                                {m.missingInformation.map((g, i) => (
                                  <li key={i}>{g}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        {m.comparisonNoMemory && (
                          <div className="pt-3 border-t border-slate-800/80 text-xs">
                            <div className="font-medium text-slate-400 mb-1">
                              Without Memory (Generic Baseline Comparison)
                            </div>
                            <p className="text-slate-400 leading-relaxed">{m.comparisonNoMemory}</p>
                          </div>
                        )}

                        <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedEvidenceId(expandedEvidenceId === m.id ? null : m.id)
                            }
                            className="text-xs font-medium text-cyan-400 hover:text-cyan-300 flex items-center gap-1.5"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>
                              {expandedEvidenceId === m.id
                                ? 'Hide Memory Evidence'
                                : `Show Memory Evidence (${m.evidence.length})`}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSaveToMemory(m.content)}
                            className="text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5 text-teal-400" />
                            <span>Save Insight to Hindsight</span>
                          </button>
                        </div>

                        {expandedEvidenceId === m.id && (
                          <div className="pt-3 border-t border-slate-800/80 space-y-2.5">
                            {m.evidence.length === 0 ? (
                              <p className="text-xs text-slate-500">
                                No Hindsight memories were retrieved for this query.
                              </p>
                            ) : (
                              m.evidence.map((ev) => (
                                <div
                                  key={ev.id}
                                  className="p-3.5 bg-[#0f172a] border border-slate-800 rounded-lg text-xs space-y-2"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400 font-mono">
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
                                      Influence: <span className="text-slate-200">{ev.influenceExplanation || 'Used as recalled context for this response.'}</span>
                                    </div>
                                  </div>
                                </div>
                              ))
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion();
            }}
            className="flex gap-3"
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask anything about ${client.name}...`}
              disabled={sending}
              className="flex-1 px-4 py-3 text-sm bg-[#0f172a] border border-slate-800 rounded-xl text-white focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={sending || !question.trim()}
              className="px-5 py-3 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded-xl flex items-center gap-2 transition-colors whitespace-nowrap shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>{sending ? 'Recalling...' : 'Ask'}</span>
            </button>
          </form>
        </>
      ) : (
        <div className="space-y-6">
          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-white">
                Before vs. After Hindsight Memory Comparison
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Executes the exact same question twice: first with zero client/memory context, then with live Hindsight recall + reflect evidence for {client.name}.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {COMPARISON_SCENARIOS.map((sc) => (
                <button
                  key={sc}
                  type="button"
                  disabled={comparing}
                  onClick={() => runComparison(sc)}
                  className="px-3 py-1.5 text-xs bg-[#080d18] hover:bg-slate-800 border border-slate-800 text-slate-300 rounded-lg text-left"
                >
                  {sc}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                runComparison();
              }}
              className="flex flex-col sm:flex-row gap-3"
            >
              <input
                value={compareQuestion}
                onChange={(e) => setCompareQuestion(e.target.value)}
                placeholder={`Enter a test question for ${client.name}...`}
                disabled={comparing}
                className="flex-1 px-4 py-2.5 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
              />
              <button
                type="submit"
                disabled={comparing || !compareQuestion.trim()}
                className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-semibold text-xs rounded-lg flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <GitCompare className="w-4 h-4" />
                <span>{comparing ? 'Running 2 Passes...' : 'Run Live Comparison'}</span>
              </button>
            </form>

            {compareError && (
              <div className="p-3.5 bg-red-500/10 border border-red-500/30 rounded-lg text-xs text-red-200 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
                <span>{compareError}</span>
              </div>
            )}
          </div>

          {comparing && !comparison && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="h-64 bg-[#0f172a] border border-slate-800 rounded-xl p-6 text-xs text-slate-400">
                Executing Pass 1: Stateless baseline without client memory...
              </div>
              <div className="h-64 bg-[#0f172a] border border-slate-800 rounded-xl p-6 text-xs text-slate-400">
                Executing Pass 2: Recalling Hindsight memories & synthesizing grounded response...
              </div>
            </div>
          )}

          {comparison && (
            <div className="space-y-4">
              <div
                className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  comparison.hindsightStatus.recallSuccess
                    ? 'bg-teal-500/10 border-teal-500/30 text-teal-200'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                }`}
              >
                <span>
                  {comparison.hindsightStatus.recallSuccess
                    ? `Hindsight Recall succeeded: ${comparison.withMemory.evidence.length} scoped memory item(s) retrieved · Reflect: ${
                        comparison.hindsightStatus.reflectUsed ? 'used' : 'not used'
                      }`
                    : `Hindsight Recall notice: ${
                        comparison.hindsightStatus.recallError || 'Recall returned 0 items.'
                      }`}
                </span>
                <span className="font-mono tabular-nums">
                  Cross-client leaks blocked: {comparison.hindsightStatus.blockedCrossClientCount}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Mode A: Without Memory */}
                <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                    <div>
                      <div className="text-xs font-mono text-amber-400">
                        MODE A · WITHOUT RETRIEVED MEMORY
                      </div>
                      <h3 className="text-base font-semibold text-white mt-0.5">
                        Generic Stateless Answer
                      </h3>
                    </div>
                    <span className="text-xs font-mono text-slate-500">
                      {comparison.withoutMemory.providerInfo}
                    </span>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                    {comparison.withoutMemory.answer}
                  </p>

                  <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs">
                    <div className="font-medium text-amber-300">
                      Context & Specificity Missing Without Memory
                    </div>
                    {comparison.withoutMemory.specificityPoints.length === 0 ? (
                      <p className="text-slate-500">No gaps itemized.</p>
                    ) : (
                      <ul className="space-y-1.5 text-slate-400 list-disc pl-4">
                        {comparison.withoutMemory.specificityPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Mode B: With Hindsight Memory */}
                <div className="bg-[#0f172a] border border-cyan-500/35 rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                    <div>
                      <div className="text-xs font-mono text-teal-400">
                        MODE B · WITH HINDSIGHT MEMORY + REFLECT
                      </div>
                      <h3 className="text-base font-semibold text-white mt-0.5">
                        Memory-Grounded Answer ({comparison.clientName})
                      </h3>
                    </div>
                    <span className="text-xs font-mono text-slate-400">
                      {comparison.withMemory.providerInfo}
                    </span>
                  </div>

                  <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                    {comparison.withMemory.answer}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/80 text-xs">
                    <div>
                      <div className="font-medium text-teal-400 mb-1.5">
                        Confirmed Facts ({comparison.withMemory.confirmedFacts.length})
                      </div>
                      {comparison.withMemory.confirmedFacts.length === 0 ? (
                        <p className="text-slate-500">None retrieved from Hindsight.</p>
                      ) : (
                        <ul className="space-y-1 text-slate-300 list-disc pl-4">
                          {comparison.withMemory.confirmedFacts.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <div className="font-medium text-slate-300 mb-1.5">
                        Remaining Missing Info ({comparison.withMemory.missingInformation.length})
                      </div>
                      {comparison.withMemory.missingInformation.length === 0 ? (
                        <p className="text-slate-500">No critical gaps flagged.</p>
                      ) : (
                        <ul className="space-y-1 text-slate-400 list-disc pl-4">
                          {comparison.withMemory.missingInformation.map((g, i) => (
                            <li key={i}>{g}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-800/80 space-y-2 text-xs">
                    <div className="font-medium text-cyan-400">
                      Retrieved Hindsight Supporting Evidence ({comparison.withMemory.evidence.length})
                    </div>
                    {comparison.withMemory.evidence.length === 0 ? (
                      <p className="text-slate-500">
                        Zero Hindsight memories retrieved. Answer relies strictly on verified workspace profile without fabricating memories.
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {comparison.withMemory.evidence.map((ev) => (
                          <div
                            key={ev.id}
                            className="p-3 bg-[#080d18] border border-slate-800 rounded-lg space-y-1.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400 font-mono text-[11px]">
                              <span>
                                {ev.clientName || comparison.clientName} · {ev.sourceInteraction || ev.context || ev.documentId || ev.type}
                              </span>
                              <span className="tabular-nums">
                                {ev.score != null ? `score ${ev.score.toFixed(3)}` : ev.id}
                              </span>
                            </div>
                            <p className="text-slate-100 leading-relaxed">{ev.text}</p>
                            <div className="pt-1 border-t border-slate-800/70 text-[11px] space-y-0.5">
                              <div className="text-slate-400">
                                Operation: <span className="font-mono text-teal-400">{ev.operationStatus || 'Hindsight recall'}</span>
                              </div>
                              <div className="text-slate-300">
                                Influence: <span className="text-slate-200">{ev.influenceExplanation || 'Grounded Mode B specificity.'}</span>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

