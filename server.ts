import './src/lib/env.ts';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { and, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { closePool, db, probeDatabase } from './src/db/index.ts';
import {
  aiConversations,
  auditLogs,
  bankTransferRecords,
  cartItems,
  categories,
  cryptoPaymentIntents,
  cryptoRefundRequests,
  foodMenuItems,
  foodRestaurants,
  freshItems,
  freshStores,
  marketBrands,
  marketPaymentMethods,
  markets,
  orderItems,
  orders,
  products,
  promoCodes,
  reviews,
  savedForLater,
  sellerCodCoverage,
  sellers,
  shoppableVideos,
  supportTickets,
  userAddresses,
  users,
  vintoraCardApplications,
  vintoraCardControls,
  vintoraCardEvents,
  walletPaymentAttempts,
  wishlistItems,
} from './src/db/schema.ts';
import { ensureGlobalMarketsSeeded } from './src/db/seedGlobalMarkets.ts';
import { ensureSuperAppSeeded } from './src/db/seedSuperApp.ts';
import {
  getProductBySlug,
  getUserWithSeller,
  listCartForUser,
  listCategories,
  listOrdersForUser,
  listProducts,
  listShoppableVideos,
  listVerifiedSellers,
  listWishlistProductIds,
  recordAuditLog,
  upsertUserByUid,
} from './src/db/queries.ts';
import { optionalAuth, requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { authRouter } from './src/routes/authRoutes.ts';
import { superAppRouter } from './src/routes/superAppRoutes.ts';
import { locationRouter } from './src/routes/locationRoutes.ts';
import {
  getExtensionRuntimeCapabilities,
  paymentExtensionsRouter,
} from './src/routes/paymentExtensionsRouter.ts';
import { cardsRouter } from './src/routes/cardsRouter.ts';
import { getCryptoEligibilityForCountry } from './src/lib/cryptoRegistry.ts';
import { getGeminiClient } from './src/lib/gemini.ts';
import {
  getCleanEnv,
  getCoreEnv,
  getEmailDiagnostics,
  getGeminiDiagnostics,
  getPaymentProviderDiagnostics,
  getSafeEnvDiagnostics,
  getShippingDiagnostics,
  isEnvConfigured,
  logStartupEnvSummary,
} from './src/lib/env.ts';
import { checkRateLimit, getAllowedOrigins, isEmailDeliveryConfigured } from './src/lib/authCrypto.ts';
import {
  filterPaymentProviders,
  getPaymentProvidersForCountry,
  type PaymentFilterCategory,
  type ProviderRuntimeFlags,
} from './src/lib/paymentRegistry.ts';
import {
  INSTITUTION_CATEGORY_LABELS,
  getInstitutionsForCountry,
  getLogoCoverageReport,
} from './src/lib/bankLogoRegistry.ts';
import {
  COUNTRY_LIST,
  SUPPORTED_CURRENCIES,
  getCountryConfig,
  getPaymentRecommendation,
} from './src/lib/commerceConfig.ts';
import {
  SHIPPING_PROVIDER_IDS,
  evaluateCartCodEligibility,
  evaluateSellerShipmentCod,
  getShippingProviderList,
  normalizeCountryCode,
  parsePostalPrefixesJson,
  validatePostalPatterns,
  type CartCodEligibilityResult,
} from './src/lib/codEligibility.ts';
import { CURRENCY_META } from './src/lib/currency.ts';
import type { CurrencyCode } from './src/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Security response headers (iframe-safe for preview & embedded rendering)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)');
  next();
});

// Strict allowlisted CORS middleware for split frontend/backend deployments (never wildcard *)
app.use('/api', (req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    const allowed = getAllowedOrigins();
    let normalized = '';
    try {
      normalized = new URL(origin).origin.toLowerCase();
    } catch {
      normalized = '';
    }
    const requestHost = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? '')
      .split(',')[0]
      ?.trim()
      .toLowerCase();
    const isSameHost = (() => {
      try {
        return Boolean(requestHost && new URL(origin).host.toLowerCase() === requestHost);
      } catch {
        return false;
      }
    })();

    if (normalized && (isSameHost || allowed.has(normalized))) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, Idempotency-Key',
      );
      res.setHeader('Access-Control-Max-Age', '600');
    }
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Lightweight PII-free runtime telemetry & burst protection (exempts probes & signed webhooks)
let isShuttingDown = false;
const runtimeMetrics = {
  totalRequests: 0,
  totalErrors5xx: 0,
  slowRequestsOver1s: 0,
  latencySumMs: 0,
  unhandledRejections: 0,
};

function getClientIpKey(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',')[0]?.trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}

app.use('/api', (req, res, next) => {
  const reqPath = req.path;
  const isHealthProbe = reqPath === '/health' || reqPath.startsWith('/health/');
  const isWebhook =
    reqPath.startsWith('/payments/webhooks/') ||
    reqPath.startsWith('/payments/crypto/webhooks/');

  if (isShuttingDown && !isHealthProbe) {
    res.status(503).json({ error: 'Server is restarting. Please retry shortly.' });
    return;
  }

  if (!isHealthProbe && !isWebhook) {
    const ipKey = getClientIpKey(req);
    const limit = checkRateLimit(`api_global:${ipKey}`, 240, 60_000);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Too many requests. Please slow down and try again shortly.' });
      return;
    }
  }

  if (!isHealthProbe) {
    const startedAt = Date.now();
    res.on('finish', () => {
      const durationMs = Date.now() - startedAt;
      runtimeMetrics.totalRequests += 1;
      runtimeMetrics.latencySumMs += durationMs;
      if (durationMs >= 1000) runtimeMetrics.slowRequestsOver1s += 1;
      if (res.statusCode >= 500) runtimeMetrics.totalErrors5xx += 1;
    });
  }

  next();
});

// Capture raw payload strictly for signed payment webhook HMAC verification
app.use(
  express.json({
    limit: '6mb',
    verify: (req, _res, buf) => {
      const url = (req as Request).originalUrl ?? '';
      if (url.startsWith('/api/payments/webhooks/') || url.startsWith('/api/payments/crypto/webhooks/')) {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      }
    },
  }),
);
app.use('/api/auth', authRouter);
app.use('/api/location', locationRouter);
app.use('/api/payments', paymentExtensionsRouter);
app.use('/api/cards', cardsRouter);
app.use('/api', superAppRouter);

// Apple Pay Domain Verification File (serves real configured value only; 404 when unset)
app.get('/.well-known/apple-developer-merchantid-domain-association', (_req: Request, res: Response) => {
  const assoc = getCleanEnv('APPLE_PAY_DOMAIN_ASSOCIATION');
  if (!assoc) {
    res.status(404).type('text/plain').send('Apple Pay domain association file is not configured.');
    return;
  }
  res.status(200).type('text/plain').send(assoc);
});

function getPaymentRuntimeFlags(): ProviderRuntimeFlags {
  const ext = getExtensionRuntimeCapabilities();
  return {
    stripeConfigured: isEnvConfigured('STRIPE_SECRET_KEY'),
    stripeWebhookConfigured: isEnvConfigured('STRIPE_WEBHOOK_SECRET'),
    paypalConfigured: isEnvConfigured('PAYPAL_CLIENT_ID') && isEnvConfigured('PAYPAL_CLIENT_SECRET'),
    razorpayConfigured: isEnvConfigured('RAZORPAY_KEY_ID') && isEnvConfigured('RAZORPAY_KEY_SECRET'),
    easypaisaConfigured: isEnvConfigured('EASYPAISA_STORE_ID'),
    jazzcashConfigured: isEnvConfigured('JAZZCASH_MERCHANT_ID'),
    checkoutComConfigured: isEnvConfigured('CHECKOUT_SECRET_KEY'),
    adyenConfigured: isEnvConfigured('ADYEN_API_KEY'),
    googlePayConfigured: ext.googlePay.configured,
    applePayConfigured: ext.applePay.configured,
    applePayDomainVerified: ext.applePay.domainVerificationConfigured,
    coinbaseCommerceConfigured: ext.crypto.coinbaseCommerceConfigured,
    nowpaymentsConfigured: ext.crypto.nowpaymentsConfigured,
    bitpayConfigured: ext.crypto.bitpayConfigured,
    cryptoProviderConfigured: ext.crypto.configured,
  };
}

// Replay-protection set for verified webhook event IDs (bounded)
const processedWebhookEvents = new Set<string>();

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

// Cached FX rate fetcher with honest fallback disclosure
let cachedRates: {
  rates: Record<CurrencyCode, number>;
  source: 'live_api' | 'fallback_reference';
  updatedAt: string;
  expiresAt: number;
} | null = null;

function defaultRatesMap(): Record<CurrencyCode, number> {
  return {
    USD: CURRENCY_META.USD.rateFromUsd,
    PKR: CURRENCY_META.PKR.rateFromUsd,
    INR: CURRENCY_META.INR.rateFromUsd,
    GBP: CURRENCY_META.GBP.rateFromUsd,
    EUR: CURRENCY_META.EUR.rateFromUsd,
    AED: CURRENCY_META.AED.rateFromUsd,
    SAR: CURRENCY_META.SAR.rateFromUsd,
    CAD: CURRENCY_META.CAD.rateFromUsd,
    AUD: CURRENCY_META.AUD.rateFromUsd,
  };
}

async function getExchangeRates() {
  if (cachedRates && cachedRates.expiresAt > Date.now()) {
    return cachedRates;
  }
  const fallback = defaultRatesMap();
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const resp = await fetch('https://open.er-api.com/v6/latest/USD', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (resp.ok) {
      const data = (await resp.json()) as { rates?: Record<string, number> };
      if (data.rates) {
        const next: Record<string, number> = { ...fallback };
        for (const [code, val] of Object.entries(data.rates)) {
          if (/^[A-Z]{3}$/.test(code) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
            next[code] = val;
          }
        }
        cachedRates = {
          rates: next,
          source: 'live_api',
          updatedAt: new Date().toISOString(),
          expiresAt: Date.now() + 6 * 60 * 60 * 1000,
        };
        return cachedRates;
      }
    }
  } catch {
    // Graceful fallback below
  }
  cachedRates = {
    rates: fallback,
    source: 'fallback_reference',
    updatedAt: new Date().toISOString(),
    expiresAt: Date.now() + 30 * 60 * 1000,
  };
  return cachedRates;
}

async function calculatePromoDiscount(codeInput: string | undefined, subtotalCents: number) {
  const code = (codeInput || '').trim().toUpperCase();
  if (!code) return { promo: null, discountCents: 0, error: null };
  const [promo] = await db
    .select()
    .from(promoCodes)
    .where(and(eq(promoCodes.code, code), eq(promoCodes.active, true)))
    .limit(1);
  if (!promo) {
    return { promo: null, discountCents: 0, error: `Promo code "${code}" is invalid or inactive.` };
  }
  if (subtotalCents < promo.minSubtotalCents) {
    return {
      promo: null,
      discountCents: 0,
      error: `Promo "${code}" requires a minimum subtotal of $${(promo.minSubtotalCents / 100).toFixed(2)} USD.`,
    };
  }
  const discountCents =
    promo.discountType === 'percent'
      ? Math.round((subtotalCents * promo.discountValue) / 100)
      : Math.min(subtotalCents, promo.discountValue);
  return {
    promo: {
      code: promo.code,
      description: promo.description,
      discountType: promo.discountType as 'percent' | 'fixed_usd_cents',
      discountValue: promo.discountValue,
      minSubtotalCents: promo.minSubtotalCents,
      discountCents,
    },
    discountCents,
    error: null,
  };
}

function buildDependencyFlags() {
  const payments = getPaymentProviderDiagnostics();
  const shipping = getShippingDiagnostics();
  const email = getEmailDiagnostics();
  const gemini = getGeminiDiagnostics();
  return {
    emailConfigured: isEmailDeliveryConfigured() && email.configured,
    firebaseAdminConfigured: Boolean(
      getCleanEnv('FIREBASE_SERVICE_ACCOUNT_KEY') ||
        getCleanEnv('GOOGLE_APPLICATION_CREDENTIALS') ||
        getCleanEnv('VITE_FIREBASE_PROJECT_ID'),
    ),
    paymentsConfigured: payments.some((p) => p.configured),
    paymentsConfiguredCount: payments.filter((p) => p.configured).length,
    paymentsTotalProviders: payments.length,
    shippingConfigured: shipping.some((s) => s.configured),
    shippingConfiguredCount: shipping.filter((s) => s.configured).length,
    geminiConfigured: gemini.configured,
  };
}

// Liveness probe: verifies process event loop is alive & not shutting down
app.get('/api/health/live', (_req: Request, res: Response) => {
  res.status(isShuttingDown ? 503 : 200).json({
    status: isShuttingDown ? 'shutting_down' : 'alive',
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// Readiness probe: verifies traffic can be safely served (not shutting down + DB reachable)
app.get('/api/health/ready', async (_req: Request, res: Response) => {
  if (isShuttingDown) {
    res.status(503).json({ status: 'not_ready', reason: 'shutting_down' });
    return;
  }
  const dbProbe = await probeDatabase();
  res.status(dbProbe.connected ? 200 : 503).json({
    status: dbProbe.connected ? 'ready' : 'not_ready',
    database: {
      status: dbProbe.connected ? 'connected' : 'unavailable',
      latencyMs: dbProbe.latencyMs,
    },
  });
});

// Health check — genuinely probes PostgreSQL connectivity & safe runtime metrics without exposing secrets or PII
app.get('/api/health', async (_req: Request, res: Response) => {
  const dbProbe = await probeDatabase();
  const mem = process.memoryUsage();
  const avgLatencyMs =
    runtimeMetrics.totalRequests > 0
      ? Math.round(runtimeMetrics.latencySumMs / runtimeMetrics.totalRequests)
      : 0;
  const errorRatePercent =
    runtimeMetrics.totalRequests > 0
      ? Number(((runtimeMetrics.totalErrors5xx / runtimeMetrics.totalRequests) * 100).toFixed(2))
      : 0;

  const healthy = !isShuttingDown && dbProbe.connected;
  res.status(healthy ? 200 : 503).json({
    status: isShuttingDown ? 'shutting_down' : dbProbe.connected ? 'ok' : 'degraded',
    service: 'vintora-api',
    environment: getCoreEnv().runtimeEnv,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    database: {
      status: dbProbe.connected ? 'connected' : 'unavailable',
      latencyMs: dbProbe.latencyMs,
      pool: dbProbe.pool,
    },
    metrics: {
      totalRequests: runtimeMetrics.totalRequests,
      totalErrors5xx: runtimeMetrics.totalErrors5xx,
      errorRatePercent,
      slowRequestsOver1s: runtimeMetrics.slowRequestsOver1s,
      avgLatencyMs,
      unhandledRejections: runtimeMetrics.unhandledRejections,
      memoryMb: {
        rss: Math.round(mem.rss / 1_048_576),
        heapUsed: Math.round(mem.heapUsed / 1_048_576),
        heapTotal: Math.round(mem.heapTotal / 1_048_576),
      },
    },
    dependencies: buildDependencyFlags(),
  });
});

// Regional commerce config & live/cached exchange rates
app.get('/api/commerce/rates', async (_req: Request, res: Response) => {
  const data = await getExchangeRates();
  res.json({
    base: 'USD',
    rates: data.rates,
    source: data.source,
    updatedAt: data.updatedAt,
  });
});

app.get('/api/commerce/config', async (req: Request, res: Response) => {
  const countryCode = typeof req.query['country'] === 'string' ? req.query['country'] : 'US';
  const totalUsdCents = req.query['totalCents'] ? Number(req.query['totalCents']) : 50000;
  const config = getCountryConfig(countryCode);
  const fx = await getExchangeRates();
  res.json({
    country: config,
    countries: COUNTRY_LIST.map((c) => ({
      code: c.code,
      name: c.name,
      defaultCurrency: c.defaultCurrency,
      codAvailable: c.codAvailable,
    })),
    recommendation: getPaymentRecommendation(
      config.code,
      Number.isFinite(totalUsdCents) ? totalUsdCents : 50000,
    ),
    fx: {
      base: 'USD',
      rates: fx.rates,
      source: fx.source,
      updatedAt: fx.updatedAt,
    },
  });
});

app.get('/api/commerce/suggest-country', (req: Request, res: Response) => {
  const headerCountry =
    (typeof req.headers['x-appengine-country'] === 'string' && req.headers['x-appengine-country']) ||
    (typeof req.headers['cf-ipcountry'] === 'string' && req.headers['cf-ipcountry']) ||
    '';
  const normalized = headerCountry.trim().toUpperCase();
  const matched =
    COUNTRY_LIST.find((c) => c.code === normalized) ||
    (normalized.length === 2 && /^[A-Z]{2}$/.test(normalized) ? { code: normalized } : null);
  res.json({
    suggestedCountryCode: matched ? matched.code : null,
    source: matched ? 'edge_geo_header' : 'unavailable',
  });
});

// Centralized Bank & Financial Institution Logo Registry (honest asset coverage)
app.get('/api/payments/institutions', (req: Request, res: Response) => {
  const countryCode =
    typeof req.query['country'] === 'string'
      ? req.query['country'].trim().toUpperCase()
      : 'US';
  const institutions = getInstitutionsForCountry(countryCode).map((inst) => ({
    ...inst,
    categoryLabel: INSTITUTION_CATEGORY_LABELS[inst.category],
  }));
  const verified = institutions.filter((i) => i.verificationStatus === 'verified_official').length;
  const pending = institutions.length - verified;
  res.json({
    countryCode,
    total: institutions.length,
    verifiedCount: verified,
    pendingCount: pending,
    institutions,
  });
});

app.get('/api/payments/logo-coverage', (_req: Request, res: Response) => {
  res.json(getLogoCoverageReport());
});

// Global Digital Banking & Payment Provider Directory (runtime env-honest)
app.get('/api/payments/providers', (req: Request, res: Response) => {
  const countryCode = typeof req.query['country'] === 'string' ? req.query['country'].trim().toUpperCase() : 'US';
  const currency = typeof req.query['currency'] === 'string' ? req.query['currency'].trim().toUpperCase() : undefined;
  const categoryRaw = typeof req.query['category'] === 'string' ? req.query['category'].trim() : 'all';
  const query = typeof req.query['q'] === 'string' ? req.query['q'].trim() : '';

  const validCats: PaymentFilterCategory[] = [
    'all',
    'banks',
    'digital_banks',
    'wallets',
    'google_pay',
    'apple_pay',
    'cards',
    'bank_transfers',
    'crypto',
    'international',
    'cod',
    'instant',
  ];
  const category: PaymentFilterCategory = validCats.includes(categoryRaw as PaymentFilterCategory)
    ? (categoryRaw as PaymentFilterCategory)
    : 'all';

  const runtimeFlags = getPaymentRuntimeFlags();
  const allForCountry = getPaymentProvidersForCountry(countryCode, runtimeFlags);
  const filtered = filterPaymentProviders(allForCountry, { category, query });
  const countryCfg = getCountryConfig(countryCode);

  const missingCredentials: string[] = [];
  if (!runtimeFlags.stripeConfigured) missingCredentials.push('STRIPE_SECRET_KEY');
  if (!runtimeFlags.stripeWebhookConfigured) missingCredentials.push('STRIPE_WEBHOOK_SECRET');
  if (!runtimeFlags.paypalConfigured) missingCredentials.push('PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET');
  if (!runtimeFlags.googlePayConfigured) missingCredentials.push('GOOGLE_PAY_MERCHANT_ID / GOOGLE_PAY_GATEWAY');
  if (!runtimeFlags.applePayConfigured) missingCredentials.push('APPLE_PAY_MERCHANT_ID / APPLE_PAY_DOMAIN_ASSOCIATION');
  if (!runtimeFlags.cryptoProviderConfigured && getCryptoEligibilityForCountry(countryCode).allowed) {
    missingCredentials.push('COINBASE_COMMERCE_API_KEY or NOWPAYMENTS_API_KEY');
  }
  if (countryCode === 'IN' && !runtimeFlags.razorpayConfigured) missingCredentials.push('RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET');
  if (countryCode === 'PK' && !runtimeFlags.easypaisaConfigured) missingCredentials.push('EASYPAISA_STORE_ID');
  if (countryCode === 'PK' && !runtimeFlags.jazzcashConfigured) missingCredentials.push('JAZZCASH_MERCHANT_ID');
  if ((countryCode === 'AE' || countryCode === 'SA') && !runtimeFlags.checkoutComConfigured) missingCredentials.push('CHECKOUT_SECRET_KEY');

  res.json({
    countryCode: countryCfg.code,
    countryName: countryCfg.name,
    defaultCurrency: countryCfg.defaultCurrency,
    displayCurrency: currency || countryCfg.defaultCurrency,
    settlementCurrency: 'USD',
    codAvailable: countryCfg.codAvailable,
    runtimeFlags,
    missingCredentials,
    totalCount: allForCountry.length,
    providers: filtered,
    securityNotice: 'VINTORA never collects raw card numbers, CVVs, or banking passwords. Bank transfer screenshots are never accepted as proof of payment.',
  });
});

// Signed Payment Webhook Endpoint (fails closed when secret is unset; HMAC-SHA256 + 5-min replay protection)
app.post('/api/payments/webhooks/:provider', async (req: Request, res: Response) => {
  const provider = String(req.params['provider'] ?? '').toLowerCase();
  const stripeSecret = getCleanEnv('STRIPE_WEBHOOK_SECRET');
  const genericSecret = getCleanEnv('PAYMENT_WEBHOOK_SECRET');

  if (provider === 'stripe') {
    if (!stripeSecret) {
      res.status(503).json({
        error: 'Stripe webhook secret (STRIPE_WEBHOOK_SECRET) is not configured on this server.',
      });
      return;
    }
    const sigHeader = String(req.headers['stripe-signature'] ?? '');
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!sigHeader || !rawBody) {
      res.status(400).json({ error: 'Missing Stripe-Signature header or raw payload.' });
      return;
    }
    const parts = Object.fromEntries(
      sigHeader.split(',').map((pair) => {
        const idx = pair.indexOf('=');
        return idx > -1 ? [pair.slice(0, idx).trim(), pair.slice(idx + 1).trim()] : ['', ''];
      }),
    );
    const timestamp = Number(parts['t']);
    const signature = parts['v1'] ?? '';
    if (!Number.isFinite(timestamp) || !signature) {
      res.status(400).json({ error: 'Malformed Stripe-Signature header.' });
      return;
    }
    // 5-minute replay window protection
    const nowSec = Math.floor(Date.now() / 1000);
    if (Math.abs(nowSec - timestamp) > 300) {
      res.status(400).json({ error: 'Webhook timestamp outside replay tolerance window.' });
      return;
    }
    const signedPayload = `${timestamp}.${rawBody.toString('utf8')}`;
    const expectedSig = crypto.createHmac('sha256', stripeSecret).update(signedPayload).digest('hex');
    const a = Buffer.from(signature, 'hex');
    const b = Buffer.from(expectedSig, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(400).json({ error: 'Invalid webhook signature.' });
      return;
    }
    const eventId = String((req.body as { id?: unknown })?.id ?? '');
    if (eventId) {
      if (processedWebhookEvents.has(eventId)) {
        res.json({ received: true, duplicate: true });
        return;
      }
      processedWebhookEvents.add(eventId);
      if (processedWebhookEvents.size > 5000) {
        const first = processedWebhookEvents.values().next().value;
        if (first) processedWebhookEvents.delete(first);
      }
    }
    await recordAuditLog(null, 'payment.webhook_verified', 'webhook', eventId || 'stripe', `Verified Stripe event ${String((req.body as { type?: unknown })?.type ?? 'unknown')}`);
    res.json({ received: true });
    return;
  }

  if (!genericSecret) {
    res.status(503).json({
      error: `Webhook verification secret for "${provider}" is not configured on this server.`,
    });
    return;
  }
  res.status(501).json({
    error: `Provider "${provider}" webhook processor awaits merchant onboarding and SDK activation.`,
  });
});

// Global Country-Adaptive Markets, Brands, Fresh & Food endpoints
function parseJsonArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === 'string') : [];
  } catch {
    return [];
  }
}

app.get('/api/markets', async (_req: Request, res: Response) => {
  try {
    const [allMarkets, allBrands, allPayments, allFresh, allFood] = await Promise.all([
      db.select().from(markets).orderBy(markets.countryCode),
      db.select().from(marketBrands),
      db.select().from(marketPaymentMethods),
      db.select().from(freshStores),
      db.select().from(foodRestaurants),
    ]);
    const list = allMarkets.map((m) => ({
      ...m,
      brandCount: allBrands.filter(
        (b) => b.countryCode === m.countryCode || parseJsonArray(b.availableMarketsJson).includes(m.countryCode) || parseJsonArray(b.availableMarketsJson).includes('ALL'),
      ).length,
      paymentCount: allPayments.filter((p) => p.countryCode === m.countryCode && p.active).length,
      freshStoreCount: allFresh.filter((s) => s.countryCode === m.countryCode).length,
      restaurantCount: allFood.filter((r) => r.countryCode === m.countryCode).length,
    }));
    res.json({ markets: list });
  } catch (error) {
    console.error('List markets failed:', error);
    res.status(500).json({ error: 'Could not load global markets.' });
  }
});

app.get('/api/markets/:code', async (req: Request, res: Response) => {
  try {
    const code = String(req.params['code'] ?? 'US').toUpperCase();
    const [market] = await db.select().from(markets).where(eq(markets.countryCode, code)).limit(1);
    const [payments, brands] = await Promise.all([
      db.select().from(marketPaymentMethods).where(eq(marketPaymentMethods.countryCode, code)),
      db.select().from(marketBrands),
    ]);
    const eligibleBrands = brands
      .filter((b) => {
        const avail = parseJsonArray(b.availableMarketsJson);
        return b.countryCode === code || avail.includes(code) || avail.includes('ALL');
      })
      .map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        countryCode: b.countryCode,
        availableMarkets: parseJsonArray(b.availableMarketsJson),
        tier: b.tier as 'affordable' | 'premium' | 'elite',
        categoryLabel: b.categoryLabel,
        originCountry: b.originCountry,
        description: b.description,
        verificationStatus: b.verificationStatus as 'illustrative_onboarding' | 'verified',
      }));

    res.json({
      market: market ?? null,
      fallbackConfig: getCountryConfig(code),
      paymentMethods: payments,
      brands: {
        affordable: eligibleBrands.filter((b) => b.tier === 'affordable'),
        premium: eligibleBrands.filter((b) => b.tier === 'premium'),
        elite: eligibleBrands.filter((b) => b.tier === 'elite'),
      },
    });
  } catch (error) {
    console.error('Load market detail failed:', error);
    res.status(500).json({ error: 'Could not load market details.' });
  }
});

app.get('/api/brands', async (req: Request, res: Response) => {
  try {
    const code = typeof req.query['country'] === 'string' ? req.query['country'].toUpperCase() : 'US';
    const tier = typeof req.query['tier'] === 'string' ? req.query['tier'].toLowerCase() : 'all';
    const allBrands = await db.select().from(marketBrands);
    const filtered = allBrands
      .map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        countryCode: b.countryCode,
        availableMarkets: parseJsonArray(b.availableMarketsJson),
        tier: b.tier as 'affordable' | 'premium' | 'elite',
        categoryLabel: b.categoryLabel,
        originCountry: b.originCountry,
        description: b.description,
        verificationStatus: b.verificationStatus as 'illustrative_onboarding' | 'verified',
      }))
      .filter((b) => {
        const matchesCountry =
          b.countryCode === code || b.availableMarkets.includes(code) || b.availableMarkets.includes('ALL');
        const matchesTier = tier === 'all' || b.tier === tier;
        return matchesCountry && matchesTier;
      })
      .sort((a, b) => {
        // Prioritize local-origin brands first within each tier
        const aLocal = a.countryCode === code ? 0 : 1;
        const bLocal = b.countryCode === code ? 0 : 1;
        if (aLocal !== bLocal) return aLocal - bLocal;
        return a.name.localeCompare(b.name);
      });
    res.json({ brands: filtered, countryCode: code });
  } catch (error) {
    console.error('List brands failed:', error);
    res.status(500).json({ error: 'Could not load brand directory.' });
  }
});

// Public Fresh, Food, Reservations & Partner routes are mounted via superAppRouter above

// Public catalog endpoints
app.get('/api/categories', async (_req: Request, res: Response) => {
  try {
    const rows = await listCategories();
    res.json({ categories: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.get('/api/sellers', async (_req: Request, res: Response) => {
  try {
    const rows = await listVerifiedSellers();
    res.json({ sellers: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.get('/api/products', async (req: Request, res: Response) => {
  try {
    const minPrice = req.query['minPrice'] ? Number(req.query['minPrice']) : undefined;
    const maxPrice = req.query['maxPrice'] ? Number(req.query['maxPrice']) : undefined;
    const scopeRaw = typeof req.query['scope'] === 'string' ? req.query['scope'] : undefined;
    const scope =
      scopeRaw === 'local' || scopeRaw === 'international' || scopeRaw === 'all' ? scopeRaw : undefined;
    const rows = await listProducts({
      q: typeof req.query['q'] === 'string' ? req.query['q'] : undefined,
      category: typeof req.query['category'] === 'string' ? req.query['category'] : undefined,
      brand: typeof req.query['brand'] === 'string' ? req.query['brand'] : undefined,
      origin: typeof req.query['origin'] === 'string' ? req.query['origin'] : undefined,
      country: typeof req.query['country'] === 'string' ? req.query['country'].toUpperCase() : undefined,
      tier: typeof req.query['tier'] === 'string' ? req.query['tier'] : undefined,
      scope,
      minPriceCents: minPrice !== undefined && Number.isFinite(minPrice) ? Math.round(minPrice * 100) : undefined,
      maxPriceCents: maxPrice !== undefined && Number.isFinite(maxPrice) ? Math.round(maxPrice * 100) : undefined,
      only3d: req.query['only3d'] === 'true',
      international: req.query['international'] === 'true',
      featured: req.query['featured'] === 'true',
      inStock: req.query['inStock'] === 'true',
      sort: typeof req.query['sort'] === 'string' ? req.query['sort'] : undefined,
      limit: req.query['limit'] ? Number(req.query['limit']) : 60,
    });
    res.json({ products: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.get('/api/products/:slug', async (req: Request, res: Response) => {
  try {
    const slug = String(req.params['slug'] ?? '');
    const data = await getProductBySlug(slug);
    if (!data) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.get('/api/videos', async (_req: Request, res: Response) => {
  try {
    const rows = await listShoppableVideos();
    res.json({ videos: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

// Genuine recent customer reviews for homepage Trust section
app.get('/api/reviews/recent', async (_req: Request, res: Response) => {
  try {
    const rows = await db
      .select({
        id: reviews.id,
        authorName: reviews.authorName,
        rating: reviews.rating,
        title: reviews.title,
        body: reviews.body,
        verifiedPurchase: reviews.verifiedPurchase,
        createdAt: reviews.createdAt,
        productTitle: products.title,
        productSlug: products.slug,
      })
      .from(reviews)
      .innerJoin(products, eq(reviews.productId, products.id))
      .where(eq(products.status, 'active'))
      .orderBy(desc(reviews.createdAt))
      .limit(6);
    res.json({ reviews: rows });
  } catch (error) {
    console.error('Load recent reviews failed:', error);
    res.status(500).json({ error: 'Could not load recent reviews.' });
  }
});

// Real validated newsletter signup persisted in PostgreSQL audit_logs
const newsletterSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.').max(160),
  countryCode: z.string().trim().min(2).max(4).optional().default('US'),
});

app.post('/api/newsletter', async (req: Request, res: Response) => {
  const parsed = newsletterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Please enter a valid email.' });
    return;
  }
  const email = parsed.data.email.toLowerCase();
  const country = parsed.data.countryCode.toUpperCase();
  try {
    const existing = await db
      .select({ id: auditLogs.id })
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.action, 'newsletter_subscribed'),
          eq(auditLogs.entityType, 'newsletter'),
          eq(auditLogs.entityId, email),
        ),
      )
      .limit(1);
    if (existing.length > 0) {
      res.status(200).json({
        subscribed: true,
        alreadySubscribed: true,
        message: 'You are already subscribed to VINTORA dispatches.',
      });
      return;
    }
    await db.insert(auditLogs).values({
      actorUserId: null,
      action: 'newsletter_subscribed',
      entityType: 'newsletter',
      entityId: email,
      details: `Market: ${country}`,
    });
    res.status(201).json({
      subscribed: true,
      alreadySubscribed: false,
      message: 'Subscribed to VINTORA seasonal dispatches and new atelier drops.',
    });
  } catch (error) {
    console.error('Newsletter subscribe failed:', error);
    res.status(500).json({ error: 'Could not save your subscription. Please try again.' });
  }
});

app.post('/api/videos/:id/like', async (req: Request, res: Response) => {
  try {
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid video ID.' });
      return;
    }
    const [updated] = await db
      .update(shoppableVideos)
      .set({ likesCount: sql`${shoppableVideos.likesCount} + 1` })
      .where(eq(shoppableVideos.id, id))
      .returning({ id: shoppableVideos.id, likesCount: shoppableVideos.likesCount });
    if (!updated) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    res.json(updated);
  } catch (error) {
    console.error('Like increment failed:', error);
    res.status(500).json({ error: 'Could not update like count.' });
  }
});

// Grounded VINTORA AI Concierge (catalog + country + currency + language + brands + Fresh/Food preview + optional cart + authenticated order context + visual search)
const aiSchema = z.object({
  message: z.string().min(1).max(1600),
  country: z.string().max(10).optional(),
  currency: z.string().max(6).optional(),
  language: z.string().max(10).optional(),
  cartItems: z
    .array(
      z.object({
        title: z.string(),
        priceUsd: z.number(),
        quantity: z.number(),
      }),
    )
    .max(20)
    .optional(),
  imageBase64: z.string().max(4_500_000).optional(),
  imageMimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']).optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1800),
      }),
    )
    .max(12)
    .optional(),
});

app.post('/api/ai/assistant', optionalAuth, async (req: AuthRequest, res: Response) => {
  const parsed = aiSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid shopping question.' });
    return;
  }

  try {
    const countryCfg = getCountryConfig(parsed.data.country || 'US');
    const displayCurrency = (
      SUPPORTED_CURRENCIES.includes((parsed.data.currency || countryCfg.defaultCurrency) as CurrencyCode)
        ? parsed.data.currency || countryCfg.defaultCurrency
        : countryCfg.defaultCurrency
    ) as CurrencyCode;
    const preferredLanguage = (parsed.data.language || 'en').slice(0, 10);

    const [catalog, fx, allBrands, countryFresh, countryFood] = await Promise.all([
      listProducts({ limit: 50, country: countryCfg.code }),
      getExchangeRates(),
      db.select().from(marketBrands),
      db.select().from(freshStores).where(eq(freshStores.countryCode, countryCfg.code)),
      db.select().from(foodRestaurants).where(eq(foodRestaurants.countryCode, countryCfg.code)),
    ]);

    const rate = fx.rates[displayCurrency] ?? 1;

    const regionalBrands = allBrands
      .filter((b) => {
        const avail = parseJsonArray(b.availableMarketsJson);
        return b.countryCode === countryCfg.code || avail.includes(countryCfg.code) || avail.includes('ALL');
      })
      .map((b) => ({
        name: b.name,
        tier: b.tier,
        category: b.categoryLabel,
        originCountry: b.originCountry,
        verificationStatus: b.verificationStatus,
      }));

    const catalogDigest = catalog.map((p) => ({
      slug: p.slug,
      title: p.title,
      brand: p.brand,
      brandTier: p.brandTier ?? 'premium',
      category: p.categoryName,
      priceUsd: (p.priceCents / 100).toFixed(2),
      approxPriceInUserCurrency: `${displayCurrency} ${Math.round(((p.priceCents / 100) * rate) * 100) / 100}`,
      stock: p.stock,
      originCountry: p.originCountry,
      seller: p.sellerName,
      shipsInternationally: p.shipsInternationally,
      isCrossBorder: Boolean(p.isCrossBorder),
      has3DViewer: p.model3dEnabled,
      avgRating: p.avgRating,
      reviewCount: p.reviewCount,
      specs: p.specs,
    }));

    // Retrieve ONLY the signed-in customer's own permitted orders
    let userOrdersContext: Array<{
      orderNumber: string;
      status: string;
      paymentMethod: string;
      paymentStatus: string;
      totalUsd: string;
      shippingCountry: string;
      createdAt: string;
    }> = [];
    let authedUserRow: Awaited<ReturnType<typeof upsertUserByUid>> | null = null;
    if (req.user?.uid) {
      authedUserRow = await upsertUserByUid(req.user.uid, req.user.email ?? '');
      // Honor user's AI personalization opt-out strictly
      if (authedUserRow.aiPersonalization !== false) {
        const ownOrders = await listOrdersForUser(authedUserRow.id);
        userOrdersContext = ownOrders.slice(0, 8).map((o) => ({
          orderNumber: o.orderNumber,
          status: o.status,
          paymentMethod: o.paymentMethod,
          paymentStatus: o.paymentStatus,
          totalUsd: (o.totalCents / 100).toFixed(2),
          shippingCountry: o.shippingCountry,
          createdAt: o.createdAt,
        }));
      }
    }

    const ai = getGeminiClient();
    const systemInstruction = [
      'You are the VINTORA AI Concierge — a luxury global marketplace shopping, comparison, and customer support assistant.',
      'STRICT GROUNDING & SAFETY RULES:',
      '1. Answer ONLY using the live catalog JSON, regional brand directory, Fresh/Food preview directories, regional payment config, cart items, and (if authenticated) the caller’s own orders below.',
      '2. NEVER invent product names, prices, stock counts, bank details, IBANs, delivery dates, discounts, refund approvals, or order confirmations.',
      '3. When discussing brands in REGIONAL_BRANDS_DIRECTORY or stores in FRESH_PREVIEW / FOOD_PREVIEW, honestly note if their verificationStatus is illustrative_onboarding or preview — never present them as live signed partnerships or live delivery tracking.',
      '4. If the shopper uploads an image (visual search), describe the key traits honestly and match ONLY to the closest real items in LIVE_CATALOG_JSON; clearly admit if no exact match exists.',
      '5. Quote exact prices in both USD and the shopper’s displayCurrency using approxPriceInUserCurrency.',
      '6. Respect the shopper’s selected country: NEVER mention Pakistani banks/wallets for India, US, UK, or UAE customers, and vice versa. Only reference SUPPORTED_BANKS_FOR_COUNTRY.',
      '7. Respond in the user’s preferredLanguage code (e.g. en, ur, hi, ar, fr, de, es, zh, ja). If unfamiliar, default to clear English.',
      '8. For account-specific order questions when AUTH_USER_ORDERS is empty or unauthenticated, explain clearly that they should sign in to view their own orders.',
      '9. Never modify cart, place orders, or approve refunds automatically — advise the shopper to confirm actions in Checkout or Support.',
      '10. Keep answers concise, clear, and helpful (2–6 sentences; or structured short comparison bullets when comparing).',
      '11. Return recommendedProductSlugs containing ONLY exact slug values from LIVE_CATALOG_JSON (up to 4 items).',
      '',
      `SHOPPER_COUNTRY: ${countryCfg.name} (${countryCfg.code}), COD_AVAILABLE: ${countryCfg.codAvailable}, DISPLAY_CURRENCY: ${displayCurrency}, PREFERRED_LANGUAGE: ${preferredLanguage}`,
      `SUPPORTED_BANKS_FOR_COUNTRY: ${JSON.stringify(countryCfg.banks.map((b) => b.name))}`,
      `REGIONAL_BRANDS_DIRECTORY: ${JSON.stringify(regionalBrands)}`,
      `FRESH_GROCERY_PREVIEW: ${JSON.stringify(countryFresh.map((s) => ({ name: s.name, city: s.city, window: s.deliveryWindow })))}`,
      `FOOD_RESTAURANTS_PREVIEW: ${JSON.stringify(countryFood.map((r) => ({ name: r.name, city: r.city, cuisine: r.cuisine })))}`,
      `SHOPPER_CART: ${JSON.stringify(parsed.data.cartItems ?? [])}`,
      `AUTH_STATUS: ${authedUserRow ? 'signed_in' : 'guest'}`,
      `AUTH_USER_ORDERS: ${JSON.stringify(userOrdersContext)}`,
      `LIVE_CATALOG_JSON: ${JSON.stringify(catalogDigest)}`,
    ].join('\n');

    const conversationContext = (parsed.data.history ?? [])
      .map((m) => `${m.role === 'user' ? 'Shopper' : 'Concierge'}: ${m.text}`)
      .join('\n');

    const promptText = conversationContext
      ? `${conversationContext}\nShopper: ${parsed.data.message}`
      : parsed.data.message;

    const inputPayload =
      parsed.data.imageBase64 && parsed.data.imageMimeType
        ? [
            {
              type: 'image' as const,
              mime_type: parsed.data.imageMimeType,
              data: parsed.data.imageBase64,
            },
            {
              type: 'text' as const,
              text: `${promptText}\n[Note: Use visual search to identify the closest real items from LIVE_CATALOG_JSON.]`,
            },
          ]
        : promptText;

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: inputPayload,
      system_instruction: systemInstruction,
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string', description: 'Concise, grounded response.' },
            recommendedProductSlugs: {
              type: 'array',
              items: { type: 'string' },
              description: 'Exact catalog slugs only.',
            },
          },
          required: ['reply', 'recommendedProductSlugs'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '{}';
    let parsedReply = {
      reply: 'I could not process that request right now.',
      recommendedProductSlugs: [] as string[],
    };
    try {
      const json = JSON.parse(raw) as { reply?: string; recommendedProductSlugs?: string[] };
      parsedReply = {
        reply: typeof json.reply === 'string' && json.reply.trim() ? json.reply.trim() : parsedReply.reply,
        recommendedProductSlugs: Array.isArray(json.recommendedProductSlugs)
          ? json.recommendedProductSlugs.slice(0, 4)
          : [],
      };
    } catch {
      parsedReply.reply = raw || parsedReply.reply;
    }

    const bySlug = new Map(catalog.map((p) => [p.slug, p]));
    const recommendedProducts = parsedReply.recommendedProductSlugs
      .map((s) => bySlug.get(s))
      .filter((p): p is NonNullable<typeof p> => Boolean(p));

    // Persist conversation history only when signed in AND personalization/retention enabled
    if (authedUserRow && authedUserRow.aiPersonalization !== false) {
      await db.insert(aiConversations).values([
        {
          userId: authedUserRow.id,
          role: 'user',
          content: parsed.data.imageBase64 ? `[Image Search] ${parsed.data.message}` : parsed.data.message,
          recommendedSlugsJson: '[]',
        },
        {
          userId: authedUserRow.id,
          role: 'assistant',
          content: parsedReply.reply,
          recommendedSlugsJson: JSON.stringify(recommendedProducts.map((p) => p.slug)),
        },
      ]);
    }

    res.json({
      reply: parsedReply.reply,
      recommendedProducts,
      usedCurrency: displayCurrency,
      usedCountry: countryCfg.code,
    });
  } catch (error) {
    console.error('AI assistant error:', error);
    const msg = error instanceof Error ? error.message : 'Shopping assistant is temporarily unavailable.';
    if (msg.includes('GEMINI_API_KEY')) {
      res.status(503).json({
        error: 'The AI concierge is not configured yet. Set GEMINI_API_KEY on the backend.',
      });
      return;
    }
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      res.status(429).json({
        error: 'The AI concierge is experiencing high request volume. Please wait a moment and try again.',
      });
      return;
    }
    if (/401|403|API_KEY_INVALID|invalid.*api.?key/i.test(msg)) {
      res.status(502).json({
        error: 'The AI concierge rejected the configured server credentials. Verify GEMINI_API_KEY.',
      });
      return;
    }
    if (/503|UNAVAILABLE|timeout|aborted|high demand/i.test(msg)) {
      res.status(503).json({
        error: 'The AI concierge is temporarily busy. Please try again shortly.',
      });
      return;
    }
    res.status(502).json({ error: 'Unable to reach the AI concierge right now. Please try again.' });
  }
});

app.get('/api/ai/assistant/history', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const rows = await db
      .select()
      .from(aiConversations)
      .where(eq(aiConversations.userId, user.id))
      .orderBy(desc(aiConversations.createdAt))
      .limit(24);
    res.json({
      messages: rows.reverse().map((r) => ({
        role: r.role,
        text: r.content,
        createdAt: r.createdAt.getTime(),
      })),
    });
  } catch (error) {
    console.error('Load AI history failed:', error);
    res.status(500).json({ error: 'Could not load conversation history.' });
  }
});

app.delete('/api/ai/assistant/history', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    await db.delete(aiConversations).where(eq(aiConversations.userId, user.id));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not clear history.' });
  }
});

// AI Seller Assistant
const sellerAiSchema = z.object({
  mode: z.enum(['listing_copy', 'seo', 'reply_draft']),
  brief: z.string().min(4).max(1200),
  category: z.string().max(80).optional(),
  originCountry: z.string().max(80).optional(),
});

app.post('/api/ai/seller-assist', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = sellerAiSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Provide a short product brief (4+ characters).' });
    return;
  }
  try {
    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: `Mode: ${parsed.data.mode}\nCategory: ${parsed.data.category ?? 'General'}\nOrigin: ${parsed.data.originCountry ?? 'Unspecified'}\nSeller notes: ${parsed.data.brief}`,
      system_instruction:
        'You are the VINTORA Seller Studio Assistant. Draft accurate, editorial, trustworthy marketplace copy based ONLY on facts supplied by the seller. Do not invent certifications, fake reviews, fake discounts, or unverified materials. Return JSON with suggestedTitle, suggestedDescription, and seoKeywords array.',
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            suggestedTitle: { type: 'string' },
            suggestedDescription: { type: 'string' },
            seoKeywords: { type: 'array', items: { type: 'string' } },
          },
          required: ['suggestedTitle', 'suggestedDescription', 'seoKeywords'],
        },
      },
    });
    const parsedJson = JSON.parse(interaction.output_text?.trim() || '{}');
    res.json(parsedJson);
  } catch (error) {
    console.error('Seller AI failed:', error);
    const msg = error instanceof Error ? error.message : '';
    if (msg.includes('GEMINI_API_KEY')) {
      res.status(503).json({ error: 'Seller AI assistant is not configured yet. Set GEMINI_API_KEY on the backend.' });
      return;
    }
    if (/429|RESOURCE_EXHAUSTED|quota/i.test(msg)) {
      res.status(429).json({ error: 'Seller AI rate limit reached. Please retry in a moment.' });
      return;
    }
    if (/503|UNAVAILABLE|timeout|aborted|high demand/i.test(msg)) {
      res.status(503).json({ error: 'Seller AI service is temporarily busy. Please try again shortly.' });
      return;
    }
    res.status(502).json({ error: 'Unable to generate seller suggestions right now.' });
  }
});

// Authenticated Account & Complete Settings endpoints
app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const uid = req.user!.uid;
    await upsertUserByUid(
      uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : null,
      typeof req.user!.picture === 'string' ? req.user!.picture : null,
    );
    const profile = await getUserWithSeller(uid);
    res.json({ user: profile });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

const settingsPatchSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  phone: z.string().max(40).optional(),
  preferredCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3,4}$/).optional(),
  preferredCountry: z.string().min(2).max(10).optional(),
  preferredRegion: z.string().max(80).optional(),
  preferredLanguage: z.string().min(2).max(10).optional(),
  timeZone: z.string().max(64).optional(),
  dateFormat: z.string().max(32).optional(),
  measurementUnit: z.enum(['metric', 'imperial']).optional(),
  themeMode: z.enum(['light', 'dark', 'system']).optional(),
  preferredPaymentMethod: z.enum(['cod', 'bank_transfer', 'stripe_pending', 'paypal_pending', 'google_pay', 'apple_pay', 'crypto']).optional(),
  favoriteCategories: z.array(z.string().max(60)).max(20).optional(),
  aiPersonalization: z.boolean().optional(),
  notifOrderUpdates: z.boolean().optional(),
  notifShipping: z.boolean().optional(),
  notifPayments: z.boolean().optional(),
  notifPromos: z.boolean().optional(),
  notifAiSuggestions: z.boolean().optional(),
  notifSellerUpdates: z.boolean().optional(),
  privacyAnalytics: z.boolean().optional(),
});

app.get('/api/settings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const profile = await getUserWithSeller(req.user!.uid);
    res.json({ settings: profile });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

async function handleSettingsUpdate(req: AuthRequest, res: Response) {
  const parsed = settingsPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings payload.' });
    return;
  }
  try {
    const uid = req.user!.uid;
    const user = await upsertUserByUid(uid, req.user!.email ?? '');
    const d = parsed.data;
    const updates: Partial<typeof users.$inferInsert> = {};
    if (d.displayName !== undefined) updates.displayName = d.displayName.trim();
    if (d.phone !== undefined) updates.phone = d.phone.trim();
    if (d.preferredCurrency !== undefined) updates.preferredCurrency = d.preferredCurrency;
    if (d.preferredCountry !== undefined) updates.preferredCountry = d.preferredCountry.toUpperCase();
    if (d.preferredRegion !== undefined) updates.preferredRegion = d.preferredRegion.trim();
    if (d.preferredLanguage !== undefined) updates.preferredLanguage = d.preferredLanguage;
    if (d.timeZone !== undefined) updates.timeZone = d.timeZone;
    if (d.dateFormat !== undefined) updates.dateFormat = d.dateFormat;
    if (d.measurementUnit !== undefined) updates.measurementUnit = d.measurementUnit;
    if (d.themeMode !== undefined) updates.themeMode = d.themeMode;
    if (d.preferredPaymentMethod !== undefined) updates.preferredPaymentMethod = d.preferredPaymentMethod;
    if (d.favoriteCategories !== undefined) {
      updates.favoriteCategoriesJson = JSON.stringify(d.favoriteCategories);
    }
    if (d.aiPersonalization !== undefined) updates.aiPersonalization = d.aiPersonalization;
    if (d.notifOrderUpdates !== undefined) updates.notifOrderUpdates = d.notifOrderUpdates;
    if (d.notifShipping !== undefined) updates.notifShipping = d.notifShipping;
    if (d.notifPayments !== undefined) updates.notifPayments = d.notifPayments;
    if (d.notifPromos !== undefined) updates.notifPromos = d.notifPromos;
    if (d.notifAiSuggestions !== undefined) updates.notifAiSuggestions = d.notifAiSuggestions;
    if (d.notifSellerUpdates !== undefined) updates.notifSellerUpdates = d.notifSellerUpdates;
    if (d.privacyAnalytics !== undefined) updates.privacyAnalytics = d.privacyAnalytics;

    if (Object.keys(updates).length > 0) {
      await db.update(users).set(updates).where(eq(users.uid, uid));
      await recordAuditLog(user.id, 'user.settings_updated', 'user', String(user.id), Object.keys(updates).join(', '));
    }
    const profile = await getUserWithSeller(uid);
    res.json({ user: profile, settings: profile });
  } catch (error) {
    console.error('Settings update failed:', error);
    res.status(500).json({ error: 'Could not save settings.' });
  }
}

app.patch('/api/settings', requireAuth, handleSettingsUpdate);
app.patch('/api/me/preferences', requireAuth, handleSettingsUpdate);

app.post('/api/settings/request-deletion', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.slice(0, 500) : 'User requested deletion from Settings.';
    await db
      .update(users)
      .set({ deletionRequestedAt: new Date() })
      .where(eq(users.id, user.id));
    await db.insert(supportTickets).values({
      userId: user.id,
      category: 'deletion',
      subject: 'Account Deletion Request',
      message: reason,
      status: 'open',
    });
    await recordAuditLog(user.id, 'user.deletion_requested', 'user', String(user.id), reason);
    const profile = await getUserWithSeller(req.user!.uid);
    res.json({ user: profile, message: 'Account deletion request recorded for privacy review.' });
  } catch (error) {
    console.error('Deletion request failed:', error);
    res.status(500).json({ error: 'Could not submit deletion request.' });
  }
});

// Privacy Center: GDPR-style Personal Data Export (strips password hashes & internal tokens)
app.get('/api/privacy/export', requireAuth, async (req: AuthRequest, res: Response) => {
  const limit = checkRateLimit(`privacy_export:${req.user!.uid}`, 5, 15 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader('Retry-After', String(limit.retryAfterSec));
    res.status(429).json({ error: 'Too many export requests. Please wait a few minutes.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [
      addresses,
      userOrders,
      tickets,
      aiHistory,
      cryptoIntents,
      cryptoRefunds,
      walletAttempts,
      cardApps,
      cardControls,
      cardEvents,
    ] = await Promise.all([
      db.select().from(userAddresses).where(eq(userAddresses.userId, user.id)),
      listOrdersForUser(user.id),
      db.select().from(supportTickets).where(eq(supportTickets.userId, user.id)),
      db.select().from(aiConversations).where(eq(aiConversations.userId, user.id)).orderBy(desc(aiConversations.createdAt)).limit(200),
      db.select({
        id: cryptoPaymentIntents.id,
        orderId: cryptoPaymentIntents.orderId,
        provider: cryptoPaymentIntents.provider,
        assetSymbol: cryptoPaymentIntents.assetSymbol,
        network: cryptoPaymentIntents.network,
        fiatAmountUsdCents: cryptoPaymentIntents.fiatAmountUsdCents,
        cryptoAmountExpected: cryptoPaymentIntents.cryptoAmountExpected,
        status: cryptoPaymentIntents.status,
        createdAt: cryptoPaymentIntents.createdAt,
      }).from(cryptoPaymentIntents).where(eq(cryptoPaymentIntents.userId, user.id)).limit(100),
      db.select({
        id: cryptoRefundRequests.id,
        orderId: cryptoRefundRequests.orderId,
        assetSymbol: cryptoRefundRequests.assetSymbol,
        network: cryptoRefundRequests.network,
        refundAmountUsdCents: cryptoRefundRequests.refundAmountUsdCents,
        status: cryptoRefundRequests.status,
        createdAt: cryptoRefundRequests.createdAt,
      }).from(cryptoRefundRequests).where(eq(cryptoRefundRequests.userId, user.id)).limit(100),
      db.select({
        id: walletPaymentAttempts.id,
        orderId: walletPaymentAttempts.orderId,
        walletType: walletPaymentAttempts.walletType,
        cardNetwork: walletPaymentAttempts.cardNetwork,
        cardLast4: walletPaymentAttempts.cardLast4,
        amountUsdCents: walletPaymentAttempts.amountUsdCents,
        status: walletPaymentAttempts.status,
        createdAt: walletPaymentAttempts.createdAt,
      }).from(walletPaymentAttempts).where(eq(walletPaymentAttempts.userId, user.id)).limit(100),
      db.select({
        id: vintoraCardApplications.id,
        applicationRef: vintoraCardApplications.applicationRef,
        edition: vintoraCardApplications.edition,
        countryCode: vintoraCardApplications.countryCode,
        currency: vintoraCardApplications.currency,
        cardholderName: vintoraCardApplications.cardholderName,
        status: vintoraCardApplications.status,
        kycStatus: vintoraCardApplications.kycStatus,
        cardState: vintoraCardApplications.cardState,
        cardLast4: vintoraCardApplications.cardLast4,
        createdAt: vintoraCardApplications.createdAt,
      }).from(vintoraCardApplications).where(eq(vintoraCardApplications.userId, user.id)).limit(50),
      db.select().from(vintoraCardControls).where(eq(vintoraCardControls.userId, user.id)),
      db.select({
        id: vintoraCardEvents.id,
        edition: vintoraCardEvents.edition,
        eventType: vintoraCardEvents.eventType,
        summary: vintoraCardEvents.summary,
        createdAt: vintoraCardEvents.createdAt,
      }).from(vintoraCardEvents).where(eq(vintoraCardEvents.userId, user.id)).orderBy(desc(vintoraCardEvents.createdAt)).limit(100),
    ]);
    await recordAuditLog(user.id, 'privacy.data_exported', 'user', String(user.id), 'User downloaded JSON account data export');
    const safeProfile = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      phone: user.phone,
      authProvider: user.authProvider,
      emailVerified: user.emailVerified,
      role: user.role,
      preferredCountry: user.preferredCountry,
      preferredCurrency: user.preferredCurrency,
      preferredLanguage: user.preferredLanguage,
      timeZone: user.timeZone,
      aiPersonalization: user.aiPersonalization,
      privacyAnalytics: user.privacyAnalytics,
      notifOrderUpdates: user.notifOrderUpdates,
      notifShipping: user.notifShipping,
      notifPayments: user.notifPayments,
      notifPromos: user.notifPromos,
      notifAiSuggestions: user.notifAiSuggestions,
      deletionRequestedAt: user.deletionRequestedAt,
      createdAt: user.createdAt,
    };
    const payload = {
      exportedAt: new Date().toISOString(),
      controller: 'VINTORA Group of Companies',
      note: 'Raw passwords, password hashes, session tokens, private keys, and payment credentials are never stored or included.',
      profile: safeProfile,
      savedAddresses: addresses,
      orders: userOrders,
      cryptoPayments: cryptoIntents,
      cryptoRefundRequests: cryptoRefunds,
      walletPaymentAttempts: walletAttempts,
      vintoraCardApplications: cardApps,
      vintoraCardControls: cardControls,
      vintoraCardEvents: cardEvents,
      supportTickets: tickets,
      aiConversationHistory: aiHistory.map((m) => ({
        role: m.role,
        content: m.content,
        createdAt: m.createdAt,
      })),
    };
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="vintora-data-export-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    console.error('Data export failed:', error);
    res.status(500).json({ error: 'Could not generate your account data export right now.' });
  }
});

// Address Management CRUD
const addressSchema = z.object({
  label: z.string().min(1).max(40).default('Home'),
  recipientName: z.string().min(2).max(120),
  phone: z.string().min(5).max(40),
  streetAddress: z.string().min(4).max(200),
  apartment: z.string().max(80).optional().default(''),
  buildingFloor: z.string().max(80).optional().default(''),
  area: z.string().max(120).optional().default(''),
  city: z.string().min(2).max(80),
  regionState: z.string().max(80).optional().default(''),
  countryCode: z.string().min(2).max(4),
  postalCode: z.string().max(24).optional().default(''),
  landmark: z.string().max(140).optional().default(''),
  deliveryInstructions: z.string().max(300).optional().default(''),
  latitude: z.number().min(-90).max(90).nullable().optional().default(null),
  longitude: z.number().min(-180).max(180).nullable().optional().default(null),
  gpsAccuracyMeters: z.number().min(0).max(50000).nullable().optional().default(null),
  isGpsVerified: z.boolean().optional().default(false),
  isDefaultShipping: z.boolean().optional().default(false),
  isDefaultBilling: z.boolean().optional().default(false),
});

app.get('/api/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const rows = await db
      .select()
      .from(userAddresses)
      .where(eq(userAddresses.userId, user.id))
      .orderBy(desc(userAddresses.isDefaultShipping), desc(userAddresses.createdAt));
    res.json({ addresses: rows });
  } catch (error) {
    console.error('List addresses failed:', error);
    res.status(500).json({ error: 'Could not load saved addresses.' });
  }
});

app.post('/api/addresses', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = addressSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required address fields.' });
    return;
  }
  try {
    const countryCfg = getCountryConfig(parsed.data.countryCode);
    const trimmedPostal = parsed.data.postalCode.trim();
    if (trimmedPostal) {
      const re = new RegExp(countryCfg.postalPattern);
      if (!re.test(trimmedPostal)) {
        res.status(400).json({
          error: `Please enter a valid ${countryCfg.postalLabel} for ${countryCfg.name} (e.g. ${countryCfg.postalPlaceholder}).`,
        });
        return;
      }
    } else if (!parsed.data.isGpsVerified && countryCfg.code !== 'AE') {
      res.status(400).json({
        error: `Please enter your ${countryCfg.postalLabel} or verify your location with a GPS pin.`,
      });
      return;
    }

    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    if (parsed.data.isDefaultShipping) {
      await db.update(userAddresses).set({ isDefaultShipping: false }).where(eq(userAddresses.userId, user.id));
    }
    if (parsed.data.isDefaultBilling) {
      await db.update(userAddresses).set({ isDefaultBilling: false }).where(eq(userAddresses.userId, user.id));
    }
    const [created] = await db
      .insert(userAddresses)
      .values({
        userId: user.id,
        label: parsed.data.label.trim(),
        recipientName: parsed.data.recipientName.trim(),
        phone: parsed.data.phone.trim(),
        streetAddress: parsed.data.streetAddress.trim(),
        apartment: parsed.data.apartment.trim(),
        buildingFloor: parsed.data.buildingFloor.trim(),
        area: parsed.data.area.trim(),
        city: parsed.data.city.trim(),
        regionState: parsed.data.regionState.trim(),
        countryCode: countryCfg.code,
        postalCode: trimmedPostal || 'GPS',
        landmark: parsed.data.landmark.trim(),
        deliveryInstructions: parsed.data.deliveryInstructions.trim(),
        latitude: parsed.data.latitude ?? null,
        longitude: parsed.data.longitude ?? null,
        gpsAccuracyMeters: parsed.data.gpsAccuracyMeters ?? null,
        isGpsVerified: Boolean(parsed.data.isGpsVerified && parsed.data.latitude != null && parsed.data.longitude != null),
        isDefaultShipping: parsed.data.isDefaultShipping,
        isDefaultBilling: parsed.data.isDefaultBilling,
      })
      .returning();
    res.status(201).json({ address: created });
  } catch (error) {
    console.error('Create address failed:', error);
    res.status(500).json({ error: 'Could not save address.' });
  }
});

const addressPatchSchema = z.object({
  label: z.string().min(1).max(40).optional(),
  recipientName: z.string().min(2).max(120).optional(),
  phone: z.string().min(5).max(40).optional(),
  streetAddress: z.string().min(4).max(200).optional(),
  apartment: z.string().max(80).optional(),
  buildingFloor: z.string().max(80).optional(),
  area: z.string().max(120).optional(),
  city: z.string().min(2).max(80).optional(),
  regionState: z.string().max(80).optional(),
  postalCode: z.string().max(24).optional(),
  landmark: z.string().max(140).optional(),
  deliveryInstructions: z.string().max(300).optional(),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  gpsAccuracyMeters: z.number().min(0).max(50000).nullable().optional(),
  isGpsVerified: z.boolean().optional(),
  isDefaultShipping: z.boolean().optional(),
  isDefaultBilling: z.boolean().optional(),
});

app.patch('/api/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid address ID.' });
    return;
  }
  const parsed = addressPatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid address update payload.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    if (parsed.data.isDefaultShipping === true) {
      await db.update(userAddresses).set({ isDefaultShipping: false }).where(eq(userAddresses.userId, user.id));
    }
    if (parsed.data.isDefaultBilling === true) {
      await db.update(userAddresses).set({ isDefaultBilling: false }).where(eq(userAddresses.userId, user.id));
    }
    const updates: Partial<typeof userAddresses.$inferInsert> = {};
    if (parsed.data.isDefaultShipping !== undefined) updates.isDefaultShipping = parsed.data.isDefaultShipping;
    if (parsed.data.isDefaultBilling !== undefined) updates.isDefaultBilling = parsed.data.isDefaultBilling;
    if (parsed.data.label !== undefined) updates.label = parsed.data.label.trim();
    if (parsed.data.recipientName !== undefined) updates.recipientName = parsed.data.recipientName.trim();
    if (parsed.data.phone !== undefined) updates.phone = parsed.data.phone.trim();
    if (parsed.data.streetAddress !== undefined) updates.streetAddress = parsed.data.streetAddress.trim();
    if (parsed.data.apartment !== undefined) updates.apartment = parsed.data.apartment.trim();
    if (parsed.data.buildingFloor !== undefined) updates.buildingFloor = parsed.data.buildingFloor.trim();
    if (parsed.data.area !== undefined) updates.area = parsed.data.area.trim();
    if (parsed.data.city !== undefined) updates.city = parsed.data.city.trim();
    if (parsed.data.regionState !== undefined) updates.regionState = parsed.data.regionState.trim();
    if (parsed.data.postalCode !== undefined) updates.postalCode = parsed.data.postalCode.trim();
    if (parsed.data.landmark !== undefined) updates.landmark = parsed.data.landmark.trim();
    if (parsed.data.deliveryInstructions !== undefined) updates.deliveryInstructions = parsed.data.deliveryInstructions.trim();
    if (parsed.data.latitude !== undefined) updates.latitude = parsed.data.latitude;
    if (parsed.data.longitude !== undefined) updates.longitude = parsed.data.longitude;
    if (parsed.data.gpsAccuracyMeters !== undefined) updates.gpsAccuracyMeters = parsed.data.gpsAccuracyMeters;
    if (parsed.data.isGpsVerified !== undefined) updates.isGpsVerified = parsed.data.isGpsVerified;
    const [updated] = await db
      .update(userAddresses)
      .set(updates)
      .where(and(eq(userAddresses.id, id), eq(userAddresses.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Address not found.' });
      return;
    }
    res.json({ address: updated });
  } catch {
    res.status(500).json({ error: 'Could not update address.' });
  }
});

app.delete('/api/addresses/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid address ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    await db
      .delete(userAddresses)
      .where(and(eq(userAddresses.id, id), eq(userAddresses.userId, user.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not delete address.' });
  }
});

// Cart + Save for Later + Promo Code endpoints
app.get('/api/cart', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const items = await listCartForUser(user.id);
    res.json({ items });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

const cartAddSchema = z.object({
  productId: z.number().int().positive(),
  variantLabel: z.string().min(1).max(80).default('Standard'),
  quantity: z.number().int().min(1).max(20).default(1),
});

app.post('/api/cart', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = cartAddSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid cart item payload.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [product] = await db
      .select()
      .from(products)
      .where(and(eq(products.id, parsed.data.productId), eq(products.status, 'active')))
      .limit(1);
    if (!product) {
      res.status(404).json({ error: 'Product is no longer available.' });
      return;
    }
    if (product.stock < parsed.data.quantity) {
      res.status(409).json({ error: `Only ${product.stock} left in stock.` });
      return;
    }

    const [existing] = await db
      .select()
      .from(cartItems)
      .where(
        and(
          eq(cartItems.userId, user.id),
          eq(cartItems.productId, product.id),
          eq(cartItems.variantLabel, parsed.data.variantLabel),
        ),
      )
      .limit(1);

    if (existing) {
      const nextQty = Math.min(existing.quantity + parsed.data.quantity, product.stock);
      await db.update(cartItems).set({ quantity: nextQty }).where(eq(cartItems.id, existing.id));
    } else {
      await db.insert(cartItems).values({
        userId: user.id,
        productId: product.id,
        variantLabel: parsed.data.variantLabel,
        quantity: parsed.data.quantity,
      });
    }

    const items = await listCartForUser(user.id);
    res.json({ items });
  } catch (error) {
    console.error('Cart add failed:', error);
    res.status(500).json({ error: 'Unable to update shopping bag.' });
  }
});

const cartMergeSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantLabel: z.string().min(1).max(80).default('Standard'),
        quantity: z.number().int().min(1).max(20).default(1),
      }),
    )
    .max(50),
});

app.post('/api/cart/merge', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = cartMergeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid guest cart merge payload.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    let mergedCount = 0;
    let skippedCount = 0;

    // Deduplicate incoming guest items by (productId, variantLabel), keeping max requested qty
    const deduped = new Map<string, { productId: number; variantLabel: string; quantity: number }>();
    for (const incoming of parsed.data.items) {
      const key = `${incoming.productId}::${incoming.variantLabel}`;
      const prev = deduped.get(key);
      if (prev) {
        prev.quantity = Math.min(20, Math.max(prev.quantity, incoming.quantity));
      } else {
        deduped.set(key, { ...incoming });
      }
    }

    for (const entry of deduped.values()) {
      const [product] = await db
        .select()
        .from(products)
        .where(and(eq(products.id, entry.productId), eq(products.status, 'active')))
        .limit(1);
      if (!product || product.stock <= 0) {
        skippedCount += 1;
        continue;
      }

      const [existing] = await db
        .select()
        .from(cartItems)
        .where(
          and(
            eq(cartItems.userId, user.id),
            eq(cartItems.productId, product.id),
            eq(cartItems.variantLabel, entry.variantLabel),
          ),
        )
        .limit(1);

      if (existing) {
        // Avoid duplicating items already present in the user's account cart
        const nextQty = Math.min(Math.max(existing.quantity, entry.quantity), product.stock);
        if (nextQty !== existing.quantity) {
          await db.update(cartItems).set({ quantity: nextQty }).where(eq(cartItems.id, existing.id));
        }
      } else {
        await db.insert(cartItems).values({
          userId: user.id,
          productId: product.id,
          variantLabel: entry.variantLabel,
          quantity: Math.min(entry.quantity, product.stock),
        });
      }
      mergedCount += 1;
    }

    const items = await listCartForUser(user.id);
    res.json({ items, mergedCount, skippedCount });
  } catch (error) {
    console.error('Cart merge failed:', error);
    res.status(500).json({ error: 'Unable to merge guest shopping bag.' });
  }
});

app.patch('/api/cart/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  const quantity = Number(req.body?.quantity);
  if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
    res.status(400).json({ error: 'Invalid quantity.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    if (quantity === 0) {
      await db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.userId, user.id)));
    } else {
      const [existing] = await db
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.id, id), eq(cartItems.userId, user.id)))
        .limit(1);
      if (!existing) {
        res.status(404).json({ error: 'Cart item not found.' });
        return;
      }
      const [product] = await db
        .select({ stock: products.stock })
        .from(products)
        .where(eq(products.id, existing.productId))
        .limit(1);
      if (!product || quantity > product.stock) {
        res.status(409).json({ error: `Only ${product?.stock ?? 0} in stock.` });
        return;
      }
      await db.update(cartItems).set({ quantity }).where(eq(cartItems.id, existing.id));
    }
    const items = await listCartForUser(user.id);
    res.json({ items });
  } catch (error) {
    console.error('Cart update failed:', error);
    res.status(500).json({ error: 'Unable to update quantity.' });
  }
});

app.delete('/api/cart/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid item ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    await db.delete(cartItems).where(and(eq(cartItems.id, id), eq(cartItems.userId, user.id)));
    const items = await listCartForUser(user.id);
    res.json({ items });
  } catch (error) {
    console.error('Cart delete failed:', error);
    res.status(500).json({ error: 'Unable to remove item.' });
  }
});

app.get('/api/cart/saved', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const rows = await db
      .select({
        id: savedForLater.id,
        productId: savedForLater.productId,
        title: products.title,
        slug: products.slug,
        brand: products.brand,
        imageUrl: products.imageUrl,
        priceCents: products.priceCents,
        stock: products.stock,
        variantLabel: savedForLater.variantLabel,
      })
      .from(savedForLater)
      .innerJoin(products, eq(savedForLater.productId, products.id))
      .where(eq(savedForLater.userId, user.id))
      .orderBy(desc(savedForLater.createdAt));
    res.json({ saved: rows });
  } catch {
    res.status(500).json({ error: 'Could not load saved-for-later items.' });
  }
});

app.post('/api/cart/:id/save-later', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid item ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.id, id), eq(cartItems.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Cart item not found.' });
      return;
    }
    await db
      .insert(savedForLater)
      .values({
        userId: user.id,
        productId: existing.productId,
        variantLabel: existing.variantLabel,
      })
      .onConflictDoNothing();
    await db.delete(cartItems).where(eq(cartItems.id, existing.id));
    const items = await listCartForUser(user.id);
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Could not move item to saved for later.' });
  }
});

app.post('/api/cart/saved/:id/move-to-cart', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [saved] = await db
      .select()
      .from(savedForLater)
      .where(and(eq(savedForLater.id, id), eq(savedForLater.userId, user.id)))
      .limit(1);
    if (!saved) {
      res.status(404).json({ error: 'Saved item not found.' });
      return;
    }
    await db
      .insert(cartItems)
      .values({
        userId: user.id,
        productId: saved.productId,
        variantLabel: saved.variantLabel,
        quantity: 1,
      })
      .onConflictDoNothing();
    await db.delete(savedForLater).where(eq(savedForLater.id, saved.id));
    const items = await listCartForUser(user.id);
    res.json({ items });
  } catch {
    res.status(500).json({ error: 'Could not move item back to cart.' });
  }
});

app.delete('/api/cart/saved/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    await db
      .delete(savedForLater)
      .where(and(eq(savedForLater.id, id), eq(savedForLater.userId, user.id)));
    res.json({ ok: true });
  } catch {
    res.status(500).json({ error: 'Could not remove saved item.' });
  }
});

app.post('/api/cart/promo', async (req: Request, res: Response) => {
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const subtotalCents = Number(req.body?.subtotalCents ?? 0);
  if (!code.trim() || !Number.isFinite(subtotalCents) || subtotalCents < 0) {
    res.status(400).json({ error: 'Enter a valid promo code.' });
    return;
  }
  const result = await calculatePromoDiscount(code, Math.round(subtotalCents));
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  res.json({ promo: result.promo });
});

// Wishlist endpoints
app.get('/api/wishlist', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const productIds = await listWishlistProductIds(user.id);
    res.json({ productIds });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

app.post('/api/wishlist/toggle', requireAuth, async (req: AuthRequest, res: Response) => {
  const productId = Number(req.body?.productId);
  if (!Number.isInteger(productId) || productId <= 0) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [existing] = await db
      .select()
      .from(wishlistItems)
      .where(and(eq(wishlistItems.userId, user.id), eq(wishlistItems.productId, productId)))
      .limit(1);
    if (existing) {
      await db.delete(wishlistItems).where(eq(wishlistItems.id, existing.id));
    } else {
      await db.insert(wishlistItems).values({ userId: user.id, productId });
    }
    const productIds = await listWishlistProductIds(user.id);
    res.json({ productIds, saved: !existing });
  } catch (error) {
    console.error('Wishlist toggle failed:', error);
    res.status(500).json({ error: 'Unable to update wishlist.' });
  }
});

// Reviews
const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  title: z.string().max(120).optional().default(''),
  body: z.string().min(8).max(1200),
});

app.post('/api/products/:slug/reviews', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = reviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a rating (1–5) and a review of at least 8 characters.' });
    return;
  }
  try {
    const user = await upsertUserByUid(
      req.user!.uid,
      req.user!.email ?? '',
      typeof req.user!.name === 'string' ? req.user!.name : null,
    );
    const slug = String(req.params['slug'] ?? '');
    const [product] = await db.select().from(products).where(eq(products.slug, slug)).limit(1);
    if (!product) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    const [purchaseCheck] = await db
      .select({ id: orderItems.id })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(and(eq(orders.userId, user.id), eq(orderItems.productId, product.id)))
      .limit(1);

    const [inserted] = await db
      .insert(reviews)
      .values({
        productId: product.id,
        userId: user.id,
        authorName: user.displayName || user.email.split('@')[0] || 'Customer',
        rating: parsed.data.rating,
        title: parsed.data.title,
        body: parsed.data.body,
        verifiedPurchase: Boolean(purchaseCheck),
      })
      .returning();

    res.status(201).json({
      review: {
        id: inserted.id,
        productId: inserted.productId,
        authorName: inserted.authorName,
        rating: inserted.rating,
        title: inserted.title,
        body: inserted.body,
        verifiedPurchase: inserted.verifiedPurchase,
        createdAt: inserted.createdAt.toISOString(),
      },
    });
  } catch (error) {
    console.error('Review creation failed:', error);
    res.status(500).json({ error: 'Could not submit review.' });
  }
});

// Orders, Country-Aware Checkout & Bank Transfer Proof
app.get('/api/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const rows = await listOrdersForUser(user.id);
    res.json({ orders: rows });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : 'Server error' });
  }
});

const orderSchema = z.object({
  paymentMethod: z.enum([
    'cod',
    'bank_transfer',
    'stripe_pending',
    'paypal_pending',
    'google_pay',
    'apple_pay',
    'crypto',
  ]),
  shippingMethod: z.enum(['standard', 'express']).default('standard'),
  shippingName: z.string().min(2).max(120),
  shippingPhone: z.string().min(5).max(40),
  shippingAddress: z.string().min(5).max(240),
  shippingCity: z.string().min(2).max(100),
  shippingRegion: z.string().max(80).optional().default(''),
  shippingCountry: z.string().min(2).max(80),
  shippingCountryCode: z.string().min(2).max(4).default('US'),
  postalCode: z.string().min(2).max(30),
  promoCode: z.string().max(40).optional(),
  displayCurrency: z.string().trim().min(3).max(4).toUpperCase().optional(),
  selectedBankCode: z.string().max(30).optional(),
  selectedBankName: z.string().max(120).optional(),
  paymentReference: z.string().max(120).optional(),
  idempotencyKey: z.string().max(100).optional(),
});

app.post('/api/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  const velocityLimit = checkRateLimit(`order_create:${req.user!.uid}`, 12, 10 * 60 * 1000);
  if (!velocityLimit.allowed) {
    res.setHeader('Retry-After', String(velocityLimit.retryAfterSec));
    res.status(429).json({
      error: 'Too many order attempts in a short period. Please wait a moment before trying again.',
    });
    return;
  }

  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all required shipping and payment fields.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const countryCfg = getCountryConfig(parsed.data.shippingCountryCode);

    // Idempotency protection against double submission
    if (parsed.data.idempotencyKey) {
      const [dup] = await db
        .select()
        .from(orders)
        .where(and(eq(orders.userId, user.id), eq(orders.idempotencyKey, parsed.data.idempotencyKey)))
        .limit(1);
      if (dup) {
        const userOrders = await listOrdersForUser(user.id);
        const existingView = userOrders.find((o) => o.id === dup.id) ?? null;
        res.json({ order: existingView, deduplicated: true });
        return;
      }
    }

    // Country-level COD eligibility check (detailed seller-location check runs inside transaction below)
    if (parsed.data.paymentMethod === 'cod' && !countryCfg.codAvailable) {
      res.status(400).json({
        error: `Cash on Delivery is not supported for deliveries to ${countryCfg.name}. Please choose an eligible advance payment method.`,
      });
      return;
    }

    // Validate bank belongs to selected country if bank_transfer chosen
    let bankEntry = null;
    if (parsed.data.paymentMethod === 'bank_transfer') {
      bankEntry = countryCfg.banks.find((b) => b.code === parsed.data.selectedBankCode) ?? null;
      if (!bankEntry) {
        res.status(400).json({
          error: `Please select a valid bank option supported for ${countryCfg.name}.`,
        });
        return;
      }
    }

    // Strict country eligibility validation for cryptocurrency orders
    if (parsed.data.paymentMethod === 'crypto') {
      const cryptoElig = getCryptoEligibilityForCountry(countryCfg.code);
      if (!cryptoElig.allowed) {
        res.status(403).json({
          error: cryptoElig.reason,
        });
        return;
      }
    }

    const bag = await listCartForUser(user.id);
    if (bag.length === 0) {
      res.status(400).json({ error: 'Your shopping bag is empty.' });
      return;
    }

    const createdOrder = await db.transaction(async (tx) => {
      // Group bag items by seller and evaluate seller-location-based COD eligibility atomically
      const sellerItemsMap = new Map<number, string[]>();
      for (const item of bag) {
        const list = sellerItemsMap.get(item.sellerId) ?? [];
        list.push(item.title);
        sellerItemsMap.set(item.sellerId, list);
      }
      const sellerIds = Array.from(sellerItemsMap.keys());
      const sellerRows =
        sellerIds.length > 0
          ? await tx.select().from(sellers).where(inArray(sellers.id, sellerIds))
          : [];
      const coverageRowsAll =
        sellerIds.length > 0
          ? await tx
              .select()
              .from(sellerCodCoverage)
              .where(inArray(sellerCodCoverage.sellerId, sellerIds))
          : [];

      const coverageBySeller = new Map<number, (typeof coverageRowsAll)>();
      for (const row of coverageRowsAll) {
        const list = coverageBySeller.get(row.sellerId) ?? [];
        list.push(row);
        coverageBySeller.set(row.sellerId, list);
      }

      const codEvaluation: CartCodEligibilityResult = evaluateCartCodEligibility({
        shipmentsInput: sellerRows.map((s) => ({
          seller: s,
          coverageRows: coverageBySeller.get(s.id) ?? [],
          itemTitles: sellerItemsMap.get(s.id) ?? [],
        })),
        destination: {
          countryCode: countryCfg.code,
          regionState: parsed.data.shippingRegion ?? '',
          city: parsed.data.shippingCity,
          postalCode: parsed.data.postalCode,
        },
        marketCodAvailable: countryCfg.codAvailable,
        requestedShippingMethod: parsed.data.shippingMethod,
        isKeyConfigured: isEnvConfigured,
      });

      if (parsed.data.paymentMethod === 'cod' && !codEvaluation.allEligible) {
        const err = new Error('COD_INELIGIBLE') as Error & { codEligibility?: CartCodEligibilityResult };
        err.codEligibility = codEvaluation;
        throw err;
      }

      let subtotalCents = 0;
      const verifiedUnitPrices = new Map<number, number>();
      for (const item of bag) {
        const [fresh] = await tx
          .select()
          .from(products)
          .where(and(eq(products.id, item.productId), eq(products.status, 'active')))
          .limit(1);
        if (!fresh || fresh.stock < item.quantity) {
          throw new Error(`INSUFFICIENT_STOCK:${item.title}`);
        }
        verifiedUnitPrices.set(item.productId, fresh.priceCents);
        subtotalCents += fresh.priceCents * item.quantity;
        if (parsed.data.paymentMethod === 'cod') {
          const [dec] = await tx
            .update(products)
            .set({ stock: sql`${products.stock} - ${item.quantity}` })
            .where(and(eq(products.id, fresh.id), gte(products.stock, item.quantity)))
            .returning({ id: products.id });
          if (!dec) {
            throw new Error(`INSUFFICIENT_STOCK:${item.title}`);
          }
        }
      }

      // Server-side promo recalculation
      const promoCheck = await calculatePromoDiscount(parsed.data.promoCode, subtotalCents);
      const discountCents = promoCheck.discountCents;
      const discountedSubtotal = Math.max(0, subtotalCents - discountCents);

      const shippingOpt =
        countryCfg.shippingOptions.find((s) => s.id === parsed.data.shippingMethod) ??
        countryCfg.shippingOptions[0]!;
      const shippingCents =
        shippingOpt.freeThresholdCentsUsd !== null && discountedSubtotal >= shippingOpt.freeThresholdCentsUsd
          ? 0
          : shippingOpt.feeCentsUsd;
      const taxCents = Math.round((discountedSubtotal * countryCfg.taxRatePercent) / 100);
      const codFeeCents = parsed.data.paymentMethod === 'cod' ? countryCfg.codFeeCentsUsd : 0;
      const totalCents = discountedSubtotal + shippingCents + taxCents + codFeeCents;

      const isCod = parsed.data.paymentMethod === 'cod';
      const isBank = parsed.data.paymentMethod === 'bank_transfer';
      const isCrypto = parsed.data.paymentMethod === 'crypto';
      const orderNumber = `VNT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: user.id,
          idempotencyKey: parsed.data.idempotencyKey || null,
          status: isCod
            ? 'confirmed_cod'
            : isBank
              ? 'pending_bank_verification'
              : isCrypto
                ? 'pending_crypto_payment'
                : 'pending_payment',
          paymentMethod: parsed.data.paymentMethod,
          paymentStatus: isCod
            ? 'cod_due'
            : isBank
              ? 'pending_verification'
              : isCrypto
                ? 'awaiting_payment'
                : 'awaiting_provider',
          selectedBankCode: bankEntry?.code ?? null,
          selectedBankName: bankEntry?.name ?? null,
          paymentReference: isBank ? (parsed.data.paymentReference?.trim() || null) : null,
          shippingMethod: shippingOpt.id,
          subtotalCents,
          discountCents,
          shippingCents,
          taxCents,
          codFeeCents,
          totalCents,
          promoCode: promoCheck.promo?.code ?? null,
          currency: 'USD',
          displayCurrency: parsed.data.displayCurrency ?? countryCfg.defaultCurrency,
          shippingName: parsed.data.shippingName,
          shippingPhone: parsed.data.shippingPhone,
          shippingAddress: parsed.data.shippingAddress,
          shippingCity: parsed.data.shippingCity,
          shippingRegion: parsed.data.shippingRegion ?? '',
          shippingCountry: countryCfg.name,
          shippingCountryCode: countryCfg.code,
          postalCode: parsed.data.postalCode,
          codEligibilitySnapshotJson: JSON.stringify(codEvaluation),
        })
        .returning();

      for (const item of bag) {
        await tx.insert(orderItems).values({
          orderId: order.id,
          productId: item.productId,
          sellerId: item.sellerId,
          productTitle: item.title,
          variantLabel: item.variantLabel,
          unitPriceCents: verifiedUnitPrices.get(item.productId) ?? item.priceCents,
          quantity: item.quantity,
          fulfillmentStatus: isCod ? 'preparing' : 'awaiting_payment',
        });
      }

      if (isBank && bankEntry) {
        await tx.insert(bankTransferRecords).values({
          orderId: order.id,
          userId: user.id,
          countryCode: countryCfg.code,
          bankCode: bankEntry.code,
          bankName: bankEntry.name,
          amountUsdCents: totalCents,
          displayCurrency: parsed.data.displayCurrency ?? countryCfg.defaultCurrency,
          transactionReference: parsed.data.paymentReference?.trim() || '',
          status: 'pending_verification',
        });
      }

      await tx.delete(cartItems).where(eq(cartItems.userId, user.id));
      return order;
    });

    await recordAuditLog(
      user.id,
      'order.created',
      'order',
      createdOrder.orderNumber,
      `Country: ${createdOrder.shippingCountryCode}, Method: ${createdOrder.paymentMethod}, Total USD cents: ${createdOrder.totalCents}`,
    );

    // Lightweight risk signal logging (never auto-blocks legitimate countries or methods)
    if (createdOrder.totalCents >= 500000) {
      await recordAuditLog(
        user.id,
        'payment.risk_review_note',
        'order',
        createdOrder.orderNumber,
        `High-value order review flag ($${(createdOrder.totalCents / 100).toFixed(2)} USD, ${createdOrder.shippingCountryCode})`,
      );
    }

    const userOrders = await listOrdersForUser(user.id);
    const createdView = userOrders.find((o) => o.id === createdOrder.id) ?? null;
    res.status(201).json({ order: createdView });
  } catch (error) {
    if (error instanceof Error && error.message === 'COD_INELIGIBLE') {
      const codEligibility = (error as Error & { codEligibility?: CartCodEligibilityResult }).codEligibility;
      res.status(400).json({
        error:
          codEligibility?.summaryMessage ||
          'Cash on Delivery is unavailable for one or more shipments at the selected address.',
        codEligibility,
      });
      return;
    }
    if (error instanceof Error && error.message.startsWith('INSUFFICIENT_STOCK:')) {
      const title = error.message.replace('INSUFFICIENT_STOCK:', '');
      res.status(409).json({ error: `Not enough stock left for ${title}.` });
      return;
    }
    console.error('Order creation failed:', error);
    res.status(500).json({ error: 'Unable to place order right now.' });
  }
});

const codEligibilityRequestSchema = z.object({
  countryCode: z.string().trim().min(2).max(4),
  regionState: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  postalCode: z.string().trim().max(30).optional().default(''),
  shippingMethod: z.enum(['standard', 'express']).optional().default('standard'),
  productIds: z.array(z.number().int().positive()).max(50).optional(),
});

app.post('/api/checkout/cod-eligibility', optionalAuth, async (req: AuthRequest, res: Response) => {
  const parsed = codEligibilityRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid COD eligibility request payload.' });
    return;
  }

  try {
    const countryCfg = getCountryConfig(parsed.data.countryCode);
    const sellerItemsMap = new Map<number, string[]>();

    if (parsed.data.productIds && parsed.data.productIds.length > 0) {
      const uniqueIds = Array.from(new Set(parsed.data.productIds));
      const prodRows = await db
        .select({ id: products.id, title: products.title, sellerId: products.sellerId })
        .from(products)
        .where(and(inArray(products.id, uniqueIds), eq(products.status, 'active')));
      for (const p of prodRows) {
        const list = sellerItemsMap.get(p.sellerId) ?? [];
        list.push(p.title);
        sellerItemsMap.set(p.sellerId, list);
      }
    } else if (req.user?.uid) {
      const user = await upsertUserByUid(req.user.uid, req.user.email ?? '');
      const bag = await listCartForUser(user.id);
      for (const item of bag) {
        const list = sellerItemsMap.get(item.sellerId) ?? [];
        list.push(item.title);
        sellerItemsMap.set(item.sellerId, list);
      }
    }

    const sellerIds = Array.from(sellerItemsMap.keys());
    const sellerRows =
      sellerIds.length > 0
        ? await db.select().from(sellers).where(inArray(sellers.id, sellerIds))
        : [];
    const coverageRowsAll =
      sellerIds.length > 0
        ? await db
            .select()
            .from(sellerCodCoverage)
            .where(inArray(sellerCodCoverage.sellerId, sellerIds))
        : [];

    const coverageBySeller = new Map<number, typeof coverageRowsAll>();
    for (const row of coverageRowsAll) {
      const list = coverageBySeller.get(row.sellerId) ?? [];
      list.push(row);
      coverageBySeller.set(row.sellerId, list);
    }

    const result = evaluateCartCodEligibility({
      shipmentsInput: sellerRows.map((s) => ({
        seller: s,
        coverageRows: coverageBySeller.get(s.id) ?? [],
        itemTitles: sellerItemsMap.get(s.id) ?? [],
      })),
      destination: {
        countryCode: countryCfg.code,
        regionState: parsed.data.regionState,
        city: parsed.data.city,
        postalCode: parsed.data.postalCode,
      },
      marketCodAvailable: countryCfg.codAvailable,
      requestedShippingMethod: parsed.data.shippingMethod,
      isKeyConfigured: isEnvConfigured,
    });

    res.json(result);
  } catch (error) {
    console.error('COD eligibility evaluation failed:', error);
    res.status(500).json({ error: 'Unable to evaluate Cash on Delivery eligibility.' });
  }
});

// Customer submits bank transfer reference (NEVER auto-marks paid!)
app.post('/api/orders/:orderNumber/bank-proof', requireAuth, async (req: AuthRequest, res: Response) => {
  const proofLimit = checkRateLimit(`bank_proof:${req.user!.uid}`, 10, 15 * 60 * 1000);
  if (!proofLimit.allowed) {
    res.setHeader('Retry-After', String(proofLimit.retryAfterSec));
    res.status(429).json({ error: 'Too many transfer reference updates. Please wait a few minutes.' });
    return;
  }
  const orderNumber = String(req.params['orderNumber'] ?? '');
  const reference = String(req.body?.transactionReference ?? '').trim();
  const note = String(req.body?.customerNote ?? '').trim().slice(0, 500);
  if (reference.length < 4) {
    res.status(400).json({ error: 'Please enter a valid bank transaction reference (4+ characters).' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, user.id)))
      .limit(1);
    if (!order || order.paymentMethod !== 'bank_transfer') {
      res.status(404).json({ error: 'Bank transfer order not found.' });
      return;
    }
    await db
      .update(orders)
      .set({ paymentReference: reference, paymentStatus: 'pending_verification' })
      .where(eq(orders.id, order.id));
    await db
      .update(bankTransferRecords)
      .set({
        transactionReference: reference,
        customerNote: note,
        status: 'pending_verification',
      })
      .where(eq(bankTransferRecords.orderId, order.id));
    await recordAuditLog(
      user.id,
      'payment.bank_proof_submitted',
      'order',
      order.orderNumber,
      `Ref submitted: ${reference.slice(0, 48)} (remains pending manual verification; receipt is not proof of payment)`,
    );
    res.json({
      ok: true,
      status: 'pending_verification',
      notice: 'Reference logged for manual reconciliation. Screenshots or submitted references alone are never treated as proof of payment.',
    });
  } catch {
    res.status(500).json({ error: 'Could not record payment reference.' });
  }
});

// Customer Support & Return Requests
const ticketSchema = z.object({
  category: z.enum(['general', 'return', 'refund', 'payment', 'deletion']).default('general'),
  orderNumber: z.string().max(40).optional(),
  subject: z.string().min(4).max(120),
  message: z.string().min(10).max(1500),
});

app.get('/api/support/tickets', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const rows = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.userId, user.id))
      .orderBy(desc(supportTickets.createdAt))
      .limit(30);
    res.json({ tickets: rows.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })) });
  } catch {
    res.status(500).json({ error: 'Could not load support requests.' });
  }
});

app.post('/api/support/tickets', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = ticketSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please include a subject and detailed message.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [created] = await db
      .insert(supportTickets)
      .values({
        userId: user.id,
        category: parsed.data.category,
        orderNumber: parsed.data.orderNumber || null,
        subject: parsed.data.subject,
        message: parsed.data.message,
        status: 'open',
      })
      .returning();
    await recordAuditLog(user.id, 'support.ticket_created', 'ticket', String(created.id), created.subject);
    res.status(201).json({ ticket: { ...created, createdAt: created.createdAt.toISOString() } });
  } catch {
    res.status(500).json({ error: 'Could not submit support request.' });
  }
});

// Seller onboarding & dashboard
const sellerRegisterSchema = z.object({
  storeName: z.string().min(2).max(100),
  description: z.string().min(10).max(800),
  country: z.string().min(2).max(60),
  city: z.string().min(2).max(80),
  returnPolicy: z.string().min(5).max(300).optional(),
  shippingLeadDays: z.number().int().min(1).max(30).optional(),
});

app.post('/api/seller/register', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = sellerRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete all seller onboarding fields.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [existing] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (existing) {
      res.status(409).json({ error: 'A seller account already exists for your profile.' });
      return;
    }
    const baseSlug = slugify(parsed.data.storeName) || 'atelier';
    const slug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;

    const [created] = await db
      .insert(sellers)
      .values({
        userId: user.id,
        storeName: parsed.data.storeName,
        slug,
        description: parsed.data.description,
        country: parsed.data.country,
        city: parsed.data.city,
        returnPolicy: parsed.data.returnPolicy ?? '30-day return window in original packaging.',
        shippingLeadDays: parsed.data.shippingLeadDays ?? 3,
        status: 'pending',
      })
      .returning();

    if (user.role === 'customer') {
      await db.update(users).set({ role: 'seller' }).where(eq(users.id, user.id));
    }

    await recordAuditLog(user.id, 'seller.registered', 'seller', String(created.id), created.storeName);
    res.status(201).json({ seller: created });
  } catch (error) {
    console.error('Seller register failed:', error);
    res.status(500).json({ error: 'Unable to submit seller application.' });
  }
});

app.get('/api/seller/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.json({
        seller: null,
        products: [],
        orderItems: [],
        stats: { revenueCents: 0, orderCount: 0, activeListings: 0, lowStockCount: 0 },
      });
      return;
    }

    const myProducts = await db
      .select()
      .from(products)
      .where(eq(products.sellerId, seller.id))
      .orderBy(desc(products.createdAt));

    const myOrderItems = await db
      .select({
        id: orderItems.id,
        orderId: orderItems.orderId,
        orderNumber: orders.orderNumber,
        orderStatus: orders.status,
        productTitle: orderItems.productTitle,
        variantLabel: orderItems.variantLabel,
        unitPriceCents: orderItems.unitPriceCents,
        quantity: orderItems.quantity,
        fulfillmentStatus: orderItems.fulfillmentStatus,
        shippingCountry: orders.shippingCountry,
        createdAt: orders.createdAt,
      })
      .from(orderItems)
      .innerJoin(orders, eq(orderItems.orderId, orders.id))
      .where(eq(orderItems.sellerId, seller.id))
      .orderBy(desc(orders.createdAt))
      .limit(50);

    const revenueCents = myOrderItems.reduce(
      (sum, row) => sum + (row.orderStatus !== 'cancelled' ? row.unitPriceCents * row.quantity : 0),
      0,
    );
    const lowStockCount = myProducts.filter((p) => p.stock <= 5).length;

    res.json({
      seller,
      products: myProducts,
      orderItems: myOrderItems.map((i) => ({ ...i, createdAt: i.createdAt.toISOString() })),
      stats: {
        revenueCents,
        orderCount: myOrderItems.length,
        activeListings: myProducts.filter((p) => p.status === 'active').length,
        lowStockCount,
      },
    });
  } catch (error) {
    console.error('Seller dashboard failed:', error);
    res.status(500).json({ error: 'Unable to load seller dashboard.' });
  }
});

const sellerCodSettingsSchema = z.object({
  countryCode: z.string().trim().min(2).max(4),
  country: z.string().trim().min(2).max(80).optional(),
  regionState: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().min(2).max(100),
  postalCode: z.string().trim().max(30).optional().default(''),
  codEnabled: z.boolean(),
  codCrossBorderEnabled: z.boolean(),
  codShippingProvider: z.enum(SHIPPING_PROVIDER_IDS as [string, ...string[]]),
});

const sellerCodCoverageCreateSchema = z.object({
  countryCode: z.string().trim().min(2).max(4),
  regionState: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  postalPrefixes: z.array(z.string().trim().max(24)).max(100).optional().default([]),
  shippingProvider: z.enum(SHIPPING_PROVIDER_IDS as [string, ...string[]]).default('local_courier'),
  isActive: z.boolean().optional().default(true),
  notes: z.string().trim().max(240).optional().default(''),
});

const sellerCodCoveragePatchSchema = z.object({
  countryCode: z.string().trim().min(2).max(4).optional(),
  regionState: z.string().trim().max(80).optional(),
  city: z.string().trim().max(100).optional(),
  postalPrefixes: z.array(z.string().trim().max(24)).max(100).optional(),
  shippingProvider: z.enum(SHIPPING_PROVIDER_IDS as [string, ...string[]]).optional(),
  isActive: z.boolean().optional(),
  notes: z.string().trim().max(240).optional(),
});

const sellerCodTestSchema = z.object({
  countryCode: z.string().trim().min(2).max(4),
  regionState: z.string().trim().max(80).optional().default(''),
  city: z.string().trim().max(100).optional().default(''),
  postalCode: z.string().trim().max(30).optional().default(''),
  shippingMethod: z.enum(['standard', 'express']).optional().default('standard'),
});

function formatCoverageRowForApi(row: typeof sellerCodCoverage.$inferSelect) {
  return {
    id: row.id,
    sellerId: row.sellerId,
    countryCode: row.countryCode,
    regionState: row.regionState,
    city: row.city,
    postalPrefixes: parsePostalPrefixesJson(row.postalPrefixesJson),
    postalPrefixesJson: row.postalPrefixesJson,
    shippingProvider: row.shippingProvider,
    isActive: row.isActive,
    notes: row.notes,
    createdAt: row.createdAt.toISOString(),
  };
}

app.get('/api/seller/cod-settings', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Register as a seller before managing COD settings.' });
      return;
    }

    const coverage = await db
      .select()
      .from(sellerCodCoverage)
      .where(eq(sellerCodCoverage.sellerId, seller.id))
      .orderBy(desc(sellerCodCoverage.createdAt));

    res.json({
      seller: {
        id: seller.id,
        storeName: seller.storeName,
        country: seller.country,
        countryCode: seller.countryCode,
        regionState: seller.regionState,
        city: seller.city,
        postalCode: seller.postalCode,
        codEnabled: seller.codEnabled,
        codCrossBorderEnabled: seller.codCrossBorderEnabled,
        codShippingProvider: seller.codShippingProvider,
      },
      coverage: coverage.map(formatCoverageRowForApi),
      shippingProviders: getShippingProviderList(isEnvConfigured),
    });
  } catch (error) {
    console.error('Get seller COD settings failed:', error);
    res.status(500).json({ error: 'Unable to load COD settings.' });
  }
});

app.put('/api/seller/cod-settings', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = sellerCodSettingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide valid origin and COD settings.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Seller profile required.' });
      return;
    }

    const normalizedCode = normalizeCountryCode(parsed.data.countryCode);
    const countryCfg = getCountryConfig(normalizedCode);

    const [updated] = await db
      .update(sellers)
      .set({
        countryCode: countryCfg.code,
        country: parsed.data.country?.trim() || countryCfg.name,
        regionState: parsed.data.regionState,
        city: parsed.data.city,
        postalCode: parsed.data.postalCode,
        codEnabled: parsed.data.codEnabled,
        codCrossBorderEnabled: parsed.data.codCrossBorderEnabled,
        codShippingProvider: parsed.data.codShippingProvider,
      })
      .where(and(eq(sellers.id, seller.id), eq(sellers.userId, user.id)))
      .returning();

    await recordAuditLog(
      user.id,
      'seller.cod_settings_updated',
      'seller',
      String(seller.id),
      `origin=${countryCfg.code}/${parsed.data.city}, cod=${parsed.data.codEnabled}, crossBorder=${parsed.data.codCrossBorderEnabled}, provider=${parsed.data.codShippingProvider}`,
    );

    res.json({
      seller: {
        id: updated.id,
        storeName: updated.storeName,
        country: updated.country,
        countryCode: updated.countryCode,
        regionState: updated.regionState,
        city: updated.city,
        postalCode: updated.postalCode,
        codEnabled: updated.codEnabled,
        codCrossBorderEnabled: updated.codCrossBorderEnabled,
        codShippingProvider: updated.codShippingProvider,
      },
    });
  } catch (error) {
    console.error('Update seller COD settings failed:', error);
    res.status(500).json({ error: 'Unable to update COD settings.' });
  }
});

app.post('/api/seller/cod-coverage', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = sellerCodCoverageCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please complete valid COD coverage area details.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Seller profile required.' });
      return;
    }

    const postalCheck = validatePostalPatterns(parsed.data.postalPrefixes);
    if (!postalCheck.valid) {
      res.status(400).json({
        error: `Invalid postal pattern(s): ${postalCheck.invalidEntries.join(', ')}. Use exact codes (75500), wildcard prefixes (75*), or numeric ranges (74000-75999).`,
      });
      return;
    }

    if (!parsed.data.city.trim() && postalCheck.normalized.length === 0) {
      res.status(400).json({
        error: 'Specify a city or at least one postal code/prefix/range. Whole-country blanket COD rules are not permitted.',
      });
      return;
    }

    const normalizedCode = normalizeCountryCode(parsed.data.countryCode);
    const [created] = await db
      .insert(sellerCodCoverage)
      .values({
        sellerId: seller.id,
        countryCode: normalizedCode,
        regionState: parsed.data.regionState,
        city: parsed.data.city,
        postalPrefixesJson: JSON.stringify(postalCheck.normalized),
        shippingProvider: parsed.data.shippingProvider,
        isActive: parsed.data.isActive,
        notes: parsed.data.notes,
      })
      .returning();

    await recordAuditLog(
      user.id,
      'seller.cod_coverage_created',
      'seller_cod_coverage',
      String(created.id),
      `${normalizedCode}/${parsed.data.city || '*'} via ${parsed.data.shippingProvider}`,
    );

    res.status(201).json({ coverage: formatCoverageRowForApi(created) });
  } catch (error) {
    console.error('Create seller COD coverage failed:', error);
    res.status(500).json({ error: 'Unable to add COD coverage area.' });
  }
});

app.patch('/api/seller/cod-coverage/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid coverage rule ID.' });
    return;
  }
  const parsed = sellerCodCoveragePatchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid coverage update fields.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Seller profile required.' });
      return;
    }

    const [existing] = await db
      .select()
      .from(sellerCodCoverage)
      .where(and(eq(sellerCodCoverage.id, id), eq(sellerCodCoverage.sellerId, seller.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'COD coverage rule not found for your storefront.' });
      return;
    }

    const updates: Partial<typeof sellerCodCoverage.$inferInsert> = {};
    if (parsed.data.countryCode !== undefined) {
      updates.countryCode = normalizeCountryCode(parsed.data.countryCode);
    }
    if (parsed.data.regionState !== undefined) updates.regionState = parsed.data.regionState;
    if (parsed.data.city !== undefined) updates.city = parsed.data.city;
    if (parsed.data.shippingProvider !== undefined) {
      updates.shippingProvider = parsed.data.shippingProvider;
    }
    if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
    if (parsed.data.notes !== undefined) updates.notes = parsed.data.notes;
    if (parsed.data.postalPrefixes !== undefined) {
      const postalCheck = validatePostalPatterns(parsed.data.postalPrefixes);
      if (!postalCheck.valid) {
        res.status(400).json({
          error: `Invalid postal pattern(s): ${postalCheck.invalidEntries.join(', ')}.`,
        });
        return;
      }
      updates.postalPrefixesJson = JSON.stringify(postalCheck.normalized);
    }

    const nextCity = updates.city ?? existing.city;
    const nextPostalJson = updates.postalPrefixesJson ?? existing.postalPrefixesJson;
    if (!nextCity.trim() && parsePostalPrefixesJson(nextPostalJson).length === 0) {
      res.status(400).json({
        error: 'Specify a city or at least one postal code/prefix/range.',
      });
      return;
    }

    const [updated] = await db
      .update(sellerCodCoverage)
      .set(updates)
      .where(and(eq(sellerCodCoverage.id, id), eq(sellerCodCoverage.sellerId, seller.id)))
      .returning();

    res.json({ coverage: formatCoverageRowForApi(updated) });
  } catch (error) {
    console.error('Update seller COD coverage failed:', error);
    res.status(500).json({ error: 'Unable to update COD coverage rule.' });
  }
});

app.delete('/api/seller/cod-coverage/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid coverage rule ID.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Seller profile required.' });
      return;
    }

    const [deleted] = await db
      .delete(sellerCodCoverage)
      .where(and(eq(sellerCodCoverage.id, id), eq(sellerCodCoverage.sellerId, seller.id)))
      .returning({ id: sellerCodCoverage.id });

    if (!deleted) {
      res.status(404).json({ error: 'COD coverage rule not found for your storefront.' });
      return;
    }

    await recordAuditLog(
      user.id,
      'seller.cod_coverage_deleted',
      'seller_cod_coverage',
      String(deleted.id),
      `sellerId=${seller.id}`,
    );

    res.json({ deletedId: deleted.id });
  } catch (error) {
    console.error('Delete seller COD coverage failed:', error);
    res.status(500).json({ error: 'Unable to delete COD coverage rule.' });
  }
});

app.post('/api/seller/cod-test', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = sellerCodTestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid test address fields.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Seller profile required.' });
      return;
    }
    const coverageRows = await db
      .select()
      .from(sellerCodCoverage)
      .where(eq(sellerCodCoverage.sellerId, seller.id));
    const countryCfg = getCountryConfig(parsed.data.countryCode);

    const result = evaluateSellerShipmentCod({
      seller,
      coverageRows,
      destination: {
        countryCode: countryCfg.code,
        regionState: parsed.data.regionState,
        city: parsed.data.city,
        postalCode: parsed.data.postalCode,
      },
      marketCodAvailable: countryCfg.codAvailable,
      requestedShippingMethod: parsed.data.shippingMethod,
      isKeyConfigured: isEnvConfigured,
    });

    res.json({ result });
  } catch (error) {
    console.error('Seller COD test failed:', error);
    res.status(500).json({ error: 'Unable to evaluate test address.' });
  }
});

const createProductSchema = z.object({
  title: z.string().min(3).max(120),
  brand: z.string().min(2).max(80),
  categoryId: z.number().int().positive(),
  description: z.string().min(10).max(1500),
  priceUsd: z.number().positive().max(250000),
  stock: z.number().int().min(0).max(10000),
  originCountry: z.string().min(2).max(60),
  imageUrl: z.string().min(1).max(300).optional(),
  modelType: z.enum(['chronograph', 'headphones', 'chair', 'espresso', 'weekender', 'none']).optional(),
  model3dEnabled: z.boolean().optional(),
  shipsInternationally: z.boolean().optional(),
});

app.post('/api/seller/products', requireAuth, async (req: AuthRequest, res: Response) => {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please fill out all product fields accurately.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Register as a seller before publishing products.' });
      return;
    }

    const baseSlug = slugify(parsed.data.title) || 'object';
    const slug = `${baseSlug}-${Math.floor(100 + Math.random() * 900)}`;
    const defaultImg = '/src/assets/images/hero_vintora_editorial_1798393065613.jpg';
    const rawImage = parsed.data.imageUrl?.trim() || '';
    const safeImageUrl =
      rawImage &&
      (rawImage.startsWith('/src/assets/') ||
        rawImage.startsWith('/assets/') ||
        /^https?:\/\//i.test(rawImage))
        ? rawImage
        : defaultImg;
    const chosenModel = parsed.data.modelType ?? 'none';

    const [created] = await db
      .insert(products)
      .values({
        sellerId: seller.id,
        categoryId: parsed.data.categoryId,
        title: parsed.data.title,
        slug,
        brand: parsed.data.brand,
        description: parsed.data.description,
        priceCents: Math.round(parsed.data.priceUsd * 100),
        stock: parsed.data.stock,
        originCountry: parsed.data.originCountry,
        imageUrl: safeImageUrl,
        specsJson: JSON.stringify({ Origin: parsed.data.originCountry, Studio: seller.storeName }),
        variantsJson: JSON.stringify([{ label: 'Standard Edition' }]),
        modelType: chosenModel,
        model3dEnabled: Boolean(parsed.data.model3dEnabled && chosenModel !== 'none'),
        shipsInternationally: parsed.data.shipsInternationally ?? true,
        featured: false,
        isDemoData: false,
        status: 'active',
      })
      .returning();

    await recordAuditLog(user.id, 'product.created', 'product', String(created.id), created.title);
    res.status(201).json({ product: created });
  } catch (error) {
    console.error('Seller product creation failed:', error);
    res.status(500).json({ error: 'Unable to publish product.' });
  }
});

app.patch('/api/seller/products/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  const id = Number(req.params['id']);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid product ID.' });
    return;
  }
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [seller] = await db.select().from(sellers).where(eq(sellers.userId, user.id)).limit(1);
    if (!seller) {
      res.status(403).json({ error: 'Seller profile required.' });
      return;
    }

    const updates: Partial<typeof products.$inferInsert> = {};
    if (typeof req.body?.stock === 'number' && Number.isInteger(req.body.stock) && req.body.stock >= 0) {
      updates.stock = req.body.stock;
    }
    if (typeof req.body?.priceUsd === 'number' && req.body.priceUsd > 0) {
      updates.priceCents = Math.round(req.body.priceUsd * 100);
    }
    if (typeof req.body?.model3dEnabled === 'boolean') {
      updates.model3dEnabled = req.body.model3dEnabled;
    }
    if (
      typeof req.body?.modelType === 'string' &&
      ['chronograph', 'headphones', 'chair', 'espresso', 'weekender', 'none'].includes(req.body.modelType)
    ) {
      updates.modelType = req.body.modelType;
    }

    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'Provide at least one valid field to update.' });
      return;
    }

    const [updated] = await db
      .update(products)
      .set(updates)
      .where(and(eq(products.id, id), eq(products.sellerId, seller.id)))
      .returning();

    if (!updated) {
      res.status(404).json({ error: 'Product not found in your store.' });
      return;
    }
    res.json({ product: updated });
  } catch (error) {
    console.error('Seller product update failed:', error);
    res.status(500).json({ error: 'Could not update product.' });
  }
});

// Admin endpoints (strict role check)
async function assertAdmin(req: AuthRequest, res: Response) {
  const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator privileges are required to view this console.' });
    return null;
  }
  return user;
}

app.get('/api/admin/config/diagnostics', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await assertAdmin(req, res);
    if (!admin) return;
    res.json(getSafeEnvDiagnostics());
  } catch (error) {
    console.error('Admin config diagnostics failed:', error);
    res.status(500).json({ error: 'Could not read configuration diagnostics.' });
  }
});

app.get('/api/admin/overview', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await assertAdmin(req, res);
    if (!admin) return;

    const [allSellers, allProducts, allOrders, recentLogs, transfers, tickets, allMarkets, allBrands, allPayments, allFresh, allFood] = await Promise.all([
      db.select().from(sellers).orderBy(desc(sellers.createdAt)).limit(50),
      db.select().from(products).orderBy(desc(products.createdAt)).limit(50),
      db.select().from(orders).orderBy(desc(orders.createdAt)).limit(50),
      db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(40),
      db
        .select({
          id: bankTransferRecords.id,
          orderId: bankTransferRecords.orderId,
          orderNumber: orders.orderNumber,
          countryCode: bankTransferRecords.countryCode,
          bankCode: bankTransferRecords.bankCode,
          bankName: bankTransferRecords.bankName,
          amountUsdCents: bankTransferRecords.amountUsdCents,
          displayCurrency: bankTransferRecords.displayCurrency,
          transactionReference: bankTransferRecords.transactionReference,
          customerNote: bankTransferRecords.customerNote,
          status: bankTransferRecords.status,
          adminNote: bankTransferRecords.adminNote,
          createdAt: bankTransferRecords.createdAt,
        })
        .from(bankTransferRecords)
        .innerJoin(orders, eq(bankTransferRecords.orderId, orders.id))
        .orderBy(desc(bankTransferRecords.createdAt))
        .limit(40),
      db.select().from(supportTickets).orderBy(desc(supportTickets.createdAt)).limit(40),
      db.select().from(markets).orderBy(markets.countryCode),
      db.select().from(marketBrands).orderBy(marketBrands.name),
      db.select().from(marketPaymentMethods),
      db.select().from(freshStores),
      db.select().from(foodRestaurants),
    ]);

    const totalGmvCents = allOrders.reduce(
      (sum, o) => sum + (o.status !== 'cancelled' ? o.totalCents : 0),
      0,
    );

    const marketsSummary = allMarkets.map((m) => ({
      ...m,
      brandCount: allBrands.filter((b) => {
        const avail = parseJsonArray(b.availableMarketsJson);
        return b.countryCode === m.countryCode || avail.includes(m.countryCode) || avail.includes('ALL');
      }).length,
      paymentCount: allPayments.filter((p) => p.countryCode === m.countryCode && p.active).length,
      freshStoreCount: allFresh.filter((s) => s.countryCode === m.countryCode).length,
      restaurantCount: allFood.filter((r) => r.countryCode === m.countryCode).length,
      ordersCount: allOrders.filter((o) => o.shippingCountryCode === m.countryCode).length,
    }));

    res.json({
      stats: {
        sellersCount: allSellers.length,
        pendingSellers: allSellers.filter((s) => s.status === 'pending').length,
        productsCount: allProducts.length,
        ordersCount: allOrders.length,
        pendingTransfers: transfers.filter((t) => t.status === 'pending_verification').length,
        gmvCents: totalGmvCents,
      },
      sellers: allSellers,
      products: allProducts,
      orders: allOrders.map((o) => ({ ...o, createdAt: o.createdAt.toISOString() })),
      bankTransfers: transfers.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
      supportTickets: tickets.map((t) => ({ ...t, createdAt: t.createdAt.toISOString() })),
      auditLogs: recentLogs.map((l) => ({ ...l, createdAt: l.createdAt.toISOString() })),
      markets: marketsSummary,
      marketBrands: allBrands.map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        countryCode: b.countryCode,
        availableMarkets: parseJsonArray(b.availableMarketsJson),
        tier: b.tier,
        categoryLabel: b.categoryLabel,
        originCountry: b.originCountry,
        description: b.description,
        verificationStatus: b.verificationStatus,
      })),
    });
  } catch (error) {
    console.error('Admin overview failed:', error);
    res.status(500).json({ error: 'Unable to load platform overview.' });
  }
});

app.patch('/api/admin/bank-transfers/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await assertAdmin(req, res);
    if (!admin) return;
    const id = Number(req.params['id']);
    const status = String(req.body?.status ?? '');
    const adminNote = String(req.body?.adminNote ?? '').slice(0, 400);
    if (!Number.isInteger(id) || !['verified', 'rejected', 'refunded'].includes(status)) {
      res.status(400).json({ error: 'Invalid reconciliation status.' });
      return;
    }
    const [updated] = await db
      .update(bankTransferRecords)
      .set({
        status,
        adminNote,
        verifiedAt: status === 'verified' ? new Date() : null,
      })
      .where(eq(bankTransferRecords.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Transfer record not found.' });
      return;
    }
    await db
      .update(orders)
      .set({
        paymentStatus: status === 'verified' ? 'paid' : status,
        status: status === 'verified' ? 'processing' : 'pending_bank_verification',
      })
      .where(eq(orders.id, updated.orderId));
    await recordAuditLog(
      admin.id,
      'payment.bank_reconciled',
      'bank_transfer',
      String(id),
      `Status: ${status}, note: ${adminNote}`,
    );
    res.json({ transfer: updated });
  } catch (error) {
    console.error('Bank reconciliation failed:', error);
    res.status(500).json({ error: 'Could not update transfer record.' });
  }
});

app.patch('/api/admin/sellers/:id/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await assertAdmin(req, res);
    if (!admin) return;
    const id = Number(req.params['id']);
    const status = String(req.body?.status ?? '');
    if (!Number.isInteger(id) || !['pending', 'verified', 'suspended'].includes(status)) {
      res.status(400).json({ error: 'Invalid status update.' });
      return;
    }
    const [updated] = await db.update(sellers).set({ status }).where(eq(sellers.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Seller not found.' });
      return;
    }
    await recordAuditLog(admin.id, 'seller.status_changed', 'seller', String(id), `New status: ${status}`);
    res.json({ seller: updated });
  } catch (error) {
    console.error('Admin seller update failed:', error);
    res.status(500).json({ error: 'Could not update seller status.' });
  }
});

app.patch('/api/admin/products/:id/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await assertAdmin(req, res);
    if (!admin) return;
    const id = Number(req.params['id']);
    const status = String(req.body?.status ?? '');
    if (!Number.isInteger(id) || !['active', 'draft', 'flagged'].includes(status)) {
      res.status(400).json({ error: 'Invalid product status.' });
      return;
    }
    const [updated] = await db.update(products).set({ status }).where(eq(products.id, id)).returning();
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    await recordAuditLog(admin.id, 'product.status_changed', 'product', String(id), `New status: ${status}`);
    res.json({ product: updated });
  } catch (error) {
    console.error('Admin product update failed:', error);
    res.status(500).json({ error: 'Could not update product status.' });
  }
});

const adminMarketPatchSchema = z.object({
  active: z.boolean().optional(),
  codAvailable: z.boolean().optional(),
  taxRatePercent: z.number().min(0).max(50).optional(),
  shippingStandardUsdCents: z.number().int().min(0).max(50000).optional(),
  shippingExpressUsdCents: z.number().int().min(0).max(100000).optional(),
  freeShippingThresholdCents: z.number().int().min(0).max(500000).optional(),
});

app.patch('/api/admin/markets/:countryCode', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await assertAdmin(req, res);
    if (!admin) return;
    const code = String(req.params['countryCode'] ?? '').toUpperCase();
    const allowedMarkets = parseJsonArray(admin.authorizedMarketsJson);
    if (allowedMarkets.length > 0 && !allowedMarkets.includes('ALL') && !allowedMarkets.includes(code)) {
      res.status(403).json({ error: `Your role is not authorized to modify market ${code}.` });
      return;
    }
    const parsed = adminMarketPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid market configuration values.' });
      return;
    }
    const updates: Partial<typeof markets.$inferInsert> = {};
    if (parsed.data.active !== undefined) updates.active = parsed.data.active;
    if (parsed.data.codAvailable !== undefined) updates.codAvailable = parsed.data.codAvailable;
    if (parsed.data.taxRatePercent !== undefined) updates.taxRatePercent = Math.round(parsed.data.taxRatePercent * 100) / 100;
    if (parsed.data.shippingStandardUsdCents !== undefined) updates.shippingStandardUsdCents = parsed.data.shippingStandardUsdCents;
    if (parsed.data.shippingExpressUsdCents !== undefined) updates.shippingExpressUsdCents = parsed.data.shippingExpressUsdCents;
    if (parsed.data.freeShippingThresholdCents !== undefined) updates.freeShippingThresholdCents = parsed.data.freeShippingThresholdCents;

    const [updated] = await db
      .update(markets)
      .set(updates)
      .where(eq(markets.countryCode, code))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Market not found.' });
      return;
    }
    await recordAuditLog(admin.id, 'market.updated', 'market', code, JSON.stringify(updates));
    res.json({ market: updated });
  } catch (error) {
    console.error('Admin market update failed:', error);
    res.status(500).json({ error: 'Could not update market configuration.' });
  }
});

app.patch('/api/admin/brands/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const admin = await assertAdmin(req, res);
    if (!admin) return;
    const id = Number(req.params['id']);
    const status = String(req.body?.verificationStatus ?? '');
    if (!Number.isInteger(id) || !['verified', 'illustrative_onboarding'].includes(status)) {
      res.status(400).json({ error: 'Invalid brand verification status.' });
      return;
    }
    const [updated] = await db
      .update(marketBrands)
      .set({ verificationStatus: status })
      .where(eq(marketBrands.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Brand not found.' });
      return;
    }
    await recordAuditLog(admin.id, 'brand.verification_changed', 'market_brand', String(id), `Status: ${status}`);
    res.json({ brand: updated });
  } catch (error) {
    console.error('Admin brand update failed:', error);
    res.status(500).json({ error: 'Could not update brand status.' });
  }
});

// Verified streaming project archive downloads (strict allowlist + path confinement, zero RAM buffering)
const PROJECT_ZIP_FILENAME = 'VINTORA_COMPLETE_PROJECT.zip';
const UPDATED_PROJECT_ZIP_FILENAME = 'VINTORA_COMPLETE_UPDATED_PROJECT.zip';
const ALLOWED_ZIP_FILES = new Map<string, string>([
  [PROJECT_ZIP_FILENAME, PROJECT_ZIP_FILENAME],
  [UPDATED_PROJECT_ZIP_FILENAME, UPDATED_PROJECT_ZIP_FILENAME],
]);

const createProjectZipHandler = (defaultFilename: string) => async (req: Request, res: Response) => {
  const requestedQuery = typeof req.query.file === 'string' ? req.query.file.toLowerCase() : '';
  const requestedName =
    requestedQuery === 'updated'
      ? UPDATED_PROJECT_ZIP_FILENAME
      : requestedQuery === 'base'
        ? PROJECT_ZIP_FILENAME
        : defaultFilename;
  const safeFilename = ALLOWED_ZIP_FILES.get(requestedName);
  if (!safeFilename) {
    res.status(400).json({ error: 'Invalid archive requested.' });
    return;
  }

  const downloadsDir = path.resolve(__dirname, 'public', 'downloads');
  const resolvedPath = path.resolve(downloadsDir, safeFilename);

  if (!resolvedPath.startsWith(downloadsDir + path.sep)) {
    res.status(400).json({ error: 'Invalid download path.' });
    return;
  }

  try {
    await fs.promises.access(resolvedPath, fs.constants.R_OK);
    const stat = await fs.promises.stat(resolvedPath);
    if (!stat.isFile() || stat.size === 0) {
      res.status(404).json({ error: 'Project archive is unavailable or empty.' });
      return;
    }

    res.status(200);
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Accept-Ranges', 'none');

    if (req.method === 'HEAD') {
      res.end();
      return;
    }

    const stream = fs.createReadStream(resolvedPath);
    const cleanup = () => {
      if (!stream.destroyed) stream.destroy();
    };
    req.on('aborted', cleanup);
    res.on('close', () => {
      if (!res.writableEnded) cleanup();
    });
    stream.on('error', (err) => {
      console.error('[VINTORA DOWNLOAD] Stream read error:', err.message);
      cleanup();
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream project archive.' });
      } else {
        res.end();
      }
    });
    stream.pipe(res);
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    if (code === 'ENOENT') {
      res.status(404).json({
        error: 'Project archive not found. Run scripts/build-project-zip.py to generate it.',
      });
      return;
    }
    console.error('[VINTORA DOWNLOAD] Access error:', err instanceof Error ? err.message : err);
    res.status(500).json({ error: 'Unable to read project archive on this server.' });
  }
};

const handleProjectZipDownload = createProjectZipHandler(PROJECT_ZIP_FILENAME);
const handleUpdatedProjectZipDownload = createProjectZipHandler(UPDATED_PROJECT_ZIP_FILENAME);

app.get('/downloads/VINTORA_COMPLETE_PROJECT.zip', handleProjectZipDownload);
app.head('/downloads/VINTORA_COMPLETE_PROJECT.zip', handleProjectZipDownload);
app.get('/downloads/VINTORA_COMPLETE_UPDATED_PROJECT.zip', handleUpdatedProjectZipDownload);
app.head('/downloads/VINTORA_COMPLETE_UPDATED_PROJECT.zip', handleUpdatedProjectZipDownload);
app.get('/api/project/download', handleUpdatedProjectZipDownload);
app.head('/api/project/download', handleUpdatedProjectZipDownload);

// Return clean JSON 404 & error responses for unknown or failing /api/* requests
// so API clients never receive SPA index.html or raw stack traces.
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (!/^\/api(?:\/|\?|$)/.test(req.originalUrl)) {
    next(err);
    return;
  }
  console.error('Unhandled API error:', err);
  if (res.headersSent) {
    next(err);
    return;
  }
  const status =
    typeof err === 'object' && err !== null && 'status' in err && typeof (err as { status?: unknown }).status === 'number'
      ? (err as { status: number }).status
      : 500;
  const message = status >= 400 && status < 500
    ? 'Invalid request payload.'
    : 'Internal server error. Please try again.';
  res.status(status).json({ error: message });
});

async function startServer() {
  logStartupEnvSummary();

  try {
    await ensureGlobalMarketsSeeded();
    await ensureSuperAppSeeded();
    console.log('Global markets & Fresh/Food super app directories seeded/verified.');
  } catch (err) {
    console.error('Warning: global markets seed check failed:', err);
  }

  const portArgIdx = process.argv.indexOf('--port');
  const cliPort =
    portArgIdx !== -1 && process.argv[portArgIdx + 1]
      ? Number(process.argv[portArgIdx + 1])
      : NaN;
  const PORT = Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : getCoreEnv().port;

  const httpServer = http.createServer(app);
  if (getCoreEnv().nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env['DISABLE_HMR'] === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        // Vite 8 requires server.ws.server (not only hmr.server) in middlewareMode;
        // otherwise /@vite/client defaults to hmrPort 24678 and throws an unhandled rejection.
        // Keeping ws attached while honoring hmr: false prevents both port-24678 errors
        // and unwanted HMR reloads when DISABLE_HMR=true.
        hmr: disableHmr ? false : true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Align keep-alive & request timeouts with managed HTTPS reverse proxies (Cloud Run, Render, Railway)
  httpServer.keepAliveTimeout = 65_000;
  httpServer.headersTimeout = 66_000;
  httpServer.requestTimeout = 30_000;

  const gracefulShutdown = (signal: string, exitCode = 0) => {
    if (isShuttingDown) return;
    isShuttingDown = true;
    console.log(`[VINTORA] Received ${signal}. Starting graceful shutdown...`);

    const forceTimer = setTimeout(() => {
      console.error('[VINTORA] Graceful shutdown timed out after 10s; forcing exit.');
      process.exit(exitCode || 1);
    }, 10_000);
    forceTimer.unref();

    httpServer.close(async () => {
      try {
        await closePool();
        console.log('[VINTORA] HTTP server and database pool closed cleanly.');
      } catch (err) {
        console.error('[VINTORA] Error while closing database pool:', err);
      } finally {
        clearTimeout(forceTimer);
        process.exit(exitCode);
      }
    });
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM', 0));
  process.on('SIGINT', () => gracefulShutdown('SIGINT', 0));
  process.on('unhandledRejection', (reason) => {
    runtimeMetrics.unhandledRejections += 1;
    console.error('[VINTORA] Unhandled promise rejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('[VINTORA] Fatal uncaught exception:', err);
    gracefulShutdown('uncaughtException', 1);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`VINTORA server running on http://0.0.0.0:${PORT} (env=${getCoreEnv().runtimeEnv})`);
  });
}

// Start persistent HTTP server only outside serverless runtimes (e.g. Vercel Functions)
const isDirectRun = (() => {
  if (getCoreEnv().isVercel) return false;
  if (!process.argv[1]) return false;
  return path.resolve(process.argv[1]) === path.resolve(__filename);
})();

if (isDirectRun) {
  startServer().catch((err) => {
    console.error('Failed to start VINTORA server:', err);
    process.exit(1);
  });
}

export default app;
