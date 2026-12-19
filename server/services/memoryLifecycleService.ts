import { db, mapMemoryConflictRow, mapMemoryRecordRow, newId } from '../db.ts';
import {
  deleteClientDocumentsFromHindsight,
  retainClientMemory,
  type ScopeIdentity,
} from './hindsightService.ts';
import type {
  ExtractedFacts,
  MemoryConflictItem,
  MemoryFreshnessStatus,
  MemoryProvenanceSource,
  MemoryRecordItem,
} from '../types.ts';

function normalizeFactValue(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[\u2010-\u2015−]/g, '-')
    .replace(/[\s,]+/g, ' ')
    .replace(/[₹$€£]/g, '')
    .trim();
}

export function extractStructuredFactCandidates(params: {
  rawText: string;
  extractedFacts?: ExtractedFacts | null;
}): Array<{
  factKey: string;
  factValue: string;
  category: string;
  freshnessStatus: MemoryFreshnessStatus;
  expiresAt?: string | null;
}> {
  const candidates: Array<{
    factKey: string;
    factValue: string;
    category: string;
    freshnessStatus: MemoryFreshnessStatus;
    expiresAt?: string | null;
  }> = [];

  const raw = params.rawText.trim();
  const ext = params.extractedFacts;

  // Budget detection (structured or regex, ignoring placeholder strings)
  const rawExtBudget = ext?.budget?.trim() || '';
  const validExtBudget =
    rawExtBudget &&
    !/^(none|null|n\/a|unknown|not specified|not mentioned|unspecified)$/i.test(rawExtBudget)
      ? rawExtBudget
      : '';
  const budgetText =
    validExtBudget ||
    raw.match(/(?:budget(?:\s*(?:is|of|around|strictly|cap|capped at|:|=))?\s*)(₹\s?[\d,]+(?:\s?(?:k|lakh|lakhs|cr))?|\$\s?[\d,]+(?:\s?k)?|[\d,]+\s?(?:INR|USD|EUR))/i)?.[1] ||
    raw.match(/(₹\s?[\d,]+(?:\s?(?:k|lakh|lakhs|cr))?)/i)?.[1] ||
    null;
  if (budgetText) {
    candidates.push({
      factKey: 'budget',
      factValue: budgetText.trim(),
      category: 'budget',
      freshnessStatus: 'current',
    });
  }

  // Timeline / deadline detection
  const timelineMatch = raw.match(
    /(?:within|in|deadline(?:\s*is|\s*of)?|deliver(?:y|able)?\s*(?:in|by))\s+(\d+\s+(?:days?|weeks?|months?)|20\d{2}-\d{2}-\d{2})/i
  );
  if (timelineMatch?.[1]) {
    candidates.push({
      factKey: 'timeline',
      factValue: timelineMatch[1].trim(),
      category: 'timeline',
      freshnessStatus: 'temporary',
      expiresAt: new Date(Date.now() + 1000 * 60 * 60 * 24 * 45).toISOString(),
    });
  }

  // Technology preference / avoid detection
  const preferTech = raw.match(/(?:prefer|using|use|want|built with|stack is)\s+(React|Next\.js|Vue|Angular|TypeScript|Node\.js|Shopify|Webflow|WordPress)/i);
  if (preferTech?.[1]) {
    candidates.push({
      factKey: 'technology_preference',
      factValue: preferTech[1].trim(),
      category: 'technology',
      freshnessStatus: 'current',
    });
  }

  const avoidTech = raw.match(/(?:do not want|don't want|avoid|strictly avoid|no)\s+(WordPress|Wix|Squarespace|PHP|jQuery|Shopify|Magento)/i);
  if (avoidTech?.[1]) {
    candidates.push({
      factKey: 'technology_avoid',
      factValue: `Avoid ${avoidTech[1].trim()}`,
      category: 'constraint',
      freshnessStatus: 'current',
    });
  }

  if (ext?.preferences?.length) {
    for (const pref of ext.preferences.slice(0, 3)) {
      if (pref.trim().length > 3) {
        const lower = pref.toLowerCase();
        const key = lower.includes('design') || lower.includes('minimal') || lower.includes('animat')
          ? 'design_preference'
          : 'preference';
        if (!candidates.some((c) => c.factKey === key && normalizeFactValue(c.factValue) === normalizeFactValue(pref))) {
          candidates.push({
            factKey: key,
            factValue: pref.trim(),
            category: 'preference',
            freshnessStatus: 'current',
          });
        }
      }
    }
  }

  if (ext?.objections?.length) {
    for (const obj of ext.objections.slice(0, 2)) {
      if (obj.trim().length > 3) {
        candidates.push({
          factKey: 'objection',
          factValue: obj.trim(),
          category: 'objection',
          freshnessStatus: 'current',
        });
      }
    }
  }

  if (candidates.length === 0 && (ext?.summary || raw.length >= 12)) {
    candidates.push({
      factKey: 'general_note',
      factValue: (ext?.summary || raw).slice(0, 400),
      category: ext?.category || 'general',
      freshnessStatus: 'current',
    });
  }

  return candidates;
}

const SINGLE_VALUE_CONFLICT_KEYS = new Set([
  'budget',
  'timeline',
  'technology_preference',
  'design_preference',
  'objective',
]);

export function recordMemoryFactWithContradictionCheck(params: {
  scope: ScopeIdentity;
  factKey: string;
  factValue: string;
  category: string;
  sourceType: MemoryProvenanceSource;
  sourceLabel: string;
  sourceId?: string | null;
  hindsightDocumentId?: string | null;
  hindsightStatus: 'pending' | 'retained' | 'failed';
  freshnessStatus?: MemoryFreshnessStatus;
  expiresAt?: string | null;
  verifiedByHuman?: boolean;
}): { record: MemoryRecordItem; conflictDetected: MemoryConflictItem | null } {
  const now = new Date().toISOString();
  const normalizedNew = normalizeFactValue(params.factValue);

  // Check existing current records for this same scoped client + factKey
  const existingCurrent = (
    db
      .prepare(
        `SELECT * FROM memory_records
         WHERE client_id = ? AND org_id = ? AND user_id = ? AND fact_key = ?
           AND freshness_status IN ('current', 'temporary')
         ORDER BY created_at DESC`
      )
      .all(params.scope.clientId, params.scope.orgId, params.scope.userId, params.factKey) as Record<
      string,
      unknown
    >[]
  ).map(mapMemoryRecordRow);

  // Avoid creating redundant identical fact rows
  const exactExisting = existingCurrent.find(
    (r) => normalizeFactValue(r.factValue) === normalizedNew
  );
  if (exactExisting) {
    db.prepare(
      `UPDATE memory_records
       SET hindsight_status = ?, hindsight_document_id = COALESCE(?, hindsight_document_id), updated_at = ?
       WHERE id = ?`
    ).run(params.hindsightStatus, params.hindsightDocumentId || null, now, exactExisting.id);
    const updatedRow = db
      .prepare('SELECT * FROM memory_records WHERE id = ?')
      .get(exactExisting.id) as Record<string, unknown>;
    return { record: mapMemoryRecordRow(updatedRow), conflictDetected: null };
  }

  let conflictDetected: MemoryConflictItem | null = null;
  let effectiveFreshness: MemoryFreshnessStatus = params.freshnessStatus || 'current';

  // Detect potential contradiction on single-value keys (or technology preference vs avoid)
  let priorConflictTarget: MemoryRecordItem | undefined;
  if (SINGLE_VALUE_CONFLICT_KEYS.has(params.factKey)) {
    priorConflictTarget = existingCurrent[0];
  } else if (params.factKey === 'technology_avoid') {
    const techPrefRow = db
      .prepare(
        `SELECT * FROM memory_records
         WHERE client_id = ? AND org_id = ? AND user_id = ? AND fact_key = 'technology_preference'
           AND freshness_status IN ('current', 'temporary')
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(params.scope.clientId, params.scope.orgId, params.scope.userId) as
      | Record<string, unknown>
      | undefined;
    priorConflictTarget = techPrefRow ? mapMemoryRecordRow(techPrefRow) : undefined;
  }

  const isContradictory =
    priorConflictTarget &&
    normalizeFactValue(priorConflictTarget.factValue) !== normalizedNew &&
    (params.factKey !== 'technology_avoid' ||
      normalizedNew.includes(normalizeFactValue(priorConflictTarget.factValue)));

  if (isContradictory && priorConflictTarget) {
    // Do NOT automatically overwrite older fact or assume newest is right; flag for human review
    effectiveFreshness = 'unverified';
  }

  const recordId = newId('memr');
  db.prepare(
    `INSERT INTO memory_records (
      id, client_id, org_id, user_id, fact_key, fact_value, category,
      source_type, source_label, source_id, hindsight_document_id, hindsight_status,
      freshness_status, expires_at, verified_by_human, confidence_note, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    recordId,
    params.scope.clientId,
    params.scope.orgId,
    params.scope.userId,
    params.factKey,
    params.factValue.trim(),
    params.category,
    params.sourceType,
    params.sourceLabel,
    params.sourceId ?? null,
    params.hindsightDocumentId ?? null,
    params.hindsightStatus,
    effectiveFreshness,
    params.expiresAt ?? null,
    params.verifiedByHuman ? 1 : 0,
    isContradictory
      ? `Conflicts with earlier ${priorConflictTarget!.factKey} ("${priorConflictTarget!.factValue}"). Pending human review.`
      : '',
    now,
    now
  );

  if (isContradictory && priorConflictTarget) {
    const conflictId = newId('mcf');
    db.prepare(
      `INSERT INTO memory_conflicts (
        id, client_id, org_id, user_id, fact_key,
        older_memory_id, older_value, older_source, older_timestamp,
        newer_memory_id, newer_value, newer_source, newer_timestamp,
        status, resolution_note, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unresolved', '', ?)`
    ).run(
      conflictId,
      params.scope.clientId,
      params.scope.orgId,
      params.scope.userId,
      params.factKey,
      priorConflictTarget.id,
      priorConflictTarget.factValue,
      priorConflictTarget.sourceLabel || priorConflictTarget.sourceType,
      priorConflictTarget.createdAt,
      recordId,
      params.factValue.trim(),
      params.sourceLabel || params.sourceType,
      now,
      now
    );

    const conflictRow = db
      .prepare('SELECT * FROM memory_conflicts WHERE id = ?')
      .get(conflictId) as Record<string, unknown>;
    conflictDetected = mapMemoryConflictRow(conflictRow);
  }

  const savedRow = db
    .prepare('SELECT * FROM memory_records WHERE id = ?')
    .get(recordId) as Record<string, unknown>;
  return { record: mapMemoryRecordRow(savedRow), conflictDetected };
}

export function refreshAndListClientLifecycle(scope: ScopeIdentity): {
  records: MemoryRecordItem[];
  conflicts: MemoryConflictItem[];
  summary: {
    total: number;
    current: number;
    historical: number;
    temporary: number;
    expired: number;
    outdated: number;
    unverified: number;
    unresolvedConflicts: number;
  };
} {
  const nowIso = new Date().toISOString();

  // Evaluate expiry rules without silently deleting historical records
  db.prepare(
    `UPDATE memory_records
     SET freshness_status = 'expired', updated_at = ?
     WHERE client_id = ? AND org_id = ? AND user_id = ?
       AND expires_at IS NOT NULL AND expires_at < ?
       AND freshness_status IN ('current', 'temporary')`
  ).run(nowIso, scope.clientId, scope.orgId, scope.userId, nowIso);

  const records = (
    db
      .prepare(
        `SELECT * FROM memory_records
         WHERE client_id = ? AND org_id = ? AND user_id = ?
         ORDER BY created_at DESC`
      )
      .all(scope.clientId, scope.orgId, scope.userId) as Record<string, unknown>[]
  ).map(mapMemoryRecordRow);

  const conflicts = (
    db
      .prepare(
        `SELECT * FROM memory_conflicts
         WHERE client_id = ? AND org_id = ? AND user_id = ?
         ORDER BY CASE WHEN status = 'unresolved' THEN 0 ELSE 1 END, created_at DESC`
      )
      .all(scope.clientId, scope.orgId, scope.userId) as Record<string, unknown>[]
  ).map(mapMemoryConflictRow);

  const summary = {
    total: records.length,
    current: records.filter((r) => r.freshnessStatus === 'current').length,
    historical: records.filter((r) => r.freshnessStatus === 'historical').length,
    temporary: records.filter((r) => r.freshnessStatus === 'temporary').length,
    expired: records.filter((r) => r.freshnessStatus === 'expired').length,
    outdated: records.filter((r) => r.freshnessStatus === 'outdated').length,
    unverified: records.filter((r) => r.freshnessStatus === 'unverified').length,
    unresolvedConflicts: conflicts.filter((c) => c.status === 'unresolved').length,
  };

  return { records, conflicts, summary };
}

export async function correctMemoryRecord(params: {
  scope: ScopeIdentity;
  clientName: string;
  recordId: string;
  factValue?: string;
  freshnessStatus?: MemoryFreshnessStatus;
  expiresAt?: string | null;
  verifiedByHuman?: boolean;
  confidenceNote?: string;
}): Promise<{ record: MemoryRecordItem | null; hindsightSynced: boolean; hindsightError?: string }> {
  const existingRow = db
    .prepare(
      'SELECT * FROM memory_records WHERE id = ? AND client_id = ? AND org_id = ? AND user_id = ?'
    )
    .get(params.recordId, params.scope.clientId, params.scope.orgId, params.scope.userId) as
    | Record<string, unknown>
    | undefined;

  if (!existingRow) {
    return { record: null, hindsightSynced: false };
  }

  const existing = mapMemoryRecordRow(existingRow);
  const now = new Date().toISOString();
  const nextValue = params.factValue !== undefined ? params.factValue.trim() : existing.factValue;
  const nextFreshness = params.freshnessStatus ?? existing.freshnessStatus;
  const nextExpires = params.expiresAt !== undefined ? params.expiresAt : existing.expiresAt;
  const nextVerified =
    params.verifiedByHuman !== undefined ? (params.verifiedByHuman ? 1 : 0) : existing.verifiedByHuman ? 1 : 0;
  const nextNote =
    params.confidenceNote !== undefined ? params.confidenceNote : existing.confidenceNote;

  let nextDocId = existing.hindsightDocumentId;
  let nextHindsightStatus = existing.hindsightStatus;
  let hindsightSynced = false;
  let hindsightError: string | undefined;

  // Reflect value corrections or outdated flags in Hindsight storage
  if (
    (params.factValue !== undefined && nextValue !== existing.factValue) ||
    nextFreshness === 'outdated' ||
    nextFreshness === 'expired'
  ) {
    if (existing.hindsightDocumentId) {
      await deleteClientDocumentsFromHindsight({
        scope: params.scope,
        documentIds: [existing.hindsightDocumentId],
      });
    }

    if (nextFreshness !== 'outdated' && nextFreshness !== 'expired') {
      const retainRes = await retainClientMemory({
        scope: params.scope,
        clientName: params.clientName,
        content: `Human-verified client fact [${existing.factKey}]: ${nextValue} (Source: ${existing.sourceLabel || existing.sourceType})`,
        context: `corrected:${existing.factKey}`,
        category: existing.category,
        sourceType: 'profile',
        sourceId: `${existing.id}-rev-${Date.now()}`,
        timestamp: now,
        allowDuplicate: true,
      });
      nextDocId = retainRes.documentId;
      nextHindsightStatus = retainRes.success ? 'retained' : 'failed';
      hindsightSynced = retainRes.success;
      hindsightError = retainRes.error;
    } else {
      hindsightSynced = true;
    }
  }

  db.prepare(
    `UPDATE memory_records
     SET fact_value = ?, freshness_status = ?, expires_at = ?, verified_by_human = ?,
         confidence_note = ?, hindsight_document_id = ?, hindsight_status = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextValue,
    nextFreshness,
    nextExpires,
    nextVerified,
    nextNote,
    nextDocId,
    nextHindsightStatus,
    now,
    existing.id
  );

  const updatedRow = db
    .prepare('SELECT * FROM memory_records WHERE id = ?')
    .get(existing.id) as Record<string, unknown>;
  return { record: mapMemoryRecordRow(updatedRow), hindsightSynced, hindsightError };
}

export async function deleteMemoryRecord(params: {
  scope: ScopeIdentity;
  recordId: string;
}): Promise<{ deleted: boolean; hindsightDeletedCount: number }> {
  const existingRow = db
    .prepare(
      'SELECT * FROM memory_records WHERE id = ? AND client_id = ? AND org_id = ? AND user_id = ?'
    )
    .get(params.recordId, params.scope.clientId, params.scope.orgId, params.scope.userId) as
    | Record<string, unknown>
    | undefined;

  if (!existingRow) {
    return { deleted: false, hindsightDeletedCount: 0 };
  }

  const existing = mapMemoryRecordRow(existingRow);
  let hindsightDeletedCount = 0;

  if (existing.hindsightDocumentId) {
    const delRes = await deleteClientDocumentsFromHindsight({
      scope: params.scope,
      documentIds: [existing.hindsightDocumentId],
    });
    hindsightDeletedCount = delRes.deleted;
  }

  db.prepare(
    "UPDATE memory_conflicts SET status = 'dismissed', resolution_note = 'Referenced memory deleted by human reviewer', resolved_at = ? WHERE (older_memory_id = ? OR newer_memory_id = ?) AND status = 'unresolved'"
  ).run(new Date().toISOString(), existing.id, existing.id);

  db.prepare('DELETE FROM memory_records WHERE id = ? AND client_id = ? AND org_id = ? AND user_id = ?').run(
    existing.id,
    params.scope.clientId,
    params.scope.orgId,
    params.scope.userId
  );

  return { deleted: true, hindsightDeletedCount };
}

export async function resolveMemoryConflict(params: {
  scope: ScopeIdentity;
  clientName: string;
  conflictId: string;
  resolution: 'kept_newer' | 'kept_older' | 'merged_custom' | 'dismissed';
  customValue?: string;
  resolutionNote?: string;
  resolvedByEmail: string;
}): Promise<{ conflict: MemoryConflictItem | null; hindsightSynced: boolean }> {
  const row = db
    .prepare(
      'SELECT * FROM memory_conflicts WHERE id = ? AND client_id = ? AND org_id = ? AND user_id = ?'
    )
    .get(params.conflictId, params.scope.clientId, params.scope.orgId, params.scope.userId) as
    | Record<string, unknown>
    | undefined;

  if (!row) {
    return { conflict: null, hindsightSynced: false };
  }

  const conflict = mapMemoryConflictRow(row);
  const now = new Date().toISOString();
  let hindsightSynced = false;

  if (params.resolution === 'kept_newer') {
    db.prepare(
      "UPDATE memory_records SET freshness_status = 'historical', confidence_note = ?, updated_at = ? WHERE id = ?"
    ).run('Superseded by human conflict resolution (kept newer value).', now, conflict.olderMemoryId);
    db.prepare(
      "UPDATE memory_records SET freshness_status = 'current', verified_by_human = 1, confidence_note = ?, updated_at = ? WHERE id = ?"
    ).run('Confirmed current by human conflict resolution.', now, conflict.newerMemoryId);
    hindsightSynced = true;
  } else if (params.resolution === 'kept_older') {
    db.prepare(
      "UPDATE memory_records SET freshness_status = 'current', verified_by_human = 1, confidence_note = ?, updated_at = ? WHERE id = ?"
    ).run('Retained as current by human conflict resolution.', now, conflict.olderMemoryId);
    db.prepare(
      "UPDATE memory_records SET freshness_status = 'outdated', confidence_note = ?, updated_at = ? WHERE id = ?"
    ).run('Marked outdated in favor of earlier confirmed fact.', now, conflict.newerMemoryId);
    const newerRow = db.prepare('SELECT hindsight_document_id FROM memory_records WHERE id = ?').get(
      conflict.newerMemoryId
    ) as { hindsight_document_id?: string | null } | undefined;
    if (newerRow?.hindsight_document_id) {
      await deleteClientDocumentsFromHindsight({
        scope: params.scope,
        documentIds: [newerRow.hindsight_document_id],
      });
    }
    hindsightSynced = true;
  } else if (params.resolution === 'merged_custom' && params.customValue?.trim()) {
    db.prepare(
      "UPDATE memory_records SET freshness_status = 'historical', updated_at = ? WHERE id IN (?, ?)"
    ).run(now, conflict.olderMemoryId, conflict.newerMemoryId);
    const retainRes = await retainClientMemory({
      scope: params.scope,
      clientName: params.clientName,
      content: `Human-resolved client fact [${conflict.factKey}]: ${params.customValue.trim()}`,
      context: `resolved:${conflict.factKey}`,
      category: conflict.factKey,
      sourceType: 'profile',
      sourceId: `resolved-${conflict.id}`,
      timestamp: now,
      allowDuplicate: true,
    });
    recordMemoryFactWithContradictionCheck({
      scope: params.scope,
      factKey: conflict.factKey,
      factValue: params.customValue.trim(),
      category: conflict.factKey,
      sourceType: 'user_note',
      sourceLabel: `Conflict resolution (${conflict.factKey})`,
      sourceId: conflict.id,
      hindsightDocumentId: retainRes.documentId,
      hindsightStatus: retainRes.success ? 'retained' : 'failed',
      freshnessStatus: 'current',
      verifiedByHuman: true,
    });
    hindsightSynced = retainRes.success;
  }

  db.prepare(
    `UPDATE memory_conflicts
     SET status = ?, resolution_note = ?, resolved_by = ?, resolved_at = ?
     WHERE id = ?`
  ).run(
    params.resolution,
    params.resolutionNote?.trim() || `Resolved as ${params.resolution}`,
    params.resolvedByEmail,
    now,
    conflict.id
  );

  const updated = db
    .prepare('SELECT * FROM memory_conflicts WHERE id = ?')
    .get(conflict.id) as Record<string, unknown>;
  return { conflict: mapMemoryConflictRow(updated), hindsightSynced };
}
