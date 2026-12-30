import { motion } from 'framer-motion';
import { Heart, Plus, Star } from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { formatMoney } from '../lib/currency.ts';
import type { CurrencyCode, ProductSummary } from '../types.ts';

interface ProductCardProps {
  product: ProductSummary;
  currency: CurrencyCode;
  isSaved: boolean;
  tone?: 'light' | 'dark';
  onSelect: (product: ProductSummary) => void;
  onQuickAdd: (product: ProductSummary) => void;
  onToggleWishlist: (productId: number) => void;
}

export function ProductCard({
  product,
  currency,
  isSaved,
  tone = 'light',
  onSelect,
  onQuickAdd,
  onToggleWishlist,
}: ProductCardProps) {
  const hasDiscount =
    typeof product.compareAtPriceCents === 'number' &&
    product.compareAtPriceCents > product.priceCents;
  const discountPct = hasDiscount
    ? Math.round(
        ((product.compareAtPriceCents! - product.priceCents) / product.compareAtPriceCents!) * 100,
      )
    : 0;

  const isDark = tone === 'dark';

  return (
    <article
      className={`group flex flex-col h-full overflow-hidden rounded-[6px] transition-all duration-300 ${
        isDark
          ? 'bg-[#211A15] border border-[#3D3027] hover:border-[#C9A46B]/70 hover:-translate-y-1 shadow-[0_8px_28px_rgba(0,0,0,0.28)]'
          : 'vintora-card-elevated'
      }`}
    >
      {/* Real, untinted studio photography frame */}
      <div
        className={`relative aspect-[4/3] w-full overflow-hidden ${
          isDark ? 'bg-[#16120F]' : 'bg-[#EFE9DF]'
        }`}
      >
        <button
          type="button"
          onClick={() => onSelect(product)}
          className="block w-full h-full text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#C9A46B]"
          aria-label={`View ${product.title}`}
        >
          <EditorialImage
            src={product.imageUrl}
            alt={product.title}
            fallbackLabel={product.title}
            className="w-full h-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.055]"
          />
        </button>

        {/* Quiet diagonal specular light pass across photo on hover */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-[cubic-bezier(0.16,1,0.3,1)] bg-gradient-to-r from-transparent via-white/18 to-transparent skew-x-[-18deg]"
        />

        {/* Quiet top-left saving callout when a real compareAtPrice exists */}
        {hasDiscount && (
          <span className="absolute top-3 left-3 px-2.5 py-1 text-[11px] font-semibold tracking-wide rounded-[3px] bg-[#4A1F24]/92 text-[#F7F3EC] tabular-nums shadow-sm">
            −{discountPct}%
          </span>
        )}

        <motion.button
          type="button"
          whileTap={{ scale: 0.84 }}
          aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
          onClick={() => onToggleWishlist(product.id)}
          className="absolute top-3 right-3 w-9 h-9 flex items-center justify-center rounded-full bg-[#16120F]/72 backdrop-blur-md border border-[#C9A46B]/34 text-[#F7F3EC] hover:bg-[#16120F] hover:border-[#E7CA94] transition-colors duration-200 shadow-md"
        >
          <motion.span
            key={isSaved ? 'saved' : 'unsaved'}
            initial={{ scale: 0.72 }}
            animate={{ scale: 1 }}
            transition={{ type: 'spring', stiffness: 520, damping: 20 }}
            className="flex items-center justify-center"
          >
            <Heart
              className={`w-4 h-4 stroke-[1.7] transition-colors duration-200 ${
                isSaved ? 'fill-[#DFC08A] text-[#DFC08A]' : ''
              }`}
            />
          </motion.span>
        </motion.button>

        {/* Smooth slide-up quick-add bar on desktop hover */}
        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          disabled={product.stock <= 0}
          onClick={() => onQuickAdd(product)}
          className="hidden sm:inline-flex items-center justify-center gap-1.5 w-full py-2.5 text-xs font-semibold tracking-[0.03em] bg-gradient-to-r from-[#19130F]/95 via-[#221A14]/95 to-[#19130F]/95 backdrop-blur-sm border-t border-[#C9A46B]/30 text-[#EBD1A0] hover:from-[#5C262D] hover:to-[#431B20] hover:text-white disabled:bg-[#5E554D] disabled:text-[#D9D1C7] transition-all duration-250 absolute bottom-0 left-0 right-0 translate-y-full group-hover:translate-y-0 focus-visible:translate-y-0"
        >
          <Plus className="w-3.5 h-3.5" />
          {product.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
        </motion.button>
      </div>

      {/* Rich structured metadata */}
      <div className="p-4 sm:p-5 flex flex-col flex-1">
        <div
          className={`flex items-center justify-between gap-2 text-xs ${
            isDark ? 'text-[#B5A796]' : 'text-[#706256]'
          }`}
        >
          <span className="truncate font-medium">
            {product.brand} <span aria-hidden="true">·</span> {product.originCountry}
          </span>
          {product.avgRating > 0 && (
            <span
              className={`inline-flex items-center gap-1 tabular-nums shrink-0 font-medium ${
                isDark ? 'text-[#E7CE9F]' : 'text-[#4E433A]'
              }`}
            >
              <Star className="w-3 h-3 fill-[#C9A46B] text-[#C9A46B]" />
              {product.avgRating.toFixed(1)}
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => onSelect(product)}
          className={`mt-1.5 text-left font-display text-[19px] leading-[1.28] transition-colors line-clamp-2 ${
            isDark
              ? 'text-[#F7F3EC] hover:text-[#DFC08A]'
              : 'text-[#1D1713] hover:text-[#8A653A]'
          }`}
        >
          {product.title}
        </button>

        <p className={`mt-1.5 text-xs truncate ${isDark ? 'text-[#A89A8A]' : 'text-[#706256]'}`}>
          {product.sellerName}
        </p>

        <div
          className={`mt-auto pt-3.5 flex items-center justify-between gap-3 border-t ${
            isDark ? 'border-[#3D3027]' : 'border-[#E6DDD0]'
          }`}
        >
          <div className="flex items-baseline gap-2 min-w-0">
            <span
              className={`text-[16px] font-semibold tabular-nums ${
                isDark ? 'text-[#DFC08A]' : 'text-[#16120F]'
              }`}
            >
              {formatMoney(product.priceCents, currency)}
            </span>
            {hasDiscount && (
              <span
                className={`text-xs line-through tabular-nums ${
                  isDark ? 'text-[#928374]' : 'text-[#8C7E70]'
                }`}
              >
                {formatMoney(product.compareAtPriceCents!, currency)}
              </span>
            )}
          </div>

          <button
            type="button"
            disabled={product.stock <= 0}
            onClick={() => onQuickAdd(product)}
            className={`sm:hidden px-3.5 py-1.5 text-xs font-semibold rounded-[4px] shrink-0 active:scale-95 transition-all ${
              isDark
                ? 'vintora-btn-gold min-h-[34px] py-1 px-3'
                : 'vintora-btn-primary min-h-[34px] py-1 px-3'
            }`}
          >
            {product.stock > 0 ? 'Add' : 'Sold out'}
          </button>

          <span
            className={`hidden sm:inline text-xs tabular-nums shrink-0 ${
              product.stock > 0
                ? product.stock <= 4
                  ? 'text-[#9C3A33] font-medium'
                  : isDark
                    ? 'text-[#B5A796]'
                    : 'text-[#6A5D52]'
                : 'text-[#8E2D24] font-medium'
            }`}
          >
            {product.stock > 0 ? `${product.stock} in stock` : 'Sold out'}
          </span>
        </div>
      </div>
    </article>
  );
}
