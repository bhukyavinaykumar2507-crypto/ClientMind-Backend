import React, { useEffect, useState } from 'react';
import {
  RefreshCw,
  Search,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Filter,
} from 'lucide-react';
import type {
  ClientRecord,
  HindsightHealthStatus,
  HindsightOperationLog,
  MemoryEvidenceItem,
} from '../types';
import { apiRequest, formatDateTime } from '../lib/api';

interface MemoryExplorerViewProps {
  client: ClientRecord | null;
}

export const MemoryExplorerView: React.FC<MemoryExplorerViewProps> = ({ client }) => {
  const [health, setHealth] = useState<HindsightHealthStatus | null>(null);
  const [memories, setMemories] = useState<MemoryEvidenceItem[]>([]);
  const [operations, setOperations] = useState<HindsightOperationLog[]>([]);
  const [memoriesError, setMemoriesError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [opFilter, setOpFilter] = useState<'all' | 'retain' | 'recall' | 'reflect' | 'error'>('all');

  const [recallQuery, setRecallQuery] = useState('budget requirements design preferences outcomes');
  const [recallResults, setRecallResults] = useState<MemoryEvidenceItem[] | null>(null);
  const [recallMeta, setRecallMeta] = useState<{ blockedCount: number; error?: string } | null>(null);
  const [reflectText, setReflectText] = useState<string | null>(null);
  const [reflectFacts, setReflectFacts] = useState<MemoryEvidenceItem[]>([]);
  const [runningQuery, setRunningQuery] = useState(false);

  const loadExplorer = async () => {
    setLoading(true);
    try {
      const qs = client ? `?clientId=${encodeURIComponent(client.id)}` : '';
      const res = await apiRequest<{
        health: HindsightHealthStatus;
        memories: MemoryEvidenceItem[];
        memoriesError?: string;
        operations: HindsightOperationLog[];
      }>(`/api/memory/explorer${qs}`);
      setHealth(res.health);
      setMemories(res.memories);
      setMemoriesError(res.memoriesError || null);
      setOperations(res.operations);
    } catch (err) {
      setMemoriesError(err instanceof Error ? err.message : 'Failed to load Memory Intelligence Center');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setRecallResults(null);
    setReflectText(null);
    loadExplorer();
  }, [client?.id]);

  const handleRunRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || !recallQuery.trim()) return;
    setRunningQuery(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        memories: MemoryEvidenceItem[];
        blockedCount: number;
        error?: string;
      }>('/api/memory/recall-test', {
        method: 'POST',
        body: JSON.stringify({ clientId: client.id, query: recallQuery, budget: 'mid' }),
      });
      setRecallResults(res.memories);
      setRecallMeta({ blockedCount: res.blockedCount, error: res.error });
      await loadExplorer();
    } finally {
      setRunningQuery(false);
    }
  };

  const handleRunReflect = async () => {
    if (!client || !recallQuery.trim()) return;
    setRunningQuery(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        text: string;
        basedOnMemories: MemoryEvidenceItem[];
        error?: string;
      }>('/api/memory/reflect-test', {
        method: 'POST',
        body: JSON.stringify({ clientId: client.id, query: recallQuery, budget: 'low' }),
      });
      setReflectText(res.success ? res.text : res.error || 'Reflect failed.');
      setReflectFacts(res.basedOnMemories || []);
      await loadExplorer();
    } finally {
      setRunningQuery(false);
    }
  };

  const retainSuccessCount = operations.filter(
    (o) => o.operation === 'retain' && o.status === 'success'
  ).length;
  const recallSuccessCount = operations.filter(
    (o) => o.operation === 'recall' && o.status === 'success'
  ).length;
  const reflectSuccessCount = operations.filter(
    (o) => o.operation === 'reflect' && o.status === 'success'
  ).length;
  const failedOrBlockedCount = operations.filter((o) => o.status !== 'success').length;

  const filteredOperations = operations.filter((op) => {
    if (opFilter === 'all') return true;
    if (opFilter === 'error') return op.status !== 'success';
    return op.operation === opFilter;
  });

  // Cross-session persistence check: verify whether remote Hindsight currently returns stored units
  const remotePersistedCount = memories.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-white">
            Hindsight Memory Intelligence Center
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Live telemetry from official Hindsight retain, recall, and reflect calls, retrieval evidence, and cross-session persistence.
          </p>
        </div>
        <button
          type="button"
          onClick={loadExplorer}
          className="px-3.5 py-2 text-xs font-medium bg-[#0f172a] hover:bg-slate-800 border border-slate-800 text-slate-200 rounded-lg flex items-center gap-2 self-start whitespace-nowrap"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Verify Live Hindsight</span>
        </button>
      </div>

      {/* Operation Telemetry Strip (100% Real Logged Ops) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">Retain Ops</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-teal-400 mt-1.5">
            {retainSuccessCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Verified writes</div>
        </div>
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">Recall Ops</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-cyan-400 mt-1.5">
            {recallSuccessCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Scoped retrievals</div>
        </div>
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">Reflect Ops</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-slate-100 mt-1.5">
            {reflectSuccessCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Belief syntheses</div>
        </div>
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4">
          <div className="text-xs text-slate-400">Failed / Blocked</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-amber-400 mt-1.5">
            {failedOrBlockedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Errors or scope blocks</div>
        </div>
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-400">Remote Persistence</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-white mt-1.5">
            {health?.connected ? remotePersistedCount : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {health?.connected
              ? 'Units live in Hindsight'
              : 'Hindsight offline / unset'}
          </div>
        </div>
      </div>

      {/* Hindsight Connection Summary */}
      {health && (
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-slate-400">Hindsight Cloud Status</span>
            <div className="mt-1 flex items-center gap-1.5 font-medium">
              {health.connected ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-teal-400" />
                  <span className="text-teal-300">Connected ({health.latencyMs}ms)</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-amber-400" />
                  <span className="text-amber-300">
                    {health.configured ? 'Unreachable' : 'API Key Not Configured'}
                  </span>
                </>
              )}
            </div>
          </div>
          <div>
            <span className="text-slate-400">Memory Bank</span>
            <div className="mt-1 font-mono text-slate-200">{health.bankId}</div>
          </div>
          <div>
            <span className="text-slate-400">Client Isolation Scope</span>
            <div className="mt-1 text-slate-200 font-mono truncate">
              {client ? `client:${client.id} · all_strict` : 'Select a client'}
            </div>
          </div>
          <div>
            <span className="text-slate-400">API Version</span>
            <div className="mt-1 font-mono text-slate-200">
              {health.apiVersion || (health.error ? 'Configure Secrets' : '—')}
            </div>
          </div>
        </div>
      )}

      {/* Live Recall & Reflect Sandbox */}
      {client && (
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Live Recall & Reflect Inspector — {client.name}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Execute real Hindsight <code className="text-cyan-300">recall()</code> and{' '}
              <code className="text-cyan-300">reflect()</code> operations scoped strictly to{' '}
              <span className="font-mono text-slate-300">client:{client.id}</span>.
            </p>
          </div>

          <form onSubmit={handleRunRecall} className="flex flex-col sm:flex-row gap-3">
            <input
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              placeholder="Enter natural language memory query..."
              className="flex-1 px-3.5 py-2 text-sm bg-[#080d18] border border-slate-800 rounded-lg text-white focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={runningQuery}
              className="px-4 py-2 text-xs font-semibold text-slate-950 bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Recall Memories</span>
            </button>
            <button
              type="button"
              disabled={runningQuery}
              onClick={handleRunReflect}
              className="px-4 py-2 text-xs font-medium text-cyan-300 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 disabled:opacity-50 rounded-lg flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Run Reflect</span>
            </button>
          </form>

          {recallMeta?.error && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200">
              {recallMeta.error}
            </div>
          )}

          {recallMeta && recallMeta.blockedCount > 0 && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                Fail-closed scope guard blocked {recallMeta.blockedCount} out-of-scope item(s).
              </span>
            </div>
          )}

          {recallResults && (
            <div className="space-y-2 pt-2">
              <div className="text-xs font-medium text-slate-300">
                Recall Retrieval Evidence ({recallResults.length} unit(s))
              </div>
              {recallResults.length === 0 ? (
                <p className="text-xs text-slate-500">No matching memories found in Hindsight.</p>
              ) : (
                recallResults.map((r) => (
                  <div
                    key={r.id}
                    className="p-3.5 bg-[#090e1a] border border-slate-800 rounded-lg text-xs space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-slate-400 font-mono">
                      <span>
                        {r.type} · {r.context || 'general'} · doc: {r.documentId || '—'}
                      </span>
                      <span className="tabular-nums text-cyan-300">
                        final: {r.score?.toFixed(3) ?? '—'} · sem: {r.semanticScore?.toFixed(3) ?? '—'} · kw:{' '}
                        {r.keywordScore?.toFixed(2) ?? '—'}
                      </span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">{r.text}</p>
                    <div className="text-slate-500 font-mono">tags: {r.tags.join(', ')}</div>
                  </div>
                ))
              )}
            </div>
          )}

          {reflectText && (
            <div className="p-4 bg-[#090e1a] border border-cyan-500/25 rounded-lg space-y-2">
              <div className="text-xs font-medium text-cyan-300">Hindsight Reflect Synthesis</div>
              <p className="text-xs text-slate-200 whitespace-pre-line leading-relaxed">
                {reflectText}
              </p>
              {reflectFacts.length > 0 && (
                <div className="pt-2 border-t border-slate-800 text-xs text-slate-400">
                  Grounded on {reflectFacts.length} memory fact(s).
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Client Memory History + Live Operations Log */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-white">
              Client-Specific Memory History {client ? `(${client.name})` : ''}
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Queried directly from Hindsight Cloud — survives browser reloads and server restarts.
            </p>
          </div>
          {loading ? (
            <div className="space-y-3">
              <div className="h-16 bg-slate-900 rounded-lg" />
              <div className="h-16 bg-slate-900 rounded-lg" />
            </div>
          ) : memoriesError ? (
            <div className="p-4 bg-[#090e1a] border border-slate-800 rounded-lg text-xs text-slate-400">
              {memoriesError}
            </div>
          ) : memories.length === 0 ? (
            <p className="text-xs text-slate-500">
              No retained memory units returned from Hindsight for this client yet.
            </p>
          ) : (
            <div className="divide-y divide-slate-800/70 max-h-[480px] overflow-y-auto pr-1">
              {memories.map((m) => (
                <div key={m.id} className="py-3.5 first:pt-0 last:pb-0 space-y-1 text-xs">
                  <div className="flex items-center justify-between gap-2 text-slate-400 font-mono">
                    <span>
                      {m.type} · {m.context || 'memory'}
                    </span>
                    <span>{formatDateTime(m.mentionedAt || m.occurredAt)}</span>
                  </div>
                  <p className="text-slate-200 leading-relaxed">{m.text}</p>
                  <div className="text-slate-500 font-mono truncate">
                    doc: {m.documentId || m.id}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-[#0f172a] border border-slate-800/80 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-white">
              Hindsight Operations Audit ({filteredOperations.length})
            </h2>
            <div className="flex items-center gap-1 p-1 bg-[#080d18] border border-slate-800 rounded-lg">
              <Filter className="w-3 h-3 text-slate-500 ml-1.5 mr-1" />
              {(['all', 'retain', 'recall', 'reflect', 'error'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setOpFilter(tab)}
                  className={`px-2 py-1 text-xs rounded transition-colors capitalize ${
                    opFilter === tab
                      ? 'bg-slate-800 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          {filteredOperations.length === 0 ? (
            <p className="text-xs text-slate-500">No matching operations logged.</p>
          ) : (
            <div className="divide-y divide-slate-800/70 max-h-[480px] overflow-y-auto pr-1">
              {filteredOperations.map((op) => (
                <div key={op.id} className="py-3 first:pt-0 last:pb-0 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-medium text-slate-200">
                      {op.operation.toUpperCase()} · {op.bankId}
                    </span>
                    <span
                      className={`font-mono tabular-nums ${
                        op.status === 'success'
                          ? 'text-teal-400'
                          : op.status === 'blocked'
                            ? 'text-amber-400'
                            : 'text-red-400'
                      }`}
                    >
                      {op.status} · {op.resultCount} item(s) · {op.durationMs}ms
                    </span>
                  </div>
                  <div className="text-slate-400 truncate">
                    {op.queryPreview || op.documentId || 'Health check'}
                  </div>
                  {op.errorMessage && <div className="text-red-400">{op.errorMessage}</div>}
                  <div className="text-slate-500 font-mono">{formatDateTime(op.createdAt)}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
