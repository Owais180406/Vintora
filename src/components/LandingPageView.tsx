import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Compass,
  Globe,
  Play,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Star,
  Store,
  Truck,
  UtensilsCrossed,
  ShoppingBasket,
} from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { ProductCard } from './ProductCard.tsx';
import { BrandTiersSection } from './BrandTiersSection.tsx';
import { VintoraLogo, VintoraWordmark } from './VintoraLogo.tsx';
import {
  AtelierReveal,
  EditorialParallax,
  MagneticWrapper,
  VINTORA_EASE,
} from './MotionPrimitives.tsx';
import { COUNTRY_LIST, getCountryConfig } from '../lib/commerceConfig.ts';
import { formatMoney } from '../lib/currency.ts';
import { apiFetch, safeReadJson } from '../lib/apiClient.ts';
import type {
  BrandTier,
  CategoryView,
  CurrencyCode,
  FoodRestaurantView,
  FreshStoreView,
  MarketBrandItem,
  ProductSummary,
  ShoppableVideoView,
} from '../types.ts';

const IMG_HERO_GALLERY = '/src/assets/images/hero_vintora_editorial_1798393065613.jpg';
const IMG_WATCH = '/src/assets/images/product_chronograph_watch_1798393065386.jpg';
const IMG_FASHION = '/src/assets/images/landing_fashion_editorial_1798398840972.jpg';
const IMG_BEAUTY = '/src/assets/images/landing_beauty_fragrance_1798398842006.jpg';
const IMG_FRESH = '/src/assets/images/landing_fresh_groceries_1798398842115.jpg';
const IMG_FOOD = '/src/assets/images/landing_food_dining_1798398842047.jpg';
const IMG_ELITE = '/src/assets/images/landing_elite_atelier_1798398842182.jpg';
const IMG_AUDIO = '/src/assets/images/product_acoustic_headphones_1798393066299.jpg';
const IMG_ESPRESSO = '/src/assets/images/product_espresso_machine_1798393066179.jpg';
const IMG_LEATHER = '/src/assets/images/product_leather_weekender_1798393066104.jpg';
const IMG_CHAIR = '/src/assets/images/product_lounge_chair_1798393065812.jpg';

interface RecentReview {
  id: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
  productTitle: string;
  productSlug: string;
}

interface VerifiedSellerSummary {
  id: number;
  storeName: string;
  country: string;
  city: string;
  status: string;
}

interface LandingPageViewProps {
  categories: CategoryView[];
  products: ProductSummary[];
  brands: MarketBrandItem[];
  loadingBrands: boolean;
  videos: ShoppableVideoView[];
  loadingCatalog: boolean;
  catalogError: string | null;
  countryCode: string;
  currency: CurrencyCode;
  fxRates: Record<string, number>;
  wishlistIds: number[];
  isSignedIn: boolean;
  searchQuery: string;
  onSearchChange: (val: string) => void;
  onSearchSubmit: () => void;
  onCountryChange: (code: string) => void;
  onExploreMarketplace: (opts?: {
    category?: string;
    tier?: BrandTier | 'all';
    query?: string;
    scope?: 'all' | 'local' | 'international';
  }) => void;
  onOpenProduct: (product: ProductSummary) => void;
  onOpenProductBySlug: (slug: string) => void;
  onQuickAdd: (product: ProductSummary) => void;
  onToggleWishlist: (productId: number) => void;
  onOpenFresh: () => void;
  onOpenFood: () => void;
  onOpenStories: () => void;
  onOpenShowroom: () => void;
  onOpenSeller: () => void;
  onOpenConcierge: (starter?: string) => void;
  onOpenAuth: (tab: 'signin' | 'signup') => void;
}

const CATEGORY_ART_FALLBACKS: Record<string, string> = {
  watches: IMG_WATCH,
  timepieces: IMG_WATCH,
  fashion: IMG_FASHION,
  apparel: IMG_FASHION,
  leather: IMG_LEATHER,
  beauty: IMG_BEAUTY,
  fragrance: IMG_BEAUTY,
  electronics: IMG_AUDIO,
  audio: IMG_AUDIO,
  home: IMG_CHAIR,
  furniture: IMG_CHAIR,
  coffee: IMG_ESPRESSO,
  kitchen: IMG_ESPRESSO,
  luxury: IMG_ELITE,
};

function resolveCategoryPhoto(slug: string, name: string, dbImage?: string): string {
  if (dbImage) return dbImage;
  const hay = `${slug} ${name}`.toLowerCase();
  for (const [k, url] of Object.entries(CATEGORY_ART_FALLBACKS)) {
    if (hay.includes(k)) return url;
  }
  return IMG_HERO_GALLERY;
}

export function LandingPageView({
  categories,
  products,
  brands,
  loadingBrands,
  videos,
  loadingCatalog,
  catalogError,
  countryCode,
  currency,
  fxRates,
  wishlistIds,
  isSignedIn,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onCountryChange,
  onExploreMarketplace,
  onOpenProduct,
  onOpenProductBySlug,
  onQuickAdd,
  onToggleWishlist,
  onOpenFresh,
  onOpenFood,
  onOpenStories,
  onOpenShowroom,
  onOpenSeller,
  onOpenConcierge,
  onOpenAuth,
}: LandingPageViewProps) {
  const [heroIdx, setHeroIdx] = useState(0);
  const [freshStores, setFreshStores] = useState<FreshStoreView[]>([]);
  const [restaurants, setRestaurants] = useState<FoodRestaurantView[]>([]);
  const [recentReviews, setRecentReviews] = useState<RecentReview[]>([]);
  const [sellers, setSellers] = useState<VerifiedSellerSummary[]>([]);

  const rate = fxRates[currency] ?? 1;
  const activeCountryCfg = getCountryConfig(countryCode);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch(`/api/fresh?country=${encodeURIComponent(countryCode)}`).then((r) => (r.ok ? safeReadJson<{ stores?: FreshStoreView[] }>(r) : null)),
      apiFetch(`/api/food?country=${encodeURIComponent(countryCode)}`).then((r) => (r.ok ? safeReadJson<{ restaurants?: FoodRestaurantView[] }>(r) : null)),
    ])
      .then(([freshData, foodData]) => {
        if (!active) return;
        setFreshStores(Array.isArray(freshData?.stores) ? freshData.stores.slice(0, 3) : []);
        setRestaurants(Array.isArray(foodData?.restaurants) ? foodData.restaurants.slice(0, 3) : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [countryCode]);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch('/api/reviews/recent').then((r) => (r.ok ? safeReadJson<{ reviews?: RecentReview[] }>(r) : null)),
      apiFetch('/api/sellers').then((r) => (r.ok ? safeReadJson<{ sellers?: VerifiedSellerSummary[] }>(r) : null)),
    ])
      .then(([revData, selData]) => {
        if (!active) return;
        setRecentReviews(Array.isArray(revData?.reviews) ? revData.reviews : []);
        setSellers(Array.isArray(selData?.sellers) ? selData.sellers : []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const heroProducts = products.filter((p) => p.featured).slice(0, 4);
  const activeHeroProduct = heroProducts[heroIdx] ?? products[0];
  const trendingProducts = products.slice(0, 6);
  const spotlightProduct = trendingProducts[0];
  const secondaryTrending = trendingProducts.slice(1, 7);

  const eliteProducts = products
    .filter((p) => p.brandTier === 'elite' || p.authenticityStatus === 'elite_authenticated')
    .slice(0, 3);
  const displayElite =
    eliteProducts.length > 0
      ? eliteProducts
      : [...products].sort((a, b) => b.priceCents - a.priceCents).slice(0, 3);

  const localOrAffordable = products
    .filter((p) => p.brandTier === 'affordable' || !p.isCrossBorder)
    .slice(0, 3);
  const displayAffordable =
    localOrAffordable.length > 0
      ? localOrAffordable
      : [...products].sort((a, b) => a.priceCents - b.priceCents).slice(0, 3);

  const categoryImageMap = new Map<string, string>();
  for (const p of products) {
    if (!categoryImageMap.has(p.categorySlug)) {
      categoryImageMap.set(p.categorySlug, p.imageUrl);
    }
  }

  const departmentHighlights = [
    { label: 'Fashion', image: IMG_FASHION, query: 'fashion', sub: 'Tailored coats & leather' },
    { label: 'Electronics', image: IMG_AUDIO, query: 'audio', sub: 'Reference acoustics' },
    { label: 'Beauty', image: IMG_BEAUTY, query: 'beauty', sub: 'Botanical skincare & scent' },
    { label: 'Home & Living', image: IMG_CHAIR, query: 'furniture', sub: 'Architectural seating' },
  ];

  const scrollToDiscover = () => {
    document.getElementById('discover-vintora')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="w-full overflow-x-clip">
      {/* 1. CINEMATIC HERO EXPERIENCE */}
      <section className="vintora-ambient-espresso relative overflow-hidden">
        {/* Fine architectural hairline backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 vintora-atelier-grid opacity-55"
        />

        <div className="relative vintora-container pt-10 pb-14 sm:pt-12 sm:pb-16 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.62, ease: VINTORA_EASE }}
              className="lg:col-span-5 flex flex-col justify-center space-y-6"
            >
              <motion.p
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.08, ease: VINTORA_EASE }}
                className="vintora-kicker-gold"
              >
                Global Marketplace · {activeCountryCfg.name}
              </motion.p>

              <motion.h1
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.14, ease: VINTORA_EASE }}
                className="font-display text-[clamp(2.55rem,4.7vw,4.35rem)] leading-[1.03] tracking-tight text-[#F7F3EC]"
              >
                Objects Crafted to{' '}
                <span className="vintora-gold-text italic inline-block pr-[0.16em] pl-[0.04em]">
                  Endure
                </span>
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, delay: 0.22, ease: VINTORA_EASE }}
                className="text-[15px] leading-[1.7] text-[#D8CDBC] max-w-[46ch]"
              >
                A vintage-inspired global marketplace connecting discerning buyers with verified ateliers, luxury editions, everyday local makers, fresh groceries, and curated dining.
              </motion.p>

              <motion.form
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.52, delay: 0.28, ease: VINTORA_EASE }}
                onSubmit={(e) => {
                  e.preventDefault();
                  onSearchSubmit();
                }}
                className="flex items-stretch border border-[#C9A46B]/42 bg-[#1D1712]/88 backdrop-blur-sm rounded-[4px] max-w-md focus-within:border-[#E7CA94] focus-within:shadow-[0_0_0_3px_rgba(201,164,107,0.16)] transition-all shadow-[0_14px_34px_rgba(0,0,0,0.34)]"
              >
                <input
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search watches, fashion, audio, furniture..."
                  className="flex-1 px-4 py-3 text-sm bg-transparent focus:outline-none text-[#F7F3EC] placeholder:text-[#A89A8A]"
                  aria-label="Search VINTORA marketplace"
                />
                <button
                  type="submit"
                  className="px-4 text-[#DFC08A] hover:text-[#16120F] hover:bg-[#DFC08A] transition-colors rounded-r-[3px]"
                  aria-label="Submit marketplace search"
                >
                  <Search className="w-4 h-4" />
                </button>
              </motion.form>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.52, delay: 0.34, ease: VINTORA_EASE }}
                className="flex flex-wrap items-center gap-3 pt-1"
              >
                <MagneticWrapper>
                  <button
                    type="button"
                    onClick={() => onExploreMarketplace()}
                    className="vintora-btn-gold px-6 py-3"
                  >
                    Explore Marketplace
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </MagneticWrapper>
                <button
                  type="button"
                  onClick={scrollToDiscover}
                  className="vintora-btn-outline-light px-5 py-3"
                >
                  Discover <VintoraWordmark />
                </button>
              </motion.div>

              {!isSignedIn && (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#CBBFAE]">
                  <span>New to <VintoraWordmark />?</span>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signup')}
                    className="vintora-link-underline text-[#DFC08A] hover:text-white font-medium"
                  >
                    Create Account
                  </button>
                  <span aria-hidden="true" className="text-[#6D583F]">·</span>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('signin')}
                    className="vintora-link-underline text-[#F7F3EC] hover:text-[#DFC08A] font-medium"
                  >
                    Sign In
                  </button>
                </div>
              )}

              <div className="pt-5 border-t border-[#3B2E25] flex flex-wrap gap-x-7 gap-y-2 text-xs text-[#B9AB99]">
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#DFC08A]" />
                  Free shipping over{' '}
                  {formatMoney(
                    activeCountryCfg.shippingOptions[0]?.freeThresholdCentsUsd ?? 50000,
                    currency,
                    rate,
                  )}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <RotateCcw className="w-3.5 h-3.5 text-[#DFC08A]" />
                  30-day atelier returns
                </span>
              </div>
            </motion.div>

            {/* Right: Layered Editorial Showcase Frame */}
            <motion.div
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.72, delay: 0.16, ease: VINTORA_EASE }}
              className="lg:col-span-7 flex flex-col gap-3.5"
            >
              <div className="relative p-1.5 sm:p-2 rounded-[8px] border border-[#C9A46B]/30 bg-gradient-to-br from-[#2B221A]/80 to-[#14100C]/90 shadow-[0_32px_70px_rgba(0,0,0,0.52)]">
                <button
                  type="button"
                  onClick={() => activeHeroProduct && onOpenProduct(activeHeroProduct)}
                  className="group relative block aspect-[4/3] lg:aspect-[16/11] w-full overflow-hidden bg-[#1D1712] rounded-[4px] text-left"
                >
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={activeHeroProduct?.id ?? 'default-hero'}
                      initial={{ opacity: 0, scale: 1.05 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.99 }}
                      transition={{ duration: 0.58, ease: VINTORA_EASE }}
                      className="w-full h-full"
                    >
                      <EditorialImage
                        src={activeHeroProduct?.imageUrl || IMG_WATCH}
                        alt={activeHeroProduct?.title || 'VINTORA featured craft showcase'}
                        priority
                        className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.035]"
                      />
                    </motion.div>
                  </AnimatePresence>

                  <div className="absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-[#120D0A]/94 via-[#120D0A]/48 to-transparent pointer-events-none" />

                  {activeHeroProduct && (
                    <div className="absolute bottom-5 left-5 right-5 flex flex-col sm:flex-row sm:items-end justify-between gap-3 text-[#F7F3EC]">
                      <div className="space-y-1">
                        <p className="text-[11px] uppercase tracking-[0.16em] text-[#DFC08A] font-medium">
                          {String(heroIdx + 1).padStart(2, '0')} · {activeHeroProduct.brand} ·{' '}
                          {activeHeroProduct.originCountry}
                        </p>
                        <p className="font-display text-xl sm:text-2xl lg:text-[26px] leading-snug">
                          {activeHeroProduct.title}
                        </p>
                      </div>
                      <span className="self-start sm:self-end px-3.5 py-1.5 rounded-[4px] bg-[#16120F]/82 backdrop-blur-md border border-[#C9A46B]/40 text-sm font-semibold text-[#E7CE9F] tabular-nums shrink-0 shadow-lg">
                        {formatMoney(activeHeroProduct.priceCents, currency, rate)}
                      </span>
                    </div>
                  )}
                </button>
              </div>

              {heroProducts.length > 1 && (
                <div className="grid grid-cols-4 gap-3">
                  {heroProducts.map((item, idx) => {
                    const selected = heroIdx === idx;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setHeroIdx(idx)}
                        className={`group relative overflow-hidden rounded-[4px] transition-all duration-300 text-left ${
                          selected
                            ? 'ring-1 ring-[#DFC08A] shadow-[0_6px_18px_rgba(201,164,107,0.22)] opacity-100'
                            : 'opacity-60 hover:opacity-95'
                        }`}
                        aria-label={`Showcase ${item.title}`}
                      >
                        <div className="aspect-[16/10] w-full overflow-hidden bg-[#1D1712]">
                          <EditorialImage
                            src={item.imageUrl}
                            alt={item.title}
                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>
                        <div
                          className={`h-[2px] w-full transition-colors duration-300 ${
                            selected ? 'bg-[#DFC08A]' : 'bg-[#3D3027]'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              )}
            </motion.div>
          </div>
        </div>
        <div className="vintora-gold-rule" />
      </section>

      {/* 2. EXPLORE CATEGORIES — Asymmetric Editorial Mosaic */}
      <AtelierReveal
        id="discover-vintora"
        className="vintora-surface-champagne py-16 lg:py-22 border-b border-[#D4C7AD]"
      >
        <div className="vintora-container">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <p className="vintora-kicker">Curated Departments</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] text-[#16120F]">
                Explore Categories
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onExploreMarketplace({ category: 'all' })}
              className="vintora-btn-secondary py-2.5 text-xs"
            >
              Browse all listings
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5">
            {categories.map((cat, idx) => {
              const isLead = idx === 0 && categories.length >= 4;
              return (
                <motion.button
                  key={cat.id}
                  type="button"
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{ duration: 0.5, delay: Math.min(idx * 0.05, 0.25), ease: VINTORA_EASE }}
                  onClick={() => onExploreMarketplace({ category: cat.slug })}
                  className={`group relative overflow-hidden rounded-[6px] border border-[#C8B79A] bg-[#16120F] shadow-[0_10px_28px_rgba(22,18,15,0.14)] hover:-translate-y-1 transition-all duration-300 text-left ${
                    isLead
                      ? 'col-span-2 lg:col-span-6 lg:row-span-2 aspect-[16/10] lg:aspect-auto lg:min-h-[380px]'
                      : 'col-span-1 lg:col-span-3 aspect-[4/3]'
                  }`}
                >
                  <EditorialImage
                    src={resolveCategoryPhoto(cat.slug, cat.name, categoryImageMap.get(cat.slug))}
                    alt={cat.name}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#140F0C]/92 via-[#140F0C]/30 to-transparent" />
                  <div
                    className={`absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 text-[#F7F3EC] ${
                      isLead ? 'p-5 sm:p-7' : 'p-3.5 sm:p-4'
                    }`}
                  >
                    <div>
                      <p className="text-[10px] uppercase tracking-[0.18em] text-[#DFC08A] tabular-nums">
                        {String(idx + 1).padStart(2, '0')} · {cat.productCount} pieces
                      </p>
                      <span
                        className={`block font-display leading-tight group-hover:text-[#DFC08A] transition-colors mt-0.5 ${
                          isLead ? 'text-2xl sm:text-3xl lg:text-[34px]' : 'text-base sm:text-lg'
                        }`}
                      >
                        {cat.name}
                      </span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[#DFC08A] shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      </AtelierReveal>

      {/* 3. TRENDING NOW — Editorial Spotlight + Grid */}
      <AtelierReveal className="vintora-surface-parchment py-16 lg:py-22">
        <div className="vintora-container space-y-10">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="vintora-kicker">Live Catalog Picks</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] text-[#16120F]">
                Trending Now
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onExploreMarketplace()}
              className="vintora-btn-primary py-2.5 text-xs"
            >
              View full marketplace
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {catalogError ? (
            <div className="vintora-panel p-8 text-sm text-[#8E2D24]">{catalogError}</div>
          ) : loadingCatalog ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {[1, 2, 3].map((n) => (
                <div key={n} className="space-y-3">
                  <div className="aspect-[4/3] vintora-shimmer rounded-[6px]" />
                  <div className="h-4 w-28 vintora-shimmer rounded" />
                  <div className="h-5 w-3/4 vintora-shimmer rounded" />
                </div>
              ))}
            </div>
          ) : (
            <div className="space-y-9">
              {/* Spotlight Editorial Feature */}
              {spotlightProduct && (
                <article className="grid grid-cols-1 lg:grid-cols-12 overflow-hidden rounded-[6px] border border-[#C9A46B]/35 bg-[#1B1511] text-[#F7F3EC] shadow-[0_22px_54px_rgba(22,18,15,0.22)]">
                  <button
                    type="button"
                    onClick={() => onOpenProduct(spotlightProduct)}
                    className="group lg:col-span-7 relative aspect-[4/3] lg:aspect-auto lg:min-h-[380px] overflow-hidden bg-[#120E0B] text-left"
                  >
                    <EditorialImage
                      src={spotlightProduct.imageUrl}
                      alt={spotlightProduct.title}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                    />
                  </button>
                  <div className="lg:col-span-5 p-6 sm:p-8 lg:p-10 flex flex-col justify-between gap-6">
                    <div className="space-y-3.5">
                      <p className="vintora-kicker-gold">
                        Editor’s Spotlight · {spotlightProduct.brand}
                      </p>
                      <h3 className="font-display text-2xl sm:text-3xl lg:text-[34px] leading-[1.12] text-[#F7F3EC]">
                        {spotlightProduct.title}
                      </h3>
                      <p className="text-sm text-[#CFC3B2] leading-relaxed line-clamp-3">
                        {spotlightProduct.description}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#DFC08A] pt-1">
                        <span>{spotlightProduct.originCountry}</span>
                        <span aria-hidden="true" className="text-[#6D583F]">·</span>
                        <span>{spotlightProduct.sellerName}</span>
                        {spotlightProduct.avgRating > 0 && (
                          <>
                            <span aria-hidden="true" className="text-[#6D583F]">·</span>
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Star className="w-3 h-3 fill-[#DFC08A]" />
                              {spotlightProduct.avgRating.toFixed(1)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="space-y-4 pt-5 border-t border-[#382C23]">
                      <div className="flex items-baseline gap-3">
                        <span className="text-2xl font-semibold text-[#DFC08A] tabular-nums">
                          {formatMoney(spotlightProduct.priceCents, currency, rate)}
                        </span>
                        {typeof spotlightProduct.compareAtPriceCents === 'number' &&
                          spotlightProduct.compareAtPriceCents > spotlightProduct.priceCents && (
                            <span className="text-sm line-through text-[#9A8B7A] tabular-nums">
                              {formatMoney(spotlightProduct.compareAtPriceCents, currency, rate)}
                            </span>
                          )}
                      </div>
                      <div className="flex flex-wrap gap-3">
                        <button
                          type="button"
                          disabled={spotlightProduct.stock <= 0}
                          onClick={() => onQuickAdd(spotlightProduct)}
                          className="vintora-btn-gold flex-1 min-w-[140px]"
                        >
                          <Plus className="w-4 h-4" />
                          {spotlightProduct.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenProduct(spotlightProduct)}
                          className="vintora-btn-outline-light"
                        >
                          Inspect
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              )}

              {/* Remaining Catalog Pieces */}
              {secondaryTrending.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
                  {secondaryTrending.map((p, idx) => (
                    <motion.div
                      key={p.id}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.08 }}
                      transition={{ duration: 0.48, delay: Math.min(idx * 0.06, 0.24), ease: VINTORA_EASE }}
                    >
                      <ProductCard
                        product={p}
                        currency={currency}
                        isSaved={wishlistIds.includes(p.id)}
                        onSelect={onOpenProduct}
                        onQuickAdd={onQuickAdd}
                        onToggleWishlist={onToggleWishlist}
                      />
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </AtelierReveal>

      {/* 4. THREE DESTINATIONS DISCOVERY DASHBOARD */}
      <AtelierReveal className="vintora-surface-champagne py-16 lg:py-22 border-t border-[#D8CCB8]">
        <div className="vintora-container">
          <BrandTiersSection
            countryCode={countryCode}
            brands={brands}
            loading={loadingBrands}
            activeTier="all"
            onSelectTier={(tier) => onExploreMarketplace({ tier })}
            onSelectBrand={(brandName) => onExploreMarketplace({ query: brandName })}
          />
        </div>
      </AtelierReveal>

      {/* 5. VINTORA ELITE — Layered Dark Atelier Campaign */}
      <AtelierReveal className="vintora-ambient-espresso relative text-[#F7F3EC] py-18 lg:py-24 border-t border-b border-[#C9A46B]/30 overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 vintora-atelier-grid opacity-35"
        />
        <div className="relative vintora-container space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-stretch">
            <div className="lg:col-span-7 relative p-2 rounded-[8px] border border-[#C9A46B]/32 bg-[#120D0A]/70 shadow-[0_28px_64px_rgba(0,0,0,0.48)]">
              <EditorialParallax offset={22} className="w-full h-full min-h-[300px] lg:min-h-[420px] rounded-[4px]">
                <EditorialImage
                  src={IMG_ELITE}
                  alt="VINTORA Elite watchmaking and Italian leather atelier workbench"
                  className="w-full h-full min-h-[300px] lg:min-h-[420px] object-cover"
                />
              </EditorialParallax>
            </div>
            <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
              <div className="flex items-center gap-2 flex-wrap">
                <VintoraLogo tone="gold" size="sm" alignLeft />
                <p className="vintora-kicker-gold">Elite Collection</p>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[44px] leading-[1.08] text-[#F7F3EC]">
                Authenticated Horology, Leather &amp; Rare Editions
              </h2>
              <p className="text-sm text-[#D6CBB9] leading-relaxed">
                Every Elite piece is sourced from vetted workshops with transparent provenance notes, serialized documentation, and insured international courier handling.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <MagneticWrapper>
                  <button
                    type="button"
                    onClick={() => onExploreMarketplace({ tier: 'elite' })}
                    className="vintora-btn-gold"
                  >
                    Explore Elite Tier
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </MagneticWrapper>
                <button
                  type="button"
                  onClick={onOpenShowroom}
                  className="vintora-btn-outline-light"
                >
                  Atelier Gallery
                </button>
              </div>
            </div>
          </div>

          {displayElite.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
              {displayElite.map((p, idx) => (
                <motion.button
                  key={p.id}
                  type="button"
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.1 }}
                  transition={{ duration: 0.5, delay: idx * 0.08, ease: VINTORA_EASE }}
                  onClick={() => onOpenProduct(p)}
                  className="group flex flex-col overflow-hidden rounded-[6px] border border-[#C9A46B]/30 bg-[#1F1914] hover:border-[#E7CA94] hover:-translate-y-1 transition-all duration-300 text-left shadow-[0_14px_34px_rgba(0,0,0,0.34)]"
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#14110E]">
                    <EditorialImage
                      src={p.imageUrl}
                      alt={p.title}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                    />
                  </div>
                  <div className="p-5 flex items-end justify-between gap-3">
                    <div>
                      <p className="text-[11px] text-[#DFC08A]">
                        {p.brand} · {p.originCountry}
                      </p>
                      <p className="font-display text-lg text-[#F7F3EC] leading-snug mt-0.5 group-hover:text-[#DFC08A] transition-colors">
                        {p.title}
                      </p>
                    </div>
                    <span className="text-sm font-semibold text-[#DFC08A] tabular-nums shrink-0">
                      {formatMoney(p.priceCents, currency, rate)}
                    </span>
                  </div>
                </motion.button>
              ))}
            </div>
          )}
        </div>
      </AtelierReveal>

      {/* 6. AFFORDABLE & LOCAL FINDS */}
      <AtelierReveal className="vintora-surface-parchment py-16 lg:py-22">
        <div className="vintora-container">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <p className="vintora-kicker">Independent Makers &amp; Everyday Value</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] text-[#16120F]">
                Affordable &amp; Local Finds
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onExploreMarketplace({ tier: 'affordable' })}
              className="vintora-btn-secondary py-2.5 text-xs"
            >
              Shop local &amp; affordable
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
            {displayAffordable.map((p) => (
              <ProductCard
                key={p.id}
                product={p}
                currency={currency}
                isSaved={wishlistIds.includes(p.id)}
                onSelect={onOpenProduct}
                onQuickAdd={onQuickAdd}
                onToggleWishlist={onToggleWishlist}
              />
            ))}
          </div>
        </div>
      </AtelierReveal>

      {/* 7. VINTORA FRESH */}
      <AtelierReveal className="vintora-ambient-olive text-[#F7F3EC] py-16 lg:py-22 border-t border-[#C9A46B]/25">
        <div className="vintora-container space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-5 flex flex-col justify-center space-y-5">
              <div className="flex items-center gap-2 flex-wrap">
                <VintoraLogo tone="gold" size="sm" alignLeft />
                <p className="vintora-kicker-gold inline-flex items-center gap-1.5">
                  <ShoppingBasket className="w-3.5 h-3.5" />
                  Grocery · {activeCountryCfg.name}
                </p>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.1] text-[#F7F3EC]">
                Daily Essentials &amp; Seasonal Harvests
              </h2>
              <p className="text-sm text-[#D6D4C8] leading-relaxed">
                Browse neighborhood grocers, smart weight-based produce, kitchen supplies, and regional appliances matched to your market. Live courier dispatch activates as local partners onboard.
              </p>
              <div>
                <button type="button" onClick={onOpenFresh} className="vintora-btn-gold">
                  Browse <VintoraWordmark /> Grocery
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="lg:col-span-7 rounded-[6px] border border-[#C9A46B]/30 bg-[#16120F] shadow-2xl overflow-hidden">
              <EditorialParallax offset={20} className="w-full h-full min-h-[290px]">
                <EditorialImage
                  src={IMG_FRESH}
                  alt="Fresh artisanal sourdough, heirloom tomatoes, herbs, olive oil, and cheese"
                  className="w-full h-full min-h-[290px] object-cover"
                />
              </EditorialParallax>
            </div>
          </div>

          {freshStores.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {freshStores.map((store) => (
                <button
                  key={store.id}
                  type="button"
                  onClick={onOpenFresh}
                  className="group p-5 rounded-[6px] border border-[#C9A46B]/25 bg-[#16120F]/50 hover:bg-[#16120F]/75 hover:border-[#DFC08A] transition-all duration-300 text-left space-y-1.5"
                >
                  <p className="text-[11px] text-[#DFC08A]">
                    {store.city} · {store.deliveryWindow || 'Partner onboarding'}
                  </p>
                  <h3 className="font-display text-xl text-[#F7F3EC] group-hover:text-[#DFC08A] transition-colors">
                    {store.name}
                  </h3>
                  <p className="text-xs text-[#C7C9BE] line-clamp-2">{store.description}</p>
                  <p className="text-[11px] text-[#DFC08A] pt-1.5 tabular-nums inline-flex items-center gap-1">
                    <span>{store.items.length} sample items · Preview directory</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-1" />
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </AtelierReveal>

      {/* 8. VINTORA FOOD */}
      <AtelierReveal className="bg-[#1A1411] text-[#F7F3EC] py-16 lg:py-22 border-t border-[#C9A46B]/25">
        <div className="vintora-container space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-7 overflow-hidden rounded-[6px] border border-[#C9A46B]/30 bg-[#120E0B] shadow-2xl order-2 lg:order-1">
              <EditorialParallax offset={20} className="w-full h-full min-h-[290px]">
                <EditorialImage
                  src={IMG_FOOD}
                  alt="Candlelit dining table with saffron risotto, flatbread, and brass cutlery"
                  className="w-full h-full min-h-[290px] object-cover"
                />
              </EditorialParallax>
            </div>
            <div className="lg:col-span-5 flex flex-col justify-center space-y-5 order-1 lg:order-2">
              <div className="flex items-center gap-2 flex-wrap">
                <VintoraLogo tone="gold" size="sm" alignLeft />
                <p className="vintora-kicker-gold inline-flex items-center gap-1.5">
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  Food · {activeCountryCfg.name}
                </p>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.1] text-[#F7F3EC]">
                Regional Kitchens &amp; Curated Menus
              </h2>
              <p className="text-sm text-[#D6CBB9] leading-relaxed">
                Explore independent restaurants, regional specialties, and chef-led dining previews tailored to your city and currency.
              </p>
              <div>
                <button type="button" onClick={onOpenFood} className="vintora-btn-gold">
                  Explore <VintoraWordmark /> Food
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {restaurants.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {restaurants.map((rest) => (
                <button
                  key={rest.id}
                  type="button"
                  onClick={onOpenFood}
                  className="group p-5 rounded-[6px] border border-[#3D3027] bg-[#241C17] hover:bg-[#2C211B] hover:border-[#DFC08A] transition-all duration-300 text-left space-y-1.5"
                >
                  <p className="text-[11px] text-[#DFC08A]">
                    {rest.city} · {rest.cuisine} · {rest.priceTier}
                  </p>
                  <h3 className="font-display text-xl text-[#F7F3EC] group-hover:text-[#DFC08A] transition-colors">
                    {rest.name}
                  </h3>
                  <p className="text-xs text-[#CBBFAE] line-clamp-2">{rest.description}</p>
                  <p className="text-[11px] text-[#DFC08A] pt-1.5 tabular-nums inline-flex items-center gap-1">
                    <span>{rest.menuItems.length} menu highlights · {rest.hoursLabel}</span>
                    <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-1" />
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      </AtelierReveal>

      {/* 9. DISCOVER THROUGH VIDEO */}
      {videos.length > 0 && (
        <AtelierReveal className="vintora-ambient-burgundy text-[#F7F3EC] py-16 lg:py-22">
          <div className="vintora-container">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
              <div>
                <p className="vintora-kicker-gold">Atelier Dispatches</p>
                <h2 className="mt-1 font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] text-[#F7F3EC]">
                  Discover Through Video
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenStories}
                className="vintora-btn-outline-light py-2.5 text-xs"
              >
                All shoppable stories
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {videos.slice(0, 4).map((v, idx) => {
                const linked = products.find((p) => p.id === v.productId);
                return (
                  <motion.button
                    key={v.id}
                    type="button"
                    initial={{ opacity: 0, y: 18 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.1 }}
                    transition={{ duration: 0.5, delay: idx * 0.06, ease: VINTORA_EASE }}
                    onClick={() => (linked ? onOpenProduct(linked) : onOpenStories())}
                    className="group relative aspect-[3/4] w-full overflow-hidden rounded-[6px] border border-[#C9A46B]/32 bg-[#16120F] text-left shadow-xl hover:-translate-y-1.5 hover:border-[#E7CA94] transition-all duration-300"
                  >
                    <EditorialImage
                      src={v.posterUrl}
                      alt={v.title}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#16120F]/94 via-[#16120F]/28 to-transparent" />
                    <span className="absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-[#16120F]/76 backdrop-blur-sm border border-[#C9A46B]/35 text-[11px] text-[#F7F3EC]">
                      <Play className="w-3 h-3 fill-[#DFC08A] text-[#DFC08A]" />
                      <span className="tabular-nums">{v.durationLabel}</span>
                    </span>
                    <div className="absolute bottom-4 left-4 right-4 space-y-1">
                      <p className="text-[11px] text-[#DFC08A]">
                        {v.sellerName} · {v.sellerCountry}
                      </p>
                      <p className="font-display text-lg leading-snug text-[#F7F3EC] group-hover:text-[#DFC08A] transition-colors">
                        {v.title}
                      </p>
                      <p className="text-xs text-[#E2D6C8] tabular-nums">
                        {formatMoney(v.productPriceCents, currency, rate)}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </div>
        </AtelierReveal>
      )}

      {/* 10. CURATED COLLECTIONS */}
      <AtelierReveal className="vintora-surface-champagne py-16 lg:py-22 border-b border-[#D4C7AD]">
        <div className="vintora-container space-y-9">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="vintora-kicker">Editorial Edits</p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] text-[#16120F]">
                Curated Collections
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenShowroom}
              className="vintora-btn-secondary py-2.5 text-xs"
            >
              Explore Atelier Gallery
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
            {departmentHighlights.map((col, idx) => (
              <button
                key={col.label}
                type="button"
                onClick={() => onExploreMarketplace({ query: col.query })}
                className={`group relative overflow-hidden rounded-[6px] border border-[#C5B69F] bg-[#16120F] text-left shadow-[0_12px_30px_rgba(22,18,15,0.14)] hover:-translate-y-1 transition-all duration-300 ${
                  idx === 0 || idx === 3
                    ? 'md:col-span-7 aspect-[16/10] sm:aspect-[16/9] min-h-[220px] md:min-h-[280px] lg:min-h-[340px]'
                    : 'md:col-span-5 aspect-[4/3] md:aspect-auto min-h-[220px] md:min-h-[280px] lg:min-h-[340px]'
                }`}
              >
                <EditorialImage
                  src={col.image}
                  alt={col.label}
                  className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#16120F]/92 via-[#16120F]/28 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-3 text-[#F7F3EC]">
                  <div>
                    <p className="text-xs text-[#DFC08A]">{col.sub}</p>
                    <p className="font-display text-2xl sm:text-3xl mt-0.5 group-hover:text-[#DFC08A] transition-colors">
                      {col.label}
                    </p>
                  </div>
                  <ArrowRight className="w-5 h-5 text-[#DFC08A] shrink-0 transition-transform duration-300 group-hover:translate-x-1" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </AtelierReveal>

      {/* 11. AI SHOPPING CONCIERGE */}
      <AtelierReveal className="vintora-ambient-olive text-[#F7F3EC] py-16 lg:py-22">
        <div className="vintora-container grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-5">
            <p className="vintora-kicker-gold inline-flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              AI Shopping Concierge
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.1] text-[#F7F3EC]">
              Compare Craft, Upload Photos, Check Real Stock
            </h2>
            <p className="text-sm text-[#D6D4C8] leading-relaxed max-w-[54ch]">
              Grounded directly in <VintoraWordmark />&rsquo;s live catalog, pricing, and country payment options. Ask for gift pairings under budget, upload a reference image for visual matching, or check your order status after signing in.
            </p>
            <MagneticWrapper>
              <button type="button" onClick={() => onOpenConcierge()} className="vintora-btn-gold">
                Open Concierge
                <ArrowRight className="w-4 h-4" />
              </button>
            </MagneticWrapper>
          </div>
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {[
              'Compare your chronograph watch and reference headphones',
              `Which payment methods work in ${activeCountryCfg.name}?`,
              'Recommend timeless gifts under $400 USD',
              'Find matching leather travel gear for my bag',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onOpenConcierge(prompt)}
                className="group p-4 rounded-[6px] border border-[#C9A46B]/30 bg-[#16120F]/55 hover:bg-[#16120F]/82 hover:border-[#DFC08A] text-left text-xs text-[#F4EDE2] leading-relaxed transition-all duration-200 flex flex-col justify-between gap-3"
              >
                <span>{prompt}</span>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#DFC08A] opacity-80 group-hover:opacity-100">
                  Ask now
                  <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-1" />
                </span>
              </button>
            ))}
          </div>
        </div>
      </AtelierReveal>

      {/* 12. BECOME A SELLER */}
      <AtelierReveal className="vintora-surface-parchment py-16 lg:py-22 border-b border-[#DCD2C2]">
        <div className="vintora-container grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
            <p className="vintora-kicker inline-flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5" />
              Independent Workshops &amp; Brands
            </p>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-[42px] leading-[1.08] text-[#16120F]">
              Become a <VintoraWordmark /> Seller
            </h2>
            <p className="text-sm text-[#4E433A] leading-relaxed max-w-[52ch]">
              Launch a storefront reaching buyers across 9 supported currencies and regional markets. Publish real inventory, manage shipping lead times, and submit your workshop for moderation review.
            </p>
            <div className="pt-1">
              <button type="button" onClick={onOpenSeller} className="vintora-btn-primary">
                Open Seller Studio
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="lg:col-span-6 overflow-hidden rounded-[6px] border border-[#DCD2C2] bg-[#16120F] shadow-[0_18px_44px_rgba(22,18,15,0.16)]">
            <EditorialParallax offset={18} className="w-full h-full min-h-[300px]">
              <EditorialImage
                src={IMG_HERO_GALLERY}
                alt="Curated independent atelier interior displaying leather and hardware"
                className="w-full h-full min-h-[300px] object-cover"
              />
            </EditorialParallax>
          </div>
        </div>
      </AtelierReveal>

      {/* 13. GLOBAL SHOPPING */}
      <AtelierReveal className="vintora-surface-champagne py-16 lg:py-22 border-b border-[#D8CCB8]">
        <div className="vintora-container space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="vintora-kicker inline-flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5" />
                International Markets
              </p>
              <h2 className="mt-1 font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] text-[#16120F]">
                Global Shopping, Localized
              </h2>
            </div>
            <p className="text-xs text-[#4E433A] max-w-md">
              Switching markets adapts currency, regional brands, bank directories, Cash on Delivery availability, tax calculation, and postal validation.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {COUNTRY_LIST.map((m) => {
              const selected = m.code === countryCode;
              return (
                <button
                  key={m.code}
                  type="button"
                  onClick={() => onCountryChange(m.code)}
                  className={`p-4 rounded-[6px] border text-left transition-all duration-200 hover:-translate-y-0.5 ${
                    selected
                      ? 'bg-[#16120F] text-[#F7F3EC] border-[#DFC08A] shadow-[0_12px_26px_rgba(22,18,15,0.22)]'
                      : 'bg-[#FCFBF8] text-[#1D1713] border-[#DCD2C2] hover:border-[#8A653A] hover:shadow-md'
                  }`}
                >
                  <p
                    className={`text-xs font-semibold ${
                      selected ? 'text-[#DFC08A]' : 'text-[#8A653A]'
                    }`}
                  >
                    {m.code} · {m.defaultCurrency}
                  </p>
                  <p className="font-display text-lg mt-0.5 leading-tight">{m.name}</p>
                  <p
                    className={`text-[11px] mt-1 ${
                      selected ? 'text-[#CBBFAE]' : 'text-[#706256]'
                    }`}
                  >
                    {m.codAvailable ? 'COD available' : 'Prepaid & bank transfer'}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      </AtelierReveal>

      {/* 14. CUSTOMER TRUST */}
      <AtelierReveal className="vintora-surface-parchment py-16 lg:py-22">
        <div className="vintora-container space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
            <div className="lg:col-span-5 space-y-4">
              <p className="vintora-kicker inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Verified Commerce Standards
              </p>
              <h2 className="font-display text-3xl sm:text-4xl lg:text-[40px] leading-[1.08] text-[#16120F]">
                Built on Transparent Trust
              </h2>
              <p className="text-sm text-[#4E433A] leading-relaxed">
                Every storefront undergoes moderation before earning verified status. Bank transfers require reconciliation confirmation, and raw card numbers are never collected on this platform.
              </p>
              <div className="pt-2 divide-y divide-[#D5C9B6] border-t border-b border-[#D5C9B6] text-xs text-[#4E433A]">
                <div className="py-3.5 flex items-center justify-between">
                  <span>Active verified storefronts</span>
                  <strong className="font-mono-tabular text-sm text-[#16120F]">{sellers.length}</strong>
                </div>
                <div className="py-3.5 flex items-center justify-between">
                  <span>Return policy window</span>
                  <strong className="font-mono-tabular text-sm text-[#16120F]">30 days</strong>
                </div>
                <div className="py-3.5 flex items-center justify-between">
                  <span>Supported global markets</span>
                  <strong className="font-mono-tabular text-sm text-[#16120F]">{COUNTRY_LIST.length}</strong>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7">
              {recentReviews.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {recentReviews.slice(0, 4).map((rev) => (
                    <button
                      key={rev.id}
                      type="button"
                      onClick={() => onOpenProductBySlug(rev.productSlug)}
                      className="vintora-card-elevated p-5 text-left space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-0.5 text-[#8A653A]">
                          {Array.from({ length: Math.min(5, Math.max(1, rev.rating)) }).map((_, i) => (
                            <Star key={i} className="w-3.5 h-3.5 fill-current" />
                          ))}
                        </span>
                        {rev.verifiedPurchase && (
                          <span className="text-[11px] text-[#2C5E44] font-medium">
                            Verified purchase
                          </span>
                        )}
                      </div>
                      {rev.title && (
                        <p className="font-display text-base text-[#16120F] leading-snug">
                          {rev.title}
                        </p>
                      )}
                      <p className="text-xs text-[#4E433A] line-clamp-3 leading-relaxed">
                        {rev.body}
                      </p>
                      <p className="text-[11px] text-[#706256] pt-1">
                        {rev.authorName} · {rev.productTitle}
                      </p>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="p-8 rounded-[6px] border border-[#DCD2C2] bg-[#FCFBF8] space-y-2 shadow-[0_6px_22px_rgba(22,18,15,0.06)]">
                  <p className="font-display text-xl text-[#16120F]">Genuine Customer Reviews</p>
                  <p className="text-xs text-[#4E433A] leading-relaxed">
                    Customer reviews appear here automatically once verified buyers submit feedback on live product pages — no placeholder testimonials are ever shown.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </AtelierReveal>
    </div>
  );
}
