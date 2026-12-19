import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  BookmarkPlus,
  Eye,
  AlertCircle,
  CheckCircle2,
  GitCompare,
  MessageSquare,
  Briefcase,
  FileText,
  Sparkles,
  HelpCircle,
  User,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  AssistantClarificationResponse,
  AssistantMessageRecord,
  ClientRecord,
  MemoryComparisonResponse,
  NavSection,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';
import { useToast } from '../lib/toast';

interface AssistantViewProps {
  client: ClientRecord | null;
  onSelectClient?: (clientId: string) => void;
  onNavigate?: (section: NavSection) => void;
  onMemoryActivity?: () => void;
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

type OpPhase =
  | 'idle'
  | 'retrieving_memory'
  | 'analyzing_context'
  | 'generating_response'
  | 'saving_memory'
  | 'memory_saved'
  | 'memory_unavailable'
  | 'operation_failed';

const TypedRevealText: React.FC<{ text: string; animate: boolean }> = ({ text, animate }) => {
  const [visibleLen, setVisibleLen] = useState<number>(() => (animate ? 0 : text.length));

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

    if (!animate || prefersReduced) {
      setVisibleLen(text.length);
      return;
    }

    setVisibleLen(0);
    let rafId = 0;
    const start = performance.now();
    const duration = Math.min(750, Math.max(280, text.length * 1.1));

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 2);
      setVisibleLen(Math.max(1, Math.round(text.length * eased)));
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setVisibleLen(text.length);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [text, animate]);

  return <>{animate ? text.slice(0, visibleLen) : text}</>;
};

export const AssistantView: React.FC<AssistantViewProps> = ({
  client,
  onSelectClient,
  onNavigate,
  onMemoryActivity,
}) => {
  const { pushToast } = useToast();
  const [mode, setMode] = useState<'chat' | 'compare'>('chat');
  const [messages, setMessages] = useState<AssistantMessageRecord[]>([]);
  const [freshAssistantMsgId, setFreshAssistantMsgId] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [includeComparison, setIncludeComparison] = useState(true);
  const [useReflect, setUseReflect] = useState(true);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [opPhase, setOpPhase] = useState<OpPhase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [saveBanner, setSaveBanner] = useState<string | null>(null);
  const [clarification, setClarification] = useState<AssistantClarificationResponse | null>(null);
  const [expandedEvidenceId, setExpandedEvidenceId] = useState<string | null>(null);
  const [expandedEvidenceTexts, setExpandedEvidenceTexts] = useState<Set<string>>(() => new Set());
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const toggleEvidenceText = (id: string) => {
    setExpandedEvidenceTexts((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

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
    } catch (err) {
      setMessages([]);
      setError(err instanceof Error ? err.message : 'Failed to load conversation history');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setError(null);
    setSaveBanner(null);
    setClarification(null);
    setOpPhase('idle');
    setComparison(null);
    setCompareError(null);
    setFreshAssistantMsgId(null);
    loadHistory();
  }, [client?.id]);

  useEffect(() => {
    if (mode !== 'chat') return;
    if (messages.length === 0 && !sending) return;
    const prefersReduced =
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
    messagesEndRef.current?.scrollIntoView({
      behavior: prefersReduced ? 'auto' : 'smooth',
      block: 'nearest',
    });
  }, [messages.length, sending, mode]);

  const askQuestion = async (
    textToAsk?: string,
    options?: { targetClientId?: string; bypassDisambiguation?: boolean }
  ) => {
    const q = (textToAsk ?? question).trim();
    const effectiveClientId = options?.targetClientId || client?.id;
    if (!effectiveClientId || !q) return;

    setSending(true);
    setError(null);
    setSaveBanner(null);
    setClarification(null);
    setOpPhase('retrieving_memory');
    if (!textToAsk) setQuestion('');

    const phaseTimer1 = setTimeout(() => {
      setOpPhase((p) => (p === 'retrieving_memory' ? 'analyzing_context' : p));
    }, 650);
    const phaseTimer2 = setTimeout(() => {
      setOpPhase((p) => (p === 'analyzing_context' ? 'generating_response' : p));
    }, 1500);

    try {
      type AskResp =
        | AssistantClarificationResponse
        | {
            clarificationNeeded?: false;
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
          };

      const res = await apiRequest<AskResp>(
        `/api/clients/${effectiveClientId}/assistant`,
        {
          method: 'POST',
          body: JSON.stringify({
            question: q,
            includeComparison,
            useReflect,
            bypassDisambiguation: options?.bypassDisambiguation ?? false,
          }),
        }
      );

      clearTimeout(phaseTimer1);
      clearTimeout(phaseTimer2);

      if ('clarificationNeeded' in res && res.clarificationNeeded) {
        setClarification(res);
        setOpPhase('idle');
        return;
      }

      if (options?.targetClientId && options.targetClientId !== client?.id) {
        onSelectClient?.(options.targetClientId);
      }
      setFreshAssistantMsgId(res.message.id);
      await loadHistory();
      onMemoryActivity?.();

      if (res.hindsightStatus.retainedNewMemory) {
        if (res.hindsightStatus.retainSuccess) {
          setOpPhase('memory_saved');
          setSaveBanner('Requirements saved as an interaction and retained in Hindsight memory.');
          pushToast({ kind: 'success', title: 'Memory saved', detail: client?.name || 'Client' });
        } else {
          setOpPhase('memory_unavailable');
          const msg = `Saved locally, but Hindsight retain failed: ${res.hindsightStatus.retainError || 'Check Hindsight configuration'}`;
          setError(msg);
          pushToast({ kind: 'error', title: 'Operation failed', detail: res.hindsightStatus.retainError });
        }
      } else if (!res.hindsightStatus.recallSuccess) {
        setOpPhase('memory_unavailable');
        if (res.hindsightStatus.recallError) {
          setError(`Hindsight recall notice: ${res.hindsightStatus.recallError}`);
        }
      } else {
        setOpPhase('idle');
        pushToast({
          kind: 'info',
          title: 'Memory recalled',
          detail: `${res.message.evidence.length} memory unit(s) grounded answer`,
        });
      }
    } catch (err) {
      clearTimeout(phaseTimer1);
      clearTimeout(phaseTimer2);
      setOpPhase('operation_failed');
      const msg = err instanceof Error ? err.message : 'Assistant request failed';
      setError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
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
      onMemoryActivity?.();
      pushToast({
        kind: res.hindsightStatus.recallSuccess ? 'info' : 'warning',
        title: res.hindsightStatus.recallSuccess ? 'Memory recalled' : 'Comparison completed',
        detail: `${res.withMemory.evidence.length} Hindsight evidence unit(s)`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Memory comparison failed';
      setCompareError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setComparing(false);
    }
  };

  const handleSaveToMemory = async (content: string) => {
    if (!client) return;
    setOpPhase('saving_memory');
    try {
      await apiRequest(`/api/clients/${client.id}/assistant/save-memory`, {
        method: 'POST',
        body: JSON.stringify({ content, category: 'assistant_insight' }),
      });
      setOpPhase('memory_saved');
      setSaveBanner('Insight saved to Hindsight persistent memory.');
      onMemoryActivity?.();
      pushToast({ kind: 'success', title: 'Memory saved', detail: 'Assistant insight retained' });
    } catch (err) {
      setOpPhase('operation_failed');
      const msg = err instanceof Error ? err.message : 'Failed to save memory';
      setError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    }
  };

  if (!client) {
    return (
      <div className="cm-card p-8 text-center text-sm text-[var(--cm-text-muted)]">
        Select a client in the top bar to start a grounded conversation with Hindsight memory.
      </div>
    );
  }

  const OP_PHASE_LABELS: Record<OpPhase, string> = {
    idle: 'Ready',
    retrieving_memory: 'Retrieving memory from Hindsight...',
    analyzing_context: 'Analyzing client context & reflection...',
    generating_response: 'Generating grounded response...',
    saving_memory: 'Saving memory to Hindsight...',
    memory_saved: 'Memory saved in Hindsight',
    memory_unavailable: 'Memory unavailable — responded from verified profile',
    operation_failed: 'Operation failed',
  };

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)] break-words">
              AI Client Assistant — {client.name}
            </h1>
            <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
              Recalls client-scoped Hindsight memories, separates verified facts from assumptions, and proves memory impact side-by-side.
            </p>
          </div>

          <div className="flex items-center gap-1 cm-surface-secondary p-1 self-start md:self-auto shrink-0">
            <button
              type="button"
              onClick={() => setMode('chat')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap min-h-[34px] ${
                mode === 'chat'
                  ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] border border-[var(--cm-accent-border)]'
                  : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] border border-transparent'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>Assistant Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('compare')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap min-h-[34px] ${
                mode === 'compare'
                  ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] border border-[var(--cm-accent-border)]'
                  : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] border border-transparent'
              }`}
            >
              <GitCompare className="w-3.5 h-3.5 shrink-0" />
              <span>Before vs After Memory</span>
            </button>
          </div>
        </div>

        {onNavigate && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-[11px] font-medium text-[var(--cm-text-muted)] mr-1">
              Quick Actions:
            </span>
            <button
              type="button"
              onClick={() => onNavigate('proposals')}
              className="cm-btn-secondary px-2.5 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <Briefcase className="w-3.5 h-3.5 text-[var(--cm-accent)] shrink-0" />
              <span>Analyze / Draft Proposal</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('briefs')}
              className="cm-btn-secondary px-2.5 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileText className="w-3.5 h-3.5 text-[var(--cm-secondary-accent)] shrink-0" />
              <span>Meeting Summary</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('clients')}
              className="cm-btn-secondary px-2.5 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--cm-ai)] shrink-0" />
              <span>Client Insights</span>
            </button>
          </div>
        )}
      </div>

      {mode === 'chat' ? (
        <div key="chat-panel" className="space-y-6 cm-tab-panel">
          <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => askQuestion(q)}
                  className="cm-btn-secondary px-3 py-1.5 text-xs text-left"
                >
                  {q}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--cm-text-secondary)]">
              <label className="flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={useReflect}
                  onChange={(e) => setUseReflect(e.target.checked)}
                  className="accent-[var(--cm-accent)]"
                />
                <span>Use Hindsight Reflect</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={includeComparison}
                  onChange={(e) => setIncludeComparison(e.target.checked)}
                  className="accent-[var(--cm-accent)]"
                />
                <span>Compare vs. No-Memory Baseline</span>
              </label>
            </div>
          </div>

          {opPhase !== 'idle' && (
            <div
              className={`cm-expand-enter px-3.5 py-2.5 rounded-xl border text-xs font-mono space-y-2 ${
                opPhase === 'memory_saved'
                  ? 'bg-[var(--cm-success-soft)] border-[var(--cm-success)]/30 text-[var(--cm-success)] cm-memory-confirmed'
                  : opPhase === 'memory_unavailable' || opPhase === 'operation_failed'
                    ? 'bg-[var(--cm-warning-soft)] border-[var(--cm-warning)]/30 text-[var(--cm-warning)]'
                    : 'bg-[var(--cm-accent-soft)] border-[var(--cm-accent-border)] text-[var(--cm-accent)] cm-memory-scan'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2.5">
                  {sending && (
                    <span className="cm-thinking-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </span>
                  )}
                  <span>Pipeline State: {OP_PHASE_LABELS[opPhase]}</span>
                </span>
                <span className="text-[var(--cm-text-muted)] shrink-0">Scope: client:{client.id}</span>
              </div>
              {(sending || opPhase === 'saving_memory') && (
                <div className="cm-memory-loader" aria-hidden="true" />
              )}
            </div>
          )}

          {clarification && (
            <div className="cm-card cm-expand-enter p-4 border-[var(--cm-warning)]/45 space-y-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-[var(--cm-warning)]">
                <HelpCircle className="w-4 h-4 shrink-0" />
                <span>Client Context Clarification Needed</span>
              </div>
              <p className="text-[var(--cm-text)] leading-relaxed">{clarification.message}</p>
              <div className="flex flex-wrap gap-2">
                {clarification.candidateClients.map((cand) => (
                  <button
                    key={cand.id}
                    type="button"
                    onClick={() =>
                      askQuestion(clarification.question, {
                        targetClientId: cand.id,
                        bypassDisambiguation: true,
                      })
                    }
                    className="cm-btn-secondary px-3 py-1.5 rounded-[10px] bg-[var(--cm-accent-soft)] border border-[var(--cm-accent-border)] text-[var(--cm-accent)] font-medium"
                  >
                    {cand.id === client.id
                      ? `Keep ${cand.name}`
                      : `Switch to ${cand.name} & Ask`}
                  </button>
                ))}
              </div>
            </div>
          )}

          {error && (
            <div className="cm-expand-enter p-3.5 bg-[var(--cm-error-soft)] border border-[var(--cm-error)]/30 rounded-xl text-xs text-[var(--cm-error)] flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {saveBanner && (
            <div className="cm-expand-enter cm-memory-confirmed p-3.5 bg-[var(--cm-success-soft)] border border-[var(--cm-success)]/30 rounded-xl text-xs text-[var(--cm-success)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 cm-badge-enter" />
              <span>{saveBanner}</span>
            </div>
          )}

          <div className="cm-card-elevated p-4 sm:p-6 space-y-6 min-h-[380px]">
            {loading ? (
              <div className="space-y-4">
                <div className="cm-memory-loader" aria-label="Loading conversation history" />
                <div className="ml-auto max-w-md h-16 rounded-[12px] cm-skeleton" />
                <div className="h-32 rounded-[12px] cm-skeleton" />
              </div>
            ) : messages.length === 0 && !sending ? (
              <div className="py-12 text-center space-y-3 view-enter">
                <div className="w-10 h-10 rounded-xl mx-auto flex items-center justify-center bg-[var(--cm-ai-soft)] text-[var(--cm-ai)]">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-medium text-[var(--cm-text)]">
                    No assistant turns recorded yet for {client.name}
                  </div>
                  <p className="text-xs text-[var(--cm-text-muted)] max-w-md mx-auto leading-relaxed">
                    Ask a question below or pick a prompt above. The assistant will recall scoped Hindsight
                    memories before answering.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                {messages.map((m) => (
                  <div
                    key={m.id}
                    className={
                      m.role === 'user'
                        ? 'cm-message-enter ml-auto max-w-[94%] sm:max-w-2xl bg-[var(--cm-accent-soft)] border border-[var(--cm-accent-border)] rounded-[12px] p-4 space-y-2.5'
                        : 'cm-message-enter rounded-[12px] p-4 sm:p-5 space-y-4 border transition-colors min-w-0'
                    }
                    style={
                      m.role === 'assistant'
                        ? {
                            backgroundColor: 'var(--cm-bg-secondary)',
                            borderColor: 'color-mix(in srgb, var(--cm-ai) 32%, var(--cm-border))',
                          }
                        : undefined
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--cm-text-muted)]">
                      <span className="font-semibold flex items-center gap-2 text-[var(--cm-text)]">
                        {m.role === 'assistant' ? (
                          <span className="w-6 h-6 rounded-lg flex items-center justify-center bg-[var(--cm-ai-soft)] text-[var(--cm-ai)] shrink-0">
                            <Sparkles className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <span className="w-6 h-6 rounded-lg flex items-center justify-center bg-[var(--cm-accent)]/15 text-[var(--cm-accent)] shrink-0">
                            <User className="w-3.5 h-3.5" />
                          </span>
                        )}
                        <span className={m.role === 'assistant' ? 'text-[var(--cm-ai)]' : 'text-[var(--cm-accent)]'}>
                          {m.role === 'user' ? 'You' : 'ClientMind AI'}
                        </span>
                      </span>
                      <span className="font-mono tabular-nums text-[11px]">
                        {m.providerInfo ? `${m.providerInfo} · ` : ''}
                        {formatDateTime(m.createdAt)}
                      </span>
                    </div>

                    <div className="text-sm text-[var(--cm-text)] whitespace-pre-line leading-relaxed break-words">
                      <TypedRevealText
                        text={m.content}
                        animate={m.role === 'assistant' && m.id === freshAssistantMsgId}
                      />
                    </div>

                    {m.role === 'assistant' && (
                      <>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[var(--cm-border)] text-xs">
                          <div>
                            <div className="font-medium text-[var(--cm-success)] mb-1.5">
                              Confirmed Facts ({m.confirmedFacts.length})
                            </div>
                            {m.confirmedFacts.length === 0 ? (
                              <span className="text-[var(--cm-text-muted)]">None recalled</span>
                            ) : (
                              <ul className="space-y-1 text-[var(--cm-text-secondary)] list-disc pl-4">
                                {m.confirmedFacts.map((f, i) => (
                                  <li key={i}>{f}</li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div>
                            <div className="font-medium text-[var(--cm-warning)] mb-1.5">
                              Assumptions ({m.assumptions.length})
                            </div>
                            {m.assumptions.length === 0 ? (
                              <span className="text-[var(--cm-text-muted)]">None</span>
                            ) : (
                              <ul className="space-y-1 text-[var(--cm-text-secondary)] list-disc pl-4">
                                {m.assumptions.map((a, i) => (
                                  <li key={i}>{a}</li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div>
                            <div className="font-medium text-[var(--cm-text)] mb-1.5">
                              Missing Information ({m.missingInformation.length})
                            </div>
                            {m.missingInformation.length === 0 ? (
                              <span className="text-[var(--cm-text-muted)]">No gaps flagged</span>
                            ) : (
                              <ul className="space-y-1 text-[var(--cm-text-muted)] list-disc pl-4">
                                {m.missingInformation.map((g, i) => (
                                  <li key={i}>{g}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>

                        {m.comparisonNoMemory && (
                          <div className="pt-3 border-t border-[var(--cm-border)] text-xs">
                            <div className="font-medium text-[var(--cm-text-muted)] mb-1">
                              Without Memory (Generic Baseline Comparison)
                            </div>
                            <p className="text-[var(--cm-text-secondary)] leading-relaxed">
                              {m.comparisonNoMemory}
                            </p>
                          </div>
                        )}

                        <div className="pt-3 border-t border-[var(--cm-border)] flex flex-wrap items-center justify-between gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedEvidenceId(expandedEvidenceId === m.id ? null : m.id)
                            }
                            className="text-xs font-medium text-[var(--cm-accent)] hover:opacity-80 flex items-center gap-1.5"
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
                            className="text-xs font-medium text-[var(--cm-text-secondary)] hover:text-[var(--cm-text)] flex items-center gap-1.5"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5 text-[var(--cm-success)]" />
                            <span>Save Insight to Hindsight</span>
                          </button>
                        </div>

                        {expandedEvidenceId === m.id && (
                          <div className="cm-expand-enter pt-3 border-t border-[var(--cm-border)] space-y-2.5">
                            <div className="text-[11px] font-medium text-[var(--cm-text-muted)]">
                              Memory Retrieval Evidence ({m.evidence.length} item{m.evidence.length === 1 ? '' : 's'})
                            </div>
                            {m.evidence.length === 0 ? (
                              <p className="text-xs text-[var(--cm-text-muted)]">
                                No Hindsight memories were retrieved for this query.
                              </p>
                            ) : (
                              m.evidence.map((ev, evIdx) => {
                                const isLong = ev.text.length > 240;
                                const isExpanded = expandedEvidenceTexts.has(ev.id);
                                const shownText =
                                  isLong && !isExpanded ? `${ev.text.slice(0, 240)}…` : ev.text;
                                const scorePct =
                                  ev.score != null
                                    ? Math.max(0, Math.min(100, Math.round(ev.score * 100)))
                                    : null;
                                return (
                                  <div
                                    key={ev.id}
                                    style={{ animationDelay: `${evIdx * 45}ms` }}
                                    className="cm-card cm-list-item-enter p-3.5 text-xs space-y-2.5 min-w-0"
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
                                            <div className="flex-1 h-1.5 rounded-full bg-[var(--cm-bg-secondary)] overflow-hidden">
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
                                    <div className="space-y-1">
                                      <p className="text-[var(--cm-text)] leading-relaxed break-words">
                                        {shownText}
                                      </p>
                                      {isLong && (
                                        <button
                                          type="button"
                                          onClick={() => toggleEvidenceText(ev.id)}
                                          className="text-[11px] font-medium text-[var(--cm-accent)] hover:opacity-80 inline-flex items-center gap-1"
                                        >
                                          {isExpanded ? (
                                            <>
                                              <ChevronUp className="w-3 h-3" />
                                              <span>Show less</span>
                                            </>
                                          ) : (
                                            <>
                                              <ChevronDown className="w-3 h-3" />
                                              <span>Expand full memory</span>
                                            </>
                                          )}
                                        </button>
                                      )}
                                    </div>
                                    <div className="text-[11px] text-[var(--cm-text-secondary)]">
                                      <span className="text-[var(--cm-text-muted)]">Influence: </span>
                                      <span className="text-[var(--cm-text)]">
                                        {ev.influenceExplanation || 'Used as recalled context for this response.'}
                                      </span>
                                    </div>
                                  </div>
                                );
                              })
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))}
                {sending && (
                  <div
                    className="cm-message-enter cm-memory-scan rounded-[12px] p-4 border flex items-center gap-3 text-xs text-[var(--cm-text-secondary)]"
                    style={{
                      backgroundColor: 'var(--cm-bg-secondary)',
                      borderColor: 'color-mix(in srgb, var(--cm-ai) 38%, var(--cm-border))',
                    }}
                  >
                    <Sparkles className="w-4 h-4 text-[var(--cm-ai)] cm-ai-spin-slow shrink-0" />
                    <div className="cm-thinking-dots" aria-hidden="true">
                      <span />
                      <span />
                      <span />
                    </div>
                    <span>{OP_PHASE_LABELS[opPhase]}</span>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              askQuestion();
            }}
            className="flex flex-col sm:flex-row gap-2.5 sm:gap-3"
          >
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={`Ask anything about ${client.name}...`}
              disabled={sending}
              className="cm-input flex-1 min-w-0 px-4 py-3 text-sm"
            />
            <button
              type="submit"
              disabled={sending || !question.trim()}
              className="cm-btn-primary group px-5 py-3 text-sm disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
            >
              <Send
                className={`w-4 h-4 transition-transform duration-150 ${
                  sending ? 'cm-sync-active' : 'group-hover:translate-x-0.5 group-hover:-translate-y-0.5'
                }`}
              />
              <span>{sending ? 'Recalling...' : 'Ask'}</span>
            </button>
          </form>
        </div>
      ) : (
        <div key="compare-panel" className="space-y-6 cm-tab-panel">
          <div className="cm-card p-6 space-y-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)]">
                Before vs. After Hindsight Memory Comparison
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-1">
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
                  className="cm-btn-secondary px-3 py-1.5 text-xs text-left"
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
                className="cm-input flex-1 px-4 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={comparing || !compareQuestion.trim()}
                className="cm-btn-primary px-4 py-2.5 text-xs disabled:opacity-50 flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <GitCompare className="w-4 h-4" />
                <span>{comparing ? 'Running 2 Passes...' : 'Run Live Comparison'}</span>
              </button>
            </form>

            {compareError && (
              <div className="p-3.5 bg-[var(--cm-error-soft)] border border-[var(--cm-error)]/30 rounded-lg text-xs text-[var(--cm-error)] flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{compareError}</span>
              </div>
            )}
          </div>

          {comparing && !comparison && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 cm-expand-enter">
              <div className="h-64 cm-card p-6 space-y-4">
                <div className="text-xs text-[var(--cm-text-muted)]">
                  Executing Pass 1: Stateless baseline without client memory...
                </div>
                <div className="cm-memory-loader" />
                <div className="space-y-2 pt-2">
                  <div className="h-4 w-5/6 rounded cm-skeleton" />
                  <div className="h-4 w-4/6 rounded cm-skeleton" />
                </div>
              </div>
              <div className="h-64 cm-card cm-memory-scan border-[var(--cm-accent-border)] p-6 space-y-4">
                <div className="text-xs text-[var(--cm-ai)] flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 cm-ai-spin-slow" />
                  <span>Executing Pass 2: Recalling Hindsight memories & synthesizing grounded response...</span>
                </div>
                <div className="cm-memory-loader" />
                <div className="space-y-2 pt-2">
                  <div className="h-4 w-5/6 rounded cm-skeleton" />
                  <div className="h-4 w-2/3 rounded cm-skeleton" />
                </div>
              </div>
            </div>
          )}

          {comparison && (
            <div className="space-y-4 cm-expand-enter">
              <div
                className={`p-3.5 rounded-xl border text-xs flex flex-wrap items-center justify-between gap-2 ${
                  comparison.hindsightStatus.recallSuccess
                    ? 'bg-[var(--cm-success-soft)] border-[var(--cm-success)]/30 text-[var(--cm-success)]'
                    : 'bg-[var(--cm-warning-soft)] border-[var(--cm-warning)]/30 text-[var(--cm-warning)]'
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
                <div className="cm-card cm-card-interactive cm-stagger-1 p-5 sm:p-6 space-y-4 min-w-0">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--cm-border)]">
                    <div>
                      <div className="text-xs font-mono text-[var(--cm-warning)]">
                        MODE A · WITHOUT RETRIEVED MEMORY
                      </div>
                      <h3 className="text-base font-semibold text-[var(--cm-text)] mt-0.5">
                        Generic Stateless Answer
                      </h3>
                    </div>
                    <span className="text-xs font-mono text-[var(--cm-text-muted)]">
                      {comparison.withoutMemory.providerInfo}
                    </span>
                  </div>

                  <p className="text-sm text-[var(--cm-text-secondary)] leading-relaxed whitespace-pre-line">
                    {comparison.withoutMemory.answer}
                  </p>

                  <div className="pt-3 border-t border-[var(--cm-border)] space-y-2 text-xs">
                    <div className="font-medium text-[var(--cm-warning)]">
                      Context & Specificity Missing Without Memory
                    </div>
                    {comparison.withoutMemory.specificityPoints.length === 0 ? (
                      <p className="text-[var(--cm-text-muted)]">No gaps itemized.</p>
                    ) : (
                      <ul className="space-y-1.5 text-[var(--cm-text-secondary)] list-disc pl-4">
                        {comparison.withoutMemory.specificityPoints.map((pt, i) => (
                          <li key={i}>{pt}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                <div className="cm-card-elevated cm-card-interactive cm-stagger-2 border-[var(--cm-accent-border)] p-5 sm:p-6 space-y-4 min-w-0">
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-[var(--cm-border)]">
                    <div>
                      <div className="text-xs font-mono text-[var(--cm-accent)]">
                        MODE B · WITH HINDSIGHT MEMORY + REFLECT
                      </div>
                      <h3 className="text-base font-semibold text-[var(--cm-text)] mt-0.5">
                        Memory-Grounded Answer ({comparison.clientName})
                      </h3>
                    </div>
                    <span className="text-xs font-mono text-[var(--cm-text-muted)]">
                      {comparison.withMemory.providerInfo}
                    </span>
                  </div>

                  <p className="text-sm text-[var(--cm-text)] leading-relaxed whitespace-pre-line">
                    {comparison.withMemory.answer}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-[var(--cm-border)] text-xs">
                    <div>
                      <div className="font-medium text-[var(--cm-success)] mb-1.5">
                        Confirmed Facts ({comparison.withMemory.confirmedFacts.length})
                      </div>
                      {comparison.withMemory.confirmedFacts.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">None retrieved from Hindsight.</p>
                      ) : (
                        <ul className="space-y-1 text-[var(--cm-text-secondary)] list-disc pl-4">
                          {comparison.withMemory.confirmedFacts.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <div className="font-medium text-[var(--cm-text)] mb-1.5">
                        Remaining Missing Info ({comparison.withMemory.missingInformation.length})
                      </div>
                      {comparison.withMemory.missingInformation.length === 0 ? (
                        <p className="text-[var(--cm-text-muted)]">No critical gaps flagged.</p>
                      ) : (
                        <ul className="space-y-1 text-[var(--cm-text-secondary)] list-disc pl-4">
                          {comparison.withMemory.missingInformation.map((g, i) => (
                            <li key={i}>{g}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[var(--cm-border)] space-y-2 text-xs">
                    <div className="font-medium text-[var(--cm-accent)]">
                      Retrieved Hindsight Supporting Evidence ({comparison.withMemory.evidence.length})
                    </div>
                    {comparison.withMemory.evidence.length === 0 ? (
                      <p className="text-[var(--cm-text-muted)]">
                        Zero Hindsight memories retrieved. Answer relies strictly on verified workspace profile without fabricating memories.
                      </p>
                    ) : (
                      <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                        {comparison.withMemory.evidence.map((ev) => (
                          <div key={ev.id} className="cm-surface-secondary p-3 space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--cm-text-muted)] font-mono text-[11px]">
                              <span>
                                {ev.clientName || comparison.clientName} · {ev.sourceInteraction || ev.context || ev.documentId || ev.type}
                              </span>
                              <span className="tabular-nums">
                                {ev.score != null ? `score ${ev.score.toFixed(3)}` : ev.id}
                              </span>
                            </div>
                            <p className="text-[var(--cm-text)] leading-relaxed">{ev.text}</p>
                            <div className="pt-1 border-t border-[var(--cm-border)] text-[11px] space-y-0.5">
                              <div className="text-[var(--cm-text-muted)]">
                                Operation: <span className="font-mono text-[var(--cm-success)]">{ev.operationStatus || 'Hindsight recall'}</span>
                              </div>
                              <div className="text-[var(--cm-text-secondary)]">
                                Influence: <span className="text-[var(--cm-text)]">{ev.influenceExplanation || 'Grounded Mode B specificity.'}</span>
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

