import type { Request, Response, NextFunction } from 'express';
import { getDb, saveDb } from './store.ts';
import { hashToken } from './crypto.ts';
import type { DbUser } from './types.ts';
import type { UserRole } from '../src/shared/types.ts';

export const SESSION_COOKIE_NAME = 'jams_session';

export interface AuthedRequest extends Request {
  authUser?: DbUser;
  authSessionId?: string;
}

export function isHttpsRequest(req: Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] ?? '');
  return req.secure || proto.split(',')[0].trim() === 'https';
}

export function setSessionCookie(req: Request, res: Response, rawToken: string, maxAgeMs: number) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(rawToken)}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${Math.floor(maxAgeMs / 1000)}`,
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearSessionCookie(req: Request, res: Response) {
  const secure = isHttpsRequest(req);
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'Max-Age=0',
    secure ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (secure) {
    parts.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function attachAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store');
  const rawToken = req.cookies?.[SESSION_COOKIE_NAME];
  if (!rawToken || typeof rawToken !== 'string') {
    return next();
  }
  const db = getDb();
  const digest = hashToken(rawToken);
  const session = db.sessions.find(
    (s) => s.tokenHash === digest && !s.revokedAt && Date.parse(s.expiresAt) > Date.now(),
  );
  if (!session) {
    return next();
  }
  const user = db.users.find((u) => u.id === session.userId);
  if (!user || user.status === 'suspended' || user.status === 'rejected') {
    session.revokedAt = new Date().toISOString();
    saveDb(db);
    return next();
  }
  req.authUser = user;
  req.authSessionId = session.id;
  return next();
}

export function verifyCsrfOrigin(req: Request, res: Response, next: NextFunction) {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return next();
  }
  const hasSessionCookie = Boolean(req.cookies?.[SESSION_COOKIE_NAME]);
  if (!hasSessionCookie) {
    return next();
  }
  const xrw = String(req.headers['x-requested-with'] ?? '');
  if (xrw === 'XMLHttpRequest') {
    return next();
  }
  const origin = req.headers.origin;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        return next();
      }
    } catch {
      // fall through to 403
    }
  }
  return res.status(403).json({ error: { code: 'CSRF_FORBIDDEN', message: 'Request origin check failed.' } });
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' } });
  }
  return next();
}

export function requirePasswordChanged(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.authUser) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' } });
  }
  if (req.authUser.mustChangePassword) {
    return res.status(403).json({
      error: {
        code: 'PASSWORD_CHANGE_REQUIRED',
        message: 'You must change your temporary or initial password before continuing.',
      },
    });
  }
  return next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!req.authUser) {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' } });
    }
    if (!roles.includes(req.authUser.role)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission for this action.' } });
    }
    return next();
  };
}
