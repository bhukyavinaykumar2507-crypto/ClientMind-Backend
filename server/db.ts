import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import type {
  AssistantMessageRecord,
  AuthUser,
  ClientRecord,
  FollowupRecord,
  HindsightOperationLog,
  InteractionRecord,
  MeetingBriefRecord,
  MemoryConflictItem,
  MemoryRecordItem,
  OutcomeRecord,
  ProposalRecord,
} from './types.ts';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'clientmind.db');
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'admin',
    org_id TEXT NOT NULL,
    org_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS clients (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    owner_user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    company TEXT NOT NULL,
    industry TEXT NOT NULL,
    contact_name TEXT NOT NULL,
    contact_email TEXT NOT NULL DEFAULT '',
    budget_amount TEXT NOT NULL DEFAULT '',
    budget_currency TEXT NOT NULL DEFAULT 'INR',
    objectives TEXT NOT NULL DEFAULT '',
    requirements TEXT NOT NULL DEFAULT '',
    communication_preferences TEXT NOT NULL DEFAULT '',
    design_preferences TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    is_sample INTEGER NOT NULL DEFAULT 0,
    risk_level TEXT NOT NULL DEFAULT 'low',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS interactions (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    channel TEXT NOT NULL,
    title TEXT NOT NULL,
    raw_content TEXT NOT NULL,
    extracted_facts_json TEXT,
    hindsight_status TEXT NOT NULL DEFAULT 'pending',
    hindsight_document_id TEXT,
    hindsight_error TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS proposals (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    version INTEGER NOT NULL,
    title TEXT NOT NULL,
    executive_summary TEXT NOT NULL,
    scope TEXT NOT NULL,
    deliverables_json TEXT NOT NULL,
    timeline TEXT NOT NULL,
    pricing_estimate TEXT NOT NULL,
    assumptions_json TEXT NOT NULL,
    next_steps_json TEXT NOT NULL,
    outcome_influence_explanation TEXT NOT NULL DEFAULT '',
    generic_baseline_summary TEXT NOT NULL DEFAULT '',
    based_on_memories_json TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    created_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS outcomes (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    proposal_id TEXT,
    outcome_type TEXT NOT NULL,
    reason TEXT NOT NULL,
    client_feedback TEXT NOT NULL DEFAULT '',
    impact_summary TEXT NOT NULL DEFAULT '',
    hindsight_status TEXT NOT NULL DEFAULT 'pending',
    hindsight_document_id TEXT,
    hindsight_error TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS followups (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL,
    due_date TEXT,
    source_interaction_id TEXT,
    confirmed_evidence TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS meeting_briefs (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    brief_json TEXT NOT NULL,
    evidence_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS assistant_messages (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    confirmed_facts_json TEXT NOT NULL DEFAULT '[]',
    assumptions_json TEXT NOT NULL DEFAULT '[]',
    missing_info_json TEXT NOT NULL DEFAULT '[]',
    evidence_json TEXT NOT NULL DEFAULT '[]',
    comparison_no_memory TEXT,
    provider_info TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS hindsight_operations (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    client_id TEXT,
    operation TEXT NOT NULL,
    status TEXT NOT NULL,
    bank_id TEXT NOT NULL,
    document_id TEXT,
    query_preview TEXT,
    result_count INTEGER NOT NULL DEFAULT 0,
    duration_ms INTEGER NOT NULL DEFAULT 0,
    error_message TEXT,
    metadata_json TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS evaluation_runs (
    id TEXT PRIMARY KEY,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    client_id TEXT,
    results_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS memory_records (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    fact_key TEXT NOT NULL,
    fact_value TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    source_type TEXT NOT NULL DEFAULT 'conversation',
    source_label TEXT NOT NULL DEFAULT '',
    source_id TEXT,
    hindsight_document_id TEXT,
    hindsight_status TEXT NOT NULL DEFAULT 'pending',
    freshness_status TEXT NOT NULL DEFAULT 'current',
    expires_at TEXT,
    verified_by_human INTEGER NOT NULL DEFAULT 0,
    confidence_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS memory_conflicts (
    id TEXT PRIMARY KEY,
    client_id TEXT NOT NULL,
    org_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    fact_key TEXT NOT NULL,
    older_memory_id TEXT NOT NULL,
    older_value TEXT NOT NULL,
    older_source TEXT NOT NULL,
    older_timestamp TEXT NOT NULL,
    newer_memory_id TEXT NOT NULL,
    newer_value TEXT NOT NULL,
    newer_source TEXT NOT NULL,
    newer_timestamp TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'unresolved',
    resolution_note TEXT NOT NULL DEFAULT '',
    resolved_by TEXT,
    resolved_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
  );
`);

function ensureColumn(table: string, column: string, definition: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('clients', 'project_description', "TEXT NOT NULL DEFAULT ''");
ensureColumn('clients', 'preferred_technologies', "TEXT NOT NULL DEFAULT ''");
ensureColumn('clients', 'next_followup_date', 'TEXT');
ensureColumn('interactions', 'content_hash', 'TEXT');

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function mapUserRow(row: Record<string, unknown>): AuthUser {
  return {
    id: String(row.id),
    email: String(row.email),
    name: String(row.name),
    role: row.role === 'member' ? 'member' : 'admin',
    orgId: String(row.org_id),
    orgName: String(row.org_name),
    createdAt: String(row.created_at),
  };
}

export function mapClientRow(row: Record<string, unknown>): ClientRecord {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    ownerUserId: String(row.owner_user_id),
    name: String(row.name),
    company: String(row.company),
    industry: String(row.industry),
    contactName: String(row.contact_name),
    contactEmail: String(row.contact_email ?? ''),
    budgetAmount: String(row.budget_amount ?? ''),
    budgetCurrency: String(row.budget_currency ?? 'INR'),
    objectives: String(row.objectives ?? ''),
    requirements: String(row.requirements ?? ''),
    projectDescription: String(row.project_description ?? ''),
    preferredTechnologies: String(row.preferred_technologies ?? ''),
    communicationPreferences: String(row.communication_preferences ?? ''),
    designPreferences: String(row.design_preferences ?? ''),
    nextFollowupDate: (row.next_followup_date as string | null) ?? null,
    status: row.status === 'archived' ? 'archived' : 'active',
    isSample: Number(row.is_sample) === 1,
    riskLevel:
      row.risk_level === 'high' ? 'high' : row.risk_level === 'medium' ? 'medium' : 'low',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapInteractionRow(row: Record<string, unknown>): InteractionRecord {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    channel: (row.channel as InteractionRecord['channel']) || 'note',
    title: String(row.title),
    rawContent: String(row.raw_content),
    extractedFacts: safeJsonParse(row.extracted_facts_json as string | null, null),
    hindsightStatus: (row.hindsight_status as InteractionRecord['hindsightStatus']) || 'pending',
    hindsightDocumentId: (row.hindsight_document_id as string | null) ?? null,
    hindsightError: (row.hindsight_error as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export function mapProposalRow(row: Record<string, unknown>): ProposalRecord {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    version: Number(row.version),
    title: String(row.title),
    executiveSummary: String(row.executive_summary),
    scope: String(row.scope),
    deliverables: safeJsonParse(row.deliverables_json as string, []),
    timeline: String(row.timeline),
    pricingEstimate: String(row.pricing_estimate),
    assumptions: safeJsonParse(row.assumptions_json as string, []),
    nextSteps: safeJsonParse(row.next_steps_json as string, []),
    outcomeInfluenceExplanation: String(row.outcome_influence_explanation ?? ''),
    genericBaselineSummary: String(row.generic_baseline_summary ?? ''),
    basedOnMemories: safeJsonParse(row.based_on_memories_json as string, []),
    status: (row.status as ProposalRecord['status']) || 'draft',
    createdAt: String(row.created_at),
  };
}

export function mapOutcomeRow(row: Record<string, unknown>): OutcomeRecord {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    proposalId: (row.proposal_id as string | null) ?? null,
    outcomeType: row.outcome_type as OutcomeRecord['outcomeType'],
    reason: String(row.reason),
    clientFeedback: String(row.client_feedback ?? ''),
    impactSummary: String(row.impact_summary ?? ''),
    hindsightStatus: (row.hindsight_status as OutcomeRecord['hindsightStatus']) || 'pending',
    hindsightDocumentId: (row.hindsight_document_id as string | null) ?? null,
    hindsightError: (row.hindsight_error as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export function mapFollowupRow(row: Record<string, unknown>): FollowupRecord {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    title: String(row.title),
    category: row.category as FollowupRecord['category'],
    dueDate: (row.due_date as string | null) ?? null,
    sourceInteractionId: (row.source_interaction_id as string | null) ?? null,
    confirmedEvidence: String(row.confirmed_evidence ?? ''),
    status: (row.status as FollowupRecord['status']) || 'open',
    createdAt: String(row.created_at),
  };
}

export function mapBriefRow(row: Record<string, unknown>): MeetingBriefRecord {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    brief: safeJsonParse(row.brief_json as string, {
      clientBackground: '',
      businessGoals: [],
      budget: '',
      requirements: [],
      previousObjections: [],
      outstandingCommitments: [],
      previousDecisions: [],
      potentialRisks: [],
      recommendedQuestions: [],
      suggestedNextActions: [],
      statementEvidence: [],
      missingInformation: [],
    }),
    evidence: safeJsonParse(row.evidence_json as string, []),
    createdAt: String(row.created_at),
  };
}

export function mapAssistantRow(row: Record<string, unknown>): AssistantMessageRecord {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    role: row.role === 'user' ? 'user' : 'assistant',
    content: String(row.content),
    confirmedFacts: safeJsonParse(row.confirmed_facts_json as string, []),
    assumptions: safeJsonParse(row.assumptions_json as string, []),
    missingInformation: safeJsonParse(row.missing_info_json as string, []),
    evidence: safeJsonParse(row.evidence_json as string, []),
    comparisonNoMemory: (row.comparison_no_memory as string | null) ?? null,
    providerInfo: (row.provider_info as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export function mapOperationRow(row: Record<string, unknown>): HindsightOperationLog {
  return {
    id: String(row.id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    clientId: (row.client_id as string | null) ?? null,
    operation: row.operation as HindsightOperationLog['operation'],
    status: row.status as HindsightOperationLog['status'],
    bankId: String(row.bank_id),
    documentId: (row.document_id as string | null) ?? null,
    queryPreview: (row.query_preview as string | null) ?? null,
    resultCount: Number(row.result_count ?? 0),
    durationMs: Number(row.duration_ms ?? 0),
    errorMessage: (row.error_message as string | null) ?? null,
    metadata: safeJsonParse(row.metadata_json as string | null, null),
    createdAt: String(row.created_at),
  };
}

export function mapMemoryRecordRow(row: Record<string, unknown>): MemoryRecordItem {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    factKey: String(row.fact_key),
    factValue: String(row.fact_value),
    category: String(row.category ?? 'general'),
    sourceType: (row.source_type as MemoryRecordItem['sourceType']) || 'conversation',
    sourceLabel: String(row.source_label ?? ''),
    sourceId: (row.source_id as string | null) ?? null,
    hindsightDocumentId: (row.hindsight_document_id as string | null) ?? null,
    hindsightStatus: (row.hindsight_status as MemoryRecordItem['hindsightStatus']) || 'pending',
    freshnessStatus: (row.freshness_status as MemoryRecordItem['freshnessStatus']) || 'current',
    expiresAt: (row.expires_at as string | null) ?? null,
    verifiedByHuman: Number(row.verified_by_human) === 1,
    confidenceNote: String(row.confidence_note ?? ''),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapMemoryConflictRow(row: Record<string, unknown>): MemoryConflictItem {
  return {
    id: String(row.id),
    clientId: String(row.client_id),
    orgId: String(row.org_id),
    userId: String(row.user_id),
    factKey: String(row.fact_key),
    olderMemoryId: String(row.older_memory_id),
    olderValue: String(row.older_value),
    olderSource: String(row.older_source),
    olderTimestamp: String(row.older_timestamp),
    newerMemoryId: String(row.newer_memory_id),
    newerValue: String(row.newer_value),
    newerSource: String(row.newer_source),
    newerTimestamp: String(row.newer_timestamp),
    status: (row.status as MemoryConflictItem['status']) || 'unresolved',
    resolutionNote: String(row.resolution_note ?? ''),
    resolvedBy: (row.resolved_by as string | null) ?? null,
    resolvedAt: (row.resolved_at as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

export function insertSampleClientsForOrg(orgId: string, ownerUserId: string): ClientRecord[] {
  const now = new Date().toISOString();
  const insertClient = db.prepare(`
    INSERT INTO clients (
      id, org_id, owner_user_id, name, company, industry, contact_name, contact_email,
      budget_amount, budget_currency, objectives, requirements, project_description,
      preferred_technologies, communication_preferences, design_preferences, next_followup_date,
      status, is_sample, risk_level, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const aaravId = newId('cli');
  insertClient.run(
    aaravId,
    orgId,
    ownerUserId,
    'Aarav Retail',
    'Aarav Retail Pvt. Ltd.',
    'Indian retail',
    'Aarav Mehta',
    'aarav@aaravretail.example',
    '₹40,000',
    'INR',
    'Generate qualified enquiries from Indian retailers',
    'Business website for Indian retailers with clear lead capture and mobile responsiveness',
    'B2B retail enquiry website tailored to Tier-1 and Tier-2 Indian retailers',
    'React + Tailwind CSS (lightweight, fast mobile load)',
    'Concise async email/WhatsApp updates with transparent scope pricing',
    'Premium minimal design with subtle, restrained animations (not excessive)',
    null,
    'active',
    1,
    'medium',
    now,
    now
  );

  const acmeId = newId('cli');
  insertClient.run(
    acmeId,
    orgId,
    ownerUserId,
    'Acme Digital',
    'Acme Digital Solutions',
    'Digital Services',
    'Rohan Kulkarni',
    'rohan@acmedigital.example',
    '₹50,000',
    'INR',
    'Launch high-converting service website within a strict 30-day delivery timeline',
    'Modern React web application, strictly avoid WordPress, fast turnaround within 30 days',
    'Custom interactive React marketing and lead portal delivered in under 30 days',
    'React (strictly avoid WordPress)',
    'Direct Slack/email checkpoints twice a week',
    'Clean product-led SaaS visual style with clear call-to-action flows',
    null,
    'active',
    1,
    'low',
    now,
    now
  );

  const kaveriId = newId('cli');
  insertClient.run(
    kaveriId,
    orgId,
    ownerUserId,
    'Kaveri Organics',
    'Kaveri Organics D2C',
    'Organic Food & Wellness',
    'Priya Nair',
    'priya@kaveriorganics.example',
    '₹1,25,000',
    'INR',
    'Launch D2C subscription storefront and regional distributor portal',
    'Custom e-commerce storefront, subscription billing, bilingual English/Hindi product pages',
    'Direct-to-consumer organic grocery subscription and distributor ordering experience',
    'Next.js / React + Stripe / Razorpay Subscriptions',
    'Weekly Friday afternoon video review + shared Notion tracker',
    'Warm editorial typography with clean botanical product photography',
    null,
    'active',
    1,
    'low',
    now,
    now
  );

  const rows = db
    .prepare('SELECT * FROM clients WHERE id IN (?, ?, ?)')
    .all(aaravId, acmeId, kaveriId) as Record<string, unknown>[];
  return rows.map(mapClientRow);
}

export function seedSampleClientsForOrg(orgId: string, ownerUserId: string): void {
  const existing = db
    .prepare('SELECT COUNT(*) as cnt FROM clients WHERE org_id = ? AND owner_user_id = ?')
    .get(orgId, ownerUserId) as { cnt: number };

  if (existing.cnt > 0) return;
  insertSampleClientsForOrg(orgId, ownerUserId);
}
