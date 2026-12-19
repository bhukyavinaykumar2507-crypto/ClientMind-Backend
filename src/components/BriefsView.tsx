import React, { useEffect, useState } from 'react';
import { FileText, AlertCircle, Eye } from 'lucide-react';
import type { ClientRecord, MeetingBriefRecord } from '../types';
import { apiRequest, formatDateTime } from '../lib/api';
import { useToast } from '../lib/toast';

interface BriefsViewProps {
  client: ClientRecord | null;
  onMemoryActivity?: () => void;
}

export const BriefsView: React.FC<BriefsViewProps> = ({ client, onMemoryActivity }) => {
  const { pushToast } = useToast();
  const [briefs, setBriefs] = useState<MeetingBriefRecord[]>([]);
  const [selectedBriefId, setSelectedBriefId] = useState<string>('');
  const [showRawEvidence, setShowRawEvidence] = useState(false);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadBriefs = async () => {
    if (!client) {
      setBriefs([]);
      setSelectedBriefId('');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ briefs: MeetingBriefRecord[] }>(
        `/api/clients/${client.id}/briefs`
      );
      setBriefs(res.briefs);
      if (res.briefs.length > 0) {
        setSelectedBriefId((prev) =>
          res.briefs.some((b) => b.id === prev) ? prev : res.briefs[0].id
        );
      } else {
        setSelectedBriefId('');
      }
    } catch (err) {
      setBriefs([]);
      setError(err instanceof Error ? err.message : 'Failed to load meeting briefs');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setError(null);
    setShowRawEvidence(false);
    loadBriefs();
  }, [client?.id]);

  const handleGenerate = async () => {
    if (!client) return;
    setGenerating(true);
    setError(null);
    try {
      const res = await apiRequest<{
        briefRecord: MeetingBriefRecord;
        hindsightError?: string;
      }>(`/api/clients/${client.id}/briefs`, { method: 'POST' });
      await loadBriefs();
      setSelectedBriefId(res.briefRecord.id);
      onMemoryActivity?.();
      if (res.hindsightError) {
        setError(
          `Generated using client profile only (Hindsight notice: ${res.hindsightError})`
        );
        pushToast({ kind: 'warning', title: 'Meeting brief ready (profile fallback)', detail: res.hindsightError });
      } else {
        pushToast({ kind: 'success', title: 'Memory recalled', detail: `Meeting brief ready for ${client.name}` });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate meeting brief';
      setError(msg);
      pushToast({ kind: 'error', title: 'Operation failed', detail: msg });
    } finally {
      setGenerating(false);
    }
  };

  if (!client) {
    return (
      <div className="cm-card p-8 text-center text-sm text-[var(--cm-text-muted)]">
        Select a client in the top bar to open the AI Meeting Copilot workspace.
      </div>
    );
  }

  const activeBrief = briefs.find((b) => b.id === selectedBriefId) || briefs[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            AI Meeting Copilot — {client.name}
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            Prepares an evidence-backed meeting agenda using Hindsight recall: decisions, commitments, budget, objections, suggested questions, and gaps.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {briefs.length > 1 && (
            <select
              value={activeBrief?.id || ''}
              onChange={(e) => setSelectedBriefId(e.target.value)}
              className="cm-input px-3 py-2 text-xs font-mono"
            >
              {briefs.map((b, idx) => (
                <option key={b.id} value={b.id}>
                  Brief #{briefs.length - idx} · {formatDateTime(b.createdAt)}
                </option>
              ))}
            </select>
          )}
          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="cm-btn-primary px-4 py-2 text-xs disabled:opacity-50 flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            <span>{generating ? 'Preparing Copilot Brief...' : 'Generate Meeting Brief'}</span>
          </button>
        </div>
      </div>

      {generating && (
        <div className="cm-memory-loader" aria-label="Recalling memories and assembling brief" />
      )}

      {error && (
        <div className="cm-expand-enter p-3.5 bg-[var(--cm-warning-soft)] border border-[var(--cm-warning)]/30 rounded-xl text-xs text-[var(--cm-warning)] flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="cm-card p-6 space-y-5">
          <div className="cm-memory-loader" />
          <div className="h-6 w-56 rounded-lg cm-skeleton" />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 h-24 rounded-xl cm-skeleton" />
            <div className="h-24 rounded-xl cm-skeleton" />
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="h-20 rounded-xl cm-skeleton" />
            <div className="h-20 rounded-xl cm-skeleton" />
          </div>
        </div>
      ) : !activeBrief ? (
        <div className="cm-card p-10 text-center space-y-3 cm-tab-panel">
          <div className="text-sm font-medium text-[var(--cm-text)]">
            No meeting brief prepared for {client.name} yet
          </div>
          <p className="text-xs text-[var(--cm-text-muted)] max-w-md mx-auto">
            Click "Generate Meeting Brief" to recall Hindsight memories and assemble a complete
            pre-meeting preparation workspace.
          </p>
        </div>
      ) : (
        <div key={activeBrief.id} className="space-y-6 cm-tab-panel">
          <div className={`cm-card cm-card-interactive p-6 space-y-6 ${generating ? 'cm-memory-scan' : ''}`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--cm-border)] pb-4">
              <div>
                <h2 className="text-base font-semibold text-[var(--cm-text)]">
                  Pre-Meeting Copilot Brief
                </h2>
                <div className="text-xs text-[var(--cm-text-muted)] mt-0.5 font-mono tabular-nums">
                  Prepared {formatDateTime(activeBrief.createdAt)} · {activeBrief.evidence.length} recalled Hindsight memory item(s)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRawEvidence((v) => !v)}
                className="text-xs font-medium text-[var(--cm-accent)] hover:opacity-80 flex items-center gap-1.5"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>
                  {showRawEvidence
                    ? 'Hide Raw Recalled Memories'
                    : `Inspect Recalled Memories (${activeBrief.evidence.length})`}
                </span>
              </button>
            </div>

            {showRawEvidence && (
              <div className="cm-surface-secondary cm-expand-enter p-4 space-y-2 text-xs">
                <div className="font-medium text-[var(--cm-accent)]">
                  Raw Hindsight Memory Units Used for This Brief
                </div>
                {activeBrief.evidence.length === 0 ? (
                  <p className="text-[var(--cm-text-muted)]">
                    Zero Hindsight memories were retrieved; brief reflects saved client profile only.
                  </p>
                ) : (
                  activeBrief.evidence.map((ev, idx) => (
                    <div
                      key={ev.id}
                      className="cm-card cm-list-item-enter p-2.5 space-y-1"
                      style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                    >
                      <div className="flex justify-between font-mono text-[var(--cm-text-muted)]">
                        <span>
                          {ev.type} · {ev.context || 'memory'}
                        </span>
                        <span>{ev.score != null ? `score ${ev.score.toFixed(3)}` : ev.id}</span>
                      </div>
                      <p className="text-[var(--cm-text)]">{ev.text}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 cm-surface-secondary p-4 space-y-1.5">
                <h3 className="text-xs font-semibold text-[var(--cm-accent)]">Client Summary</h3>
                <p className="text-sm text-[var(--cm-text)] leading-relaxed">
                  {activeBrief.brief.clientBackground}
                </p>
              </div>
              <div className="cm-surface-secondary p-4 space-y-1.5">
                <h3 className="text-xs font-semibold text-[var(--cm-secondary-accent)]">
                  Budget Context
                </h3>
                <p className="text-sm font-mono tabular-nums text-[var(--cm-text)] leading-relaxed">
                  {activeBrief.brief.budget}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <BriefList title="Previous Decisions" items={activeBrief.brief.previousDecisions} />
              <BriefList
                title="Pending Commitments"
                items={activeBrief.brief.outstandingCommitments}
              />
              <BriefList
                title="Important Objections"
                items={activeBrief.brief.previousObjections}
              />
              <BriefList
                title="Suggested Questions"
                items={activeBrief.brief.recommendedQuestions}
              />
              <BriefList
                title="Recommended Next Steps"
                items={activeBrief.brief.suggestedNextActions}
              />
              <BriefList title="Potential Risks" items={activeBrief.brief.potentialRisks} />
              <BriefList title="Business Goals" items={activeBrief.brief.businessGoals} />
              <BriefList title="Key Requirements" items={activeBrief.brief.requirements} />
            </div>

            {activeBrief.brief.statementEvidence.length > 0 && (
              <div className="pt-4 border-t border-[var(--cm-border)] space-y-3">
                <h3 className="text-xs font-semibold text-[var(--cm-success)]">
                  Supporting Memory Evidence
                </h3>
                <div className="space-y-2">
                  {activeBrief.brief.statementEvidence.map((ev, i) => (
                    <div key={i} className="cm-surface-secondary p-3 text-xs space-y-1">
                      <div className="font-medium text-[var(--cm-text)]">{ev.statement}</div>
                      <div className="text-[var(--cm-text-secondary)]">
                        Evidence: {ev.supportingMemoryText}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-[var(--cm-border)]">
              <BriefList
                title="Missing Information / Gaps to Clarify"
                items={activeBrief.brief.missingInformation}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const BriefList: React.FC<{ title: string; items: string[] }> = ({ title, items }) => (
  <div className="space-y-2">
    <h3 className="text-xs font-semibold text-[var(--cm-text)]">{title}</h3>
    {items.length === 0 ? (
      <p className="text-[var(--cm-text-muted)]">None recorded in memory</p>
    ) : (
      <ul className="space-y-1.5 text-[var(--cm-text-secondary)] list-disc pl-4">
        {items.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {item}
          </li>
        ))}
      </ul>
    )}
  </div>
);

