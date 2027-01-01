import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Clock,
  GitCompareArrows,
  Info,
  Leaf,
  MapPin,
  Minus,
  Package,
  Plus,
  Search,
  ShieldCheck,
  ShoppingBasket,
  Trash2,
  X,
} from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { AtelierReveal, VINTORA_EASE } from './MotionPrimitives.tsx';
import type {
  CurrencyCode,
  FreshFulfillmentType,
  FreshItemView,
  FreshOrderView,
  FreshStoreView,
} from '../types.ts';
import { formatMoney } from '../lib/currency.ts';
import { apiFetch, safeReadJson } from '../lib/apiClient.ts';
import { VintoraWordmark } from './VintoraLogo.tsx';
import { getCountryConfig } from '../lib/commerceConfig.ts';
import { authFetch } from '../lib/firebase.ts';
import {
  MAX_GROCERY_WEIGHT_GRAMS,
  computeWeightPriceCents,
  formatGramsLabel,
  parseWeightLabelToGrams,
  validateGroceryWeightGrams,
} from '../lib/locationUtils.ts';
import {
  LocationPickerModal,
  readGuestDeliveryAddress,
} from './LocationPickerModal.tsx';
import type { DeliveryLocationDraft, ServiceabilityResult } from '../types.ts';
import {
  FRESH_APPLIANCES_IMG,
  FRESH_BANNER_IMG,
  FRESH_COOKWARE_IMG,
  FRESH_PANTRY_IMG,
  resolveSuperAppImage,
} from '../lib/superAppMedia.ts';

interface FreshViewProps {
  countryCode: string;
  currency: CurrencyCode;
  rateFromUsd: number;
  isSignedIn?: boolean;
  onRequireAuth?: (msg: string) => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

interface FreshBagLine {
  key: string;
  item: FreshItemView;
  weightLabel: string;
  requestedGrams?: number;
  unitPriceUsdCents: number;
  quantity: number;
}

const FULFILLMENT_META: Record<
  FreshFulfillmentType,
  { label: string; feeUsdCents: number; note: string; allowSub: boolean }
> = {
  fresh_grocery: {
    label: 'Fresh Cold-Chain Groceries',
    feeUsdCents: 350,
    note: 'Insulated chilled slot · report issues within 6 hours',
    allowSub: true,
  },
  packaged_pantry: {
    label: 'Packaged Pantry & Staples',
    feeUsdCents: 450,
    note: 'Sealed ambient parcel · 7-day unopened return',
    allowSub: true,
  },
  household: {
    label: 'Cookware, Tools & Household',
    feeUsdCents: 650,
    note: 'Protective boxed dispatch · 14-day unused return',
    allowSub: false,
  },
  appliance: {
    label: 'Kitchen Appliances & Tech',
    feeUsdCents: 1800,
    note: 'Scheduled padded freight · warranty certificate included',
    allowSub: false,
  },
  furniture: {
    label: 'Kitchen Furniture & Dining',
    feeUsdCents: 2900,
    note: 'Scheduled room-of-choice freight · 30-day return window',
    allowSub: false,
  },
};

const DELIVERY_SLOTS = [
  'Today, 17:00 – 19:00',
  'Tomorrow, 09:00 – 12:00',
  'Tomorrow, 14:00 – 17:00',
  'Tomorrow, 18:00 – 21:00',
  'Next Weekend Slot',
];

const DEPT_FALLBACK_LIST = [
  { slug: 'all', label: 'All Departments', group: 'All' },
  { slug: 'produce', label: 'Fresh Produce', group: 'Groceries' },
  { slug: 'meat_seafood', label: 'Meat, Seafood & Poultry', group: 'Groceries' },
  { slug: 'dairy_bakery', label: 'Dairy, Bakery & Breakfast', group: 'Groceries' },
  { slug: 'pantry', label: 'Food & Pantry Staples', group: 'Groceries' },
  { slug: 'beverages', label: 'Beverages, Tea & Coffee', group: 'Groceries' },
  { slug: 'baby_personal', label: 'Baby & Personal Care', group: 'Household' },
  { slug: 'cleaning', label: 'Household & Cleaning', group: 'Household' },
  { slug: 'appliances_major', label: 'Major Appliances', group: 'Appliances' },
  { slug: 'appliances_small', label: 'Small Appliances', group: 'Appliances' },
  { slug: 'appliances_cooking', label: 'Cooking Appliances', group: 'Appliances' },
  { slug: 'tools', label: 'Kitchen Tools & Knives', group: 'Kitchen' },
  { slug: 'cookware', label: 'Cookware & Tableware', group: 'Kitchen' },
  { slug: 'storage', label: 'Storage & Organization', group: 'Kitchen' },
  { slug: 'furniture', label: 'Kitchen Furniture & Dining', group: 'Home' },
  { slug: 'smart_kitchen', label: 'Smart Kitchen Tech', group: 'Appliances' },
];

const RECENT_GROCERY_SEARCHES_KEY = 'vintora_grocery_recent_searches_v1';

interface BrandCard {
  brand: string;
  displayName: string;
  itemCount: number;
  inStockCount: number;
  thumbnailUrl: string;
  categories: string[];
  departments: string[];
  isPreview: boolean;
  minPriceUsdCents: number;
}

interface SearchSuggestion {
  id: number;
  name: string;
  brand: string;
  category: string;
  priceUsdCents: number;
  imageUrl: string;
  inStock: boolean;
}

export function FreshView({
  countryCode,
  currency,
  rateFromUsd,
  isSignedIn = false,
  onRequireAuth,
  onBack,
  onOpenSettings,
}: FreshViewProps) {
  const country = getCountryConfig(countryCode);
  const [tab, setTab] = useState<'shop' | 'orders'>('shop');
  const [stores, setStores] = useState<FreshStoreView[]>([]);
  const [items, setItems] = useState<FreshItemView[]>([]);
  const [departments, setDepartments] = useState(DEPT_FALLBACK_LIST);
  const [brands, setBrands] = useState<string[]>([]);
  const [brandCards, setBrandCards] = useState<BrandCard[]>([]);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [searchFocused, setSearchFocused] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(RECENT_GROCERY_SEARCHES_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string').slice(0, 6) : [];
    } catch {
      return [];
    }
  });
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [activeDept, setActiveDept] = useState('all');
  const [fulfillmentFilter, setFulfillmentFilter] = useState('all');
  const [brandFilter, setBrandFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [minPriceUsd, setMinPriceUsd] = useState('');
  const [maxPriceUsd, setMaxPriceUsd] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState('featured');

  // Interactive per-item weight choice & custom weight entry (g / kg / lb / oz)
  const [selectedWeights, setSelectedWeights] = useState<Record<number, string>>({});
  const [customGramsByItem, setCustomGramsByItem] = useState<Record<number, string>>({});
  const [customUnitByItem, setCustomUnitByItem] = useState<Record<number, 'g' | 'kg' | 'lb' | 'oz'>>({});

  // Detail & Compare modals
  const [detailItem, setDetailItem] = useState<FreshItemView | null>(null);
  const [detailImageIdx, setDetailImageIdx] = useState(0);
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  // Dedicated Grocery Bag (kept separate from main marketplace checkout)
  const [bag, setBag] = useState<FreshBagLine[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [checkoutGroup, setCheckoutGroup] = useState<FreshFulfillmentType | null>(null);
  const [deliveryMode, setDeliveryMode] = useState<'delivery' | 'pickup'>('delivery');
  const [scheduledSlot, setScheduledSlot] = useState(DELIVERY_SLOTS[0]!);
  const [subscriptionCadence, setSubscriptionCadence] = useState<'one_time' | 'weekly' | 'biweekly' | 'monthly'>('one_time');
  const [recipientName, setRecipientName] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [city, setCity] = useState('');
  const [landmark, setLandmark] = useState('');
  const [notes, setNotes] = useState('');
  const [deliveryDraft, setDeliveryDraft] = useState<DeliveryLocationDraft | null>(() => readGuestDeliveryAddress());
  const [serviceCheck, setServiceCheck] = useState<ServiceabilityResult | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bank_pending'>('cod');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // My Grocery Orders
  const [orders, setOrders] = useState<FreshOrderView[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3500);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      country: countryCode,
      department: activeDept,
      fulfillmentType: fulfillmentFilter,
      sort: sortBy,
    });
    if (brandFilter) params.set('brand', brandFilter);
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    if (inStockOnly) params.set('inStock', 'true');
    const minNum = Number.parseFloat(minPriceUsd);
    if (Number.isFinite(minNum) && minNum > 0) params.set('minPrice', String(Math.round(minNum * 100)));
    const maxNum = Number.parseFloat(maxPriceUsd);
    if (Number.isFinite(maxNum) && maxNum > 0) params.set('maxPrice', String(Math.round(maxNum * 100)));

    try {
      const res = await apiFetch(`/api/fresh?${params.toString()}`);
      if (!res.ok) throw new Error('Unable to load regional grocery & kitchen catalog.');
      const data = await res.json();
      setStores(Array.isArray(data.stores) ? data.stores : []);
      setItems(Array.isArray(data.items) ? data.items : []);
      if (Array.isArray(data.departments) && data.departments.length > 0) setDepartments(data.departments);
      if (Array.isArray(data.brands)) setBrands(data.brands);
      if (Array.isArray(data.brandCards)) setBrandCards(data.brandCards);
      setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
      setNotice(data.notice ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load groceries.');
    } finally {
      setLoading(false);
    }
  }, [countryCode, activeDept, fulfillmentFilter, brandFilter, searchQuery, minPriceUsd, maxPriceUsd, inStockOnly, sortBy]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadCatalog();
    }, 150);
    return () => clearTimeout(timer);
  }, [loadCatalog]);

  // Clear country-specific brand filter when switching countries
  useEffect(() => {
    setBrandFilter('');
    setSuggestions([]);
  }, [countryCode]);

  // Live location-based delivery check against selected country's grocery store
  useEffect(() => {
    if (!deliveryDraft || deliveryDraft.latitude == null || deliveryDraft.longitude == null) {
      setServiceCheck(null);
      return;
    }
    let cancelled = false;
    apiFetch('/api/location/check-serviceability', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        serviceType: 'grocery',
        countryCode,
        latitude: deliveryDraft.latitude,
        longitude: deliveryDraft.longitude,
      }),
    })
      .then((r) => (r.ok ? safeReadJson<ServiceabilityResult>(r) : null))
      .then((d) => {
        if (!cancelled && d) setServiceCheck(d);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [countryCode, deliveryDraft]);

  const recordRecentSearch = (term: string) => {
    const cleaned = term.trim();
    if (cleaned.length < 2) return;
    setRecentSearches((prev) => {
      const next = [cleaned, ...prev.filter((t) => t.toLowerCase() !== cleaned.toLowerCase())].slice(0, 6);
      try {
        window.localStorage.setItem(RECENT_GROCERY_SEARCHES_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(RECENT_GROCERY_SEARCHES_KEY);
    } catch {
      // ignore
    }
  };

  const loadOrders = useCallback(async () => {
    if (!isSignedIn) return;
    setLoadingOrders(true);
    try {
      const res = await authFetch('/api/fresh/orders/mine');
      if (res.ok) {
        const data = await res.json();
        setOrders(Array.isArray(data.orders) ? data.orders : []);
      }
    } finally {
      setLoadingOrders(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (tab === 'orders' && isSignedIn) {
      void loadOrders();
    }
  }, [tab, isSignedIn, loadOrders]);

  const getItemDisplayUnit = (item: FreshItemView): {
    label: string;
    priceUsdCents: number;
    requestedGrams?: number;
    weightError?: string;
  } => {
    const rawCustom = (customGramsByItem[item.id] ?? '').trim();
    if (item.unitType === 'weight' && item.allowCustomWeight && rawCustom) {
      const unit = customUnitByItem[item.id] ?? 'g';
      const parsedVal = Number.parseFloat(rawCustom);
      const grams =
        unit === 'kg'
          ? parsedVal * 1000
          : unit === 'lb'
            ? parsedVal * 453.59237
            : unit === 'oz'
              ? parsedVal * 28.349523
              : parsedVal;
      const check = validateGroceryWeightGrams(grams);
      if (!check.ok) {
        return {
          label: `${rawCustom} ${unit}`,
          priceUsdCents: item.priceUsdCents,
          weightError: check.error,
        };
      }
      return {
        label: formatGramsLabel(check.grams),
        requestedGrams: check.grams,
        priceUsdCents: computeWeightPriceCents(
          item.priceUsdCents,
          item.baseUnitLabel || item.unitLabel,
          check.grams,
        ),
      };
    }

    if (item.weightOptions && item.weightOptions.length > 0) {
      const chosenLabel = selectedWeights[item.id] ?? item.weightOptions[0]!.label;
      const opt = item.weightOptions.find((w) => w.label === chosenLabel) ?? item.weightOptions[0]!;
      const grams = item.unitType === 'weight' ? parseWeightLabelToGrams(opt.label) : null;
      return {
        label: opt.label,
        requestedGrams: grams ?? undefined,
        priceUsdCents:
          item.unitType === 'weight' && grams
            ? computeWeightPriceCents(item.priceUsdCents, item.baseUnitLabel || item.unitLabel, grams)
            : Math.max(10, Math.round(item.priceUsdCents * opt.multiplier)),
      };
    }
    return { label: item.unitLabel, priceUsdCents: item.priceUsdCents };
  };

  const addToBag = (item: FreshItemView) => {
    if (!item.inStock) return;
    const { label, priceUsdCents, requestedGrams, weightError } = getItemDisplayUnit(item);
    if (weightError) {
      flashToast(weightError);
      return;
    }
    if (requestedGrams && requestedGrams > MAX_GROCERY_WEIGHT_GRAMS) {
      flashToast('Maximum 100 kg per weight-based product per order.');
      return;
    }
    const key = `${item.id}::${label}`;
    setBag((prev) => {
      const existing = prev.find((l) => l.key === key);
      if (existing) {
        if (existing.requestedGrams && existing.requestedGrams * (existing.quantity + 1) > MAX_GROCERY_WEIGHT_GRAMS) {
          flashToast(`Maximum 100 kg allowed per order for ${item.name}.`);
          return prev;
        }
        return prev.map((l) =>
          l.key === key ? { ...l, quantity: Math.min(item.stockQty, l.quantity + 1) } : l,
        );
      }
      return [
        ...prev,
        { key, item, weightLabel: label, requestedGrams, unitPriceUsdCents: priceUsdCents, quantity: 1 },
      ];
    });
    flashToast(`Added ${item.name} (${label}) to Grocery Bag`);
  };

  const updateBagQty = (key: string, delta: number) => {
    setBag((prev) =>
      prev
        .map((l) => (l.key === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    );
  };

  const bagGroups = useMemo(() => {
    const map = new Map<FreshFulfillmentType, FreshBagLine[]>();
    for (const line of bag) {
      const list = map.get(line.item.fulfillmentType) ?? [];
      list.push(line);
      map.set(line.item.fulfillmentType, list);
    }
    return Array.from(map.entries());
  }, [bag]);

  const bagCount = bag.reduce((sum, l) => sum + l.quantity, 0);

  const toggleCompare = (id: number) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        flashToast('Compare up to 3 items side by side.');
        return prev;
      }
      return [...prev, id];
    });
  };

  const compareItems = useMemo(
    () => items.filter((i) => compareIds.includes(i.id)),
    [items, compareIds],
  );

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutGroup) return;
    if (!isSignedIn) {
      onRequireAuth?.('Sign in or create an account to place your Vintora Grocery order.');
      return;
    }
    if (deliveryMode === 'delivery' && serviceCheck && !serviceCheck.serviceable) {
      flashToast('This pin is outside the delivery zone. Switch to Store Pickup or choose another location.');
      return;
    }
    const groupLines = bag.filter((l) => l.item.fulfillmentType === checkoutGroup);
    if (groupLines.length === 0) return;

    setSubmittingOrder(true);
    try {
      const res = await authFetch('/api/fresh/orders', {
        method: 'POST',
        body: JSON.stringify({
          countryCode,
          fulfillmentType: checkoutGroup,
          deliveryMode,
          scheduledSlot,
          subscriptionCadence: FULFILLMENT_META[checkoutGroup].allowSub ? subscriptionCadence : 'one_time',
          recipientName,
          phone,
          address: deliveryMode === 'delivery' ? address : '',
          city,
          landmark: deliveryMode === 'delivery' ? landmark : '',
          latitude: deliveryMode === 'delivery' ? deliveryDraft?.latitude ?? null : null,
          longitude: deliveryMode === 'delivery' ? deliveryDraft?.longitude ?? null : null,
          isGpsVerified: deliveryMode === 'delivery' ? Boolean(deliveryDraft?.isGpsVerified) : false,
          notes,
          paymentMethod,
          items: groupLines.map((l) => ({
            freshItemId: l.item.id,
            weightLabel: l.weightLabel,
            requestedGrams: l.requestedGrams,
            quantity: l.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not place order.');

      setBag((prev) => prev.filter((l) => l.item.fulfillmentType !== checkoutGroup));
      setCheckoutGroup(null);
      setBagOpen(false);
      setTab('orders');
      flashToast(`Order ${data.order.orderNumber} recorded (preview fulfillment).`);
      void loadOrders();
      void loadCatalog();
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Order failed.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    try {
      const res = await authFetch(`/api/fresh/orders/${orderId}/cancel`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not cancel order.');
      flashToast('Order cancelled and stock restored.');
      void loadOrders();
      void loadCatalog();
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Cancellation failed.');
    }
  };

  const activeGroupLines = checkoutGroup
    ? bag.filter((l) => l.item.fulfillmentType === checkoutGroup)
    : [];
  const activeGroupSubtotal = activeGroupLines.reduce(
    (sum, l) => sum + l.unitPriceUsdCents * l.quantity,
    0,
  );
  const activeGroupFee =
    checkoutGroup && deliveryMode === 'delivery' ? FULFILLMENT_META[checkoutGroup].feeUsdCents : 0;

  return (
    <div className="vintora-surface-parchment min-h-[78vh] pb-16">
      {/* Toast notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#1B1612] text-[#F7F3EC] border border-[#C9A46B]/40 px-5 py-3 rounded-[6px] shadow-2xl text-xs font-medium max-w-[92vw]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rich Olive Editorial Banner */}
      <section className="vintora-ambient-olive border-b border-[#C9A46B]/25 text-[#F7F3EC]">
        <div className="vintora-container py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <button
              type="button"
              onClick={onBack}
              className="vintora-link-underline text-xs text-[#DFC08A] hover:text-white"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Marketplace
            </button>
            <p className="vintora-kicker-gold inline-flex items-center gap-1.5">
              <Leaf className="w-3.5 h-3.5" />
              <VintoraWordmark /> Grocery · {country.name}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl leading-[1.08] text-[#F7F3EC]">
              Groceries, Kitchen Appliances &amp; Home Essentials
            </h1>
            <p className="text-sm text-[#D6D4C8] max-w-xl leading-relaxed">
              Shop 13 curated departments—from farm produce and custom-weight meats (up to 100 kg) to heirloom cookware, smart kitchen tech, and regional appliances—priced in {currency}.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onOpenSettings}
                className="vintora-btn-outline-light py-2 text-xs"
              >
                Country: {country.code} · {currency}
              </button>
              <button
                type="button"
                onClick={() => setBagOpen(true)}
                className="vintora-btn-gold py-2 text-xs"
              >
                <ShoppingBasket className="w-3.5 h-3.5" /> Grocery Bag ({bagCount})
              </button>
              {compareIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowCompare(true)}
                  className="vintora-btn-outline-light py-2 text-xs"
                >
                  <GitCompareArrows className="w-3.5 h-3.5" /> Compare ({compareIds.length}/3)
                </button>
              )}
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="overflow-hidden rounded-[6px] border border-[#C9A46B]/30 shadow-xl aspect-[4/3]">
              <EditorialImage src={FRESH_BANNER_IMG} alt="Seasonal produce and artisan bread" priority className="w-full h-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-[6px] border border-[#C9A46B]/30 shadow-xl aspect-[4/3]">
              <EditorialImage src={FRESH_APPLIANCES_IMG} alt="Built-in matte dark stainless refrigerator in walnut cabinetry" priority className="w-full h-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-[6px] border border-[#C9A46B]/30 shadow-xl aspect-[4/3]">
              <EditorialImage src={FRESH_PANTRY_IMG} alt="Apothecary pantry jars and olive oil" className="w-full h-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-[6px] border border-[#C9A46B]/30 shadow-xl aspect-[4/3]">
              <EditorialImage src={FRESH_COOKWARE_IMG} alt="Enameled Dutch oven and stoneware tableware" className="w-full h-full object-cover" />
            </div>
          </div>
        </div>
      </section>

      <div className="vintora-container py-8 space-y-6">
        {/* Honest Preview Notice */}
        <div className="rounded-[6px] border border-[#C9B696] dark:border-[#4C3E2F] bg-[#EFE6D6] dark:bg-[#241E18] p-4 flex items-start gap-3">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#2E4630] dark:text-[#DFC08A]" />
          <p className="text-xs leading-relaxed text-[#4E3F34] dark:text-[#D8CBB8]">
            <strong>Preview / Onboarding Catalog:</strong>{' '}
            {notice ||
              'Seeded listings demonstrate full department workflows, weight pricing, warranties, and fulfillment separation. Live grocer dispatch and manufacturer warranty registration require regional partner onboarding.'}
          </p>
        </div>

        {/* View switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#DACCB5] dark:border-[#3A3127] pb-3">
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setTab('shop')}
              className={`text-sm font-medium pb-2 border-b-2 transition-colors ${
                tab === 'shop'
                  ? 'border-[#2E4630] text-[#16120F] dark:text-[#F7F3EC] dark:border-[#DFC08A]'
                  : 'border-transparent text-[#5F5247] hover:text-[#16120F] dark:text-[#B9A896] dark:hover:text-[#F7F3EC]'
              }`}
            >
              Browse Catalog ({items.length})
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isSignedIn) {
                  onRequireAuth?.('Sign in to view your Vintora Grocery order history.');
                  return;
                }
                setTab('orders');
              }}
              className={`text-sm font-medium pb-2 border-b-2 transition-colors ${
                tab === 'orders'
                  ? 'border-[#2E4630] text-[#16120F] dark:text-[#F7F3EC] dark:border-[#DFC08A]'
                  : 'border-transparent text-[#5F5247] hover:text-[#16120F] dark:text-[#B9A896] dark:hover:text-[#F7F3EC]'
              }`}
            >
              My Grocery Orders
            </button>
          </div>

          {stores[0] && (
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#5C4C40] dark:text-[#C5B7A6]">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#2E4630]" />
                {stores[0].name} · {stores[0].city}
              </span>
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-[#8A653A]" />
                {stores[0].deliveryWindow}
              </span>
            </div>
          )}
        </div>

        {tab === 'shop' ? (
          <>
            {/* Location-Based Grocery Delivery Availability Bar */}
            <div className="vintora-surface px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-l-4 border-l-[#2E4630]">
              <div className="flex items-start gap-2.5 min-w-0">
                <MapPin className="w-4 h-4 mt-0.5 text-[#2E4630] dark:text-[#DFC08A] shrink-0" />
                <div className="min-w-0 text-xs">
                  {deliveryDraft ? (
                    <>
                      <p className="font-medium text-[#16120F] dark:text-[#F7F3EC] truncate">
                        Delivering to: {deliveryDraft.city || deliveryDraft.area || deliveryDraft.streetAddress}
                        {deliveryDraft.landmark ? ` · ${deliveryDraft.landmark}` : ''}
                      </p>
                      {serviceCheck ? (
                        <p
                          className={`text-[11px] mt-0.5 ${
                            serviceCheck.serviceable
                              ? 'text-[#2E4630] dark:text-[#8FD1AE]'
                              : 'text-[#9E2B2B] dark:text-[#F19A92]'
                          }`}
                        >
                          {serviceCheck.reason}
                        </p>
                      ) : (
                        <p className="text-[11px] text-[#706256] dark:text-[#B5A796]">
                          Checking local grocery coverage for {country.name}...
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="font-medium text-[#16120F] dark:text-[#F7F3EC]">
                        Confirm your delivery pin for exact store availability in {country.name}
                      </p>
                      <p className="text-[11px] text-[#706256] dark:text-[#B5A796]">
                        Country selection adapts brands &amp; currency; exact delivery zone &amp; fees depend on your address.
                      </p>
                    </>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#2E4630] dark:border-[#C9A46B] text-xs font-medium text-[#2E4630] dark:text-[#DFC08A] hover:bg-[#2E4630] hover:text-[#F7F3EC] dark:hover:bg-[#C9A46B] dark:hover:text-[#16120F] transition-colors"
              >
                <MapPin className="w-3.5 h-3.5" />
                {deliveryDraft ? 'Change Location' : 'Set Delivery Location'}
              </button>
            </div>

            {/* Department Scrollable Rail */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 -mx-1 px-1">
              {departments.map((dept) => {
                const active = activeDept === dept.slug;
                return (
                  <button
                    key={dept.slug}
                    type="button"
                    onClick={() => setActiveDept(dept.slug)}
                    className={`shrink-0 px-3.5 py-2 rounded-[6px] text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[#2E4630] text-[#F7F3EC] border-[#2E4630]'
                        : 'bg-[#FCFBF8] dark:bg-[#1E1915] text-[#4E3F34] dark:text-[#D8CBB8] border-[#DACCB5] dark:border-[#3D3329] hover:border-[#8A653A]'
                    }`}
                  >
                    {dept.label}
                  </button>
                );
              })}
            </div>

            {/* Country-Specific Brand Discovery Strip */}
            {brandCards.length > 0 && !searchQuery && (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] font-semibold text-[#8A653A] dark:text-[#DFC08A]">
                      Local &amp; Regional Brand Discovery · {country.name}
                    </p>
                    <h2 className="font-display text-lg sm:text-xl text-[#16120F] dark:text-[#F7F3EC]">
                      Featured Brands in {country.name}
                    </h2>
                  </div>
                  {brandFilter && (
                    <button
                      type="button"
                      onClick={() => setBrandFilter('')}
                      className="text-xs font-medium text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                    >
                      Show All Brands
                    </button>
                  )}
                </div>
                <div className="flex items-stretch gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                  {brandCards.slice(0, 14).map((bc) => {
                    const selected = brandFilter.toLowerCase() === bc.brand.toLowerCase();
                    return (
                      <button
                        key={bc.brand}
                        type="button"
                        onClick={() => {
                          setBrandFilter(selected ? '' : bc.brand);
                          setActiveDept('all');
                        }}
                        className={`shrink-0 w-44 rounded-[6px] border overflow-hidden text-left transition-all flex flex-col ${
                          selected
                            ? 'border-[#2E4630] ring-2 ring-[#2E4630]/30 bg-[#EEF4EE] dark:bg-[#243126] dark:border-[#DFC08A]'
                            : 'border-[#DACCB5] dark:border-[#3D3329] bg-[#FCFBF8] dark:bg-[#1E1915] hover:border-[#8A653A]'
                        }`}
                      >
                        <div className="h-24 w-full overflow-hidden bg-[#EAE2D5]">
                          <EditorialImage
                            src={resolveSuperAppImage(bc.thumbnailUrl, 'fresh')}
                            alt={bc.displayName}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
                          <div>
                            <p className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC] line-clamp-1">
                              {bc.displayName}
                            </p>
                            <p className="text-[10px] text-[#706256] dark:text-[#B5A796] line-clamp-1">
                              {bc.categories.join(', ')}
                            </p>
                          </div>
                          <div className="flex items-center justify-between text-[10px] pt-0.5">
                            <span className="text-[#2E4630] dark:text-[#DFC08A] font-medium">
                              {bc.itemCount} {bc.itemCount === 1 ? 'item' : 'items'}
                            </span>
                            <span className="text-[#8A653A] dark:text-[#A89A8A]">
                              {bc.isPreview ? 'Preview' : 'Verified'}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Search & Filters */}
            <div className="vintora-surface p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
                <div className="relative lg:col-span-4">
                  <Search className="w-4 h-4 text-[#7D6C5D] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={searchQuery}
                    onFocus={() => setSearchFocused(true)}
                    onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && searchQuery.trim()) {
                        recordRecentSearch(searchQuery);
                        setSearchFocused(false);
                      }
                    }}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search groceries, brands and essentials..."
                    className="w-full pl-9 pr-8 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329] text-[#16120F] dark:text-[#F7F3EC] focus:outline-none focus:border-[#2E4630]"
                    aria-label="Search groceries, brands and essentials"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7D6C5D] hover:text-[#16120F] dark:hover:text-white"
                      aria-label="Clear grocery search"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {/* Instant Search Suggestions & Recent Searches Popover */}
                  {searchFocused && (suggestions.length > 0 || recentSearches.length > 0) && (
                    <div className="absolute left-0 right-0 top-full mt-1.5 z-40 rounded-[6px] border border-[#D4C5AE] dark:border-[#3D3329] bg-[#FCFBF8] dark:bg-[#1C1713] shadow-2xl overflow-hidden text-xs">
                      {searchQuery.trim() && suggestions.length > 0 && (
                        <div className="p-2 space-y-1">
                          <p className="px-2 py-0.5 text-[10px] uppercase tracking-wider font-semibold text-[#706256] dark:text-[#A89A8A]">
                            Matching Products &amp; Brands
                          </p>
                          {suggestions.map((sug) => (
                            <button
                              key={sug.id}
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => {
                                const hit = items.find((i) => i.id === sug.id);
                                recordRecentSearch(sug.name);
                                setSearchFocused(false);
                                if (hit) setDetailItem(hit);
                                else setSearchQuery(sug.name);
                              }}
                              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-[4px] hover:bg-[#EFE6D6] dark:hover:bg-[#2A221B] text-left"
                            >
                              <img
                                src={resolveSuperAppImage(sug.imageUrl, 'fresh')}
                                alt={sug.name}
                                loading="lazy"
                                referrerPolicy="no-referrer"
                                onError={(e) => {
                                  const img = e.currentTarget;
                                  img.onerror = null;
                                  img.style.visibility = 'hidden';
                                }}
                                className="w-9 h-9 rounded-[3px] object-cover shrink-0 bg-[#EAE2D5]"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="font-medium text-[#16120F] dark:text-[#F7F3EC] truncate">
                                  {sug.name}
                                </p>
                                <p className="text-[10px] text-[#706256] dark:text-[#B5A796] truncate">
                                  {sug.brand} · {sug.category}
                                </p>
                              </div>
                              <span className="text-[11px] font-semibold text-[#2E4630] dark:text-[#DFC08A] shrink-0 tabular-nums">
                                {formatMoney(sug.priceUsdCents, currency, rateFromUsd)}
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                      {!searchQuery.trim() && recentSearches.length > 0 && (
                        <div className="p-2 space-y-1">
                          <div className="flex items-center justify-between px-2 py-0.5">
                            <span className="text-[10px] uppercase tracking-wider font-semibold text-[#706256] dark:text-[#A89A8A]">
                              Recent Searches
                            </span>
                            <button
                              type="button"
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={clearRecentSearches}
                              className="text-[10px] text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                            >
                              Clear
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5 px-2 pb-1">
                            {recentSearches.map((term) => (
                              <button
                                key={term}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setSearchQuery(term);
                                  setSearchFocused(false);
                                }}
                                className="px-2.5 py-1 rounded-[4px] border border-[#D4C5AE] dark:border-[#3D3329] bg-white dark:bg-[#241D17] text-[11px] text-[#4E3F34] dark:text-[#D8CBB8] hover:border-[#8A653A]"
                              >
                                {term}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <select
                  aria-label="Filter by fulfillment workflow"
                  value={fulfillmentFilter}
                  onChange={(e) => setFulfillmentFilter(e.target.value)}
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329] text-[#16120F] dark:text-[#F7F3EC]"
                >
                  <option value="all">All Workflows</option>
                  <option value="fresh_grocery">Fresh Cold-Chain</option>
                  <option value="packaged_pantry">Packaged Pantry</option>
                  <option value="household">Household &amp; Personal</option>
                  <option value="appliance">Appliances &amp; Tech</option>
                  <option value="furniture">Furniture &amp; Dining</option>
                </select>
                <select
                  aria-label="Filter by brand"
                  value={brandFilter}
                  onChange={(e) => setBrandFilter(e.target.value)}
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329] text-[#16120F] dark:text-[#F7F3EC]"
                >
                  <option value="">All Brands ({brands.length})</option>
                  {brands.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                </select>
                <select
                  aria-label="Sort items"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="lg:col-span-2 px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329] text-[#16120F] dark:text-[#F7F3EC]"
                >
                  <option value="featured">Sort: Featured</option>
                  <option value="relevance">Sort: Relevance</option>
                  <option value="popular">Sort: Popularity</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="name_asc">Name: A to Z</option>
                </select>
                <label className="lg:col-span-2 flex items-center gap-2 text-xs text-[#4E3F34] dark:text-[#D8CBB8] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={inStockOnly}
                    onChange={(e) => setInStockOnly(e.target.checked)}
                    className="accent-[#2E4630]"
                  />
                  In stock only
                </label>
              </div>

              {/* Price Filter & Quick Reset */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#EAE1D3] dark:border-[#2F251E] text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] text-[#706256] dark:text-[#A89A8A]">Price range (USD base):</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Min $"
                    value={minPriceUsd}
                    onChange={(e) => setMinPriceUsd(e.target.value)}
                    className="w-20 px-2.5 py-1 text-xs rounded-[4px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329] text-[#16120F] dark:text-[#F7F3EC]"
                  />
                  <span className="text-[#706256]">–</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Max $"
                    value={maxPriceUsd}
                    onChange={(e) => setMaxPriceUsd(e.target.value)}
                    className="w-20 px-2.5 py-1 text-xs rounded-[4px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329] text-[#16120F] dark:text-[#F7F3EC]"
                  />
                </div>
                <span className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                  Display: <strong className="text-[#16120F] dark:text-[#F7F3EC]">{currency}</strong> · Settlement: <strong className="text-[#16120F] dark:text-[#F7F3EC]">USD</strong>
                </span>
              </div>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => (
                  <div key={i} className="h-80 rounded-[6px] vintora-shimmer" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-[6px] border border-[#9E4545]/40 bg-[#FDF3F2] p-6 text-sm text-[#7A2727]">
                {error}
              </div>
            ) : items.length === 0 ? (
              <div className="vintora-surface p-12 text-center space-y-3">
                <ShoppingBasket className="w-9 h-9 mx-auto text-[#8A653A]" />
                <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                  No Matching Grocery Listings
                </h2>
                <p className="max-w-md mx-auto text-sm text-[#5C4C40] dark:text-[#C2B3A1]">
                  {stores.length === 0
                    ? `Local Grocery preview catalogs are currently seeded for Pakistan (PK), India (IN), United States (US), United Kingdom (GB), and UAE (AE). Switch country in the header selector to browse regional grocery brands.`
                    : 'No products matched your current search and filters. Try broadening your price range or clearing filters.'}
                </p>
                {activeDept !== 'all' || searchQuery || brandFilter || fulfillmentFilter !== 'all' || minPriceUsd || maxPriceUsd ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveDept('all');
                      setFulfillmentFilter('all');
                      setBrandFilter('');
                      setSearchQuery('');
                      setMinPriceUsd('');
                      setMaxPriceUsd('');
                      setInStockOnly(false);
                    }}
                    className="vintora-btn-secondary py-2 text-xs"
                  >
                    Reset Filters
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {items.map((item, idx) => {
                  const displayUnit = getItemDisplayUnit(item);
                  const isCompared = compareIds.includes(item.id);
                  const meta = FULFILLMENT_META[item.fulfillmentType];
                  return (
                    <AtelierReveal
                      key={item.id}
                      as="article"
                      delay={Math.min(idx * 0.03, 0.25)}
                      className="vintora-surface overflow-hidden flex flex-col justify-between group"
                    >
                      <div>
                        <button
                          type="button"
                          onClick={() => setDetailItem(item)}
                          className="block w-full aspect-[4/3] overflow-hidden bg-[#EAE2D5] text-left relative"
                        >
                          <EditorialImage
                            src={resolveSuperAppImage(
                              item.imageUrl,
                              item.fulfillmentType === 'appliance' ? 'appliance' : 'fresh',
                            )}
                            alt={item.name}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </button>
                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-medium text-[#2E4630] dark:text-[#A9C7A3] truncate">
                              {item.category}
                              {item.isOrganic ? ' · Organic' : ''}
                            </span>
                            <span className="text-[#7D6C5D] shrink-0">
                              {item.inStock ? `${item.stockQty} left` : 'Out of stock'}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDetailItem(item)}
                            className="text-left block w-full"
                          >
                            <h3 className="font-display text-base leading-snug text-[#16120F] dark:text-[#F7F3EC] hover:text-[#2E4630] transition-colors">
                              {item.name}
                            </h3>
                          </button>
                          <p className="text-[11px] text-[#6A584A] dark:text-[#B9A896] line-clamp-2">
                            {item.brand ? `${item.brand}` : ''}
                            {item.modelNumber ? ` · ${item.modelNumber}` : ''}
                            {item.freshnessNote ? ` · ${item.freshnessNote}` : ''}
                          </p>
                          <p className="text-[10px] text-[#7D6239] dark:text-[#DFC08A]">
                            {meta.label}
                          </p>

                          {/* Weight / pack selector for produce, meats, grains */}
                          {item.weightOptions.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {item.weightOptions.slice(0, 6).map((w) => {
                                const selected = !(customGramsByItem[item.id] ?? '').trim() && displayUnit.label === w.label;
                                return (
                                  <button
                                    key={w.label}
                                    type="button"
                                    onClick={() => {
                                      setCustomGramsByItem((prev) => ({ ...prev, [item.id]: '' }));
                                      setSelectedWeights((prev) => ({ ...prev, [item.id]: w.label }));
                                    }}
                                    className={`px-2 py-1 text-[10px] rounded-[4px] border transition-colors ${
                                      selected
                                        ? 'bg-[#2E4630] text-[#F7F3EC] border-[#2E4630]'
                                        : 'border-[#D4C5AE] text-[#4E3F34] dark:text-[#D8CBB8] hover:border-[#2E4630]'
                                    }`}
                                  >
                                    {w.label}
                                  </button>
                                );
                              })}
                              {item.allowCustomWeight && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDetailImageIdx(0);
                                    setDetailItem(item);
                                  }}
                                  className="px-2 py-1 text-[10px] rounded-[4px] border border-dashed border-[#8A653A] text-[#8A653A] dark:text-[#DFC08A]"
                                >
                                  Custom (max 100 kg)
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="p-4 pt-3 border-t border-[#ECE3D4] dark:border-[#342B23] space-y-3">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-xs text-[#706256] dark:text-[#B2A290]">
                            per {displayUnit.label}
                          </span>
                          <span className="font-semibold text-base tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                            {formatMoney(displayUnit.priceUsdCents, currency, rateFromUsd)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={!item.inStock}
                            onClick={() => addToBag(item)}
                            className="flex-1 vintora-btn-primary py-2 text-xs"
                          >
                            <Plus className="w-3.5 h-3.5" /> Add to Bag
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleCompare(item.id)}
                            aria-label={`Compare ${item.name}`}
                            title="Compare up to 3 items"
                            className={`px-2.5 py-2 rounded-[6px] border text-xs transition-colors ${
                              isCompared
                                ? 'border-[#2E4630] bg-[#2E4630]/10 text-[#2E4630] dark:text-[#DFC08A]'
                                : 'border-[#D4C5AE] text-[#5C4C40] dark:text-[#C5B7A6] hover:border-[#8A653A]'
                            }`}
                          >
                            <GitCompareArrows className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </AtelierReveal>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          /* My Fresh Orders Tab */
          <div className="space-y-4">
            {loadingOrders ? (
              <div className="h-44 rounded-[6px] vintora-shimmer" />
            ) : orders.length === 0 ? (
              <div className="vintora-surface p-10 text-center space-y-3">
                <Package className="w-8 h-8 mx-auto text-[#8A653A]" />
                <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                  No Grocery Orders Yet
                </h2>
                <p className="text-xs text-[#6A584A] dark:text-[#C2B3A1]">
                  Add groceries, cookware, or kitchen appliances to your Grocery Bag to place a separate fulfillment order.
                </p>
              </div>
            ) : (
              orders.map((order) => (
                <article key={order.id} className="vintora-surface p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E7DDD0] dark:border-[#342B23] pb-3">
                    <div>
                      <p className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                        {order.orderNumber} · {FULFILLMENT_META[order.fulfillmentType]?.label ?? order.fulfillmentType}
                      </p>
                      <p className="text-xs text-[#6A584A] dark:text-[#B9A896]">
                        {order.deliveryMode === 'pickup' ? 'Pickup' : 'Delivery'} · Slot: {order.scheduledSlot} · Cadence: {order.subscriptionCadence.replace('_', ' ')}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-sm tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                        {formatMoney(order.totalCents, currency, rateFromUsd)}
                      </p>
                      <p className="text-[11px] uppercase tracking-wider text-[#2E4630] dark:text-[#DFC08A]">
                        {order.status.replace(/_/g, ' ')} {order.isDemoOrder ? '· Preview' : ''}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    {order.items.map((line) => (
                      <div key={line.id} className="flex items-center justify-between text-xs text-[#4E3F34] dark:text-[#D8CBB8]">
                        <span>{line.quantity}× {line.itemName} ({line.weightLabel})</span>
                        <span className="tabular-nums">{formatMoney(line.lineTotalCents, currency, rateFromUsd)}</span>
                      </div>
                    ))}
                  </div>
                  {order.status !== 'cancelled' && order.status !== 'delivered' && order.status !== 'out_for_delivery' && (
                    <div className="pt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() => void handleCancelOrder(order.id)}
                        className="text-xs font-medium text-[#8C2D2D] dark:text-[#F09A91] hover:underline"
                      >
                        Cancel Order &amp; Restore Stock
                      </button>
                    </div>
                  )}
                </article>
              ))
            )}
          </div>
        )}
      </div>

      {/* Product Specs / Warranty Modal */}
      <AnimatePresence>
        {detailItem && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            onClick={() => setDetailItem(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              transition={{ ease: VINTORA_EASE, duration: 0.2 }}
              onClick={(e) => e.stopPropagation()}
              className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium text-[#2E4630] dark:text-[#DFC08A]">
                    {detailItem.category} · {FULFILLMENT_META[detailItem.fulfillmentType].label}
                  </p>
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC] mt-1">
                    {detailItem.name}
                  </h2>
                </div>
                <button type="button" onClick={() => setDetailItem(null)} className="p-1.5 text-[#5F5247] dark:text-[#D6CBB9] hover:text-[#16120F] dark:hover:text-[#F7F3EC] transition-colors">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="space-y-2">
                <div className="aspect-[16/9] rounded-[6px] overflow-hidden bg-[#EAE2D5]">
                  <EditorialImage
                    src={resolveSuperAppImage(
                      (detailItem.images && detailItem.images[detailImageIdx]) || detailItem.imageUrl,
                      detailItem.fulfillmentType === 'appliance' ? 'appliance' : 'fresh',
                    )}
                    alt={detailItem.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                {detailItem.images && detailItem.images.length > 1 && (
                  <div className="flex gap-2">
                    {detailItem.images.map((imgUrl, idx) => (
                      <button
                        key={imgUrl}
                        type="button"
                        onClick={() => setDetailImageIdx(idx)}
                        className={`w-16 h-12 rounded-[4px] overflow-hidden border-2 ${
                          detailImageIdx === idx ? 'border-[#2E4630]' : 'border-transparent opacity-70'
                        }`}
                      >
                        <EditorialImage src={resolveSuperAppImage(imgUrl)} alt={`${detailItem.name} view ${idx + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <p className="text-sm text-[#4E3F34] dark:text-[#D8CBB8] leading-relaxed">
                {detailItem.brand ? <strong className="mr-1.5">{detailItem.brand}</strong> : null}
                {detailItem.modelNumber ? <span className="text-xs text-[#5F5247] dark:text-[#B5A796] mr-1.5">Model {detailItem.modelNumber} ·</span> : null}
                {detailItem.freshnessNote}
              </p>

              {/* Smart Weight & Custom Unit Selector */}
              {detailItem.unitType === 'weight' && detailItem.allowCustomWeight && (
                <div className="rounded-[6px] border border-[#DACCB5] dark:border-[#3D3329] bg-[#F6F1E8] dark:bg-[#221C16] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2E4630] dark:text-[#DFC08A]">
                      Smart Weight Picker (Max 100 kg)
                    </h3>
                    <span className="text-[11px] text-[#5F5247] dark:text-[#B5A796]">1000 g = 1 kg</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {detailItem.weightOptions.map((w) => {
                      const active = !(customGramsByItem[detailItem.id] ?? '').trim() && getItemDisplayUnit(detailItem).label === w.label;
                      return (
                        <button
                          key={w.label}
                          type="button"
                          onClick={() => {
                            setCustomGramsByItem((prev) => ({ ...prev, [detailItem.id]: '' }));
                            setSelectedWeights((prev) => ({ ...prev, [detailItem.id]: w.label }));
                          }}
                          className={`px-2.5 py-1 text-xs rounded-[4px] border ${
                            active
                              ? 'bg-[#2E4630] text-[#F7F3EC] border-[#2E4630]'
                              : 'border-[#C9B696] bg-white dark:bg-[#16120F] text-[#4E3F34] dark:text-[#D8CBB8]'
                          }`}
                        >
                          {w.label}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <input
                      type="number"
                      min="0"
                      step={customUnitByItem[detailItem.id] === 'kg' ? '0.1' : '50'}
                      value={customGramsByItem[detailItem.id] ?? ''}
                      onChange={(e) => setCustomGramsByItem((prev) => ({ ...prev, [detailItem.id]: e.target.value }))}
                      placeholder={customUnitByItem[detailItem.id] === 'kg' ? 'e.g. 2.5' : 'e.g. 750'}
                      className="w-36 px-3 py-1.5 text-xs rounded-[4px] border border-[#C9B696] dark:border-[#4A3B30] bg-white dark:bg-[#16120F] text-[#16120F] dark:text-[#F7F3EC] placeholder:text-[#5F5247] dark:placeholder:text-[#A89A8A]"
                    />
                    <select
                      value={customUnitByItem[detailItem.id] ?? 'g'}
                      onChange={(e) =>
                        setCustomUnitByItem((prev) => ({
                          ...prev,
                          [detailItem.id]: e.target.value as 'g' | 'kg' | 'lb' | 'oz',
                        }))
                      }
                      className="px-2.5 py-1.5 text-xs rounded-[4px] border border-[#C9B696] bg-white dark:bg-[#16120F] text-[#16120F] dark:text-[#F7F3EC]"
                    >
                      <option value="g">grams (g)</option>
                      <option value="kg">kilograms (kg)</option>
                      <option value="lb">pounds (lb)</option>
                      <option value="oz">ounces (oz)</option>
                    </select>
                    {getItemDisplayUnit(detailItem).requestedGrams != null && (
                      <span className="text-[11px] text-[#2E4630] dark:text-[#DFC08A]">
                        = {formatGramsLabel(getItemDisplayUnit(detailItem).requestedGrams!)} ({(getItemDisplayUnit(detailItem).requestedGrams! / 1000).toFixed(2).replace(/\.?0+$/, '')} kg)
                      </span>
                    )}
                  </div>
                  {getItemDisplayUnit(detailItem).weightError && (
                    <p className="text-[11px] text-[#9E2B2B] dark:text-[#F09A91]">{getItemDisplayUnit(detailItem).weightError}</p>
                  )}
                </div>
              )}

              {Object.keys(detailItem.specs).length > 0 && (
                <div className="border-t border-[#E3D8C6] dark:border-[#342B23] pt-4">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[#5F5247] dark:text-[#D6CBB9] mb-2">Specifications</h3>
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
                    {Object.entries(detailItem.specs).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2 border-b border-[#EFE7D8] dark:border-[#2B231C] py-1">
                        <dt className="text-[#5F5247] dark:text-[#B5A796]">{k}</dt>
                        <dd className="font-medium text-[#16120F] dark:text-[#F7F3EC] text-right">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#4E3F34] dark:text-[#D8CBB8]">
                {detailItem.warrantyLabel && (
                  <div className="p-3 rounded-[6px] bg-[#EFE6D6] dark:bg-[#241E18] flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#2E4630] shrink-0 mt-0.5" />
                    <span><strong>Warranty:</strong> {detailItem.warrantyLabel}</span>
                  </div>
                )}
                {detailItem.returnPolicy && (
                  <div className="p-3 rounded-[6px] bg-[#EFE6D6] dark:bg-[#241E18] flex items-start gap-2">
                    <Info className="w-4 h-4 text-[#8A653A] shrink-0 mt-0.5" />
                    <span><strong>Returns:</strong> {detailItem.returnPolicy}</span>
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-[#E3D8C6] dark:border-[#342B23]">
                <span className="font-semibold text-xl tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                  {formatMoney(getItemDisplayUnit(detailItem).priceUsdCents, currency, rateFromUsd)}
                  <span className="text-xs font-normal text-[#5F5247] dark:text-[#B5A796]"> / {getItemDisplayUnit(detailItem).label}</span>
                </span>
                <button
                  type="button"
                  disabled={!detailItem.inStock || Boolean(getItemDisplayUnit(detailItem).weightError)}
                  onClick={() => {
                    addToBag(detailItem);
                    setDetailItem(null);
                  }}
                  className="vintora-btn-primary text-xs"
                >
                  <Plus className="w-4 h-4" /> Add to Grocery Bag
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Side-by-Side Comparison Modal */}
      <AnimatePresence>
        {showCompare && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
            onClick={() => setShowCompare(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 18 }}
              onClick={(e) => e.stopPropagation()}
              className="vintora-surface max-w-4xl w-full max-h-[88vh] overflow-auto p-6 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                  Side-by-Side Comparison
                </h2>
                <button type="button" onClick={() => setShowCompare(false)} className="p-1.5">
                  <X className="w-5 h-5" />
                </button>
              </div>
              {compareItems.length === 0 ? (
                <p className="text-sm text-[#6A584A]">Select up to 3 items to compare specs, prices, and warranties.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-[#DACCB5]">
                        <th className="text-left py-2 pr-4 text-[#706256]">Attribute</th>
                        {compareItems.map((it) => (
                          <th key={it.id} className="text-left py-2 px-3 min-w-[180px] font-display text-sm text-[#16120F] dark:text-[#F7F3EC]">
                            <div className="flex items-center justify-between gap-2">
                              <span>{it.name}</span>
                              <button type="button" onClick={() => toggleCompare(it.id)} className="text-[#8C2D2D]">
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECE3D4]">
                      <tr>
                        <td className="py-2 pr-4 font-medium text-[#706256]">Price</td>
                        {compareItems.map((it) => (
                          <td key={it.id} className="py-2 px-3 tabular-nums font-semibold">
                            {formatMoney(it.priceUsdCents, currency, rateFromUsd)} / {it.unitLabel}
                          </td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-4 font-medium text-[#706256]">Fulfillment</td>
                        {compareItems.map((it) => (
                          <td key={it.id} className="py-2 px-3">{FULFILLMENT_META[it.fulfillmentType].label}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-4 font-medium text-[#706256]">Brand</td>
                        {compareItems.map((it) => (
                          <td key={it.id} className="py-2 px-3">{it.brand || '—'}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-4 font-medium text-[#706256]">Warranty</td>
                        {compareItems.map((it) => (
                          <td key={it.id} className="py-2 px-3">{it.warrantyLabel || 'Standard freshness policy'}</td>
                        ))}
                      </tr>
                      <tr>
                        <td className="py-2 pr-4 font-medium text-[#706256]">Return Policy</td>
                        {compareItems.map((it) => (
                          <td key={it.id} className="py-2 px-3">{it.returnPolicy || '—'}</td>
                        ))}
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Fulfillment-Separated Fresh Bag & Checkout Drawer */}
      <AnimatePresence>
        {bagOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/55 flex justify-end"
            onClick={() => setBagOpen(false)}
          >
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ ease: VINTORA_EASE, duration: 0.28 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#FCFBF8] dark:bg-[#191512] h-full overflow-y-auto shadow-2xl flex flex-col"
            >
              <div className="p-5 border-b border-[#E3D8C6] dark:border-[#342B23] flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">
                    {checkoutGroup ? `Checkout: ${FULFILLMENT_META[checkoutGroup].label}` : 'Grocery & Kitchen Bag'}
                  </h2>
                  <p className="text-[11px] text-[#706256]">
                    Items are grouped by fulfillment workflow for accurate handling.
                  </p>
                </div>
                <button type="button" onClick={() => setBagOpen(false)} className="p-1.5">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-5 flex-1 space-y-5">
                {checkoutGroup ? (
                  <form onSubmit={handleCheckoutSubmit} className="space-y-4">
                    <button
                      type="button"
                      onClick={() => setCheckoutGroup(null)}
                      className="text-xs text-[#2E4630] dark:text-[#DFC08A] hover:underline inline-flex items-center gap-1"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to bag groups
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      {(['delivery', 'pickup'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setDeliveryMode(m)}
                          className={`py-2 text-xs font-medium rounded-[6px] border ${
                            deliveryMode === m
                              ? 'bg-[#2E4630] text-[#F7F3EC] border-[#2E4630]'
                              : 'border-[#D4C5AE] text-[#4E3F34] dark:text-[#D8CBB8]'
                          }`}
                        >
                          {m === 'delivery' ? 'Scheduled Delivery' : 'Store Pickup (Free)'}
                        </button>
                      ))}
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-medium text-[#4E3F34] dark:text-[#D8CBB8]">Delivery / Pickup Slot</label>
                      <select
                        value={scheduledSlot}
                        onChange={(e) => setScheduledSlot(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                      >
                        {DELIVERY_SLOTS.map((s) => (
                          <option key={s} value={s}>{s}</option>
                        ))}
                      </select>
                    </div>

                    {FULFILLMENT_META[checkoutGroup].allowSub && (
                      <div className="space-y-2">
                        <label className="block text-xs font-medium text-[#4E3F34] dark:text-[#D8CBB8]">Repeat Frequency</label>
                        <select
                          value={subscriptionCadence}
                          onChange={(e) => setSubscriptionCadence(e.target.value as 'one_time' | 'weekly' | 'biweekly' | 'monthly')}
                          className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                        >
                          <option value="one_time">One-Time Order</option>
                          <option value="weekly">Weekly Essential Refill (Preview)</option>
                          <option value="biweekly">Bi-Weekly Refill (Preview)</option>
                          <option value="monthly">Monthly Pantry Box (Preview)</option>
                        </select>
                      </div>
                    )}

                    <input
                      required
                      value={recipientName}
                      onChange={(e) => setRecipientName(e.target.value)}
                      placeholder="Full recipient name"
                      className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                    />
                    <input
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone number"
                      className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                    />
                    {deliveryMode === 'delivery' && (
                      <div className="space-y-2 rounded-[6px] border border-[#DACCB5] dark:border-[#3D3329] bg-[#F7F2E9] dark:bg-[#221C16] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#2E4630] dark:text-[#DFC08A] inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5" /> GPS Delivery Pin
                          </span>
                          <button
                            type="button"
                            onClick={() => setLocationModalOpen(true)}
                            className="text-[11px] font-medium text-[#8A653A] dark:text-[#DFC08A] underline"
                          >
                            {deliveryDraft?.isGpsVerified ? 'Change Pin' : 'Use GPS / Map'}
                          </button>
                        </div>
                        {serviceCheck && (
                          <p className={`text-[11px] ${serviceCheck.serviceable ? 'text-emerald-800 dark:text-emerald-300' : 'text-red-700 dark:text-red-300'}`}>
                            {serviceCheck.reason}
                          </p>
                        )}
                      </div>
                    )}
                    {deliveryMode === 'delivery' && (
                      <input
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Street address & apartment"
                        className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                      />
                    )}
                    <input
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                    />
                    {deliveryMode === 'delivery' && (
                      <input
                        value={landmark}
                        onChange={(e) => setLandmark(e.target.value)}
                        placeholder="Nearby landmark (optional)"
                        className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                      />
                    )}
                    <textarea
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Delivery instructions or gate code (optional)"
                      rows={2}
                      className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                    />

                    <div className="space-y-1.5 text-xs">
                      <label className="block font-medium text-[#4E3F34] dark:text-[#D8CBB8]">Payment Method</label>
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as 'cod' | 'bank_pending')}
                        className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                      >
                        <option value="cod">Cash on Delivery (Preview)</option>
                        <option value="bank_pending">Bank Transfer Pending Verification</option>
                      </select>
                    </div>

                    <div className="border-t border-[#E3D8C6] pt-3 space-y-1.5 text-xs">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span className="tabular-nums">{formatMoney(activeGroupSubtotal, currency, rateFromUsd)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Fulfillment fee</span>
                        <span className="tabular-nums">{formatMoney(activeGroupFee, currency, rateFromUsd)}</span>
                      </div>
                      <div className="flex justify-between font-semibold text-sm pt-1 border-t border-[#EFE7D8]">
                        <span>Total</span>
                        <span className="tabular-nums">{formatMoney(activeGroupSubtotal + activeGroupFee, currency, rateFromUsd)}</span>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={submittingOrder}
                      className="w-full vintora-btn-primary text-xs py-2.5 disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      {submittingOrder ? 'Recording Preview Order…' : 'Place Separate Preview Order'}
                    </button>
                  </form>
                ) : bagGroups.length === 0 ? (
                  <div className="py-16 text-center space-y-2 text-[#706256]">
                    <ShoppingBasket className="w-8 h-8 mx-auto text-[#8A653A]" />
                    <p className="text-sm font-medium">Your Grocery Bag is empty.</p>
                    <p className="text-xs">Add produce, meats, cookware, or appliances to get started.</p>
                  </div>
                ) : (
                  bagGroups.map(([groupKey, lines]) => {
                    const meta = FULFILLMENT_META[groupKey];
                    const subtotal = lines.reduce((sum, l) => sum + l.unitPriceUsdCents * l.quantity, 0);
                    return (
                      <div key={groupKey} className="rounded-[6px] border border-[#DACCB5] dark:border-[#3D3329] p-4 space-y-3 bg-white dark:bg-[#1E1915]">
                        <div className="border-b border-[#EFE7D8] dark:border-[#342B23] pb-2">
                          <h3 className="font-display text-base text-[#16120F] dark:text-[#F7F3EC]">{meta.label}</h3>
                          <p className="text-[11px] text-[#706256]">{meta.note}</p>
                        </div>
                        <div className="space-y-2.5">
                          {lines.map((line) => (
                            <div key={line.key} className="flex items-center justify-between gap-3 text-xs">
                              <div className="min-w-0">
                                <p className="font-medium text-[#16120F] dark:text-[#F7F3EC] truncate">{line.item.name}</p>
                                <p className="text-[11px] text-[#706256]">
                                  {line.weightLabel} · {formatMoney(line.unitPriceUsdCents, currency, rateFromUsd)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button type="button" onClick={() => updateBagQty(line.key, -1)} className="p-1 rounded border border-[#D4C5AE]">
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="w-5 text-center tabular-nums">{line.quantity}</span>
                                <button type="button" onClick={() => updateBagQty(line.key, 1)} className="p-1 rounded border border-[#D4C5AE]">
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                        <div className="pt-2 border-t border-[#EFE7D8] dark:border-[#342B23] flex items-center justify-between">
                          <span className="text-xs font-semibold tabular-nums">
                            {formatMoney(subtotal, currency, rateFromUsd)}
                          </span>
                          <button
                            type="button"
                              onClick={() => {
                                if (!isSignedIn) {
                                  onRequireAuth?.('Sign in to check out your Vintora Grocery group.');
                                  return;
                                }
                                setCheckoutGroup(groupKey);
                              }}
                              className="vintora-btn-primary py-1.5 px-3 text-xs"
                            >
                              Checkout Group
                            </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <LocationPickerModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        serviceType="grocery"
        countryCode={countryCode}
        isSignedIn={isSignedIn}
        storeId={stores[0]?.id}
        defaultRecipientName={recipientName}
        defaultPhone={phone}
        initialDraft={deliveryDraft}
        title="Grocery Delivery Location"
        onConfirm={(draft, result) => {
          setDeliveryDraft(draft);
          setServiceCheck(result);
          setRecipientName(draft.recipientName || recipientName);
          setPhone(draft.phone || phone);
          setAddress(
            [draft.streetAddress, draft.apartment, draft.buildingFloor, draft.area].filter(Boolean).join(', '),
          );
          setCity(draft.city);
          setLandmark(draft.landmark);
          if (draft.deliveryInstructions) setNotes(draft.deliveryInstructions);
          setLocationModalOpen(false);
          flashToast(result?.serviceable === false ? 'Pin is outside delivery zone — try Pickup.' : 'Delivery location confirmed.');
        }}
      />
    </div>
  );
}
