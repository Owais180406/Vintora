import type { CurrencyCode } from '../types.ts';
import { getGlobalCurrency } from './globalCountries.ts';

export interface CurrencyMetaEntry {
  symbol: string;
  label: string;
  rateFromUsd: number;
  decimals: number;
  locale: string;
}

// Curated reference fallback rates from base USD settlement values.
// Live rates for ~160 ISO 4217 currencies are fetched and cached via GET /api/commerce/rates.
export const CURRENCY_META: Record<string, CurrencyMetaEntry> = {
  USD: { symbol: '$', label: 'USD — US Dollar', rateFromUsd: 1, decimals: 2, locale: 'en-US' },
  PKR: { symbol: 'Rs ', label: 'PKR — Pakistani Rupee', rateFromUsd: 278.5, decimals: 0, locale: 'en-PK' },
  INR: { symbol: '₹', label: 'INR — Indian Rupee', rateFromUsd: 84.5, decimals: 0, locale: 'en-IN' },
  GBP: { symbol: '£', label: 'GBP — British Pound', rateFromUsd: 0.79, decimals: 2, locale: 'en-GB' },
  EUR: { symbol: '€', label: 'EUR — Euro', rateFromUsd: 0.92, decimals: 2, locale: 'en-IE' },
  AED: { symbol: 'AED ', label: 'AED — UAE Dirham', rateFromUsd: 3.67, decimals: 2, locale: 'en-AE' },
  SAR: { symbol: 'SAR ', label: 'SAR — Saudi Riyal', rateFromUsd: 3.75, decimals: 2, locale: 'en-SA' },
  CAD: { symbol: 'C$', label: 'CAD — Canadian Dollar', rateFromUsd: 1.38, decimals: 2, locale: 'en-CA' },
  AUD: { symbol: 'A$', label: 'AUD — Australian Dollar', rateFromUsd: 1.53, decimals: 2, locale: 'en-AU' },
  JPY: { symbol: '¥', label: 'JPY — Japanese Yen', rateFromUsd: 152, decimals: 0, locale: 'ja-JP' },
  CNY: { symbol: '¥', label: 'CNY — Chinese Yuan', rateFromUsd: 7.24, decimals: 2, locale: 'zh-CN' },
  TRY: { symbol: '₺', label: 'TRY — Turkish Lira', rateFromUsd: 34.5, decimals: 2, locale: 'tr-TR' },
  BDT: { symbol: '৳', label: 'BDT — Bangladeshi Taka', rateFromUsd: 119.5, decimals: 0, locale: 'en-BD' },
  MYR: { symbol: 'RM ', label: 'MYR — Malaysian Ringgit', rateFromUsd: 4.45, decimals: 2, locale: 'en-MY' },
  IDR: { symbol: 'Rp ', label: 'IDR — Indonesian Rupiah', rateFromUsd: 15800, decimals: 0, locale: 'id-ID' },
  ZAR: { symbol: 'R ', label: 'ZAR — South African Rand', rateFromUsd: 18.1, decimals: 2, locale: 'en-ZA' },
  BRL: { symbol: 'R$', label: 'BRL — Brazilian Real', rateFromUsd: 5.75, decimals: 2, locale: 'pt-BR' },
  CHF: { symbol: 'CHF ', label: 'CHF — Swiss Franc', rateFromUsd: 0.88, decimals: 2, locale: 'en-CH' },
  SGD: { symbol: 'S$', label: 'SGD — Singapore Dollar', rateFromUsd: 1.34, decimals: 2, locale: 'en-SG' },
  NZD: { symbol: 'NZ$', label: 'NZD — New Zealand Dollar', rateFromUsd: 1.68, decimals: 2, locale: 'en-NZ' },
  KRW: { symbol: '₩', label: 'KRW — South Korean Won', rateFromUsd: 1390, decimals: 0, locale: 'ko-KR' },
  QAR: { symbol: 'QAR ', label: 'QAR — Qatari Riyal', rateFromUsd: 3.64, decimals: 2, locale: 'en-QA' },
  KWD: { symbol: 'KWD ', label: 'KWD — Kuwaiti Dinar', rateFromUsd: 0.307, decimals: 3, locale: 'en-KW' },
  BHD: { symbol: 'BHD ', label: 'BHD — Bahraini Dinar', rateFromUsd: 0.376, decimals: 3, locale: 'en-BH' },
  OMR: { symbol: 'OMR ', label: 'OMR — Omani Rial', rateFromUsd: 0.385, decimals: 3, locale: 'en-OM' },
  EGP: { symbol: 'E£', label: 'EGP — Egyptian Pound', rateFromUsd: 49.5, decimals: 2, locale: 'en-EG' },
  NGN: { symbol: '₦', label: 'NGN — Nigerian Naira', rateFromUsd: 1650, decimals: 0, locale: 'en-NG' },
  MXN: { symbol: 'MX$', label: 'MXN — Mexican Peso', rateFromUsd: 20.1, decimals: 2, locale: 'es-MX' },
};

const ZERO_DECIMAL_CURRENCIES = new Set([
  'JPY', 'KRW', 'VND', 'CLP', 'ISK', 'UGX', 'RWF', 'PYG', 'PKR', 'INR', 'BDT', 'IDR', 'NGN', 'HUF', 'KMF', 'GNF', 'XOF', 'XAF',
]);
const THREE_DECIMAL_CURRENCIES = new Set(['KWD', 'BHD', 'OMR', 'JOD', 'TND', 'IQD', 'LYD']);

export function getCurrencyMeta(currency?: CurrencyCode | null): CurrencyMetaEntry {
  const code = (currency || 'USD').trim().toUpperCase();
  const known = CURRENCY_META[code];
  if (known) return known;
  const global = getGlobalCurrency(code);
  const decimals = ZERO_DECIMAL_CURRENCIES.has(code)
    ? 0
    : THREE_DECIMAL_CURRENCIES.has(code)
      ? 3
      : 2;
  const symbol = global.symbol.length > 2 ? `${global.symbol} ` : global.symbol;
  return {
    symbol,
    label: `${global.code} — ${global.name}`,
    rateFromUsd: 1,
    decimals,
    locale: 'en-US',
  };
}

export function formatMoney(
  priceCentsUsd: number,
  currency: CurrencyCode = 'USD',
  rateOverride?: number,
): string {
  const code = (currency || 'USD').trim().toUpperCase();
  const meta = getCurrencyMeta(code);
  const hasLiveRate = typeof rateOverride === 'number' && Number.isFinite(rateOverride) && rateOverride > 0;
  const rate = hasLiveRate ? rateOverride : meta.rateFromUsd;

  // Avoid misleading 1:1 display if an unmapped currency has no live FX rate yet
  const isUnconvertedFallback = !hasLiveRate && !CURRENCY_META[code] && code !== 'USD';
  const effectiveCode = isUnconvertedFallback ? 'USD' : code;
  const effectiveMeta = isUnconvertedFallback ? CURRENCY_META.USD! : meta;
  const converted = (priceCentsUsd / 100) * (isUnconvertedFallback ? 1 : rate);

  try {
    const formatted = new Intl.NumberFormat(effectiveMeta.locale, {
      minimumFractionDigits: effectiveMeta.decimals,
      maximumFractionDigits: effectiveMeta.decimals,
    }).format(converted);
    return `${effectiveMeta.symbol}${formatted}${isUnconvertedFallback ? '' : ''}`;
  } catch {
    return `${effectiveCode} ${converted.toFixed(effectiveMeta.decimals)}`;
  }
}

export function hasConversionRate(
  currency: CurrencyCode,
  fxRates?: Record<string, number>,
): boolean {
  const code = (currency || 'USD').trim().toUpperCase();
  if (code === 'USD') return true;
  if (fxRates && typeof fxRates[code] === 'number' && fxRates[code]! > 0) return true;
  return Boolean(CURRENCY_META[code]);
}

export function formatOrderStatus(status: string): string {
  const map: Record<string, string> = {
    confirmed_cod: 'Confirmed (Cash on Delivery)',
    pending_payment: 'Awaiting Payment Verification',
    pending_bank_verification: 'Pending Bank Verification',
    pending_crypto_payment: 'Awaiting Crypto Payment',
    processing: 'Preparing Shipment',
    shipped: 'In Transit',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
  };
  return map[status] ?? status;
}

export function formatPaymentStatus(status: string): string {
  const map: Record<string, string> = {
    cod_due: 'Due on Delivery',
    awaiting_provider: 'Provider Setup Required',
    awaiting_payment: 'Awaiting Payment',
    payment_detected: 'Payment Detected',
    confirmation_pending: 'Confirmation Pending',
    pending_verification: 'Pending Manual Verification',
    paid: 'Verified & Paid',
    underpaid: 'Underpaid — Action Required',
    overpaid: 'Overpaid — Refund Review',
    expired: 'Payment Expired',
    failed: 'Payment Failed',
    manual_review_required: 'Manual Review Required',
    rejected: 'Verification Rejected',
    refunded: 'Refunded',
  };
  return map[status] ?? status;
}
