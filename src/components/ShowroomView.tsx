import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Minimize2,
  Plus,
  ZoomIn,
} from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { VintoraWordmark, renderVintoraText } from './VintoraLogo.tsx';
import { VINTORA_EASE } from './MotionPrimitives.tsx';
import { formatMoney } from '../lib/currency.ts';
import type { CurrencyCode, ProductSummary } from '../types.ts';

import LIFESTYLE_WATCH from '../assets/images/welcome_lifestyle_watch_1798446958661.jpg';
import LIFESTYLE_HANDBAG from '../assets/images/welcome_lifestyle_handbag_1798446959601.jpg';
import LIFESTYLE_SNEAKERS from '../assets/images/welcome_lifestyle_sneakers_1798446960515.jpg';
import LIFESTYLE_WORKSPACE from '../assets/images/welcome_lifestyle_workspace_1798446961464.jpg';
import LIFESTYLE_BEAUTY from '../assets/images/welcome_lifestyle_beauty_1798446960752.jpg';
import LIFESTYLE_JEWELLERY from '../assets/images/welcome_lifestyle_jewellery_1798446961625.jpg';
import EDITORIAL_ELITE from '../assets/images/landing_elite_atelier_1798398842182.jpg';
import EDITORIAL_FASHION from '../assets/images/landing_fashion_editorial_1798398840972.jpg';

interface ShowroomViewProps {
  products: ProductSummary[];
  currency: CurrencyCode;
  onSelectProduct: (product: ProductSummary) => void;
  onQuickAdd: (product: ProductSummary) => void;
}

type BackdropMood = 'espresso' | 'champagne' | 'travertine';

const BACKDROP_OPTIONS: Array<{
  id: BackdropMood;
  label: string;
  stageClass: string;
  frameClass: string;
  swatchHex: string;
  captionClass: string;
}> = [
  {
    id: 'espresso',
    label: 'Espresso',
    stageClass: 'bg-[#14100D]',
    frameClass: 'border-[#C9A46B]/30',
    swatchHex: '#1D1713',
    captionClass: 'bg-[#16120F]/82 text-[#F7F3EC] border-[#C9A46B]/30',
  },
  {
    id: 'champagne',
    label: 'Champagne',
    stageClass: 'bg-[#E5DAC6]',
    frameClass: 'border-[#B89B6A]/45',
    swatchHex: '#DFD2BC',
    captionClass: 'bg-[#16120F]/80 text-[#F7F3EC] border-[#C9A46B]/30',
  },
  {
    id: 'travertine',
    label: 'Travertine',
    stageClass: 'bg-[#F3EFE8]',
    frameClass: 'border-[#CFC4B2]',
    swatchHex: '#EFEAE1',
    captionClass: 'bg-[#16120F]/80 text-[#F7F3EC] border-[#C9A46B]/30',
  },
];

function getEditorialPairing(product: ProductSummary): {
  image: string;
  caption: string;
  note: string;
} {
  const haystack = `${product.categoryName} ${product.title} ${product.description}`.toLowerCase();
  if (haystack.includes('watch') || haystack.includes('chronograph') || haystack.includes('timepiece')) {
    return {
      image: LIFESTYLE_WATCH,
      caption: 'Horology Study — Warm Atelier Lighting',
      note: 'Companion lifestyle photograph illustrating dial presence and dress-cuff scale.',
    };
  }
  if (haystack.includes('bag') || haystack.includes('weekender') || haystack.includes('leather') || haystack.includes('tote')) {
    return {
      image: LIFESTYLE_HANDBAG,
      caption: 'Leather Goods — Transit & Natural Light',
      note: 'Companion lifestyle photograph showing patina character and everyday proportion.',
    };
  }
  if (haystack.includes('headphone') || haystack.includes('audio') || haystack.includes('acoustic') || haystack.includes('desk') || haystack.includes('workspace') || haystack.includes('espresso')) {
    return {
      image: LIFESTYLE_WORKSPACE,
      caption: 'Objects & Ritual — Studio Environment',
      note: 'Companion editorial photograph evoking how crafted instruments live in daily space.',
    };
  }
  if (haystack.includes('beauty') || haystack.includes('fragrance') || haystack.includes('perfume') || haystack.includes('skincare')) {
    return {
      image: LIFESTYLE_BEAUTY,
      caption: 'Apothecary & Scent — Daylight Table',
      note: 'Companion editorial photograph pairing botanical textures with glass forms.',
    };
  }
  if (haystack.includes('jewel') || haystack.includes('ring') || haystack.includes('necklace') || haystack.includes('bracelet')) {
    return {
      image: LIFESTYLE_JEWELLERY,
      caption: 'Fine Adornment — Close Portrait',
      note: 'Companion editorial photograph highlighting warm gold reflections on skin.',
    };
  }
  if (haystack.includes('shoe') || haystack.includes('sneaker') || haystack.includes('boot') || haystack.includes('footwear')) {
    return {
      image: LIFESTYLE_SNEAKERS,
      caption: 'Footwear — Architectural Daylight',
      note: 'Companion editorial photograph emphasizing silhouette balance and movement.',
    };
  }
  if (haystack.includes('chair') || haystack.includes('lounge') || haystack.includes('home') || haystack.includes('decor')) {
    return {
      image: EDITORIAL_ELITE,
      caption: 'Atelier Craft — Material Harmony',
      note: 'Companion editorial photograph showcasing warm walnut, brass, and tailored textures.',
    };
  }
  return {
    image: EDITORIAL_FASHION,
    caption: 'Seasonal Edit — Editorial Atmosphere',
    note: 'Companion editorial photograph reflecting VINTORA styling and color balance.',
  };
}

export function ShowroomView({
  products,
  currency,
  onSelectProduct,
  onQuickAdd,
}: ShowroomViewProps) {
  const exhibits = useMemo(() => {
    if (products.length === 0) return [];
    const prioritized = products.filter((p) => p.featured || p.brandTier === 'elite' || p.model3dEnabled);
    const pool = prioritized.length >= 4 ? prioritized : products;
    return pool.slice(0, 12);
  }, [products]);

  const [selectedId, setSelectedId] = useState<number>(exhibits[0]?.id ?? 0);
  const [backdrop, setBackdrop] = useState<BackdropMood>('espresso');
  const [zoomActive, setZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });
  const [expanded, setExpanded] = useState(false);
  const [activeVariantIdx, setActiveVariantIdx] = useState(0);

  const activeIndex = Math.max(
    0,
    exhibits.findIndex((e) => e.id === selectedId),
  );
  const active = exhibits[activeIndex] ?? exhibits[0];
  const mood = BACKDROP_OPTIONS.find((m) => m.id === backdrop) ?? BACKDROP_OPTIONS[0]!;

  const selectExhibit = (id: number) => {
    setSelectedId(id);
    setActiveVariantIdx(0);
    setZoomActive(false);
  };

  const stepExhibit = (dir: -1 | 1) => {
    if (exhibits.length <= 1) return;
    const nextIdx = (activeIndex + dir + exhibits.length) % exhibits.length;
    const next = exhibits[nextIdx];
    if (next) selectExhibit(next.id);
  };

  if (!active) {
    return (
      <div className="vintora-ambient-espresso py-28 px-6 text-center text-[#F7F3EC]">
        <p className="vintora-kicker-gold"><VintoraWordmark /> Atelier</p>
        <h1 className="mt-2 font-display text-3xl text-[#F7F3EC]">Atelier Gallery</h1>
        <p className="text-sm text-[#CBBFAE] mt-2">
          No exhibition pieces are currently published for this market.
        </p>
      </div>
    );
  }

  const pairing = getEditorialPairing(active);
  const specEntries = Object.entries(active.specs ?? {}).slice(0, 6);
  const activeVariant = active.variants[activeVariantIdx] ?? active.variants[0];

  return (
    <div className="vintora-ambient-espresso min-h-[78vh] text-[#F7F3EC]">
      <section className="vintora-container py-10 sm:py-12 lg:py-16 space-y-8 lg:space-y-10">
        {/* Editorial Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-[#3D3027] pb-6">
          <div className="max-w-2xl">
            <p className="vintora-kicker-gold">High-Resolution Photography Exhibition</p>
            <h1 className="mt-1.5 font-display text-3xl sm:text-4xl lg:text-5xl leading-[1.08] text-[#F7F3EC]">
              Atelier Gallery
            </h1>
            <p className="mt-2.5 text-sm text-[#CBBFAE] leading-relaxed">
              Inspect every piece through authentic studio photography with loupe magnification and tonal backdrop studies—no synthetic 3D stand-ins, only honest light, texture, and finish.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 shrink-0">
            {/* Ambient backdrop switcher */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] uppercase tracking-[0.14em] text-[#A89A8A]">
                Backdrop
              </span>
              <div className="inline-flex items-center gap-1.5" role="group" aria-label="Gallery backdrop tone">
                {BACKDROP_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBackdrop(opt.id)}
                    title={`${opt.label} backdrop`}
                    className={`h-7 px-2.5 rounded-[4px] border text-[11px] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                      backdrop === opt.id
                        ? 'border-[#DFC08A] bg-[#2B211B] text-[#F7F3EC]'
                        : 'border-[#3D3027] bg-[#1B1511] text-[#B9AB99] hover:border-[#8A653A]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full border border-[#8A653A]/60"
                      style={{ backgroundColor: opt.swatchHex }}
                    />
                    <span className="hidden sm:inline">{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Exhibit counter & arrows */}
            <div className="flex items-center gap-2 border-l border-[#3D3027] pl-4">
              <span className="text-xs text-[#DFC08A] tabular-nums">
                {String(activeIndex + 1).padStart(2, '0')} / {String(exhibits.length).padStart(2, '0')}
              </span>
              <button
                type="button"
                onClick={() => stepExhibit(-1)}
                className="p-2 rounded-[4px] border border-[#3D3027] bg-[#211A15] text-[#E9DFD0] hover:border-[#DFC08A] transition-colors"
                aria-label="Previous exhibit"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stepExhibit(1)}
                className="p-2 rounded-[4px] border border-[#3D3027] bg-[#211A15] text-[#E9DFD0] hover:border-[#DFC08A] transition-colors"
                aria-label="Next exhibit"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Exhibit Rail (scroll-snap on compact viewports) */}
        <div
          className="flex gap-2.5 overflow-x-auto pb-2 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:thin]"
          role="tablist"
          aria-label="Featured gallery pieces"
        >
          {exhibits.map((ex, idx) => {
            const isSelected = active.id === ex.id;
            return (
              <button
                key={ex.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => selectExhibit(ex.id)}
                className={`snap-start shrink-0 flex items-center gap-3 pr-4 pl-2 py-2 rounded-[4px] border transition-colors text-left ${
                  isSelected
                    ? 'bg-[#2B211B] border-[#DFC08A] text-[#F7F3EC]'
                    : 'bg-[#1B1511] border-[#33271F] text-[#B9AB99] hover:border-[#8A653A] hover:text-[#F7F3EC]'
                }`}
              >
                <div className="w-11 h-11 rounded-[3px] overflow-hidden bg-[#120E0B] shrink-0">
                  <EditorialImage
                    src={ex.imageUrl}
                    alt={ex.title}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 max-w-[160px]">
                  <p className="text-[10px] tracking-[0.14em] uppercase text-[#C9A46B] tabular-nums">
                    No. {String(idx + 1).padStart(2, '0')} · {ex.brand}
                  </p>
                  <p className="text-xs font-medium truncate mt-0.5">{ex.title}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Main Exhibition Stage */}
        <div
          className={`grid grid-cols-1 gap-6 lg:gap-8 items-stretch ${
            expanded ? '' : 'lg:grid-cols-12'
          }`}
        >
          {/* Left: High-res Loupe Photography Stage */}
          <div className={expanded ? 'w-full space-y-4' : 'lg:col-span-7 xl:col-span-8 space-y-4'}>
            <div
              className={`relative rounded-[6px] border overflow-hidden transition-colors duration-300 ${mood.stageClass} ${mood.frameClass} ${
                expanded ? 'aspect-[16/10] sm:aspect-[16/9]' : 'aspect-[4/3] sm:aspect-[16/11]'
              } flex items-center justify-center p-4 sm:p-8 lg:p-10 shadow-2xl cursor-zoom-in`}
              onMouseEnter={() => {
                if (window.matchMedia('(hover: hover)').matches) setZoomActive(true);
              }}
              onMouseLeave={() => setZoomActive(false)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
                const y = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
                setZoomOrigin({ x, y });
              }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setZoomOrigin({
                  x: Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100)),
                  y: Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100)),
                });
                setZoomActive((v) => !v);
              }}
            >
              <div className="relative w-full h-full overflow-hidden rounded-[4px] shadow-[0_18px_50px_rgba(0,0,0,0.28)]">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active.id}
                    initial={{ opacity: 0, scale: 0.985 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 1.015 }}
                    transition={{ duration: 0.34, ease: VINTORA_EASE }}
                    className="w-full h-full"
                  >
                    <div
                      className="w-full h-full transition-transform duration-200 ease-out"
                      style={{
                        transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                        transform: zoomActive ? 'scale(1.9)' : 'scale(1)',
                      }}
                    >
                      <EditorialImage
                        src={active.imageUrl}
                        alt={active.title}
                        priority
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div
                className={`pointer-events-none absolute bottom-4 left-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] border text-[11px] backdrop-blur-sm ${mood.captionClass}`}
              >
                <ZoomIn className="w-3.5 h-3.5 text-[#DFC08A]" />
                {zoomActive ? 'Move cursor or tap to reset zoom' : 'Hover or tap to inspect finish'}
              </div>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setExpanded((v) => !v);
                }}
                className={`absolute top-4 right-4 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[3px] border text-[11px] backdrop-blur-sm transition-colors hover:border-[#DFC08A] ${mood.captionClass}`}
                aria-label={expanded ? 'Exit wide stage' : 'Expand gallery stage'}
              >
                {expanded ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5 text-[#DFC08A]" />
                    <span className="hidden sm:inline">Split View</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5 text-[#DFC08A]" />
                    <span className="hidden sm:inline">Wide Stage</span>
                  </>
                )}
              </button>
            </div>

            {/* Editorial Pairing Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 rounded-[6px] border border-[#3D3027] bg-[#1C1612] overflow-hidden">
              <div className="sm:col-span-5 aspect-[16/10] sm:aspect-auto sm:min-h-[156px] overflow-hidden bg-[#120E0B]">
                <EditorialImage
                  src={pairing.image}
                  alt={pairing.caption}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="sm:col-span-7 p-4 sm:p-5 flex flex-col justify-center space-y-1.5">
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#C9A46B]">
                  Editorial Pairing
                </p>
                <p className="font-display text-lg text-[#F7F3EC]">{pairing.caption}</p>
                <p className="text-xs text-[#CBBFAE] leading-relaxed">{renderVintoraText(pairing.note)}</p>
              </div>
            </div>
          </div>

          {/* Right: Exhibit Placard & Specs Ledger */}
          <div
            className={`${
              expanded ? 'w-full' : 'lg:col-span-5 xl:col-span-4'
            } flex flex-col justify-between bg-[#211A15] border border-[#3D3027] rounded-[6px] p-6 sm:p-7 shadow-xl`}
          >
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs text-[#DFC08A]">
                  <span>{active.sellerName}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{active.originCountry}</span>
                </div>
                <span className="text-[11px] text-[#A89A8A] shrink-0">
                  {active.categoryName}
                </span>
              </div>

              <div>
                <p className="text-[11px] uppercase tracking-[0.18em] text-[#B9AB99]">
                  {active.brand}
                </p>
                <h2 className="mt-1 font-display text-2xl sm:text-3xl leading-[1.15] text-[#F7F3EC]">
                  {active.title}
                </h2>
              </div>

              <div className="flex items-baseline gap-3">
                <p className="text-2xl font-semibold text-[#DFC08A] tabular-nums">
                  {formatMoney(active.priceCents, currency)}
                </p>
                {typeof active.compareAtPriceCents === 'number' &&
                  active.compareAtPriceCents > active.priceCents && (
                    <span className="text-sm text-[#9A8B79] line-through tabular-nums">
                      {formatMoney(active.compareAtPriceCents, currency)}
                    </span>
                  )}
              </div>

              <p className="text-sm text-[#CBBFAE] leading-relaxed">{active.description}</p>

              {/* Variant Finishes */}
              {active.variants.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#A89A8A]">Finish Option</span>
                    <span className="text-[#F7F3EC] font-medium">
                      {activeVariant?.label ?? 'Standard'}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {active.variants.map((variant, idx) => (
                      <button
                        key={`${variant.label}-${idx}`}
                        type="button"
                        onClick={() => setActiveVariantIdx(idx)}
                        className={`inline-flex items-center gap-2 px-2.5 py-1.5 rounded-[4px] border text-xs transition-colors ${
                          activeVariantIdx === idx
                            ? 'border-[#DFC08A] bg-[#2D231C] text-[#F7F3EC]'
                            : 'border-[#3D3027] bg-[#19130F] text-[#B9AB99] hover:border-[#8A653A]'
                        }`}
                      >
                        {variant.colorHex && (
                          <span
                            className="w-3 h-3 rounded-full border border-[#8A653A]/60 shrink-0"
                            style={{ backgroundColor: variant.colorHex }}
                          />
                        )}
                        <span className="whitespace-nowrap">{variant.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Specifications Ledger */}
              {specEntries.length > 0 && (
                <dl className="pt-4 border-t border-[#3D3027] divide-y divide-[#2E241D] text-xs">
                  {specEntries.map(([k, v]) => (
                    <div key={k} className="py-2.5 flex justify-between gap-4">
                      <dt className="text-[#A89A8A]">{k}</dt>
                      <dd className="text-[#F7F3EC] font-medium text-right">{v}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            <div className="mt-8 space-y-2.5 pt-4 border-t border-[#3D3027]">
              <button
                type="button"
                onClick={() => onQuickAdd(active)}
                disabled={active.stock <= 0}
                className="vintora-btn-gold w-full py-3"
              >
                <Plus className="w-4 h-4" />
                {active.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
              </button>
              <button
                type="button"
                onClick={() => onSelectProduct(active)}
                className="vintora-btn-outline-light w-full py-2.5"
              >
                View Full Product Page
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center justify-between pt-2 text-[11px] text-[#A89A8A]">
                <button
                  type="button"
                  onClick={() => stepExhibit(-1)}
                  className="inline-flex items-center gap-1 hover:text-[#DFC08A] transition-colors"
                >
                  <ArrowLeft className="w-3 h-3" />
                  Previous piece
                </button>
                <button
                  type="button"
                  onClick={() => stepExhibit(1)}
                  className="inline-flex items-center gap-1 hover:text-[#DFC08A] transition-colors"
                >
                  Next piece
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
