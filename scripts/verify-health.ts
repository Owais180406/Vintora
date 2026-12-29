import fs from 'fs';
import http from 'http';
import path from 'path';
import { db } from '../src/db/index.ts';
import {
  foodMenuItems,
  foodRestaurants,
  freshItems,
  products,
  shoppableVideos,
} from '../src/db/schema.ts';

const BASE = process.env['TEST_BASE_URL'] || 'http://127.0.0.1:3000';
const results: Array<{ name: string; pass: boolean; detail: string }> = [];

function check(name: string, pass: boolean, detail: string) {
  results.push({ name, pass, detail });
  console.log(`${pass ? 'PASS' : 'FAIL'} | ${name} — ${detail}`);
}

async function testViteConfig() {
  const src = fs.readFileSync(path.join(process.cwd(), 'vite.config.ts'), 'utf8');
  check('vite_config_no_cjs_dirname', !/\b__dirname\b/.test(src), 'No CommonJS __dirname in vite.config.ts');
  check('vite_config_esm_rootdir', src.includes('import.meta.dirname'), 'Uses ESM import.meta.dirname');
}

async function testWebSocketUpgrade() {
  const url = new URL(BASE);
  await new Promise<void>((resolve) => {
    const req = http.request({
      hostname: url.hostname,
      port: Number(url.port) || 3000,
      path: '/',
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Key': 'dGhlIHNhbXBsZSBub25jZQ==',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Protocol': 'vite-hmr',
      },
    });
    req.on('upgrade', (res, socket) => {
      check('vite_hmr_ws_upgrade', res.statusCode === 101, `HTTP ${res.statusCode} protocol=${res.headers['sec-websocket-protocol']}`);
      socket.destroy();
      resolve();
    });
    req.on('response', (res) => {
      check('vite_hmr_ws_upgrade', false, `Fell back to HTTP ${res.statusCode}`);
      res.resume();
      resolve();
    });
    req.on('error', (err) => {
      check('vite_hmr_ws_upgrade', false, err.message);
      resolve();
    });
    req.setTimeout(3000, () => {
      check('vite_hmr_ws_upgrade', false, 'Timed out waiting for WS upgrade');
      req.destroy();
      resolve();
    });
    req.end();
  });
}

async function testEndpoints() {
  const get = async (p: string) => fetch(`${BASE}${p}`);
  const post = async (p: string, body: unknown = {}) =>
    fetch(`${BASE}${p}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

  const health = await get('/api/health');
  check('api_health', health.ok, `HTTP ${health.status}`);

  const root = await get('/');
  const html = await root.text();
  check('spa_root_html', root.ok && html.includes('VINTORA'), `HTTP ${root.status}`);

  // Auth guards
  for (const [label, p] of [
    ['auth_guard_me', '/api/me'],
    ['auth_guard_orders', '/api/orders'],
    ['auth_guard_privacy_export', '/api/privacy/export'],
    ['auth_guard_sessions', '/api/auth/sessions'],
    ['auth_guard_fresh_orders', '/api/fresh/orders/mine'],
    ['auth_guard_food_orders', '/api/food/orders/mine'],
    ['auth_guard_admin', '/api/admin/overview'],
  ] as const) {
    const r = await get(p);
    check(label, r.status === 401, `HTTP ${r.status}`);
  }

  for (const [label, p] of [
    ['auth_guard_crypto_intents', '/api/payments/crypto/intents'],
    ['auth_guard_crypto_refunds', '/api/payments/crypto/refunds'],
    ['auth_guard_gpay_authorize', '/api/payments/google-pay/authorize'],
    ['auth_guard_apay_validate', '/api/payments/apple-pay/validate-merchant'],
    ['auth_guard_apay_authorize', '/api/payments/apple-pay/authorize'],
    ['auth_guard_create_order', '/api/orders'],
  ] as const) {
    const r = await post(p, {});
    check(label, r.status === 401, `HTTP ${r.status}`);
  }

  // Auth config + session check
  const authCfg = await (await get('/api/auth/config-status')).json() as { emailPasswordBackend?: boolean };
  check('auth_config_status', authCfg.emailPasswordBackend === true, `emailPasswordBackend=${authCfg.emailPasswordBackend}`);

  // Fail-closed payment webhooks
  for (const [label, p] of [
    ['webhook_stripe_fail_closed', '/api/payments/webhooks/stripe'],
    ['webhook_coinbase_fail_closed', '/api/payments/crypto/webhooks/coinbase_commerce'],
    ['webhook_nowpayments_fail_closed', '/api/payments/crypto/webhooks/nowpayments'],
  ] as const) {
    const r = await post(p, {});
    check(label, r.status === 503, `HTTP ${r.status}`);
  }

  // Crypto jurisdiction rules
  const us = await (await get('/api/payments/crypto/directory?country=US&amountUsdCents=10000')).json() as { eligibility?: { allowed?: boolean }; assets?: unknown[] };
  check('crypto_us_eligible', us.eligibility?.allowed === true && (us.assets?.length ?? 0) === 6, `allowed=${us.eligibility?.allowed}, assets=${us.assets?.length}`);
  const pk = await (await get('/api/payments/crypto/directory?country=PK')).json() as { eligibility?: { allowed?: boolean; state?: string } };
  check('crypto_pk_blocked', pk.eligibility?.allowed === false, `state=${pk.eligibility?.state}`);
  const india = await (await get('/api/payments/crypto/directory?country=IN')).json() as { eligibility?: { allowed?: boolean; state?: string } };
  check('crypto_in_restricted', india.eligibility?.allowed === false, `state=${india.eligibility?.state}`);
  const cn = await (await get('/api/payments/crypto/directory?country=CN')).json() as { eligibility?: { allowed?: boolean; state?: string } };
  check('crypto_cn_blocked', cn.eligibility?.allowed === false, `state=${cn.eligibility?.state}`);

  // Express wallet configs & domain association
  const gp = await (await get('/api/payments/google-pay/config?country=US&currency=USD')).json() as { configured?: boolean };
  check('google_pay_honest_config', gp.configured === false, `configured=${gp.configured}`);
  const ap = await (await get('/api/payments/apple-pay/config?country=US&currency=USD')).json() as { configured?: boolean };
  check('apple_pay_honest_config', ap.configured === false, `configured=${ap.configured}`);
  const apDomain = await get('/.well-known/apple-developer-merchantid-domain-association');
  check('apple_domain_assoc_unset_404', apDomain.status === 404, `HTTP ${apDomain.status}`);

  // Payment providers directory
  const prov = await (await get('/api/payments/providers?country=US')).json() as { providers?: unknown[] };
  check('payment_providers_us', (prov.providers?.length ?? 0) >= 10, `count=${prov.providers?.length}`);

  // Core catalog endpoints
  const catRes = await get('/api/categories');
  check('catalog_categories', catRes.ok, `HTTP ${catRes.status}`);
  const prodRes = await (await get('/api/products')).json() as { products?: unknown[] };
  check('catalog_products', (prodRes.products?.length ?? 0) > 0, `count=${prodRes.products?.length}`);
  const freshRes = await (await get('/api/fresh?country=PK')).json() as { items?: unknown[] };
  check('fresh_pk_catalog', (freshRes.items?.length ?? 0) > 0, `count=${freshRes.items?.length}`);
  const foodRes = await (await get('/api/food?country=US')).json() as { restaurants?: unknown[] };
  check('food_us_catalog', (foodRes.restaurants?.length ?? 0) > 0, `count=${foodRes.restaurants?.length}`);
}

async function testImageIntegrity() {
  const mediaTs = fs.readFileSync(path.join(process.cwd(), 'src/lib/superAppMedia.ts'), 'utf8');
  const exists = (url: string) => {
    if (!url) return false;
    if (url.startsWith('/src/assets/')) return fs.existsSync(path.join(process.cwd(), url.slice(1)));
    if (url.startsWith('/assets/')) return fs.existsSync(path.join(process.cwd(), 'public', url.slice(1)));
    return /^https?:\/\//i.test(url);
  };
  const mapped = (url: string) => !url.startsWith('/src/assets/') || mediaTs.includes(`'${url}'`);

  const [prods, fItems, rests, menus, vids] = await Promise.all([
    db.select().from(products),
    db.select().from(freshItems),
    db.select().from(foodRestaurants),
    db.select().from(foodMenuItems),
    db.select().from(shoppableVideos),
  ]);

  const missing =
    prods.filter((p) => !exists(p.imageUrl)).length +
    fItems.filter((i) => !exists(i.imageUrl)).length +
    menus.filter((m) => m.imageUrl && !exists(m.imageUrl)).length +
    vids.filter((v) => !exists(v.posterUrl)).length;
  check('images_all_files_exist', missing === 0, `missing=${missing}`);

  const unmapped =
    fItems.filter((i) => !mapped(i.imageUrl)).length +
    menus.filter((m) => m.imageUrl && !mapped(m.imageUrl)).length +
    rests.reduce((sum, r) => {
      try {
        const g = JSON.parse(r.galleryJson) as string[];
        return sum + g.filter((u) => !mapped(u) || !exists(u)).length;
      } catch {
        return sum;
      }
    }, 0);
  check('images_all_mapped_in_bundler', unmapped === 0, `unmapped=${unmapped}`);

  const uniqueProdUrls = new Set(prods.map((p) => p.imageUrl));
  check('images_core_products_unique', uniqueProdUrls.size === prods.length, `${uniqueProdUrls.size}/${prods.length} unique`);
}

(async () => {
  await testViteConfig();
  await testWebSocketUpgrade();
  await testEndpoints();
  await testImageIntegrity();
  const failed = results.filter((r) => !r.pass);
  console.log(`\nSummary: ${results.length - failed.length}/${results.length} passed`);
  process.exit(failed.length > 0 ? 1 : 0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
