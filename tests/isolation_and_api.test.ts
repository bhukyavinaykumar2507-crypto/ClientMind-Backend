import test from 'node:test';
import assert from 'node:assert/strict';
import { verifyScopedMemories, buildScopeTags, retainClientMemory } from '../server/services/hindsightService.ts';
import { hashPassword, verifyPassword, signToken, verifyToken } from '../server/auth.ts';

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
  ];

  const checked = verifyScopedMemories(mixedResults, scopeA);
  assert.equal(checked.verified.length, 1);
  assert.equal(checked.verified[0].id, 'mem-a');
  assert.equal(checked.blockedCount, 3);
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
