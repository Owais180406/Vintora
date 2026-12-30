import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, Crown, ShieldCheck, Sparkles, Store } from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { renderVintoraText } from './VintoraLogo.tsx';
import type { BrandTier, MarketBrandItem } from '../types.ts';
import { getCountryConfig } from '../lib/commerceConfig.ts';

import IMG_ELITE from '../assets/images/landing_elite_atelier_1798398842182.jpg';
import IMG_PREMIUM from '../assets/images/landing_fashion_editorial_1798398840972.jpg';
import IMG_AFFORDABLE from '../assets/images/welcome_lifestyle_sneakers_1798446960515.jpg';

interface BrandTiersSectionProps {
  countryCode: string;
  brands: MarketBrandItem[];
  loading?: boolean;
  activeTier?: BrandTier | 'all';
  onSelectTier?: (tier: BrandTier | 'all') => void;
  onSelectBrand?: (brandName: string) => void;
}

const TIER_ORDER: BrandTier[] = ['elite', 'premium', 'affordable'];

const TIER_META: Record<
  BrandTier,
  {
    tier: BrandTier;
    shortLabel: string;
    title: string;
    tagline: string;
    subtitle: string;
    image: string;
    imageAlt: string;
    spotlightSurface: string;
    supportSurface: string;
    accentText: string;
    activeUnderline: string;
    dividerClass: string;
    icon: typeof Store;
  }
> = {
  elite: {
    tier: 'elite',
    shortLabel: 'VINTORA Elite',
    title: 'VINTORA ELITE — Ultra-Luxury',
    tagline: 'Authenticated ateliers & collector houses',
    subtitle:
      'Global flagship maisons, horology houses, bespoke leather ateliers, and serialized collector editions curated for discerning buyers.',
    image: IMG_ELITE,
    imageAlt: 'Watchmaking and bespoke leather atelier desk under warm tungsten light',
    spotlightSurface: 'bg-[#1A1410] text-[#F7F3EC] border-[#9E7840]/50',
    supportSurface: 'bg-[#1D1612] text-[#F7F3EC] border-[#6F5834]/60 hover:border-[#DFC08A]',
    accentText: 'text-[#DFC08A]',
    activeUnderline: 'border-[#DFC08A] text-[#16120F] dark:text-[#F7F3EC]',
    dividerClass: 'divide-[#382C23]',
    icon: Crown,
  },
  premium: {
    tier: 'premium',
    shortLabel: 'Premium Houses',
    title: 'Premium Brands',
    tagline: 'Refined national houses & contemporary craft',
    subtitle:
      'Established regional labels spanning tailored apparel, vegetable-tanned leather goods, fragrance, and architectural home objects.',
    image: IMG_PREMIUM,
    imageAlt: 'Tailored coat and editorial fashion lookbook portrait in soft daylight',
    spotlightSurface: 'bg-[#3C1A1F] text-[#F7F3EC] border-[#8A5A5E]/50',
    supportSurface: 'bg-[#461E24] text-[#F7F3EC] border-[#7A4A50]/60 hover:border-[#E2B9A8]',
    accentText: 'text-[#E7C9A3]',
    activeUnderline: 'border-[#612930] text-[#16120F] dark:text-[#F7F3EC]',
    dividerClass: 'divide-[#5A2D33]',
    icon: Sparkles,
  },
  affordable: {
    tier: 'affordable',
    shortLabel: 'Affordable & Local',
    title: 'Affordable & Local Finds',
    tagline: 'Independent workshops & everyday value',
    subtitle:
      'Regional craft cooperatives, everyday essentials, and accessible direct-from-workshop labels priced thoughtfully for local markets.',
    image: IMG_AFFORDABLE,
    imageAlt: 'Contemporary footwear resting in warm architectural daylight',
    spotlightSurface: 'bg-[#222A23] text-[#F7F3EC] border-[#5E6D5F]/50',
    supportSurface: 'bg-[#263027] text-[#F7F3EC] border-[#4F5E50]/60 hover:border-[#C9A46B]',
    accentText: 'text-[#D6C497]',
    activeUnderline: 'border-[#2E3B30] text-[#16120F] dark:text-[#F7F3EC]',
    dividerClass: 'divide-[#384439]',
    icon: Store,
  },
};

export function BrandTiersSection({
  countryCode,
  brands,
  loading = false,
  activeTier = 'all',
  onSelectTier,
  onSelectBrand,
}: BrandTiersSectionProps) {
  const country = getCountryConfig(countryCode);
  const [featuredTier, setFeaturedTier] = useState<BrandTier>(
    activeTier && activeTier !== 'all' ? activeTier : 'elite',
  );

  useEffect(() => {
    if (activeTier && activeTier !== 'all') {
      setFeaturedTier(activeTier);
    }
  }, [activeTier]);

  const featuredMeta = TIER_META[featuredTier];
  const FeaturedIcon = featuredMeta.icon;
  const featuredBrands = brands.filter((b) => b.tier === featuredTier);
  const featuredVerified = featuredBrands.filter((b) => b.verificationStatus === 'verified').length;
  const supportingTiers = TIER_ORDER.filter((t) => t !== featuredTier);

  return (
    <section className="space-y-6 lg:space-y-8">
      {/* Section Header + Destination Switcher */}
      <div className="flex flex-col gap-5 border-b border-[#D5C8B2] dark:border-[#3A2E26] pb-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="vintora-kicker dark:text-[#DFC08A]">
              {country.name} · Regional Brand Directory
            </p>
            <h2 className="mt-1 font-display text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] text-[#1D1510] dark:text-[#F7F3EC]">
              Three Destinations, One Standard
            </h2>
          </div>
          <p className="max-w-md text-xs leading-relaxed text-[#5C4C40] dark:text-[#C8B9A6]">
            Showing directory entries eligible for <strong>{country.name}</strong> ({country.defaultCurrency}).
            Entries marked <em>Onboarding</em> represent target regional houses pending merchant agreements.
          </p>
        </div>

        {/* Underline Destination Switcher */}
        <div
          className="flex flex-wrap items-center gap-x-6 gap-y-2"
          role="tablist"
          aria-label="Choose brand destination"
        >
          {TIER_ORDER.map((tier) => {
            const meta = TIER_META[tier];
            const Icon = meta.icon;
            const count = brands.filter((b) => b.tier === tier).length;
            const isActive = featuredTier === tier;
            return (
              <button
                key={tier}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setFeaturedTier(tier)}
                className={`inline-flex items-center gap-2 pb-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
                  isActive
                    ? meta.activeUnderline
                    : 'border-transparent text-[#6A5A4B] dark:text-[#B5A693] hover:text-[#1D1510] dark:hover:text-[#F7F3EC]'
                }`}
              >
                <Icon className="w-4 h-4 stroke-[1.75]" />
                <span>{renderVintoraText(meta.shortLabel)}</span>
                <span className="text-xs opacity-70 tabular-nums">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
          <div className="lg:col-span-7 h-[460px] rounded-[6px] border border-[#D8CCB8] dark:border-[#3A2E26] vintora-skeleton dark:bg-[#231B16]" />
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5">
            <div className="h-[220px] rounded-[6px] border border-[#D8CCB8] dark:border-[#3A2E26] vintora-skeleton dark:bg-[#231B16]" />
            <div className="h-[220px] rounded-[6px] border border-[#D8CCB8] dark:border-[#3A2E26] vintora-skeleton dark:bg-[#231B16]" />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-stretch">
          {/* Left: Featured Destination Spotlight */}
          <div
            className={`lg:col-span-7 flex flex-col overflow-hidden rounded-[6px] border shadow-[0_14px_40px_rgba(22,18,15,0.16)] transition-colors ${featuredMeta.spotlightSurface}`}
          >
            {/* Editorial Photography Banner */}
            <div className="relative aspect-[16/10] sm:aspect-[16/9] min-h-[240px] w-full overflow-hidden bg-[#120E0B]">
              <EditorialImage
                src={featuredMeta.image}
                alt={featuredMeta.imageAlt}
                className="w-full h-full object-cover transition-transform duration-700"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#120D0A]/92 via-[#120D0A]/38 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="max-w-lg space-y-1.5">
                  <p className={`inline-flex items-center gap-1.5 text-xs font-medium ${featuredMeta.accentText}`}>
                    <FeaturedIcon className="w-3.5 h-3.5" />
                    <span>{featuredMeta.tagline}</span>
                  </p>
                  <h3 className="font-display text-2xl sm:text-3xl leading-[1.12] text-[#FBF8F2]">
                    {renderVintoraText(featuredMeta.title)}
                  </h3>
                  <p className="text-xs text-[#DFD5C5] leading-relaxed hidden sm:block">
                    {featuredMeta.subtitle}
                  </p>
                </div>

                {onSelectTier && (
                  <button
                    type="button"
                    onClick={() => onSelectTier(featuredTier)}
                    className="vintora-btn-gold shrink-0 py-2.5 px-4 text-xs self-start sm:self-end"
                  >
                    Explore in Marketplace
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Brand Roster Grid */}
            <div className="flex-1 p-5 sm:p-6 flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#CBBFAE]">
                <span className="tabular-nums">
                  <strong className="text-[#F7F3EC] font-semibold">{featuredBrands.length}</strong>{' '}
                  listed {featuredBrands.length === 1 ? 'house' : 'houses'} in {country.name}
                </span>
                <span className="tabular-nums">
                  {featuredVerified} verified · {Math.max(0, featuredBrands.length - featuredVerified)} onboarding
                </span>
              </div>

              {featuredBrands.length === 0 ? (
                <p className="py-6 text-xs text-[#C8B9A6] border-t border-white/10">
                  No brands currently listed in this destination for {country.name}.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 border-t border-white/12">
                  {featuredBrands.slice(0, 8).map((brand) => {
                    const isVerified = brand.verificationStatus === 'verified';
                    const isLocalOrigin = brand.countryCode === countryCode;
                    return (
                      <button
                        key={brand.id}
                        type="button"
                        onClick={() => onSelectBrand?.(brand.name)}
                        className="py-3 border-b border-white/10 text-left flex items-start justify-between gap-3 group transition-opacity hover:opacity-90"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium text-sm text-[#F8F2E8] truncate group-hover:text-[#DFC08A] transition-colors">
                              {brand.name}
                            </span>
                            {isVerified && (
                              <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#96C79A]" />
                            )}
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#C8B9A6] truncate">
                            {brand.categoryLabel} · {brand.originCountry}
                            {isLocalOrigin ? ' (Local)' : ' (Global)'}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 text-[10px] uppercase tracking-[0.14em] pt-0.5 ${
                            isVerified ? 'text-[#A6D4A9]' : 'text-[#D6BF93]'
                          }`}
                        >
                          {isVerified ? 'Verified' : 'Onboarding'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right: Two Supporting Destination Cards */}
          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-5 lg:gap-6">
            {supportingTiers.map((tier) => {
              const meta = TIER_META[tier];
              const Icon = meta.icon;
              const tierBrands = brands.filter((b) => b.tier === tier);
              const previewNames = tierBrands.slice(0, 3).map((b) => b.name).join(' · ');

              return (
                <div
                  key={tier}
                  className={`flex flex-col justify-between overflow-hidden rounded-[6px] border shadow-[0_10px_28px_rgba(22,18,15,0.12)] transition-colors ${meta.supportSurface}`}
                >
                  <button
                    type="button"
                    onClick={() => setFeaturedTier(tier)}
                    className="group flex-1 text-left flex flex-col"
                  >
                    <div className="relative h-36 sm:h-40 w-full overflow-hidden bg-[#120E0B]">
                      <EditorialImage
                        src={meta.image}
                        alt={meta.imageAlt}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#140F0C]/90 via-[#140F0C]/35 to-transparent" />
                      <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between gap-2">
                        <div>
                          <p className={`inline-flex items-center gap-1 text-[11px] font-medium ${meta.accentText}`}>
                            <Icon className="w-3.5 h-3.5" />
                            <span className="tabular-nums">{tierBrands.length} houses</span>
                          </p>
                          <h3 className="font-display text-xl text-[#FBF8F2] leading-tight mt-0.5">
                            {renderVintoraText(meta.shortLabel)}
                          </h3>
                        </div>
                        <span className="text-[11px] text-[#E8DECE] inline-flex items-center gap-1 shrink-0 group-hover:text-[#DFC08A] transition-colors">
                          Preview
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>

                    <div className="p-4 sm:p-5 space-y-2">
                      <p className="text-xs text-[#DFD5C5] leading-relaxed">{meta.tagline}</p>
                      <p className="text-[11px] text-[#BFAE9B] line-clamp-2">
                        {previewNames || `No houses listed yet for ${country.name}.`}
                      </p>
                    </div>
                  </button>

                  {onSelectTier && (
                    <div className="px-4 sm:px-5 pb-4 pt-1 flex items-center justify-between border-t border-white/10">
                      <span className="text-[11px] text-[#C8B9A6]">{country.defaultCurrency}</span>
                      <button
                        type="button"
                        onClick={() => onSelectTier(tier)}
                        className={`inline-flex items-center gap-1 text-xs font-medium hover:opacity-85 transition-opacity ${meta.accentText}`}
                      >
                        Filter catalog
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
