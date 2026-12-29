import type { Request, Response, NextFunction } from 'express';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { authSessions, users } from '../db/schema.ts';
import {
  SESSION_COOKIE_NAME,
  hashToken,
  parseCookieValue,
  verifyCsrfIfCookieAuth,
} from '../lib/authCrypto.ts';

export interface AuthPrincipal {
  uid: string;
  email: string;
  name?: string;
  picture?: string;
  email_verified?: boolean;
  userId?: number;
  authSource: 'session' | 'firebase';
  sessionId?: number;
}

export interface AuthRequest extends Request {
  user?: AuthPrincipal;
}

async function resolveSessionToken(rawToken: string): Promise<AuthPrincipal | null> {
  if (!rawToken || !rawToken.startsWith('vt_')) return null;
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const [row] = await db
    .select({
      sessionId: authSessions.id,
      userId: users.id,
      uid: users.uid,
      email: users.email,
      displayName: users.displayName,
      photoUrl: users.photoUrl,
      emailVerified: users.emailVerified,
      accountStatus: users.accountStatus,
    })
    .from(authSessions)
    .innerJoin(users, eq(authSessions.userId, users.id))
    .where(
      and(
        eq(authSessions.tokenHash, tokenHash),
        isNull(authSessions.revokedAt),
        gt(authSessions.expiresAt, now),
      ),
    )
    .limit(1);

  if (!row || row.accountStatus !== 'active') return null;

  return {
    uid: row.uid,
    email: row.email,
    name: row.displayName ?? undefined,
    picture: row.photoUrl ?? undefined,
    email_verified: row.emailVerified,
    userId: row.userId,
    authSource: 'session',
    sessionId: row.sessionId,
  };
}

async function authenticateRequest(req: AuthRequest): Promise<{
  principal: AuthPrincipal | null;
  csrfFailed: boolean;
}> {
  // 1. Prefer explicit Authorization: Bearer header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) {
      if (token.startsWith('vt_')) {
        const principal = await resolveSessionToken(token);
        return { principal, csrfFailed: false };
      }
      // Firebase ID token (Google OAuth sign-in or legacy client)
      try {
        const decoded = await adminAuth.verifyIdToken(token);
        return {
          principal: {
            uid: decoded.uid,
            email: decoded.email ?? '',
            name: typeof decoded.name === 'string' ? decoded.name : undefined,
            picture: typeof decoded.picture === 'string' ? decoded.picture : undefined,
            email_verified: Boolean(decoded.email_verified),
            authSource: 'firebase',
          },
          csrfFailed: false,
        };
      } catch (error) {
        console.error('Error verifying Firebase ID token:', error);
        return { principal: null, csrfFailed: false };
      }
    }
  }

  // 2. Fall back to HttpOnly session cookie with CSRF check on mutations
  const cookieToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  if (cookieToken) {
    if (!verifyCsrfIfCookieAuth(req)) {
      return { principal: null, csrfFailed: true };
    }
    const principal = await resolveSessionToken(cookieToken);
    return { principal, csrfFailed: false };
  }

  return { principal: null, csrfFailed: false };
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { principal, csrfFailed } = await authenticateRequest(req);
    if (csrfFailed) {
      res.status(403).json({ error: 'Cross-site request rejected. Please refresh and try again.' });
      return;
    }
    if (!principal) {
      res.status(401).json({ error: 'Please sign in to continue.' });
      return;
    }
    req.user = principal;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const { principal, csrfFailed } = await authenticateRequest(req);
    if (!csrfFailed && principal) {
      req.user = principal;
    }
  } catch {
    // Proceed unauthenticated for optional routes
  }
  next();
};
