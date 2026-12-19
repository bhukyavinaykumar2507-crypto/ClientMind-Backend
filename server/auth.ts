import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, mapUserRow, newId, seedSampleClientsForOrg } from './db.ts';
import type { AuthUser } from './types.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET?.trim() || EPHEMERAL_SECRET;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

interface TokenPayload {
  sub: string;
  orgId: string;
  role: string;
  exp: number;
}

export function signToken(user: AuthUser): string {
  const payload: TokenPayload = {
    sub: user.id,
    orgId: user.orgId,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!decoded.sub || !decoded.orgId || decoded.exp < Date.now()) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function getUserCount(): number {
  const row = db.prepare('SELECT COUNT(*) as cnt FROM users').get() as { cnt: number };
  return row.cnt;
}

export function getEnvPasscode(): string {
  return (process.env.DEMO_ACCESS_PASSCODE || '').trim();
}

export function getUserById(userId: string): AuthUser | null {
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as
    | Record<string, unknown>
    | undefined;
  return row ? mapUserRow(row) : null;
}

export function getUserByEmail(email: string): (AuthUser & { passwordHash: string }) | null {
  const row = db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase().trim()) as
    | Record<string, unknown>
    | undefined;
  if (!row) return null;
  return {
    ...mapUserRow(row),
    passwordHash: String(row.password_hash),
  };
}

export function createUserAccount(params: {
  email: string;
  name: string;
  password: string;
  orgName?: string;
  orgId?: string;
  role?: 'admin' | 'member';
}): AuthUser {
  const id = newId('usr');
  const cleanOrgName = (params.orgName || process.env.HINDSIGHT_ORG || 'ClientMind AI').trim();
  const orgSlug =
    cleanOrgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'org';
  const orgId = params.orgId || `org_${orgSlug}_${crypto.randomBytes(4).toString('hex')}`;
  const now = new Date().toISOString();
  const passwordHash = hashPassword(params.password);

  db.prepare(
    `INSERT INTO users (id, email, name, role, org_id, org_name, password_hash, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    params.email.toLowerCase().trim(),
    params.name.trim(),
    params.role || 'admin',
    orgId,
    cleanOrgName,
    passwordHash,
    now
  );

  seedSampleClientsForOrg(orgId, id);

  return {
    id,
    email: params.email.toLowerCase().trim(),
    name: params.name.trim(),
    role: params.role || 'admin',
    orgId,
    orgName: cleanOrgName,
    createdAt: now,
  };
}

export function deleteUserAccountRecords(userId: string, orgId: string): void {
  db.exec('BEGIN');
  try {
    db.prepare('DELETE FROM evaluation_runs WHERE user_id = ? AND org_id = ?').run(userId, orgId);
    db.prepare('DELETE FROM hindsight_operations WHERE user_id = ? AND org_id = ?').run(userId, orgId);
    db.prepare('DELETE FROM clients WHERE owner_user_id = ? AND org_id = ?').run(userId, orgId);
    db.prepare('DELETE FROM users WHERE id = ? AND org_id = ?').run(userId, orgId);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function extractBearerUser(req: Request): AuthUser | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) return null;
  return getUserById(payload.sub);
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const user = extractBearerUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.user = user;
  next();
}
