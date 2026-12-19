export type NavSection =
  | 'dashboard'
  | 'clients'
  | 'assistant'
  | 'live-memory'
  | 'memory'
  | 'proposals'
  | 'briefs'
  | 'followups'
  | 'analytics'
  | 'outcomes'
  | 'evaluation'
  | 'judging'
  | 'settings';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'member';
  orgId: string;
  orgName: string;
  createdAt: string;
}

export interface AuthStatus {
  authenticated: boolean;
  user: AuthUser | null;
  requiresBootstrap: boolean;
  passcodeEnabled: boolean;
}

export interface ClientRecord {
  id: string;
  orgId: string;
  ownerUserId: string;
  name: string;
  company: string;
  industry: string;
  contactName: string;
  contactEmail: string;
  budgetAmount: string;
  budgetCurrency: string;
  objectives: string;
  requirements: string;
  projectDescription: string;
  preferredTechnologies: string;
  communicationPreferences: string;
  designPreferences: string;
  nextFollowupDate: string | null;
  status: 'active' | 'archived';
  isSample: boolean;
  riskLevel: 'low' | 'medium' | 'high';
  createdAt: string;
  updatedAt: string;
}

export interface ExtractedFacts {
  summary: string;
  budget?: string | null;
  requirements: string[];
  preferences: string[];
  objections: string[];
  commitments: Array<{
    title: string;
    dueDate?: string | null;
    confirmed: boolean;
  }>;
  risks: string[];
  category: string;
}

export interface InteractionRecord {
  id: string;
  clientId: string;
  orgId: string;
  userId: string;
  channel: 'meeting' | 'call' | 'email' | 'chat' | 'note';
  title: string;
  rawContent: string;
  extractedFacts: ExtractedFacts | null;
  hindsightStatus: 'pending' | 'retained' | 'failed';
  hindsightDocumentId: string | null;
  hindsightError: string | null;
  createdAt: string;
}

export interface MemoryEvidenceItem {
  id: string;
  text: string;
  type: string;
  context?: string | null;
  documentId?: string | null;
  tags: string[];
  metadata?: Record<string, string> | null;
  occurredAt?: string | null;
  mentionedAt?: string | null;
  score?: number | null;
  semanticScore?: number | null;
  keywordScore?: number | null;
  rerankerScore?: number | null;
  clientName?: string | null;
  sourceInteraction?: string | null;
  operationStatus?: string | null;
  influenceExplanation?: string | null;
}

export interface ProposalRecord {
  id: string;
  clientId: string;
  orgId: string;
  userId: string;
  version: number;
  title: string;
  executiveSummary: string;
  scope: string;
  deliverables: string[];
  timeline: string;
  pricingEstimate: string;
  assumptions: string[];
  nextSteps: string[];
  outcomeInfluenceExplanation: string;
  genericBaselineSummary: string;
  basedOnMemories: MemoryEvidenceItem[];
  status: 'draft' | 'sent' | 'accepted' | 'rejected' | 'won' | 'lost';
  createdAt: string;
}

export interface OutcomeRecord {
  id: string;
  clientId: string;
  orgId: string;
  userId: string;
  proposalId: string | null;
  outcomeType:
    | 'proposal_accepted'
    | 'proposal_rejected'
    | 'deal_won'
    | 'deal_lost'
    | 'project_completed'
    | 'project_delayed';
  reason: string;
  clientFeedback: string;
  impactSummary: string;
  hindsightStatus: 'pending' | 'retained' | 'failed';
  hindsightDocumentId: string | null;
  hindsightError: string | null;
  createdAt: string;
}

export interface FollowupRecord {
  id: string;
  clientId: string;
  clientName?: string;
  orgId: string;
  userId: string;
  title: string;
  category: 'deliverable' | 'followup' | 'decision' | 'objection' | 'risk';
  dueDate: string | null;
  sourceInteractionId: string | null;
  confirmedEvidence: string;
  status: 'open' | 'completed' | 'dismissed';
  createdAt: string;
}

export interface MeetingBriefData {
  clientBackground: string;
  businessGoals: string[];
  budget: string;
  requirements: string[];
  previousObjections: string[];
  outstandingCommitments: string[];
  previousDecisions: string[];
  potentialRisks: string[];
  recommendedQuestions: string[];
  suggestedNextActions: string[];
  statementEvidence: Array<{
    statement: string;
    supportingMemoryText: string;
    memoryId?: string;
  }>;
  missingInformation: string[];
}

export interface MeetingBriefRecord {
  id: string;
  clientId: string;
  orgId: string;
  userId: string;
  brief: MeetingBriefData;
  evidence: MemoryEvidenceItem[];
  createdAt: string;
}

export interface AssistantMessageRecord {
  id: string;
  clientId: string;
  orgId: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  confirmedFacts: string[];
  assumptions: string[];
  missingInformation: string[];
  evidence: MemoryEvidenceItem[];
  comparisonNoMemory: string | null;
  providerInfo: string | null;
  createdAt: string;
}

export interface HindsightOperationLog {
  id: string;
  orgId: string;
  userId: string;
  clientId: string | null;
  clientName?: string;
  operation: 'retain' | 'recall' | 'reflect' | 'delete_document' | 'health' | 'list';
  status: 'success' | 'error' | 'blocked' | 'skipped';
  bankId: string;
  documentId: string | null;
  queryPreview: string | null;
  resultCount: number;
  durationMs: number;
  errorMessage: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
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

export interface LlmHealthStatus {
  groqConfigured: boolean;
  geminiFallbackConfigured: boolean;
  activeProvider: 'groq' | 'gemini-fallback' | 'unavailable';
  primaryModel: string;
}

export interface DashboardPayload {
  metrics: {
    totalClients: number;
    sampleClientsCount: number;
    realClientsCount: number;
    activeOpportunities: number;
    wonProposals: number;
    lostProposals: number;
    openCommitments: number;
    retainedMemoriesCount: number;
    retainOpsCount?: number;
    recallOpsCount?: number;
    reflectOpsCount?: number;
    failedOperationsCount: number;
    pendingOperationsCount: number;
  };
  recentInteractions: Array<InteractionRecord & { clientName: string; isSample: boolean }>;
  upcomingCommitments: Array<FollowupRecord & { clientName: string; isSample: boolean }>;
  recentMemoryActivity: Array<HindsightOperationLog & { clientName: string; isSample: boolean }>;
  riskIndicators: Array<{
    clientId: string;
    clientName: string;
    company: string;
    riskLevel: 'low' | 'medium' | 'high';
    isSample: boolean;
    openFollowups: number;
    rejectedOutcomes: number;
  }>;
  insights: Array<{
    clientId: string;
    clientName: string;
    isSample: boolean;
    title: string;
    detail: string;
    type: string;
  }>;
  opBreakdown: Array<{
    operation: string;
    success: number;
    failed: number;
    pending: number;
    blockedOrSkipped: number;
    error: number;
    total: number;
  }>;
  operationSummary: {
    totalRecorded: number;
    succeeded: number;
    failed: number;
    pending: number;
    blockedOrSkipped: number;
  };
}

export interface EvaluationTestCaseResult {
  id: string;
  name: string;
  category: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  executedAt?: string;
  details: string;
  evidence?: string[];
}

export interface RelationshipIntelligenceData {
  preferenceEvolution: Array<{
    stage: string;
    preference: string;
    supportingMemoryText: string;
    timestamp?: string;
  }>;
  previousObjections: Array<{
    objection: string;
    status: string;
    supportingMemoryText: string;
  }>;
  unresolvedCommitments: Array<{
    commitment: string;
    dueDate?: string | null;
    supportingMemoryText: string;
  }>;
  decisionPatterns: Array<{
    pattern: string;
    supportingMemoryText: string;
  }>;
  riskIndicators: Array<{
    risk: string;
    severity: 'low' | 'medium' | 'high';
    supportingMemoryText: string;
  }>;
  recommendedNextActions: Array<{
    action: string;
    rationale: string;
    supportingMemoryText: string;
  }>;
}

export interface OutcomeLoopStage {
  stage: number;
  key: string;
  label: string;
  status: 'completed' | 'pending' | 'blocked';
  timestamp: string | null;
  detail: string;
  evidencePreview?: string | null;
}

export interface MemoryScorecard {
  factsRetainedSuccessfully: number;
  relevantMemoriesRetrieved: number;
  contextualAnswersGenerated: number;
  outcomeInformedRecommendations: number;
  crossClientIsolationStatus: 'passed' | 'failed' | 'not_run';
  memoryRetrievalFailures: number;
  executedTestsTotal: number;
  executedTestsPassed: number;
  executedTestsFailed: number;
  executedTestsSkipped: number;
  executedSuccessRatePct: number | null;
  lastEvaluatedAt: string | null;
}

export interface MemoryComparisonResponse {
  question: string;
  clientName: string;
  withoutMemory: {
    answer: string;
    specificityPoints: string[];
    providerInfo: string;
  };
  withMemory: {
    answer: string;
    confirmedFacts: string[];
    assumptions: string[];
    missingInformation: string[];
    citedEvidenceIds: string[];
    evidence: MemoryEvidenceItem[];
    providerInfo: string;
  };
  hindsightStatus: {
    recallSuccess: boolean;
    recallError?: string;
    blockedCrossClientCount: number;
    reflectUsed: boolean;
  };
}

export interface JudgingOverviewResponse {
  hindsight: HindsightHealthStatus;
  llm: LlmHealthStatus;
  scorecard: MemoryScorecard;
  aaravClientId: string | null;
  aaravLoop: OutcomeLoopStage[];
}

export interface EndToEndVerificationStep {
  step: number;
  key: string;
  title: string;
  status: 'passed' | 'failed' | 'skipped';
  durationMs: number;
  timestamp: string;
  details: string;
  evidence?: string[];
}

export interface EndToEndVerificationResult {
  runId: string;
  startedAt: string;
  completedAt: string;
  clientId: string;
  clientName: string;
  overallStatus: 'passed' | 'partial' | 'failed';
  steps: EndToEndVerificationStep[];
}

export interface GlobalSearchResult {
  type: 'client' | 'interaction' | 'proposal';
  id: string;
  clientId: string;
  title: string;
  subtitle: string;
  section: NavSection;
}

export interface AppNotification {
  id: string;
  type: 'memory_alert' | 'followup';
  title: string;
  detail: string;
  clientId: string | null;
  section: NavSection;
  timestamp: string | null;
}

export interface AssistantClarificationResponse {
  clarificationNeeded: true;
  activeClient: { id: string; name: string };
  candidateClients: Array<{ id: string; name: string; company: string }>;
  question: string;
  message: string;
}

export type MemoryProvenanceSource =
  | 'conversation'
  | 'meeting'
  | 'proposal'
  | 'user_note'
  | 'imported_document'
  | 'outcome'
  | 'profile';

export type MemoryFreshnessStatus =
  | 'current'
  | 'historical'
  | 'temporary'
  | 'expired'
  | 'outdated'
  | 'unverified';

export interface MemoryRecordItem {
  id: string;
  clientId: string;
  orgId: string;
  userId: string;
  factKey: string;
  factValue: string;
  category: string;
  sourceType: MemoryProvenanceSource;
  sourceLabel: string;
  sourceId: string | null;
  hindsightDocumentId: string | null;
  hindsightStatus: 'pending' | 'retained' | 'failed';
  freshnessStatus: MemoryFreshnessStatus;
  expiresAt: string | null;
  verifiedByHuman: boolean;
  confidenceNote: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryConflictItem {
  id: string;
  clientId: string;
  orgId: string;
  userId: string;
  factKey: string;
  olderMemoryId: string;
  olderValue: string;
  olderSource: string;
  olderTimestamp: string;
  newerMemoryId: string;
  newerValue: string;
  newerSource: string;
  newerTimestamp: string;
  status: 'unresolved' | 'kept_newer' | 'kept_older' | 'merged_custom' | 'dismissed';
  resolutionNote: string;
  resolvedBy: string | null;
  resolvedAt: string | null;
  createdAt: string;
}
