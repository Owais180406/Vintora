import { useEffect, useState } from 'react';
import {
  ShoppingBag,
  Minus,
  Plus,
  Trash2,
  Bookmark,
  ArrowRight,
  Tag,
  AlertCircle,
  CheckCircle2,
  Truck,
} from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { VintoraLogo } from './VintoraLogo.tsx';
import { AtelierEmptyState } from './MotionPrimitives.tsx';
import { authFetch } from '../lib/firebase.ts';
import { apiFetch } from '../lib/apiClient.ts';
import { getCountryConfig } from '../lib/commerceConfig.ts';
import { formatMoney } from '../lib/currency.ts';
import type {
  CartItemView,
  CurrencyCode,
  PromoSummary,
  SavedForLaterItem,
} from '../types.ts';

interface CartPageViewProps {
  items: CartItemView[];
  currency: CurrencyCode;
  countryCode: string;
  fxRates: Record<string, number>;
  isSignedIn: boolean;
  appliedPromo: PromoSummary | null;
  onApplyPromo: (promo: PromoSummary | null) => void;
  onUpdateQty: (id: number, quantity: number) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
  onCartSynced: (items: CartItemView[]) => void;
  onContinueShopping: () => void;
  onProceedToCheckout: () => void;
  onRequireAuth: (message: string) => void;
}

export function CartPageView({
  items,
  currency,
  countryCode,
  fxRates,
  isSignedIn,
  appliedPromo,
  onApplyPromo,
  onUpdateQty,
  onRemove,
  onCartSynced,
  onContinueShopping,
  onProceedToCheckout,
  onRequireAuth,
}: CartPageViewProps) {
  const [savedItems, setSavedItems] = useState<SavedForLaterItem[]>([]);
  const [promoInput, setPromoInput] = useState(appliedPromo?.code ?? '');
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoLoading, setPromoLoading] = useState(false);

  const countryCfg = getCountryConfig(countryCode);
  const rate = fxRates[currency];

  const loadSaved = async () => {
    if (!isSignedIn) {
      setSavedItems([]);
      return;
    }
    try {
      const res = await authFetch('/api/cart/saved');
      if (res.ok) {
        const data = await res.json();
        setSavedItems(data.saved ?? []);
      }
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadSaved();
  }, [isSignedIn]);

  const subtotalCents = items.reduce((sum, it) => sum + it.priceCents * it.quantity, 0);
  const discountCents = appliedPromo ? Math.min(subtotalCents, appliedPromo.discountCents) : 0;
  const discountedSubtotal = Math.max(0, subtotalCents - discountCents);
  const standardOpt = countryCfg.shippingOptions[0]!;
  const estShippingCents =
    subtotalCents === 0
      ? 0
      : standardOpt.freeThresholdCentsUsd !== null &&
          discountedSubtotal >= standardOpt.freeThresholdCentsUsd
        ? 0
        : standardOpt.feeCentsUsd;
  const estTaxCents = Math.round((discountedSubtotal * countryCfg.taxRatePercent) / 100);
  const estTotalCents = discountedSubtotal + estShippingCents + estTaxCents;

  const bySeller = items.reduce<Record<string, CartItemView[]>>((acc, item) => {
    acc[item.sellerName] = acc[item.sellerName] ? [...acc[item.sellerName], item] : [item];
    return acc;
  }, {});

  const handleSaveForLater = async (id: number) => {
    if (!isSignedIn) {
      onRequireAuth('Sign in to save items for later across devices.');
      return;
    }
    const res = await authFetch(`/api/cart/${id}/save-later`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      onCartSynced(data.items ?? []);
      await loadSaved();
    }
  };

  const handleMoveToCart = async (id: number) => {
    const res = await authFetch(`/api/cart/saved/${id}/move-to-cart`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      onCartSynced(data.items ?? []);
      await loadSaved();
    }
  };

  const handleRemoveSaved = async (id: number) => {
    const res = await authFetch(`/api/cart/saved/${id}`, { method: 'DELETE' });
    if (res.ok) await loadSaved();
  };

  const handlePromoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoError(null);
    if (!promoInput.trim()) return;
    setPromoLoading(true);
    try {
      const res = await apiFetch('/api/cart/promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoInput.trim(), subtotalCents }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Promo code could not be applied.');
      onApplyPromo(data.promo as PromoSummary);
    } catch (err) {
      setPromoError(err instanceof Error ? err.message : 'Invalid promo code.');
      onApplyPromo(null);
    } finally {
      setPromoLoading(false);
    }
  };

  return (
    <div className="bg-[#EFE9DF] dark:bg-[#14110E] min-h-[78vh] transition-colors">
      <div className="vintora-ambient-espresso border-b border-[#C9A46B]/25">
        <div className="vintora-container py-9 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <VintoraLogo tone="gold" size="sm" alignLeft />
              <p className="vintora-kicker-gold tabular-nums">
                {items.reduce((s, it) => s + it.quantity, 0)} items · {countryCfg.name} ({currency})
              </p>
            </div>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl text-[#F7F3EC]">
              Shopping Cart
            </h1>
          </div>
          <button
            type="button"
            onClick={onContinueShopping}
            className="vintora-btn-outline-light py-2 text-xs self-start sm:self-auto"
          >
            Continue Shopping
          </button>
        </div>
      </div>

      <section className="vintora-container py-10">
        {items.length === 0 ? (
          <AtelierEmptyState className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] py-20 px-6 text-center max-w-xl mx-auto">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#EDE4D4] dark:bg-[#261E18] border border-[#C9A46B]/40 flex items-center justify-center mb-4">
              <ShoppingBag className="w-7 h-7 text-[#8A653A] dark:text-[#DFC08A] stroke-[1.5]" />
            </div>
            <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
              Your shopping cart is empty
            </h2>
            <p className="text-sm text-[#706256] dark:text-[#A89A8A] mt-2">
              Browse authentic creations from independent workshops worldwide.
            </p>
            <button type="button" onClick={onContinueShopping} className="vintora-btn-gold mt-6">
              Explore Marketplace
            </button>
          </AtelierEmptyState>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-8 space-y-6">
              {Object.entries(bySeller).map(([sellerName, sellerItems]) => (
                <div
                  key={sellerName}
                  className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] overflow-hidden"
                >
                  <div className="px-5 py-3 bg-[#EDE4D4] dark:bg-[#261E18] border-b border-[#DCD2C2] dark:border-[#3D3027] flex items-center justify-between text-xs">
                    <span className="text-[#4E433A] dark:text-[#D6CBB9]">
                      Sold & dispatched by{' '}
                      <strong className="text-[#16120F] dark:text-[#F7F3EC]">{sellerName}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#706256] dark:text-[#A89A8A]">
                      <Truck className="w-3.5 h-3.5" />
                      {standardOpt.etaLabel}
                    </span>
                  </div>

                  <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                    {sellerItems.map((it) => (
                      <div key={it.id} className="p-5 flex flex-col sm:flex-row gap-5">
                        <div className="w-full sm:w-32 aspect-[4/3] shrink-0 rounded-[4px] overflow-hidden bg-[#EFE9DF] dark:bg-[#14110E]">
                          <EditorialImage src={it.imageUrl} alt={it.title} />
                        </div>

                        <div className="flex-1 min-w-0 flex flex-col justify-between gap-3">
                          <div className="flex items-start justify-between gap-4">
                            <div>
                              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                                {it.brand} · Origin: {it.originCountry}
                              </p>
                              <h3 className="text-base font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                                {it.title}
                              </h3>
                              <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-0.5">
                                Variant: {it.variantLabel}
                              </p>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-sm font-semibold tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                                {formatMoney(it.priceCents * it.quantity, currency, rate)}
                              </p>
                              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] tabular-nums">
                                {formatMoney(it.priceCents, currency, rate)} each
                              </p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F0E9DE] dark:border-[#2C241E]">
                            <div className="inline-flex items-center border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px] bg-[#F7F3EC] dark:bg-[#14110E]">
                              <button
                                type="button"
                                onClick={() => onUpdateQty(it.id, it.quantity - 1)}
                                className="px-2.5 py-1.5 text-[#4E433A] dark:text-[#D6CBB9] hover:text-[#16120F] dark:hover:text-[#F7F3EC] hover:bg-[#EDE4D4] dark:hover:bg-[#2B211B] transition-colors"
                                aria-label="Decrease quantity"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="px-3 text-xs font-semibold tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                                {it.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQty(it.id, it.quantity + 1)}
                                disabled={it.quantity >= it.stock}
                                className="px-2.5 py-1.5 text-[#4E433A] dark:text-[#D6CBB9] hover:text-[#16120F] dark:hover:text-[#F7F3EC] hover:bg-[#EDE4D4] dark:hover:bg-[#2B211B] disabled:opacity-55 disabled:cursor-not-allowed transition-colors"
                                aria-label="Increase quantity"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="flex items-center gap-4 text-xs">
                              <button
                                type="button"
                                onClick={() => handleSaveForLater(it.id)}
                                className="inline-flex items-center gap-1 text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                              >
                                <Bookmark className="w-3.5 h-3.5" />
                                Save for later
                              </button>
                              <button
                                type="button"
                                onClick={() => onRemove(it.id)}
                                className="inline-flex items-center gap-1 text-[#5F5247] dark:text-[#B5A796] hover:text-[#8E2D24] dark:hover:text-[#F09A91] transition-colors"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                Remove
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Summary Column */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-5">
                <h2 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">
                  Order Summary
                </h2>

                <form onSubmit={handlePromoSubmit} className="space-y-2">
                  <label className="vintora-label dark:text-[#D6CBB9] flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5" />
                    Promo Code (try WELCOME10 or VINTORA50)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      placeholder="Enter code"
                      className="vintora-input flex-1 text-xs uppercase dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    />
                    <button
                      type="submit"
                      disabled={promoLoading}
                      className="vintora-btn-secondary py-2 px-3.5 text-xs"
                    >
                      {promoLoading ? '...' : 'Apply'}
                    </button>
                  </div>
                  {promoError && (
                    <p className="text-[11px] text-[#8E2D24] dark:text-[#F09A91] flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" />
                      {promoError}
                    </p>
                  )}
                  {appliedPromo && (
                    <div className="flex items-center justify-between text-[11px] text-[#2C5E44] dark:text-[#8FD1AE] bg-[#EDF5F0] dark:bg-[#1A2A21] px-2.5 py-1.5 rounded-[4px]">
                      <span className="inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        {appliedPromo.code} applied
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          onApplyPromo(null);
                          setPromoInput('');
                        }}
                        className="underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </form>

                <div className="space-y-2.5 pt-3 border-t border-[#DCD2C2] dark:border-[#3D3027] text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#706256] dark:text-[#A89A8A]">Subtotal</span>
                    <span className="tabular-nums text-[#16120F] dark:text-[#F7F3EC] font-medium">
                      {formatMoney(subtotalCents, currency, rate)}
                    </span>
                  </div>
                  {discountCents > 0 && (
                    <div className="flex justify-between text-[#2C5E44] dark:text-[#8FD1AE]">
                      <span>Discount ({appliedPromo?.code})</span>
                      <span className="tabular-nums">−{formatMoney(discountCents, currency, rate)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#706256] dark:text-[#A89A8A]">
                      Est. Standard Shipping ({countryCfg.code})
                    </span>
                    <span className="tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                      {estShippingCents === 0
                        ? 'Complimentary'
                        : formatMoney(estShippingCents, currency, rate)}
                    </span>
                  </div>
                  {estTaxCents > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#706256] dark:text-[#A89A8A]">
                        Est. Tax / VAT ({countryCfg.taxRatePercent}%)
                      </span>
                      <span className="tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                        {formatMoney(estTaxCents, currency, rate)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC] pt-3 border-t border-[#DCD2C2] dark:border-[#3D3027]">
                    <span>Estimated Total</span>
                    <span className="tabular-nums">{formatMoney(estTotalCents, currency, rate)}</span>
                  </div>
                  <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                    Final price is recalculated server-side in checkout. Base USD settlement: ${(estTotalCents / 100).toFixed(2)}.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={onProceedToCheckout}
                  className="vintora-btn-gold w-full py-3"
                >
                  {isSignedIn ? 'Proceed to Checkout' : 'Sign In to Checkout'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </aside>
          </div>
        )}

        {/* Saved For Later Section */}
        {isSignedIn && savedItems.length > 0 && (
          <div className="mt-12 space-y-4">
            <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
              Saved for Later ({savedItems.length})
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {savedItems.map((it) => (
                <div
                  key={it.id}
                  className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] bg-[#EFE9DF] dark:bg-[#14110E]">
                    <EditorialImage src={it.imageUrl} alt={it.title} />
                  </div>
                  <div className="p-4 flex flex-col gap-2 flex-1">
                    <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">{it.brand}</p>
                    <p className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC] line-clamp-1">
                      {it.title}
                    </p>
                    <p className="text-xs font-semibold tabular-nums text-[#8A653A] dark:text-[#DFC08A]">
                      {formatMoney(it.priceCents, currency, rate)}
                    </p>
                    <div className="mt-auto pt-2 flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleMoveToCart(it.id)}
                        className="vintora-btn-primary py-1.5 text-xs flex-1"
                      >
                        Move to Cart
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSaved(it.id)}
                        className="p-1.5 border border-[#DCD2C2] dark:border-[#4A3B30] rounded-[4px] text-[#5F5247] dark:text-[#B5A796] hover:text-[#8E2D24] dark:hover:text-[#F09A91] hover:border-[#8E2D24] dark:hover:border-[#F09A91] transition-colors"
                        aria-label="Remove saved item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
