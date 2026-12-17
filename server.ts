import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Request, Response } from 'express';
import { z } from 'zod';
import {
  createUserAccount,
  extractBearerUser,
  getEnvPasscode,
  getUserByEmail,
  getUserCount,
  requireAuth,
  signToken,
  verifyPassword,
} from './server/auth.ts';
import type { AuthenticatedRequest } from './server/auth.ts';
import {
  db,
  mapAssistantRow,
  mapBriefRow,
  mapClientRow,
  mapFollowupRow,
  mapInteractionRow,
  mapOperationRow,
  mapOutcomeRow,
  mapProposalRow,
  newId,
  safeJsonParse,
} from './server/db.ts';
import {
  checkHindsightHealth,
  deleteClientDocumentsFromHindsight,
  getHindsightConfig,
  listClientMemories,
  recallClientMemories,
  reflectClientContext,
  retainClientMemory,
} from './server/services/hindsightService.ts';
import {
  extractInteractionFacts,
  extractQuickClientIntake,
  generateAssistantResponse,
  generateBeforeAfterComparison,
  generateMeetingBrief,
  generateRelationshipIntelligence,
  generateSmartProposal,
  getLlmStatus,
} from './server/services/llmService.ts';
import {
  computeMemoryScorecard,
  runEndToEndVerification,
  runEvaluationSuite,
} from './server/services/evaluationService.ts';
import type { ClientRecord, MemoryEvidenceItem, OutcomeLoopStage } from './server/types.ts';

const app = express();
app.set('trust proxy', true);
app.use(express.json({ limit: '1mb' }));

function getOwnedClient(clientId: string, userId: string, orgId: string): ClientRecord | null {
  const row = db
    .prepare('SELECT * FROM clients WHERE id = ? AND owner_user_id = ? AND org_id = ?')
    .get(clientId, userId, orgId) as Record<string, unknown> | undefined;
  return row ? mapClientRow(row) : null;
}

function enrichMemoryEvidence(params: {
  memories: MemoryEvidenceItem[];
  clientName: string;
  recallSuccess: boolean;
  recallError?: string;
  influences?: Array<{ memoryId: string; influenceExplanation: string }>;
  citedIds?: string[];
  fallbackInfluence: string;
}): MemoryEvidenceItem[] {
  const influenceMap = new Map(
    (params.influences || []).map((inf) => [inf.memoryId, inf.influenceExplanation])
  );
  const citedSet = new Set(params.citedIds || []);
  const opStatus = params.recallSuccess
    ? 'Hindsight recall: succeeded (all_strict)'
    : `Hindsight recall: failed${params.recallError ? ` (${params.recallError})` : ''}`;

  return params.memories.map((m) => ({
    ...m,
    clientName: m.metadata?.client_name || m.clientName || params.clientName,
    sourceInteraction: m.context || m.documentId || `Hindsight ${m.type} unit`,
    operationStatus: opStatus,
    influenceExplanation:
      influenceMap.get(m.id) ||
      (citedSet.has(m.id)
        ? 'Directly cited to ground confirmed facts in this generated response.'
        : params.fallbackInfluence),
  }));
}

// ============================================================================
// Health & Status
// ============================================================================
app.get('/api/health', async (_req: Request, res: Response) => {
  const hindsight = await checkHindsightHealth();
  const llm = getLlmStatus();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    database: 'sqlite',
    hindsight,
    llm,
  });
});

// ============================================================================
// Authentication & Workspace Bootstrap
// ============================================================================
app.get('/api/auth/status', (req: Request, res: Response) => {
  const user = extractBearerUser(req);
  const totalUsers = getUserCount();
  const envPasscodeConfigured = Boolean(getEnvPasscode());

  res.json({
    authenticated: Boolean(user),
    user,
    requiresBootstrap: totalUsers === 0 && !envPasscodeConfigured,
    passcodeEnabled: envPasscodeConfigured,
  });
});

const BootstrapSchema = z.object({
  name: z.string().min(1).max(80),
  email: z.string().email().max(120),
  password: z.string().min(6).max(128),
  orgName: z.string().min(1).max(80).optional(),
});

app.post('/api/auth/bootstrap', (req: Request, res: Response) => {
  if (getUserCount() > 0 || getEnvPasscode()) {
    res.status(403).json({
      error: 'Workspace admin already configured. Please sign in instead.',
    });
    return;
  }

  const parsed = BootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid setup details', details: parsed.error.flatten() });
    return;
  }

  const user = createUserAccount({
    name: parsed.data.name,
    email: parsed.data.email,
    password: parsed.data.password,
    orgName: parsed.data.orgName || process.env.HINDSIGHT_ORG || 'ClientMind AI',
    role: 'admin',
  });

  const token = signToken(user);
  res.status(201).json({ token, user });
});

const LoginSchema = z.object({
  email: z.string().email().max(120).optional(),
  password: z.string().min(1).max(128),
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid login payload' });
    return;
  }

  const envPasscode = getEnvPasscode();
  if (envPasscode && parsed.data.password === envPasscode) {
    const email = (parsed.data.email || 'admin@clientmind.ai').toLowerCase().trim();
    let existing = getUserByEmail(email);
    if (!existing) {
      const created = createUserAccount({
        name: 'Workspace Admin',
        email,
        password: parsed.data.password,
        orgName: process.env.HINDSIGHT_ORG || 'ClientMind AI',
        role: 'admin',
      });
      const token = signToken(created);
      res.json({ token, user: created });
      return;
    }
    const { passwordHash: _ph, ...user } = existing;
    const token = signToken(user);
    res.json({ token, user });
    return;
  }

  if (!parsed.data.email) {
    res.status(400).json({ error: 'Email is required.' });
    return;
  }

  const found = getUserByEmail(parsed.data.email);
  if (!found || !verifyPassword(parsed.data.password, found.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const { passwordHash: _ph, ...user } = found;
  const token = signToken(user);
  res.json({ token, user });
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const parsed = BootstrapSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid registration fields', details: parsed.error.flatten() });
    return;
  }

  if (getUserByEmail(parsed.data.email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const user = createUserAccount({
    name: parsed.data.name,
    email: parsed.data.email,
    password: parsed.data.password,
    orgName: parsed.data.orgName || `${parsed.data.name} Workspace`,
    role: 'admin',
  });
  const token = signToken(user);
  res.status(201).json({ token, user });
});

// ============================================================================
// Settings & Live System Diagnostics (non-secret only)
// ============================================================================
app.get('/api/settings', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const hindsight = await checkHindsightHealth({ orgId: user.orgId, userId: user.id });
  const llm = getLlmStatus();
  const cfg = getHindsightConfig();

  res.json({
    organisation: user.orgName,
    orgId: user.orgId,
    bankId: cfg.bankId,
    hindsight,
    llm,
    isolationModel: {
      strategy: 'Bank + Strict Tag Scopes (org + user + client) + Backend Fail-Closed Guard',
      tagsMatch: 'all_strict',
    },
  });
});

// ============================================================================
// Executive Dashboard (100% real aggregated DB + Hindsight op data)
// ============================================================================
app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;

  const clients = (
    db
      .prepare('SELECT * FROM clients WHERE owner_user_id = ? AND org_id = ? ORDER BY updated_at DESC')
      .all(user.id, user.orgId) as Record<string, unknown>[]
  ).map(mapClientRow);

  const activeClients = clients.filter((c) => c.status === 'active');

  const proposals = (
    db
      .prepare('SELECT * FROM proposals WHERE user_id = ? AND org_id = ? ORDER BY created_at DESC')
      .all(user.id, user.orgId) as Record<string, unknown>[]
  ).map(mapProposalRow);

  const outcomes = (
    db
      .prepare('SELECT * FROM outcomes WHERE user_id = ? AND org_id = ? ORDER BY created_at DESC')
      .all(user.id, user.orgId) as Record<string, unknown>[]
  ).map(mapOutcomeRow);

  const interactions = (
    db
      .prepare(
        'SELECT * FROM interactions WHERE user_id = ? AND org_id = ? ORDER BY created_at DESC LIMIT 8'
      )
      .all(user.id, user.orgId) as Record<string, unknown>[]
  ).map(mapInteractionRow);

  const followups = (
    db
      .prepare(
        "SELECT * FROM followups WHERE user_id = ? AND org_id = ? AND status = 'open' ORDER BY COALESCE(due_date, '9999-12-31') ASC LIMIT 8"
      )
      .all(user.id, user.orgId) as Record<string, unknown>[]
  ).map(mapFollowupRow);

  const memoryOps = (
    db
      .prepare(
        'SELECT * FROM hindsight_operations WHERE user_id = ? AND org_id = ? ORDER BY created_at DESC LIMIT 12'
      )
      .all(user.id, user.orgId) as Record<string, unknown>[]
  ).map(mapOperationRow);

  const wonCount =
    proposals.filter((p) => p.status === 'accepted' || p.status === 'won').length +
    outcomes.filter((o) => o.outcomeType === 'deal_won' || o.outcomeType === 'proposal_accepted')
      .length;

  const lostCount =
    proposals.filter((p) => p.status === 'rejected' || p.status === 'lost').length +
    outcomes.filter((o) => o.outcomeType === 'deal_lost' || o.outcomeType === 'proposal_rejected')
      .length;

  const activeOpportunities = activeClients.length;

  // Compute AI-generated insights grounded strictly in real records
  const insights: Array<{ clientId: string; clientName: string; title: string; detail: string; type: string }> = [];
  for (const client of activeClients) {
    const clientOutcomes = outcomes.filter((o) => o.clientId === client.id);
    const clientInteractions = interactions.filter((i) => i.clientId === client.id);
    const rejected = clientOutcomes.find((o) => o.outcomeType === 'proposal_rejected');
    if (rejected) {
      insights.push({
        clientId: client.id,
        clientName: client.name,
        title: 'Outcome Learning Available',
        detail: `Previous proposal rejected: "${rejected.reason}". Revised proposals should stay within ${client.budgetAmount || 'stated budget'}.`,
        type: 'warning',
      });
    } else if (clientInteractions.length === 0) {
      insights.push({
        clientId: client.id,
        clientName: client.name,
        title: 'No Retained Conversations Yet',
        detail: `Capture an interaction for ${client.name} to retain client context in Hindsight.`,
        type: 'action',
      });
    } else {
      const retainedCount = clientInteractions.filter((i) => i.hindsightStatus === 'retained').length;
      insights.push({
        clientId: client.id,
        clientName: client.name,
        title: 'Context Active in Hindsight',
        detail: `${retainedCount}/${clientInteractions.length} interaction(s) retained for ${client.name}. Ready for contextual briefs and proposals.`,
        type: 'info',
      });
    }
  }

  // Activity by day/operation chart series (real counts from hindsight_operations)
  const opBreakdown = ['retain', 'recall', 'reflect'].map((op) => ({
    operation: op.charAt(0).toUpperCase() + op.slice(1),
    success: memoryOps.filter((m) => m.operation === op && m.status === 'success').length,
    error: memoryOps.filter((m) => m.operation === op && m.status !== 'success').length,
  }));

  const clientMap = Object.fromEntries(clients.map((c) => [c.id, c.name]));

  res.json({
    metrics: {
      totalClients: clients.length,
      activeOpportunities,
      wonProposals: wonCount,
      lostProposals: lostCount,
      openCommitments: followups.length,
      retainedMemoriesCount: memoryOps.filter(
        (m) => m.operation === 'retain' && m.status === 'success'
      ).length,
    },
    recentInteractions: interactions.map((i) => ({
      ...i,
      clientName: clientMap[i.clientId] || 'Client',
    })),
    upcomingCommitments: followups.map((f) => ({
      ...f,
      clientName: clientMap[f.clientId] || 'Client',
    })),
    recentMemoryActivity: memoryOps.map((m) => ({
      ...m,
      clientName: m.clientId ? clientMap[m.clientId] || 'Client' : 'System',
    })),
    riskIndicators: activeClients.map((c) => ({
      clientId: c.id,
      clientName: c.name,
      company: c.company,
      riskLevel: c.riskLevel,
      isSample: c.isSample,
      openFollowups: followups.filter((f) => f.clientId === c.id).length,
      rejectedOutcomes: outcomes.filter(
        (o) => o.clientId === c.id && (o.outcomeType === 'proposal_rejected' || o.outcomeType === 'deal_lost')
      ).length,
    })),
    insights,
    opBreakdown,
  });
});

// ============================================================================
// Clients CRUD + Profile Retention
// ============================================================================
const ClientInputSchema = z.object({
  name: z.string().min(1).max(120),
  company: z.string().min(1).max(140),
  industry: z.string().min(1).max(100),
  contactName: z.string().min(1).max(100),
  contactEmail: z.string().max(140).optional().default(''),
  budgetAmount: z.string().max(80).optional().default(''),
  budgetCurrency: z.string().max(16).optional().default('INR'),
  objectives: z.string().max(1000).optional().default(''),
  requirements: z.string().max(2000).optional().default(''),
  communicationPreferences: z.string().max(800).optional().default(''),
  designPreferences: z.string().max(800).optional().default(''),
  riskLevel: z.enum(['low', 'medium', 'high']).optional().default('low'),
});

app.get('/api/clients', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const includeArchived = req.query.includeArchived === 'true';
  const rows = db
    .prepare(
      includeArchived
        ? 'SELECT * FROM clients WHERE owner_user_id = ? AND org_id = ? ORDER BY updated_at DESC'
        : "SELECT * FROM clients WHERE owner_user_id = ? AND org_id = ? AND status = 'active' ORDER BY updated_at DESC"
    )
    .all(user.id, user.orgId) as Record<string, unknown>[];

  res.json({ clients: rows.map(mapClientRow) });
});

app.post('/api/clients', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const parsed = ClientInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid client data', details: parsed.error.flatten() });
    return;
  }

  const id = newId('cli');
  const now = new Date().toISOString();
  const d = parsed.data;

  db.prepare(
    `INSERT INTO clients (
      id, org_id, owner_user_id, name, company, industry, contact_name, contact_email,
      budget_amount, budget_currency, objectives, requirements, communication_preferences,
      design_preferences, status, is_sample, risk_level, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', 0, ?, ?, ?)`
  ).run(
    id,
    user.orgId,
    user.id,
    d.name.trim(),
    d.company.trim(),
    d.industry.trim(),
    d.contactName.trim(),
    d.contactEmail.trim(),
    d.budgetAmount.trim(),
    d.budgetCurrency.trim(),
    d.objectives.trim(),
    d.requirements.trim(),
    d.communicationPreferences.trim(),
    d.designPreferences.trim(),
    d.riskLevel,
    now,
    now
  );

  // Retain client baseline profile in Hindsight if configured (honest status returned)
  const retainContent = [
    `Client Profile Created: ${d.name} (${d.company}) in ${d.industry}.`,
    `Primary Contact: ${d.contactName}.`,
    d.budgetAmount ? `Budget: ${d.budgetAmount} (${d.budgetCurrency}).` : '',
    d.objectives ? `Objectives: ${d.objectives}.` : '',
    d.requirements ? `Requirements: ${d.requirements}.` : '',
    d.designPreferences ? `Design Preferences: ${d.designPreferences}.` : '',
    d.communicationPreferences ? `Communication Preferences: ${d.communicationPreferences}.` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const hindsightResult = await retainClientMemory({
    scope: { orgId: user.orgId, userId: user.id, clientId: id },
    clientName: d.name,
    content: retainContent,
    context: `Client profile created for ${d.name}`,
    category: 'profile',
    sourceType: 'profile',
    sourceId: id,
    timestamp: now,
  });

  const client = getOwnedClient(id, user.id, user.orgId);
  res.status(201).json({ client, hindsightResult });
});

app.get('/api/clients/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const interactions = (
    db
      .prepare('SELECT * FROM interactions WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
      .all(client.id, user.orgId) as Record<string, unknown>[]
  ).map(mapInteractionRow);

  const proposals = (
    db
      .prepare('SELECT * FROM proposals WHERE client_id = ? AND org_id = ? ORDER BY version DESC')
      .all(client.id, user.orgId) as Record<string, unknown>[]
  ).map(mapProposalRow);

  const outcomes = (
    db
      .prepare('SELECT * FROM outcomes WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
      .all(client.id, user.orgId) as Record<string, unknown>[]
  ).map(mapOutcomeRow);

  const followups = (
    db
      .prepare('SELECT * FROM followups WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
      .all(client.id, user.orgId) as Record<string, unknown>[]
  ).map(mapFollowupRow);

  res.json({ client, interactions, proposals, outcomes, followups });
});

const ClientPatchSchema = ClientInputSchema.partial().extend({
  status: z.enum(['active', 'archived']).optional(),
});

app.patch('/api/clients/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const parsed = ClientPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update payload', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE clients SET
      name = ?, company = ?, industry = ?, contact_name = ?, contact_email = ?,
      budget_amount = ?, budget_currency = ?, objectives = ?, requirements = ?,
      communication_preferences = ?, design_preferences = ?, status = ?, risk_level = ?, updated_at = ?
     WHERE id = ? AND owner_user_id = ? AND org_id = ?`
  ).run(
    d.name ?? client.name,
    d.company ?? client.company,
    d.industry ?? client.industry,
    d.contactName ?? client.contactName,
    d.contactEmail ?? client.contactEmail,
    d.budgetAmount ?? client.budgetAmount,
    d.budgetCurrency ?? client.budgetCurrency,
    d.objectives ?? client.objectives,
    d.requirements ?? client.requirements,
    d.communicationPreferences ?? client.communicationPreferences,
    d.designPreferences ?? client.designPreferences,
    d.status ?? client.status,
    d.riskLevel ?? client.riskLevel,
    now,
    client.id,
    user.id,
    user.orgId
  );

  res.json({ client: getOwnedClient(client.id, user.id, user.orgId) });
});

app.delete('/api/clients/:id', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  // Collect all retained Hindsight document IDs for this client
  const interactionDocs = db
    .prepare(
      'SELECT hindsight_document_id FROM interactions WHERE client_id = ? AND hindsight_document_id IS NOT NULL'
    )
    .all(client.id) as Array<{ hindsight_document_id: string }>;
  const outcomeDocs = db
    .prepare(
      'SELECT hindsight_document_id FROM outcomes WHERE client_id = ? AND hindsight_document_id IS NOT NULL'
    )
    .all(client.id) as Array<{ hindsight_document_id: string }>;
  const extraDocs = db
    .prepare(
      'SELECT DISTINCT document_id FROM hindsight_operations WHERE client_id = ? AND document_id IS NOT NULL'
    )
    .all(client.id) as Array<{ document_id: string }>;

  const docIds = Array.from(
    new Set([
      ...interactionDocs.map((d) => d.hindsight_document_id),
      ...outcomeDocs.map((d) => d.hindsight_document_id),
      ...extraDocs.map((d) => d.document_id),
    ])
  );

  const hindsightCleanup = await deleteClientDocumentsFromHindsight({
    scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
    documentIds: docIds,
  });

  db.prepare('DELETE FROM clients WHERE id = ? AND owner_user_id = ? AND org_id = ?').run(
    client.id,
    user.id,
    user.orgId
  );

  res.json({ deleted: true, hindsightCleanup });
});

// ============================================================================
// Interaction Capture -> AI Fact Extraction -> Hindsight Retain
// ============================================================================
const InteractionInputSchema = z.object({
  channel: z.enum(['meeting', 'call', 'email', 'chat', 'note']).default('meeting'),
  title: z.string().min(1).max(160),
  rawContent: z.string().min(5).max(10000),
});

app.get('/api/clients/:id/interactions', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM interactions WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
    .all(client.id, user.orgId) as Record<string, unknown>[];
  res.json({ interactions: rows.map(mapInteractionRow) });
});

app.post('/api/clients/:id/interactions', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const parsed = InteractionInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid interaction data', details: parsed.error.flatten() });
    return;
  }

  const interactionId = newId('int');
  const now = new Date().toISOString();

  // 1. Extract structured facts via LLM (with graceful fallback if LLM unavailable)
  let extractedFacts = null;
  let llmWarning: string | null = null;
  let providerInfo: string | null = null;
  try {
    const extraction = await extractInteractionFacts({
      client,
      title: parsed.data.title,
      channel: parsed.data.channel,
      rawContent: parsed.data.rawContent,
    });
    extractedFacts = extraction.facts;
    providerInfo = extraction.providerInfo;
  } catch (err) {
    llmWarning = err instanceof Error ? err.message : 'Fact extraction unavailable';
  }

  // 2. Retain full interaction + extracted facts into Hindsight Cloud
  const retainPayload = extractedFacts
    ? `Interaction (${parsed.data.channel} — ${parsed.data.title}) with ${client.name} (${client.company}):\nSummary: ${extractedFacts.summary}\n${extractedFacts.budget ? `Budget: ${extractedFacts.budget}\n` : ''}${extractedFacts.requirements.length ? `Requirements: ${extractedFacts.requirements.join('; ')}\n` : ''}${extractedFacts.preferences.length ? `Preferences: ${extractedFacts.preferences.join('; ')}\n` : ''}${extractedFacts.objections.length ? `Objections: ${extractedFacts.objections.join('; ')}\n` : ''}Raw Notes:\n${parsed.data.rawContent}`
    : `Interaction (${parsed.data.channel} — ${parsed.data.title}) with ${client.name} (${client.company}):\n${parsed.data.rawContent}`;

  const retainRes = await retainClientMemory({
    scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
    clientName: client.name,
    content: retainPayload,
    context: `${parsed.data.channel}: ${parsed.data.title}`,
    category: extractedFacts?.category || 'interaction',
    sourceType: 'interaction',
    sourceId: interactionId,
    timestamp: now,
  });

  const hindsightStatus = retainRes.success ? 'retained' : 'failed';

  db.prepare(
    `INSERT INTO interactions (
      id, client_id, org_id, user_id, channel, title, raw_content,
      extracted_facts_json, hindsight_status, hindsight_document_id, hindsight_error, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    interactionId,
    client.id,
    user.orgId,
    user.id,
    parsed.data.channel,
    parsed.data.title.trim(),
    parsed.data.rawContent.trim(),
    extractedFacts ? JSON.stringify(extractedFacts) : null,
    hindsightStatus,
    retainRes.documentId,
    retainRes.error ?? null,
    now
  );

  // 3. Create follow-up items ONLY for explicit confirmed commitments
  const createdFollowups: string[] = [];
  if (extractedFacts?.commitments?.length) {
    const insertFollowup = db.prepare(
      `INSERT INTO followups (
        id, client_id, org_id, user_id, title, category, due_date,
        source_interaction_id, confirmed_evidence, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)`
    );
    for (const c of extractedFacts.commitments) {
      if (c.confirmed && c.title.trim()) {
        const fId = newId('fup');
        insertFollowup.run(
          fId,
          client.id,
          user.orgId,
          user.id,
          c.title.trim(),
          'deliverable',
          c.dueDate || null,
          interactionId,
          parsed.data.title,
          now
        );
        createdFollowups.push(fId);
      }
    }
  }

  // Update client timestamp
  db.prepare('UPDATE clients SET updated_at = ? WHERE id = ?').run(now, client.id);

  const savedRow = db.prepare('SELECT * FROM interactions WHERE id = ?').get(interactionId) as Record<
    string,
    unknown
  >;

  res.status(201).json({
    interaction: mapInteractionRow(savedRow),
    hindsight: retainRes,
    createdFollowupsCount: createdFollowups.length,
    providerInfo,
    llmWarning,
  });
});

app.post(
  '/api/clients/:id/interactions/:interactionId/retry-retain',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM interactions WHERE id = ? AND client_id = ? AND org_id = ?')
      .get(String(req.params.interactionId), client.id, user.orgId) as
      | Record<string, unknown>
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Interaction not found' });
      return;
    }

    const interaction = mapInteractionRow(row);
    const retainRes = await retainClientMemory({
      scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
      clientName: client.name,
      content: `Interaction (${interaction.channel} — ${interaction.title}) with ${client.name}:\n${interaction.rawContent}`,
      context: `${interaction.channel}: ${interaction.title}`,
      category: interaction.extractedFacts?.category || 'interaction',
      sourceType: 'interaction',
      sourceId: interaction.id,
      timestamp: interaction.createdAt,
    });

    db.prepare(
      'UPDATE interactions SET hindsight_status = ?, hindsight_document_id = ?, hindsight_error = ? WHERE id = ?'
    ).run(
      retainRes.success ? 'retained' : 'failed',
      retainRes.documentId,
      retainRes.error ?? null,
      interaction.id
    );

    const updated = db.prepare('SELECT * FROM interactions WHERE id = ?').get(interaction.id) as Record<
      string,
      unknown
    >;

    res.json({ interaction: mapInteractionRow(updated), hindsight: retainRes });
  }
);

// ============================================================================
// AI Client Assistant (Hindsight Recall + Reflect + Grounded LLM)
// ============================================================================
app.get('/api/clients/:id/assistant', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const rows = db
    .prepare(
      'SELECT * FROM assistant_messages WHERE client_id = ? AND org_id = ? AND user_id = ? ORDER BY created_at ASC'
    )
    .all(client.id, user.orgId, user.id) as Record<string, unknown>[];

  res.json({ messages: rows.map(mapAssistantRow) });
});

const AssistantAskSchema = z.object({
  question: z.string().min(2).max(2000),
  includeComparison: z.boolean().optional().default(true),
  useReflect: z.boolean().optional().default(true),
});

app.post('/api/clients/:id/assistant', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const parsed = AssistantAskSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid question payload' });
    return;
  }

  const scope = { orgId: user.orgId, userId: user.id, clientId: client.id };
  const userMsgId = newId('msg');
  const now = new Date().toISOString();
  const questionText = parsed.data.question.trim();

  db.prepare(
    `INSERT INTO assistant_messages (
      id, client_id, org_id, user_id, role, content, created_at
    ) VALUES (?, ?, ?, ?, 'user', ?, ?)`
  ).run(userMsgId, client.id, user.orgId, user.id, questionText, now);

  // Detect explicit "remember / save / note" directives and persist as an interaction + Hindsight memory
  let retainedNewMemory = false;
  let retainSuccess = false;
  let retainError: string | undefined;
  const isMemoryDirective =
    questionText.length > 20 &&
    /\b(remember\s+(these|this|that|for)|save\s+(these|this|that)|note\s+that|keep\s+in\s+mind)\b/i.test(
      questionText
    );

  if (isMemoryDirective) {
    let extractedFacts = null;
    try {
      const ext = await extractInteractionFacts({
        client,
        title: 'Assistant Memory Directive',
        channel: 'chat',
        rawContent: questionText,
      });
      extractedFacts = ext.facts;
    } catch {
      // Proceed with raw content retention if LLM extraction is unavailable
    }

    const intId = newId('int');
    const retainRes = await retainClientMemory({
      scope,
      clientName: client.name,
      content: `Direct Client Note for ${client.name}: ${questionText}`,
      context: 'assistant: memory directive',
      category: extractedFacts?.category || 'requirements',
      sourceType: 'interaction',
      sourceId: intId,
      timestamp: now,
    });

    retainedNewMemory = true;
    retainSuccess = retainRes.success;
    retainError = retainRes.error;

    db.prepare(
      `INSERT INTO interactions (
        id, client_id, org_id, user_id, channel, title, raw_content,
        extracted_facts_json, hindsight_status, hindsight_document_id, hindsight_error, created_at
      ) VALUES (?, ?, ?, ?, 'chat', ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      intId,
      client.id,
      user.orgId,
      user.id,
      'Assistant Memory Directive',
      questionText,
      extractedFacts ? JSON.stringify(extractedFacts) : null,
      retainRes.success ? 'retained' : 'failed',
      retainRes.documentId,
      retainRes.error ?? null,
      now
    );

    if (extractedFacts?.budget && !client.budgetAmount) {
      db.prepare('UPDATE clients SET budget_amount = ?, updated_at = ? WHERE id = ?').run(
        extractedFacts.budget,
        now,
        client.id
      );
      client.budgetAmount = extractedFacts.budget;
    }
  }

  // 1. Recall memories strictly scoped to this client
  const recallRes = await recallClientMemories({
    scope,
    query: questionText,
    budget: 'mid',
  });

  // 2. Optionally run Hindsight reflect for synthesized context
  let reflectSummary: string | undefined;
  let reflectError: string | undefined;
  if (parsed.data.useReflect && recallRes.success) {
    const reflectRes = await reflectClientContext({
      scope,
      query: questionText,
      context: `Answering question about client ${client.name} (${client.company})`,
      budget: 'low',
    });
    if (reflectRes.success && reflectRes.text) {
      reflectSummary = reflectRes.text;
    } else {
      reflectError = reflectRes.error;
    }
  }

  // 3. Call LLM grounded strictly in recalled evidence
  try {
    const llmOut = await generateAssistantResponse({
      client,
      question: isMemoryDirective
        ? `${questionText}\n[System note: This input was logged as a client interaction. Hindsight retain status: ${
            retainSuccess ? 'retained successfully' : `failed (${retainError || 'error'})`
          }. Confirm clearly which facts were captured and report Hindsight status accurately.]`
        : questionText,
      memories: recallRes.memories,
      reflectSummary,
      includeNoMemoryComparison: parsed.data.includeComparison,
    });

    const enrichedEvidence = enrichMemoryEvidence({
      memories: recallRes.memories,
      clientName: client.name,
      recallSuccess: recallRes.success,
      recallError: recallRes.error,
      influences: llmOut.evidenceInfluences,
      citedIds: llmOut.citedEvidenceIds,
      fallbackInfluence: 'Retrieved by scoped Hindsight query as supporting client context.',
    });

    const assistantMsgId = newId('msg');
    const replyTime = new Date().toISOString();
    db.prepare(
      `INSERT INTO assistant_messages (
        id, client_id, org_id, user_id, role, content,
        confirmed_facts_json, assumptions_json, missing_info_json,
        evidence_json, comparison_no_memory, provider_info, created_at
      ) VALUES (?, ?, ?, ?, 'assistant', ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      assistantMsgId,
      client.id,
      user.orgId,
      user.id,
      llmOut.answer,
      JSON.stringify(llmOut.confirmedFacts),
      JSON.stringify(llmOut.assumptions),
      JSON.stringify(llmOut.missingInformation),
      JSON.stringify(enrichedEvidence),
      llmOut.comparisonNoMemory,
      llmOut.providerInfo,
      replyTime
    );

    const savedAssistant = db
      .prepare('SELECT * FROM assistant_messages WHERE id = ?')
      .get(assistantMsgId) as Record<string, unknown>;

    res.json({
      message: mapAssistantRow(savedAssistant),
      hindsightStatus: {
        recallSuccess: recallRes.success,
        recallError: recallRes.error,
        blockedCrossClientCount: recallRes.blockedCount,
        reflectUsed: Boolean(reflectSummary),
        reflectError,
        retainedNewMemory,
        retainSuccess,
        retainError,
      },
    });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Assistant reasoning failed.',
      hindsightStatus: {
        recallSuccess: recallRes.success,
        recallError: recallRes.error,
        retainedNewMemory,
        retainSuccess,
        retainError,
      },
    });
  }
});

const SaveAssistantMemorySchema = z.object({
  content: z.string().min(3).max(2000),
  category: z.string().max(40).default('insight'),
});

app.post(
  '/api/clients/:id/assistant/save-memory',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }
    const parsed = SaveAssistantMemorySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid memory content' });
      return;
    }
    const noteId = newId('note');
    const retainRes = await retainClientMemory({
      scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
      clientName: client.name,
      content: parsed.data.content.trim(),
      context: `Saved assistant note for ${client.name}`,
      category: parsed.data.category,
      sourceType: 'assistant_note',
      sourceId: noteId,
    });

    if (!retainRes.success) {
      res.status(502).json({ error: retainRes.error || 'Failed to retain memory in Hindsight' });
      return;
    }
    res.status(201).json({ retained: true, hindsight: retainRes });
  }
);

// ============================================================================
// Hindsight Memory Explorer
// ============================================================================
app.get('/api/memory/explorer', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : '';
  const health = await checkHindsightHealth({ orgId: user.orgId, userId: user.id });

  const ops = (
    clientId
      ? (db
          .prepare(
            'SELECT * FROM hindsight_operations WHERE user_id = ? AND org_id = ? AND (client_id = ? OR client_id IS NULL) ORDER BY created_at DESC LIMIT 40'
          )
          .all(user.id, user.orgId, clientId) as Record<string, unknown>[])
      : (db
          .prepare(
            'SELECT * FROM hindsight_operations WHERE user_id = ? AND org_id = ? ORDER BY created_at DESC LIMIT 40'
          )
          .all(user.id, user.orgId) as Record<string, unknown>[])
  ).map(mapOperationRow);

  let memoriesResult: Awaited<ReturnType<typeof listClientMemories>> = {
    success: false,
    items: [],
    total: 0,
    error: clientId ? undefined : 'Select a client to inspect their isolated Hindsight memories.',
  };

  if (clientId) {
    const client = getOwnedClient(clientId, user.id, user.orgId);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }
    memoriesResult = await listClientMemories({
      scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
      limit: 50,
    });
  }

  res.json({
    health,
    memories: memoriesResult.items,
    totalMemories: memoriesResult.total,
    memoriesError: memoriesResult.error,
    operations: ops,
  });
});

const RecallTestSchema = z.object({
  clientId: z.string().min(1),
  query: z.string().min(2).max(500),
  budget: z.enum(['low', 'mid', 'high']).optional().default('mid'),
});

app.post('/api/memory/recall-test', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const parsed = RecallTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid recall query' });
    return;
  }

  const client = getOwnedClient(parsed.data.clientId, user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const recallRes = await recallClientMemories({
    scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
    query: parsed.data.query,
    budget: parsed.data.budget,
  });

  res.json(recallRes);
});

app.post('/api/memory/reflect-test', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const parsed = RecallTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid reflect query' });
    return;
  }

  const client = getOwnedClient(parsed.data.clientId, user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const reflectRes = await reflectClientContext({
    scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
    query: parsed.data.query,
    context: `Synthesizing longitudinal knowledge for ${client.name}`,
    budget: parsed.data.budget,
  });

  res.json(reflectRes);
});

// ============================================================================
// AI Meeting Brief Generator
// ============================================================================
app.get('/api/clients/:id/briefs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM meeting_briefs WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
    .all(client.id, user.orgId) as Record<string, unknown>[];
  res.json({ briefs: rows.map(mapBriefRow) });
});

app.post('/api/clients/:id/briefs', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const scope = { orgId: user.orgId, userId: user.id, clientId: client.id };
  const recallRes = await recallClientMemories({
    scope,
    query: `goals budget requirements objections commitments decisions risks for ${client.name}`,
    budget: 'high',
  });

  let reflectSummary: string | undefined;
  if (recallRes.success) {
    const reflectRes = await reflectClientContext({
      scope,
      query: `Summarize key relationship context, previous objections, commitments, and recommended next steps for ${client.name}.`,
      budget: 'low',
    });
    if (reflectRes.success) reflectSummary = reflectRes.text;
  }

  try {
    const generated = await generateMeetingBrief({
      client,
      memories: recallRes.memories,
      reflectSummary,
    });

    const id = newId('brf');
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO meeting_briefs (id, client_id, org_id, user_id, brief_json, evidence_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(
      id,
      client.id,
      user.orgId,
      user.id,
      JSON.stringify(generated.brief),
      JSON.stringify(recallRes.memories),
      now
    );

    const row = db.prepare('SELECT * FROM meeting_briefs WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({
      briefRecord: mapBriefRow(row),
      providerInfo: generated.providerInfo,
      hindsightError: recallRes.error,
    });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Unable to generate meeting brief.',
      hindsightError: recallRes.error,
    });
  }
});

// ============================================================================
// Proposal Intelligence
// ============================================================================
app.get('/api/clients/:id/proposals', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM proposals WHERE client_id = ? AND org_id = ? ORDER BY version DESC')
    .all(client.id, user.orgId) as Record<string, unknown>[];
  res.json({ proposals: rows.map(mapProposalRow) });
});

const GenerateProposalSchema = z.object({
  guidance: z.string().max(1500).optional(),
});

app.post('/api/clients/:id/proposals', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const parsed = GenerateProposalSchema.safeParse(req.body || {});
  const guidance = parsed.success ? parsed.data.guidance : undefined;

  const scope = { orgId: user.orgId, userId: user.id, clientId: client.id };
  const recallRes = await recallClientMemories({
    scope,
    query: `requirements budget design preferences previous proposal rejection outcomes feedback for ${client.name}`,
    budget: 'high',
  });

  const pastOutcomes = (
    db
      .prepare('SELECT * FROM outcomes WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
      .all(client.id, user.orgId) as Record<string, unknown>[]
  ).map(mapOutcomeRow);

  const outcomesSummary = pastOutcomes
    .map(
      (o) =>
        `[${o.createdAt}] ${o.outcomeType}: ${o.reason}${o.clientFeedback ? ` | Feedback: ${o.clientFeedback}` : ''}`
    )
    .join('\n');

  try {
    const generated = await generateSmartProposal({
      client,
      memories: recallRes.memories,
      outcomesSummary,
      customGuidance: guidance,
    });

    const latestVersion = db
      .prepare('SELECT MAX(version) as maxv FROM proposals WHERE client_id = ?')
      .get(client.id) as { maxv: number | null };
    const version = (latestVersion?.maxv ?? 0) + 1;

    const id = newId('prp');
    const now = new Date().toISOString();
    const p = generated.proposal;
    const enrichedProposalEvidence = enrichMemoryEvidence({
      memories: recallRes.memories,
      clientName: client.name,
      recallSuccess: recallRes.success,
      recallError: recallRes.error,
      influences: p.evidenceInfluences,
      fallbackInfluence: 'Supplied client history, constraints, or outcome context to Proposal Intelligence.',
    });

    db.prepare(
      `INSERT INTO proposals (
        id, client_id, org_id, user_id, version, title, executive_summary,
        scope, deliverables_json, timeline, pricing_estimate, assumptions_json,
        next_steps_json, outcome_influence_explanation, generic_baseline_summary,
        based_on_memories_json, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`
    ).run(
      id,
      client.id,
      user.orgId,
      user.id,
      version,
      p.title,
      p.executiveSummary,
      p.scope,
      JSON.stringify(p.deliverables),
      p.timeline,
      p.pricingEstimate,
      JSON.stringify(p.assumptions),
      JSON.stringify(p.nextSteps),
      p.outcomeInfluenceExplanation,
      p.genericBaselineSummary,
      JSON.stringify(enrichedProposalEvidence),
      now
    );

    const saved = db.prepare('SELECT * FROM proposals WHERE id = ?').get(id) as Record<string, unknown>;
    res.status(201).json({
      proposal: mapProposalRow(saved),
      providerInfo: generated.providerInfo,
      hindsightError: recallRes.error,
    });
  } catch (err) {
    res.status(503).json({
      error: err instanceof Error ? err.message : 'Unable to generate proposal.',
      hindsightError: recallRes.error,
    });
  }
});

app.patch('/api/proposals/:proposalId', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const schema = z.object({
    status: z.enum(['draft', 'sent', 'accepted', 'rejected', 'won', 'lost']),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid proposal status' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM proposals WHERE id = ? AND user_id = ? AND org_id = ?')
    .get(String(req.params.proposalId), user.id, user.orgId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Proposal not found' });
    return;
  }

  const proposalId = String(existing.id);
  db.prepare('UPDATE proposals SET status = ? WHERE id = ?').run(parsed.data.status, proposalId);
  const updated = db.prepare('SELECT * FROM proposals WHERE id = ?').get(proposalId) as Record<
    string,
    unknown
  >;
  res.json({ proposal: mapProposalRow(updated) });
});

// ============================================================================
// Outcome Learning Engine
// ============================================================================
app.get('/api/clients/:id/outcomes', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }
  const rows = db
    .prepare('SELECT * FROM outcomes WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
    .all(client.id, user.orgId) as Record<string, unknown>[];
  res.json({ outcomes: rows.map(mapOutcomeRow) });
});

const OutcomeInputSchema = z.object({
  proposalId: z.string().nullable().optional(),
  outcomeType: z.enum([
    'proposal_accepted',
    'proposal_rejected',
    'deal_won',
    'deal_lost',
    'project_completed',
    'project_delayed',
  ]),
  reason: z.string().min(4).max(2000),
  clientFeedback: z.string().max(2000).optional().default(''),
});

app.post('/api/clients/:id/outcomes', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const parsed = OutcomeInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid outcome payload', details: parsed.error.flatten() });
    return;
  }

  const outcomeId = newId('out');
  const now = new Date().toISOString();
  const d = parsed.data;

  // Retain outcome into Hindsight so future recommendations recall WHY it happened
  const retainContent = [
    `Business Outcome Recorded for ${client.name} (${client.company}): ${d.outcomeType.replace(/_/g, ' ').toUpperCase()}.`,
    `Reason: ${d.reason}`,
    d.clientFeedback ? `Client Feedback: ${d.clientFeedback}` : '',
    `Client Budget Context: ${client.budgetAmount || 'Not specified'}.`,
  ]
    .filter(Boolean)
    .join('\n');

  const retainRes = await retainClientMemory({
    scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
    clientName: client.name,
    content: retainContent,
    context: `Outcome: ${d.outcomeType}`,
    category: 'outcome',
    sourceType: 'outcome',
    sourceId: outcomeId,
    timestamp: now,
  });

  const impactSummary =
    d.outcomeType === 'proposal_rejected' || d.outcomeType === 'deal_lost'
      ? `Future briefs and proposals will adapt to avoid: "${d.reason}".`
      : `Future recommendations will reinforce what worked: "${d.reason}".`;

  db.prepare(
    `INSERT INTO outcomes (
      id, client_id, org_id, user_id, proposal_id, outcome_type, reason,
      client_feedback, impact_summary, hindsight_status, hindsight_document_id, hindsight_error, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    outcomeId,
    client.id,
    user.orgId,
    user.id,
    d.proposalId || null,
    d.outcomeType,
    d.reason.trim(),
    d.clientFeedback.trim(),
    impactSummary,
    retainRes.success ? 'retained' : 'failed',
    retainRes.documentId,
    retainRes.error ?? null,
    now
  );

  // Sync linked proposal status & client risk level
  if (d.proposalId) {
    const newStatus =
      d.outcomeType === 'proposal_accepted'
        ? 'accepted'
        : d.outcomeType === 'proposal_rejected'
          ? 'rejected'
          : d.outcomeType === 'deal_won'
            ? 'won'
            : d.outcomeType === 'deal_lost'
              ? 'lost'
              : null;
    if (newStatus) {
      db.prepare('UPDATE proposals SET status = ? WHERE id = ? AND client_id = ?').run(
        newStatus,
        d.proposalId,
        client.id
      );
    }
  }

  if (d.outcomeType === 'proposal_rejected' || d.outcomeType === 'deal_lost' || d.outcomeType === 'project_delayed') {
    db.prepare("UPDATE clients SET risk_level = 'high', updated_at = ? WHERE id = ?").run(
      now,
      client.id
    );
  } else if (d.outcomeType === 'deal_won' || d.outcomeType === 'proposal_accepted') {
    db.prepare("UPDATE clients SET risk_level = 'low', updated_at = ? WHERE id = ?").run(
      now,
      client.id
    );
  }

  const saved = db.prepare('SELECT * FROM outcomes WHERE id = ?').get(outcomeId) as Record<
    string,
    unknown
  >;

  res.status(201).json({
    outcome: mapOutcomeRow(saved),
    hindsight: retainRes,
  });
});

// ============================================================================
// Follow-up & Commitment Tracker
// ============================================================================
app.get('/api/followups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const clientId = typeof req.query.clientId === 'string' ? req.query.clientId : '';
  const rows = clientId
    ? (db
        .prepare('SELECT * FROM followups WHERE user_id = ? AND org_id = ? AND client_id = ? ORDER BY created_at DESC')
        .all(user.id, user.orgId, clientId) as Record<string, unknown>[])
    : (db
        .prepare('SELECT * FROM followups WHERE user_id = ? AND org_id = ? ORDER BY created_at DESC')
        .all(user.id, user.orgId) as Record<string, unknown>[]);

  const clients = (
    db
      .prepare('SELECT id, name FROM clients WHERE owner_user_id = ? AND org_id = ?')
      .all(user.id, user.orgId) as Array<{ id: string; name: string }>
  );
  const nameMap = Object.fromEntries(clients.map((c) => [c.id, c.name]));

  res.json({
    followups: rows.map((r) => {
      const f = mapFollowupRow(r);
      return { ...f, clientName: nameMap[f.clientId] || 'Client' };
    }),
  });
});

const FollowupCreateSchema = z.object({
  clientId: z.string().min(1),
  title: z.string().min(2).max(240),
  category: z.enum(['deliverable', 'followup', 'decision', 'objection', 'risk']),
  dueDate: z.string().max(40).nullable().optional(),
  confirmedEvidence: z.string().min(2).max(500),
});

app.post('/api/followups', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const parsed = FollowupCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid follow-up payload', details: parsed.error.flatten() });
    return;
  }

  const client = getOwnedClient(parsed.data.clientId, user.id, user.orgId);
  if (!client) {
    res.status(404).json({ error: 'Client not found' });
    return;
  }

  const id = newId('fup');
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO followups (
      id, client_id, org_id, user_id, title, category, due_date,
      source_interaction_id, confirmed_evidence, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, 'open', ?)`
  ).run(
    id,
    client.id,
    user.orgId,
    user.id,
    parsed.data.title.trim(),
    parsed.data.category,
    parsed.data.dueDate || null,
    parsed.data.confirmedEvidence.trim(),
    now
  );

  const row = db.prepare('SELECT * FROM followups WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ followup: { ...mapFollowupRow(row), clientName: client.name } });
});

app.patch('/api/followups/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const schema = z.object({
    title: z.string().min(2).max(240).optional(),
    dueDate: z.string().max(40).nullable().optional(),
    status: z.enum(['open', 'completed', 'dismissed']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid follow-up update' });
    return;
  }

  const existing = db
    .prepare('SELECT * FROM followups WHERE id = ? AND user_id = ? AND org_id = ?')
    .get(String(req.params.id), user.id, user.orgId) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'Follow-up not found' });
    return;
  }

  const mapped = mapFollowupRow(existing);
  db.prepare('UPDATE followups SET title = ?, due_date = ?, status = ? WHERE id = ?').run(
    parsed.data.title ?? mapped.title,
    parsed.data.dueDate !== undefined ? parsed.data.dueDate : mapped.dueDate,
    parsed.data.status ?? mapped.status,
    mapped.id
  );

  const updated = db.prepare('SELECT * FROM followups WHERE id = ?').get(mapped.id) as Record<
    string,
    unknown
  >;
  res.json({ followup: mapFollowupRow(updated) });
});

app.delete('/api/followups/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const result = db
    .prepare('DELETE FROM followups WHERE id = ? AND user_id = ? AND org_id = ?')
    .run(String(req.params.id), user.id, user.orgId);

  if (result.changes === 0) {
    res.status(404).json({ error: 'Follow-up not found' });
    return;
  }
  res.json({ deleted: true });
});

// ============================================================================
// Automated 10-Case Memory Evaluation Suite
// ============================================================================
app.get('/api/evaluation/latest', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const row = db
    .prepare(
      'SELECT * FROM evaluation_runs WHERE user_id = ? AND org_id = ? ORDER BY created_at DESC LIMIT 1'
    )
    .get(user.id, user.orgId) as Record<string, unknown> | undefined;

  if (!row) {
    res.json({ latestRun: null });
    return;
  }

  res.json({
    latestRun: {
      runId: String(row.id),
      createdAt: String(row.created_at),
      clientId: (row.client_id as string | null) ?? null,
      results: safeJsonParse(row.results_json as string, []),
    },
  });
});

app.post('/api/evaluation/run', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : undefined;
  const runResult = await runEvaluationSuite(user, clientId);
  res.json(runResult);
});

app.get('/api/evaluation/scorecard', requireAuth, (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  res.json({ scorecard: computeMemoryScorecard(user) });
});

app.post('/api/verification/e2e', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const clientId = typeof req.body?.clientId === 'string' ? req.body.clientId : undefined;
  const result = await runEndToEndVerification(user, clientId);
  res.json(result);
});

// ============================================================================
// Before vs After Memory Comparison
// ============================================================================
app.post(
  '/api/clients/:id/compare-memory',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }

    const schema = z.object({ question: z.string().min(2).max(1500) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid question is required' });
      return;
    }

    const scope = { orgId: user.orgId, userId: user.id, clientId: client.id };
    const recallRes = await recallClientMemories({
      scope,
      query: parsed.data.question,
      budget: 'mid',
    });

    let reflectSummary: string | undefined;
    if (recallRes.success) {
      const reflectRes = await reflectClientContext({
        scope,
        query: parsed.data.question,
        context: `Comparing memory-backed reasoning for ${client.name}`,
        budget: 'low',
      });
      if (reflectRes.success && reflectRes.text) {
        reflectSummary = reflectRes.text;
      }
    }

    try {
      const comparison = await generateBeforeAfterComparison({
        client,
        question: parsed.data.question,
        memories: recallRes.memories,
        reflectSummary,
      });

      const enrichedComparisonEvidence = enrichMemoryEvidence({
        memories: recallRes.memories,
        clientName: client.name,
        recallSuccess: recallRes.success,
        recallError: recallRes.error,
        influences: comparison.withMemory.evidenceInfluences,
        citedIds: comparison.withMemory.citedEvidenceIds,
        fallbackInfluence: 'Recalled via Hindsight to ground Mode B response specificity.',
      });

      res.json({
        question: parsed.data.question,
        clientName: client.name,
        withoutMemory: comparison.withoutMemory,
        withMemory: {
          ...comparison.withMemory,
          evidence: enrichedComparisonEvidence,
        },
        hindsightStatus: {
          recallSuccess: recallRes.success,
          recallError: recallRes.error,
          blockedCrossClientCount: recallRes.blockedCount,
          reflectUsed: Boolean(reflectSummary),
        },
      });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Memory comparison failed.',
        hindsightStatus: {
          recallSuccess: recallRes.success,
          recallError: recallRes.error,
        },
      });
    }
  }
);

// ============================================================================
// Client Relationship Intelligence & Outcome Learning Loop
// ============================================================================
function buildOutcomeLoopStages(clientId: string, userId: string, orgId: string): OutcomeLoopStage[] {
  const interactions = (
    db
      .prepare('SELECT * FROM interactions WHERE client_id = ? AND org_id = ? ORDER BY created_at ASC')
      .all(clientId, orgId) as Record<string, unknown>[]
  ).map(mapInteractionRow);

  const ops = (
    db
      .prepare(
        'SELECT * FROM hindsight_operations WHERE client_id = ? AND user_id = ? AND org_id = ? ORDER BY created_at ASC'
      )
      .all(clientId, userId, orgId) as Record<string, unknown>[]
  ).map(mapOperationRow);

  const proposals = (
    db
      .prepare('SELECT * FROM proposals WHERE client_id = ? AND org_id = ? ORDER BY created_at ASC')
      .all(clientId, orgId) as Record<string, unknown>[]
  ).map(mapProposalRow);

  const outcomes = (
    db
      .prepare('SELECT * FROM outcomes WHERE client_id = ? AND org_id = ? ORDER BY created_at ASC')
      .all(clientId, orgId) as Record<string, unknown>[]
  ).map(mapOutcomeRow);

  const firstInteraction = interactions[0];
  const retainInteractionOp = ops.find((o) => o.operation === 'retain' && o.status === 'success');
  const failedRetainOp = ops.find((o) => o.operation === 'retain' && o.status === 'error');
  const recallOp = ops.find(
    (o) => (o.operation === 'recall' || o.operation === 'reflect') && o.status === 'success'
  );
  const firstProposal = proposals[0];
  const firstOutcome = outcomes[0];
  const outcomeRetainSuccess =
    firstOutcome?.hindsightStatus === 'retained'
      ? ops.filter((o) => o.operation === 'retain' && o.status === 'success').slice(-1)[0]
      : undefined;
  const revisedProposal =
    firstOutcome && proposals.find((p) => new Date(p.createdAt) >= new Date(firstOutcome.createdAt));

  return [
    {
      stage: 1,
      key: 'interaction',
      label: 'Client Interaction',
      status: firstInteraction ? 'completed' : 'pending',
      timestamp: firstInteraction?.createdAt ?? null,
      detail: firstInteraction
        ? `${interactions.length} interaction(s) captured (${firstInteraction.title}).`
        : 'Capture a client conversation or meeting note.',
      evidencePreview: firstInteraction?.extractedFacts?.summary ?? firstInteraction?.rawContent.slice(0, 120) ?? null,
    },
    {
      stage: 2,
      key: 'retain_context',
      label: 'Hindsight Retain',
      status: retainInteractionOp ? 'completed' : failedRetainOp ? 'blocked' : 'pending',
      timestamp: retainInteractionOp?.createdAt ?? failedRetainOp?.createdAt ?? null,
      detail: retainInteractionOp
        ? `Retained into Hindsight bank "${retainInteractionOp.bankId}" (${retainInteractionOp.durationMs}ms).`
        : failedRetainOp
          ? `Retain failed: ${failedRetainOp.errorMessage || 'Check Hindsight configuration.'}`
          : 'Waiting for Hindsight memory retain.',
      evidencePreview: retainInteractionOp?.documentId ?? null,
    },
    {
      stage: 3,
      key: 'recall_context',
      label: 'Hindsight Recall',
      status: recallOp ? 'completed' : 'pending',
      timestamp: recallOp?.createdAt ?? null,
      detail: recallOp
        ? `Recalled ${recallOp.resultCount} scoped memory unit(s) via tagsMatch=all_strict.`
        : 'Run Assistant, Brief, Proposal, or Recall Inspector to retrieve memories.',
      evidencePreview: recallOp?.queryPreview ?? null,
    },
    {
      stage: 4,
      key: 'ai_recommendation',
      label: 'AI Recommendation',
      status: firstProposal ? 'completed' : 'pending',
      timestamp: firstProposal?.createdAt ?? null,
      detail: firstProposal
        ? `Generated v${firstProposal.version}: ${firstProposal.title}.`
        : 'Generate a contextual meeting brief or initial proposal.',
      evidencePreview: firstProposal?.pricingEstimate ?? null,
    },
    {
      stage: 5,
      key: 'business_outcome',
      label: 'Business Outcome',
      status: firstOutcome ? 'completed' : 'pending',
      timestamp: firstOutcome?.createdAt ?? null,
      detail: firstOutcome
        ? `${firstOutcome.outcomeType.replace(/_/g, ' ')}: ${firstOutcome.reason}`
        : 'Record deal won, lost, or proposal rejection reason.',
      evidencePreview: firstOutcome?.clientFeedback || null,
    },
    {
      stage: 6,
      key: 'retain_outcome',
      label: 'Hindsight Outcome Retain',
      status:
        firstOutcome?.hindsightStatus === 'retained'
          ? 'completed'
          : firstOutcome?.hindsightStatus === 'failed'
            ? 'blocked'
            : 'pending',
      timestamp: outcomeRetainSuccess?.createdAt ?? firstOutcome?.createdAt ?? null,
      detail:
        firstOutcome?.hindsightStatus === 'retained'
          ? `Outcome retained (${firstOutcome.hindsightDocumentId}).`
          : firstOutcome?.hindsightStatus === 'failed'
            ? `Outcome retain failed: ${firstOutcome.hindsightError}`
            : 'Waiting for outcome retention in Hindsight.',
      evidencePreview: firstOutcome?.impactSummary ?? null,
    },
    {
      stage: 7,
      key: 'future_recommendation',
      label: 'Adapted Future Recommendation',
      status: revisedProposal ? 'completed' : 'pending',
      timestamp: revisedProposal?.createdAt ?? null,
      detail: revisedProposal
        ? `v${revisedProposal.version} adapted using outcome history.`
        : 'Generate a revised proposal after recording an outcome to complete the loop.',
      evidencePreview: revisedProposal?.outcomeInfluenceExplanation ?? null,
    },
  ];
}

app.get(
  '/api/clients/:id/relationship-intelligence',
  requireAuth,
  (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }

    const loopStages = buildOutcomeLoopStages(client.id, user.id, user.orgId);
    const followups = (
      db
        .prepare("SELECT * FROM followups WHERE client_id = ? AND org_id = ? AND status = 'open'")
        .all(client.id, user.orgId) as Record<string, unknown>[]
    ).map(mapFollowupRow);

    const outcomes = (
      db
        .prepare('SELECT * FROM outcomes WHERE client_id = ? AND org_id = ? ORDER BY created_at DESC')
        .all(client.id, user.orgId) as Record<string, unknown>[]
    ).map(mapOutcomeRow);

    res.json({
      client,
      loopStages,
      openCommitmentsCount: followups.length,
      outcomesCount: outcomes.length,
    });
  }
);

app.post(
  '/api/clients/:id/relationship-intelligence',
  requireAuth,
  async (req: AuthenticatedRequest, res: Response) => {
    const user = req.user!;
    const client = getOwnedClient(String(req.params.id), user.id, user.orgId);
    if (!client) {
      res.status(404).json({ error: 'Client not found' });
      return;
    }

    const scope = { orgId: user.orgId, userId: user.id, clientId: client.id };
    const recallRes = await recallClientMemories({
      scope,
      query: `preferences evolution objections commitments decisions risks next actions for ${client.name}`,
      budget: 'high',
    });

    const interactions = (
      db
        .prepare('SELECT * FROM interactions WHERE client_id = ? AND org_id = ? ORDER BY created_at ASC')
        .all(client.id, user.orgId) as Record<string, unknown>[]
    ).map(mapInteractionRow);
    const outcomes = (
      db
        .prepare('SELECT * FROM outcomes WHERE client_id = ? AND org_id = ? ORDER BY created_at ASC')
        .all(client.id, user.orgId) as Record<string, unknown>[]
    ).map(mapOutcomeRow);
    const followups = (
      db
        .prepare("SELECT * FROM followups WHERE client_id = ? AND org_id = ? AND status = 'open'")
        .all(client.id, user.orgId) as Record<string, unknown>[]
    ).map(mapFollowupRow);

    try {
      const synthesized = await generateRelationshipIntelligence({
        client,
        memories: recallRes.memories,
        interactionsSummary: interactions
          .map((i) => `[${i.createdAt}] ${i.title}: ${i.extractedFacts?.summary || i.rawContent}`)
          .join('\n'),
        outcomesSummary: outcomes
          .map((o) => `[${o.createdAt}] ${o.outcomeType}: ${o.reason}`)
          .join('\n'),
        openCommitmentsSummary: followups
          .map((f) => `${f.title} (due: ${f.dueDate || 'unscheduled'})`)
          .join('\n'),
      });

      res.json({
        intelligence: synthesized.intelligence,
        providerInfo: synthesized.providerInfo,
        memories: recallRes.memories,
        hindsightStatus: {
          recallSuccess: recallRes.success,
          recallError: recallRes.error,
        },
        loopStages: buildOutcomeLoopStages(client.id, user.id, user.orgId),
      });
    } catch (err) {
      res.status(503).json({
        error: err instanceof Error ? err.message : 'Unable to synthesize relationship intelligence.',
        hindsightStatus: {
          recallSuccess: recallRes.success,
          recallError: recallRes.error,
        },
      });
    }
  }
);

// ============================================================================
// Judging Mode Overview (100% live workspace & verification snapshot)
// ============================================================================
app.get('/api/judging/overview', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const hindsight = await checkHindsightHealth({ orgId: user.orgId, userId: user.id });
  const llm = getLlmStatus();
  const scorecard = computeMemoryScorecard(user);

  const aaravRow = db
    .prepare("SELECT * FROM clients WHERE owner_user_id = ? AND org_id = ? AND name LIKE '%Aarav%' LIMIT 1")
    .get(user.id, user.orgId) as Record<string, unknown> | undefined;
  const aarav = aaravRow ? mapClientRow(aaravRow) : null;
  const aaravLoop = aarav ? buildOutcomeLoopStages(aarav.id, user.id, user.orgId) : [];

  res.json({
    hindsight,
    llm,
    scorecard,
    aaravClientId: aarav?.id ?? null,
    aaravLoop,
  });
});

// ============================================================================
// Natural-Language Quick Memory Intake
// ============================================================================
const QuickMemorySchema = z.object({
  text: z.string().min(8).max(4000),
});

app.post('/api/quick-memory', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
  const user = req.user!;
  const parsed = QuickMemorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Enter a client requirement or note (min 8 characters).' });
    return;
  }

  const rawText = parsed.data.text.trim();
  const now = new Date().toISOString();

  let intake;
  let providerInfo = 'Deterministic Parser';
  try {
    const ext = await extractQuickClientIntake(rawText);
    intake = ext.intake;
    providerInfo = ext.providerInfo;
  } catch {
    const clientMatch = rawText.match(/client\s+([A-Z][A-Za-z0-9\s]{1,40}?)(?:\s+needs|\s+wants|\.|,)/i);
    const budgetMatch = rawText.match(/((?:₹|INR|\$|USD)\s?[\d,]+(?:\.\d+)?)/i);
    const parsedName = clientMatch?.[1]?.trim() || 'New Client';
    intake = {
      clientName: parsedName,
      company: parsedName,
      industry: 'General Business',
      contactName: 'Primary Contact',
      budgetAmount: budgetMatch?.[1]?.trim() || '',
      budgetCurrency: rawText.includes('$') ? 'USD' : 'INR',
      objectives: rawText,
      requirements: rawText,
      designPreferences: '',
      interactionTitle: 'Quick Client Intake Note',
      facts: {
        summary: rawText,
        budget: budgetMatch?.[1]?.trim() || null,
        requirements: [rawText],
        preferences: [],
        objections: [],
        commitments: [],
        risks: [],
        category: 'requirements',
      },
    };
  }

  const existingRow = db
    .prepare(
      'SELECT * FROM clients WHERE owner_user_id = ? AND org_id = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?)) LIMIT 1'
    )
    .get(user.id, user.orgId, intake.clientName) as Record<string, unknown> | undefined;

  let clientId: string;
  let createdClient = false;

  if (existingRow) {
    const existingClient = mapClientRow(existingRow);
    clientId = existingClient.id;
    db.prepare(
      `UPDATE clients SET
        budget_amount = COALESCE(NULLIF(?, ''), budget_amount),
        objectives = COALESCE(NULLIF(?, ''), objectives),
        requirements = COALESCE(NULLIF(?, ''), requirements),
        design_preferences = COALESCE(NULLIF(?, ''), design_preferences),
        industry = CASE WHEN industry = '' OR industry = 'General Business' THEN COALESCE(NULLIF(?, ''), industry) ELSE industry END,
        is_sample = 0,
        updated_at = ?
      WHERE id = ?`
    ).run(
      intake.budgetAmount || '',
      intake.objectives || '',
      intake.requirements || '',
      intake.designPreferences || '',
      intake.industry || '',
      now,
      clientId
    );
  } else {
    clientId = newId('cli');
    createdClient = true;
    db.prepare(
      `INSERT INTO clients (
        id, org_id, owner_user_id, name, company, industry, contact_name, contact_email,
        budget_amount, budget_currency, objectives, requirements, communication_preferences,
        design_preferences, status, is_sample, risk_level, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, '', ?, 'active', 0, 'low', ?, ?)`
    ).run(
      clientId,
      user.orgId,
      user.id,
      intake.clientName.trim(),
      (intake.company || intake.clientName).trim(),
      (intake.industry || 'General Business').trim(),
      (intake.contactName || 'Primary Contact').trim(),
      (intake.budgetAmount || '').trim(),
      (intake.budgetCurrency || 'INR').trim(),
      (intake.objectives || '').trim(),
      (intake.requirements || '').trim(),
      (intake.designPreferences || '').trim(),
      now,
      now
    );
  }

  const clientRow = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId) as Record<
    string,
    unknown
  >;
  const client = mapClientRow(clientRow);

  const interactionId = newId('int');
  const retainPayload = `Client Intake (${intake.clientName}): ${rawText}\nSummary: ${intake.facts.summary}${
    intake.budgetAmount ? `\nBudget: ${intake.budgetAmount}` : ''
  }${intake.designPreferences ? `\nDesign Preferences: ${intake.designPreferences}` : ''}${
    intake.objectives ? `\nObjectives: ${intake.objectives}` : ''
  }`;

  const retainRes = await retainClientMemory({
    scope: { orgId: user.orgId, userId: user.id, clientId: client.id },
    clientName: client.name,
    content: retainPayload,
    context: `quick-intake: ${intake.interactionTitle}`,
    category: intake.facts.category || 'requirements',
    sourceType: 'interaction',
    sourceId: interactionId,
    timestamp: now,
  });

  db.prepare(
    `INSERT INTO interactions (
      id, client_id, org_id, user_id, channel, title, raw_content,
      extracted_facts_json, hindsight_status, hindsight_document_id, hindsight_error, created_at
    ) VALUES (?, ?, ?, ?, 'note', ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    interactionId,
    client.id,
    user.orgId,
    user.id,
    (intake.interactionTitle || 'Client Requirements Intake').slice(0, 150),
    rawText,
    JSON.stringify(intake.facts),
    retainRes.success ? 'retained' : 'failed',
    retainRes.documentId,
    retainRes.error ?? null,
    now
  );

  const savedInteraction = db
    .prepare('SELECT * FROM interactions WHERE id = ?')
    .get(interactionId) as Record<string, unknown>;

  res.status(201).json({
    client,
    createdClient,
    interaction: mapInteractionRow(savedInteraction),
    hindsight: retainRes,
    providerInfo,
  });
});

// ============================================================================
// Vite / Static Frontend Serving
// ============================================================================
async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClientMind AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
