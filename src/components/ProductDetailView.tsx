import { useEffect, useState } from 'react';
import {
  ChevronRight,
  Heart,
  ShieldCheck,
  Globe,
  Star,
  RotateCcw,
  ZoomIn,
} from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { ProductCard } from './ProductCard.tsx';
import { AtelierEmptyState, AtelierSkeleton } from './MotionPrimitives.tsx';
import { formatMoney } from '../lib/currency.ts';
import { apiFetch } from '../lib/apiClient.ts';
import type { CurrencyCode, ProductSummary, ReviewItem } from '../types.ts';

interface ProductDetailViewProps {
  slug: string;
  allProducts: ProductSummary[];
  currency: CurrencyCode;
  isSignedIn: boolean;
  wishlistIds: number[];
  onBack: () => void;
  onGoHome: () => void;
  onSelectProduct: (product: ProductSummary) => void;
  onAddToCart: (
    product: ProductSummary,
    variantLabel: string,
    quantity: number,
    openCheckout?: boolean,
  ) => Promise<void>;
  onToggleWishlist: (productId: number) => void;
  onSubmitReview: (slug: string, rating: number, title: string, body: string) => Promise<ReviewItem>;
  onRequireAuth: (message: string) => void;
}

export function ProductDetailView({
  slug,
  allProducts,
  currency,
  isSignedIn,
  wishlistIds,
  onBack,
  onGoHome,
  onSelectProduct,
  onAddToCart,
  onToggleWishlist,
  onSubmitReview,
  onRequireAuth,
}: ProductDetailViewProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [product, setProduct] = useState<ProductSummary | null>(null);
  const [seller, setSeller] = useState<{
    storeName: string;
    country: string;
    city: string;
    description: string;
    returnPolicy: string;
    shippingLeadDays: number;
    status: string;
  } | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);

  const [zoomActive, setZoomActive] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState({ x: 50, y: 50 });

  const [variantIdx, setVariantIdx] = useState(0);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);

  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revBody, setRevBody] = useState('');
  const [revStatus, setRevStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setZoomActive(false);

    apiFetch(`/api/products/${encodeURIComponent(slug)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error('Product could not be found.');
        return res.json();
      })
      .then((data) => {
        if (cancelled) return;
        setProduct(data.product);
        setSeller(data.sellerDetails);
        setReviews(data.reviews ?? []);
        setVariantIdx(0);
        setQty(1);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to load product.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  if (loading) {
    return (
      <div className="bg-[#EFE9DF] py-14">
        <div className="vintora-container grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7">
            <AtelierSkeleton className="aspect-[4/3] w-full rounded-[8px]" />
          </div>
          <div className="lg:col-span-5 space-y-5 pt-2">
            <AtelierSkeleton className="h-3.5 w-32 rounded-[4px]" />
            <AtelierSkeleton className="h-10 w-4/5 rounded-[4px]" />
            <AtelierSkeleton className="h-7 w-28 rounded-[4px]" />
            <AtelierSkeleton className="h-28 w-full rounded-[6px]" />
            <AtelierSkeleton className="h-12 w-full rounded-[6px]" />
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <AtelierEmptyState className="bg-[#EFE9DF] py-28 px-6 text-center">
        <p className="font-display text-2xl text-[#16120F]">{error || 'Product unavailable'}</p>
        <button type="button" onClick={onBack} className="vintora-btn-primary mt-6">
          Return to Marketplace
        </button>
      </AtelierEmptyState>
    );
  }

  const chosenVariant = product.variants[variantIdx]?.label ?? 'Standard';
  const isSaved = wishlistIds.includes(product.id);
  const hasDiscount =
    typeof product.compareAtPriceCents === 'number' &&
    product.compareAtPriceCents > product.priceCents;

  const related = allProducts.filter((p) => p.id !== product.id).slice(0, 3);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRevStatus(null);
    try {
      const created = await onSubmitReview(product.slug, revRating, revTitle, revBody);
      setReviews((prev) => [created, ...prev]);
      setRevTitle('');
      setRevBody('');
      setRevStatus('Thank you — your review has been published.');
    } catch (err) {
      setRevStatus(err instanceof Error ? err.message : 'Could not publish review.');
    }
  };

  return (
    <div className="bg-[#EFE9DF]">
      {/* Rich slim breadcrumb band */}
      <div className="bg-[#201A16] border-b border-[#3D3027]">
        <div className="vintora-container py-3.5">
          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-[#B5A796]"
          >
            <button type="button" onClick={onGoHome} className="hover:text-[#DFC08A]">
              Home
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[#7D6C5A]" />
            <button type="button" onClick={onBack} className="hover:text-[#DFC08A]">
              Marketplace
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-[#7D6C5A]" />
            <span>{product.categoryName}</span>
            <ChevronRight className="w-3.5 h-3.5 text-[#7D6C5A]" />
            <span className="text-[#F7F3EC] font-medium truncate max-w-[240px]">
              {product.title}
            </span>
          </nav>
        </div>
      </div>

      <div className="vintora-container py-10 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* LEFT: Authentic Photography Gallery with Hover Zoom */}
          <div className="lg:col-span-7 space-y-4">
            <div
              className="relative aspect-[4/3] w-full overflow-hidden bg-[#FCFBF8] border border-[#DCD2C2] rounded-[6px] shadow-[0_12px_36px_rgba(22,18,15,0.12)] cursor-zoom-in"
              onMouseEnter={() => {
                if (window.matchMedia('(hover: hover)').matches) setZoomActive(true);
              }}
              onMouseLeave={() => setZoomActive(false)}
              onMouseMove={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = ((e.clientX - rect.left) / rect.width) * 100;
                const y = ((e.clientY - rect.top) / rect.height) * 100;
                setZoomOrigin({ x, y });
              }}
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                setZoomOrigin({
                  x: ((e.clientX - rect.left) / rect.width) * 100,
                  y: ((e.clientY - rect.top) / rect.height) * 100,
                });
                setZoomActive((v) => !v);
              }}
            >
              <div
                className="w-full h-full transition-transform duration-200 ease-out"
                style={{
                  transformOrigin: `${zoomOrigin.x}% ${zoomOrigin.y}%`,
                  transform: zoomActive ? 'scale(1.85)' : 'scale(1)',
                }}
              >
                <EditorialImage
                  src={product.imageUrl}
                  alt={product.title}
                  priority
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[3px] bg-[#16120F]/75 backdrop-blur-sm text-[11px] text-[#F7F3EC]">
                <ZoomIn className="w-3.5 h-3.5 text-[#DFC08A]" />
                {zoomActive ? 'Tap or leave to reset' : 'Hover or tap to inspect'}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-20 h-16 overflow-hidden border-2 border-[#16120F] rounded-[4px]">
                  <EditorialImage src={product.imageUrl} alt={product.title} />
                </div>
                <p className="text-xs text-[#706256]">
                  Verified studio photography — no synthetic renders.
                </p>
              </div>
            </div>
          </div>

          {/* RIGHT: Elevated Contiguous Purchase Module */}
          <div className="lg:col-span-5 lg:sticky lg:top-24 bg-[#FCFBF8] border border-[#DCD2C2] rounded-[6px] p-6 sm:p-7 shadow-[0_10px_34px_rgba(22,18,15,0.08)] space-y-6">
            <div className="space-y-3 border-b border-[#E6DDD0] pb-5">
              <div className="flex items-center gap-2 text-xs text-[#706256]">
                <span className="font-semibold text-[#8A653A]">{product.brand}</span>
                <span aria-hidden="true">·</span>
                <span>{product.originCountry}</span>
                <span aria-hidden="true">·</span>
                <span>{product.categoryName}</span>
              </div>

              <h1 className="font-display text-3xl lg:text-[34px] leading-[1.15] text-[#16120F]">
                {product.title}
              </h1>

              <div className="flex items-center gap-3 text-xs text-[#706256]">
                <span className="inline-flex items-center gap-1 text-[#16120F] font-semibold tabular-nums">
                  <Star className="w-3.5 h-3.5 fill-[#C9A46B] text-[#C9A46B]" />
                  {product.avgRating > 0 ? product.avgRating.toFixed(1) : 'New'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{product.reviewCount} reviews</span>
                <span aria-hidden="true">·</span>
                <span className={product.stock > 0 ? 'text-[#2C5E44] font-semibold' : 'text-[#8E2D24] font-semibold'}>
                  {product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}
                </span>
              </div>

              <div className="pt-2 flex items-baseline gap-3">
                <span className="text-[28px] font-semibold text-[#16120F] tabular-nums">
                  {formatMoney(product.priceCents, currency)}
                </span>
                {hasDiscount && (
                  <span className="text-sm text-[#8C7E70] line-through tabular-nums">
                    {formatMoney(product.compareAtPriceCents!, currency)}
                  </span>
                )}
              </div>
            </div>

            <p className="text-sm text-[#4E433A] leading-relaxed">{product.description}</p>

            {product.variants.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[#16120F]">
                  Edition: <span className="font-normal text-[#706256]">{chosenVariant}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v, idx) => (
                    <button
                      key={v.label}
                      type="button"
                      onClick={() => setVariantIdx(idx)}
                      className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs border rounded-[4px] transition-colors ${
                        variantIdx === idx
                          ? 'border-[#16120F] bg-[#16120F] text-[#DFC08A]'
                          : 'border-[#DCD2C2] bg-[#F7F3EC] text-[#16120F] hover:border-[#8A653A]'
                      }`}
                    >
                      {v.colorHex && (
                        <span
                          className="w-3 h-3 rounded-full border border-white/50"
                          style={{ backgroundColor: v.colorHex }}
                        />
                      )}
                      {v.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-3 pt-1">
              <div className="flex items-stretch gap-3">
                <div className="inline-flex items-center border border-[#C5B69F] bg-[#F7F3EC] rounded-[4px]">
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.max(1, q - 1))}
                    className="px-3.5 py-2.5 text-sm text-[#4E433A] hover:text-[#16120F]"
                    aria-label="Decrease quantity"
                  >
                    −
                  </button>
                  <span className="px-3 text-sm tabular-nums font-semibold">{qty}</span>
                  <button
                    type="button"
                    onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                    className="px-3.5 py-2.5 text-sm text-[#4E433A] hover:text-[#16120F]"
                    aria-label="Increase quantity"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  disabled={product.stock <= 0 || adding}
                  onClick={async () => {
                    setAdding(true);
                    try {
                      await onAddToCart(product, chosenVariant, qty, false);
                    } finally {
                      setAdding(false);
                    }
                  }}
                  className="vintora-btn-gold flex-1 py-3"
                >
                  {adding ? 'Adding...' : product.stock > 0 ? 'Add to Bag' : 'Out of Stock'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleWishlist(product.id)}
                  className="w-11 flex items-center justify-center border border-[#C5B69F] bg-[#F7F3EC] rounded-[4px] text-[#16120F] hover:border-[#8A653A]"
                  aria-label={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
                >
                  <Heart className={`w-4 h-4 ${isSaved ? 'fill-[#4A1F24] text-[#4A1F24]' : ''}`} />
                </button>
              </div>

              {product.stock > 0 && (
                <button
                  type="button"
                  disabled={adding}
                  onClick={async () => {
                    setAdding(true);
                    try {
                      await onAddToCart(product, chosenVariant, qty, true);
                    } finally {
                      setAdding(false);
                    }
                  }}
                  className="vintora-btn-primary w-full py-2.5"
                >
                  Buy Now
                </button>
              )}
            </div>

            {seller && (
              <div className="bg-[#232B24] text-[#F2EEE5] rounded-[4px] p-5 space-y-3 text-xs">
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#DFC08A] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#F7F3EC]">
                      {seller.storeName} ·{' '}
                      {seller.status === 'verified' ? 'Verified Atelier' : seller.status}
                    </p>
                    <p className="text-[#C7C9BE] mt-0.5">
                      {seller.city ? `${seller.city}, ` : ''}
                      {seller.country}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 text-[#D8D7CC]">
                  <Globe className="w-4 h-4 text-[#DFC08A] shrink-0" />
                  <span>
                    {product.shipsInternationally
                      ? `Worldwide shipping · Dispatches in ${seller.shippingLeadDays} business days`
                      : 'Domestic shipping only'}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 text-[#D8D7CC]">
                  <RotateCcw className="w-4 h-4 text-[#DFC08A] shrink-0" />
                  <span>{seller.returnPolicy}</span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Specifications & Reviews */}
        <div className="mt-16 pt-14 border-t border-[#DCD2C2] grid grid-cols-1 lg:grid-cols-12 gap-12">
          <div className="lg:col-span-5">
            <h2 className="font-display text-2xl text-[#16120F] mb-5">Specifications</h2>
            <dl className="vintora-surface divide-y divide-[#E6DDD0]">
              {Object.entries(product.specs).map(([k, v]) => (
                <div key={k} className="px-5 py-3.5 flex justify-between gap-6 text-sm">
                  <dt className="text-[#706256]">{k}</dt>
                  <dd className="text-[#16120F] text-right font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="lg:col-span-7 space-y-8">
            <h2 className="font-display text-2xl text-[#16120F]">Customer Reviews</h2>

            {isSignedIn ? (
              <form onSubmit={handleReviewSubmit} className="vintora-surface p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-4">
                  <p className="text-sm font-semibold text-[#16120F]">Write a review</p>
                  <select
                    value={revRating}
                    onChange={(e) => setRevRating(Number(e.target.value))}
                    className="vintora-input w-auto py-1.5 text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5 Stars
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  value={revTitle}
                  onChange={(e) => setRevTitle(e.target.value)}
                  placeholder="Headline (optional)"
                  className="vintora-input text-sm"
                />
                <textarea
                  required
                  minLength={8}
                  rows={3}
                  value={revBody}
                  onChange={(e) => setRevBody(e.target.value)}
                  placeholder="Share your honest thoughts on build quality, finish, or delivery..."
                  className="vintora-input text-sm"
                />
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs text-[#706256]">{revStatus}</span>
                  <button type="submit" className="vintora-btn-primary py-2">
                    Publish Review
                  </button>
                </div>
              </form>
            ) : (
              <div className="vintora-panel p-5 flex flex-wrap items-center justify-between gap-4">
                <p className="text-xs text-[#4E433A]">Sign in to leave a verified customer review.</p>
                <button
                  type="button"
                  onClick={() => onRequireAuth('Sign in to publish a review for this item.')}
                  className="vintora-btn-primary py-2"
                >
                  Sign In
                </button>
              </div>
            )}

            <div className="divide-y divide-[#DCD2C2]">
              {reviews.length === 0 ? (
                <p className="text-sm text-[#706256] py-6">No customer reviews yet for this listing.</p>
              ) : (
                reviews.map((rev) => (
                  <article key={rev.id} className="py-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#706256]">
                      <span className="font-semibold text-[#16120F]">{rev.authorName}</span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1 tabular-nums text-[#16120F]">
                        <Star className="w-3 h-3 fill-[#C9A46B] text-[#C9A46B]" />
                        {rev.rating}.0
                      </span>
                      {rev.verifiedPurchase && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#2C5E44] font-semibold">Verified Purchase</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span>{new Date(rev.createdAt).toLocaleDateString()}</span>
                    </div>
                    {rev.title && (
                      <h3 className="mt-1.5 font-sans text-sm font-semibold text-[#16120F]">
                        {rev.title}
                      </h3>
                    )}
                    <p className="mt-1 text-sm text-[#4E433A] leading-relaxed">{rev.body}</p>
                  </article>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Related Products */}
        {related.length > 0 && (
          <section className="mt-16 pt-14 border-t border-[#DCD2C2]">
            <div className="flex items-end justify-between mb-8">
              <h2 className="font-display text-2xl lg:text-3xl text-[#16120F]">
                You May Also Consider
              </h2>
              <button type="button" onClick={onBack} className="vintora-btn-ghost">
                Explore all
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
              {related.map((p) => (
                <ProductCard
                  key={p.id}
                  product={p}
                  currency={currency}
                  isSaved={wishlistIds.includes(p.id)}
                  onSelect={onSelectProduct}
                  onQuickAdd={(prod) =>
                    onAddToCart(prod, prod.variants[0]?.label ?? 'Standard', 1, false)
                  }
                  onToggleWishlist={onToggleWishlist}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
