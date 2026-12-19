import test from 'node:test';
import assert from 'node:assert/strict';
import {
  verifyScopedMemories,
  buildScopeTags,
  retainClientMemory,
  isTrivialNoiseContent,
  computeContentHash,
} from '../server/services/hindsightService.ts';
import {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  createUserAccount,
  deleteUserAccountRecords,
  getUserById,
} from '../server/auth.ts';
import { db } from '../server/db.ts';
import {
  recordMemoryFactWithContradictionCheck,
  refreshAndListClientLifecycle,
  correctMemoryRecord,
  resolveMemoryConflict,
  deleteMemoryRecord,
} from '../server/services/memoryLifecycleService.ts';

test('verifyScopedMemories enforces strict client, user, and org isolation (fail-closed)', () => {
  const scopeA = { orgId: 'org-1', userId: 'user-1', clientId: 'client-aarav' };
  const scopeB = { orgId: 'org-1', userId: 'user-1', clientId: 'client-kaveri' };

  const tagsA = buildScopeTags(scopeA, ['category:budget']);
  const tagsB = buildScopeTags(scopeB, ['category:budget']);

  const mixedResults = [
    {
      id: 'mem-a',
      text: 'Aarav Retail budget is ₹40,000',
      type: 'world',
      tags: tagsA,
    },
    {
      id: 'mem-b',
      text: 'Kaveri Organics budget is ₹1,25,000',
      type: 'world',
      tags: tagsB,
    },
    {
      id: 'mem-untagged',
      text: 'Untagged global memory',
      type: 'world',
      tags: [],
    },
    {
      id: 'mem-cross-org',
      text: 'Another org memory',
      type: 'world',
      tags: ['org:org-2', 'user:user-1', 'client:client-aarav'],
    },
    {
      id: 'mem-cross-user',
      text: 'Same org different user memory',
      type: 'world',
      tags: ['org:org-1', 'user:user-2', 'client:client-aarav'],
    },
    {
      id: 'mem-tag-polluted',
      text: 'Conflicting client tags',
      type: 'world',
      tags: [...tagsA, 'client:client-kaveri'],
    },
  ];

  const checked = verifyScopedMemories(mixedResults, scopeA);
  assert.equal(checked.verified.length, 1);
  assert.equal(checked.verified[0].id, 'mem-a');
  assert.equal(checked.blockedCount, 5);
});

test('retainClientMemory fails closed and never fakes persistence when HINDSIGHT_API_KEY is unset', async () => {
  const prevKey = process.env.HINDSIGHT_API_KEY;
  process.env.HINDSIGHT_API_KEY = '';
  try {
    const res = await retainClientMemory({
      scope: { orgId: 'org-test', userId: 'user-test', clientId: 'cli-test' },
      clientName: 'Test Client',
      content: 'Should not report retained without API key',
      context: 'unit-test',
      category: 'test',
      sourceType: 'interaction',
      sourceId: 'int-test-1',
    });
    assert.equal(res.success, false);
    assert.ok(res.error && res.error.includes('HINDSIGHT_API_KEY'));
  } finally {
    process.env.HINDSIGHT_API_KEY = prevKey;
  }
});

test('isTrivialNoiseContent filters noise while allowing durable client requirements', () => {
  assert.equal(isTrivialNoiseContent('').trivial, true);
  assert.equal(isTrivialNoiseContent('ok').trivial, true);
  assert.equal(isTrivialNoiseContent('Thanks!').trivial, true);
  assert.equal(isTrivialNoiseContent('good morning').trivial, true);
  assert.equal(isTrivialNoiseContent('short note').trivial, true);

  const realRequirement = isTrivialNoiseContent(
    'Acme Digital needs a React website with budget ₹50,000 and no WordPress.'
  );
  assert.equal(realRequirement.trivial, false);
});

test('computeContentHash normalizes whitespace and casing deterministically', () => {
  const h1 = computeContentHash('  Acme Digital prefers   React over WordPress. ');
  const h2 = computeContentHash('acme digital prefers react over wordpress.');
  const h3 = computeContentHash('Aarav Retail prefers minimal design.');
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
  assert.equal(h1.length, 24);
});

test('password hashing and HMAC Bearer token signing/verification work reliably', () => {
  const hash = hashPassword('SecretPass123!');
  assert.equal(verifyPassword('SecretPass123!', hash), true);
  assert.equal(verifyPassword('WrongPass', hash), false);

  const token = signToken({
    id: 'usr_123',
    email: 'lead@clientmind.ai',
    name: 'Lead',
    role: 'admin',
    orgId: 'org_cm',
    orgName: 'ClientMind AI',
    createdAt: new Date().toISOString(),
  });

  const decoded = verifyToken(token);
  assert.ok(decoded);
  assert.equal(decoded?.sub, 'usr_123');
  assert.equal(decoded?.orgId, 'org_cm');

  // Tampered token must fail verification
  assert.equal(verifyToken(`${token}tampered`), null);
});

test('createUserAccount isolates duplicate orgNames with unique orgIds and deleteUserAccountRecords purges cleanly', () => {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const email1 = `unit1_${suffix}@example.test`;
  const email2 = `unit2_${suffix}@example.test`;

  const user1 = createUserAccount({
    email: email1,
    name: 'Unit Tester One',
    password: 'StrongPassword!1',
    orgName: 'Shared Agency Name',
  });

  const user2 = createUserAccount({
    email: email2,
    name: 'Unit Tester Two',
    password: 'StrongPassword!2',
    orgName: 'Shared Agency Name',
  });

  try {
    assert.notEqual(user1.orgId, user2.orgId);

    // Seeded sample clients should exist per org (including Aarav Retail & Acme Digital)
    const clientsUser1 = db
      .prepare('SELECT id, name FROM clients WHERE owner_user_id = ? AND org_id = ?')
      .all(user1.id, user1.orgId) as Array<{ id: string; name: string }>;
    const clientsUser2 = db
      .prepare('SELECT id, name FROM clients WHERE owner_user_id = ? AND org_id = ?')
      .all(user2.id, user2.orgId) as Array<{ id: string; name: string }>;

    assert.ok(clientsUser1.length >= 3);
    assert.ok(clientsUser2.length >= 3);
    assert.ok(clientsUser1.some((c) => c.name.includes('Acme Digital')));
    assert.ok(clientsUser1.some((c) => c.name.includes('Aarav Retail')));
  } finally {
    deleteUserAccountRecords(user1.id, user1.orgId);
    deleteUserAccountRecords(user2.id, user2.orgId);
  }

  assert.equal(getUserById(user1.id), null);
  assert.equal(getUserById(user2.id), null);
});

test('memoryLifecycleService detects contradictions without overwriting, evaluates TTL expiry, and enforces cross-client/org isolation', async () => {
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const user1 = createUserAccount({
    email: `lc1_${suffix}@example.test`,
    name: 'Lifecycle Tester',
    password: 'StrongPassword!1',
    orgName: 'Lifecycle Org',
  });

  try {
    const clients = db
      .prepare('SELECT id, name FROM clients WHERE owner_user_id = ? AND org_id = ?')
      .all(user1.id, user1.orgId) as Array<{ id: string; name: string }>;
    const acme = clients.find((c) => c.name.includes('Acme Digital'))!;
    const aarav = clients.find((c) => c.name.includes('Aarav Retail'))!;
    assert.ok(acme && aarav);

    const acmeScope = { orgId: user1.orgId, userId: user1.id, clientId: acme.id };
    const aaravScope = { orgId: user1.orgId, userId: user1.id, clientId: aarav.id };

    // 1. Record earlier budget fact (₹50,000)
    const first = recordMemoryFactWithContradictionCheck({
      scope: acmeScope,
      factKey: 'budget',
      factValue: '₹50,000',
      category: 'budget',
      sourceType: 'meeting',
      sourceLabel: 'Discovery Call',
      hindsightStatus: 'retained',
      freshnessStatus: 'current',
      verifiedByHuman: true,
    });
    assert.equal(first.conflictDetected, null);
    assert.equal(first.record.freshnessStatus, 'current');

    // 2. Record contradicting budget fact (₹75,000) -> MUST NOT overwrite ₹50,000 automatically
    const second = recordMemoryFactWithContradictionCheck({
      scope: acmeScope,
      factKey: 'budget',
      factValue: '₹75,000',
      category: 'budget',
      sourceType: 'conversation',
      sourceLabel: 'Follow-up Slack Note',
      hindsightStatus: 'retained',
      freshnessStatus: 'current',
      verifiedByHuman: false,
    });
    assert.ok(second.conflictDetected);
    assert.equal(second.conflictDetected?.olderValue, '₹50,000');
    assert.equal(second.conflictDetected?.newerValue, '₹75,000');
    assert.equal(second.conflictDetected?.status, 'unresolved');
    assert.equal(second.record.freshnessStatus, 'unverified');

    // 3. Record a temporary fact already past expiresAt -> refreshAndListClientLifecycle flips to 'expired' without deleting
    recordMemoryFactWithContradictionCheck({
      scope: acmeScope,
      factKey: 'note',
      factValue: 'Q2 promo discount ends Friday',
      category: 'general',
      sourceType: 'user_note',
      sourceLabel: 'Promo Note',
      hindsightStatus: 'retained',
      freshnessStatus: 'temporary',
      expiresAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const acmeLifecycle = refreshAndListClientLifecycle(acmeScope);
    assert.equal(acmeLifecycle.summary.unresolvedConflicts, 1);
    assert.equal(acmeLifecycle.summary.expired, 1);
    assert.ok(acmeLifecycle.records.some((r) => r.factValue === '₹50,000' && r.freshnessStatus === 'current'));

    // 4. Cross-client isolation: Aarav Retail sees 0 Acme Digital records or conflicts
    const aaravLifecycle = refreshAndListClientLifecycle(aaravScope);
    assert.equal(aaravLifecycle.records.length, 0);
    assert.equal(aaravLifecycle.conflicts.length, 0);

    // 5. Resolve conflict keeping newer -> older moves to historical, newer becomes current & verified
    const resolved = await resolveMemoryConflict({
      scope: acmeScope,
      clientName: acme.name,
      conflictId: second.conflictDetected!.id,
      resolution: 'kept_newer',
      resolutionNote: 'Client formally expanded Q3 scope',
      resolvedByEmail: user1.email,
    });
    assert.equal(resolved.conflict?.status, 'kept_newer');

    const afterResolve = refreshAndListClientLifecycle(acmeScope);
    assert.equal(afterResolve.summary.unresolvedConflicts, 0);
    const olderAfter = afterResolve.records.find((r) => r.id === first.record.id);
    const newerAfter = afterResolve.records.find((r) => r.id === second.record.id);
    assert.equal(olderAfter?.freshnessStatus, 'historical');
    assert.equal(newerAfter?.freshnessStatus, 'current');
    assert.equal(newerAfter?.verifiedByHuman, true);

    // 6. Human correction + delete
    const corrected = await correctMemoryRecord({
      scope: acmeScope,
      clientName: acme.name,
      recordId: second.record.id,
      factValue: '₹78,000 (incl. QA)',
      verifiedByHuman: true,
      confidenceNote: 'Adjusted with QA line item',
    });
    assert.equal(corrected.record?.factValue, '₹78,000 (incl. QA)');

    const del = await deleteMemoryRecord({
      scope: acmeScope,
      recordId: first.record.id,
    });
    assert.equal(del.deleted, true);
  } finally {
    deleteUserAccountRecords(user1.id, user1.orgId);
  }
});
