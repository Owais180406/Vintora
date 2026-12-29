import crypto from 'crypto';
import https from 'https';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import QRCode from 'qrcode';
import { db } from '../db/index.ts';
import {
  cryptoPaymentIntents,
  cryptoRefundRequests,
  orders,
  walletPaymentAttempts,
} from '../db/schema.ts';
import { recordAuditLog, upsertUserByUid } from '../db/queries.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { checkRateLimit } from '../lib/authCrypto.ts';
import {
  CRYPTO_ASSETS,
  CRYPTO_TX_STATUS_META,
  findCryptoAssetAndNetwork,
  formatCryptoAmount,
  getCryptoEligibilityForCountry,
  validateCryptoAddressFormat,
  type CryptoTxStatus,
} from '../lib/cryptoRegistry.ts';

export const paymentExtensionsRouter = Router();

// Bounded replay-protection set for crypto webhook events
const processedCryptoWebhookEvents = new Set<string>();

function rememberWebhookEvent(eventId: string): boolean {
  if (!eventId) return false;
  if (processedCryptoWebhookEvents.has(eventId)) return true;
  processedCryptoWebhookEvents.add(eventId);
  if (processedCryptoWebhookEvents.size > 5000) {
    const oldest = processedCryptoWebhookEvents.values().next().value;
    if (oldest) processedCryptoWebhookEvents.delete(oldest);
  }
  return false;
}

// 60-second cached live USD spot prices from CoinGecko public API (no fake prices invented on failure)
let spotRateCache: { rates: Record<string, number>; fetchedAt: number; source: string } | null = null;
const SPOT_CACHE_TTL_MS = 60 * 1000;
const QUOTE_LOCK_TTL_MS = 15 * 60 * 1000;

async function fetchLiveCryptoSpotRates(): Promise<{
  rates: Record<string, number>;
  fetchedAt: string;
  source: string;
  live: boolean;
}> {
  const now = Date.now();
  if (spotRateCache && now - spotRateCache.fetchedAt < SPOT_CACHE_TTL_MS) {
    return {
      rates: spotRateCache.rates,
      fetchedAt: new Date(spotRateCache.fetchedAt).toISOString(),
      source: spotRateCache.source,
      live: true,
    };
  }
  try {
    const ids = CRYPTO_ASSETS.map((a) => a.coingeckoId).join(',');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const resp = await fetch(
      `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd`,
      { signal: controller.signal, headers: { Accept: 'application/json' } },
    );
    clearTimeout(timer);
    if (!resp.ok) throw new Error(`Rate HTTP ${resp.status}`);
    const data = (await resp.json()) as Record<string, { usd?: number }>;
    const rates: Record<string, number> = {};
    for (const asset of CRYPTO_ASSETS) {
      const price = data[asset.coingeckoId]?.usd;
      if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
        rates[asset.symbol] = price;
      }
    }
    if (Object.keys(rates).length === 0) throw new Error('Empty rate payload');
    spotRateCache = { rates, fetchedAt: now, source: 'coingecko_spot_usd' };
    return {
      rates,
      fetchedAt: new Date(now).toISOString(),
      source: 'coingecko_spot_usd',
      live: true,
    };
  } catch {
    return {
      rates: {},
      fetchedAt: new Date(now).toISOString(),
      source: 'unavailable',
      live: false,
    };
  }
}

export function getExtensionRuntimeCapabilities() {
  const stripeConfigured = Boolean(process.env['STRIPE_SECRET_KEY']?.trim());
  const checkoutConfigured = Boolean(process.env['CHECKOUT_SECRET_KEY']?.trim());
  const adyenConfigured = Boolean(process.env['ADYEN_API_KEY']?.trim());
  const cardProcessorConfigured = stripeConfigured || checkoutConfigured || adyenConfigured;

  const googlePayMerchantId = process.env['GOOGLE_PAY_MERCHANT_ID']?.trim() ?? '';
  const googlePayGateway = process.env['GOOGLE_PAY_GATEWAY']?.trim() || (stripeConfigured ? 'stripe' : '');
  const googlePayGatewayMerchantId = process.env['GOOGLE_PAY_GATEWAY_MERCHANT_ID']?.trim() ?? '';
  const googlePayEnvironment =
    process.env['GOOGLE_PAY_ENVIRONMENT']?.trim().toUpperCase() === 'PRODUCTION'
      ? 'PRODUCTION'
      : 'TEST';

  const applePayMerchantId = process.env['APPLE_PAY_MERCHANT_ID']?.trim() ?? '';
  const applePayCertConfigured = Boolean(
    process.env['APPLE_PAY_MERCHANT_CERT_PEM']?.trim() &&
      process.env['APPLE_PAY_MERCHANT_KEY_PEM']?.trim(),
  );
  const applePayDomainVerified = Boolean(process.env['APPLE_PAY_DOMAIN_ASSOCIATION']?.trim());

  const coinbaseCommerceConfigured = Boolean(process.env['COINBASE_COMMERCE_API_KEY']?.trim());
  const coinbaseWebhookConfigured = Boolean(process.env['COINBASE_COMMERCE_WEBHOOK_SECRET']?.trim());
  const nowpaymentsConfigured = Boolean(process.env['NOWPAYMENTS_API_KEY']?.trim());
  const nowpaymentsIpnConfigured = Boolean(process.env['NOWPAYMENTS_IPN_SECRET']?.trim());
  const bitpayConfigured = Boolean(process.env['BITPAY_API_TOKEN']?.trim());
  const cryptoProviderConfigured =
    coinbaseCommerceConfigured || nowpaymentsConfigured || bitpayConfigured;

  const activeCryptoProvider = coinbaseCommerceConfigured
    ? 'coinbase_commerce'
    : nowpaymentsConfigured
      ? 'nowpayments'
      : bitpayConfigured
        ? 'bitpay'
        : null;

  return {
    stripeConfigured,
    cardProcessorConfigured,
    googlePay: {
      configured: Boolean(googlePayMerchantId && googlePayGateway && cardProcessorConfigured),
      environment: googlePayEnvironment,
      merchantIdConfigured: Boolean(googlePayMerchantId),
      gateway: googlePayGateway || null,
      gatewayMerchantIdConfigured: Boolean(googlePayGatewayMerchantId),
      processorReady: cardProcessorConfigured,
    },
    applePay: {
      configured: Boolean(
        applePayMerchantId && applePayCertConfigured && applePayDomainVerified && cardProcessorConfigured,
      ),
      merchantIdConfigured: Boolean(applePayMerchantId),
      certificateConfigured: applePayCertConfigured,
      domainVerificationConfigured: applePayDomainVerified,
      processorReady: cardProcessorConfigured,
    },
    crypto: {
      configured: cryptoProviderConfigured,
      activeProvider: activeCryptoProvider,
      coinbaseCommerceConfigured,
      coinbaseWebhookConfigured,
      nowpaymentsConfigured,
      nowpaymentsIpnConfigured,
      bitpayConfigured,
    },
  };
}

// 1. Unified capabilities endpoint (never exposes secrets)
paymentExtensionsRouter.get('/capabilities', (_req: Request, res: Response) => {
  res.json(getExtensionRuntimeCapabilities());
});

// 2. Cryptocurrency directory, jurisdiction eligibility & live spot conversion rates
paymentExtensionsRouter.get('/crypto/directory', async (req: Request, res: Response) => {
  const countryCode = typeof req.query['country'] === 'string'
    ? req.query['country'].trim().toUpperCase().slice(0, 3)
    : 'US';
  const amountRaw = Number(req.query['amountUsdCents']);
  const amountUsdCents = Number.isFinite(amountRaw) && amountRaw > 0 ? Math.round(amountRaw) : 0;

  const eligibility = getCryptoEligibilityForCountry(countryCode);
  const caps = getExtensionRuntimeCapabilities();
  const rateInfo = await fetchLiveCryptoSpotRates();
  const quoteExpiresAt = new Date(Date.now() + QUOTE_LOCK_TTL_MS).toISOString();

  const assets = CRYPTO_ASSETS.map((asset) => {
    const usdRate = rateInfo.rates[asset.symbol] ?? null;
    const estimatedAmount =
      usdRate && amountUsdCents > 0
        ? formatCryptoAmount(amountUsdCents, usdRate, asset.decimals)
        : null;
    return {
      ...asset,
      usdRate,
      estimatedAmount,
      rateAvailable: Boolean(usdRate),
    };
  });

  const missingCredentials: string[] = [];
  if (!caps.crypto.coinbaseCommerceConfigured && !caps.crypto.nowpaymentsConfigured) {
    missingCredentials.push('COINBASE_COMMERCE_API_KEY', 'COINBASE_COMMERCE_WEBHOOK_SECRET');
    missingCredentials.push('NOWPAYMENTS_API_KEY', 'NOWPAYMENTS_IPN_SECRET');
  } else {
    if (caps.crypto.coinbaseCommerceConfigured && !caps.crypto.coinbaseWebhookConfigured) {
      missingCredentials.push('COINBASE_COMMERCE_WEBHOOK_SECRET');
    }
    if (caps.crypto.nowpaymentsConfigured && !caps.crypto.nowpaymentsIpnConfigured) {
      missingCredentials.push('NOWPAYMENTS_IPN_SECRET');
    }
  }

  res.json({
    countryCode,
    eligibility,
    providerConfigured: caps.crypto.configured,
    activeProvider: caps.crypto.activeProvider,
    missingCredentials,
    rateSource: rateInfo.source,
    ratesLive: rateInfo.live,
    rateQuotedAt: rateInfo.fetchedAt,
    rateExpiresAt: quoteExpiresAt,
    quoteValidityMins: 15,
    statuses: CRYPTO_TX_STATUS_META,
    assets,
    securityPolicy: {
      nonCustodialOnly: true,
      manualHashProofAccepted: false,
      screenshotProofAccepted: false,
      privateKeysStored: false,
    },
  });
});

// 3. Create verified crypto payment intent for an existing order owned by the authenticated user
const createCryptoIntentSchema = z.object({
  orderNumber: z.string().trim().min(4).max(60),
  assetSymbol: z.enum(['BTC', 'ETH', 'USDC', 'USDT', 'LTC', 'SOL']),
  network: z.enum(['bitcoin', 'ethereum', 'polygon', 'arbitrum', 'base', 'tron', 'litecoin', 'solana']),
  idempotencyKey: z.string().trim().min(6).max(100),
});

function mapNowPaymentsCurrency(symbol: string, network: string): string | null {
  const key = `${symbol}:${network}`;
  const map: Record<string, string> = {
    'BTC:bitcoin': 'btc',
    'ETH:ethereum': 'eth',
    'ETH:base': 'ethbase',
    'ETH:arbitrum': 'etharb',
    'USDC:ethereum': 'usdcerc20',
    'USDC:polygon': 'usdcmatic',
    'USDC:base': 'usdcbase',
    'USDC:arbitrum': 'usdcarb',
    'USDT:ethereum': 'usdterc20',
    'USDT:tron': 'usdttrc20',
    'USDT:polygon': 'usdtmatic',
    'LTC:litecoin': 'ltc',
    'SOL:solana': 'sol',
  };
  return map[key] ?? null;
}

paymentExtensionsRouter.post('/crypto/intents', requireAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`crypto_intent:${req.user!.uid}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({ error: 'Too many cryptocurrency payment requests. Please wait a moment.' });
    return;
  }

  const parsed = createCryptoIntentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select a valid order, cryptocurrency, and blockchain network.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, parsed.data.orderNumber), eq(orders.userId, user.id)))
      .limit(1);

    if (!order) {
      res.status(404).json({ error: 'Order not found for your account.' });
      return;
    }

    // Strict country jurisdiction enforcement
    const eligibility = getCryptoEligibilityForCountry(order.shippingCountryCode);
    if (!eligibility.allowed) {
      res.status(403).json({
        error: eligibility.reason,
        code: 'CRYPTO_JURISDICTION_RESTRICTED',
        eligibility,
      });
      return;
    }

    // Strict asset + blockchain network validation
    const pair = findCryptoAssetAndNetwork(parsed.data.assetSymbol, parsed.data.network);
    if (!pair) {
      res.status(400).json({
        error: `${parsed.data.assetSymbol} is not supported on the ${parsed.data.network} network. Networks are never interchangeable.`,
      });
      return;
    }

    // Idempotency return for duplicate submissions
    const [existingIntent] = await db
      .select()
      .from(cryptoPaymentIntents)
      .where(and(eq(cryptoPaymentIntents.idempotencyKey, parsed.data.idempotencyKey), eq(cryptoPaymentIntents.userId, user.id)))
      .limit(1);
    if (existingIntent) {
      const qrDataUrl = existingIntent.paymentUri
        ? await QRCode.toDataURL(existingIntent.paymentUri, { width: 220, margin: 1 })
        : null;
      res.json({ intent: existingIntent, qrDataUrl, deduplicated: true });
      return;
    }

    const caps = getExtensionRuntimeCapabilities();
    const rateInfo = await fetchLiveCryptoSpotRates();
    const usdRate = rateInfo.rates[pair.asset.symbol];

    if (!caps.crypto.configured) {
      res.status(503).json({
        error: 'Live cryptocurrency payment processor credentials are not yet configured on this server. No payment address was generated.',
        code: 'CRYPTO_PROVIDER_NOT_CONFIGURED',
        missingCredentials: ['COINBASE_COMMERCE_API_KEY / COINBASE_COMMERCE_WEBHOOK_SECRET', 'NOWPAYMENTS_API_KEY / NOWPAYMENTS_IPN_SECRET'],
        countryEligible: true,
        quotePreview: usdRate
          ? {
              assetSymbol: pair.asset.symbol,
              network: pair.network.id,
              usdRate,
              amountUsdCents: order.totalCents,
              estimatedCryptoAmount: formatCryptoAmount(order.totalCents, usdRate, pair.asset.decimals),
              rateSource: rateInfo.source,
            }
          : null,
      });
      return;
    }

    if (!usdRate) {
      res.status(503).json({
        error: 'Live cryptocurrency exchange rate is temporarily unavailable. Please retry in a moment.',
        code: 'CRYPTO_RATE_UNAVAILABLE',
      });
      return;
    }

    const now = new Date();
    const expiresAt = new Date(now.getTime() + QUOTE_LOCK_TTL_MS);
    const expectedAmount = formatCryptoAmount(order.totalCents, usdRate, pair.asset.decimals);

    let providerName: 'coinbase_commerce' | 'nowpayments' = 'coinbase_commerce';
    let providerChargeId = '';
    let paymentAddress = '';
    let hostedUrl = '';
    let finalAmount = expectedAmount;

    if (caps.crypto.coinbaseCommerceConfigured) {
      providerName = 'coinbase_commerce';
      const cbKey = process.env['COINBASE_COMMERCE_API_KEY']!.trim();
      const cbRes = await fetch('https://api.commerce.coinbase.com/charges', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Content-Type': 'application/json',
          'X-CC-Api-Key': cbKey,
          'X-CC-Version': '2018-03-22',
        },
        body: JSON.stringify({
          name: `VINTORA Order ${order.orderNumber}`,
          description: `${pair.asset.symbol} (${pair.network.label}) payment for ${order.orderNumber}`,
          pricing_type: 'fixed_price',
          local_price: {
            amount: (order.totalCents / 100).toFixed(2),
            currency: 'USD',
          },
          metadata: {
            order_number: order.orderNumber,
            user_id: String(user.id),
            asset: pair.asset.symbol,
            network: pair.network.id,
          },
        }),
      });
      if (!cbRes.ok) {
        res.status(502).json({ error: 'Coinbase Commerce rejected the payment request. Please verify merchant API credentials.' });
        return;
      }
      const cbJson = (await cbRes.json()) as {
        data?: { id?: string; hosted_url?: string; addresses?: Record<string, string>; expires_at?: string };
      };
      providerChargeId = cbJson.data?.id ?? '';
      hostedUrl = cbJson.data?.hosted_url ?? '';
      const addrMap = cbJson.data?.addresses ?? {};
      paymentAddress = addrMap[pair.network.id] ?? addrMap[pair.asset.symbol.toLowerCase()] ?? '';
    } else if (caps.crypto.nowpaymentsConfigured) {
      providerName = 'nowpayments';
      const npKey = process.env['NOWPAYMENTS_API_KEY']!.trim();
      const npCurrency = mapNowPaymentsCurrency(pair.asset.symbol, pair.network.id);
      if (!npCurrency) {
        res.status(400).json({ error: `Selected asset/network (${pair.asset.symbol} on ${pair.network.label}) is not supported by NOWPayments.` });
        return;
      }
      const npRes = await fetch('https://api.nowpayments.io/v1/payment', {
        method: 'POST',
        signal: AbortSignal.timeout(10000),
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': npKey,
        },
        body: JSON.stringify({
          price_amount: Number((order.totalCents / 100).toFixed(2)),
          price_currency: 'usd',
          pay_currency: npCurrency,
          order_id: order.orderNumber,
          order_description: `VINTORA Order ${order.orderNumber} (${pair.network.label})`,
        }),
      });
      if (!npRes.ok) {
        res.status(502).json({ error: 'NOWPayments rejected the invoice request. Please verify API key and enabled currencies.' });
        return;
      }
      const npJson = (await npRes.json()) as {
        payment_id?: string | number;
        pay_address?: string;
        pay_amount?: number | string;
      };
      providerChargeId = String(npJson.payment_id ?? '');
      paymentAddress = npJson.pay_address ?? '';
      if (npJson.pay_amount) finalAmount = String(npJson.pay_amount);
    }

    const paymentUri = paymentAddress
      ? `${pair.network.uriScheme}:${paymentAddress}${pair.network.uriScheme === 'bitcoin' || pair.network.uriScheme === 'litecoin' ? `?amount=${encodeURIComponent(finalAmount)}` : ''}`
      : hostedUrl;

    const [created] = await db
      .insert(cryptoPaymentIntents)
      .values({
        orderId: order.id,
        userId: user.id,
        provider: providerName,
        providerChargeId: providerChargeId || null,
        idempotencyKey: parsed.data.idempotencyKey,
        assetSymbol: pair.asset.symbol,
        network: pair.network.id,
        countryCode: order.shippingCountryCode,
        fiatAmountUsdCents: order.totalCents,
        cryptoAmountExpected: finalAmount,
        exchangeRateUsd: String(usdRate),
        rateQuotedAt: now,
        rateExpiresAt: expiresAt,
        paymentAddress,
        hostedUrl,
        paymentUri,
        status: 'awaiting_payment',
        requiredConfirmations: pair.network.requiredConfirmations,
        expiresAt,
        providerPayloadNote: `Non-custodial invoice generated via ${providerName}.`,
      })
      .returning();

    await db
      .update(orders)
      .set({
        status: 'pending_crypto_payment',
        paymentStatus: 'awaiting_payment',
        paymentReference: created.providerChargeId ?? `CRYPTO-${created.id}`,
      })
      .where(eq(orders.id, order.id));

    await recordAuditLog(
      user.id,
      'crypto.intent_created',
      'order',
      order.orderNumber,
      `Provider=${providerName}, Asset=${pair.asset.symbol}, Network=${pair.network.id}, Expected=${finalAmount}`,
    );

    const qrDataUrl = paymentUri
      ? await QRCode.toDataURL(paymentUri, { width: 220, margin: 1 })
      : null;

    res.status(201).json({ intent: created, qrDataUrl });
  } catch (error) {
    console.error('Crypto intent creation failed:', error);
    res.status(500).json({ error: 'Could not initialize cryptocurrency payment request.' });
  }
});

// 4. Retrieve crypto payment status & refunds for an order owned by the user
paymentExtensionsRouter.get('/crypto/intents/:orderNumber', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const orderNumber = String(req.params['orderNumber'] ?? '').trim();
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, orderNumber), eq(orders.userId, user.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }

    const intents = await db
      .select()
      .from(cryptoPaymentIntents)
      .where(and(eq(cryptoPaymentIntents.orderId, order.id), eq(cryptoPaymentIntents.userId, user.id)))
      .orderBy(desc(cryptoPaymentIntents.createdAt));

    const refunds = await db
      .select()
      .from(cryptoRefundRequests)
      .where(and(eq(cryptoRefundRequests.orderId, order.id), eq(cryptoRefundRequests.userId, user.id)))
      .orderBy(desc(cryptoRefundRequests.createdAt));

    const latest = intents[0] ?? null;
    const qrDataUrl = latest?.paymentUri
      ? await QRCode.toDataURL(latest.paymentUri, { width: 220, margin: 1 })
      : null;

    res.json({ intent: latest, intents, refunds, qrDataUrl });
  } catch (error) {
    console.error('Crypto intent fetch failed:', error);
    res.status(500).json({ error: 'Could not retrieve cryptocurrency payment status.' });
  }
});

// 5. Transparent Cryptocurrency Refund Request (never auto-broadcasts funds)
const cryptoRefundSchema = z.object({
  cryptoIntentId: z.number().int().positive(),
  destinationAddress: z.string().trim().min(20).max(120),
});

paymentExtensionsRouter.post('/crypto/refunds', requireAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`crypto_refund:${req.user!.uid}`, 6, 15 * 60 * 1000);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({ error: 'Too many refund requests. Please wait before trying again.' });
    return;
  }

  const parsed = cryptoRefundSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid payment reference and destination wallet address.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [intent] = await db
      .select()
      .from(cryptoPaymentIntents)
      .where(and(eq(cryptoPaymentIntents.id, parsed.data.cryptoIntentId), eq(cryptoPaymentIntents.userId, user.id)))
      .limit(1);
    if (!intent) {
      res.status(404).json({ error: 'Cryptocurrency payment record not found.' });
      return;
    }

    if (!validateCryptoAddressFormat(intent.assetSymbol, intent.network, parsed.data.destinationAddress)) {
      res.status(400).json({
        error: `Destination address does not match the ${intent.network} network format for ${intent.assetSymbol}. Wrong-network refunds are permanently lost.`,
      });
      return;
    }

    const refundableStatuses: CryptoTxStatus[] = ['confirmed', 'underpaid', 'overpaid', 'manual_review_required'];
    const eligibility = refundableStatuses.includes(intent.status as CryptoTxStatus)
      ? 'eligible'
      : 'pending_review';

    const [created] = await db
      .insert(cryptoRefundRequests)
      .values({
        cryptoIntentId: intent.id,
        orderId: intent.orderId,
        userId: user.id,
        originalTxRef: intent.txHash || intent.providerChargeId || `INTENT-${intent.id}`,
        assetSymbol: intent.assetSymbol,
        network: intent.network,
        refundEligibility: eligibility,
        refundAmountCrypto: intent.amountReceived !== '0' ? intent.amountReceived : intent.cryptoAmountExpected,
        refundAmountUsdCents: intent.fiatAmountUsdCents,
        destinationAddress: parsed.data.destinationAddress,
        destinationVerified: false,
        applicableFeeNote: `Refunds on ${intent.network} incur standard on-chain network fees deducted from the refunded amount.`,
        exchangeRateTreatment: 'Refunds are valued against the original USD settlement amount using the verified spot exchange rate at refund execution time (crypto market fluctuation may affect exact coin quantity).',
        status: 'under_review',
      })
      .returning();

    await recordAuditLog(
      user.id,
      'crypto.refund_requested',
      'crypto_intent',
      String(intent.id),
      `Asset=${intent.assetSymbol}, Network=${intent.network}, Eligibility=${eligibility}`,
    );

    res.status(201).json({ refund: created });
  } catch (error) {
    console.error('Crypto refund request failed:', error);
    res.status(500).json({ error: 'Could not submit cryptocurrency refund request.' });
  }
});

// 6. Verified Crypto Provider Webhooks (HMAC signature + replay/duplicate tx protection; fails closed 503)
paymentExtensionsRouter.post('/crypto/webhooks/:provider', async (req: Request, res: Response) => {
  const provider = String(req.params['provider'] ?? '').toLowerCase();
  const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;

  if (provider === 'coinbase_commerce') {
    const secret = process.env['COINBASE_COMMERCE_WEBHOOK_SECRET']?.trim();
    if (!secret) {
      res.status(503).json({ error: 'COINBASE_COMMERCE_WEBHOOK_SECRET is not configured on this server.' });
      return;
    }
    const sig = String(req.headers['x-cc-webhook-signature'] ?? '');
    if (!sig || !rawBody) {
      res.status(400).json({ error: 'Missing X-CC-Webhook-Signature or raw payload.' });
      return;
    }
    const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(400).json({ error: 'Invalid Coinbase Commerce webhook signature.' });
      return;
    }

    const body = req.body as {
      id?: string;
      event?: { id?: string; type?: string; data?: { id?: string; payments?: Array<{ transaction_id?: string; value?: { crypto?: { amount?: string } } }> } };
    };
    const eventId = String(body.event?.id ?? body.id ?? '');
    if (rememberWebhookEvent(`cb:${eventId}`)) {
      res.json({ received: true, duplicate: true });
      return;
    }

    const eventType = body.event?.type ?? '';
    const chargeId = body.event?.data?.id ?? '';
    const txHash = body.event?.data?.payments?.[0]?.transaction_id ?? null;
    const paidAmount = body.event?.data?.payments?.[0]?.value?.crypto?.amount ?? '0';

    const statusMap: Record<string, CryptoTxStatus> = {
      'charge:created': 'awaiting_payment',
      'charge:pending': 'confirmation_pending',
      'charge:confirmed': 'confirmed',
      'charge:resolved': 'confirmed',
      'charge:failed': 'expired',
      'charge:delayed': 'manual_review_required',
    };
    const nextStatus = statusMap[eventType];
    if (chargeId && nextStatus) {
      await applyVerifiedCryptoStatusUpdate(chargeId, nextStatus, txHash, paidAmount);
    }
    await recordAuditLog(null, 'crypto.webhook_verified', 'webhook', eventId || 'coinbase', `Event=${eventType}, Charge=${chargeId}`);
    res.json({ received: true });
    return;
  }

  if (provider === 'nowpayments') {
    const secret = process.env['NOWPAYMENTS_IPN_SECRET']?.trim();
    if (!secret) {
      res.status(503).json({ error: 'NOWPAYMENTS_IPN_SECRET is not configured on this server.' });
      return;
    }
    const sig = String(req.headers['x-nowpayments-sig'] ?? '');
    if (!sig || !req.body || typeof req.body !== 'object') {
      res.status(400).json({ error: 'Missing x-nowpayments-sig header or body.' });
      return;
    }
    const sorted = sortObjectDeep(req.body as Record<string, unknown>);
    const expected = crypto.createHmac('sha512', secret).update(JSON.stringify(sorted)).digest('hex');
    const a = Buffer.from(sig, 'hex');
    const b = Buffer.from(expected, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      res.status(400).json({ error: 'Invalid NOWPayments IPN signature.' });
      return;
    }
    const npBody = req.body as {
      payment_id?: string | number;
      payment_status?: string;
      payin_hash?: string;
      actually_paid?: number | string;
    };
    const eventKey = `np:${npBody.payment_id}:${npBody.payment_status}:${npBody.payin_hash ?? ''}`;
    if (rememberWebhookEvent(eventKey)) {
      res.json({ received: true, duplicate: true });
      return;
    }
    const statusMap: Record<string, CryptoTxStatus> = {
      waiting: 'awaiting_payment',
      confirming: 'confirmation_pending',
      confirmed: 'confirmed',
      finished: 'confirmed',
      sending: 'confirmation_pending',
      partially_paid: 'underpaid',
      failed: 'failed',
      refunded: 'refunded',
      expired: 'expired',
    };
    const nextStatus = statusMap[String(npBody.payment_status ?? '').toLowerCase()];
    if (npBody.payment_id && nextStatus) {
      await applyVerifiedCryptoStatusUpdate(
        String(npBody.payment_id),
        nextStatus,
        npBody.payin_hash ?? null,
        String(npBody.actually_paid ?? '0'),
      );
    }
    await recordAuditLog(null, 'crypto.webhook_verified', 'webhook', String(npBody.payment_id ?? 'np'), `Status=${npBody.payment_status ?? 'unknown'}`);
    res.json({ received: true });
    return;
  }

  res.status(503).json({ error: `Crypto webhook handler for "${provider}" is not configured.` });
});

function sortObjectDeep(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.keys(obj)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      const val = obj[key];
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        acc[key] = sortObjectDeep(val as Record<string, unknown>);
      } else {
        acc[key] = val;
      }
      return acc;
    }, {});
}

async function applyVerifiedCryptoStatusUpdate(
  providerChargeId: string,
  nextStatus: CryptoTxStatus,
  txHash: string | null,
  amountReceived: string,
): Promise<void> {
  const [intent] = await db
    .select()
    .from(cryptoPaymentIntents)
    .where(eq(cryptoPaymentIntents.providerChargeId, providerChargeId))
    .limit(1);
  if (!intent) return;

  // Duplicate transaction hash protection across intents
  if (txHash && txHash !== intent.txHash) {
    const [dup] = await db
      .select({ id: cryptoPaymentIntents.id })
      .from(cryptoPaymentIntents)
      .where(eq(cryptoPaymentIntents.txHash, txHash))
      .limit(1);
    if (dup && dup.id !== intent.id) {
      await db
        .update(cryptoPaymentIntents)
        .set({ status: 'manual_review_required', providerPayloadNote: 'Duplicate transaction hash flagged.', updatedAt: new Date() })
        .where(eq(cryptoPaymentIntents.id, intent.id));
      return;
    }
  }

  // Overpayment/underpayment detection when amount is reported
  let effectiveStatus = nextStatus;
  const parsedReceived = Number(amountReceived);
  const parsedExpected = Number(intent.cryptoAmountExpected);
  if (nextStatus === 'confirmed' && Number.isFinite(parsedReceived) && Number.isFinite(parsedExpected) && parsedReceived > 0) {
    if (parsedReceived < parsedExpected * 0.995) effectiveStatus = 'underpaid';
    else if (parsedReceived > parsedExpected * 1.02) effectiveStatus = 'overpaid';
  }

  await db
    .update(cryptoPaymentIntents)
    .set({
      status: effectiveStatus,
      txHash: txHash ?? intent.txHash,
      amountReceived: parsedReceived > 0 ? amountReceived : intent.amountReceived,
      receivedConfirmations: effectiveStatus === 'confirmed' ? intent.requiredConfirmations : intent.receivedConfirmations,
      updatedAt: new Date(),
    })
    .where(eq(cryptoPaymentIntents.id, intent.id));

  if (effectiveStatus === 'confirmed') {
    await db
      .update(orders)
      .set({ paymentStatus: 'paid', status: 'processing', paymentReference: txHash ?? intent.providerChargeId })
      .where(eq(orders.id, intent.orderId));
  } else {
    await db
      .update(orders)
      .set({ paymentStatus: effectiveStatus })
      .where(eq(orders.id, intent.orderId));
  }
}

// 7. Google Pay Web & Android Configuration (public safe config only — never exposes secret keys)
paymentExtensionsRouter.get('/google-pay/config', (req: Request, res: Response) => {
  const countryCode = typeof req.query['country'] === 'string'
    ? req.query['country'].trim().toUpperCase().slice(0, 2)
    : 'US';
  const currencyCode = typeof req.query['currency'] === 'string'
    ? req.query['currency'].trim().toUpperCase().slice(0, 3)
    : 'USD';

  const caps = getExtensionRuntimeCapabilities();
  const missingCredentials: string[] = [];
  if (!caps.googlePay.merchantIdConfigured) missingCredentials.push('GOOGLE_PAY_MERCHANT_ID');
  if (!caps.googlePay.gateway) missingCredentials.push('GOOGLE_PAY_GATEWAY');
  if (!caps.googlePay.gatewayMerchantIdConfigured) missingCredentials.push('GOOGLE_PAY_GATEWAY_MERCHANT_ID');
  if (!caps.cardProcessorConfigured) missingCredentials.push('STRIPE_SECRET_KEY (or CHECKOUT_SECRET_KEY / ADYEN_API_KEY)');

  res.json({
    configured: caps.googlePay.configured,
    environment: caps.googlePay.environment,
    merchantId: process.env['GOOGLE_PAY_MERCHANT_ID']?.trim() || null,
    merchantName: process.env['GOOGLE_PAY_MERCHANT_NAME']?.trim() || 'VINTORA',
    gateway: caps.googlePay.gateway,
    gatewayMerchantId: process.env['GOOGLE_PAY_GATEWAY_MERCHANT_ID']?.trim() || null,
    allowedCardNetworks: ['AMEX', 'DISCOVER', 'INTERAC', 'JCB', 'MASTERCARD', 'VISA'],
    allowedAuthMethods: ['PAN_ONLY', 'CRYPTOGRAM_3DS'],
    countryCode,
    currencyCode,
    missingCredentials,
    securityNotice: 'Tokenized payment data is passed directly to the configured processor. VINTORA never stores raw card numbers or CVVs.',
  });
});

// 8. Apple Pay on the Web / iOS Configuration (public safe config only)
paymentExtensionsRouter.get('/apple-pay/config', (req: Request, res: Response) => {
  const countryCode = typeof req.query['country'] === 'string'
    ? req.query['country'].trim().toUpperCase().slice(0, 2)
    : 'US';
  const currencyCode = typeof req.query['currency'] === 'string'
    ? req.query['currency'].trim().toUpperCase().slice(0, 3)
    : 'USD';

  const caps = getExtensionRuntimeCapabilities();
  const missingCredentials: string[] = [];
  if (!caps.applePay.merchantIdConfigured) missingCredentials.push('APPLE_PAY_MERCHANT_ID');
  if (!caps.applePay.certificateConfigured) missingCredentials.push('APPLE_PAY_MERCHANT_CERT_PEM', 'APPLE_PAY_MERCHANT_KEY_PEM');
  if (!caps.applePay.domainVerificationConfigured) missingCredentials.push('APPLE_PAY_DOMAIN_ASSOCIATION');
  if (!caps.cardProcessorConfigured) missingCredentials.push('STRIPE_SECRET_KEY (or CHECKOUT_SECRET_KEY / ADYEN_API_KEY)');

  res.json({
    configured: caps.applePay.configured,
    merchantIdentifier: process.env['APPLE_PAY_MERCHANT_ID']?.trim() || null,
    displayName: process.env['APPLE_PAY_DISPLAY_NAME']?.trim() || 'VINTORA',
    supportedNetworks: ['visa', 'masterCard', 'amex', 'discover'],
    merchantCapabilities: ['supports3DS'],
    countryCode,
    currencyCode,
    domainVerificationUrl: '/.well-known/apple-developer-merchantid-domain-association',
    domainVerificationConfigured: caps.applePay.domainVerificationConfigured,
    certificateConfigured: caps.applePay.certificateConfigured,
    processorConfigured: caps.cardProcessorConfigured,
    missingCredentials,
  });
});

// 9. Apple Pay Merchant Validation (strict SSRF allowlist to official Apple Pay gateway hosts)
const appleValidateSchema = z.object({
  validationURL: z.string().url().max(400),
  initiativeContext: z.string().trim().min(1).max(200).optional(),
});

const ALLOWED_APPLE_PAY_HOST_RE = /^apple-pay-gateway(-cert|-nc-pod\d+)?\.apple\.com$/i;

paymentExtensionsRouter.post('/apple-pay/validate-merchant', requireAuth, async (req: AuthRequest, res: Response) => {
  const rl = checkRateLimit(`apple_validate:${req.user!.uid}`, 12, 10 * 60 * 1000);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({ error: 'Too many Apple Pay validation requests.' });
    return;
  }

  const parsed = appleValidateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid Apple Pay validation URL.' });
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(parsed.data.validationURL);
  } catch {
    res.status(400).json({ error: 'Malformed validation URL.' });
    return;
  }

  if (parsedUrl.protocol !== 'https:' || !ALLOWED_APPLE_PAY_HOST_RE.test(parsedUrl.hostname)) {
    res.status(400).json({ error: 'Validation URL must be an official HTTPS Apple Pay gateway host.' });
    return;
  }

  const merchantId = process.env['APPLE_PAY_MERCHANT_ID']?.trim();
  const certPem = process.env['APPLE_PAY_MERCHANT_CERT_PEM']?.trim();
  const keyPem = process.env['APPLE_PAY_MERCHANT_KEY_PEM']?.trim();
  if (!merchantId || !certPem || !keyPem) {
    res.status(503).json({
      error: 'Apple Pay merchant identity credentials are not configured on this server.',
      code: 'APPLE_PAY_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const payload = JSON.stringify({
      merchantIdentifier: merchantId,
      displayName: process.env['APPLE_PAY_DISPLAY_NAME']?.trim() || 'VINTORA',
      initiative: 'web',
      initiativeContext: parsed.data.initiativeContext || req.hostname,
    });
    const sessionData = await new Promise<string>((resolve, reject) => {
      const request = https.request(
        {
          hostname: parsedUrl.hostname,
          port: 443,
          path: parsedUrl.pathname + parsedUrl.search,
          method: 'POST',
          cert: certPem.replace(/\\n/g, '\n'),
          key: keyPem.replace(/\\n/g, '\n'),
          headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) },
          timeout: 8000,
        },
        (response) => {
          let body = '';
          response.on('data', (chunk) => { body += chunk; });
          response.on('end', () => {
            if (response.statusCode && response.statusCode >= 200 && response.statusCode < 300) {
              resolve(body);
            } else {
              reject(new Error(`Apple gateway returned HTTP ${response.statusCode}`));
            }
          });
        },
      );
      request.on('error', reject);
      request.on('timeout', () => { request.destroy(new Error('Apple Pay validation timed out')); });
      request.write(payload);
      request.end();
    });
    res.json(JSON.parse(sessionData));
  } catch (err) {
    console.error('Apple Pay merchant validation failed:', err);
    res.status(502).json({ error: 'Apple Pay merchant session validation failed.' });
  }
});

// 10. Server-Verified Google Pay / Apple Pay Token Authorization (never marks paid on client-only response)
const walletAuthorizeSchema = z.object({
  orderNumber: z.string().trim().min(4).max(60),
  paymentToken: z.string().min(8).max(20000),
  cardNetwork: z.string().trim().max(40).optional().default(''),
  cardLast4: z.string().trim().max(8).optional().default(''),
  idempotencyKey: z.string().trim().min(6).max(100),
});

async function handleWalletAuthorization(walletType: 'google_pay' | 'apple_pay', req: AuthRequest, res: Response) {
  const rl = checkRateLimit(`wallet_auth:${walletType}:${req.user!.uid}`, 10, 10 * 60 * 1000);
  if (!rl.allowed) {
    res.setHeader('Retry-After', String(rl.retryAfterSec));
    res.status(429).json({ error: 'Too many wallet payment attempts. Please wait a moment.' });
    return;
  }

  const parsed = walletAuthorizeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid tokenized wallet payment payload.' });
    return;
  }

  try {
    const user = await upsertUserByUid(req.user!.uid, req.user!.email ?? '');
    const [order] = await db
      .select()
      .from(orders)
      .where(and(eq(orders.orderNumber, parsed.data.orderNumber), eq(orders.userId, user.id)))
      .limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found for your account.' });
      return;
    }

    // Check idempotency key BEFORE calling external processor (prevents duplicate charges & cross-user collision)
    const [existingAttempt] = await db
      .select()
      .from(walletPaymentAttempts)
      .where(eq(walletPaymentAttempts.idempotencyKey, parsed.data.idempotencyKey))
      .limit(1);
    if (existingAttempt) {
      if (existingAttempt.userId !== user.id) {
        res.status(409).json({ error: 'Idempotency key conflict. Please retry with a fresh request.' });
        return;
      }
      if (existingAttempt.status === 'verified') {
        res.json({ verified: true, processorTxId: existingAttempt.processorTxId, paymentStatus: 'paid', deduplicated: true });
        return;
      }
      res.status(409).json({
        error: existingAttempt.failureReason || 'This payment attempt was already processed.',
        status: existingAttempt.status,
        deduplicated: true,
      });
      return;
    }

    const tokenFingerprint = crypto.createHash('sha256').update(parsed.data.paymentToken).digest('hex').slice(0, 32);
    const stripeKey = process.env['STRIPE_SECRET_KEY']?.trim();

    if (!stripeKey) {
      await db
        .insert(walletPaymentAttempts)
        .values({
          orderId: order.id,
          userId: user.id,
          walletType,
          processor: 'unconfigured',
          idempotencyKey: parsed.data.idempotencyKey,
          countryCode: order.shippingCountryCode,
          currency: 'USD',
          amountUsdCents: order.totalCents,
          cardNetwork: parsed.data.cardNetwork.slice(0, 40),
          cardLast4: parsed.data.cardLast4.replace(/\D/g, '').slice(-4),
          tokenFingerprint,
          status: 'awaiting_processor',
          failureReason: 'Live card processor key (STRIPE_SECRET_KEY) is not configured.',
        })
        .onConflictDoNothing();

      res.status(503).json({
        error: `${walletType === 'google_pay' ? 'Google Pay' : 'Apple Pay'} token received, but no live payment processor (STRIPE_SECRET_KEY) is configured on this server. Order was NOT charged or marked paid.`,
        code: 'PROCESSOR_NOT_CONFIGURED',
      });
      return;
    }

    // Attempt server-side Stripe PaymentIntent confirmation with tokenized wallet payment data
    let parsedTokenId = parsed.data.paymentToken;
    try {
      const maybeObj = JSON.parse(parsed.data.paymentToken) as { id?: string };
      if (maybeObj && typeof maybeObj.id === 'string') parsedTokenId = maybeObj.id;
    } catch {
      // keep raw Stripe token ID
    }

    const bodyParams = new URLSearchParams({
      amount: String(order.totalCents),
      currency: 'usd',
      confirm: 'true',
      'payment_method_data[type]': 'card',
      'payment_method_data[card][token]': parsedTokenId,
      'automatic_payment_methods[enabled]': 'true',
      'automatic_payment_methods[allow_redirects]': 'never',
      'metadata[order_number]': order.orderNumber,
      'metadata[wallet_type]': walletType,
    });

    const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Idempotency-Key': parsed.data.idempotencyKey,
      },
      body: bodyParams.toString(),
    });
    const stripeJson = (await stripeRes.json()) as {
      id?: string;
      status?: string;
      error?: { message?: string };
    };

    const succeeded = stripeRes.ok && stripeJson.status === 'succeeded';
    await db
      .insert(walletPaymentAttempts)
      .values({
        orderId: order.id,
        userId: user.id,
        walletType,
        processor: 'stripe',
        idempotencyKey: parsed.data.idempotencyKey,
        countryCode: order.shippingCountryCode,
        currency: 'USD',
        amountUsdCents: order.totalCents,
        cardNetwork: parsed.data.cardNetwork.slice(0, 40),
        cardLast4: parsed.data.cardLast4.replace(/\D/g, '').slice(-4),
        tokenFingerprint,
        processorTxId: stripeJson.id ?? '',
        status: succeeded ? 'verified' : 'failed',
        failureReason: succeeded ? '' : (stripeJson.error?.message ?? `Processor status: ${stripeJson.status ?? 'failed'}`),
      })
      .onConflictDoNothing();

    if (!succeeded) {
      await recordAuditLog(user.id, `${walletType}.failed`, 'order', order.orderNumber, stripeJson.error?.message ?? 'Authorization failed');
      res.status(402).json({ error: stripeJson.error?.message ?? 'Wallet payment authorization failed.' });
      return;
    }

    await db
      .update(orders)
      .set({
        paymentStatus: 'paid',
        status: 'processing',
        paymentReference: stripeJson.id ?? null,
      })
      .where(eq(orders.id, order.id));

    await recordAuditLog(user.id, `${walletType}.verified`, 'order', order.orderNumber, `Stripe PI ${stripeJson.id}`);
    res.json({ verified: true, processorTxId: stripeJson.id, paymentStatus: 'paid' });
  } catch (err) {
    console.error(`${walletType} authorization error:`, err);
    res.status(500).json({ error: 'Unable to verify wallet payment right now.' });
  }
}

paymentExtensionsRouter.post('/google-pay/authorize', requireAuth, (req: AuthRequest, res: Response) => {
  void handleWalletAuthorization('google_pay', req, res);
});

paymentExtensionsRouter.post('/apple-pay/authorize', requireAuth, (req: AuthRequest, res: Response) => {
  void handleWalletAuthorization('apple_pay', req, res);
});
