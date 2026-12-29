import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { getCountryConfig } from '../lib/commerceConfig.ts';
import type { ProductSummary } from '../types.ts';

export interface WelcomeSlideItem {
  id: string;
  kind: 'product' | 'lifestyle';
  imageUrl: string;
  imageAlt: string;
  kicker: string;
  collectionLabel: string;
  headline: string;
  description: string;
  ctaLabel: string;
  productSlug?: string;
  categoryQuery?: string;
}

const SLIDE_DURATION_MS = 6200;

const LIFESTYLE_CAMPAIGN_SLIDES: WelcomeSlideItem[] = [
  {
    id: 'lifestyle-watch',
    kind: 'lifestyle',
    imageUrl: '/src/assets/images/welcome_lifestyle_watch_1798446958661.jpg',
    imageAlt: 'Person adjusting a brushed-steel chronograph watch by a sunlit cafe window',
    kicker: 'Editorial Showcase · Watches',
    collectionLabel: 'Horology & Timepieces',
    headline: 'Timeless Style. Modern Living.',
    description: 'Mechanical craft and heirloom proportions curated for every wrist.',
    ctaLabel: 'Explore Watches',
    categoryQuery: 'watch',
  },
  {
    id: 'lifestyle-handbag',
    kind: 'lifestyle',
    imageUrl: '/src/assets/images/welcome_lifestyle_handbag_1798446959601.jpg',
    imageAlt: 'Woman carrying a cognac leather handbag while walking through a sunlit stone arcade',
    kicker: 'Editorial Showcase · Handbags',
    collectionLabel: 'Leather & Carry',
    headline: 'Every Detail Tells a Story.',
    description: 'Structured silhouettes and full-grain leather designed to travel well.',
    ctaLabel: 'Explore Bags',
    categoryQuery: 'leather',
  },
  {
    id: 'lifestyle-sneakers',
    kind: 'lifestyle',
    imageUrl: '/src/assets/images/welcome_lifestyle_sneakers_1798446960515.jpg',
    imageAlt: 'Minimalist cream leather and suede sneakers mid-stride on travertine steps',
    kicker: 'Editorial Showcase · Footwear',
    collectionLabel: 'Everyday Footwear',
    headline: 'Step Into Quiet Craft.',
    description: 'Supple suede and balanced forms made for effortless daily movement.',
    ctaLabel: 'Explore Fashion',
    categoryQuery: 'fashion',
  },
  {
    id: 'lifestyle-jewellery',
    kind: 'lifestyle',
    imageUrl: '/src/assets/images/welcome_lifestyle_jewellery_1798446961625.jpg',
    imageAlt: 'Sculpted brushed gold cuff bracelet, signet ring, and pearl earrings on travertine stone',
    kicker: 'Editorial Showcase · Jewellery',
    collectionLabel: 'Fine & Sculpted Jewellery',
    headline: 'Discover Something Extraordinary.',
    description: 'Warm brushed gold and luminous accents crafted to endure seasons.',
    ctaLabel: 'Explore Collection',
    categoryQuery: 'accessories',
  },
  {
    id: 'lifestyle-workspace',
    kind: 'lifestyle',
    imageUrl: '/src/assets/images/welcome_lifestyle_workspace_1798446961464.jpg',
    imageAlt: 'Architect working on a sleek aluminum laptop at a dark walnut desk with morning light',
    kicker: 'Editorial Showcase · Electronics & Studio',
    collectionLabel: 'Workspace & Objects',
    headline: 'Designed for Focused Living.',
    description: 'Precision electronics and tactile desk pieces shaped for calm work.',
    ctaLabel: 'Explore Tech',
    categoryQuery: 'audio',
  },
  {
    id: 'lifestyle-beauty',
    kind: 'lifestyle',
    imageUrl: '/src/assets/images/welcome_lifestyle_beauty_1798446960752.jpg',
    imageAlt: 'Woman applying botanical facial oil from an amber dropper bottle in warm morning light',
    kicker: 'Editorial Showcase · Beauty',
    collectionLabel: 'Botanical Skincare & Scent',
    headline: 'Rituals in Natural Light.',
    description: 'Refined skincare and apothecary formulations for unhurried mornings.',
    ctaLabel: 'Explore Beauty',
    categoryQuery: 'beauty',
  },
  {
    id: 'lifestyle-home',
    kind: 'lifestyle',
    imageUrl: '/src/assets/images/landing_elite_atelier_1798398842182.jpg',
    imageAlt: 'Architecturally styled living space featuring curated VINTORA furniture and objects',
    kicker: 'Editorial Showcase · Home & Living',
    collectionLabel: 'Interiors & Living',
    headline: 'Explore a World Beyond Shopping.',
    description: 'Architectural seating, warm wood, and storied pieces for modern spaces.',
    ctaLabel: 'Explore Living',
    categoryQuery: 'furniture',
  },
];

const EDITORIAL_PRODUCT_LINES = [
  'Independent craftsmanship verified directly from its atelier.',
  'Curated for enduring design, honest materials, and global delivery.',
  'Authentic studio edition available in your regional marketplace.',
  'Distinctive character balanced with everyday utility.',
];

interface WelcomeSlideshowProps {
  products: ProductSummary[];
  countryCode: string;
  variant: 'hero' | 'mobile';
  pausedExternal?: boolean;
  onExploreSlide: (target: { productSlug?: string; categoryQuery?: string }) => void;
  topOverlay?: React.ReactNode;
}

export function WelcomeSlideshow({
  products,
  countryCode,
  variant,
  pausedExternal = false,
  onExploreSlide,
  topOverlay,
}: WelcomeSlideshowProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [userPaused, setUserPaused] = useState(false);
  const [tabHidden, setTabHidden] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement | null>(null);

  const countryName = getCountryConfig(countryCode).name;

  // Build an interleaved deck: real VINTORA catalog items (unique categories/images)
  // alternating with curated cinematic lifestyle scenes so visitors experience both
  // genuine inventory and atmospheric brand storytelling without repeats.
  const slides = useMemo<WelcomeSlideItem[]>(() => {
    const usedImages = new Set<string>();
    const usedCategories = new Set<string>();
    const productSlides: WelcomeSlideItem[] = [];

    const activeProducts = products.filter((p) => Boolean(p.imageUrl) && p.stock > 0);
    // Prefer local or featured listings first for the selected country
    const ranked = [...activeProducts].sort((a, b) => {
      const scoreA = (a.isCrossBorder ? 0 : 2) + (a.featured ? 1 : 0);
      const scoreB = (b.isCrossBorder ? 0 : 2) + (b.featured ? 1 : 0);
      return scoreB - scoreA;
    });

    // Pass 1: unique categories
    for (const p of ranked) {
      if (productSlides.length >= 5) break;
      if (usedImages.has(p.imageUrl) || usedCategories.has(p.categorySlug)) continue;
      usedImages.add(p.imageUrl);
      usedCategories.add(p.categorySlug);
      productSlides.push({
        id: `prod-${p.id}`,
        kind: 'product',
        imageUrl: p.imageUrl,
        imageAlt: `${p.title} by ${p.brand}`,
        kicker: `Featured Listing · ${p.categoryName}`,
        collectionLabel: `${p.brand} · ${p.originCountry}`,
        headline: p.title,
        description: EDITORIAL_PRODUCT_LINES[productSlides.length % EDITORIAL_PRODUCT_LINES.length]!,
        ctaLabel: 'View Product',
        productSlug: p.slug,
        categoryQuery: p.categorySlug,
      });
    }

    // Pass 2: fill if fewer than 3 distinct categories existed
    if (productSlides.length < 3) {
      for (const p of ranked) {
        if (productSlides.length >= 3) break;
        if (usedImages.has(p.imageUrl)) continue;
        usedImages.add(p.imageUrl);
        productSlides.push({
          id: `prod-${p.id}`,
          kind: 'product',
          imageUrl: p.imageUrl,
          imageAlt: `${p.title} by ${p.brand}`,
          kicker: `Featured Listing · ${p.categoryName}`,
          collectionLabel: `${p.brand} · ${p.originCountry}`,
          headline: p.title,
          description: EDITORIAL_PRODUCT_LINES[productSlides.length % EDITORIAL_PRODUCT_LINES.length]!,
          ctaLabel: 'View Product',
          productSlug: p.slug,
          categoryQuery: p.categorySlug,
        });
      }
    }

    // Interleave: open with cinematic lifestyle watch shot, then alternate catalog + lifestyle
    const merged: WelcomeSlideItem[] = [];
    const lifestyle = LIFESTYLE_CAMPAIGN_SLIDES.filter((s) => !usedImages.has(s.imageUrl));
    const maxLen = Math.max(lifestyle.length, productSlides.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < lifestyle.length) merged.push(lifestyle[i]!);
      if (i < productSlides.length) merged.push(productSlides[i]!);
    }

    return merged.length > 0 ? merged : LIFESTYLE_CAMPAIGN_SLIDES;
  }, [products]);

  const safeIndex = activeIndex % slides.length;
  const currentSlide = slides[safeIndex]!;
  const nextSlide = slides[(safeIndex + 1) % slides.length]!;

  // Track reduced-motion accessibility preference
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // Pause transitions automatically when browser tab is not visible
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleVisibility = () => setTabHidden(document.hidden);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, []);

  const isPlaying = !userPaused && !tabHidden && !pausedExternal && !reducedMotion && slides.length > 1;

  // Auto-advance slideshow timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % slides.length);
    }, SLIDE_DURATION_MS);
    return () => window.clearInterval(timer);
  }, [isPlaying, slides.length]);

  // Preload ONLY the next upcoming slide for fast transitions without saturating bandwidth
  useEffect(() => {
    if (!nextSlide?.imageUrl || slides.length < 2) return;
    const img = new Image();
    img.src = nextSlide.imageUrl;
  }, [nextSlide?.imageUrl, slides.length]);

  // Clamp index if product list updates for a new country
  useEffect(() => {
    setActiveIndex(0);
  }, [countryCode]);

  const goPrev = () => setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % slides.length);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (variant !== 'hero' || reducedMotion || e.pointerType !== 'mouse') return;
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x: nx * -10, y: ny * -8 });
  };

  const handlePointerLeave = () => {
    if (parallax.x !== 0 || parallax.y !== 0) {
      setParallax({ x: 0, y: 0 });
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft') goPrev();
    if (e.key === 'ArrowRight') goNext();
  };

  const isMobile = variant === 'mobile';

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      aria-roledescription="carousel"
      aria-label="VINTORA featured products and lifestyle showcase"
      className={`relative w-full overflow-hidden bg-[#16120F] select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-[#C9A46B] ${
        isMobile
          ? 'h-[44vh] min-h-[296px] border-b border-[#C9A46B]/30'
          : 'min-h-[380px] sm:min-h-[440px] lg:min-h-screen border-t lg:border-t-0 lg:border-l border-[#C9A46B]/25'
      }`}
    >
      {/* Crossfading cinematic image layer with subtle Ken Burns zoom & mouse parallax */}
      <AnimatePresence mode="sync" initial={false}>
        <motion.div
          key={currentSlide.id}
          initial={{ opacity: 0, scale: reducedMotion ? 1 : 1.03 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.2 : 0.85, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 will-change-transform"
        >
          <div
            className="w-full h-full transition-transform duration-300 ease-out will-change-transform"
            style={
              variant === 'hero' && !reducedMotion
                ? { transform: `translate3d(${parallax.x}px, ${parallax.y}px, 0) scale(1.03)` }
                : undefined
            }
          >
            <motion.div
              initial={{ scale: reducedMotion ? 1 : 1.01 }}
              animate={{ scale: isPlaying ? 1.07 : 1.02 }}
              transition={{ duration: isPlaying ? SLIDE_DURATION_MS / 1000 + 0.9 : 0.6, ease: 'linear' }}
              className="w-full h-full will-change-transform"
            >
              <EditorialImage
                src={currentSlide.imageUrl}
                alt={currentSlide.imageAlt}
                priority={safeIndex === 0}
                className="w-full h-full object-cover"
              />
            </motion.div>
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Measured contrast scrims keep storytelling crisp without hiding the focal subject */}
      <div
        className={`absolute inset-0 pointer-events-none ${
          isMobile
            ? 'bg-gradient-to-t from-[#16120F]/95 via-[#16120F]/38 to-[#16120F]/45'
            : 'bg-gradient-to-t from-[#16120F]/92 via-[#16120F]/28 to-[#16120F]/24'
        }`}
      />
      {!isMobile && (
        <div className="hidden lg:block absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-[#16120F]/88 to-transparent pointer-events-none" />
      )}

      {/* Optional top overlay slot (mobile brand logo + market indicator) */}
      {topOverlay && (
        <div className="absolute top-4 inset-x-4 z-20 flex items-center justify-between gap-3 overflow-visible">
          {topOverlay}
        </div>
      )}

      {/* Top-right subtle controls on desktop */}
      {!isMobile && (
        <div className="absolute top-6 right-6 z-20 flex items-center gap-2 text-[#E9DFD0]">
          <span className="text-[11px] tracking-[0.06em] text-[#E7CE9F]/90 mr-1 hidden sm:inline tabular-nums">
            {String(safeIndex + 1).padStart(2, '0')} / {String(slides.length).padStart(2, '0')}
            <span className="mx-2 text-[#C9A46B]/50">·</span>
            {countryName}
          </span>
          <button
            type="button"
            onClick={goPrev}
            aria-label="Previous slide"
            className="w-9 h-9 rounded-[4px] bg-[#16120F]/55 hover:bg-[#16120F]/85 border border-[#C9A46B]/35 backdrop-blur-sm flex items-center justify-center transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goNext}
            aria-label="Next slide"
            className="w-9 h-9 rounded-[4px] bg-[#16120F]/55 hover:bg-[#16120F]/85 border border-[#C9A46B]/35 backdrop-blur-sm flex items-center justify-center transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setUserPaused((p) => !p)}
            aria-label={userPaused ? 'Resume slideshow' : 'Pause slideshow'}
            className="w-9 h-9 rounded-[4px] bg-[#16120F]/55 hover:bg-[#16120F]/85 border border-[#C9A46B]/35 backdrop-blur-sm flex items-center justify-center transition-colors"
          >
            {userPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
          </button>
        </div>
      )}

      {/* Bottom storytelling caption & interactive slide controls */}
      <div
        className={`relative z-20 h-full flex flex-col justify-end ${
          isMobile ? 'px-5 pb-4 pt-20' : 'p-6 sm:p-10 lg:p-14'
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={currentSlide.id}
            initial={{ opacity: 0, y: reducedMotion ? 0 : 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reducedMotion ? 0 : -8 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.42, ease: [0.16, 1, 0.3, 1] }}
            className={`space-y-2 ${isMobile ? 'max-w-full' : 'max-w-xl space-y-3'}`}
          >
            <p className="text-[11px] font-medium tracking-[0.09em] text-[#E7CE9F]">
              {currentSlide.kicker}
              <span className="mx-2 text-[#C9A46B]/60">·</span>
              <span className="text-[#D6CBB9]">{currentSlide.collectionLabel}</span>
            </p>
            <h2
              className={`font-display text-[#F7F3EC] leading-[1.08] ${
                isMobile ? 'text-2xl' : 'text-3xl sm:text-4xl lg:text-[42px]'
              }`}
            >
              {currentSlide.headline}
            </h2>
            {!isMobile && (
              <p className="text-sm sm:text-[15px] text-[#DED3C3] leading-relaxed max-w-[46ch]">
                {currentSlide.description}
              </p>
            )}

            <div className="pt-1 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() =>
                  onExploreSlide({
                    productSlug: currentSlide.productSlug,
                    categoryQuery: currentSlide.categoryQuery,
                  })
                }
                className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#DFC08A] hover:text-[#FFFFFF] underline underline-offset-[5px] decoration-[#C9A46B]/70 transition-colors whitespace-nowrap"
              >
                {currentSlide.ctaLabel}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              {isMobile && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous slide"
                    className="w-8 h-8 rounded-[4px] bg-[#16120F]/65 border border-[#C9A46B]/35 text-[#F7F3EC] flex items-center justify-center"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setUserPaused((p) => !p)}
                    aria-label={userPaused ? 'Resume slideshow' : 'Pause slideshow'}
                    className="w-8 h-8 rounded-[4px] bg-[#16120F]/65 border border-[#C9A46B]/35 text-[#F7F3EC] flex items-center justify-center"
                  >
                    {userPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next slide"
                    className="w-8 h-8 rounded-[4px] bg-[#16120F]/65 border border-[#C9A46B]/35 text-[#F7F3EC] flex items-center justify-center"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Subtle hairline progress indicators */}
        <div
          className={`flex items-center gap-1.5 ${isMobile ? 'mt-3.5' : 'mt-7 max-w-md'}`}
          role="tablist"
          aria-label="Slide navigation"
        >
          {slides.map((s, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-current={active ? 'true' : undefined}
                aria-label={`Show slide ${idx + 1}: ${s.headline}`}
                onClick={() => setActiveIndex(idx)}
                className="relative h-4 flex-1 flex items-center cursor-pointer group"
              >
                <span className="w-full h-[2px] bg-[#F7F3EC]/25 group-hover:bg-[#F7F3EC]/45 transition-colors overflow-hidden block">
                  {active && (
                    <motion.span
                      key={`${s.id}-${isPlaying ? 'run' : 'pause'}`}
                      initial={{ scaleX: isPlaying ? 0 : 1 }}
                      animate={{ scaleX: 1 }}
                      transition={{
                        duration: isPlaying ? SLIDE_DURATION_MS / 1000 : 0.25,
                        ease: 'linear',
                      }}
                      className="block w-full h-full bg-[#DFC08A] origin-left"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
