import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
  CheckCircle2,
  AlertCircle,
  Lock,
  ArrowRight,
} from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { formatMoney } from '../lib/currency.ts';
import { CountryCurrencySelector } from './CountryCurrencySelector.tsx';
import { getGlobalCountry } from '../lib/globalCountries.ts';
import type { CartItemView, CurrencyCode, OrderView } from '../types.ts';

interface CartDrawerProps {
  open: boolean;
  startInCheckout?: boolean;
  items: CartItemView[];
  currency: CurrencyCode;
  fxRates?: Record<string, number>;
  isSignedIn: boolean;
  onClose: () => void;
  onRequireAuth: (message: string) => void;
  onUpdateQty: (id: number, quantity: number) => Promise<void>;
  onRemove: (id: number) => Promise<void>;
  onPlaceOrder: (payload: {
    paymentMethod: 'cod' | 'stripe_pending' | 'paypal_pending';
    shippingName: string;
    shippingPhone: string;
    shippingAddress: string;
    shippingCity: string;
    shippingCountry: string;
    postalCode: string;
  }) => Promise<OrderView>;
  onViewOrders: () => void;
  onViewFullCart?: () => void;
  onGoToCheckout?: () => void;
}

const FREE_SHIPPING_THRESHOLD_CENTS = 50000;

export function CartDrawer({
  open,
  startInCheckout = false,
  items,
  currency,
  fxRates,
  isSignedIn,
  onClose,
  onRequireAuth,
  onUpdateQty,
  onRemove,
  onPlaceOrder,
  onViewOrders,
  onViewFullCart,
  onGoToCheckout,
}: CartDrawerProps) {
  const [step, setStep] = useState<'bag' | 'checkout' | 'confirmed'>('bag');
  const [confirmedOrder, setConfirmedOrder] = useState<OrderView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'stripe_pending' | 'paypal_pending'>('cod');
  const [shippingName, setShippingName] = useState('');
  const [shippingPhone, setShippingPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingCountry, setShippingCountry] = useState('Pakistan');
  const [postalCode, setPostalCode] = useState('');

  useEffect(() => {
    if (open && startInCheckout && items.length > 0 && isSignedIn) {
      setStep('checkout');
    } else if (!open && step === 'confirmed') {
      setStep('bag');
    }
  }, [open, startInCheckout, items.length, isSignedIn]);

  const subtotalCents = items.reduce((sum, it) => sum + it.priceCents * it.quantity, 0);
  const shippingCents =
    subtotalCents === 0 ? 0 : subtotalCents >= FREE_SHIPPING_THRESHOLD_CENTS ? 0 : 2500;
  const totalCents = subtotalCents + shippingCents;
  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD_CENTS - subtotalCents);
  const progressPct = Math.min(100, (subtotalCents / FREE_SHIPPING_THRESHOLD_CENTS) * 100);

  const bySeller = items.reduce<Record<string, CartItemView[]>>((acc, item) => {
    const key = item.sellerName;
    acc[key] = acc[key] ? [...acc[key], item] : [item];
    return acc;
  }, {});

  const rate = fxRates?.[currency];

  const handleCheckoutClick = () => {
    if (!isSignedIn) {
      onRequireAuth('Sign in or create an account to complete checkout. Your guest bag will be preserved.');
      return;
    }
    if (onGoToCheckout) {
      onClose();
      onGoToCheckout();
      return;
    }
    setStep('checkout');
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const order = await onPlaceOrder({
        paymentMethod,
        shippingName,
        shippingPhone,
        shippingAddress,
        shippingCity,
        shippingCountry,
        postalCode,
      });
      setConfirmedOrder(order);
      setStep('confirmed');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to place order.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-label="Shopping bag">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 bg-[#100D0B]/62 backdrop-blur-[3px]"
            onClick={onClose}
          />

          <motion.aside
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-[468px] bg-[#F7F3EC] border-l border-[#3D3027] h-full flex flex-col shadow-2xl"
          >
        {/* Rich Espresso Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#16120F] text-[#F7F3EC] border-b border-[#C9A46B]/30">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-4 h-4 text-[#DFC08A]" />
            <h2 className="font-display text-xl text-[#F7F3EC]">
              {step === 'bag' ? (isSignedIn ? 'Shopping Bag' : 'Guest Bag') : step === 'checkout' ? 'Secure Checkout' : 'Order Recorded'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setStep('bag');
              onClose();
            }}
            className="p-1.5 text-[#CBBFAE] hover:text-white"
            aria-label="Close shopping bag"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Complimentary shipping threshold progress */}
        {items.length > 0 && step === 'bag' && (
          <div className="px-6 py-3 bg-[#261F19] text-[#E9DFD0] border-b border-[#3D3027] space-y-2">
            <p className="text-xs">
              {remainingForFree === 0
                ? 'You qualify for complimentary international delivery.'
                : `Add ${formatMoney(remainingForFree, currency)} more for complimentary international delivery.`}
            </p>
            <div className="h-1.5 w-full bg-[#3D3027] rounded-full overflow-hidden">
              <motion.div
                initial={false}
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="h-full bg-gradient-to-r from-[#B18A4F] via-[#DFC08A] to-[#E7CE9F]"
              />
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-6">
          {!isSignedIn && items.length > 0 && step === 'bag' && (
            <div className="mb-5 p-3.5 rounded-[4px] bg-[#EDE4D4] border border-[#C9A46B]/45 flex items-center justify-between gap-3 text-xs text-[#3C3026]">
              <span>Browsing as guest — items stay saved in this browser.</span>
              <button
                type="button"
                onClick={() =>
                  onRequireAuth('Sign in to sync this guest bag with your Vintora account.')
                }
                className="font-semibold text-[#4A1F24] underline underline-offset-4 whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            </div>
          )}

          {step === 'confirmed' && confirmedOrder ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
              className="space-y-5 py-4"
            >
              <motion.div
                initial={{ scale: 0.65, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 24, delay: 0.08 }}
                className="inline-flex"
              >
                <CheckCircle2 className="w-10 h-10 text-[#2C5E44] stroke-[1.6]" />
              </motion.div>
              <div>
                <p className="text-xs text-[#706256]">Order Reference</p>
                <h3 className="font-display text-2xl text-[#16120F] mt-0.5 font-mono-tabular">
                  {confirmedOrder.orderNumber}
                </h3>
              </div>
              <p className="text-sm text-[#4E433A] leading-relaxed">
                {confirmedOrder.paymentMethod === 'cod'
                  ? 'Confirmed for Cash on Delivery. Inventory has been reserved and sellers have been notified.'
                  : 'Order recorded as awaiting external payment provider. Connect live Stripe or PayPal credentials to settle card payments.'}
              </p>
              <div className="border-t border-b border-[#DCD2C2] py-4 space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-[#706256]">Base Settlement Total</span>
                  <span className="font-mono-tabular font-semibold text-[#16120F]">
                    ${(confirmedOrder.totalCents / 100).toFixed(2)} USD
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#706256]">Destination</span>
                  <span className="text-[#16120F]">
                    {confirmedOrder.shippingCity}, {confirmedOrder.shippingCountry}
                  </span>
                </div>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setStep('bag');
                    onClose();
                    onViewOrders();
                  }}
                  className="vintora-btn-primary flex-1"
                >
                  View Orders
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStep('bag');
                    onClose();
                  }}
                  className="vintora-btn-secondary flex-1"
                >
                  Continue
                </button>
              </div>
            </motion.div>
          ) : step === 'checkout' ? (
            <form id="vintora-checkout-form" onSubmit={handleCheckoutSubmit} className="space-y-4">
              {error && (
                <div className="flex items-start gap-2 p-3 border border-[#8E2D24]/35 bg-[#F9EFEE] rounded-[4px] text-xs text-[#8E2D24]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="vintora-label">Recipient Full Name</label>
                <input
                  required
                  value={shippingName}
                  onChange={(e) => setShippingName(e.target.value)}
                  className="vintora-input"
                  placeholder="Full name"
                />
              </div>

              <div>
                <label className="vintora-label">Phone Number</label>
                <input
                  required
                  value={shippingPhone}
                  onChange={(e) => setShippingPhone(e.target.value)}
                  className="vintora-input"
                  placeholder="+92 300 0000000"
                />
              </div>

              <div>
                <label className="vintora-label">Street Address</label>
                <input
                  required
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="vintora-input"
                  placeholder="House, street, apartment"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="vintora-label">City</label>
                  <input
                    required
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    className="vintora-input"
                  />
                </div>
                <div>
                  <label className="vintora-label">Postal Code</label>
                  <input
                    required
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    className="vintora-input"
                  />
                </div>
              </div>

              <div>
                <label className="vintora-label">Country</label>
                <CountryCurrencySelector
                  countryCode={shippingCountry.length === 2 ? shippingCountry : 'US'}
                  currency={currency}
                  onCountryChange={(code) => setShippingCountry(getGlobalCountry(code).name)}
                  mode="country"
                  variant="surface"
                />
              </div>

              <div className="pt-3 border-t border-[#DCD2C2]">
                <p className="vintora-label mb-2.5">Payment Method</p>
                <div className="space-y-2">
                  {[
                    {
                      id: 'cod' as const,
                      label: 'Cash on Delivery',
                      note: 'Available now · Reserves stock upon order confirmation.',
                    },
                    {
                      id: 'stripe_pending' as const,
                      label: 'Card via Stripe',
                      note: 'Awaiting live merchant API keys · Saves order as pending.',
                    },
                    {
                      id: 'paypal_pending' as const,
                      label: 'PayPal',
                      note: 'Awaiting live merchant API keys · Saves order as pending.',
                    },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className={`block p-3.5 border rounded-[4px] cursor-pointer text-xs transition-colors ${
                        paymentMethod === opt.id
                          ? 'border-[#16120F] bg-[#FCFBF8] shadow-sm'
                          : 'border-[#DCD2C2] bg-[#EFE9DF]/60 hover:border-[#B18A4F]'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === opt.id}
                          onChange={() => setPaymentMethod(opt.id)}
                          className="accent-[#4A1F24]"
                        />
                        <span className="font-semibold text-[#16120F]">{opt.label}</span>
                      </div>
                      <p className="text-[#706256] mt-1 pl-5">{opt.note}</p>
                    </label>
                  ))}
                </div>
              </div>
            </form>
          ) : items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center">
              <div className="w-16 h-16 rounded-full bg-[#EDE4D4] border border-[#C9A46B]/40 flex items-center justify-center mb-4">
                <ShoppingBag className="w-7 h-7 text-[#8A653A] stroke-[1.5]" />
              </div>
              <p className="font-display text-2xl text-[#16120F]">Your bag is empty</p>
              <p className="text-sm text-[#706256] mt-2 max-w-xs leading-relaxed">
                Explore authentic creations from independent workshops around the world.
              </p>
              <button type="button" onClick={onClose} className="vintora-btn-primary mt-6">
                Continue Exploring
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {Object.entries(bySeller).map(([sellerName, sellerItems]) => (
                <div key={sellerName} className="space-y-4">
                  <p className="text-xs text-[#706256] border-b border-[#DCD2C2] pb-1.5">
                    Fulfilled by <span className="font-semibold text-[#16120F]">{sellerName}</span>
                  </p>
                  {sellerItems.map((it) => (
                    <div key={it.id} className="flex gap-4 p-3 rounded-[6px] bg-[#FCFBF8] border border-[#DCD2C2]">
                      <div className="w-24 h-[74px] shrink-0 bg-[#EFE9DF] rounded-[4px] overflow-hidden">
                        <EditorialImage src={it.imageUrl} alt={it.title} />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div>
                          <p className="text-sm font-semibold text-[#16120F] truncate">{it.title}</p>
                          <p className="text-xs text-[#706256]">{it.variantLabel}</p>
                        </div>
                        <div className="flex items-center justify-between pt-2">
                          <div className="inline-flex items-center border border-[#DCD2C2] bg-[#F7F3EC] rounded-[3px]">
                            <button
                              type="button"
                              onClick={() => onUpdateQty(it.id, it.quantity - 1)}
                              className="px-2 py-1 text-[#4E433A] hover:text-[#16120F]"
                              aria-label="Decrease quantity"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="px-2.5 text-xs tabular-nums font-semibold">{it.quantity}</span>
                            <button
                              type="button"
                              onClick={() => onUpdateQty(it.id, it.quantity + 1)}
                              className="px-2 py-1 text-[#4E433A] hover:text-[#16120F]"
                              aria-label="Increase quantity"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="text-xs font-semibold tabular-nums text-[#16120F]">
                              {formatMoney(it.priceCents * it.quantity, currency)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onRemove(it.id)}
                              className="text-[#706256] hover:text-[#8E2D24]"
                              aria-label="Remove item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>

        {items.length > 0 && step !== 'confirmed' && (
          <div className="border-t border-[#DCD2C2] px-6 py-5 bg-[#FCFBF8] space-y-2.5">
            <div className="flex justify-between text-xs text-[#706256]">
              <span>Subtotal ({currency})</span>
              <span className="tabular-nums text-[#16120F] font-medium">
                {formatMoney(subtotalCents, currency, rate)}
              </span>
            </div>
            <div className="flex justify-between text-xs text-[#706256]">
              <span>International Shipping</span>
              <span className="tabular-nums text-[#16120F] font-medium">
                {shippingCents === 0 ? 'Complimentary' : formatMoney(shippingCents, currency, rate)}
              </span>
            </div>
            <div className="flex justify-between text-sm font-semibold text-[#16120F] pt-2.5 border-t border-[#DCD2C2]">
              <span>Total</span>
              <span className="tabular-nums">{formatMoney(totalCents, currency, rate)}</span>
            </div>
            <p className="flex items-center gap-1.5 text-[11px] text-[#706256]">
              <Lock className="w-3 h-3 shrink-0" />
              Base settlement recorded as ${(totalCents / 100).toFixed(2)} USD.
            </p>

            {step === 'bag' ? (
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  onClick={handleCheckoutClick}
                  className="vintora-btn-gold w-full py-3"
                >
                  {isSignedIn ? 'Proceed to Checkout' : 'Sign In to Checkout'}
                  <ArrowRight className="w-4 h-4" />
                </button>
                {onViewFullCart && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onViewFullCart();
                    }}
                    className="vintora-btn-secondary w-full py-2.5 text-xs"
                  >
                    View Full Cart & Promo Codes
                  </button>
                )}
              </div>
            ) : (
              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setStep('bag')}
                  className="vintora-btn-secondary"
                >
                  Back
                </button>
                <button
                  type="submit"
                  form="vintora-checkout-form"
                  disabled={submitting}
                  className="vintora-btn-gold flex-1 py-3"
                >
                  {submitting ? 'Confirming...' : 'Place Order'}
                </button>
              </div>
            )}
          </div>
        )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
