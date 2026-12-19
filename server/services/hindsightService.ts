import crypto from 'node:crypto';
import { HindsightClient, HindsightError } from '@vectorize-io/hindsight-client';
import type {
  ListMemoryUnitsResponse,
  RecallResult,
  ReflectResponse,
} from '@vectorize-io/hindsight-client';
import { db, newId } from '../db.ts';
import type { HindsightOperationLog, MemoryEvidenceItem } from '../types.ts';

export interface ScopeIdentity {
  orgId: string;
  userId: string;
  clientId: string;
}

export interface HindsightHealthStatus {
  configured: boolean;
  connected: boolean;
  apiUrl: string;
  bankId: string;
  orgName: string;
  apiVersion?: string;
  features?: Record<string, unknown>;
  latencyMs: number;
  error?: string;
}

export function getHindsightConfig() {
  const apiUrl = (process.env.HINDSIGHT_API_URL || 'https://api.hindsight.vectorize.io').trim();
  const apiKey = (process.env.HINDSIGHT_API_KEY || '').trim();
  const bankId = (process.env.HINDSIGHT_BANK_ID || 'clientmind-dev').trim();
  const orgName = (process.env.HINDSIGHT_ORG || 'ClientMind AI').trim();

  return {
    apiUrl,
    apiKey,
    bankId,
    orgName,
    configured: Boolean(apiKey),
  };
}

function createHindsightSdkClient(overrideApiKey?: string): HindsightClient {
  const cfg = getHindsightConfig();
  const effectiveKey = overrideApiKey !== undefined ? overrideApiKey.trim() : cfg.apiKey;
  if (!effectiveKey) {
    throw new Error('HINDSIGHT_API_KEY is not configured in server environment variables.');
  }
  return new HindsightClient({
    baseUrl: cfg.apiUrl,
    apiKey: effectiveKey,
    userAgent: 'clientmind-ai/1.0.0',
    maxAttempts: 3,
  });
}

export function buildScopeTags(scope: ScopeIdentity, extraTags: string[] = []): string[] {
  return [
    `org:${scope.orgId}`,
    `user:${scope.userId}`,
    `client:${scope.clientId}`,
    ...extraTags,
  ];
}

export function buildScopeFilterTags(scope: ScopeIdentity): string[] {
  return [`org:${scope.orgId}`, `user:${scope.userId}`, `client:${scope.clientId}`];
}

/**
 * Fail-closed verification: guarantees every returned memory belongs strictly
 * to the requested org, user, and client. Never relies on natural-language names.
 */
export function verifyScopedMemories(
  items: MemoryEvidenceItem[],
  scope: ScopeIdentity
): { verified: MemoryEvidenceItem[]; blockedCount: number } {
  const requiredTags = buildScopeFilterTags(scope);
  const verified: MemoryEvidenceItem[] = [];
  let blockedCount = 0;

  for (const item of items) {
    const tags = Array.isArray(item.tags) ? item.tags : [];
    const hasAllTags = requiredTags.every((t) => tags.includes(t));
    const metaMatches =
      item.metadata &&
      item.metadata.client_id === scope.clientId &&
      item.metadata.org_id === scope.orgId &&
      item.metadata.user_id === scope.userId;

    if (hasAllTags || metaMatches) {
      // Double-check against cross-client tag pollution
      const foreignClientTag = tags.find(
        (t) => t.startsWith('client:') && t !== `client:${scope.clientId}`
      );
      const foreignOrgTag = tags.find(
        (t) => t.startsWith('org:') && t !== `org:${scope.orgId}`
      );
      if (foreignClientTag || foreignOrgTag) {
        blockedCount++;
        continue;
      }
      verified.push(item);
    } else {
      blockedCount++;
    }
  }

  return { verified, blockedCount };
}

function logOperation(params: {
  orgId: string;
  userId: string;
  clientId?: string | null;
  operation: HindsightOperationLog['operation'];
  status: HindsightOperationLog['status'];
  bankId: string;
  documentId?: string | null;
  queryPreview?: string | null;
  resultCount?: number;
  durationMs: number;
  errorMessage?: string | null;
  metadata?: Record<string, unknown> | null;
}): void {
  const id = newId('hop');
  const now = new Date().toISOString();
  const sanitizedPreview = params.queryPreview
    ? params.queryPreview
        .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, '[redacted-email]')
        .slice(0, 140)
    : null;
  db.prepare(
    `INSERT INTO hindsight_operations (
      id, org_id, user_id, client_id, operation, status, bank_id, document_id,
      query_preview, result_count, duration_ms, error_message, metadata_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.orgId,
    params.userId,
    params.clientId ?? null,
    params.operation,
    params.status,
    params.bankId,
    params.documentId ?? null,
    sanitizedPreview,
    params.resultCount ?? 0,
    params.durationMs,
    params.errorMessage ?? null,
    params.metadata ? JSON.stringify(params.metadata) : null,
    now
  );
}

function formatHindsightError(err: unknown): string {
  if (err instanceof HindsightError) {
    return `Hindsight HTTP ${err.statusCode ?? 'error'}: ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return String(err);
}

export async function checkHindsightHealth(actor?: {
  orgId: string;
  userId: string;
}): Promise<HindsightHealthStatus> {
  const cfg = getHindsightConfig();
  const started = Date.now();
  if (!cfg.configured) {
    return {
      configured: false,
      connected: false,
      apiUrl: cfg.apiUrl,
      bankId: cfg.bankId,
      orgName: cfg.orgName,
      latencyMs: Date.now() - started,
      error: 'HINDSIGHT_API_KEY is not configured in server environment secrets.',
    };
  }

  try {
    const client = createHindsightSdkClient();
    const version = await client.getVersion({ signal: AbortSignal.timeout(7000) });
    const durationMs = Date.now() - started;

    if (actor) {
      logOperation({
        orgId: actor.orgId,
        userId: actor.userId,
        operation: 'health',
        status: 'success',
        bankId: cfg.bankId,
        durationMs,
        metadata: { apiVersion: version.api_version },
      });
    }

    return {
      configured: true,
      connected: true,
      apiUrl: cfg.apiUrl,
      bankId: cfg.bankId,
      orgName: cfg.orgName,
      apiVersion: version.api_version,
      features: version.features as unknown as Record<string, unknown>,
      latencyMs: durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - started;
    const message = formatHindsightError(err);
    if (actor) {
      logOperation({
        orgId: actor.orgId,
        userId: actor.userId,
        operation: 'health',
        status: 'error',
        bankId: cfg.bankId,
        durationMs,
        errorMessage: message,
      });
    }
    return {
      configured: true,
      connected: false,
      apiUrl: cfg.apiUrl,
      bankId: cfg.bankId,
      orgName: cfg.orgName,
      latencyMs: durationMs,
      error: message,
    };
  }
}

const TRIVIAL_NOISE_PATTERNS = [
  /^(hi|hello|hey|yo|sup|hiya|greetings)[!.\s]*$/i,
  /^(ok|okay|k|cool|nice|great|sure|yes|no|yep|nope|got it|alright)[!.\s]*$/i,
  /^(thanks|thank you|thx|ty|appreciated)[!.\s]*$/i,
  /^(good morning|good afternoon|good evening|bye|goodbye)[!.\s]*$/i,
  /^(test|testing|ping|asdf|123)[!.\s]*$/i,
];

export function isTrivialNoiseContent(raw: string): { trivial: boolean; reason?: string } {
  const normalized = raw.trim().replace(/\s+/g, ' ');
  if (!normalized) {
    return { trivial: true, reason: 'Empty input ignored by memory noise filter.' };
  }
  if (TRIVIAL_NOISE_PATTERNS.some((re) => re.test(normalized))) {
    return { trivial: true, reason: 'Trivial greeting or acknowledgement skipped from persistent memory.' };
  }
  const alnumCount = normalized.replace(/[^a-zA-Z0-9\u0900-\u097F]/g, '').length;
  if (alnumCount < 12) {
    return { trivial: true, reason: 'Content too brief to form a durable client memory (<12 characters).' };
  }
  return { trivial: false };
}

export function computeContentHash(text: string): string {
  return crypto
    .createHash('sha256')
    .update(text.trim().replace(/\s+/g, ' ').toLowerCase())
    .digest('hex')
    .slice(0, 24);
}

export async function retainClientMemory(params: {
  scope: ScopeIdentity;
  clientName: string;
  content: string;
  context: string;
  category: string;
  sourceType: 'interaction' | 'outcome' | 'profile' | 'assistant_note';
  sourceId: string;
  timestamp?: string;
  overrideApiKey?: string;
  allowDuplicate?: boolean;
}): Promise<{
  success: boolean;
  documentId: string;
  bankId: string;
  itemsCount: number;
  skipped?: boolean;
  deduplicated?: boolean;
  error?: string;
}> {
  const cfg = getHindsightConfig();
  const documentId = `cm-${params.scope.orgId}-${params.scope.clientId}-${params.sourceType}-${params.sourceId}`;
  const started = Date.now();
  const effectiveKey = params.overrideApiKey !== undefined ? params.overrideApiKey.trim() : cfg.apiKey;

  if (!effectiveKey) {
    const error = 'HINDSIGHT_API_KEY is not configured. Memory could not be retained in Hindsight.';
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'retain',
      status: 'error',
      bankId: cfg.bankId,
      documentId,
      queryPreview: params.context,
      durationMs: Date.now() - started,
      errorMessage: error,
    });
    return { success: false, documentId, bankId: cfg.bankId, itemsCount: 0, error };
  }

  const noiseCheck = isTrivialNoiseContent(params.content);
  if (noiseCheck.trivial) {
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'retain',
      status: 'skipped',
      bankId: cfg.bankId,
      documentId,
      queryPreview: params.context,
      durationMs: Date.now() - started,
      errorMessage: noiseCheck.reason,
      metadata: { reason: 'noise_filter' },
    });
    return {
      success: false,
      skipped: true,
      documentId,
      bankId: cfg.bankId,
      itemsCount: 0,
      error: noiseCheck.reason,
    };
  }

  const contentHash = computeContentHash(params.content);
  if (!params.allowDuplicate) {
    const recentDup = db
      .prepare(
        `SELECT document_id FROM hindsight_operations
         WHERE org_id = ? AND user_id = ? AND client_id = ? AND operation = 'retain' AND status = 'success'
           AND metadata_json LIKE ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(
        params.scope.orgId,
        params.scope.userId,
        params.scope.clientId,
        `%${contentHash}%`
      ) as { document_id: string | null } | undefined;

    if (recentDup) {
      logOperation({
        orgId: params.scope.orgId,
        userId: params.scope.userId,
        clientId: params.scope.clientId,
        operation: 'retain',
        status: 'skipped',
        bankId: cfg.bankId,
        documentId: recentDup.document_id || documentId,
        queryPreview: params.context,
        durationMs: Date.now() - started,
        errorMessage: 'Duplicate content already retained for this client.',
        metadata: { reason: 'deduplicated', contentHash },
      });
      return {
        success: true,
        deduplicated: true,
        documentId: recentDup.document_id || documentId,
        bankId: cfg.bankId,
        itemsCount: 0,
      };
    }
  }

  try {
    const client = createHindsightSdkClient(effectiveKey);
    const tags = buildScopeTags(params.scope, [
      `category:${params.category}`,
      `source:${params.sourceType}`,
    ]);

    const res = await client.retain(cfg.bankId, params.content, {
      documentId,
      context: params.context,
      timestamp: params.timestamp || new Date().toISOString(),
      tags,
      observationScopes: 'per_tag',
      metadata: {
        org_id: params.scope.orgId,
        user_id: params.scope.userId,
        client_id: params.scope.clientId,
        client_name: params.clientName,
        category: params.category,
        source_type: params.sourceType,
        source_id: params.sourceId,
      },
      signal: AbortSignal.timeout(15000),
    });

    const durationMs = Date.now() - started;
    if (!res.success) {
      throw new Error('Hindsight retain returned success=false');
    }

    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'retain',
      status: 'success',
      bankId: res.bank_id || cfg.bankId,
      documentId,
      queryPreview: params.context,
      resultCount: res.items_count,
      durationMs,
      metadata: { category: params.category, sourceType: params.sourceType, contentHash },
    });

    return {
      success: true,
      documentId,
      bankId: res.bank_id || cfg.bankId,
      itemsCount: res.items_count,
    };
  } catch (err) {
    const durationMs = Date.now() - started;
    const message = formatHindsightError(err);
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'retain',
      status: 'error',
      bankId: cfg.bankId,
      documentId,
      queryPreview: params.context,
      durationMs,
      errorMessage: message,
    });
    return {
      success: false,
      documentId,
      bankId: cfg.bankId,
      itemsCount: 0,
      error: message,
    };
  }
}

function mapRecallResult(r: RecallResult): MemoryEvidenceItem {
  return {
    id: r.id,
    text: r.text,
    type: r.type || 'world',
    context: r.context ?? null,
    documentId: r.document_id ?? null,
    tags: r.tags ?? [],
    metadata: r.metadata ?? null,
    occurredAt: r.occurred_start ?? null,
    mentionedAt: r.mentioned_at ?? null,
    score: r.scores?.final ?? null,
    semanticScore: r.scores?.semantic ?? null,
    keywordScore: r.scores?.keyword ?? null,
    rerankerScore: r.scores?.reranker ?? null,
  };
}

export async function recallClientMemories(params: {
  scope: ScopeIdentity;
  query: string;
  budget?: 'low' | 'mid' | 'high';
  maxTokens?: number;
}): Promise<{
  success: boolean;
  memories: MemoryEvidenceItem[];
  blockedCount: number;
  entities: Record<string, unknown> | null;
  error?: string;
}> {
  const cfg = getHindsightConfig();
  const started = Date.now();

  if (!cfg.configured) {
    const error = 'HINDSIGHT_API_KEY is not configured. Unable to recall memories from Hindsight.';
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'recall',
      status: 'error',
      bankId: cfg.bankId,
      queryPreview: params.query,
      durationMs: Date.now() - started,
      errorMessage: error,
    });
    return { success: false, memories: [], blockedCount: 0, entities: null, error };
  }

  try {
    const client = createHindsightSdkClient();
    const res = await client.recall(cfg.bankId, params.query, {
      budget: params.budget || 'mid',
      maxTokens: params.maxTokens || 2400,
      tags: buildScopeFilterTags(params.scope),
      tagsMatch: 'all_strict',
      includeEntities: true,
      signal: AbortSignal.timeout(12000),
    });

    const mapped = (res.results || []).map(mapRecallResult);
    const { verified, blockedCount } = verifyScopedMemories(mapped, params.scope);

    if (blockedCount > 0) {
      logOperation({
        orgId: params.scope.orgId,
        userId: params.scope.userId,
        clientId: params.scope.clientId,
        operation: 'recall',
        status: 'blocked',
        bankId: cfg.bankId,
        queryPreview: params.query,
        resultCount: blockedCount,
        durationMs: Date.now() - started,
        errorMessage: `Fail-closed scope guard blocked ${blockedCount} memory item(s) without verified client scope.`,
      });
    }

    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'recall',
      status: 'success',
      bankId: cfg.bankId,
      queryPreview: params.query,
      resultCount: verified.length,
      durationMs: Date.now() - started,
    });

    return {
      success: true,
      memories: verified,
      blockedCount,
      entities: (res.entities as Record<string, unknown> | null) ?? null,
    };
  } catch (err) {
    const durationMs = Date.now() - started;
    const message = formatHindsightError(err);
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'recall',
      status: 'error',
      bankId: cfg.bankId,
      queryPreview: params.query,
      durationMs,
      errorMessage: message,
    });
    return { success: false, memories: [], blockedCount: 0, entities: null, error: message };
  }
}

export async function reflectClientContext(params: {
  scope: ScopeIdentity;
  query: string;
  context?: string;
  budget?: 'low' | 'mid' | 'high';
}): Promise<{
  success: boolean;
  text: string;
  basedOnMemories: MemoryEvidenceItem[];
  blockedCount: number;
  error?: string;
}> {
  const cfg = getHindsightConfig();
  const started = Date.now();

  if (!cfg.configured) {
    const error = 'HINDSIGHT_API_KEY is not configured. Unable to run Hindsight reflect.';
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'reflect',
      status: 'error',
      bankId: cfg.bankId,
      queryPreview: params.query,
      durationMs: Date.now() - started,
      errorMessage: error,
    });
    return { success: false, text: '', basedOnMemories: [], blockedCount: 0, error };
  }

  try {
    const client = createHindsightSdkClient();
    const res = await client.reflect(cfg.bankId, params.query, {
      context: params.context,
      budget: params.budget || 'low',
      tags: buildScopeFilterTags(params.scope),
      tagsMatch: 'all_strict',
      includeFacts: true,
      signal: AbortSignal.timeout(15000),
    });

    type ReflectFactItem = NonNullable<NonNullable<ReflectResponse['based_on']>['memories']>[number];
    const rawFacts: MemoryEvidenceItem[] = (res.based_on?.memories || []).map(
      (f: ReflectFactItem) => ({
        id: f.id || 'fact',
        text: f.text,
        type: f.type || 'observation',
        context: f.context ?? null,
        documentId: f.document_id ?? null,
        tags: f.tags ?? [],
        metadata: f.metadata ?? null,
        occurredAt: f.occurred_start ?? null,
        mentionedAt: f.mentioned_at ?? null,
      })
    );

    const { verified, blockedCount } = verifyScopedMemories(rawFacts, params.scope);

    // Fail-closed: if reflect produced facts that failed scope checks, do not expose unverified text
    if (blockedCount > 0 && verified.length === 0) {
      logOperation({
        orgId: params.scope.orgId,
        userId: params.scope.userId,
        clientId: params.scope.clientId,
        operation: 'reflect',
        status: 'blocked',
        bankId: cfg.bankId,
        queryPreview: params.query,
        resultCount: blockedCount,
        durationMs: Date.now() - started,
        errorMessage: 'Reflect facts failed client scope verification.',
      });
      return {
        success: false,
        text: '',
        basedOnMemories: [],
        blockedCount,
        error: 'Reflect output blocked by client scope isolation verification.',
      };
    }

    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'reflect',
      status: 'success',
      bankId: cfg.bankId,
      queryPreview: params.query,
      resultCount: verified.length,
      durationMs: Date.now() - started,
    });

    return {
      success: true,
      text: res.text,
      basedOnMemories: verified,
      blockedCount,
    };
  } catch (err) {
    const durationMs = Date.now() - started;
    const message = formatHindsightError(err);
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'reflect',
      status: 'error',
      bankId: cfg.bankId,
      queryPreview: params.query,
      durationMs,
      errorMessage: message,
    });
    return { success: false, text: '', basedOnMemories: [], blockedCount: 0, error: message };
  }
}

export async function listClientMemories(params: {
  scope: ScopeIdentity;
  limit?: number;
  offset?: number;
}): Promise<{
  success: boolean;
  items: MemoryEvidenceItem[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  error?: string;
}> {
  const cfg = getHindsightConfig();
  const started = Date.now();
  const limit = Math.min(Math.max(params.limit ?? 25, 1), 100);
  const offset = Math.max(params.offset ?? 0, 0);

  if (!cfg.configured) {
    return {
      success: false,
      items: [],
      total: 0,
      limit,
      offset,
      hasMore: false,
      error: 'HINDSIGHT_API_KEY is not configured.',
    };
  }

  try {
    const client = createHindsightSdkClient();
    const res = await client.listMemories(cfg.bankId, {
      limit,
      offset,
      tags: buildScopeFilterTags(params.scope),
      tagsMatch: 'all_strict',
      signal: AbortSignal.timeout(10000),
    });

    type ListedUnit = ListMemoryUnitsResponse['items'][number];
    const mapped: MemoryEvidenceItem[] = (res.items || []).map((item: ListedUnit) => {
      const extra = item as unknown as { tags?: string[]; metadata?: Record<string, string> };
      return {
        id: item.id,
        text: item.text || '',
        type: item.fact_type || 'world',
        context: item.context ?? null,
        documentId: item.document_id ?? null,
        tags: extra.tags ?? buildScopeFilterTags(params.scope),
        metadata: extra.metadata ?? null,
        mentionedAt: item.mentioned_at ?? null,
        occurredAt: item.date ?? null,
      };
    });

    const { verified } = verifyScopedMemories(mapped, params.scope);
    const total = res.total ?? offset + verified.length;

    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'list',
      status: 'success',
      bankId: cfg.bankId,
      resultCount: verified.length,
      durationMs: Date.now() - started,
    });

    return {
      success: true,
      items: verified,
      total,
      limit,
      offset,
      hasMore: offset + verified.length < total,
    };
  } catch (err) {
    const message = formatHindsightError(err);
    logOperation({
      orgId: params.scope.orgId,
      userId: params.scope.userId,
      clientId: params.scope.clientId,
      operation: 'list',
      status: 'error',
      bankId: cfg.bankId,
      durationMs: Date.now() - started,
      errorMessage: message,
    });
    return {
      success: false,
      items: [],
      total: 0,
      limit,
      offset,
      hasMore: false,
      error: message,
    };
  }
}

export async function deleteClientDocumentsFromHindsight(params: {
  scope: ScopeIdentity;
  documentIds: string[];
}): Promise<{ deleted: number; errors: string[] }> {
  const cfg = getHindsightConfig();
  if (!cfg.configured || params.documentIds.length === 0) {
    return { deleted: 0, errors: [] };
  }

  const client = createHindsightSdkClient();
  let deleted = 0;
  const errors: string[] = [];

  for (const docId of params.documentIds) {
    const started = Date.now();
    try {
      await client.deleteDocument(cfg.bankId, docId, { signal: AbortSignal.timeout(8000) });
      deleted++;
      logOperation({
        orgId: params.scope.orgId,
        userId: params.scope.userId,
        clientId: params.scope.clientId,
        operation: 'delete_document',
        status: 'success',
        bankId: cfg.bankId,
        documentId: docId,
        durationMs: Date.now() - started,
      });
    } catch (err) {
      const msg = formatHindsightError(err);
      errors.push(`${docId}: ${msg}`);
      logOperation({
        orgId: params.scope.orgId,
        userId: params.scope.userId,
        clientId: params.scope.clientId,
        operation: 'delete_document',
        status: 'error',
        bankId: cfg.bankId,
        documentId: docId,
        durationMs: Date.now() - started,
        errorMessage: msg,
      });
    }
  }

  return { deleted, errors };
}
