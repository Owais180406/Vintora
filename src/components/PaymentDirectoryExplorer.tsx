import { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CreditCard,
  Globe,
  Lock,
  Search,
  Smartphone,
  Wallet,
  Zap,
  Banknote,
  AlertCircle,
  CheckCircle2,
  Clock,
  Coins,
  ShieldAlert,
  X,
} from 'lucide-react';
import { VintoraWordmark } from './VintoraLogo.tsx';
import { BankLogo } from './BankLogo.tsx';
import { apiFetch } from '../lib/apiClient.ts';
import {
  getBankInstitutionByCode,
  getBankInstitutionById,
} from '../lib/bankLogoRegistry.ts';
import {
  PAYMENT_ENTITY_LABELS,
  PAYMENT_FILTER_TABS,
  PAYMENT_STATUS_META,
  filterPaymentProviders,
  getPaymentProvidersForCountry,
  type CheckoutMethodId,
  type PaymentEntityType,
  type PaymentFilterCategory,
  type PaymentProviderRecord,
} from '../lib/paymentRegistry.ts';

interface PaymentDirectoryExplorerProps {
  countryCode: string;
  currency: string;
  mode?: 'directory' | 'checkout';
  selectedMethod?: CheckoutMethodId;
  selectedBankCode?: string;
  onSelectCheckoutOption?: (opts: {
    method: CheckoutMethodId;
    bankCode?: string;
  }) => void;
}

const ENTITY_ICONS: Record<PaymentEntityType, typeof Building2> = {
  traditional_bank: Building2,
  digital_bank: Smartphone,
  mobile_wallet: Wallet,
  google_pay: Smartphone,
  apple_pay: Smartphone,
  instant_payment: Zap,
  card_network: CreditCard,
  payment_processor: CreditCard,
  cryptocurrency: Coins,
  international_payment: Globe,
  bank_transfer: Building2,
  cod: Banknote,
};

export function PaymentDirectoryExplorer({
  countryCode,
  currency,
  mode = 'directory',
  selectedMethod,
  selectedBankCode,
  onSelectCheckoutOption,
}: PaymentDirectoryExplorerProps) {
  const [category, setCategory] = useState<PaymentFilterCategory>('all');
  const [query, setQuery] = useState('');
  const [providers, setProviders] = useState<PaymentProviderRecord[]>(() =>
    getPaymentProvidersForCountry(countryCode),
  );
  const [missingCredentials, setMissingCredentials] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch(
      `/api/payments/providers?country=${encodeURIComponent(countryCode)}&currency=${encodeURIComponent(currency)}`,
    )
      .then(async (res) => {
        if (!res.ok) throw new Error('fallback');
        return (await res.json()) as {
          providers?: PaymentProviderRecord[];
          missingCredentials?: string[];
        };
      })
      .then((data) => {
        if (cancelled) return;
        if (Array.isArray(data.providers) && data.providers.length > 0) {
          setProviders(data.providers);
        } else {
          setProviders(getPaymentProvidersForCountry(countryCode));
        }
        setMissingCredentials(Array.isArray(data.missingCredentials) ? data.missingCredentials : []);
      })
      .catch(() => {
        if (!cancelled) {
          setProviders(getPaymentProvidersForCountry(countryCode));
          setMissingCredentials([]);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [countryCode, currency]);

  const filtered = useMemo(
    () => filterPaymentProviders(providers, { category, query }),
    [providers, category, query],
  );

  const logoStats = useMemo(() => {
    let verified = 0;
    let pending = 0;
    for (const p of providers) {
      if (p.entityType === 'cod') continue;
      const inst = getBankInstitutionById(p.institutionId) ?? getBankInstitutionByCode(p.countryCode, p.code);
      if (inst?.verificationStatus === 'verified_official') {
        verified += 1;
      } else {
        pending += 1;
      }
    }
    return { verified, pending };
  }, [providers]);

  const availableTabs = useMemo(() => {
    return PAYMENT_FILTER_TABS.filter((tab) => {
      if (tab.id === 'all') return true;
      return providers.some((p) => p.category === tab.id);
    });
  }, [providers]);

  useEffect(() => {
    if (!availableTabs.some((t) => t.id === category)) {
      setCategory('all');
    }
  }, [availableTabs, category]);

  const renderStatusBadge = (status: PaymentProviderRecord['status']) => {
    const meta = PAYMENT_STATUS_META[status];
    if (meta.tone === 'live') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-semibold bg-[#EDF5F0] text-[#2C5E44] border border-[#2C5E44]/30 dark:bg-[#182920] dark:text-[#8FD1AE] dark:border-[#2C5E44]/50">
          <CheckCircle2 className="w-3 h-3 shrink-0" />
          {meta.label}
        </span>
      );
    }
    if (meta.tone === 'manual') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-semibold bg-[#EDE4D4] text-[#78532B] border border-[#C9A46B]/50 dark:bg-[#2B2219] dark:text-[#DFC08A] dark:border-[#C9A46B]/40">
          <Clock className="w-3 h-3 shrink-0" />
          {meta.label}
        </span>
      );
    }
    if (meta.tone === 'restricted') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-semibold bg-[#F9EFEE] text-[#8E2D24] border border-[#8E2D24]/30 dark:bg-[#2E1917] dark:text-[#F09A91] dark:border-[#8E2D24]/50">
          <ShieldAlert className="w-3 h-3 shrink-0" />
          {meta.label}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-[3px] text-[10px] font-semibold bg-[#F4EFE6] text-[#5E5146] border border-[#D4C8B8] dark:bg-[#241E1A] dark:text-[#CBBFAE] dark:border-[#3D3027]">
        <AlertCircle className="w-3 h-3 shrink-0" />
        {meta.label}
      </span>
    );
  };

  return (
    <div className="space-y-4">
      {/* Search & Category Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#706256] dark:text-[#A89A8A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bank, digital bank, wallet, UPI, Raast, PayID, SEPA..."
            aria-label="Search banks and payment providers"
            className="vintora-input pl-9 pr-9 text-xs dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#706256] hover:text-[#16120F] dark:text-[#A89A8A] dark:hover:text-[#F7F3EC]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Payment provider categories">
          {availableTabs.map((tab) => {
            const active = category === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(tab.id)}
                className={`px-3 py-1.5 rounded-[4px] text-[11px] font-medium border transition-colors ${
                  active
                    ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F] dark:bg-[#C9A46B] dark:text-[#16120F] dark:border-[#C9A46B]'
                    : 'bg-[#FCFBF8] dark:bg-[#14110E] text-[#4E433A] dark:text-[#CBBFAE] border-[#DCD2C2] dark:border-[#3D3027] hover:border-[#C9A46B]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Security & Currency Disclosure Strip */}
      <div className="p-3 rounded-[4px] bg-[#EDE4D4]/75 dark:bg-[#241D17] border border-[#C9A46B]/35 flex items-start gap-2 text-[11px] text-[#3C3026] dark:text-[#D6CBB9]">
        <Lock className="w-3.5 h-3.5 text-[#8A653A] dark:text-[#DFC08A] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Showing <strong>{filtered.length}</strong> of <strong>{providers.length}</strong> country-aware payment entries for{' '}
          <strong>{countryCode}</strong> (display currency <strong>{currency}</strong>, base settlement <strong>USD</strong>).{' '}
          <strong>{logoStats.verified}</strong> official logos verified
          {logoStats.pending > 0 ? (
            <>, <strong>{logoStats.pending}</strong> pending brand-portal authorization or rail-level entries</>
          ) : null}
          . <VintoraWordmark /> never stores raw card numbers, CVVs, or banking passwords.
        </p>
      </div>

      {/* Provider Grid */}
      {loading && providers.length === 0 ? (
        <p className="text-xs text-[#706256] dark:text-[#A89A8A] py-4">Loading payment directory...</p>
      ) : filtered.length === 0 ? (
        <div className="p-6 text-center rounded-[6px] border border-dashed border-[#C5B69F] dark:border-[#3D3027] text-xs text-[#706256] dark:text-[#A89A8A]">
          No payment providers match &ldquo;{query}&rdquo; in this category.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {filtered.map((prov) => {
            const Icon = ENTITY_ICONS[prov.entityType];
            const isSelectable =
              mode === 'checkout' &&
              Boolean(prov.checkoutMethodId) &&
              prov.status !== 'not_for_marketplace' &&
              prov.status !== 'restricted_jurisdiction';
            const isSelected =
              isSelectable &&
              selectedMethod === prov.checkoutMethodId &&
              (prov.checkoutMethodId !== 'bank_transfer' ||
                !prov.bankCode ||
                selectedBankCode === prov.bankCode);

            return (
              <div
                key={prov.id}
                className={`p-4 rounded-[6px] border text-xs transition-colors flex flex-col justify-between gap-2.5 ${
                  isSelected
                    ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#2A2018]'
                    : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      {prov.entityType === 'cod' ? (
                        <span className="w-14 h-8 rounded-[4px] bg-[#16120F] dark:bg-[#261E18] border border-[#C9A46B]/30 flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-[#DFC08A]" />
                        </span>
                      ) : (
                        <BankLogo
                          institutionId={prov.institutionId}
                          countryCode={prov.countryCode}
                          code={prov.code}
                          labelFallback={prov.name}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] leading-snug">
                          {prov.name}
                        </p>
                        <p className="text-[11px] text-[#8A653A] dark:text-[#DFC08A]">
                          {PAYMENT_ENTITY_LABELS[prov.entityType]} · {prov.rail}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {renderStatusBadge(prov.status)}
                    <span className="px-2 py-0.5 rounded-[3px] text-[10px] font-medium bg-[#EFE9DF] dark:bg-[#1E1915] text-[#4E433A] dark:text-[#CBBFAE]">
                      {prov.currencies.join(' / ')}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#4E433A] dark:text-[#CBBFAE] leading-relaxed">
                    {prov.note}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#E6DDD0] dark:border-[#2C241E] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#706256] dark:text-[#A89A8A]">
                  <span>
                    {prov.feeSummary} · {prov.processingTime}
                  </span>
                  {mode === 'checkout' && isSelectable && onSelectCheckoutOption && (
                    <button
                      type="button"
                      onClick={() =>
                        onSelectCheckoutOption({
                          method: prov.checkoutMethodId!,
                          bankCode: prov.bankCode,
                        })
                      }
                      className={`px-2.5 py-1 rounded-[3px] text-[11px] font-semibold transition-colors ${
                        isSelected
                          ? 'bg-[#2C5E44] text-white'
                          : 'bg-[#16120F] text-[#DFC08A] hover:bg-[#4A1F24] hover:text-white dark:bg-[#C9A46B] dark:text-[#16120F]'
                      }`}
                    >
                      {isSelected ? 'Selected' : prov.status === 'live' ? 'Select Live' : 'Select Pending'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {missingCredentials.length > 0 && (
        <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] leading-relaxed">
          Gateway integrations awaiting server credentials / merchant onboarding for {countryCode}:{' '}
          <span className="font-mono text-[10px] text-[#4E433A] dark:text-[#CBBFAE]">
            {missingCredentials.join(', ')}
          </span>
          .
        </p>
      )}
    </div>
  );
}
