import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  ChevronDown,
  Clock,
  Globe,
  Info,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearRecentCountries,
  getGlobalCountry,
  getGlobalCurrency,
  getSuggestedLanguageForCountry,
  pushRecentCountry,
  readRecentCountries,
  searchGlobalCountries,
  searchGlobalCurrencies,
  type GlobalCountry,
} from '../lib/globalCountries.ts';
import type { CurrencyCode } from '../types.ts';

interface CountryCurrencySelectorProps {
  countryCode: string;
  currency?: CurrencyCode;
  onCountryChange: (code: string) => void;
  onCurrencyChange?: (code: CurrencyCode) => void;
  /** Optional callback if user explicitly clicks a suggested language button (never auto-switched) */
  onSuggestLanguage?: (langCode: string) => void;
  mode?: 'country' | 'currency' | 'both';
  /** Visual variant for the trigger button */
  variant?: 'header-dark' | 'footer-dark' | 'welcome-dark' | 'surface' | 'compact-dark';
  label?: string;
  className?: string;
  disabled?: boolean;
  /** Optional note shown inside modal explaining currency display vs settlement */
  settlementCurrency?: string;
}

export function CountryCurrencySelector({
  countryCode,
  currency,
  onCountryChange,
  onCurrencyChange,
  onSuggestLanguage,
  mode = 'both',
  variant = 'header-dark',
  label,
  className = '',
  disabled = false,
  settlementCurrency = 'USD',
}: CountryCurrencySelectorProps) {
  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'country' | 'currency'>(
    mode === 'currency' ? 'currency' : 'country',
  );
  const [query, setQuery] = useState('');
  const [recentCodes, setRecentCodes] = useState<string[]>([]);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const selectedCountry = useMemo(() => getGlobalCountry(countryCode), [countryCode]);
  const effectiveCurrencyCode = (currency || selectedCountry.currencyCode).toUpperCase();
  const selectedCurrency = useMemo(
    () => getGlobalCurrency(effectiveCurrencyCode),
    [effectiveCurrencyCode],
  );
  const suggestedLang = useMemo(
    () => getSuggestedLanguageForCountry(selectedCountry.code),
    [selectedCountry.code],
  );

  useEffect(() => {
    if (!open) return;
    setRecentCodes(readRecentCountries());
    setQuery('');
    setHighlightIdx(0);
    setActiveTab(mode === 'currency' ? 'currency' : 'country');
    const t = setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => clearTimeout(t);
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const recentCountries = useMemo(
    () => recentCodes.map((c) => getGlobalCountry(c)),
    [recentCodes],
  );

  const countryResults = useMemo(() => searchGlobalCountries(query), [query]);
  const currencyResults = useMemo(() => searchGlobalCurrencies(query), [query]);

  const activeListCount = activeTab === 'country' ? countryResults.length : currencyResults.length;

  useEffect(() => {
    setHighlightIdx(0);
  }, [query, activeTab]);

  const selectCountry = (country: GlobalCountry) => {
    const nextRecent = pushRecentCountry(country.code);
    setRecentCodes(nextRecent);
    onCountryChange(country.code);
    setOpen(false);
  };

  const selectCurrency = (code: string) => {
    onCurrencyChange?.(code);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (activeListCount === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(activeListCount - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeTab === 'country') {
        const picked = countryResults[highlightIdx];
        if (picked) selectCountry(picked);
      } else {
        const picked = currencyResults[highlightIdx];
        if (picked) selectCurrency(picked.code);
      }
    }
  };

  const triggerClasses = (() => {
    switch (variant) {
      case 'header-dark':
        return 'inline-flex items-center gap-1.5 rounded-[4px] border border-[#3D3027] bg-[#211A15] hover:border-[#C9A46B]/70 hover:bg-[#2A211B] px-2.5 py-1.5 text-[11px] font-medium text-[#F7F3EC] transition-colors whitespace-nowrap shrink-0';
      case 'compact-dark':
        return 'inline-flex items-center justify-between gap-1.5 w-full rounded-[4px] border border-[#4E433A] bg-[#2B211B] hover:border-[#C9A46B]/70 px-2.5 py-1.5 text-[11px] font-medium text-[#F7F3EC] transition-colors';
      case 'footer-dark':
        return 'inline-flex items-center justify-between gap-2.5 min-w-[210px] rounded-[4px] border border-[#C9A46B]/35 bg-[#211A15] hover:border-[#DFC08A] hover:bg-[#2A211B] px-3 py-2 text-xs font-medium text-[#F7F3EC] transition-colors';
      case 'welcome-dark':
        return 'inline-flex items-center justify-between gap-2 w-full min-h-[44px] rounded-[4px] border border-[#C9A46B]/35 bg-[#211A15] hover:border-[#DFC08A] hover:bg-[#2A211B] px-3 py-2 text-xs font-medium text-[#F7F3EC] transition-colors';
      case 'surface':
      default:
        return 'inline-flex items-center justify-between gap-2 w-full min-h-[42px] rounded-[4px] border border-[#D4C5AE] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] hover:border-[#8A653A] dark:hover:border-[#C9A46B] px-3 py-2 text-xs font-medium text-[#16120F] dark:text-[#F7F3EC] transition-colors';
    }
  })();

  const triggerContent =
    mode === 'currency' ? (
      <>
        <span className="truncate">
          {selectedCurrency.code}{' '}
          <span className="opacity-75">({selectedCurrency.symbol.trim()})</span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 opacity-75 shrink-0" />
      </>
    ) : variant === 'header-dark' ? (
      <>
        <span className="text-sm leading-none" aria-hidden="true">
          {selectedCountry.flag}
        </span>
        <span className="text-[#E7CE9F]">{selectedCountry.code}</span>
        <span className="text-[#8F7D6A]">·</span>
        <span className="text-[#F7F3EC]">{effectiveCurrencyCode}</span>
        <ChevronDown className="w-3 h-3 text-[#C9A46B] shrink-0" />
      </>
    ) : (
      <>
        <span className="inline-flex items-center gap-2 min-w-0 truncate">
          <span className="text-base leading-none shrink-0" aria-hidden="true">
            {selectedCountry.flag}
          </span>
          <span className="truncate">
            {selectedCountry.name}
            <span className="opacity-75"> · {effectiveCurrencyCode}</span>
          </span>
        </span>
        <ChevronDown className="w-3.5 h-3.5 opacity-75 shrink-0" />
      </>
    );

  const modal =
    typeof document !== 'undefined'
      ? createPortal(
          <AnimatePresence>
            {open && (
              <div
                className="fixed inset-0 z-[140] flex items-end sm:items-center justify-center p-0 sm:p-4"
                role="dialog"
                aria-modal="true"
                aria-label={mode === 'currency' ? 'Select display currency' : 'Select country and currency'}
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  onClick={() => setOpen(false)}
                  className="fixed inset-0 bg-[#0D0A08]/75 backdrop-blur-[2px]"
                />

                <motion.div
                  initial={{ opacity: 0, y: 20, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 16, scale: 0.98 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 w-full sm:max-w-lg max-h-[88vh] sm:max-h-[82vh] flex flex-col rounded-t-[10px] sm:rounded-[8px] border border-[#C9A46B]/40 bg-[#FCFBF8] dark:bg-[#191410] text-[#16120F] dark:text-[#F7F3EC] shadow-2xl overflow-hidden"
                >
                  {/* Header */}
                  <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[#E1D7C7] dark:border-[#342921] bg-[#F5EFE6] dark:bg-[#14100D] shrink-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#8A653A] dark:text-[#DFC08A] inline-flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5" />
                          Worldwide Markets
                        </p>
                        <h2 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
                          {activeTab === 'currency'
                            ? 'Select Display Currency'
                            : 'Select Country & Currency'}
                        </h2>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpen(false)}
                        className="p-2 rounded-[4px] border border-[#D4C5AE] dark:border-[#3D3027] text-[#4E433A] dark:text-[#D6CBB9] hover:text-[#16120F] dark:hover:text-white hover:bg-[#EAE1D3] dark:hover:bg-[#2B211B] transition-colors shrink-0"
                        aria-label="Close selector"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {/* Separate Country & Currency tabs when mode === 'both' */}
                    {mode === 'both' && onCurrencyChange && (
                      <div className="mt-3 grid grid-cols-2 gap-1.5 p-1 rounded-[5px] bg-[#E8DFD1] dark:bg-[#241D17]">
                        <button
                          type="button"
                          onClick={() => setActiveTab('country')}
                          className={`py-1.5 px-3 text-xs font-medium rounded-[4px] transition-colors ${
                            activeTab === 'country'
                              ? 'bg-[#16120F] text-[#DFC08A] dark:bg-[#DFC08A] dark:text-[#16120F] shadow-sm'
                              : 'text-[#4E433A] dark:text-[#CBBFAE] hover:text-[#16120F] dark:hover:text-white'
                          }`}
                        >
                          Country ({selectedCountry.code})
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveTab('currency')}
                          className={`py-1.5 px-3 text-xs font-medium rounded-[4px] transition-colors ${
                            activeTab === 'currency'
                              ? 'bg-[#16120F] text-[#DFC08A] dark:bg-[#DFC08A] dark:text-[#16120F] shadow-sm'
                              : 'text-[#4E433A] dark:text-[#CBBFAE] hover:text-[#16120F] dark:hover:text-white'
                          }`}
                        >
                          Currency ({effectiveCurrencyCode})
                        </button>
                      </div>
                    )}

                    {/* Search input */}
                    <div className="relative mt-3">
                      <Search className="w-4 h-4 text-[#7D6C5D] dark:text-[#B5A796] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={searchInputRef}
                        type="search"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Search country or currency..."
                        className="w-full pl-9 pr-9 py-2.5 text-sm rounded-[5px] border border-[#CBBBA3] dark:border-[#493A2E] bg-white dark:bg-[#211A15] text-[#16120F] dark:text-[#F7F3EC] placeholder:text-[#7D6C5D] dark:placeholder:text-[#9E8F7E] focus:outline-none focus:border-[#8A653A] dark:focus:border-[#DFC08A] focus:ring-2 focus:ring-[#C9A46B]/25"
                        aria-label="Search country or currency"
                      />
                      {query && (
                        <button
                          type="button"
                          onClick={() => setQuery('')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-[#7D6C5D] dark:text-[#B5A796] hover:text-[#16120F] dark:hover:text-white"
                          aria-label="Clear search"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Body */}
                  <div ref={listRef} className="flex-1 overflow-y-auto px-3 py-2.5 space-y-2.5">
                    {/* Optional language suggestion (never auto-switched) */}
                    {activeTab === 'country' && suggestedLang && onSuggestLanguage && !query && (
                      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[5px] bg-[#EDE4D4] dark:bg-[#251E18] border border-[#D4C5AE] dark:border-[#3D3027] text-[11px]">
                        <span className="text-[#4E433A] dark:text-[#D6CBB9]">
                          Language suggestion for {selectedCountry.name}:{' '}
                          <strong className="text-[#16120F] dark:text-[#F7F3EC]">
                            {suggestedLang.label}
                          </strong>
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            onSuggestLanguage(suggestedLang.code);
                            setOpen(false);
                          }}
                          className="shrink-0 font-semibold text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                        >
                          Switch
                        </button>
                      </div>
                    )}

                    {/* Recently selected countries */}
                    {activeTab === 'country' && !query && recentCountries.length > 0 && (
                      <div className="space-y-1.5 pb-2 border-b border-[#E7DED0] dark:border-[#2F251E]">
                        <div className="flex items-center justify-between px-2">
                          <span className="text-[10px] uppercase tracking-[0.14em] font-semibold text-[#706256] dark:text-[#A89A8A] inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Recently Selected
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              clearRecentCountries();
                              setRecentCodes([]);
                            }}
                            className="text-[10px] text-[#706256] dark:text-[#A89A8A] hover:text-[#8A653A] dark:hover:text-[#DFC08A] inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                            Clear
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 px-1">
                          {recentCountries.map((rc) => {
                            const isSel = rc.code === selectedCountry.code;
                            return (
                              <button
                                key={rc.code}
                                type="button"
                                onClick={() => selectCountry(rc)}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-[4px] text-xs border transition-colors ${
                                  isSel
                                    ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F] dark:bg-[#DFC08A] dark:text-[#16120F]'
                                    : 'bg-white dark:bg-[#221B16] text-[#16120F] dark:text-[#F7F3EC] border-[#D9CEBC] dark:border-[#3D3027] hover:border-[#8A653A] dark:hover:border-[#C9A46B]'
                                }`}
                              >
                                <span aria-hidden="true">{rc.flag}</span>
                                <span>{rc.code}</span>
                                <span className="opacity-70">{rc.currencyCode}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Results */}
                    {activeTab === 'country' ? (
                      countryResults.length === 0 ? (
                        <div className="py-10 px-4 text-center space-y-2">
                          <Globe className="w-7 h-7 mx-auto text-[#8A653A] opacity-70" />
                          <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">
                            No countries or currencies match &ldquo;{query}&rdquo;
                          </p>
                          <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                            Try searching a country name (e.g. Pakistan, Japan), ISO code (US, DE), or currency (PKR, USD, GBP, EUR).
                          </p>
                          <button
                            type="button"
                            onClick={() => setQuery('')}
                            className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border border-[#C9A46B] text-[#8A653A] dark:text-[#DFC08A] hover:bg-[#EDE4D4] dark:hover:bg-[#2B211B]"
                          >
                            Clear Search
                          </button>
                        </div>
                      ) : (
                        <div role="listbox" aria-label="Countries" className="space-y-0.5">
                          <p className="px-2 pb-1 text-[10px] uppercase tracking-[0.14em] font-semibold text-[#706256] dark:text-[#A89A8A]">
                            {query
                              ? `${countryResults.length} match${countryResults.length === 1 ? '' : 'es'}`
                              : `All Countries & Territories (${countryResults.length})`}
                          </p>
                          {countryResults.map((country, idx) => {
                            const isSelected = country.code === selectedCountry.code;
                            const isHighlighted = idx === highlightIdx;
                            return (
                              <button
                                key={country.code}
                                type="button"
                                role="option"
                                aria-selected={isSelected}
                                onMouseEnter={() => setHighlightIdx(idx)}
                                onClick={() => selectCountry(country)}
                                className={`w-full min-h-[46px] px-3 py-2 rounded-[5px] flex items-center justify-between gap-3 text-left transition-colors ${
                                  isSelected
                                    ? 'bg-[#16120F] text-[#F7F3EC] dark:bg-[#2E251C] dark:border dark:border-[#C9A46B]/60'
                                    : isHighlighted
                                      ? 'bg-[#EDE4D4] dark:bg-[#261E18] text-[#16120F] dark:text-[#F7F3EC]'
                                      : 'text-[#16120F] dark:text-[#F7F3EC] hover:bg-[#EDE4D4] dark:hover:bg-[#261E18]'
                                }`}
                              >
                                <div className="flex items-center gap-3 min-w-0">
                                  <span
                                    className="text-xl leading-none shrink-0"
                                    aria-hidden="true"
                                  >
                                    {country.flag}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="text-sm font-medium truncate">
                                      {country.name}{' '}
                                      <span
                                        className={`text-[11px] font-normal ${
                                          isSelected
                                            ? 'text-[#DFC08A]'
                                            : 'text-[#706256] dark:text-[#A89A8A]'
                                        }`}
                                      >
                                        ({country.code})
                                      </span>
                                    </p>
                                    <p
                                      className={`text-[11px] truncate ${
                                        isSelected
                                          ? 'text-[#D6CBB9]'
                                          : 'text-[#6A584A] dark:text-[#B5A796]'
                                      }`}
                                    >
                                      {country.currencyName} · {country.region}
                                      {country.hasLocalGroceryCatalog
                                        ? ' · Local Grocery & Food Hub'
                                        : ' · International Shipping'}
                                    </p>
                                  </div>
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                  <span
                                    className={`text-xs font-semibold tabular-nums px-2 py-0.5 rounded-[3px] ${
                                      isSelected
                                        ? 'bg-[#DFC08A] text-[#16120F]'
                                        : 'bg-[#E9E0D2] dark:bg-[#31261E] text-[#3B2E22] dark:text-[#E7CE9F]'
                                    }`}
                                  >
                                    {country.currencyCode}
                                    {country.currencySymbol &&
                                    country.currencySymbol !== country.currencyCode
                                      ? ` ${country.currencySymbol}`
                                      : ''}
                                  </span>
                                  {isSelected && (
                                    <Check className="w-4 h-4 text-[#DFC08A] shrink-0" />
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )
                    ) : currencyResults.length === 0 ? (
                      <div className="py-10 px-4 text-center space-y-2">
                        <Sparkles className="w-7 h-7 mx-auto text-[#8A653A] opacity-70" />
                        <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">
                          No currencies match &ldquo;{query}&rdquo;
                        </p>
                        <button
                          type="button"
                          onClick={() => setQuery('')}
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-[4px] border border-[#C9A46B] text-[#8A653A] dark:text-[#DFC08A]"
                        >
                          Clear Search
                        </button>
                      </div>
                    ) : (
                      <div role="listbox" aria-label="Currencies" className="space-y-0.5">
                        <p className="px-2 pb-1 text-[10px] uppercase tracking-[0.14em] font-semibold text-[#706256] dark:text-[#A89A8A]">
                          {query
                            ? `${currencyResults.length} currenc${currencyResults.length === 1 ? 'y' : 'ies'}`
                            : `World Currencies (${currencyResults.length})`}
                        </p>
                        {currencyResults.map((cur, idx) => {
                          const isSelected = cur.code === effectiveCurrencyCode;
                          const isHighlighted = idx === highlightIdx;
                          return (
                            <button
                              key={cur.code}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onMouseEnter={() => setHighlightIdx(idx)}
                              onClick={() => selectCurrency(cur.code)}
                              className={`w-full min-h-[46px] px-3 py-2 rounded-[5px] flex items-center justify-between gap-3 text-left transition-colors ${
                                isSelected
                                  ? 'bg-[#16120F] text-[#F7F3EC] dark:bg-[#2E251C] dark:border dark:border-[#C9A46B]/60'
                                  : isHighlighted
                                    ? 'bg-[#EDE4D4] dark:bg-[#261E18] text-[#16120F] dark:text-[#F7F3EC]'
                                    : 'text-[#16120F] dark:text-[#F7F3EC] hover:bg-[#EDE4D4] dark:hover:bg-[#261E18]'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span
                                  className="text-lg leading-none shrink-0"
                                  aria-hidden="true"
                                >
                                  {cur.sampleFlag}
                                </span>
                                <div className="min-w-0">
                                  <p className="text-sm font-medium truncate">
                                    {cur.code}{' '}
                                    <span
                                      className={`text-xs font-normal ${
                                        isSelected
                                          ? 'text-[#DFC08A]'
                                          : 'text-[#706256] dark:text-[#A89A8A]'
                                      }`}
                                    >
                                      {cur.symbol !== cur.code ? `(${cur.symbol})` : ''}
                                    </span>
                                  </p>
                                  <p
                                    className={`text-[11px] truncate ${
                                      isSelected
                                        ? 'text-[#D6CBB9]'
                                        : 'text-[#6A584A] dark:text-[#B5A796]'
                                    }`}
                                  >
                                    {cur.name} · used in {cur.countryCount}{' '}
                                    {cur.countryCount === 1 ? 'country' : 'countries'}
                                  </p>
                                </div>
                              </div>
                              {isSelected && (
                                <Check className="w-4 h-4 text-[#DFC08A] shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Footer disclosure + Cancel */}
                  <div className="px-4 py-3 border-t border-[#E1D7C7] dark:border-[#342921] bg-[#F5EFE6] dark:bg-[#14100D] flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <p className="text-[11px] text-[#6A584A] dark:text-[#B5A796] inline-flex items-center gap-1.5">
                      <Info className="w-3.5 h-3.5 text-[#8A653A] dark:text-[#DFC08A] shrink-0" />
                      <span>
                        Display: <strong>{effectiveCurrencyCode}</strong> · Settlement:{' '}
                        <strong>{settlementCurrency}</strong>
                      </span>
                    </p>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="px-3.5 py-1.5 text-xs font-medium rounded-[4px] border border-[#CBBBA3] dark:border-[#493A2E] text-[#4E433A] dark:text-[#D6CBB9] hover:bg-[#EAE1D3] dark:hover:bg-[#2B211B] transition-colors"
                    >
                      Close
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )
      : null;

  return (
    <div className={className}>
      {label && (
        <span className="block text-[10px] uppercase tracking-[0.16em] text-[#CBBFAE] mb-1">
          {label}
        </span>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={`${triggerClasses} disabled:opacity-50 cursor-pointer`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          mode === 'currency'
            ? `Display currency: ${effectiveCurrencyCode}`
            : `Country and currency: ${selectedCountry.name} (${effectiveCurrencyCode})`
        }
      >
        {triggerContent}
      </button>
      {modal}
    </div>
  );
}
