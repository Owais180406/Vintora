import countries from 'world-countries';

export interface GlobalCurrencyOption {
  code: string;
  name: string;
  symbol: string;
}

export interface GlobalCountry {
  code: string; // ISO 3166-1 alpha-2, e.g. 'PK'
  code3: string; // ISO 3166-1 alpha-3, e.g. 'PAK'
  name: string;
  officialName: string;
  flag: string;
  region: string;
  subregion: string;
  currencyCode: string; // Primary ISO 4217 currency code
  currencyName: string;
  currencySymbol: string;
  allCurrencies: GlobalCurrencyOption[];
  languages: Array<{ code: string; name: string }>;
  callingCode: string;
  hasLocalGroceryCatalog: boolean;
  hasLocalFoodCatalog: boolean;
  isConfiguredMarket: boolean;
}

const LOCAL_CATALOG_HUBS = new Set(['PK', 'IN', 'US', 'GB', 'AE']);
const CONFIGURED_MARKETS = new Set(['PK', 'IN', 'US', 'GB', 'AE', 'DE', 'SA', 'CA', 'AU']);
const PRIORITY_CODES = ['PK', 'IN', 'US', 'GB', 'AE', 'SA', 'CA', 'AU', 'DE', 'FR', 'JP', 'CN', 'TR', 'BD', 'MY', 'ID', 'ZA', 'BR'];
const RECENT_COUNTRIES_KEY = 'vintora_recent_countries_v1';

// Normalize world-countries into a clean, fast, searchable global registry.
// Country and currency are kept as separate fields so shared currencies (EUR, USD, XOF, etc.) work accurately.
const RAW_COUNTRIES: GlobalCountry[] = countries
  .filter((c) => c.cca2 && c.cca2.length === 2 && c.name?.common)
  .map((c) => {
    const currencyEntries = Object.entries(c.currencies ?? {}) as Array<
      [string, { name?: string; symbol?: string }]
    >;
    const allCurrencies: GlobalCurrencyOption[] =
      currencyEntries.length > 0
        ? currencyEntries.map(([code, meta]) => ({
            code: code.toUpperCase(),
            name: meta?.name || code.toUpperCase(),
            symbol: meta?.symbol || code.toUpperCase(),
          }))
        : [{ code: 'USD', name: 'United States dollar', symbol: '$' }];

    const primary = allCurrencies[0]!;
    const langEntries = Object.entries(c.languages ?? {}) as Array<[string, string]>;
    const root = c.idd?.root ?? '';
    const suffix = c.idd?.suffixes?.[0] ?? '';

    const code = c.cca2.toUpperCase();
    return {
      code,
      code3: (c.cca3 || '').toUpperCase(),
      name: c.name.common,
      officialName: c.name.official || c.name.common,
      flag: c.flag || '',
      region: c.region || 'Other',
      subregion: c.subregion || '',
      currencyCode: primary.code,
      currencyName: primary.name,
      currencySymbol: primary.symbol,
      allCurrencies,
      languages: langEntries.map(([langCode, langName]) => ({
        code: langCode,
        name: langName,
      })),
      callingCode: root ? `${root}${suffix}` : '',
      hasLocalGroceryCatalog: LOCAL_CATALOG_HUBS.has(code),
      hasLocalFoodCatalog: LOCAL_CATALOG_HUBS.has(code),
      isConfiguredMarket: CONFIGURED_MARKETS.has(code),
    };
  })
  .sort((a, b) => a.name.localeCompare(b.name));

export const GLOBAL_COUNTRIES: GlobalCountry[] = RAW_COUNTRIES;

const COUNTRY_BY_CODE = new Map<string, GlobalCountry>(
  GLOBAL_COUNTRIES.map((c) => [c.code, c]),
);

export const POPULAR_COUNTRIES: GlobalCountry[] = PRIORITY_CODES
  .map((code) => COUNTRY_BY_CODE.get(code))
  .filter((c): c is GlobalCountry => Boolean(c));

// Build a deduplicated worldwide currency registry with representative country counts
export interface GlobalCurrencyEntry {
  code: string;
  name: string;
  symbol: string;
  countryCount: number;
  sampleFlag: string;
  sampleCountry: string;
}

const currencyAccumulator = new Map<string, GlobalCurrencyEntry>();
for (const country of GLOBAL_COUNTRIES) {
  for (const cur of country.allCurrencies) {
    const existing = currencyAccumulator.get(cur.code);
    if (existing) {
      existing.countryCount += 1;
    } else {
      currencyAccumulator.set(cur.code, {
        code: cur.code,
        name: cur.name,
        symbol: cur.symbol,
        countryCount: 1,
        sampleFlag: country.flag,
        sampleCountry: country.name,
      });
    }
  }
}

export const GLOBAL_CURRENCIES: GlobalCurrencyEntry[] = Array.from(
  currencyAccumulator.values(),
).sort((a, b) => a.code.localeCompare(b.code));

export const CURRENCY_BY_CODE = new Map<string, GlobalCurrencyEntry>(
  GLOBAL_CURRENCIES.map((c) => [c.code, c]),
);

export function getGlobalCountry(code?: string | null): GlobalCountry {
  const key = (code || 'US').trim().toUpperCase();
  return COUNTRY_BY_CODE.get(key) ?? COUNTRY_BY_CODE.get('US') ?? GLOBAL_COUNTRIES[0]!;
}

export function getGlobalCurrency(code?: string | null): GlobalCurrencyEntry {
  const key = (code || 'USD').trim().toUpperCase();
  return (
    CURRENCY_BY_CODE.get(key) ??
    CURRENCY_BY_CODE.get('USD') ?? {
      code: 'USD',
      name: 'United States dollar',
      symbol: '$',
      countryCount: 1,
      sampleFlag: '🇺🇸',
      sampleCountry: 'United States',
    }
  );
}

/**
 * Search across country name, official name, ISO2/ISO3 codes, currency code, currency name, symbol, and region.
 */
export function searchGlobalCountries(query: string): GlobalCountry[] {
  const q = query.trim().toLowerCase();
  if (!q) {
    // Popular markets first, then all remaining alphabetically
    const popularSet = new Set(PRIORITY_CODES);
    return [
      ...POPULAR_COUNTRIES,
      ...GLOBAL_COUNTRIES.filter((c) => !popularSet.has(c.code)),
    ];
  }

  const scored: Array<{ country: GlobalCountry; score: number }> = [];
  for (const country of GLOBAL_COUNTRIES) {
    const nameL = country.name.toLowerCase();
    const officialL = country.officialName.toLowerCase();
    const codeL = country.code.toLowerCase();
    const code3L = country.code3.toLowerCase();
    const regionL = country.region.toLowerCase();
    const curMatches = country.allCurrencies.some(
      (cur) =>
        cur.code.toLowerCase().includes(q) ||
        cur.name.toLowerCase().includes(q) ||
        cur.symbol.toLowerCase() === q,
    );

    let score = 0;
    if (codeL === q) score = 100;
    else if (country.currencyCode.toLowerCase() === q) score = 90;
    else if (nameL.startsWith(q)) score = 85;
    else if (codeL.startsWith(q) || code3L === q) score = 75;
    else if (nameL.includes(q)) score = 65;
    else if (curMatches) score = 55;
    else if (officialL.includes(q)) score = 40;
    else if (regionL.includes(q)) score = 20;

    if (score > 0) {
      if (country.hasLocalGroceryCatalog) score += 8;
      else if (country.isConfiguredMarket) score += 4;
      scored.push({ country, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.country.name.localeCompare(b.country.name));
  return scored.map((s) => s.country);
}

export function searchGlobalCurrencies(query: string): GlobalCurrencyEntry[] {
  const q = query.trim().toLowerCase();
  const priority = ['USD', 'PKR', 'INR', 'GBP', 'EUR', 'AED', 'SAR', 'CAD', 'AUD', 'JPY', 'CNY', 'TRY', 'BDT', 'MYR', 'IDR', 'ZAR', 'BRL'];
  if (!q) {
    const pSet = new Set(priority);
    return [
      ...priority.map((c) => CURRENCY_BY_CODE.get(c)).filter((x): x is GlobalCurrencyEntry => Boolean(x)),
      ...GLOBAL_CURRENCIES.filter((c) => !pSet.has(c.code)),
    ];
  }

  return GLOBAL_CURRENCIES.filter(
    (c) =>
      c.code.toLowerCase().includes(q) ||
      c.name.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q),
  ).sort((a, b) => {
    const aExact = a.code.toLowerCase() === q ? 1 : 0;
    const bExact = b.code.toLowerCase() === q ? 1 : 0;
    if (aExact !== bExact) return bExact - aExact;
    const aStarts = a.code.toLowerCase().startsWith(q) ? 1 : 0;
    const bStarts = b.code.toLowerCase().startsWith(q) ? 1 : 0;
    if (aStarts !== bStarts) return bStarts - aStarts;
    return a.code.localeCompare(b.code);
  });
}

export function readRecentCountries(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(RECENT_COUNTRIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((code): code is string => typeof code === 'string' && COUNTRY_BY_CODE.has(code.toUpperCase()))
      .map((code) => code.toUpperCase())
      .slice(0, 6);
  } catch {
    return [];
  }
}

export function pushRecentCountry(code: string): string[] {
  if (typeof window === 'undefined') return [];
  const norm = code.trim().toUpperCase();
  if (!COUNTRY_BY_CODE.has(norm)) return readRecentCountries();
  const next = [norm, ...readRecentCountries().filter((c) => c !== norm)].slice(0, 6);
  try {
    window.localStorage.setItem(RECENT_COUNTRIES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function clearRecentCountries(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(RECENT_COUNTRIES_KEY);
  } catch {
    // Ignore
  }
}

/** Suggest a display language code without ever auto-switching the user's preference. */
export function getSuggestedLanguageForCountry(code: string): { code: string; label: string } | null {
  const map: Record<string, { code: string; label: string }> = {
    PK: { code: 'ur', label: 'Urdu (اردو)' },
    IN: { code: 'hi', label: 'Hindi (हिन्दी)' },
    AE: { code: 'ar', label: 'Arabic (العربية)' },
    SA: { code: 'ar', label: 'Arabic (العربية)' },
    EG: { code: 'ar', label: 'Arabic (العربية)' },
    DE: { code: 'de', label: 'German (Deutsch)' },
    AT: { code: 'de', label: 'German (Deutsch)' },
    CH: { code: 'de', label: 'German (Deutsch)' },
    FR: { code: 'fr', label: 'French (Français)' },
    ES: { code: 'es', label: 'Spanish (Español)' },
    MX: { code: 'es', label: 'Spanish (Español)' },
    IT: { code: 'it', label: 'Italian (Italiano)' },
    PT: { code: 'pt', label: 'Portuguese (Português)' },
    BR: { code: 'pt', label: 'Portuguese (Português)' },
    TR: { code: 'tr', label: 'Turkish (Türkçe)' },
    JP: { code: 'ja', label: 'Japanese (日本語)' },
    CN: { code: 'zh', label: 'Chinese (中文)' },
  };
  return map[code.toUpperCase()] ?? null;
}
