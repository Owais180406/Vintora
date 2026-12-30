import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq, gt, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { auditLogs, authSessions, authTokens, users } from '../db/schema.ts';
import { getUserWithSeller, recordAuditLog } from '../db/queries.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getCountryConfig } from '../lib/commerceConfig.ts';
import { optionalAuth, requireAuth, type AuthRequest } from '../middleware/auth.ts';
import {
  RESET_TOKEN_TTL_MS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
  VERIFY_TOKEN_TTL_MS,
  checkRateLimit,
  clearSessionCookie,
  escapeHtmlText,
  generateOpaqueToken,
  getClientIp,
  hashPassword,
  hashToken,
  isEmailDeliveryConfigured,
  normalizeEmail,
  parseCookieValue,
  resolvePublicAppUrl,
  sendTransactionalEmail,
  setSessionCookie,
  validatePasswordStrength,
  verifyPassword,
} from '../lib/authCrypto.ts';

export const authRouter = Router();

async function createDbSession(req: Request, res: Response, userId: number): Promise<string> {
  const rawToken = `vt_${crypto.randomBytes(32).toString('base64url')}`;
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const userAgent = String(req.headers['user-agent'] ?? '').slice(0, 240);

  await db.insert(authSessions).values({
    userId,
    tokenHash,
    userAgent,
    expiresAt,
  });

  setSessionCookie(req, res, rawToken);
  return rawToken;
}

async function findUserByEmailCI(email: string) {
  const normalized = normalizeEmail(email);
  const [row] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${normalized}`)
    .limit(1);
  return row ?? null;
}

async function issueVerificationEmail(req: Request, user: { id: number; email: string; displayName: string | null }) {
  if (!isEmailDeliveryConfigured()) {
    return { sent: false, configured: false };
  }
  const { raw, hash } = generateOpaqueToken(32);
  await db.insert(authTokens).values({
    userId: user.id,
    tokenHash: hash,
    purpose: 'email_verify',
    expiresAt: new Date(Date.now() + VERIFY_TOKEN_TTL_MS),
  });
  const link = `${resolvePublicAppUrl(req)}/?mode=verifyEmail&token=${encodeURIComponent(raw)}`;
  const safeName = escapeHtmlText(user.displayName || 'Valued Member');
  const emailWordmark = `<span style="font-family:'Great Vibes',Georgia,serif;font-size:1.38em;font-weight:400;font-style:normal;letter-spacing:0.012em;white-space:nowrap;">Vintora</span>`;
  const sent = await sendTransactionalEmail({
    to: user.email,
    subject: 'Verify your VINTORA email address',
    text: `Hello ${user.displayName || 'Member'},\n\nPlease verify your VINTORA email address by opening this link (valid for 24 hours):\n${link}\n\nIf you did not create this account, you can safely ignore this message.`,
    html: `<p>Hello ${safeName},</p><p>Please verify your ${emailWordmark} email address using the link below (valid for 24 hours):</p><p><a href="${escapeHtmlText(link)}">Verify Email Address</a></p><p>If you did not create this account, you can safely ignore this message.</p>`,
  });
  return { sent: sent.sent, configured: true };
}

// 1. Public Auth Capability Status (honest configuration reporting)
authRouter.get('/config-status', (_req: Request, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    emailPasswordBackend: true,
    googleOAuthConfigured: true,
    emailDeliveryConfigured: isEmailDeliveryConfigured(),
    passwordHashing: 'scrypt (N=16384, r=8, p=1, random 128-bit salt)',
    totpMfaAvailable: false,
    passkeyWebAuthnAvailable: false,
    note: 'TOTP authenticator apps and WebAuthn passkeys are not yet enrolled on this server. Google Sign-In benefits from your Google account MFA.',
  });
});

// 2. Register New Account (PostgreSQL + scrypt + DB session)
const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name (at least 2 characters).').max(80),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
  confirmPassword: z.string().optional(),
  countryCode: z.string().min(2).max(4).optional().default('US'),
  acceptTerms: z.boolean().optional(),
});

authRouter.post('/register', async (req: Request, res: Response) => {
  const ip = getClientIp(req);
  const limit = checkRateLimit(`register:${ip}`, 10, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({
      error: `Too many registration attempts. Please try again in ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
    });
    return;
  }

  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Please check your registration details.',
    });
    return;
  }

  const { fullName, password, confirmPassword, countryCode, acceptTerms } = parsed.data;
  const email = normalizeEmail(parsed.data.email);

  if (acceptTerms === false) {
    res.status(400).json({ error: 'Please accept the Terms of Service and Privacy Policy.' });
    return;
  }

  const strengthErr = validatePasswordStrength(password);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  try {
    const existing = await findUserByEmailCI(email);
    if (existing) {
      res.status(409).json({
        error:
          existing.authProvider === 'google' && !existing.passwordHash
            ? 'An account with this email already exists via Google Sign-In. Please click Continue with Google.'
            : 'An account with this email already exists. Please sign in instead.',
      });
      return;
    }

    const countryCfg = getCountryConfig(countryCode);
    const uid = `email_${crypto.randomUUID()}`;
    const passwordHash = hashPassword(password);

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: fullName,
        passwordHash,
        authProvider: 'email',
        emailVerified: false,
        accountStatus: 'active',
        termsAcceptedAt: new Date(),
        lastLoginAt: new Date(),
        preferredCountry: countryCfg.code,
        preferredCurrency: countryCfg.defaultCurrency,
        role: 'customer',
      })
      .returning();

    const sessionToken = await createDbSession(req, res, created.id);
    const verifyInfo = await issueVerificationEmail(req, created);

    await recordAuditLog(
      created.id,
      'auth.register',
      'user',
      String(created.id),
      `Registered email account (${countryCfg.code}). Email verify sent: ${verifyInfo.sent}`,
    );

    const profile = await getUserWithSeller(created.uid);
    res.status(201).json({
      user: profile,
      sessionToken,
      emailVerificationSent: verifyInfo.sent,
      emailDeliveryConfigured: verifyInfo.configured,
    });
  } catch (error) {
    const pgCode =
      (error as { code?: unknown; cause?: { code?: unknown } } | null)?.code ??
      (error as { cause?: { code?: unknown } } | null)?.cause?.code;
    if (pgCode === '23505') {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }
    console.error('Account registration error:', error);
    res.status(500).json({ error: 'Could not create your account right now. Please try again.' });
  }
});

// 3. Existing User Login (Email + Password)
const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  password: z.string().min(1, 'Please enter your password.').max(128),
});

authRouter.post('/login', async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter your email and password.' });
    return;
  }

  const email = normalizeEmail(parsed.data.email);
  const ip = getClientIp(req);
  const ipLimit = checkRateLimit(`login_ip:${ip}`, 25, 15 * 60 * 1000);
  const emailLimit = checkRateLimit(`login_acct:${ip}:${email}`, 10, 15 * 60 * 1000);
  if (!ipLimit.allowed || !emailLimit.allowed) {
    const wait = Math.max(ipLimit.retryAfterSec, emailLimit.retryAfterSec);
    res.setHeader('Retry-After', String(wait));
    res.status(429).json({
      error: `Too many sign-in attempts. Please wait ${Math.ceil(wait / 60)} minute(s) before trying again.`,
    });
    return;
  }

  try {
    const user = await findUserByEmailCI(email);
    if (!user) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    if (user.accountStatus !== 'active') {
      res.status(403).json({
        error: 'This account is temporarily unavailable. Please contact VINTORA support.',
      });
      return;
    }

    if (!user.passwordHash) {
      res.status(401).json({
        error:
          'This account was created with Google Sign-In. Please click Continue with Google, or use Forgot Password to set a password.',
      });
      return;
    }

    const ok = verifyPassword(parsed.data.password, user.passwordHash);
    if (!ok) {
      await recordAuditLog(user.id, 'auth.login_failed', 'user', String(user.id), 'Invalid password attempt');
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }

    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    const sessionToken = await createDbSession(req, res, user.id);
    await recordAuditLog(user.id, 'auth.login_success', 'user', String(user.id), 'Email/password sign-in');

    const profile = await getUserWithSeller(user.uid);
    res.json({ user: profile, sessionToken });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
});

// 4. Google OAuth Session Bridge (verifies real Firebase Google ID token, safely links by verified email)
authRouter.post('/google-session', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const bodyToken = typeof req.body?.idToken === 'string' ? req.body.idToken : '';
  const idToken =
    authHeader && authHeader.startsWith('Bearer ')
      ? authHeader.slice('Bearer '.length).trim()
      : bodyToken.trim();

  if (!idToken) {
    res.status(400).json({ error: 'Missing Google authentication token.' });
    return;
  }

  const countryCode = typeof req.body?.countryCode === 'string' ? req.body.countryCode : 'US';
  const countryCfg = getCountryConfig(countryCode);

  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    const email = decoded.email ? normalizeEmail(decoded.email) : '';
    const displayName = typeof decoded.name === 'string' && decoded.name.trim() ? decoded.name.trim() : null;
    const photoUrl = typeof decoded.picture === 'string' && decoded.picture.trim() ? decoded.picture.trim() : null;
    const googleEmailVerified = Boolean(decoded.email_verified);

    if (!email) {
      res.status(400).json({ error: 'Google did not provide an email address for this account.' });
      return;
    }

    // 1. Match existing user by Firebase UID
    let [user] = await db.select().from(users).where(eq(users.uid, decoded.uid)).limit(1);

    // 2. Otherwise safely link by verified email only (prevents unverified account takeover)
    if (!user && googleEmailVerified) {
      const existingByEmail = await findUserByEmailCI(email);
      if (existingByEmail) {
        const [linked] = await db
          .update(users)
          .set({
            emailVerified: true,
            authProvider: existingByEmail.passwordHash ? 'both' : 'google',
            displayName: existingByEmail.displayName || displayName,
            photoUrl: existingByEmail.photoUrl || photoUrl,
            lastLoginAt: new Date(),
          })
          .where(eq(users.id, existingByEmail.id))
          .returning();
        user = linked;
      }
    }

    // 3. Create new account if no match found
    if (!user) {
      const [created] = await db
        .insert(users)
        .values({
          uid: decoded.uid,
          email,
          displayName: displayName || email.split('@')[0] || 'VINTORA Member',
          photoUrl,
          authProvider: 'google',
          emailVerified: googleEmailVerified,
          accountStatus: 'active',
          termsAcceptedAt: new Date(),
          lastLoginAt: new Date(),
          preferredCountry: countryCfg.code,
          preferredCurrency: countryCfg.defaultCurrency,
          role: 'customer',
        })
        .returning();
      user = created;
    } else {
      if (user.accountStatus !== 'active') {
        res.status(403).json({
          error: 'This account is temporarily unavailable. Please contact VINTORA support.',
        });
        return;
      }
      await db
        .update(users)
        .set({
          lastLoginAt: new Date(),
          ...(googleEmailVerified ? { emailVerified: true } : {}),
          ...(photoUrl && !user.photoUrl ? { photoUrl } : {}),
        })
        .where(eq(users.id, user.id));
    }

    const sessionToken = await createDbSession(req, res, user.id);
    await recordAuditLog(user.id, 'auth.google_login', 'user', String(user.id), 'Google OAuth verified sign-in');

    const profile = await getUserWithSeller(user.uid);
    res.json({ user: profile, sessionToken });
  } catch (error) {
    console.error('Google OAuth verification failed:', error);
    res.status(401).json({
      error: 'Could not verify Google sign-in token. Please try again.',
    });
  }
});

// 5. Restore Current Session (cookie or Bearer token)
authRouter.get('/session', optionalAuth, async (req: AuthRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!req.user?.uid) {
    res.json({ authenticated: false, user: null });
    return;
  }
  try {
    const profile = await getUserWithSeller(req.user.uid);
    if (!profile) {
      res.json({ authenticated: false, user: null });
      return;
    }
    res.json({ authenticated: true, user: profile });
  } catch {
    res.json({ authenticated: false, user: null });
  }
});

// 6. Logout (revoke active DB session + clear HttpOnly cookie)
authRouter.post('/logout', async (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer vt_')
    ? authHeader.slice('Bearer '.length).trim()
    : null;
  const cookieToken = parseCookieValue(req.headers.cookie, SESSION_COOKIE_NAME);
  const rawToken = bearerToken || cookieToken;

  if (rawToken && rawToken.startsWith('vt_')) {
    try {
      const tokenHash = hashToken(rawToken);
      const [revoked] = await db
        .update(authSessions)
        .set({ revokedAt: new Date() })
        .where(eq(authSessions.tokenHash, tokenHash))
        .returning({ userId: authSessions.userId });
      if (revoked) {
        await recordAuditLog(revoked.userId, 'auth.logout', 'user', String(revoked.userId), 'Session revoked');
      }
    } catch (err) {
      console.error('Session revoke error:', err);
    }
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

// 7. Revoke All Sessions
authRouter.post('/logout-all', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await db.select({ id: users.id }).from(users).where(eq(users.uid, req.user!.uid)).limit(1);
    if (user[0]) {
      await db
        .update(authSessions)
        .set({ revokedAt: new Date() })
        .where(and(eq(authSessions.userId, user[0].id), isNull(authSessions.revokedAt)));
      await recordAuditLog(user[0].id, 'auth.logout_all', 'user', String(user[0].id), 'All sessions revoked');
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not revoke all sessions.' });
  }
});

// 7b. List Active Sessions for Authenticated User (never exposes token hashes)
authRouter.get('/sessions', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.uid, req.user!.uid)).limit(1);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const now = new Date();
    const rows = await db
      .select({
        id: authSessions.id,
        userAgent: authSessions.userAgent,
        createdAt: authSessions.createdAt,
        expiresAt: authSessions.expiresAt,
      })
      .from(authSessions)
      .where(
        and(
          eq(authSessions.userId, user.id),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, now),
        ),
      )
      .orderBy(desc(authSessions.createdAt))
      .limit(20);

    res.json({
      sessions: rows.map((r) => ({
        id: r.id,
        deviceLabel: summarizeUserAgent(r.userAgent),
        createdAt: r.createdAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        isCurrent: req.user?.sessionId === r.id,
      })),
    });
  } catch (error) {
    console.error('List sessions failed:', error);
    res.status(500).json({ error: 'Could not load active sessions.' });
  }
});

// 7c. Revoke One Specific Session (IDOR-protected by user ownership)
authRouter.delete('/sessions/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const sessionId = Number(req.params['id']);
  if (!Number.isInteger(sessionId) || sessionId <= 0) {
    res.status(400).json({ error: 'Invalid session ID.' });
    return;
  }
  try {
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.uid, req.user!.uid)).limit(1);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const [revoked] = await db
      .update(authSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(authSessions.id, sessionId), eq(authSessions.userId, user.id), isNull(authSessions.revokedAt)))
      .returning({ id: authSessions.id });
    if (!revoked) {
      res.status(404).json({ error: 'Active session not found.' });
      return;
    }
    await recordAuditLog(user.id, 'auth.session_revoked', 'session', String(sessionId), 'User revoked device session');
    if (req.user?.sessionId === sessionId) {
      clearSessionCookie(req, res);
    }
    res.json({ ok: true, revokedCurrent: req.user?.sessionId === sessionId });
  } catch (error) {
    console.error('Revoke session failed:', error);
    res.status(500).json({ error: 'Could not revoke session.' });
  }
});

// 7d. Recent Security & Login Activity for Authenticated User Only
authRouter.get('/security-events', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.uid, req.user!.uid)).limit(1);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const rows = await db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        entityType: auditLogs.entityType,
        details: auditLogs.details,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .where(eq(auditLogs.actorUserId, user.id))
      .orderBy(desc(auditLogs.createdAt))
      .limit(25);

    res.json({
      events: rows.map((r) => ({
        id: r.id,
        action: r.action,
        entityType: r.entityType,
        summary: r.details.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, '[email]').slice(0, 160),
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error('Load security events failed:', error);
    res.status(500).json({ error: 'Could not load security activity.' });
  }
});

function summarizeUserAgent(ua: string): string {
  const s = (ua || '').toLowerCase();
  const os = s.includes('iphone') ? 'iPhone'
    : s.includes('ipad') ? 'iPad'
    : s.includes('android') ? 'Android'
    : s.includes('mac os') || s.includes('macintosh') ? 'macOS'
    : s.includes('windows') ? 'Windows'
    : s.includes('linux') ? 'Linux'
    : 'Unknown Device';
  const browser = s.includes('edg/') ? 'Edge'
    : s.includes('chrome/') && !s.includes('edg/') ? 'Chrome'
    : s.includes('safari/') && !s.includes('chrome/') ? 'Safari'
    : s.includes('firefox/') ? 'Firefox'
    : 'Web Browser';
  return `${browser} on ${os}`;
}

// 8. Forgot Password (non-enumerating, single-use expiring token)
authRouter.post('/forgot-password', async (req: Request, res: Response) => {
  const emailRaw = typeof req.body?.email === 'string' ? req.body.email : '';
  const emailSchema = z.string().trim().email();
  const parsedEmail = emailSchema.safeParse(emailRaw);
  if (!parsedEmail.success) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }

  const ip = getClientIp(req);
  const limit = checkRateLimit(`forgot:${ip}`, 8, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ error: 'Too many reset requests. Please try again later.' });
    return;
  }

  const emailConfigured = isEmailDeliveryConfigured();
  const genericResponse = emailConfigured
    ? 'If an account exists for that email address, a password reset link has been sent (valid for 30 minutes).'
    : 'Transactional email delivery is not configured on this server (RESEND_API_KEY and EMAIL_FROM are required). For Google-linked accounts, please sign in with Google.';

  try {
    const user = await findUserByEmailCI(parsedEmail.data);
    if (user && user.accountStatus === 'active') {
      const { raw, hash } = generateOpaqueToken(32);
      await db.insert(authTokens).values({
        userId: user.id,
        tokenHash: hash,
        purpose: 'password_reset',
        expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
      });
      if (emailConfigured) {
        const link = `${resolvePublicAppUrl(req)}/?mode=resetPassword&token=${encodeURIComponent(raw)}`;
        const safeName = escapeHtmlText(user.displayName || 'Member');
        const emailWordmark = `<span style="font-family:'Great Vibes',Georgia,serif;font-size:1.38em;font-weight:400;font-style:normal;letter-spacing:0.012em;white-space:nowrap;">Vintora</span>`;
        await sendTransactionalEmail({
          to: user.email,
          subject: 'Reset your VINTORA password',
          text: `Hello ${user.displayName || 'Member'},\n\nReset your VINTORA password using this single-use link (expires in 30 minutes):\n${link}\n\nIf you did not request this, ignore this email.`,
          html: `<p>Hello ${safeName},</p><p>Reset your ${emailWordmark} password using this single-use link (expires in 30 minutes):</p><p><a href="${escapeHtmlText(link)}">Reset Password</a></p><p>If you did not request this, you can safely ignore this email.</p>`,
        });
      }
      await recordAuditLog(
        user.id,
        'auth.password_reset_requested',
        'user',
        String(user.id),
        `Reset token created (email configured: ${emailConfigured})`,
      );
    }

    res.json({
      ok: true,
      emailDeliveryConfigured: emailConfigured,
      message: genericResponse,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    res.status(500).json({ error: 'Unable to process password reset request right now.' });
  }
});

// 9. Reset Password (verifies token hash, single-use, invalidates existing sessions)
const resetSchema = z.object({
  token: z.string().min(16, 'Invalid or missing reset token.'),
  password: z.string().min(8).max(128),
  confirmPassword: z.string(),
});

authRouter.post('/reset-password', async (req: Request, res: Response) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid password reset request.' });
    return;
  }
  const strengthErr = validatePasswordStrength(parsed.data.password);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }
  if (parsed.data.password !== parsed.data.confirmPassword) {
    res.status(400).json({ error: 'Passwords do not match.' });
    return;
  }

  try {
    const tokenHash = hashToken(parsed.data.token.trim());
    const now = new Date();
    const [tok] = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.purpose, 'password_reset'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!tok) {
      res.status(400).json({ error: 'This password reset link is invalid or has expired.' });
      return;
    }

    const newHash = hashPassword(parsed.data.password);
    const [user] = await db.select().from(users).where(eq(users.id, tok.userId)).limit(1);
    if (!user) {
      res.status(400).json({ error: 'Account not found for this reset token.' });
      return;
    }

    const consumed = await db.transaction(async (tx) => {
      const [marked] = await tx
        .update(authTokens)
        .set({ usedAt: now })
        .where(and(eq(authTokens.id, tok.id), isNull(authTokens.usedAt)))
        .returning({ id: authTokens.id });
      if (!marked) return false;
      await tx
        .update(users)
        .set({
          passwordHash: newHash,
          authProvider: user.authProvider === 'google' ? 'both' : user.authProvider,
        })
        .where(eq(users.id, user.id));
      // Revoke all existing sessions after password change
      await tx
        .update(authSessions)
        .set({ revokedAt: now })
        .where(and(eq(authSessions.userId, user.id), isNull(authSessions.revokedAt)));
      return true;
    });
    if (!consumed) {
      res.status(400).json({ error: 'This password reset link has already been used.' });
      return;
    }

    await recordAuditLog(
      user.id,
      'auth.password_reset_completed',
      'user',
      String(user.id),
      'Password updated via single-use token; prior sessions revoked',
    );
    clearSessionCookie(req, res);
    res.json({ ok: true, message: 'Password updated successfully. Please sign in with your new password.' });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Could not reset password right now.' });
  }
});

// 10. Resend Email Verification (rate-limited, honest disclosure if SMTP/Resend unset)
authRouter.post('/send-verification', requireAuth, async (req: AuthRequest, res: Response) => {
  const limit = checkRateLimit(`verify_resend:${req.user!.uid}`, 3, 10 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ error: 'Please wait a few minutes before requesting another verification email.' });
    return;
  }
  try {
    const [user] = await db.select().from(users).where(eq(users.uid, req.user!.uid)).limit(1);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (user.emailVerified) {
      res.json({ sent: false, alreadyVerified: true, emailDeliveryConfigured: isEmailDeliveryConfigured(), message: 'Your email address is already verified.' });
      return;
    }
    const result = await issueVerificationEmail(req, user);
    if (!result.configured) {
      res.status(503).json({
        sent: false,
        emailDeliveryConfigured: false,
        error: 'Email delivery is not configured on this server (RESEND_API_KEY and EMAIL_FROM are required).',
      });
      return;
    }
    if (!result.sent) {
      res.status(502).json({
        sent: false,
        emailDeliveryConfigured: true,
        error: 'Verification email could not be delivered right now. Please try again later.',
      });
      return;
    }
    res.json({ sent: true, emailDeliveryConfigured: true, message: `Verification email sent to ${user.email}.` });
  } catch (error) {
    console.error('Send verification error:', error);
    res.status(500).json({ error: 'Could not send verification email.' });
  }
});

// 11. Verify Email Token
authRouter.post('/verify-email', async (req: Request, res: Response) => {
  const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (rawToken.length < 16) {
    res.status(400).json({ error: 'Invalid verification link.' });
    return;
  }
  try {
    const tokenHash = hashToken(rawToken);
    const now = new Date();
    const [tok] = await db
      .select()
      .from(authTokens)
      .where(
        and(
          eq(authTokens.tokenHash, tokenHash),
          eq(authTokens.purpose, 'email_verify'),
          isNull(authTokens.usedAt),
          gt(authTokens.expiresAt, now),
        ),
      )
      .limit(1);

    if (!tok) {
      res.status(400).json({ error: 'This verification link is invalid or has already expired.' });
      return;
    }

    const consumed = await db.transaction(async (tx) => {
      const [marked] = await tx
        .update(authTokens)
        .set({ usedAt: now })
        .where(and(eq(authTokens.id, tok.id), isNull(authTokens.usedAt)))
        .returning({ id: authTokens.id });
      if (!marked) return false;
      await tx.update(users).set({ emailVerified: true }).where(eq(users.id, tok.userId));
      return true;
    });
    if (!consumed) {
      res.status(400).json({ error: 'This verification link has already been used.' });
      return;
    }

    await recordAuditLog(tok.userId, 'auth.email_verified', 'user', String(tok.userId), 'Email verified via token');
    res.json({ ok: true, message: 'Your email address has been verified.' });
  } catch (error) {
    console.error('Verify email error:', error);
    res.status(500).json({ error: 'Could not verify email right now.' });
  }
});

// 12. Change Password (for signed-in users)
authRouter.post('/change-password', requireAuth, async (req: AuthRequest, res: Response) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

  const strengthErr = validatePasswordStrength(newPassword);
  if (strengthErr) {
    res.status(400).json({ error: strengthErr });
    return;
  }
  if (newPassword !== confirmPassword) {
    res.status(400).json({ error: 'New passwords do not match.' });
    return;
  }
  try {
    const [user] = await db.select().from(users).where(eq(users.uid, req.user!.uid)).limit(1);
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    if (user.passwordHash && !verifyPassword(currentPassword, user.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    await db
      .update(users)
      .set({
        passwordHash: hashPassword(newPassword),
        authProvider: user.authProvider === 'google' ? 'both' : user.authProvider,
      })
      .where(eq(users.id, user.id));
    await recordAuditLog(user.id, 'auth.password_changed', 'user', String(user.id), 'Password updated by user');
    res.json({ ok: true, message: 'Password updated successfully.' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Could not update password.' });
  }
});
