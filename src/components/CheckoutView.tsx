import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  CheckCircle2,
  AlertCircle,
  MapPin,
  Truck,
  CreditCard,
  Building2,
  ShieldCheck,
  Sparkles,
  ArrowLeft,
  ArrowRight,
  Lock,
  Coins,
  Smartphone,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import {
  getCountryConfig,
  getPaymentRecommendation,
} from '../lib/commerceConfig.ts';
import { formatMoney, formatOrderStatus, formatPaymentStatus } from '../lib/currency.ts';
import { getCryptoEligibilityForCountry } from '../lib/cryptoRegistry.ts';
import type { CheckoutMethodId } from '../lib/paymentRegistry.ts';
import type { CartCodEligibilityResult } from '../lib/codEligibility.ts';
import { LocationPickerModal } from './LocationPickerModal.tsx';
import { CountryCurrencySelector } from './CountryCurrencySelector.tsx';
import { PaymentDirectoryExplorer } from './PaymentDirectoryExplorer.tsx';
import { CryptoCheckoutPanel } from './CryptoCheckoutPanel.tsx';
import { ExpressWalletButtons } from './ExpressWalletButtons.tsx';
import { BankLogo } from './BankLogo.tsx';
import { VintoraLogo } from './VintoraLogo.tsx';
import type {
  CartItemView,
  CurrencyCode,
  OrderView,
  PromoSummary,
  SavedAddress,
  UserProfile,
} from '../types.ts';

interface CheckoutViewProps {
  user: UserProfile | null;
  items: CartItemView[];
  currency: CurrencyCode;
  countryCode: string;
  fxRates: Record<string, number>;
  appliedPromo: PromoSummary | null;
  onCountryChange: (code: string, syncCurrency?: boolean) => void;
  onOrderCompleted: (order: OrderView) => void;
  onBackToCart: () => void;
  onViewOrders: () => void;
  onRequireAuth: (message: string) => void;
}

type PaymentMethodId = CheckoutMethodId;

const STEPS = [
  'Address',
  'Shipping',
  'Payment',
  'Review',
  'Settlement',
  'Confirmation',
];

export function CheckoutView({
  user,
  items,
  currency,
  countryCode,
  fxRates,
  appliedPromo,
  onCountryChange,
  onOrderCompleted,
  onBackToCart,
  onViewOrders,
  onRequireAuth,
}: CheckoutViewProps) {
  const [step, setStep] = useState<number>(1);
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null);
  const [idempotencyKey] = useState<string>(
    () => `vnt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
  );

  // Delivery details
  const [shippingCountryCode, setShippingCountryCode] = useState(countryCode);
  const [shippingName, setShippingName] = useState(user?.displayName ?? '');
  const [shippingPhone, setShippingPhone] = useState(user?.phone ?? '');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingRegion, setShippingRegion] = useState(user?.preferredRegion ?? '');
  const [postalCode, setPostalCode] = useState('');

  // Shipping & Payment
  const [shippingMethod, setShippingMethod] = useState<'standard' | 'express'>('standard');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>('cod');
  const [selectedBankCode, setSelectedBankCode] = useState<string>('');
  const [paymentReference, setPaymentReference] = useState<string>('');

  // State
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderView | null>(null);
  const [proofRef, setProofRef] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [proofMessage, setProofMessage] = useState<string | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [codEligibility, setCodEligibility] = useState<CartCodEligibilityResult | null>(null);
  const [codChecking, setCodChecking] = useState(false);

  const countryCfg = getCountryConfig(shippingCountryCode);
  const rate = fxRates[currency];
  const cartProductKey = items.map((it) => `${it.productId}:${it.quantity}`).join(',');

  useEffect(() => {
    setShippingCountryCode(countryCode);
  }, [countryCode]);

  // Real-time server-side seller-location COD eligibility verification (debounced + abortable)
  useEffect(() => {
    if (!user || items.length === 0) {
      setCodEligibility(null);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setCodChecking(true);
      try {
        const res = await authFetch('/api/checkout/cod-eligibility', {
          method: 'POST',
          signal: controller.signal,
          body: JSON.stringify({
            countryCode: shippingCountryCode,
            regionState: shippingRegion.trim(),
            city: shippingCity.trim(),
            postalCode: postalCode.trim(),
            shippingMethod,
            productIds: items.map((it) => it.productId),
          }),
        });
        if (!res.ok) {
          setCodEligibility(null);
          return;
        }
        const data = (await res.json()) as CartCodEligibilityResult;
        if (!controller.signal.aborted) {
          setCodEligibility(data);
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!controller.signal.aborted) {
          setCodEligibility(null);
        }
      } finally {
        if (!controller.signal.aborted) {
          setCodChecking(false);
        }
      }
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    user,
    shippingCountryCode,
    shippingRegion,
    shippingCity,
    postalCode,
    shippingMethod,
    cartProductKey,
  ]);

  const codIsEligible = Boolean(countryCfg.codAvailable && codEligibility?.allEligible);

  // Reset invalid payment method when country or seller COD eligibility changes
  useEffect(() => {
    if (paymentMethod === 'cod' && !codIsEligible) {
      setPaymentMethod(countryCfg.bankTransferSupported ? 'bank_transfer' : 'stripe_pending');
    }
    if (paymentMethod === 'crypto' && !getCryptoEligibilityForCountry(countryCfg.code).allowed) {
      setPaymentMethod(codIsEligible ? 'cod' : 'stripe_pending');
    }
    if (paymentMethod === 'bank_transfer') {
      const stillValid = countryCfg.banks.some((b) => b.code === selectedBankCode);
      if (!stillValid) setSelectedBankCode(countryCfg.banks[0]?.code ?? '');
    } else if (!selectedBankCode && countryCfg.banks[0]) {
      setSelectedBankCode(countryCfg.banks[0].code);
    }
  }, [countryCfg, paymentMethod, selectedBankCode, codIsEligible]);

  // Load saved addresses for signed-in users
  useEffect(() => {
    if (!user) return;
    authFetch('/api/addresses')
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        const list = (data.addresses ?? []) as SavedAddress[];
        setSavedAddresses(list);
        const def = list.find((a) => a.isDefaultShipping) ?? list[0];
        if (def) {
          setSelectedAddressId(def.id);
          setShippingCountryCode(def.countryCode);
          setShippingName(def.recipientName);
          setShippingPhone(def.phone);
          setShippingAddress(def.apartment ? `${def.streetAddress}, ${def.apartment}` : def.streetAddress);
          setShippingCity(def.city);
          setShippingRegion(def.regionState);
          setPostalCode(def.postalCode);
        }
      })
      .catch(() => {});
  }, [user]);

  const applySavedAddress = (addr: SavedAddress) => {
    setSelectedAddressId(addr.id);
    setShippingCountryCode(addr.countryCode);
    setShippingName(addr.recipientName);
    setShippingPhone(addr.phone);
    setShippingAddress(addr.apartment ? `${addr.streetAddress}, ${addr.apartment}` : addr.streetAddress);
    setShippingCity(addr.city);
    setShippingRegion(addr.regionState);
    setPostalCode(addr.postalCode);
    onCountryChange(addr.countryCode, false);
  };

  if (!user) {
    return (
      <div className="bg-[#EFE9DF] dark:bg-[#14110E] py-24 px-6">
        <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] max-w-lg mx-auto p-8 text-center space-y-4">
          <Lock className="w-8 h-8 mx-auto text-[#8A653A] dark:text-[#DFC08A]" />
          <h1 className="font-display text-3xl text-[#16120F] dark:text-[#F7F3EC]">
            Sign In to Checkout
          </h1>
          <p className="text-sm text-[#706256] dark:text-[#A89A8A]">
            Your shopping bag is preserved. Sign in or create an account to confirm delivery and track your order.
          </p>
          <button
            type="button"
            onClick={() => onRequireAuth('Sign in or create an account to proceed with checkout.')}
            className="vintora-btn-gold px-7 py-3"
          >
            Sign In / Create Account
          </button>
        </div>
      </div>
    );
  }

  if (items.length === 0 && !confirmedOrder) {
    return (
      <div className="bg-[#EFE9DF] dark:bg-[#14110E] py-24 px-6 text-center">
        <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] max-w-md mx-auto p-8 space-y-4">
          <h1 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">Your bag is empty</h1>
          <button type="button" onClick={onBackToCart} className="vintora-btn-primary">
            Return to Cart
          </button>
        </div>
      </div>
    );
  }

  const subtotalCents = items.reduce((s, it) => s + it.priceCents * it.quantity, 0);
  const discountCents = appliedPromo ? Math.min(subtotalCents, appliedPromo.discountCents) : 0;
  const discountedSubtotal = Math.max(0, subtotalCents - discountCents);
  const shippingOpt =
    countryCfg.shippingOptions.find((o) => o.id === shippingMethod) ?? countryCfg.shippingOptions[0]!;
  const shippingCents =
    shippingOpt.freeThresholdCentsUsd !== null && discountedSubtotal >= shippingOpt.freeThresholdCentsUsd
      ? 0
      : shippingOpt.feeCentsUsd;
  const taxCents = Math.round((discountedSubtotal * countryCfg.taxRatePercent) / 100);
  const codFeeCents = paymentMethod === 'cod' ? countryCfg.codFeeCentsUsd : 0;
  const totalCents = discountedSubtotal + shippingCents + taxCents + codFeeCents;
  const recommendation = getPaymentRecommendation(countryCfg.code, totalCents);

  const selectedBank = countryCfg.banks.find((b) => b.code === selectedBankCode) ?? countryCfg.banks[0];

  const validateStep1 = () => {
    setError(null);
    if (
      shippingName.trim().length < 2 ||
      shippingPhone.trim().length < 5 ||
      shippingAddress.trim().length < 5 ||
      shippingCity.trim().length < 2
    ) {
      setError('Please complete recipient name, phone, street address, and city.');
      return false;
    }
    const re = new RegExp(countryCfg.postalPattern);
    if (!re.test(postalCode.trim())) {
      setError(`Please enter a valid ${countryCfg.postalLabel} for ${countryCfg.name} (e.g. ${countryCfg.postalPlaceholder}).`);
      return false;
    }
    return true;
  };

  const handlePlaceOrder = async () => {
    setError(null);
    if (paymentMethod === 'cod' && !codIsEligible) {
      setError(
        codEligibility?.summaryMessage ||
          'Cash on Delivery is unavailable for one or more seller shipments at your delivery address.',
      );
      return;
    }
    if (paymentMethod === 'bank_transfer' && !selectedBank) {
      setError(`Please choose a valid bank option for ${countryCfg.name}.`);
      return;
    }
    setSubmitting(true);
    try {
      const res = await authFetch('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          paymentMethod,
          shippingMethod,
          shippingName: shippingName.trim(),
          shippingPhone: shippingPhone.trim(),
          shippingAddress: shippingAddress.trim(),
          shippingCity: shippingCity.trim(),
          shippingRegion: shippingRegion.trim(),
          shippingCountry: countryCfg.name,
          shippingCountryCode: countryCfg.code,
          postalCode: postalCode.trim(),
          promoCode: appliedPromo?.code,
          displayCurrency: currency,
          selectedBankCode: paymentMethod === 'bank_transfer' ? selectedBank?.code : undefined,
          selectedBankName: paymentMethod === 'bank_transfer' ? selectedBank?.name : undefined,
          paymentReference: paymentMethod === 'bank_transfer' ? paymentReference.trim() : undefined,
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not place order.');
      const created = data.order as OrderView;
      setConfirmedOrder(created);
      onOrderCompleted(created);
      setStep(6);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete order.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmedOrder) return;
    setError(null);
    setProofMessage(null);
    try {
      const res = await authFetch(`/api/orders/${encodeURIComponent(confirmedOrder.orderNumber)}/bank-proof`, {
        method: 'POST',
        body: JSON.stringify({
          transactionReference: proofRef.trim(),
          customerNote: proofNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not record reference.');
      setProofMessage('Reference recorded. Order status remains Pending Manual Verification until admin reconciliation.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save transfer reference.');
    }
  };

  return (
    <div className="bg-[#EFE9DF] dark:bg-[#14110E] min-h-[78vh] transition-colors">
      <div className="vintora-ambient-espresso border-b border-[#C9A46B]/25">
        <div className="vintora-container py-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <VintoraLogo tone="gold" size="sm" alignLeft />
                <p className="vintora-kicker-gold">6-Step Verified Checkout</p>
              </div>
              <h1 className="mt-1 font-display text-3xl sm:text-4xl text-[#F7F3EC]">
                Secure Checkout
              </h1>
            </div>
            {step < 6 && (
              <button
                type="button"
                onClick={onBackToCart}
                className="vintora-btn-outline-light py-2 text-xs"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to Cart
              </button>
            )}
          </div>

          <div className="mt-6 grid grid-cols-3 sm:grid-cols-6 gap-2">
            {STEPS.map((label, idx) => {
              const num = idx + 1;
              const active = step === num;
              const done = step > num;
              return (
                <div
                  key={label}
                  className={`relative px-2.5 py-2 rounded-[4px] border text-[11px] flex items-center gap-1.5 transition-colors duration-250 overflow-hidden ${
                    active
                      ? 'text-[#16120F] border-[#DFC08A] font-semibold'
                      : done
                        ? 'bg-[#2C5E44]/35 text-[#D8F3E5] border-[#2C5E44]'
                        : 'bg-[#211A15] text-[#A89A8A] border-[#3D3027]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="checkoutActiveStepBg"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 bg-gradient-to-r from-[#DFC08A] to-[#C9A46B]"
                    />
                  )}
                  <span className="relative z-10 tabular-nums font-bold">{num}.</span>
                  <span className="relative z-10 truncate">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <section className="vintora-container py-10">
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="mb-6 flex items-start gap-2 p-3.5 rounded-[4px] border border-[#8E2D24]/40 bg-[#F9EFEE] dark:bg-[#2E1917] text-xs text-[#8E2D24] dark:text-[#F09A91]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </motion.div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8">
            {/* STEP 1: DELIVERY ADDRESS */}
            {step === 1 && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-5 h-5 text-[#8A653A] dark:text-[#DFC08A]" />
                    <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                      Step 1 — Delivery Address
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationModalOpen(true)}
                    className="px-3.5 py-1.5 text-xs rounded-[4px] border border-[#C9A46B] text-[#8A653A] dark:text-[#DFC08A] hover:bg-[#F4EEE3] dark:hover:bg-[#2A221B] inline-flex items-center gap-1.5"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    Use GPS / Map Pin
                  </button>
                </div>

                {savedAddresses.length > 0 && (
                  <div className="space-y-2">
                    <p className="vintora-label dark:text-[#D6CBB9]">Choose a Saved Address</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {savedAddresses.map((addr) => (
                        <button
                          key={addr.id}
                          type="button"
                          onClick={() => applySavedAddress(addr)}
                          className={`p-3.5 rounded-[4px] border text-left text-xs transition-colors ${
                            selectedAddressId === addr.id
                              ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                              : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                          }`}
                        >
                          <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">{addr.label}</p>
                          <p className="text-[#4E433A] dark:text-[#CBBFAE] mt-0.5">
                            {addr.recipientName} — {addr.streetAddress}, {addr.city}
                          </p>
                          <p className="text-[#706256] dark:text-[#A89A8A]">
                            {getCountryConfig(addr.countryCode).name} {addr.postalCode}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Destination Country</label>
                    <CountryCurrencySelector
                      countryCode={shippingCountryCode}
                      currency={currency}
                      onCountryChange={(code) => {
                        setSelectedAddressId(null);
                        setShippingCountryCode(code);
                        onCountryChange(code, false);
                      }}
                      mode="country"
                      variant="surface"
                    />
                  </div>
                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Recipient Full Name</label>
                    <input
                      value={shippingName}
                      onChange={(e) => setShippingName(e.target.value)}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    />
                  </div>
                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Phone Number</label>
                    <input
                      value={shippingPhone}
                      onChange={(e) => setShippingPhone(e.target.value)}
                      placeholder={countryCfg.phonePlaceholder}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    />
                  </div>
                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Street Address</label>
                    <input
                      value={shippingAddress}
                      onChange={(e) => setShippingAddress(e.target.value)}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    />
                  </div>
                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">City</label>
                    <input
                      value={shippingCity}
                      onChange={(e) => setShippingCity(e.target.value)}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="vintora-label dark:text-[#D6CBB9]">
                        {countryCfg.addressRegionLabel}
                      </label>
                      <input
                        value={shippingRegion}
                        onChange={(e) => setShippingRegion(e.target.value)}
                        className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                      />
                    </div>
                    <div>
                      <label className="vintora-label dark:text-[#D6CBB9]">
                        {countryCfg.postalLabel}
                      </label>
                      <input
                        value={postalCode}
                        onChange={(e) => setPostalCode(e.target.value)}
                        placeholder={countryCfg.postalPlaceholder}
                        className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      if (validateStep1()) setStep(2);
                    }}
                    className="vintora-btn-gold px-6 py-3"
                  >
                    Continue to Shipping
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: SHIPPING METHOD */}
            {step === 2 && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div className="flex items-center gap-2">
                  <Truck className="w-5 h-5 text-[#8A653A] dark:text-[#DFC08A]" />
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Step 2 — Shipping Method ({countryCfg.name})
                  </h2>
                </div>

                <div className="space-y-3">
                  {countryCfg.shippingOptions.map((opt) => {
                    const free =
                      opt.freeThresholdCentsUsd !== null &&
                      discountedSubtotal >= opt.freeThresholdCentsUsd;
                    const active = shippingMethod === opt.id;
                    return (
                      <label
                        key={opt.id}
                        className={`flex items-center justify-between gap-4 p-4 rounded-[6px] border cursor-pointer transition-colors ${
                          active
                            ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                            : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          <input
                            type="radio"
                            name="shippingMethod"
                            checked={active}
                            onChange={() => setShippingMethod(opt.id)}
                            className="mt-1 accent-[#4A1F24]"
                          />
                          <div>
                            <p className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                              {opt.label}
                            </p>
                            <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                              Estimated arrival: {opt.etaLabel}
                            </p>
                          </div>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-[#16120F] dark:text-[#F7F3EC] shrink-0">
                          {free ? 'Complimentary' : formatMoney(opt.feeCentsUsd, currency, rate)}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <div className="flex justify-between">
                  <button type="button" onClick={() => setStep(1)} className="vintora-btn-secondary">
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <button type="button" onClick={() => setStep(3)} className="vintora-btn-gold px-6 py-3">
                    Continue to Payment
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: COUNTRY-AWARE PAYMENT & BANK DIRECTORY */}
            {step === 3 && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div className="flex items-center gap-2">
                  <CreditCard className="w-5 h-5 text-[#8A653A] dark:text-[#DFC08A]" />
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Step 3 — Payment Method ({countryCfg.name})
                  </h2>
                </div>

                {/* Independent Country & Currency Transparency Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-[11px]">
                  <div className="p-2.5 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027]">
                    <p className="text-[#706256] dark:text-[#A89A8A]">Marketplace</p>
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] mt-0.5">{countryCode}</p>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027]">
                    <p className="text-[#706256] dark:text-[#A89A8A]">Delivery Country</p>
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] mt-0.5">{countryCfg.code}</p>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027]">
                    <p className="text-[#706256] dark:text-[#A89A8A]">Display Currency</p>
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] mt-0.5">{currency}</p>
                  </div>
                  <div className="p-2.5 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027]">
                    <p className="text-[#706256] dark:text-[#A89A8A]">Base Settlement</p>
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] mt-0.5">USD</p>
                  </div>
                </div>

                {/* Intelligent Recommendation */}
                <div className="p-4 rounded-[6px] bg-[#232B24] text-[#F7F3EC] border border-[#C9A46B]/40 flex items-start gap-3 text-xs">
                  <Sparkles className="w-4 h-4 text-[#DFC08A] shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-[#DFC08A]">Recommended for {countryCfg.name}</p>
                    <p className="text-[#D6D4C8] mt-0.5 leading-relaxed">{recommendation.reason}</p>
                  </div>
                </div>

                <div className="space-y-3">
                  {/* Option A: Cash on Delivery (STRICTLY seller-location & market gated) */}
                  {codIsEligible ? (
                    <label
                      className={`block p-4 rounded-[6px] border cursor-pointer transition-colors ${
                        paymentMethod === 'cod'
                          ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                          : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <input
                            type="radio"
                            name="paymentMethod"
                            checked={paymentMethod === 'cod'}
                            onChange={() => setPaymentMethod('cod')}
                            className="accent-[#4A1F24]"
                          />
                          <span className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                            Cash on Delivery (COD) — Eligible
                          </span>
                        </div>
                        <span className="text-xs text-[#706256] dark:text-[#A89A8A] tabular-nums">
                          Fee: {formatMoney(countryCfg.codFeeCentsUsd, currency, rate)}
                        </span>
                      </div>
                      <p className="text-xs text-[#4E433A] dark:text-[#CBBFAE] mt-1 pl-6">
                        {codEligibility?.summaryMessage || countryCfg.codNote}
                      </p>
                      {codEligibility && codEligibility.shipments.length > 0 && (
                        <div className="mt-3 pl-6 space-y-1.5">
                          {codEligibility.shipments.map((sh) => (
                            <div
                              key={sh.sellerId}
                              className="flex items-start gap-2 text-[11px] text-[#1F4A2C] dark:text-[#9FD1AF]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>
                                <strong>{sh.sellerName}</strong> ({sh.sellerOrigin.city},{' '}
                                {sh.sellerOrigin.countryCode}) — {sh.providerLabel}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </label>
                  ) : (
                    <div className="p-4 rounded-[6px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#F4EFE6]/70 dark:bg-[#14110E]/70 space-y-2.5 text-xs">
                      <div className="flex items-start gap-2 text-[#5B4F44] dark:text-[#CBBFAE]">
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#8A653A] dark:text-[#DFC08A]" />
                        <div>
                          <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                            Cash on Delivery Unavailable
                            {codChecking ? ' (Checking seller coverage…)' : ''}
                          </p>
                          <p className="mt-0.5 leading-relaxed">
                            {!countryCfg.codAvailable
                              ? `Cash on Delivery is unavailable for deliveries to ${countryCfg.name}.`
                              : codEligibility?.summaryMessage ||
                                'Enter a complete delivery city and postal code to verify seller-location COD eligibility.'}
                          </p>
                        </div>
                      </div>
                      {codEligibility && codEligibility.shipments.length > 0 && (
                        <div className="pl-6 space-y-1.5 border-t border-[#DCD2C2]/70 dark:border-[#3D3027] pt-2">
                          {codEligibility.shipments.map((sh) => (
                            <div
                              key={sh.sellerId}
                              className={`flex items-start gap-2 text-[11px] ${
                                sh.eligible
                                  ? 'text-[#1F4A2C] dark:text-[#9FD1AF]'
                                  : 'text-[#8E2D24] dark:text-[#F0A39A]'
                              }`}
                            >
                              {sh.eligible ? (
                                <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              ) : (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              )}
                              <span>
                                <strong>{sh.sellerName}</strong> ({sh.sellerOrigin.city || 'Origin pending'},{' '}
                                {sh.sellerOrigin.countryCode}): {sh.message}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Option B1: Country-Specific Bank Transfer Directory */}
                  {countryCfg.bankTransferSupported && (
                    <div
                      className={`p-4 rounded-[6px] border transition-colors ${
                        paymentMethod === 'bank_transfer'
                          ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                          : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                      }`}
                    >
                      <label className="flex items-start gap-2.5 cursor-pointer">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'bank_transfer'}
                          onChange={() => setPaymentMethod('bank_transfer')}
                          className="mt-1 accent-[#4A1F24]"
                        />
                        <div className="flex-1">
                          <span className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC] flex items-center gap-1.5">
                            <Building2 className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                            Bank Transfer ({countryCfg.name} Banks)
                          </span>
                          <p className="text-xs text-[#4E433A] dark:text-[#CBBFAE] mt-0.5">
                            {countryCfg.bankTransferNote}
                          </p>
                        </div>
                      </label>

                      {paymentMethod === 'bank_transfer' && (
                        <div className="mt-4 pl-0 sm:pl-6 space-y-3">
                          <label className="vintora-label dark:text-[#D6CBB9]">
                            Select Your Bank ({countryCfg.name})
                          </label>
                          <div
                            className="grid grid-cols-1 sm:grid-cols-2 gap-2"
                            role="radiogroup"
                            aria-label={`Select bank in ${countryCfg.name}`}
                          >
                            {countryCfg.banks.map((bank) => {
                              const active = selectedBankCode === bank.code;
                              return (
                                <button
                                  key={bank.code}
                                  type="button"
                                  role="radio"
                                  aria-checked={active}
                                  onClick={() => setSelectedBankCode(bank.code)}
                                  className={`p-2.5 rounded-[5px] border text-left flex items-center gap-2.5 transition-colors ${
                                    active
                                      ? 'border-[#C9A46B] bg-[#FCFBF8] dark:bg-[#1E1813] ring-1 ring-[#C9A46B]/50'
                                      : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8]/80 dark:bg-[#14110E] hover:border-[#C9A46B]/70'
                                  }`}
                                >
                                  <BankLogo
                                    institutionId={bank.institutionId}
                                    countryCode={countryCfg.code}
                                    code={bank.code}
                                    labelFallback={bank.name}
                                    size="sm"
                                  />
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC] leading-snug truncate">
                                      {bank.name}
                                    </span>
                                    <span className="block text-[10px] text-[#706256] dark:text-[#A89A8A] truncate">
                                      {bank.rail}
                                    </span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                          {selectedBank && (
                            <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                              {selectedBank.note}. We never ask for your banking password or PIN.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Option B2: Online Card / PayPal (honest pending disclosure) */}
                  {countryCfg.onlineProviders.map((prov) => (
                    <label
                      key={prov.id}
                      className={`block p-4 rounded-[6px] border cursor-pointer transition-colors ${
                        paymentMethod === prov.id
                          ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                          : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === prov.id}
                          onChange={() => setPaymentMethod(prov.id)}
                          className="accent-[#4A1F24]"
                        />
                        <span className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                          {prov.label}
                        </span>
                      </div>
                      <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1 pl-6">
                        {prov.note}
                      </p>
                    </label>
                  ))}

                  {/* Option C: Express Wallets — Google Pay & Apple Pay */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label
                      className={`block p-4 rounded-[6px] border cursor-pointer transition-colors ${
                        paymentMethod === 'google_pay'
                          ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                          : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'google_pay'}
                          onChange={() => setPaymentMethod('google_pay')}
                          className="accent-[#4A1F24]"
                        />
                        <Smartphone className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                        <span className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                          Google Pay
                        </span>
                      </div>
                      <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-1 pl-6">
                        Official Web &amp; Android tokenized checkout (requires merchant ID &amp; live PSP).
                      </p>
                    </label>

                    <label
                      className={`block p-4 rounded-[6px] border cursor-pointer transition-colors ${
                        paymentMethod === 'apple_pay'
                          ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                          : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="paymentMethod"
                          checked={paymentMethod === 'apple_pay'}
                          onChange={() => setPaymentMethod('apple_pay')}
                          className="accent-[#4A1F24]"
                        />
                        <Smartphone className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                        <span className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                          Apple Pay
                        </span>
                      </div>
                      <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-1 pl-6">
                        Safari, iPhone &amp; iPad PassKit (requires domain verification &amp; live PSP).
                      </p>
                    </label>
                  </div>

                  {/* Option D: Cryptocurrency (strictly jurisdiction-gated) */}
                  <div
                    className={`p-4 rounded-[6px] border transition-colors ${
                      paymentMethod === 'crypto'
                        ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#261E18]'
                        : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E]'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 cursor-pointer">
                      <input
                        type="radio"
                        name="paymentMethod"
                        disabled={!getCryptoEligibilityForCountry(countryCfg.code).allowed}
                        checked={paymentMethod === 'crypto'}
                        onChange={() => setPaymentMethod('crypto')}
                        className="mt-1 accent-[#4A1F24]"
                      />
                      <div className="flex-1">
                        <span className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC] flex items-center gap-1.5">
                          <Coins className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                          Cryptocurrency (BTC, ETH, USDC, USDT, LTC, SOL)
                        </span>
                        <p className="text-xs text-[#4E433A] dark:text-[#CBBFAE] mt-0.5">
                          {getCryptoEligibilityForCountry(countryCfg.code).allowed
                            ? 'Non-custodial processor checkout with distinct network protection and live USD conversion rates.'
                            : getCryptoEligibilityForCountry(countryCfg.code).reason}
                        </p>
                      </div>
                    </label>

                    {paymentMethod === 'crypto' && (
                      <div className="mt-4">
                        <CryptoCheckoutPanel
                          countryCode={countryCfg.code}
                          amountUsdCents={totalCents}
                          mode="preview"
                        />
                      </div>
                    )}
                  </div>

                  {(paymentMethod === 'google_pay' || paymentMethod === 'apple_pay') && (
                    <ExpressWalletButtons
                      walletType={paymentMethod}
                      countryCode={countryCfg.code}
                      currency={currency}
                      amountUsdCents={totalCents}
                    />
                  )}
                </div>

                {/* Searchable Global Digital Banking & Payment Directory */}
                <div className="pt-5 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-3">
                  <div>
                    <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                      Explore {countryCfg.name} Banks, Digital Banks &amp; Wallets
                    </h3>
                    <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                      Search or filter every payment option — clearly showing whether each provider is live, manual reconciliation, or awaiting merchant credentials.
                    </p>
                  </div>
                  <PaymentDirectoryExplorer
                    countryCode={countryCfg.code}
                    currency={currency}
                    mode="checkout"
                    selectedMethod={paymentMethod}
                    selectedBankCode={selectedBankCode}
                    onSelectCheckoutOption={({ method, bankCode }) => {
                      setPaymentMethod(method);
                      if (bankCode) setSelectedBankCode(bankCode);
                    }}
                  />
                </div>

                <div className="flex justify-between">
                  <button type="button" onClick={() => setStep(2)} className="vintora-btn-secondary">
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <button type="button" onClick={() => setStep(4)} className="vintora-btn-gold px-6 py-3">
                    Review Order
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: ORDER REVIEW */}
            {step === 4 && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#8A653A] dark:text-[#DFC08A]" />
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Step 4 — Review Your Order
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="p-4 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-1">
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">Deliver To</p>
                    <p>{shippingName}</p>
                    <p>{shippingAddress}</p>
                    <p>
                      {shippingCity}
                      {shippingRegion ? `, ${shippingRegion}` : ''} {postalCode}
                    </p>
                    <p>{countryCfg.name} · {shippingPhone}</p>
                  </div>
                  <div className="p-4 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-1">
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">Shipping & Payment</p>
                    <p>{shippingOpt.label} ({shippingOpt.etaLabel})</p>
                    <p>
                      Method:{' '}
                      <strong>
                        {paymentMethod === 'cod'
                          ? 'Cash on Delivery'
                          : paymentMethod === 'bank_transfer'
                            ? `Bank Transfer (${selectedBank?.name})`
                            : paymentMethod === 'google_pay'
                              ? 'Google Pay (Server-Verified Token)'
                              : paymentMethod === 'apple_pay'
                                ? 'Apple Pay (Merchant Validation + Server Token)'
                                : paymentMethod === 'crypto'
                                  ? 'Cryptocurrency (Non-Custodial Processor)'
                                  : paymentMethod === 'stripe_pending'
                                    ? 'Card via Stripe (Awaiting live keys)'
                                    : 'PayPal (Awaiting live credentials)'}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E] border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px]">
                  {items.map((it) => (
                    <div key={it.id} className="p-3.5 flex justify-between gap-3 text-xs bg-[#FCFBF8] dark:bg-[#14110E]">
                      <span className="text-[#16120F] dark:text-[#F7F3EC]">
                        {it.title} ({it.variantLabel}) × {it.quantity}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatMoney(it.priceCents * it.quantity, currency, rate)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="flex justify-between">
                  <button type="button" onClick={() => setStep(3)} className="vintora-btn-secondary">
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <button type="button" onClick={() => setStep(5)} className="vintora-btn-gold px-6 py-3">
                    Proceed to Settlement
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* STEP 5: PAYMENT PROCESSING / BANK TRANSFER REFERENCE */}
            {step === 5 && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                  Step 5 — {paymentMethod === 'cod' ? 'Confirm Cash on Delivery' : 'Payment Settlement Details'}
                </h2>

                {paymentMethod === 'cod' && (
                  <p className="text-sm text-[#4E433A] dark:text-[#CBBFAE] leading-relaxed">
                    Clicking Confirm Order immediately reserves inventory and confirms your shipment for Cash on Delivery in <strong>{countryCfg.name}</strong>.
                  </p>
                )}

                {paymentMethod === 'bank_transfer' && selectedBank && (
                  <div className="space-y-4">
                    <div className="p-4 rounded-[6px] bg-[#EDE4D4] dark:bg-[#261E18] border border-[#C9A46B]/45 text-xs space-y-2">
                      <div className="flex items-center gap-2.5">
                        <BankLogo
                          institutionId={selectedBank.institutionId}
                          countryCode={countryCfg.code}
                          code={selectedBank.code}
                          labelFallback={selectedBank.name}
                          size="sm"
                        />
                        <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                          Selected Bank: {selectedBank.name} ({selectedBank.rail})
                        </p>
                      </div>
                      <p className="text-[#4E433A] dark:text-[#D6CBB9]">
                        Verified merchant IBAN / account numbers will be displayed here once connected by the platform administrator. Entering a reference below records your order as <strong>Pending Manual Verification</strong> — it is never marked paid automatically.
                      </p>
                    </div>
                    <div>
                      <label className="vintora-label dark:text-[#D6CBB9]">
                        Transfer Reference / Receipt ID (Optional — can submit later)
                      </label>
                      <input
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="e.g. IBFT-2027-994821"
                        className="vintora-input max-w-md dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                      />
                      <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-1">
                        Screenshots or reference numbers alone are never accepted as proof of payment — orders remain pending until reconciled against a verified business bank statement.
                      </p>
                    </div>
                  </div>
                )}

                {(paymentMethod === 'stripe_pending' || paymentMethod === 'paypal_pending') && (
                  <div className="p-4 rounded-[6px] bg-[#EDE4D4] dark:bg-[#261E18] border border-[#C9A46B]/45 text-xs text-[#3C3026] dark:text-[#E7DCCA] leading-relaxed">
                    Live online processor credentials ({paymentMethod === 'stripe_pending' ? 'Stripe' : 'PayPal'}) are not yet attached in this environment. Placing this order records it honestly as <strong>Awaiting Payment Provider</strong> without charging any card.
                  </div>
                )}

                {(paymentMethod === 'google_pay' || paymentMethod === 'apple_pay') && (
                  <ExpressWalletButtons
                    walletType={paymentMethod}
                    countryCode={countryCfg.code}
                    currency={currency}
                    amountUsdCents={totalCents}
                  />
                )}

                {paymentMethod === 'crypto' && (
                  <CryptoCheckoutPanel
                    countryCode={countryCfg.code}
                    amountUsdCents={totalCents}
                    mode="preview"
                  />
                )}

                <div className="flex justify-between pt-2">
                  <button type="button" onClick={() => setStep(4)} className="vintora-btn-secondary">
                    <ArrowLeft className="w-4 h-4" />
                    Back
                  </button>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handlePlaceOrder}
                    className="vintora-btn-gold px-7 py-3"
                  >
                    {submitting ? 'Confirming Order...' : 'Confirm & Place Order'}
                  </button>
                </div>
              </div>
            )}

            {/* STEP 6: ORDER CONFIRMATION */}
            {step === 6 && confirmedOrder && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-9 h-9 text-[#2C5E44] shrink-0" />
                  <div>
                    <p className="text-xs text-[#706256] dark:text-[#A89A8A]">Order Reference</p>
                    <h2 className="font-display text-3xl text-[#16120F] dark:text-[#F7F3EC] font-mono-tabular">
                      {confirmedOrder.orderNumber}
                    </h2>
                  </div>
                </div>

                <div className="p-4 rounded-[6px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div>
                    <p className="text-[#706256] dark:text-[#A89A8A]">Order Status</p>
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
                      {formatOrderStatus(confirmedOrder.status)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#706256] dark:text-[#A89A8A]">Payment Status</p>
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
                      {formatPaymentStatus(confirmedOrder.paymentStatus)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#706256] dark:text-[#A89A8A]">Destination</p>
                    <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
                      {confirmedOrder.shippingCity}, {confirmedOrder.shippingCountry}
                    </p>
                  </div>
                  <div>
                    <p className="text-[#706256] dark:text-[#A89A8A]">Settlement Total</p>
                    <p className="font-semibold tabular-nums text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
                      {formatMoney(confirmedOrder.totalCents, currency, rate)}
                    </p>
                  </div>
                </div>

                {confirmedOrder.paymentMethod === 'bank_transfer' && (
                  <form
                    onSubmit={handleSubmitProof}
                    className="p-5 rounded-[6px] border border-[#C9A46B]/45 bg-[#EDE4D4]/70 dark:bg-[#261E18] space-y-3"
                  >
                    <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                      Submit Bank Transfer Reference
                    </h3>
                    <div className="flex items-center gap-2.5 text-xs text-[#4E433A] dark:text-[#CBBFAE]">
                      {confirmedOrder.selectedBankCode && (
                        <BankLogo
                          countryCode={confirmedOrder.shippingCountry}
                          code={confirmedOrder.selectedBankCode}
                          labelFallback={confirmedOrder.selectedBankName ?? confirmedOrder.selectedBankCode}
                          size="xs"
                        />
                      )}
                      <p>
                        Selected Bank: <strong>{confirmedOrder.selectedBankName}</strong>. Submitting a reference keeps your order in <strong>Pending Manual Verification</strong> until reconciled by an administrator.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        minLength={4}
                        value={proofRef}
                        onChange={(e) => setProofRef(e.target.value)}
                        placeholder="Transaction Reference ID"
                        className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                      />
                      <input
                        value={proofNote}
                        onChange={(e) => setProofNote(e.target.value)}
                        placeholder="Optional sender note"
                        className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                      />
                    </div>
                    <button type="submit" className="vintora-btn-primary py-2 text-xs">
                      Submit Reference for Review
                    </button>
                    {proofMessage && (
                      <p className="text-xs text-[#2C5E44] dark:text-[#8FD1AE]">{proofMessage}</p>
                    )}
                  </form>
                )}

                {(confirmedOrder.paymentMethod === 'google_pay' || confirmedOrder.paymentMethod === 'apple_pay') && (
                  <ExpressWalletButtons
                    walletType={confirmedOrder.paymentMethod}
                    countryCode={confirmedOrder.shippingCountryCode}
                    currency={currency}
                    amountUsdCents={confirmedOrder.totalCents}
                    orderNumber={confirmedOrder.orderNumber}
                    onPaymentVerified={() => {
                      setConfirmedOrder((prev) =>
                        prev ? { ...prev, paymentStatus: 'paid', status: 'processing' } : prev,
                      );
                    }}
                  />
                )}

                {confirmedOrder.paymentMethod === 'crypto' && (
                  <CryptoCheckoutPanel
                    countryCode={confirmedOrder.shippingCountryCode}
                    amountUsdCents={confirmedOrder.totalCents}
                    orderNumber={confirmedOrder.orderNumber}
                    mode="settlement"
                    onPaymentConfirmed={() => {
                      setConfirmedOrder((prev) =>
                        prev ? { ...prev, paymentStatus: 'paid', status: 'processing' } : prev,
                      );
                    }}
                  />
                )}

                <div className="flex flex-wrap gap-3">
                  <button type="button" onClick={onViewOrders} className="vintora-btn-primary">
                    View Order History
                  </button>
                  <button type="button" onClick={onBackToCart} className="vintora-btn-secondary">
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Sticky Order Totals Sidebar */}
          {step < 6 && (
            <aside className="lg:col-span-4">
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-4">
                <h3 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">
                  Summary ({currency})
                </h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[#706256] dark:text-[#A89A8A]">Subtotal</span>
                    <span className="tabular-nums font-medium">{formatMoney(subtotalCents, currency, rate)}</span>
                  </div>
                  {discountCents > 0 && (
                    <div className="flex justify-between text-[#2C5E44] dark:text-[#8FD1AE]">
                      <span>Promo ({appliedPromo?.code})</span>
                      <span className="tabular-nums">−{formatMoney(discountCents, currency, rate)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-[#706256] dark:text-[#A89A8A]">Shipping ({shippingOpt.id})</span>
                    <span className="tabular-nums">
                      {shippingCents === 0 ? 'Complimentary' : formatMoney(shippingCents, currency, rate)}
                    </span>
                  </div>
                  {taxCents > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#706256] dark:text-[#A89A8A]">
                        Tax / VAT ({countryCfg.taxRatePercent}%)
                      </span>
                      <span className="tabular-nums">{formatMoney(taxCents, currency, rate)}</span>
                    </div>
                  )}
                  {codFeeCents > 0 && (
                    <div className="flex justify-between">
                      <span className="text-[#706256] dark:text-[#A89A8A]">COD Handling Fee</span>
                      <span className="tabular-nums">{formatMoney(codFeeCents, currency, rate)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC] pt-3 border-t border-[#DCD2C2] dark:border-[#3D3027]">
                    <span>Total</span>
                    <span className="tabular-nums">{formatMoney(totalCents, currency, rate)}</span>
                  </div>
                  <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                    Settled against base USD total: ${(totalCents / 100).toFixed(2)} USD.
                  </p>
                </div>
              </div>
            </aside>
          )}
        </div>
      </section>
      <LocationPickerModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        serviceType="marketplace"
        countryCode={shippingCountryCode}
        isSignedIn={Boolean(user)}
        defaultRecipientName={shippingName}
        defaultPhone={shippingPhone}
        title="Marketplace Delivery Location"
        onConfirm={(draft) => {
          setShippingCountryCode(draft.countryCode);
          if (draft.recipientName) setShippingName(draft.recipientName);
          if (draft.phone) setShippingPhone(draft.phone);
          setShippingAddress(
            [draft.streetAddress, draft.apartment, draft.buildingFloor, draft.area].filter(Boolean).join(', '),
          );
          setShippingCity(draft.city);
          setShippingRegion(draft.regionState);
          if (draft.postalCode) setPostalCode(draft.postalCode);
          onCountryChange(draft.countryCode, false);
          setLocationModalOpen(false);
        }}
      />
    </div>
  );
}
