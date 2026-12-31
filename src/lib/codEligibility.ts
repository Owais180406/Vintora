/**
 * Single source of truth for VINTORA Seller-Location-Based Cash on Delivery (COD)
 * eligibility evaluation and shipping provider COD capabilities.
 *
 * Strict security & marketplace invariants:
 * - Default-deny: sellers start with `codEnabled = false` and `codCrossBorderEnabled = false`.
 * - Zero auto-expansion: empty coverage rows means COD is unavailable everywhere.
 * - No cross-border COD unless explicitly enabled by seller AND covered by an active row
 *   AND supported by the shipping provider (none of the built-in carriers support cross-border COD).
 * - No simulated live carrier verification: `providerLiveVerified` is `false` whenever the
 *   carrier's API credential is not configured in the server environment.
 * - Pure TypeScript (no Node-only imports) so it can be reused by server, CLI tests, and types.
 */

export type ShippingProviderId =
  | 'local_courier'
  | 'tcs'
  | 'leopards'
  | 'postex'
  | 'delhivery'
  | 'aramex'
  | 'dhl_express'
  | 'manual_disabled';

export interface ShippingProviderCapability {
  id: ShippingProviderId;
  label: string;
  description: string;
  /** ISO-2 codes where domestic COD is supported, or `['ALL_DOMESTIC']` for seller-managed local courier. */
  supportedCodCountries: string[];
  /** Whether the carrier natively supports cross-border Cash on Delivery collection. */
  supportsCrossBorderCod: boolean;
  /** Server env var required for live carrier API verification, or null if seller-managed/none. */
  requiresEnvKey: string | null;
  note: string;
}

export interface ShippingProviderStatus extends ShippingProviderCapability {
  liveApiConfigured: boolean;
}

export const SHIPPING_PROVIDERS: Record<ShippingProviderId, ShippingProviderCapability> = {
  local_courier: {
    id: 'local_courier',
    label: 'Seller Local Courier',
    description: 'Direct domestic courier dispatch managed by the seller within configured cities/postal areas.',
    supportedCodCountries: ['ALL_DOMESTIC'],
    supportsCrossBorderCod: false,
    requiresEnvKey: null,
    note: 'Uses seller-defined coverage areas only; no external live carrier API check.',
  },
  tcs: {
    id: 'tcs',
    label: 'TCS Courier COD (Pakistan)',
    description: 'Domestic Cash on Delivery within Pakistan via TCS.',
    supportedCodCountries: ['PK'],
    supportsCrossBorderCod: false,
    requiresEnvKey: 'TCS_API_KEY',
    note: 'Domestic PK only. Live API verification activates once TCS_API_KEY is configured.',
  },
  leopards: {
    id: 'leopards',
    label: 'Leopards Courier COD (Pakistan)',
    description: 'Domestic Cash on Delivery within Pakistan via Leopards Courier.',
    supportedCodCountries: ['PK'],
    supportsCrossBorderCod: false,
    requiresEnvKey: 'LEOPARDS_API_KEY',
    note: 'Domestic PK only. Live API verification activates once LEOPARDS_API_KEY is configured.',
  },
  postex: {
    id: 'postex',
    label: 'PostEx COD (Pakistan)',
    description: 'Domestic Cash on Delivery within Pakistan via PostEx.',
    supportedCodCountries: ['PK'],
    supportsCrossBorderCod: false,
    requiresEnvKey: 'POSTEX_API_KEY',
    note: 'Domestic PK only. Live API verification activates once POSTEX_API_KEY is configured.',
  },
  delhivery: {
    id: 'delhivery',
    label: 'Delhivery COD (India)',
    description: 'Domestic Cash on Delivery within India via Delhivery.',
    supportedCodCountries: ['IN'],
    supportsCrossBorderCod: false,
    requiresEnvKey: 'DELHIVERY_API_KEY',
    note: 'Domestic IN only. Live API verification activates once DELHIVERY_API_KEY is configured.',
  },
  aramex: {
    id: 'aramex',
    label: 'Aramex Regional COD (MENA)',
    description: 'Domestic Cash on Delivery within supported MENA countries via Aramex.',
    supportedCodCountries: ['AE', 'SA', 'EG', 'JO', 'KW', 'QA', 'OM', 'BH'],
    supportsCrossBorderCod: false,
    requiresEnvKey: 'ARAMEX_API_KEY',
    note: 'Domestic MENA markets only. Live API verification activates once ARAMEX_API_KEY is configured.',
  },
  dhl_express: {
    id: 'dhl_express',
    label: 'DHL Express (Pre-Paid Only)',
    description: 'International and express courier shipping. Cash on Delivery is not supported.',
    supportedCodCountries: [],
    supportsCrossBorderCod: false,
    requiresEnvKey: 'DHL_API_KEY',
    note: 'DHL Express does not support Cash on Delivery collection on VINTORA.',
  },
  manual_disabled: {
    id: 'manual_disabled',
    label: 'Pre-Paid Only (COD Disabled)',
    description: 'Requires card, bank transfer, wallet, or crypto payment prior to dispatch.',
    supportedCodCountries: [],
    supportsCrossBorderCod: false,
    requiresEnvKey: null,
    note: 'COD is explicitly disabled for shipments using this option.',
  },
};

export const SHIPPING_PROVIDER_IDS = Object.keys(SHIPPING_PROVIDERS) as ShippingProviderId[];

export function getShippingProviderList(
  isKeyConfigured: (envKey: string) => boolean = () => false,
): ShippingProviderStatus[] {
  return SHIPPING_PROVIDER_IDS.map((id) => {
    const cap = SHIPPING_PROVIDERS[id];
    return {
      ...cap,
      liveApiConfigured: cap.requiresEnvKey ? isKeyConfigured(cap.requiresEnvKey) : false,
    };
  });
}

export interface SellerCodProfile {
  id: number;
  storeName: string;
  countryCode: string;
  regionState: string;
  city: string;
  postalCode: string;
  codEnabled: boolean;
  codCrossBorderEnabled: boolean;
  codShippingProvider: string;
}

export interface SellerCodCoverageRecord {
  id: number;
  sellerId: number;
  countryCode: string;
  regionState: string;
  city: string;
  postalPrefixesJson: string;
  shippingProvider: string;
  isActive: boolean;
  notes: string;
}

export interface CodDestinationInput {
  countryCode: string;
  regionState?: string;
  city: string;
  postalCode?: string;
}

export type CodReasonCode =
  | 'eligible'
  | 'missing_destination'
  | 'market_cod_unavailable'
  | 'seller_origin_unverified'
  | 'seller_cod_disabled'
  | 'no_coverage_configured'
  | 'cross_border_disabled'
  | 'country_not_covered'
  | 'region_not_covered'
  | 'city_not_covered'
  | 'postal_not_covered'
  | 'provider_unsupported'
  | 'provider_country_unsupported'
  | 'provider_cross_border_unsupported'
  | 'express_cross_border_unsupported';

export interface SellerShipmentCodResult {
  sellerId: number;
  sellerName: string;
  sellerOrigin: {
    countryCode: string;
    regionState: string;
    city: string;
    postalCode: string;
  };
  isCrossBorder: boolean;
  eligible: boolean;
  reasonCode: CodReasonCode;
  message: string;
  shippingProvider: string;
  providerLabel: string;
  providerSupportsCod: boolean;
  providerLiveVerified: boolean;
  matchedCoverageId: number | null;
  itemTitles: string[];
}

export interface CartCodEligibilityResult {
  allEligible: boolean;
  partialEligible: boolean;
  anyEligible: boolean;
  marketCodAvailable: boolean;
  destination: {
    countryCode: string;
    regionState: string;
    city: string;
    postalCode: string;
  };
  shippingMethod: string;
  shipments: SellerShipmentCodResult[];
  summaryMessage: string;
  evaluatedAt: string;
}

export function normalizeText(value: string | undefined | null): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

export function normalizeCountryCode(value: string | undefined | null): string {
  return (value ?? '').trim().toUpperCase();
}

export function normalizePostal(value: string | undefined | null): string {
  return (value ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Validates a list of postal patterns entered by a seller.
 * Supported formats:
 * - Exact code: e.g. `75500`, `SW1A1AA`
 * - Prefix wildcard: e.g. `75*`, `SW1*`
 * - Numeric range: e.g. `74000-75999`
 */
export function validatePostalPatterns(rawPatterns: string[]): {
  valid: boolean;
  normalized: string[];
  invalidEntries: string[];
} {
  const normalized: string[] = [];
  const invalidEntries: string[] = [];

  for (const raw of rawPatterns) {
    const cleaned = normalizePostal(raw);
    if (!cleaned) continue;

    if (/^[A-Z0-9]{2,12}$/.test(cleaned)) {
      normalized.push(cleaned);
    } else if (/^[A-Z0-9]{1,10}\*$/.test(cleaned)) {
      normalized.push(cleaned);
    } else if (/^\d{2,10}-\d{2,10}$/.test(cleaned)) {
      const [startStr, endStr] = cleaned.split('-');
      const start = Number(startStr);
      const end = Number(endStr);
      if (Number.isFinite(start) && Number.isFinite(end) && start <= end) {
        normalized.push(`${startStr}-${endStr}`);
      } else {
        invalidEntries.push(raw);
      }
    } else {
      invalidEntries.push(raw);
    }
  }

  return {
    valid: invalidEntries.length === 0,
    normalized: Array.from(new Set(normalized)),
    invalidEntries,
  };
}

export function parsePostalPrefixesJson(rawJson: string | undefined | null): string[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is string => typeof entry === 'string')
      .map((entry) => normalizePostal(entry))
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function matchPostalPattern(postalCode: string, patterns: string[]): boolean {
  if (patterns.length === 0) return true;
  const normalizedPostal = normalizePostal(postalCode);
  if (!normalizedPostal) return false;

  for (const rawPattern of patterns) {
    const pattern = normalizePostal(rawPattern);
    if (!pattern) continue;

    if (pattern.endsWith('*')) {
      const prefix = pattern.slice(0, -1);
      if (prefix && normalizedPostal.startsWith(prefix)) return true;
      continue;
    }

    if (pattern.includes('-')) {
      const [startStr, endStr] = pattern.split('-');
      if (
        startStr &&
        endStr &&
        /^\d+$/.test(startStr) &&
        /^\d+$/.test(endStr) &&
        /^\d+$/.test(normalizedPostal)
      ) {
        const val = Number(normalizedPostal);
        const start = Number(startStr);
        const end = Number(endStr);
        if (val >= start && val <= end) return true;
      }
      continue;
    }

    if (normalizedPostal === pattern) return true;
  }

  return false;
}

export function getProviderCapability(providerId: string): ShippingProviderCapability | null {
  const key = providerId.trim().toLowerCase() as ShippingProviderId;
  return SHIPPING_PROVIDERS[key] ?? null;
}

export function evaluateSellerShipmentCod(params: {
  seller: SellerCodProfile;
  coverageRows: SellerCodCoverageRecord[];
  destination: CodDestinationInput;
  marketCodAvailable: boolean;
  requestedShippingMethod?: string;
  itemTitles?: string[];
  isKeyConfigured?: (envKey: string) => boolean;
}): SellerShipmentCodResult {
  const {
    seller,
    coverageRows,
    destination,
    marketCodAvailable,
    requestedShippingMethod = 'standard',
    itemTitles = [],
    isKeyConfigured = () => false,
  } = params;

  const originCountry = normalizeCountryCode(seller.countryCode);
  const originRegion = (seller.regionState ?? '').trim();
  const originCity = (seller.city ?? '').trim();
  const originPostal = (seller.postalCode ?? '').trim();

  const destCountry = normalizeCountryCode(destination.countryCode);
  const destRegion = normalizeText(destination.regionState);
  const destCity = normalizeText(destination.city);
  const destPostal = normalizePostal(destination.postalCode);

  const isCrossBorder = Boolean(originCountry && destCountry && originCountry !== destCountry);
  const defaultProviderCap = getProviderCapability(seller.codShippingProvider);
  const defaultProviderLabel = defaultProviderCap?.label ?? (seller.codShippingProvider || 'Unknown carrier');
  const defaultProviderLive = defaultProviderCap?.requiresEnvKey
    ? isKeyConfigured(defaultProviderCap.requiresEnvKey)
    : false;

  const fail = (
    reasonCode: CodReasonCode,
    message: string,
    providerId = seller.codShippingProvider,
    providerLabel = defaultProviderLabel,
    providerSupportsCod = false,
    providerLiveVerified = defaultProviderLive,
  ): SellerShipmentCodResult => ({
    sellerId: seller.id,
    sellerName: seller.storeName,
    sellerOrigin: {
      countryCode: originCountry,
      regionState: originRegion,
      city: originCity,
      postalCode: originPostal,
    },
    isCrossBorder,
    eligible: false,
    reasonCode,
    message,
    shippingProvider: providerId,
    providerLabel,
    providerSupportsCod,
    providerLiveVerified,
    matchedCoverageId: null,
    itemTitles,
  });

  // 1. Verified destination required
  if (!destCountry || destCountry.length < 2 || !destCity || destCity.length < 2) {
    return fail(
      'missing_destination',
      'Enter a delivery country and city to verify Cash on Delivery availability.',
    );
  }

  // 2. Market-level COD eligibility
  if (!marketCodAvailable) {
    return fail(
      'market_cod_unavailable',
      `Cash on Delivery is not available in destination market ${destCountry}.`,
    );
  }

  // 3. Seller origin must be verified/configured
  if (!originCountry || originCountry.length < 2 || !originCity) {
    return fail(
      'seller_origin_unverified',
      `${seller.storeName} has not completed origin location setup, so COD is unavailable.`,
    );
  }

  // 4. Seller COD master toggle (default false)
  if (!seller.codEnabled) {
    return fail(
      'seller_cod_disabled',
      `${seller.storeName} does not accept Cash on Delivery for this storefront.`,
    );
  }

  // 5. Strict default: zero active coverage rows = COD unavailable everywhere
  const activeRows = coverageRows.filter((row) => row.isActive);
  if (activeRows.length === 0) {
    return fail(
      'no_coverage_configured',
      `${seller.storeName} has not configured any active COD delivery areas yet.`,
    );
  }

  // 6. Cross-border COD strictly blocked unless explicitly enabled
  if (isCrossBorder && !seller.codCrossBorderEnabled) {
    return fail(
      'cross_border_disabled',
      `Cross-border Cash on Delivery is unavailable for shipments from ${originCity}, ${originCountry} to ${destCountry}.`,
    );
  }

  if (isCrossBorder && requestedShippingMethod === 'express') {
    return fail(
      'express_cross_border_unsupported',
      'International express shipping does not support Cash on Delivery.',
    );
  }

  // 7. Country match
  const countryRows = activeRows.filter(
    (row) => normalizeCountryCode(row.countryCode) === destCountry,
  );
  if (countryRows.length === 0) {
    return fail(
      'country_not_covered',
      `${seller.storeName} (shipping from ${originCity}, ${originCountry}) does not offer COD in ${destCountry}.`,
    );
  }

  // 8. Optional region/state match (if rule specifies a region)
  const regionRows = countryRows.filter((row) => {
    const ruleRegion = normalizeText(row.regionState);
    if (!ruleRegion) return true;
    return destRegion.length > 0 && ruleRegion === destRegion;
  });
  if (regionRows.length === 0) {
    return fail(
      'region_not_covered',
      `${seller.storeName} only offers COD in specific regions of ${destCountry}; your selected state/province is not covered.`,
    );
  }

  // 9. City match (strict: never auto-expands to whole country without explicit city or postal prefixes)
  const cityMatchedRows = regionRows.filter((row) => {
    const ruleCity = normalizeText(row.city);
    const patterns = parsePostalPrefixesJson(row.postalPrefixesJson);
    if (!ruleCity) {
      // Only permit empty city when explicit postal code prefixes/ranges narrow the zone.
      return patterns.length > 0;
    }
    return ruleCity === destCity;
  });
  if (cityMatchedRows.length === 0) {
    return fail(
      'city_not_covered',
      `${seller.storeName} does not offer Cash on Delivery to ${destination.city.trim()}, ${destCountry}.`,
    );
  }

  // 10. Postal code prefix/range/exact match (when rule specifies postal patterns)
  const matchedRow =
    cityMatchedRows.find((row) => {
      const patterns = parsePostalPrefixesJson(row.postalPrefixesJson);
      return matchPostalPattern(destPostal, patterns);
    }) ?? null;

  if (!matchedRow) {
    const hasPostal = destPostal.length > 0;
    return fail(
      'postal_not_covered',
      hasPostal
        ? `Postal code ${destPostal} in ${destination.city.trim()} is outside ${seller.storeName}'s COD coverage.`
        : `Enter a postal code to verify COD coverage for ${seller.storeName} in ${destination.city.trim()}.`,
    );
  }

  // 11. Shipping provider COD capability check
  const effectiveProviderId = (matchedRow.shippingProvider || seller.codShippingProvider || '').trim().toLowerCase();
  const providerCap = getProviderCapability(effectiveProviderId);
  if (!providerCap) {
    return fail(
      'provider_unsupported',
      `Shipping provider "${effectiveProviderId || 'unknown'}" is not recognized for COD verification.`,
      effectiveProviderId,
      effectiveProviderId || 'Unknown carrier',
      false,
      false,
    );
  }

  const providerLiveVerified = providerCap.requiresEnvKey
    ? isKeyConfigured(providerCap.requiresEnvKey)
    : false;

  if (isCrossBorder && !providerCap.supportsCrossBorderCod) {
    return fail(
      'provider_cross_border_unsupported',
      `${providerCap.label} does not support cross-border Cash on Delivery from ${originCountry} to ${destCountry}.`,
      providerCap.id,
      providerCap.label,
      false,
      providerLiveVerified,
    );
  }

  const supportsDomesticCountry =
    providerCap.supportedCodCountries.includes('ALL_DOMESTIC') && !isCrossBorder
      ? true
      : providerCap.supportedCodCountries.includes(destCountry);

  if (!supportsDomesticCountry) {
    return fail(
      'provider_country_unsupported',
      `${providerCap.label} does not support Cash on Delivery in ${destCountry}.`,
      providerCap.id,
      providerCap.label,
      false,
      providerLiveVerified,
    );
  }

  const carrierNote = providerLiveVerified
    ? 'Live carrier API active.'
    : providerCap.requiresEnvKey
      ? `Rule-matched (live ${providerCap.label} API check inactive until ${providerCap.requiresEnvKey} is configured).`
      : 'Rule-matched against seller local courier coverage.';

  return {
    sellerId: seller.id,
    sellerName: seller.storeName,
    sellerOrigin: {
      countryCode: originCountry,
      regionState: originRegion,
      city: originCity,
      postalCode: originPostal,
    },
    isCrossBorder,
    eligible: true,
    reasonCode: 'eligible',
    message: `COD available from ${originCity}, ${originCountry} via ${providerCap.label}. ${carrierNote}`,
    shippingProvider: providerCap.id,
    providerLabel: providerCap.label,
    providerSupportsCod: true,
    providerLiveVerified,
    matchedCoverageId: matchedRow.id,
    itemTitles,
  };
}

export function evaluateCartCodEligibility(params: {
  shipmentsInput: Array<{
    seller: SellerCodProfile;
    coverageRows: SellerCodCoverageRecord[];
    itemTitles: string[];
  }>;
  destination: CodDestinationInput;
  marketCodAvailable: boolean;
  requestedShippingMethod?: string;
  isKeyConfigured?: (envKey: string) => boolean;
}): CartCodEligibilityResult {
  const {
    shipmentsInput,
    destination,
    marketCodAvailable,
    requestedShippingMethod = 'standard',
    isKeyConfigured = () => false,
  } = params;

  const shipments = shipmentsInput.map((entry) =>
    evaluateSellerShipmentCod({
      seller: entry.seller,
      coverageRows: entry.coverageRows,
      destination,
      marketCodAvailable,
      requestedShippingMethod,
      itemTitles: entry.itemTitles,
      isKeyConfigured,
    }),
  );

  const eligibleCount = shipments.filter((s) => s.eligible).length;
  const anyEligible = eligibleCount > 0;
  const allEligible = shipments.length > 0 && eligibleCount === shipments.length;
  const partialEligible = shipments.length > 1 && anyEligible && !allEligible;

  let summaryMessage = '';
  if (shipments.length === 0) {
    summaryMessage = 'Your bag is empty — add items to check Cash on Delivery eligibility.';
  } else if (allEligible) {
    summaryMessage =
      shipments.length === 1
        ? `Cash on Delivery is available for your shipment from ${shipments[0]!.sellerName}.`
        : `Cash on Delivery is available for all ${shipments.length} seller shipments.`;
  } else if (partialEligible) {
    const blockedNames = shipments
      .filter((s) => !s.eligible)
      .map((s) => s.sellerName)
      .join(', ');
    summaryMessage = `Whole-order Cash on Delivery is unavailable because some shipments are ineligible (${blockedNames}). Choose an advance payment method or remove ineligible items.`;
  } else {
    summaryMessage =
      shipments[0]?.message ??
      'Cash on Delivery is not available for the selected delivery address and seller shipments.';
  }

  return {
    allEligible,
    partialEligible,
    anyEligible,
    marketCodAvailable,
    destination: {
      countryCode: normalizeCountryCode(destination.countryCode),
      regionState: (destination.regionState ?? '').trim(),
      city: (destination.city ?? '').trim(),
      postalCode: (destination.postalCode ?? '').trim(),
    },
    shippingMethod: requestedShippingMethod,
    shipments,
    summaryMessage,
    evaluatedAt: new Date().toISOString(),
  };
}
