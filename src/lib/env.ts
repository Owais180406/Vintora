import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { z } from 'zod';

/**
 * Centralized server-side environment loader & validator for VINTORA.
 *
 * Security & reliability guarantees:
 * - Loads local `.env` only when present on disk (hosted platforms inject secrets directly).
 * - Never exposes raw secret values in diagnostics, API responses, or logs.
 * - Never treats placeholder strings (e.g., `MY_GEMINI_API_KEY`, `change_me`) as configured.
 * - Missing optional integration keys (payments, shipping, email) never crash unrelated features.
 * - Preserves all existing variable names used across VINTORA and `.env.example`.
 */

let envLoaded = false;

export function loadLocalEnvOnce(): void {
  if (envLoaded) return;
  envLoaded = true;
  if (typeof process === 'undefined' || !process.cwd) return;
  const candidateFiles = ['.env'];
  for (const file of candidateFiles) {
    const fullPath = path.resolve(process.cwd(), file);
    if (fs.existsSync(fullPath)) {
      dotenv.config({ path: fullPath, quiet: true, override: false });
    }
  }
}

loadLocalEnvOnce();

const PLACEHOLDER_PATTERNS: RegExp[] = [
  /^MY_[A-Z0-9_]+$/i,
  /^CHANGE_?ME$/i,
  /^YOUR_[A-Z0-9_]+$/i,
  /^REPLACE_?ME$/i,
  /^TODO/i,
  /^EXAMPLE/i,
  /^<[^>]+>$/,
  /^\/app\/cloudsql\/PROJECT:REGION:INSTANCE$/i,
  /^sk_test_\.\.\.$/i,
  /^pk_test_\.\.\.$/i,
];

export function isPlaceholderValue(value: string | undefined | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  return PLACEHOLDER_PATTERNS.some((re) => re.test(trimmed));
}

export function getCleanEnv(name: string): string {
  const raw = process.env[name];
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || isPlaceholderValue(trimmed)) return '';
  return trimmed;
}

export function getRawEnv(name: string): string {
  const raw = process.env[name];
  return typeof raw === 'string' ? raw.trim() : '';
}

export function isEnvConfigured(name: string): boolean {
  return getCleanEnv(name).length > 0;
}

function parseBoundedInt(
  raw: string | undefined,
  fallback: number,
  min: number,
  max: number,
): { value: number; valid: boolean; warning?: string } {
  if (!raw || raw.trim() === '') return { value: fallback, valid: true };
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return { value: fallback, valid: false, warning: `Invalid integer "${raw}"; using default ${fallback}.` };
  }
  const rounded = Math.floor(n);
  if (rounded < min || rounded > max) {
    const clamped = Math.min(max, Math.max(min, rounded));
    return {
      value: clamped,
      valid: false,
      warning: `Value ${rounded} outside recommended range [${min}, ${max}]; clamped to ${clamped}.`,
    };
  }
  return { value: rounded, valid: true };
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isLocalhostUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '[::1]'
    );
  } catch {
    return false;
  }
}

export function isValidEmailAddress(raw: string): boolean {
  // Accept both "addr@domain.com" and "Display Name <addr@domain.com>"
  const angleMatch = raw.match(/<([^<>]+)>/);
  const email = (angleMatch ? angleMatch[1] : raw)?.trim() ?? '';
  return z.string().email().safeParse(email).success;
}

export type RuntimeEnvironment = 'production' | 'preview' | 'development' | 'test';

export function resolveRuntimeEnvironment(): RuntimeEnvironment {
  const vercelEnv = getCleanEnv('VERCEL_ENV').toLowerCase();
  if (vercelEnv === 'production') return 'production';
  if (vercelEnv === 'preview') return 'preview';
  if (vercelEnv === 'development') return 'development';

  const nodeEnv = getCleanEnv('NODE_ENV').toLowerCase();
  if (nodeEnv === 'production') return 'production';
  if (nodeEnv === 'test') return 'test';
  return 'development';
}

export interface CoreEnvConfig {
  nodeEnv: string;
  runtimeEnv: RuntimeEnvironment;
  port: number;
  appUrl: string;
  viteApiBaseUrl: string;
  allowedOriginsRaw: string;
  allowedOrigins: Set<string>;
  geminiApiKeyConfigured: boolean;
  isVercel: boolean;
}

export interface DatabaseEnvConfig {
  host: string;
  dbName: string;
  user: string;
  password: string;
  adminUser: string;
  adminPassword: string;
  port: number | undefined;
  isUnixSocket: boolean;
  socketPathExists: boolean | null;
  ssl: boolean | { rejectUnauthorized: boolean };
  sslMode: 'disabled_unix_socket' | 'disabled' | 'require_no_verify' | 'verify';
  poolMax: number;
  connectTimeoutMs: number;
  idleTimeoutMs: number;
  statementTimeoutMs: number;
}

export interface ProviderDiagnostic {
  id: string;
  name: string;
  category: 'card' | 'wallet' | 'local' | 'bnpl' | 'crypto' | 'shipping' | 'email' | 'ai';
  configured: boolean;
  partial: boolean;
  requiredVars: string[];
  recommendedVars: string[];
  missingRequired: string[];
  missingRecommended: string[];
  placeholderVars: string[];
  environment?: 'TEST' | 'PRODUCTION';
  note?: string;
}

export interface EnvValidationIssue {
  severity: 'error' | 'warning';
  scope: 'core' | 'database' | 'payment' | 'shipping' | 'email' | 'security';
  variable: string;
  message: string;
}

export function getAllowedOriginsSet(): Set<string> {
  const raw = getCleanEnv('ALLOWED_ORIGINS');
  const origins = new Set<string>();
  const addOrigin = (entry: string) => {
    const trimmed = entry.trim().replace(/\/+$/, '');
    if (!trimmed || trimmed === '*') return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        origins.add(parsed.origin.toLowerCase());
      }
    } catch {
      // Malformed origin entries are flagged by validateEnvironment()
    }
  };

  for (const entry of raw.split(',')) {
    addOrigin(entry);
  }
  const appUrl = getCleanEnv('APP_URL');
  if (appUrl && isValidHttpUrl(appUrl)) {
    addOrigin(appUrl);
  }
  // Automatically trust exact Vercel deployment origins when hosted on Vercel
  const vercelUrl = getCleanEnv('VERCEL_URL');
  if (vercelUrl) {
    addOrigin(vercelUrl.startsWith('http') ? vercelUrl : `https://${vercelUrl}`);
  }
  const vercelProdUrl = getCleanEnv('VERCEL_PROJECT_PRODUCTION_URL');
  if (vercelProdUrl) {
    addOrigin(vercelProdUrl.startsWith('http') ? vercelProdUrl : `https://${vercelProdUrl}`);
  }
  return origins;
}

export function getCoreEnv(): CoreEnvConfig {
  const runtimeEnv = resolveRuntimeEnvironment();
  const portParsed = parseBoundedInt(process.env['PORT'], 3000, 1, 65535);
  return {
    nodeEnv: getCleanEnv('NODE_ENV') || 'development',
    runtimeEnv,
    port: portParsed.value,
    appUrl: getCleanEnv('APP_URL').replace(/\/+$/, ''),
    viteApiBaseUrl: getCleanEnv('VITE_API_BASE_URL').replace(/\/+$/, ''),
    allowedOriginsRaw: getCleanEnv('ALLOWED_ORIGINS'),
    allowedOrigins: getAllowedOriginsSet(),
    geminiApiKeyConfigured: isEnvConfigured('GEMINI_API_KEY'),
    isVercel: getCleanEnv('VERCEL') === '1' || Boolean(getCleanEnv('VERCEL_ENV')),
  };
}

export function getDatabaseEnv(): DatabaseEnvConfig {
  const host = getCleanEnv('SQL_HOST');
  const isUnixSocket = host.startsWith('/');
  const socketPathExists = isUnixSocket ? fs.existsSync(host) : null;

  const rawPort = getCleanEnv('SQL_PORT') || getCleanEnv('PG_PORT');
  const port = !isUnixSocket && rawPort ? parseBoundedInt(rawPort, 5432, 1, 65535).value : undefined;

  const sslSetting = getCleanEnv('PG_SSL').toLowerCase();
  let ssl: boolean | { rejectUnauthorized: boolean } = false;
  let sslMode: DatabaseEnvConfig['sslMode'] = 'disabled';

  if (isUnixSocket) {
    ssl = false;
    sslMode = 'disabled_unix_socket';
  } else if (sslSetting === 'verify' || sslSetting === 'verify-full') {
    ssl = true;
    sslMode = 'verify';
  } else if (sslSetting === 'true' || sslSetting === '1' || sslSetting === 'require') {
    ssl = { rejectUnauthorized: false };
    sslMode = 'require_no_verify';
  } else {
    ssl = false;
    sslMode = 'disabled';
  }

  return {
    host,
    dbName: getCleanEnv('SQL_DB_NAME'),
    user: getCleanEnv('SQL_USER'),
    password: getCleanEnv('SQL_PASSWORD'),
    adminUser: getCleanEnv('SQL_ADMIN_USER'),
    adminPassword: getCleanEnv('SQL_ADMIN_PASSWORD'),
    port,
    isUnixSocket,
    socketPathExists,
    ssl,
    sslMode,
    poolMax: parseBoundedInt(process.env['PG_POOL_MAX'], 10, 2, 50).value,
    connectTimeoutMs: parseBoundedInt(process.env['PG_CONNECT_TIMEOUT_MS'], 15000, 2000, 60000).value,
    idleTimeoutMs: parseBoundedInt(process.env['PG_IDLE_TIMEOUT_MS'], 30000, 5000, 300000).value,
    statementTimeoutMs: parseBoundedInt(process.env['PG_STATEMENT_TIMEOUT_MS'], 15000, 1000, 120000).value,
  };
}

function evaluateProvider(params: {
  id: string;
  name: string;
  category: ProviderDiagnostic['category'];
  requiredVars: string[];
  recommendedVars?: string[];
  environment?: 'TEST' | 'PRODUCTION';
  extraConfiguredCheck?: (baseConfigured: boolean) => { configured: boolean; note?: string };
  note?: string;
}): ProviderDiagnostic {
  const recommendedVars = params.recommendedVars ?? [];
  const placeholderVars = [...params.requiredVars, ...recommendedVars].filter((k) =>
    isPlaceholderValue(getRawEnv(k)),
  );
  const missingRequired = params.requiredVars.filter((k) => !isEnvConfigured(k));
  const missingRecommended = recommendedVars.filter((k) => !isEnvConfigured(k));
  const baseConfigured = missingRequired.length === 0;
  const anyPresent = params.requiredVars.some((k) => isEnvConfigured(k));
  const extra = params.extraConfiguredCheck?.(baseConfigured);
  const configured = extra ? extra.configured : baseConfigured;

  return {
    id: params.id,
    name: params.name,
    category: params.category,
    configured,
    partial: !configured && anyPresent,
    requiredVars: params.requiredVars,
    recommendedVars,
    missingRequired,
    missingRecommended,
    placeholderVars,
    ...(params.environment ? { environment: params.environment } : {}),
    ...(extra?.note || params.note ? { note: extra?.note ?? params.note } : {}),
  };
}

export function getPaymentProviderDiagnostics(): ProviderDiagnostic[] {
  const stripeReady = isEnvConfigured('STRIPE_SECRET_KEY');
  const checkoutReady = isEnvConfigured('CHECKOUT_SECRET_KEY');
  const adyenReady = isEnvConfigured('ADYEN_API_KEY');
  const cardProcessorReady = stripeReady || checkoutReady || adyenReady;

  const googlePayEnv: 'TEST' | 'PRODUCTION' =
    getCleanEnv('GOOGLE_PAY_ENVIRONMENT').toUpperCase() === 'PRODUCTION' ? 'PRODUCTION' : 'TEST';
  const googlePayGateway = getCleanEnv('GOOGLE_PAY_GATEWAY') || (stripeReady ? 'stripe' : '');

  return [
    evaluateProvider({
      id: 'stripe',
      name: 'Stripe',
      category: 'card',
      requiredVars: ['STRIPE_SECRET_KEY'],
      recommendedVars: ['STRIPE_WEBHOOK_SECRET'],
    }),
    evaluateProvider({
      id: 'paypal',
      name: 'PayPal',
      category: 'card',
      requiredVars: ['PAYPAL_CLIENT_ID', 'PAYPAL_CLIENT_SECRET'],
    }),
    evaluateProvider({
      id: 'razorpay',
      name: 'Razorpay',
      category: 'card',
      requiredVars: ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'],
    }),
    evaluateProvider({
      id: 'jazzcash',
      name: 'JazzCash',
      category: 'local',
      requiredVars: ['JAZZCASH_MERCHANT_ID'],
      note: 'Requires merchant agreement for live callback verification.',
    }),
    evaluateProvider({
      id: 'easypaisa',
      name: 'Easypaisa',
      category: 'local',
      requiredVars: ['EASYPAISA_STORE_ID'],
      note: 'Requires store activation for live callback verification.',
    }),
    evaluateProvider({
      id: 'checkout_com',
      name: 'Checkout.com',
      category: 'card',
      requiredVars: ['CHECKOUT_SECRET_KEY'],
      recommendedVars: ['PAYMENT_WEBHOOK_SECRET'],
    }),
    evaluateProvider({
      id: 'adyen',
      name: 'Adyen',
      category: 'card',
      requiredVars: ['ADYEN_API_KEY'],
      recommendedVars: ['PAYMENT_WEBHOOK_SECRET'],
    }),
    evaluateProvider({
      id: 'google_pay',
      name: 'Google Pay',
      category: 'wallet',
      requiredVars: ['GOOGLE_PAY_MERCHANT_ID'],
      recommendedVars: ['GOOGLE_PAY_GATEWAY', 'GOOGLE_PAY_GATEWAY_MERCHANT_ID', 'GOOGLE_PAY_MERCHANT_NAME'],
      environment: googlePayEnv,
      extraConfiguredCheck: (baseOk) => {
        const ok = baseOk && Boolean(googlePayGateway) && cardProcessorReady;
        if (baseOk && !cardProcessorReady) {
          return {
            configured: false,
            note: 'Requires a backing card processor (Stripe, Checkout.com, or Adyen).',
          };
        }
        if (baseOk && !googlePayGateway) {
          return {
            configured: false,
            note: 'Set GOOGLE_PAY_GATEWAY or configure STRIPE_SECRET_KEY.',
          };
        }
        return { configured: ok };
      },
    }),
    evaluateProvider({
      id: 'apple_pay',
      name: 'Apple Pay',
      category: 'wallet',
      requiredVars: [
        'APPLE_PAY_MERCHANT_ID',
        'APPLE_PAY_MERCHANT_CERT_PEM',
        'APPLE_PAY_MERCHANT_KEY_PEM',
        'APPLE_PAY_DOMAIN_ASSOCIATION',
      ],
      recommendedVars: ['APPLE_PAY_DISPLAY_NAME'],
      extraConfiguredCheck: (baseOk) => {
        if (baseOk && !cardProcessorReady) {
          return {
            configured: false,
            note: 'Requires a backing card processor (Stripe, Checkout.com, or Adyen).',
          };
        }
        return { configured: baseOk && cardProcessorReady };
      },
    }),
    evaluateProvider({
      id: 'coinbase_commerce',
      name: 'Coinbase Commerce',
      category: 'crypto',
      requiredVars: ['COINBASE_COMMERCE_API_KEY'],
      recommendedVars: ['COINBASE_COMMERCE_WEBHOOK_SECRET'],
    }),
    evaluateProvider({
      id: 'nowpayments',
      name: 'NOWPayments',
      category: 'crypto',
      requiredVars: ['NOWPAYMENTS_API_KEY'],
      recommendedVars: ['NOWPAYMENTS_IPN_SECRET'],
    }),
    evaluateProvider({
      id: 'bitpay',
      name: 'BitPay',
      category: 'crypto',
      requiredVars: ['BITPAY_API_TOKEN'],
      recommendedVars: ['BITPAY_WEBHOOK_SECRET'],
      note: 'BitPay live webhook signature handler is not yet implemented.',
    }),
  ];
}

export function getShippingDiagnostics(): ProviderDiagnostic[] {
  return [
    evaluateProvider({
      id: 'dhl',
      name: 'DHL Express',
      category: 'shipping',
      requiredVars: ['DHL_API_KEY'],
      note: 'Reserved carrier key; live DHL rate/tracking API handler is not yet wired.',
    }),
    evaluateProvider({
      id: 'tcs',
      name: 'TCS Courier',
      category: 'shipping',
      requiredVars: ['TCS_API_KEY'],
      note: 'Reserved carrier key; live TCS booking/tracking API handler is not yet wired.',
    }),
  ];
}

export function getEmailDiagnostics(): ProviderDiagnostic {
  const diag = evaluateProvider({
    id: 'resend',
    name: 'Resend Transactional Email',
    category: 'email',
    requiredVars: ['RESEND_API_KEY', 'EMAIL_FROM'],
  });
  const from = getCleanEnv('EMAIL_FROM');
  if (from && !isValidEmailAddress(from)) {
    return {
      ...diag,
      configured: false,
      partial: true,
      note: 'EMAIL_FROM is not a valid email address format.',
    };
  }
  return diag;
}

export function getGeminiDiagnostics(): ProviderDiagnostic {
  return evaluateProvider({
    id: 'gemini',
    name: 'Gemini AI',
    category: 'ai',
    requiredVars: ['GEMINI_API_KEY'],
  });
}

export function validateEnvironment(): {
  ok: boolean;
  issues: EnvValidationIssue[];
} {
  const issues: EnvValidationIssue[] = [];
  const core = getCoreEnv();
  const dbEnv = getDatabaseEnv();

  // Core URL checks
  if (!core.appUrl) {
    issues.push({
      severity: 'warning',
      scope: 'core',
      variable: 'APP_URL',
      message: isPlaceholderValue(getRawEnv('APP_URL'))
        ? 'APP_URL is still set to a placeholder value.'
        : 'APP_URL is not set; falling back to request host headers for links.',
    });
  } else if (!isValidHttpUrl(core.appUrl)) {
    issues.push({
      severity: 'error',
      scope: 'core',
      variable: 'APP_URL',
      message: 'APP_URL must be a valid http:// or https:// URL.',
    });
  } else if (core.runtimeEnv === 'production' && core.appUrl.startsWith('http://') && !isLocalhostUrl(core.appUrl)) {
    issues.push({
      severity: 'warning',
      scope: 'security',
      variable: 'APP_URL',
      message: 'APP_URL uses insecure HTTP in production; HTTPS is strongly recommended.',
    });
  }

  if (core.viteApiBaseUrl) {
    if (!isValidHttpUrl(core.viteApiBaseUrl)) {
      issues.push({
        severity: 'error',
        scope: 'core',
        variable: 'VITE_API_BASE_URL',
        message: 'VITE_API_BASE_URL must be a valid http:// or https:// URL (or empty for same-origin hosting).',
      });
    } else if (
      core.runtimeEnv === 'production' &&
      core.viteApiBaseUrl.startsWith('http://') &&
      !isLocalhostUrl(core.viteApiBaseUrl)
    ) {
      issues.push({
        severity: 'warning',
        scope: 'security',
        variable: 'VITE_API_BASE_URL',
        message: 'VITE_API_BASE_URL uses insecure HTTP in production; HTTPS is required.',
      });
    }
  }

  if (core.allowedOriginsRaw) {
    for (const entry of core.allowedOriginsRaw.split(',')) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      if (trimmed === '*') {
        issues.push({
          severity: 'warning',
          scope: 'security',
          variable: 'ALLOWED_ORIGINS',
          message: 'Wildcard "*" in ALLOWED_ORIGINS is ignored for credentialed CORS security.',
        });
      } else if (!isValidHttpUrl(trimmed)) {
        issues.push({
          severity: 'error',
          scope: 'core',
          variable: 'ALLOWED_ORIGINS',
          message: `Invalid origin entry "${trimmed}" in ALLOWED_ORIGINS.`,
        });
      }
    }
  }

  // Gemini check (required for AI features, optional for core storefront)
  if (!core.geminiApiKeyConfigured) {
    issues.push({
      severity: 'warning',
      scope: 'core',
      variable: 'GEMINI_API_KEY',
      message: isPlaceholderValue(getRawEnv('GEMINI_API_KEY'))
        ? 'GEMINI_API_KEY is still a placeholder; AI features will remain unavailable.'
        : 'GEMINI_API_KEY is not configured; AI features will return a clean unavailable message.',
    });
  }

  // Database required variables
  for (const key of ['SQL_HOST', 'SQL_DB_NAME', 'SQL_USER', 'SQL_PASSWORD'] as const) {
    if (!isEnvConfigured(key)) {
      issues.push({
        severity: 'error',
        scope: 'database',
        variable: key,
        message: isPlaceholderValue(getRawEnv(key))
          ? `${key} is still set to a placeholder value.`
          : `${key} is required for PostgreSQL connectivity.`,
      });
    }
  }

  if (dbEnv.isUnixSocket && dbEnv.socketPathExists === false) {
    issues.push({
      severity: 'error',
      scope: 'database',
      variable: 'SQL_HOST',
      message:
        'Configured Unix socket SQL_HOST does not exist in this runtime. Use a TCP hostname for external hosts (e.g. Render, Railway, Neon, Supabase) or mount the Cloud SQL socket.',
    });
  }

  for (const [key, fallback, min, max] of [
    ['PG_POOL_MAX', 10, 2, 50],
    ['PG_CONNECT_TIMEOUT_MS', 15000, 2000, 60000],
    ['PG_IDLE_TIMEOUT_MS', 30000, 5000, 300000],
    ['PG_STATEMENT_TIMEOUT_MS', 15000, 1000, 120000],
  ] as const) {
    const check = parseBoundedInt(process.env[key], fallback, min, max);
    if (!check.valid && check.warning) {
      issues.push({
        severity: 'warning',
        scope: 'database',
        variable: key,
        message: check.warning,
      });
    }
  }

  // Warn on partial payment/email configurations (never fatal)
  for (const p of getPaymentProviderDiagnostics()) {
    if (p.partial) {
      issues.push({
        severity: 'warning',
        scope: 'payment',
        variable: p.missingRequired.join(', ') || p.id,
        message: `${p.name} is partially configured; missing: ${p.missingRequired.join(', ')}.`,
      });
    }
    if (p.placeholderVars.length > 0) {
      issues.push({
        severity: 'warning',
        scope: 'payment',
        variable: p.placeholderVars.join(', '),
        message: `${p.name} has placeholder values that were ignored: ${p.placeholderVars.join(', ')}.`,
      });
    }
  }

  const emailDiag = getEmailDiagnostics();
  if (emailDiag.partial) {
    issues.push({
      severity: 'warning',
      scope: 'email',
      variable: emailDiag.missingRequired.join(', ') || 'EMAIL_FROM',
      message: emailDiag.note ?? `Email delivery is partially configured; missing: ${emailDiag.missingRequired.join(', ')}.`,
    });
  }

  // Ensure no private keys leaked into VITE_ namespace
  for (const key of Object.keys(process.env)) {
    if (
      key.startsWith('VITE_') &&
      /(SECRET|PASSWORD|PRIVATE|ADMIN_TOKEN|SERVICE_ACCOUNT|API_TOKEN|STRIPE_KEY|RESEND_API|GEMINI_API|DB_PASS)/i.test(key)
    ) {
      issues.push({
        severity: 'error',
        scope: 'security',
        variable: key,
        message: 'Private credential name detected under VITE_ prefix. Move it to a server-only environment variable.',
      });
    }
  }

  return {
    ok: !issues.some((i) => i.severity === 'error'),
    issues,
  };
}

/**
 * Safe, secret-free diagnostic summary for server logs and admin-only diagnostics API.
 * NEVER includes secret values, passwords, tokens, or raw host credentials.
 */
export function getSafeEnvDiagnostics() {
  const core = getCoreEnv();
  const dbEnv = getDatabaseEnv();
  const payments = getPaymentProviderDiagnostics();
  const shipping = getShippingDiagnostics();
  const email = getEmailDiagnostics();
  const gemini = getGeminiDiagnostics();
  const validation = validateEnvironment();

  return {
    environment: core.runtimeEnv,
    nodeEnv: core.nodeEnv,
    hostingMode: core.isVercel ? 'vercel_serverless' : 'persistent_node_server',
    port: core.port,
    core: {
      appUrlConfigured: Boolean(core.appUrl),
      appUrlOrigin: core.appUrl && isValidHttpUrl(core.appUrl) ? new URL(core.appUrl).origin : null,
      viteApiBaseUrlConfigured: Boolean(core.viteApiBaseUrl),
      allowedOriginsCount: core.allowedOrigins.size,
      geminiConfigured: gemini.configured,
    },
    database: {
      hostConfigured: Boolean(dbEnv.host),
      connectionMode: dbEnv.host ? (dbEnv.isUnixSocket ? 'unix_socket' : 'tcp') : 'unconfigured',
      socketExists: dbEnv.socketPathExists,
      dbNameConfigured: Boolean(dbEnv.dbName),
      userConfigured: Boolean(dbEnv.user),
      passwordConfigured: Boolean(dbEnv.password),
      adminUserConfigured: Boolean(dbEnv.adminUser),
      adminPasswordConfigured: Boolean(dbEnv.adminPassword),
      sslMode: dbEnv.sslMode,
      pool: {
        max: dbEnv.poolMax,
        connectTimeoutMs: dbEnv.connectTimeoutMs,
        idleTimeoutMs: dbEnv.idleTimeoutMs,
        statementTimeoutMs: dbEnv.statementTimeoutMs,
      },
    },
    ai: gemini,
    payments: {
      configuredCount: payments.filter((p) => p.configured).length,
      totalProviders: payments.length,
      providers: payments,
    },
    shipping: {
      configuredCount: shipping.filter((s) => s.configured).length,
      totalProviders: shipping.length,
      providers: shipping,
    },
    email,
    integrations: {
      firebaseAdminConfigured: Boolean(
        getCleanEnv('FIREBASE_SERVICE_ACCOUNT_KEY') ||
          getCleanEnv('GOOGLE_APPLICATION_CREDENTIALS') ||
          getCleanEnv('VITE_FIREBASE_PROJECT_ID'),
      ),
      googleMapsServerConfigured: isEnvConfigured('GOOGLE_MAPS_SERVER_KEY'),
      googleMapsClientConfigured: isEnvConfigured('VITE_GOOGLE_MAPS_API_KEY'),
      cardIssuingConfigured: Boolean(
        isEnvConfigured('STRIPE_ISSUING_SECRET_KEY') ||
          (isEnvConfigured('STRIPE_SECRET_KEY') &&
            getCleanEnv('STRIPE_ISSUING_ENABLED').toLowerCase() === 'true') ||
          (isEnvConfigured('MARQETA_APP_TOKEN') && isEnvConfigured('MARQETA_ADMIN_TOKEN')) ||
          isEnvConfigured('LITHIC_API_KEY'),
      ),
      kycProviderConfigured: Boolean(
        isEnvConfigured('KYC_PROVIDER_API_KEY') ||
          getCleanEnv('STRIPE_IDENTITY_ENABLED').toLowerCase() === 'true',
      ),
    },
    validation: {
      ok: validation.ok,
      errorCount: validation.issues.filter((i) => i.severity === 'error').length,
      warningCount: validation.issues.filter((i) => i.severity === 'warning').length,
      issues: validation.issues,
    },
  };
}

export function logStartupEnvSummary(): void {
  const diag = getSafeEnvDiagnostics();
  console.log(
    `[VINTORA ENV] mode=${diag.environment} hosting=${diag.hostingMode} db=${diag.database.connectionMode} ` +
      `gemini=${diag.ai.configured ? 'on' : 'off'} payments=${diag.payments.configuredCount}/${diag.payments.totalProviders} ` +
      `shipping=${diag.shipping.configuredCount}/${diag.shipping.totalProviders} email=${diag.email.configured ? 'on' : 'off'}`,
  );
  for (const issue of diag.validation.issues) {
    if (issue.severity === 'error') {
      console.error(`[VINTORA ENV ERROR] (${issue.scope}) ${issue.variable}: ${issue.message}`);
    } else {
      console.warn(`[VINTORA ENV WARN] (${issue.scope}) ${issue.variable}: ${issue.message}`);
    }
  }
}
