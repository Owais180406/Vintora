import {
  getCleanEnv,
  getEmailDiagnostics,
  getPaymentProviderDiagnostics,
  getSafeEnvDiagnostics,
  getShippingDiagnostics,
  isPlaceholderValue,
} from '../src/lib/env.ts';
import { closePool, probeDatabase } from '../src/db/index.ts';
import { probeGeminiConnectivity } from '../src/lib/gemini.ts';

const BASE = process.env['VERIFY_BASE_URL']?.replace(/\/+$/, '') || 'http://127.0.0.1:3000';
const results: Array<{ name: string; pass: boolean; detail: string }> = [];

function check(name: string, pass: boolean, detail: string) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} — ${detail}`);
}

async function main() {
  // 1. Placeholder detection safety
  check('placeholder_gemini', isPlaceholderValue('MY_GEMINI_API_KEY'), 'MY_GEMINI_API_KEY flagged as placeholder');
  check('placeholder_change_me', isPlaceholderValue('change_me'), 'change_me flagged as placeholder');
  check(
    'placeholder_cloudsql',
    isPlaceholderValue('/app/cloudsql/PROJECT:REGION:INSTANCE'),
    'Template Cloud SQL socket flagged as placeholder',
  );
  check('placeholder_real_value', !isPlaceholderValue('https://vintora.example'), 'Real URL accepted');

  // 2. Centralized diagnostics expose zero secret values
  const diag = getSafeEnvDiagnostics();
  const serialized = JSON.stringify(diag);
  const secretsToGuard = [
    getCleanEnv('GEMINI_API_KEY'),
    getCleanEnv('SQL_PASSWORD'),
    getCleanEnv('SQL_ADMIN_PASSWORD'),
    getCleanEnv('STRIPE_SECRET_KEY'),
    getCleanEnv('RESEND_API_KEY'),
    getCleanEnv('DHL_API_KEY'),
    getCleanEnv('TCS_API_KEY'),
  ].filter((s) => s.length >= 6);
  const leaked = secretsToGuard.some((s) => serialized.includes(s));
  check('diagnostics_no_secret_leak', !leaked, `Checked ${secretsToGuard.length} active secrets against diagnostics JSON`);
  check('diagnostics_covers_12_payments', diag.payments.totalProviders === 12, `providers=${diag.payments.totalProviders}`);
  check('diagnostics_covers_shipping', diag.shipping.totalProviders === 2, `carriers=${diag.shipping.totalProviders}`);

  // 3. Database real connectivity probe
  const dbProbe = await probeDatabase();
  check('postgres_connectivity', dbProbe.connected, `connected=${dbProbe.connected} latencyMs=${dbProbe.latencyMs}`);

  // 4. Gemini real API connectivity probe
  const geminiProbe = await probeGeminiConnectivity();
  check(
    'gemini_connectivity',
    geminiProbe.configured && geminiProbe.reachable,
    `configured=${geminiProbe.configured} reachable=${geminiProbe.reachable} latencyMs=${geminiProbe.latencyMs}${geminiProbe.error ? ` err=${geminiProbe.error}` : ''}`,
  );

  // 5. Payment, Shipping & Email diagnostic honesty (never fake configured status)
  const paymentList = getPaymentProviderDiagnostics();
  const configuredPayments = paymentList.filter((p) => p.configured).map((p) => p.id);
  console.log(`INFO | payments_status — ${configuredPayments.length}/12 configured (${configuredPayments.join(', ') || 'none'})`);
  const shippingList = getShippingDiagnostics();
  const configuredShipping = shippingList.filter((s) => s.configured).map((s) => s.id);
  console.log(`INFO | shipping_status — ${configuredShipping.length}/2 configured (${configuredShipping.join(', ') || 'none'})`);
  const emailDiag = getEmailDiagnostics();
  console.log(`INFO | email_status — configured=${emailDiag.configured} missing=${emailDiag.missingRequired.join(',') || 'none'}`);

  // 6. Live HTTP API verification
  const endpoints: Array<[string, string, number]> = [
    ['api_health', '/api/health', 200],
    ['api_health_ready', '/api/health/ready', 200],
    ['api_auth_config', '/api/auth/config-status', 200],
    ['api_products', '/api/products', 200],
    ['api_categories', '/api/categories', 200],
    ['api_commerce_config_pk', '/api/commerce/config?country=PK', 200],
    ['api_commerce_rates', '/api/commerce/rates', 200],
    ['api_payment_providers_us', '/api/payments/providers?country=US', 200],
    ['api_payment_capabilities', '/api/payments/capabilities', 200],
    ['api_admin_diagnostics_guarded', '/api/admin/config/diagnostics', 401],
  ];

  for (const [label, p, expectedStatus] of endpoints) {
    const resp = await fetch(`${BASE}${p}`);
    check(label, resp.status === expectedStatus, `HTTP ${resp.status} (expected ${expectedStatus})`);
    if (p === '/api/health') {
      const body = (await resp.json()) as { dependencies?: Record<string, unknown> };
      const bodyStr = JSON.stringify(body);
      const healthLeak = secretsToGuard.some((s) => bodyStr.includes(s));
      check('health_no_secret_leak', !healthLeak, `flags=${Object.keys(body.dependencies ?? {}).join(',')}`);
    }
  }

  await closePool();
  const failed = results.filter((r) => !r.pass);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length > 0 ? 1 : 0);
}

main().catch(async (err) => {
  console.error(err);
  await closePool().catch(() => {});
  process.exit(1);
});
