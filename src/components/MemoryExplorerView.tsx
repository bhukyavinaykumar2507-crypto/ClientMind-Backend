import React, { useEffect, useRef, useState } from 'react';
import {
  RefreshCw,
  Search,
  Sparkles,
  ShieldAlert,
  CheckCircle2,
  AlertCircle,
  Filter,
  ChevronLeft,
  ChevronRight,
  GitMerge,
  Plus,
  Edit3,
  Trash2,
  Clock,
  Check,
  Archive,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  ClientRecord,
  HindsightHealthStatus,
  HindsightOperationLog,
  MemoryConflictItem,
  MemoryEvidenceItem,
  MemoryFreshnessStatus,
  MemoryProvenanceSource,
  MemoryRecordItem,
} from '../types';
import { apiRequest, formatDateTime, formatShortDate } from '../lib/api';
import { useToast } from '../lib/toast';

interface MemoryExplorerViewProps {
  client: ClientRecord | null;
  onMemoryActivity?: () => void;
}

interface LifecycleSummary {
  total: number;
  current: number;
  historical: number;
  temporary: number;
  expired: number;
  outdated: number;
  unverified: number;
  unresolvedConflicts: number;
}

const PAGE_LIMIT = 20;

const SOURCE_OPTIONS: Array<{ value: MemoryProvenanceSource; label: string }> = [
  { value: 'conversation', label: 'Conversation' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'user_note', label: 'User Note' },
  { value: 'imported_document', label: 'Imported Document' },
  { value: 'outcome', label: 'Outcome' },
  { value: 'profile', label: 'Profile' },
];

const FRESHNESS_LABELS: Record<MemoryFreshnessStatus, { label: string; color: string }> = {
  current: { label: 'Current', color: 'var(--cm-success)' },
  temporary: { label: 'Temporary (TTL)', color: 'var(--cm-secondary-accent)' },
  historical: { label: 'Historical', color: 'var(--cm-text-muted)' },
  expired: { label: 'Expired', color: 'var(--cm-warning)' },
  outdated: { label: 'Outdated', color: 'var(--cm-text-muted)' },
  unverified: { label: 'Conflict / Unverified', color: 'var(--cm-error)' },
};

export const MemoryExplorerView: React.FC<MemoryExplorerViewProps> = ({
  client,
  onMemoryActivity,
}) => {
  const { pushToast } = useToast();

  const [health, setHealth] = useState<HindsightHealthStatus | null>(null);
  const [memories, setMemories] = useState<MemoryEvidenceItem[]>([]);
  const [totalMemories, setTotalMemories] = useState(0);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);

  const [operations, setOperations] = useState<HindsightOperationLog[]>([]);
  const [memoriesError, setMemoriesError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [opFilter, setOpFilter] = useState<
    'all' | 'retain' | 'recall' | 'reflect' | 'error' | 'skipped'
  >('all');

  // Lifecycle (Provenance, Expiry & Contradiction Resolution)
  const [lifecycleRecords, setLifecycleRecords] = useState<MemoryRecordItem[]>([]);
  const [conflicts, setConflicts] = useState<MemoryConflictItem[]>([]);
  const [lifecycleSummary, setLifecycleSummary] = useState<LifecycleSummary | null>(null);
  const [lifecycleLoading, setLifecycleLoading] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [freshnessFilter, setFreshnessFilter] = useState<string>('all');
  const [lifecycleSearch, setLifecycleSearch] = useState('');

  // Add provenance fact form
  const [showAddFact, setShowAddFact] = useState(false);
  const [newFactKey, setNewFactKey] = useState('budget');
  const [newFactValue, setNewFactValue] = useState('');
  const [newFactSourceType, setNewFactSourceType] = useState<MemoryProvenanceSource>('user_note');
  const [newFactSourceLabel, setNewFactSourceLabel] = useState('');
  const [newFactFreshness, setNewFactFreshness] = useState<'current' | 'temporary' | 'historical'>(
    'current'
  );
  const [newFactTtlDays, setNewFactTtlDays] = useState('');
  const [savingFact, setSavingFact] = useState(false);

  // Edit/Correct record inline state
  const [editingRecordId, setEditingRecordId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editFreshness, setEditFreshness] = useState<MemoryFreshnessStatus>('current');
  const [editNote, setEditNote] = useState('');

  // Conflict custom merge input
  const [mergingConflictId, setMergingConflictId] = useState<string | null>(null);
  const [mergeCustomValue, setMergeCustomValue] = useState('');
  const [mergeNote, setMergeNote] = useState('');
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);

  // Client-side filter over Stored Memories & view mode
  const [historyFilter, setHistoryFilter] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState<string>('all');

  const [recallQuery, setRecallQuery] = useState('budget requirements design preferences outcomes');
  const [recallResults, setRecallResults] = useState<MemoryEvidenceItem[] | null>(null);
  const [recallMeta, setRecallMeta] = useState<{ blockedCount: number; error?: string } | null>(
    null
  );
  const [reflectText, setReflectText] = useState<string | null>(null);
  const [reflectFacts, setReflectFacts] = useState<MemoryEvidenceItem[]>([]);
  const [runningQuery, setRunningQuery] = useState(false);
  const [newlyConfirmedFactId, setNewlyConfirmedFactId] = useState<string | null>(null);
  const [expandedFactIds, setExpandedFactIds] = useState<Set<string>>(() => new Set());
  const [expandedUnitIds, setExpandedUnitIds] = useState<Set<string>>(() => new Set());
  const [expandedOpIds, setExpandedOpIds] = useState<Set<string>>(() => new Set());
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggleIdInSet = (
    setter: React.Dispatch<React.SetStateAction<Set<string>>>,
    id: string
  ) => {
    setter((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    };
  }, []);

  const flashConfirmedFact = (id: string) => {
    setNewlyConfirmedFactId(id);
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    confirmTimerRef.current = setTimeout(() => {
      setNewlyConfirmedFactId(null);
    }, 2400);
  };

  const loadLifecycle = async () => {
    if (!client) {
      setLifecycleRecords([]);
      setConflicts([]);
      setLifecycleSummary(null);
      return;
    }
    setLifecycleLoading(true);
    try {
      const res = await apiRequest<{
        records: MemoryRecordItem[];
        conflicts: MemoryConflictItem[];
        summary: LifecycleSummary;
      }>(`/api/clients/${client.id}/memory-lifecycle`);
      setLifecycleRecords(res.records);
      setConflicts(res.conflicts);
      setLifecycleSummary(res.summary);
    } catch (err) {
      setLifecycleRecords([]);
      setConflicts([]);
      const msg = err instanceof Error ? err.message : 'Failed to load memory lifecycle records';
      setMemoriesError((prev) => prev || msg);
      pushToast({ kind: 'error', title: 'Lifecycle sync issue', detail: msg });
    } finally {
      setLifecycleLoading(false);
    }
  };

  const loadExplorer = async (nextOffset = offset) => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_LIMIT),
        offset: String(nextOffset),
      });
      if (client) params.set('clientId', client.id);
      const res = await apiRequest<{
        health: HindsightHealthStatus;
        memories: MemoryEvidenceItem[];
        totalMemories?: number;
        pagination?: { limit: number; offset: number; total: number; hasMore: boolean };
        memoriesError?: string;
        operations: HindsightOperationLog[];
      }>(`/api/memory/explorer?${params.toString()}`);

      setHealth(res.health);
      setMemories(res.memories);
      setTotalMemories(res.pagination?.total ?? res.totalMemories ?? res.memories.length);
      setHasMore(Boolean(res.pagination?.hasMore));
      setMemoriesError(res.memoriesError || null);
      setOperations(res.operations);
    } catch (err) {
      setMemoriesError(
        err instanceof Error ? err.message : 'Failed to load Memory Intelligence Center'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setRecallResults(null);
    setReflectText(null);
    setOffset(0);
    setHistoryFilter('');
    setHistoryTypeFilter('all');
    setEditingRecordId(null);
    setMergingConflictId(null);
    loadExplorer(0);
    loadLifecycle();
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
      await loadExplorer(offset);
      onMemoryActivity?.();
      pushToast({
        kind: res.success ? 'info' : 'warning',
        title: res.success ? 'Memory recalled' : 'Recall returned notice',
        detail: res.success ? `${res.memories.length} scoped unit(s) retrieved` : res.error,
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Operation failed',
        detail: err instanceof Error ? err.message : 'Recall failed',
      });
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
      await loadExplorer(offset);
      onMemoryActivity?.();
      pushToast({
        kind: res.success ? 'info' : 'error',
        title: res.success ? 'Reflection completed' : 'Operation failed',
        detail: res.success ? `AI reflection generated for ${client.name}` : res.error,
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Operation failed',
        detail: err instanceof Error ? err.message : 'Reflect failed',
      });
    } finally {
      setRunningQuery(false);
    }
  };

  const handleCreateFact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client || !newFactValue.trim()) return;
    setSavingFact(true);
    try {
      const ttl =
        newFactFreshness === 'temporary' && newFactTtlDays.trim()
          ? Number(newFactTtlDays.trim())
          : null;
      const res = await apiRequest<{
        record: MemoryRecordItem;
        conflictDetected: MemoryConflictItem | null;
        hindsight: { success: boolean; error?: string };
      }>(`/api/clients/${client.id}/memory-lifecycle`, {
        method: 'POST',
        body: JSON.stringify({
          factKey: newFactKey.trim() || 'note',
          factValue: newFactValue.trim(),
          category: newFactKey.trim() || 'general',
          sourceType: newFactSourceType,
          sourceLabel: newFactSourceLabel.trim() || undefined,
          freshnessStatus: newFactFreshness,
          ttlDays: ttl && !Number.isNaN(ttl) ? ttl : null,
        }),
      });
      setNewFactValue('');
      setNewFactSourceLabel('');
      setNewFactTtlDays('');
      setShowAddFact(false);
      await Promise.all([loadLifecycle(), loadExplorer(offset)]);
      onMemoryActivity?.();
      if (res.conflictDetected) {
        pushToast({
          kind: 'warning',
          title: 'Memory contradiction detected',
          detail: `Earlier "${res.conflictDetected.olderValue}" conflicts with "${res.conflictDetected.newerValue}". Review below.`,
        });
      } else {
        if (res.hindsight.success) {
          flashConfirmedFact(res.record.id);
        }
        pushToast({
          kind: res.hindsight.success ? 'success' : 'warning',
          title: res.hindsight.success ? 'Memory saved' : 'Saved locally (Hindsight notice)',
          detail: `${res.record.factKey}: ${res.record.factValue}`,
        });
      }
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Operation failed',
        detail: err instanceof Error ? err.message : 'Unable to add memory fact',
      });
    } finally {
      setSavingFact(false);
    }
  };

  const handlePatchRecord = async (
    recordId: string,
    patch: {
      factValue?: string;
      freshnessStatus?: MemoryFreshnessStatus;
      verifiedByHuman?: boolean;
      confidenceNote?: string;
    },
    successLabel: string
  ) => {
    if (!client) return;
    setBusyRecordId(recordId);
    try {
      await apiRequest(`/api/clients/${client.id}/memory-lifecycle/${recordId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setEditingRecordId(null);
      await Promise.all([loadLifecycle(), loadExplorer(offset)]);
      onMemoryActivity?.();
      flashConfirmedFact(recordId);
      pushToast({ kind: 'success', title: successLabel });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Operation failed',
        detail: err instanceof Error ? err.message : 'Update failed',
      });
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!client) return;
    setBusyRecordId(recordId);
    try {
      await apiRequest(`/api/clients/${client.id}/memory-lifecycle/${recordId}`, {
        method: 'DELETE',
      });
      await Promise.all([loadLifecycle(), loadExplorer(offset)]);
      onMemoryActivity?.();
      pushToast({ kind: 'info', title: 'Memory deleted', detail: 'Removed from ledger and Hindsight' });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Operation failed',
        detail: err instanceof Error ? err.message : 'Delete failed',
      });
    } finally {
      setBusyRecordId(null);
    }
  };

  const handleResolveConflict = async (
    conflictId: string,
    resolution: 'kept_newer' | 'kept_older' | 'merged_custom' | 'dismissed',
    customValue?: string,
    resolutionNote?: string
  ) => {
    if (!client) return;
    setBusyRecordId(conflictId);
    try {
      await apiRequest(`/api/clients/${client.id}/memory-conflicts/${conflictId}/resolve`, {
        method: 'POST',
        body: JSON.stringify({ resolution, customValue, resolutionNote }),
      });
      setMergingConflictId(null);
      setMergeCustomValue('');
      setMergeNote('');
      await Promise.all([loadLifecycle(), loadExplorer(offset)]);
      onMemoryActivity?.();
      pushToast({ kind: 'success', title: 'Conflict resolved', detail: 'Memory ledger and Hindsight updated' });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: 'Operation failed',
        detail: err instanceof Error ? err.message : 'Conflict resolution failed',
      });
    } finally {
      setBusyRecordId(null);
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
  const failedOrBlockedCount = operations.filter(
    (o) => o.status === 'error' || o.status === 'blocked'
  ).length;

  const filteredOperations = operations.filter((op) => {
    if (opFilter === 'all') return true;
    if (opFilter === 'error') return op.status === 'error' || op.status === 'blocked';
    if (opFilter === 'skipped') return op.status === 'skipped';
    return op.operation === opFilter;
  });

  const memoryTypes = Array.from(new Set(memories.map((m) => m.type).filter(Boolean)));
  const filteredMemories = memories.filter((m) => {
    const matchesType = historyTypeFilter === 'all' || m.type === historyTypeFilter;
    const q = historyFilter.trim().toLowerCase();
    const matchesText =
      !q ||
      m.text.toLowerCase().includes(q) ||
      (m.context || '').toLowerCase().includes(q) ||
      (m.documentId || '').toLowerCase().includes(q);
    return matchesType && matchesText;
  });

  const filteredLifecycle = lifecycleRecords.filter((rec) => {
    const matchesSource = sourceFilter === 'all' || rec.sourceType === sourceFilter;
    const matchesFresh = freshnessFilter === 'all' || rec.freshnessStatus === freshnessFilter;
    const q = lifecycleSearch.trim().toLowerCase();
    const matchesText =
      !q ||
      rec.factKey.toLowerCase().includes(q) ||
      rec.factValue.toLowerCase().includes(q) ||
      rec.sourceLabel.toLowerCase().includes(q);
    return matchesSource && matchesFresh && matchesText;
  });

  const unresolvedConflicts = conflicts.filter((c) => c.status === 'unresolved');
  const resolvedConflicts = conflicts.filter((c) => c.status !== 'unresolved');

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--cm-text)]">
            Hindsight Memory Explorer
          </h1>
          <p className="text-sm text-[var(--cm-text-secondary)] mt-1">
            Inspect memory provenance, freshness, contradictions, human review controls, scoped recall, and AI reflections.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            loadExplorer(offset);
            loadLifecycle();
          }}
          className="cm-btn-secondary px-3.5 py-2 text-xs flex items-center gap-2 self-start whitespace-nowrap"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${loading || lifecycleLoading ? 'cm-ai-spin-slow' : ''}`}
          />
          <span>Verify Live Hindsight</span>
        </button>
      </div>

      {(loading || lifecycleLoading || runningQuery) && (
        <div className="cm-memory-loader" aria-label="Loading Hindsight memory operations" />
      )}

      {/* Operation Telemetry Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="cm-card cm-card-interactive cm-stagger-1 p-4">
          <div className="text-xs text-[var(--cm-text-muted)]">Retain Ops</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-accent)] mt-1.5">
            {retainSuccessCount}
          </div>
          <div className="text-xs text-[var(--cm-text-muted)] mt-1">Verified writes</div>
        </div>
        <div className="cm-card cm-card-interactive cm-stagger-2 p-4">
          <div className="text-xs text-[var(--cm-text-muted)]">Recall Ops</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-secondary-accent)] mt-1.5">
            {recallSuccessCount}
          </div>
          <div className="text-xs text-[var(--cm-text-muted)] mt-1">Scoped retrievals</div>
        </div>
        <div className="cm-card cm-card-interactive cm-stagger-3 p-4">
          <div className="text-xs text-[var(--cm-text-muted)]">Reflect Ops</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-ai)] mt-1.5">
            {reflectSuccessCount}
          </div>
          <div className="text-xs text-[var(--cm-text-muted)] mt-1">AI syntheses</div>
        </div>
        <div className="cm-card cm-card-interactive cm-stagger-4 p-4">
          <div className="text-xs text-[var(--cm-text-muted)]">Open Contradictions</div>
          <div
            className="text-2xl font-mono tabular-nums font-semibold mt-1.5"
            style={{
              color: unresolvedConflicts.length > 0 ? 'var(--cm-error)' : 'var(--cm-success)',
            }}
          >
            {unresolvedConflicts.length}
          </div>
          <div className="text-xs text-[var(--cm-text-muted)] mt-1">
            {failedOrBlockedCount} Hindsight alert(s)
          </div>
        </div>
        <div className="cm-card cm-card-interactive cm-stagger-5 p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-[var(--cm-text-muted)]">Stored Units</div>
          <div className="text-2xl font-mono tabular-nums font-semibold text-[var(--cm-text)] mt-1.5">
            {health?.connected ? totalMemories : '—'}
          </div>
          <div className="text-xs text-[var(--cm-text-muted)] mt-1">
            {health?.connected ? 'Remote Hindsight count' : 'Hindsight offline / unset'}
          </div>
        </div>
      </div>

      {/* Connection Bar */}
      {health && (
        <div className="cm-card p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <span className="text-[var(--cm-text-muted)]">Hindsight Cloud Status</span>
            <div className="mt-1 flex items-center gap-1.5 font-medium">
              {health.connected ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-[var(--cm-success)]" />
                  <span className="text-[var(--cm-success)]">Connected ({health.latencyMs}ms)</span>
                </>
              ) : (
                <>
                  <AlertCircle className="w-4 h-4 text-[var(--cm-warning)]" />
                  <span className="text-[var(--cm-warning)]">
                    {health.configured ? 'Unreachable' : 'API Key Not Configured'}
                  </span>
                </>
              )}
            </div>
          </div>
          <div>
            <span className="text-[var(--cm-text-muted)]">Memory Bank</span>
            <div className="mt-1 font-mono text-[var(--cm-text)]">{health.bankId}</div>
          </div>
          <div>
            <span className="text-[var(--cm-text-muted)]">Client Isolation Scope</span>
            <div className="mt-1 text-[var(--cm-text)] font-mono truncate">
              {client ? `client:${client.id} · all_strict` : 'Select a client'}
            </div>
          </div>
          <div>
            <span className="text-[var(--cm-text-muted)]">API Version</span>
            <div className="mt-1 font-mono text-[var(--cm-text)]">
              {health.apiVersion || (health.error ? 'Configure Secrets' : '—')}
            </div>
          </div>
        </div>
      )}

      {/* Contradictions & Human Review Panel */}
      {client && (unresolvedConflicts.length > 0 || resolvedConflicts.length > 0) && (
        <div className="cm-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)] flex items-center gap-2">
                <GitMerge className="w-4 h-4 text-[var(--cm-warning)]" />
                <span>
                  Contradictions & Human Review ({unresolvedConflicts.length} unresolved)
                </span>
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Conflicting client facts are preserved side-by-side without silently overwriting history until a human confirms, merges, or dismisses.
              </p>
            </div>
          </div>

          {unresolvedConflicts.length === 0 ? (
            <div className="cm-surface-secondary p-4 text-xs text-[var(--cm-success)] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>All detected contradictions for {client.name} have been reviewed and resolved.</span>
            </div>
          ) : (
            <div className="space-y-3">
              {unresolvedConflicts.map((cf) => (
                <div
                  key={cf.id}
                  className="cm-surface-secondary p-4 space-y-3 border-[var(--cm-warning)]/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[var(--cm-warning)]">
                      Conflicting Fact: {cf.factKey}
                    </span>
                    <span className="font-mono text-[var(--cm-text-muted)]">
                      Detected {formatDateTime(cf.createdAt)}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    <div className="cm-card p-3 space-y-1">
                      <div className="text-[11px] font-mono text-[var(--cm-text-muted)]">
                        Earlier Record · {cf.olderSource} · {formatShortDate(cf.olderTimestamp)}
                      </div>
                      <div className="text-sm font-medium text-[var(--cm-text)] break-words">
                        {cf.olderValue}
                      </div>
                    </div>
                    <div className="cm-card p-3 space-y-1 border-[var(--cm-accent-border)]">
                      <div className="text-[11px] font-mono text-[var(--cm-accent)]">
                        Newer Record · {cf.newerSource} · {formatShortDate(cf.newerTimestamp)}
                      </div>
                      <div className="text-sm font-medium text-[var(--cm-text)] break-words">
                        {cf.newerValue}
                      </div>
                    </div>
                  </div>

                  {mergingConflictId === cf.id ? (
                    <div className="cm-card cm-expand-enter p-3.5 space-y-2.5 text-xs">
                      <input
                        value={mergeCustomValue}
                        onChange={(e) => setMergeCustomValue(e.target.value)}
                        placeholder={`Enter reconciled ${cf.factKey} value...`}
                        className="cm-input w-full px-3 py-1.5 text-xs"
                      />
                      <input
                        value={mergeNote}
                        onChange={(e) => setMergeNote(e.target.value)}
                        placeholder="Optional review note (why this value was chosen)..."
                        className="cm-input w-full px-3 py-1.5 text-xs"
                      />
                      <div className="flex flex-wrap gap-2 justify-end">
                        <button
                          type="button"
                          onClick={() => setMergingConflictId(null)}
                          className="cm-btn-secondary px-3 py-1.5 text-xs"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={!mergeCustomValue.trim() || busyRecordId === cf.id}
                          onClick={() =>
                            handleResolveConflict(
                              cf.id,
                              'merged_custom',
                              mergeCustomValue.trim(),
                              mergeNote.trim() || undefined
                            )
                          }
                          className="cm-btn-primary px-3 py-1.5 text-xs disabled:opacity-50"
                        >
                          Save Merged Fact
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyRecordId === cf.id}
                        onClick={() => handleResolveConflict(cf.id, 'kept_newer')}
                        className="cm-btn-primary px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        Confirm Newer
                      </button>
                      <button
                        type="button"
                        disabled={busyRecordId === cf.id}
                        onClick={() => handleResolveConflict(cf.id, 'kept_older')}
                        className="cm-btn-secondary px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        Keep Earlier
                      </button>
                      <button
                        type="button"
                        disabled={busyRecordId === cf.id}
                        onClick={() => {
                          setMergingConflictId(cf.id);
                          setMergeCustomValue(cf.newerValue);
                          setMergeNote('');
                        }}
                        className="cm-btn-secondary px-3 py-1.5 text-xs disabled:opacity-50"
                      >
                        Correct / Merge
                      </button>
                      <button
                        type="button"
                        disabled={busyRecordId === cf.id}
                        onClick={() => handleResolveConflict(cf.id, 'dismissed')}
                        className="text-xs text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] px-2 py-1.5"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {resolvedConflicts.length > 0 && (
            <div className="pt-2 border-t border-[var(--cm-border)] space-y-1.5 text-xs">
              <div className="text-[var(--cm-text-muted)] font-medium">
                Resolution Audit History ({resolvedConflicts.length})
              </div>
              {resolvedConflicts.slice(0, 4).map((rc) => (
                <div
                  key={rc.id}
                  className="flex flex-wrap items-center justify-between gap-2 text-[var(--cm-text-secondary)]"
                >
                  <span>
                    {rc.factKey}: <span className="font-mono">{rc.status}</span> · "{rc.olderValue}" vs "{rc.newerValue}"
                    {rc.resolutionNote ? ` — ${rc.resolutionNote}` : ''}
                  </span>
                  <span className="font-mono text-[var(--cm-text-muted)]">
                    {rc.resolvedAt ? formatShortDate(rc.resolvedAt) : ''}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Provenance, Freshness & Human Corrections Ledger */}
      {client && (
        <div className="cm-card p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)]">
                Stored Facts Provenance & Freshness Ledger — {client.name}
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
                Stored Facts extracted with source attribution, expiration rules, and human edit/confirm/outdate/delete controls synced with Hindsight.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAddFact((v) => !v)}
              className="cm-btn-primary px-3 py-1.5 text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{showAddFact ? 'Close Form' : 'Add Fact / TTL'}</span>
            </button>
          </div>

          {lifecycleSummary && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              <div className="cm-surface-secondary px-3 py-2 flex items-center justify-between">
                <span className="text-[var(--cm-text-muted)]">Total Facts</span>
                <span className="font-mono font-semibold tabular-nums">{lifecycleSummary.total}</span>
              </div>
              <div className="cm-surface-secondary px-3 py-2 flex items-center justify-between">
                <span className="text-[var(--cm-success)]">Current</span>
                <span className="font-mono font-semibold tabular-nums">{lifecycleSummary.current}</span>
              </div>
              <div className="cm-surface-secondary px-3 py-2 flex items-center justify-between">
                <span className="text-[var(--cm-secondary-accent)]">Temporary</span>
                <span className="font-mono font-semibold tabular-nums">{lifecycleSummary.temporary}</span>
              </div>
              <div className="cm-surface-secondary px-3 py-2 flex items-center justify-between">
                <span className="text-[var(--cm-warning)]">Expired</span>
                <span className="font-mono font-semibold tabular-nums">{lifecycleSummary.expired}</span>
              </div>
              <div className="cm-surface-secondary px-3 py-2 flex items-center justify-between">
                <span className="text-[var(--cm-text-muted)]">Outdated</span>
                <span className="font-mono font-semibold tabular-nums">{lifecycleSummary.outdated}</span>
              </div>
              <div className="cm-surface-secondary px-3 py-2 flex items-center justify-between">
                <span className="text-[var(--cm-error)]">Unverified</span>
                <span className="font-mono font-semibold tabular-nums">{lifecycleSummary.unverified}</span>
              </div>
            </div>
          )}

          {showAddFact && (
            <form
              onSubmit={handleCreateFact}
              className="cm-surface-secondary cm-expand-enter p-4 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[var(--cm-text-secondary)] mb-1">Fact Key</label>
                  <select
                    value={newFactKey}
                    onChange={(e) => setNewFactKey(e.target.value)}
                    className="cm-input w-full px-3 py-1.5 text-xs"
                  >
                    <option value="budget">budget</option>
                    <option value="timeline">timeline</option>
                    <option value="technology_preference">technology_preference</option>
                    <option value="technology_avoid">technology_avoid</option>
                    <option value="design_preference">design_preference</option>
                    <option value="objective">objective</option>
                    <option value="commitment">commitment</option>
                    <option value="risk">risk</option>
                    <option value="note">note</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--cm-text-secondary)] mb-1">Source Type</label>
                  <select
                    value={newFactSourceType}
                    onChange={(e) =>
                      setNewFactSourceType(e.target.value as MemoryProvenanceSource)
                    }
                    className="cm-input w-full px-3 py-1.5 text-xs"
                  >
                    {SOURCE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--cm-text-secondary)] mb-1">Freshness</label>
                  <select
                    value={newFactFreshness}
                    onChange={(e) =>
                      setNewFactFreshness(e.target.value as 'current' | 'temporary' | 'historical')
                    }
                    className="cm-input w-full px-3 py-1.5 text-xs"
                  >
                    <option value="current">Current (Durable)</option>
                    <option value="temporary">Temporary (Expires after TTL)</option>
                    <option value="historical">Historical Reference</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[var(--cm-text-secondary)] mb-1">
                    TTL Days (if Temporary)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    disabled={newFactFreshness !== 'temporary'}
                    value={newFactTtlDays}
                    onChange={(e) => setNewFactTtlDays(e.target.value)}
                    placeholder="e.g. 14"
                    className="cm-input w-full px-3 py-1.5 text-xs disabled:opacity-50"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[var(--cm-text-secondary)] mb-1">Fact Statement</label>
                  <input
                    required
                    value={newFactValue}
                    onChange={(e) => setNewFactValue(e.target.value)}
                    placeholder="e.g. ₹75,000 revised budget approved for Q3 portal"
                    className="cm-input w-full px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[var(--cm-text-secondary)] mb-1">Source Label</label>
                  <input
                    value={newFactSourceLabel}
                    onChange={(e) => setNewFactSourceLabel(e.target.value)}
                    placeholder="e.g. CFO Alignment Call"
                    className="cm-input w-full px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
              {savingFact && (
                <div className="cm-memory-loader" aria-label="Saving fact to Hindsight" />
              )}
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddFact(false)}
                  className="cm-btn-secondary px-3 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingFact || !newFactValue.trim()}
                  className="cm-btn-primary px-3.5 py-1.5 text-xs disabled:opacity-50"
                >
                  {savingFact ? 'Saving & Checking Contradictions...' : 'Save Fact to Ledger'}
                </button>
              </div>
            </form>
          )}

          {/* Filters */}
          <div className="space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--cm-text-muted)] absolute left-3 top-2.5" />
                <input
                  value={lifecycleSearch}
                  onChange={(e) => setLifecycleSearch(e.target.value)}
                  placeholder="Search key, fact value, or source..."
                  className="cm-input w-full pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="cm-input px-3 py-1.5 text-xs"
              >
                <option value="all">All Provenance Sources</option>
                {SOURCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <select
                value={freshnessFilter}
                onChange={(e) => setFreshnessFilter(e.target.value)}
                className="cm-input px-3 py-1.5 text-xs"
              >
                <option value="all">All Freshness States</option>
                {Object.entries(FRESHNESS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            {(lifecycleSearch.trim() || sourceFilter !== 'all' || freshnessFilter !== 'all') && (
              <div className="flex items-center justify-between text-[11px] text-[var(--cm-text-muted)]">
                <span className="font-mono tabular-nums">
                  Showing {filteredLifecycle.length} of {lifecycleRecords.length} fact(s)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setLifecycleSearch('');
                    setSourceFilter('all');
                    setFreshnessFilter('all');
                  }}
                  className="text-[var(--cm-accent)] hover:opacity-80 font-medium"
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>

          {lifecycleLoading ? (
            <div className="space-y-2.5">
              <div className="h-12 cm-skeleton rounded-xl" />
              <div className="h-12 cm-skeleton rounded-xl" />
              <div className="h-12 cm-skeleton rounded-xl" />
            </div>
          ) : filteredLifecycle.length === 0 ? (
            <div className="cm-surface-secondary p-5 text-center text-xs text-[var(--cm-text-muted)]">
              No structured provenance records match these filters yet. Capture an interaction or add a structured fact above.
            </div>
          ) : (
            <div className="divide-y divide-[var(--cm-border)] max-h-[420px] overflow-y-auto pr-1">
              {filteredLifecycle.map((rec, idx) => {
                const freshMeta = FRESHNESS_LABELS[rec.freshnessStatus] || FRESHNESS_LABELS.current;
                const isEditing = editingRecordId === rec.id;
                const isConfirmed = newlyConfirmedFactId === rec.id;
                const isLongFact = rec.factValue.length > 220;
                const isFactExpanded = expandedFactIds.has(rec.id);
                return (
                  <div
                    key={rec.id}
                    className={`py-3.5 first:pt-1 last:pb-1 space-y-2 text-xs cm-list-item-enter rounded-lg transition-colors min-w-0 ${
                      isConfirmed ? 'cm-memory-confirmed px-2 bg-[var(--cm-success-soft)]/40' : ''
                    }`}
                    style={{ animationDelay: `${Math.min(idx, 8) * 35}ms` }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-mono font-semibold text-[var(--cm-accent)]">
                          {rec.factKey}
                        </span>
                        <span style={{ color: freshMeta.color }} className="font-medium">
                          · {freshMeta.label}
                        </span>
                        <span className="text-[var(--cm-text-muted)]">
                          · Source: {rec.sourceType} ({rec.sourceLabel})
                        </span>
                        {rec.verifiedByHuman && (
                          <span className="text-[var(--cm-success)] inline-flex items-center gap-1">
                            · <Check className="w-3 h-3" /> Verified
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-[var(--cm-text-muted)]">
                        {formatDateTime(rec.updatedAt)}
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="cm-surface-secondary cm-expand-enter p-3 space-y-2">
                        <input
                          value={editValue}
                          onChange={(e) => setEditValue(e.target.value)}
                          className="cm-input w-full px-3 py-1.5 text-xs"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <select
                            value={editFreshness}
                            onChange={(e) =>
                              setEditFreshness(e.target.value as MemoryFreshnessStatus)
                            }
                            className="cm-input px-3 py-1.5 text-xs"
                          >
                            {Object.entries(FRESHNESS_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v.label}
                              </option>
                            ))}
                          </select>
                          <input
                            value={editNote}
                            onChange={(e) => setEditNote(e.target.value)}
                            placeholder="Optional correction note..."
                            className="cm-input px-3 py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingRecordId(null)}
                            className="cm-btn-secondary px-2.5 py-1 text-xs flex items-center gap-1"
                          >
                            <X className="w-3 h-3" />
                            <span>Cancel</span>
                          </button>
                          <button
                            type="button"
                            disabled={busyRecordId === rec.id || !editValue.trim()}
                            onClick={() =>
                              handlePatchRecord(
                                rec.id,
                                {
                                  factValue: editValue.trim(),
                                  freshnessStatus: editFreshness,
                                  verifiedByHuman: true,
                                  confidenceNote: editNote.trim() || undefined,
                                },
                                'Memory corrected'
                              )
                            }
                            className="cm-btn-primary px-3 py-1 text-xs"
                          >
                            Save Correction
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-1">
                          <p className="text-sm text-[var(--cm-text)] leading-relaxed break-words">
                            {isLongFact && !isFactExpanded
                              ? `${rec.factValue.slice(0, 220)}…`
                              : rec.factValue}
                          </p>
                          {isLongFact && (
                            <button
                              type="button"
                              onClick={() => toggleIdInSet(setExpandedFactIds, rec.id)}
                              className="text-[11px] font-medium text-[var(--cm-accent)] hover:opacity-80 inline-flex items-center gap-1"
                            >
                              {isFactExpanded ? (
                                <>
                                  <ChevronUp className="w-3 h-3" />
                                  <span>Collapse</span>
                                </>
                              ) : (
                                <>
                                  <ChevronDown className="w-3 h-3" />
                                  <span>Show full content</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        {rec.confidenceNote && (
                          <div className="text-[11px] text-[var(--cm-warning)]">
                            Note: {rec.confidenceNote}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                          <div className="font-mono text-[11px] text-[var(--cm-text-muted)]">
                            Hindsight: {rec.hindsightStatus}
                            {rec.expiresAt ? ` · Expires ${formatShortDate(rec.expiresAt)}` : ''}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {(!rec.verifiedByHuman || rec.freshnessStatus === 'unverified') && (
                              <button
                                type="button"
                                disabled={busyRecordId === rec.id}
                                onClick={() =>
                                  handlePatchRecord(
                                    rec.id,
                                    { freshnessStatus: 'current', verifiedByHuman: true },
                                    'Memory confirmed'
                                  )
                                }
                                className="text-[var(--cm-success)] hover:underline flex items-center gap-1"
                              >
                                <Check className="w-3 h-3" />
                                <span>Confirm</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyRecordId === rec.id}
                              onClick={() => {
                                setEditingRecordId(rec.id);
                                setEditValue(rec.factValue);
                                setEditFreshness(rec.freshnessStatus);
                                setEditNote(rec.confidenceNote || '');
                              }}
                              className="text-[var(--cm-accent)] hover:underline flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Edit</span>
                            </button>
                            {rec.freshnessStatus !== 'outdated' && (
                              <button
                                type="button"
                                disabled={busyRecordId === rec.id}
                                onClick={() =>
                                  handlePatchRecord(
                                    rec.id,
                                    { freshnessStatus: 'outdated', verifiedByHuman: true },
                                    'Marked outdated'
                                  )
                                }
                                className="text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] flex items-center gap-1"
                              >
                                <Archive className="w-3 h-3" />
                                <span>Mark Outdated</span>
                              </button>
                            )}
                            {rec.freshnessStatus === 'current' && (
                              <button
                                type="button"
                                disabled={busyRecordId === rec.id}
                                onClick={() =>
                                  handlePatchRecord(
                                    rec.id,
                                    { freshnessStatus: 'historical' },
                                    'Moved to historical'
                                  )
                                }
                                className="text-[var(--cm-text-muted)] hover:text-[var(--cm-text)] flex items-center gap-1"
                              >
                                <Clock className="w-3 h-3" />
                                <span>Historical</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={busyRecordId === rec.id}
                              onClick={() => handleDeleteRecord(rec.id)}
                              className="text-[var(--cm-error)] hover:underline flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Semantic Recall & AI Reflection Inspector */}
      {client && (
        <div
          className={`cm-card p-6 space-y-5 ${runningQuery ? 'cm-memory-scan' : ''}`}
        >
          <div>
            <h2 className="text-base font-semibold text-[var(--cm-text)]">
              Retrieved Memories & AI Reflections — {client.name}
            </h2>
            <p className="text-xs text-[var(--cm-text-muted)] mt-0.5">
              Compare raw retrieved facts via <code className="text-[var(--cm-accent)]">recall()</code> against longitudinal AI synthesis via <code className="text-[var(--cm-ai)]">reflect()</code>.
            </p>
          </div>

          <form onSubmit={handleRunRecall} className="flex flex-col sm:flex-row gap-3">
            <input
              value={recallQuery}
              onChange={(e) => setRecallQuery(e.target.value)}
              placeholder="Enter natural language memory query..."
              className="cm-input flex-1 px-3.5 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={runningQuery}
              className="cm-btn-primary px-4 py-2 text-xs flex items-center justify-center gap-1.5 whitespace-nowrap disabled:opacity-50"
            >
              <Search className="w-3.5 h-3.5" />
              <span>Semantic Recall</span>
            </button>
            <button
              type="button"
              disabled={runningQuery}
              onClick={handleRunReflect}
              className="px-4 py-2 text-xs font-medium rounded-[10px] border border-[var(--cm-ai)]/35 bg-[var(--cm-ai-soft)] text-[var(--cm-ai)] hover:opacity-90 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap transition-transform active:scale-[0.98]"
            >
              <Sparkles className={`w-3.5 h-3.5 ${runningQuery ? 'cm-ai-spin-slow' : ''}`} />
              <span>AI Reflection</span>
            </button>
          </form>

          {recallMeta?.error && (
            <div className="p-3 rounded-lg bg-[var(--cm-error-soft)] border border-[var(--cm-error)]/30 text-xs text-[var(--cm-error)] cm-expand-enter">
              {recallMeta.error}
            </div>
          )}

          {recallMeta && recallMeta.blockedCount > 0 && (
            <div className="p-3 rounded-lg bg-[var(--cm-warning-soft)] border border-[var(--cm-warning)]/30 text-xs text-[var(--cm-warning)] flex items-center gap-2 cm-expand-enter">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>
                Fail-closed scope guard blocked {recallMeta.blockedCount} out-of-scope item(s).
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {recallResults && (
              <div className="cm-surface-secondary cm-expand-enter p-4 space-y-2.5">
                <div className="text-xs font-semibold text-[var(--cm-secondary-accent)]">
                  Retrieved Memories ({recallResults.length})
                </div>
                {recallResults.length === 0 ? (
                  <p className="text-xs text-[var(--cm-text-muted)]">
                    No matching memories found in Hindsight.
                  </p>
                ) : (
                  recallResults.map((r, idx) => (
                    <div
                      key={r.id}
                      className="cm-card cm-card-interactive cm-list-item-enter p-3 text-xs space-y-1.5"
                      style={{ animationDelay: `${Math.min(idx, 8) * 40}ms` }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--cm-text-muted)] font-mono">
                        <span>
                          {r.type} · {r.context || 'general'}
                        </span>
                        <span className="tabular-nums text-[var(--cm-secondary-accent)]">
                          score: {r.score?.toFixed(3) ?? '—'}
                        </span>
                      </div>
                      <p className="text-[var(--cm-text)] leading-relaxed">{r.text}</p>
                      <div className="text-[var(--cm-text-muted)] font-mono truncate">
                        doc: {r.documentId || r.id}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {reflectText && (
              <div className="cm-surface-secondary cm-expand-enter p-4 border-[var(--cm-ai)]/35 space-y-2">
                <div className="text-xs font-semibold text-[var(--cm-ai)] flex items-center gap-1.5">
                  <Sparkles className={`w-3.5 h-3.5 ${runningQuery ? 'cm-ai-spin-slow' : ''}`} />
                  <span>AI Reflection Synthesis</span>
                </div>
                <p className="text-xs text-[var(--cm-text)] whitespace-pre-line leading-relaxed">
                  {reflectText}
                </p>
                {reflectFacts.length > 0 && (
                  <div className="pt-2 border-t border-[var(--cm-border)] text-xs text-[var(--cm-text-muted)]">
                    Grounded on {reflectFacts.length} memory fact(s).
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Stored Hindsight Units (Paginated) + Operations Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="cm-card p-5 sm:p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--cm-text)]">
                Remote Hindsight Units {client ? `(${client.name})` : ''}
              </h2>
              <p className="text-xs text-[var(--cm-text-muted)] mt-0.5 font-mono tabular-nums">
                Showing {filteredMemories.length} of {totalMemories} retained units · Page{' '}
                {Math.floor(offset / PAGE_LIMIT) + 1}
              </p>
            </div>

            {totalMemories > PAGE_LIMIT && (
              <div className="flex items-center gap-1.5 text-xs">
                <button
                  type="button"
                  disabled={offset === 0 || loading}
                  onClick={() => {
                    const next = Math.max(0, offset - PAGE_LIMIT);
                    setOffset(next);
                    loadExplorer(next);
                  }}
                  className="cm-btn-secondary px-2.5 py-1 flex items-center gap-1 disabled:opacity-40"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={!hasMore || loading}
                  onClick={() => {
                    const next = offset + PAGE_LIMIT;
                    setOffset(next);
                    loadExplorer(next);
                  }}
                  className="cm-btn-secondary px-2.5 py-1 flex items-center gap-1 disabled:opacity-40"
                >
                  <span>Next</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1 min-w-0">
                <Search className="w-3.5 h-3.5 text-[var(--cm-text-muted)] absolute left-3 top-2.5" />
                <input
                  value={historyFilter}
                  onChange={(e) => setHistoryFilter(e.target.value)}
                  placeholder="Search stored memories..."
                  className="cm-input w-full pl-8 pr-3 py-1.5 text-xs"
                />
              </div>
              <select
                value={historyTypeFilter}
                onChange={(e) => setHistoryTypeFilter(e.target.value)}
                className="cm-input px-3 py-1.5 text-xs"
              >
                <option value="all">All Types</option>
                {memoryTypes.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            {(historyFilter.trim() || historyTypeFilter !== 'all') && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setHistoryFilter('');
                    setHistoryTypeFilter('all');
                  }}
                  className="text-[11px] font-medium text-[var(--cm-accent)] hover:opacity-80"
                >
                  Clear filters
                </button>
              </div>
            )}
          </div>

          {loading ? (
            <div className="space-y-3">
              <div className="h-16 cm-skeleton rounded-xl" />
              <div className="h-16 cm-skeleton rounded-xl" />
              <div className="h-16 cm-skeleton rounded-xl" />
            </div>
          ) : memoriesError ? (
            <div className="cm-surface-secondary p-4 text-xs text-[var(--cm-text-secondary)]">
              {memoriesError}
            </div>
          ) : filteredMemories.length === 0 ? (
            <p className="text-xs text-[var(--cm-text-muted)] py-6 text-center">
              No retained memory units match this filter.
            </p>
          ) : (
            <div className="divide-y divide-[var(--cm-border)] max-h-[480px] overflow-y-auto pr-1">
              {filteredMemories.map((m, idx) => {
                const isLongUnit = m.text.length > 220;
                const isUnitExpanded = expandedUnitIds.has(m.id);
                return (
                  <div
                    key={m.id}
                    className="py-3.5 first:pt-0 last:pb-0 space-y-1.5 text-xs cm-list-item-enter min-w-0"
                    style={{ animationDelay: `${Math.min(idx, 8) * 30}ms` }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[var(--cm-text-muted)] font-mono">
                      <span>
                        {m.type} · {m.context || 'memory'}
                      </span>
                      <span className="tabular-nums">{formatDateTime(m.mentionedAt || m.occurredAt)}</span>
                    </div>
                    <p className="text-[var(--cm-text)] leading-relaxed break-words">
                      {isLongUnit && !isUnitExpanded ? `${m.text.slice(0, 220)}…` : m.text}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[var(--cm-text-muted)] font-mono truncate max-w-full">
                        doc: {m.documentId || m.id}
                      </span>
                      {isLongUnit && (
                        <button
                          type="button"
                          onClick={() => toggleIdInSet(setExpandedUnitIds, m.id)}
                          className="text-[11px] font-medium text-[var(--cm-accent)] hover:opacity-80 inline-flex items-center gap-1 shrink-0"
                        >
                          {isUnitExpanded ? (
                            <>
                              <ChevronUp className="w-3 h-3" />
                              <span>Collapse</span>
                            </>
                          ) : (
                            <>
                              <ChevronDown className="w-3 h-3" />
                              <span>Show full memory</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="cm-card p-5 sm:p-6 space-y-4 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[var(--cm-text)]">
              Operations Audit ({filteredOperations.length})
            </h2>
            <div className="flex flex-wrap items-center gap-1 p-1 cm-surface-secondary">
              <Filter className="w-3 h-3 text-[var(--cm-text-muted)] ml-1.5 mr-1" />
              {(['all', 'retain', 'recall', 'reflect', 'skipped', 'error'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setOpFilter(tab)}
                  className={`px-2 py-1 text-xs rounded-md transition-colors capitalize ${
                    opFilter === tab
                      ? 'bg-[var(--cm-accent-soft)] text-[var(--cm-accent)] font-medium'
                      : 'text-[var(--cm-text-muted)] hover:text-[var(--cm-text)]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>
          {filteredOperations.length === 0 ? (
            <p className="text-xs text-[var(--cm-text-muted)] py-6 text-center">
              No matching operations logged.
            </p>
          ) : (
            <div
              key={opFilter}
              className="divide-y divide-[var(--cm-border)] max-h-[480px] overflow-y-auto pr-1 cm-tab-panel"
            >
              {filteredOperations.map((op) => {
                const isOpExpanded = expandedOpIds.has(op.id);
                return (
                  <div key={op.id} className="py-3 first:pt-0 last:pb-0 text-xs space-y-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => toggleIdInSet(setExpandedOpIds, op.id)}
                      className="w-full text-left space-y-1 hover:opacity-90 transition-opacity"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-medium text-[var(--cm-text)] flex items-center gap-1.5">
                          {isOpExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-[var(--cm-text-muted)] shrink-0" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-[var(--cm-text-muted)] shrink-0" />
                          )}
                          <span>
                            {op.operation.toUpperCase()} · {op.bankId}
                          </span>
                        </span>
                        <span
                          className={`font-mono tabular-nums ${
                            op.status === 'success'
                              ? 'text-[var(--cm-success)]'
                              : op.status === 'blocked' || op.status === 'skipped'
                                ? 'text-[var(--cm-warning)]'
                                : 'text-[var(--cm-error)]'
                          }`}
                        >
                          {op.status} · {op.resultCount} item(s) · {op.durationMs}ms
                        </span>
                      </div>
                      <div className="text-[var(--cm-text-secondary)] truncate pl-5">
                        {op.queryPreview || op.documentId || 'Health check'}
                      </div>
                      <div className="text-[var(--cm-text-muted)] font-mono tabular-nums pl-5 text-[11px]">
                        {formatDateTime(op.createdAt)}
                      </div>
                    </button>

                    {isOpExpanded && (
                      <div className="cm-surface-secondary cm-expand-enter ml-5 p-3 space-y-1.5 text-[11px] font-mono break-words">
                        <div>
                          <span className="text-[var(--cm-text-muted)]">Operation ID: </span>
                          <span className="text-[var(--cm-text)]">{op.id}</span>
                        </div>
                        {op.documentId && (
                          <div>
                            <span className="text-[var(--cm-text-muted)]">Document ID: </span>
                            <span className="text-[var(--cm-accent)]">{op.documentId}</span>
                          </div>
                        )}
                        {op.queryPreview && (
                          <div>
                            <span className="text-[var(--cm-text-muted)]">Query / Payload: </span>
                            <span className="text-[var(--cm-text)]">{op.queryPreview}</span>
                          </div>
                        )}
                        {op.errorMessage && (
                          <div className="text-[var(--cm-error)]">
                            Error: {op.errorMessage}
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
    </div>
  );
};
