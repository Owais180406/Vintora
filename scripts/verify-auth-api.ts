/**
 * Automated End-to-End API & Authentication Regression Test Suite
 *
 * Tests all 7 previously-404 endpoints, JSON-only unknown API 404 handling,
 * simplified 3-field registration, login, session persistence (Bearer & Cookie),
 * CSRF cross-origin protection, password reset safeguards, logout revocation,
 * and basic catalog -> product detail journey.
 *
 * Always cleans up its temporary QA user row on exit.
 *
 * Run with: npx tsx scripts/verify-auth-api.ts
 */
import dotenv from 'dotenv';
import fs from 'fs';
import { eq } from 'drizzle-orm';

if (fs.existsSync('.env')) {
  dotenv.config({ path: '.env', quiet: true });
}

import { db } from '../src/db/index.ts';
import { auditLogs, authSessions, authTokens, users } from '../src/db/schema.ts';

const BASE = process.env['VERIFY_BASE_URL']?.replace(/\/+$/, '') || 'http://127.0.0.1:3000';
const results: Array<{ name: string; pass: boolean; detail: string }> = [];

function check(name: string, pass: boolean, detail: string) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} — ${detail}`);
}

async function main() {
  const qaEmail = `qa_verify_${Date.now()}@example.com`;
  let createdUserId: number | null = null;

  try {
    // 1. All 7 previously-404 endpoints + JSON 404 handler
    const endpoints: Array<[string, (d: Record<string, unknown>) => boolean]> = [
      ['/api/brands?country=US', (d) => Array.isArray(d['brands'])],
      ['/api/commerce/rates', (d) => d['base'] === 'USD' && typeof d['rates'] === 'object'],
      ['/api/auth/session', (d) => d['authenticated'] === false],
      ['/api/categories', (d) => Array.isArray(d['categories']) && (d['categories'] as unknown[]).length > 0],
      ['/api/commerce/suggest-country', (d) => 'suggestedCountryCode' in d],
      ['/api/videos', (d) => Array.isArray(d['videos'])],
      ['/api/auth/config-status', (d) => d['emailPasswordBackend'] === true],
    ];

    for (const [ep, okFn] of endpoints) {
      const r = await fetch(`${BASE}${ep}`);
      const ct = r.headers.get('content-type') || '';
      const d = ct.includes('application/json') ? ((await r.json()) as Record<string, unknown>) : null;
      check(`endpoint ${ep}`, r.status === 200 && Boolean(d) && okFn(d!), `HTTP ${r.status} ct=${ct.split(';')[0]}`);
    }

    const missing = await fetch(`${BASE}/api/nonexistent-qa-route`);
    const missingCt = missing.headers.get('content-type') || '';
    check('unknown_api_json_404', missing.status === 404 && missingCt.includes('application/json'), `HTTP ${missing.status} ct=${missingCt.split(';')[0]}`);

    // 2. Auth validation failures
    const badEmail = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'QA User', email: 'not-an-email', password: 'Password123' }),
    });
    check('auth_invalid_email', badEmail.status === 400, `HTTP ${badEmail.status}`);

    const weakPw = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'QA User', email: qaEmail, password: 'short' }),
    });
    check('auth_weak_password', weakPw.status === 400, `HTTP ${weakPw.status}`);

    const missingName = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'A', email: qaEmail, password: 'Password123' }),
    });
    check('auth_missing_name', missingName.status === 400, `HTTP ${missingName.status}`);

    // 3. Valid simplified 3-field registration (no confirmPassword or acceptTerms required)
    const reg = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'vintora-web' },
      body: JSON.stringify({ fullName: 'QA Verifier', email: qaEmail, password: 'Password123' }),
    });
    const regData = (await reg.json()) as { user?: { id?: number }; sessionToken?: string };
    const cookieHeader = reg.headers.get('set-cookie')?.split(';')[0] || '';
    const bearerToken = regData.sessionToken || '';
    createdUserId = regData.user?.id ?? null;
    check('auth_simplified_3field_register', reg.status === 201 && Boolean(createdUserId) && Boolean(bearerToken), `HTTP ${reg.status} hasCookie=${Boolean(cookieHeader)}`);

    // 4. Duplicate email rejected with 409
    const dup = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fullName: 'QA Verifier', email: qaEmail, password: 'Password123' }),
    });
    check('auth_duplicate_email_409', dup.status === 409, `HTTP ${dup.status}`);

    // 5. Wrong password rejected with 401
    const wrongPw = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: qaEmail, password: 'WrongPassword99' }),
    });
    check('auth_wrong_password_401', wrongPw.status === 401, `HTTP ${wrongPw.status}`);

    // 6. Valid login returns 200 & session token
    const login = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: qaEmail, password: 'Password123' }),
    });
    const loginData = (await login.json()) as { sessionToken?: string };
    const loginCookie = login.headers.get('set-cookie')?.split(';')[0] || '';
    check('auth_valid_login_200', login.status === 200 && Boolean(loginData.sessionToken), `HTTP ${login.status}`);

    // 7. Session persistence via Bearer AND HttpOnly Cookie
    const sessBearer = await fetch(`${BASE}/api/auth/session`, {
      headers: { Authorization: `Bearer ${loginData.sessionToken}` },
    });
    const sbJson = (await sessBearer.json()) as { authenticated?: boolean };
    check('auth_session_bearer', sessBearer.status === 200 && sbJson.authenticated === true, `authenticated=${sbJson.authenticated}`);

    const sessCookie = await fetch(`${BASE}/api/auth/session`, {
      headers: { Cookie: loginCookie },
    });
    const scJson = (await sessCookie.json()) as { authenticated?: boolean };
    check('auth_session_cookie', sessCookie.status === 200 && scJson.authenticated === true, `authenticated=${scJson.authenticated}`);

    // 8. Cross-origin CSRF protection on cookie mutation
    const csrf = await fetch(`${BASE}/api/settings`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Cookie: loginCookie,
        Origin: 'https://evil.example.com',
      },
      body: JSON.stringify({ displayName: 'Blocked' }),
    });
    check('auth_csrf_cross_origin_403', csrf.status === 403, `HTTP ${csrf.status}`);

    // 9. Protected profile + forgot password + invalid reset token
    const me = await fetch(`${BASE}/api/me`, {
      headers: { Authorization: `Bearer ${loginData.sessionToken}` },
    });
    check('auth_me_200', me.status === 200, `HTTP ${me.status}`);

    const forgot = await fetch(`${BASE}/api/auth/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: qaEmail }),
    });
    check('auth_forgot_200', forgot.status === 200, `HTTP ${forgot.status}`);

    const badReset = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: 'invalid_token_1234567890',
        password: 'NewPassword123',
        confirmPassword: 'NewPassword123',
      }),
    });
    check('auth_bad_reset_400', badReset.status === 400, `HTTP ${badReset.status}`);

    // 10. Logout & verify session revoked
    const out = await fetch(`${BASE}/api/auth/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${loginData.sessionToken}` },
    });
    check('auth_logout_200', out.status === 200, `HTTP ${out.status}`);

    const afterOut = await fetch(`${BASE}/api/auth/session`, {
      headers: { Authorization: `Bearer ${loginData.sessionToken}` },
    });
    const aoJson = (await afterOut.json()) as { authenticated?: boolean };
    check('auth_session_revoked', afterOut.status === 200 && aoJson.authenticated === false, `authenticated=${aoJson.authenticated}`);

    const meAfterOut = await fetch(`${BASE}/api/me`, {
      headers: { Authorization: `Bearer ${loginData.sessionToken}` },
    });
    check('auth_me_after_logout_401', meAfterOut.status === 401, `HTTP ${meAfterOut.status}`);

    // 11. Customer journey: browse products -> open detail
    const prodList = (await (await fetch(`${BASE}/api/products?limit=5&country=US`)).json()) as {
      products?: Array<{ slug?: string }>;
    };
    const firstSlug = prodList.products?.[0]?.slug;
    const detailRes = firstSlug
      ? await fetch(`${BASE}/api/products/${encodeURIComponent(firstSlug)}`)
      : null;
    check('journey_product_detail', Boolean(detailRes && detailRes.status === 200), `slug=${firstSlug} HTTP=${detailRes?.status}`);
  } finally {
    if (createdUserId) {
      await db.delete(authTokens).where(eq(authTokens.userId, createdUserId));
      await db.delete(authSessions).where(eq(authSessions.userId, createdUserId));
      await db.delete(auditLogs).where(eq(auditLogs.actorUserId, createdUserId));
      await db.delete(users).where(eq(users.id, createdUserId));
      console.log(`CLEANUP | Deleted temporary QA user id=${createdUserId}`);
    }
  }

  const passed = results.filter((r) => r.pass).length;
  console.log(`E2E Summary: ${passed}/${results.length} passed`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error('verify-auth-api failed:', err);
  process.exit(1);
});
