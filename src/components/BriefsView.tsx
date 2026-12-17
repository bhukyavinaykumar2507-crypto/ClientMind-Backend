import React, { useEffect, useState } from 'react';
import { FileText, AlertCircle, Eye } from 'lucide-react';
import type { ClientRecord, MeetingBriefRecord } from '../types';
import { apiRequest, formatDateTime } from '../lib/api';

interface BriefsViewProps {
  client: ClientRecord | null;
}

export const BriefsView: React.FC<BriefsViewProps> = ({ client }) => {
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
    } catch {
      setBriefs([]);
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
      if (res.hindsightError) {
        setError(
          `Generated using client profile only (Hindsight notice: ${res.hindsightError})`
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate meeting brief');
    } finally {
      setGenerating(false);
    }
  };

  if (!client) {
    return (
      <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-8 text-center text-sm text-slate-400">
        Select a client in the top bar to open the AI Meeting Copilot workspace.
      </div>
    );
  }

  const activeBrief = briefs.find((b) => b.id === selectedBriefId) || briefs[0] || null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            AI Meeting Copilot — {client.name}
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Prepares an evidence-backed meeting agenda using Hindsight recall: decisions, commitments, budget, objections, suggested questions, and gaps.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {briefs.length > 1 && (
            <select
              value={activeBrief?.id || ''}
              onChange={(e) => setSelectedBriefId(e.target.value)}
              className="px-3 py-2 text-xs bg-[#0f172a] border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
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
            className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <FileText className="w-4 h-4" />
            <span>{generating ? 'Preparing Copilot Brief...' : 'Generate Meeting Brief'}</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3.5 bg-amber-500/10 border border-amber-500/30 rounded-xl text-xs text-amber-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="h-64 bg-[#0f172a] border border-slate-800 rounded-xl p-6 text-xs text-slate-500">
          Loading saved meeting preparation briefs...
        </div>
      ) : !activeBrief ? (
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-10 text-center space-y-3">
          <div className="text-sm font-medium text-slate-200">
            No meeting brief prepared for {client.name} yet
          </div>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Click "Generate Meeting Brief" to recall Hindsight memories and assemble a complete
            pre-meeting preparation workspace.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-base font-semibold text-white">Pre-Meeting Copilot Brief</h2>
                <div className="text-xs text-slate-400 mt-0.5 font-mono tabular-nums">
                  Prepared {formatDateTime(activeBrief.createdAt)} · {activeBrief.evidence.length} recalled Hindsight memory item(s)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowRawEvidence((v) => !v)}
                className="text-xs font-medium text-cyan-400 hover:text-cyan-300 flex items-center gap-1.5"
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
              <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-2 text-xs">
                <div className="font-medium text-cyan-300">
                  Raw Hindsight Memory Units Used for This Brief
                </div>
                {activeBrief.evidence.length === 0 ? (
                  <p className="text-slate-500">
                    Zero Hindsight memories were retrieved; brief reflects saved client profile only.
                  </p>
                ) : (
                  activeBrief.evidence.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-2.5 bg-[#0f172a] border border-slate-800 rounded-lg space-y-1"
                    >
                      <div className="flex justify-between font-mono text-slate-400">
                        <span>
                          {ev.type} · {ev.context || 'memory'}
                        </span>
                        <span>{ev.score != null ? `score ${ev.score.toFixed(3)}` : ev.id}</span>
                      </div>
                      <p className="text-slate-200">{ev.text}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
                <h3 className="text-xs font-semibold text-cyan-300">Client Summary</h3>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {activeBrief.brief.clientBackground}
                </p>
              </div>
              <div className="p-4 bg-[#080d18] border border-slate-800 rounded-xl space-y-1.5">
                <h3 className="text-xs font-semibold text-teal-300">Budget Context</h3>
                <p className="text-sm font-mono tabular-nums text-white leading-relaxed">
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
              <div className="pt-4 border-t border-slate-800 space-y-3">
                <h3 className="text-xs font-semibold text-teal-400">
                  Supporting Memory Evidence
                </h3>
                <div className="space-y-2">
                  {activeBrief.brief.statementEvidence.map((ev, i) => (
                    <div
                      key={i}
                      className="p-3 bg-[#080d18] border border-slate-800 rounded-lg text-xs space-y-1"
                    >
                      <div className="font-medium text-slate-200">{ev.statement}</div>
                      <div className="text-slate-400">Evidence: {ev.supportingMemoryText}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-4 border-t border-slate-800">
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
    <h3 className="text-xs font-semibold text-slate-300">{title}</h3>
    {items.length === 0 ? (
      <p className="text-slate-500">None recorded in memory</p>
    ) : (
      <ul className="space-y-1.5 text-slate-300 list-disc pl-4">
        {items.map((item, idx) => (
          <li key={idx} className="leading-relaxed">
            {item}
          </li>
        ))}
      </ul>
    )}
  </div>
);

