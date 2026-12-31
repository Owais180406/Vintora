import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Info,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { EditorialImage } from './EditorialImage.tsx';
import { AtelierReveal, VINTORA_EASE } from './MotionPrimitives.tsx';
import { FoodPartnerPanel } from './FoodPartnerPanel.tsx';
import {
  LocationPickerModal,
  readGuestDeliveryAddress,
} from './LocationPickerModal.tsx';
import { apiFetch } from '../lib/apiClient.ts';
import type {
  CurrencyCode,
  DeliveryLocationDraft,
  FoodMenuItemView,
  FoodOrderView,
  FoodReservationView,
  FoodRestaurantView,
  ReservationSlotAvailability,
  ServiceabilityResult,
} from '../types.ts';
import { formatMoney } from '../lib/currency.ts';
import { VintoraWordmark } from './VintoraLogo.tsx';
import { getCountryConfig } from '../lib/commerceConfig.ts';
import { authFetch } from '../lib/firebase.ts';
import {
  FOOD_BANNER_IMG,
  FOOD_INTERIOR_IMG,
  resolveSuperAppImage,
} from '../lib/superAppMedia.ts';

interface FoodViewProps {
  countryCode: string;
  currency: CurrencyCode;
  rateFromUsd: number;
  isSignedIn?: boolean;
  onRequireAuth?: (msg: string) => void;
  onBack: () => void;
  onOpenSettings: () => void;
}

interface FoodBagLine {
  key: string;
  restaurantId: number;
  restaurantName: string;
  item: FoodMenuItemView;
  sizeLabel: string;
  addons: string[];
  specialInstructions: string;
  unitPriceUsdCents: number;
  quantity: number;
}

function getTodayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function FoodView({
  countryCode,
  currency,
  rateFromUsd,
  isSignedIn = false,
  onRequireAuth,
  onBack,
  onOpenSettings,
}: FoodViewProps) {
  const country = getCountryConfig(countryCode);
  const [tab, setTab] = useState<'discover' | 'history' | 'partner'>('discover');
  const [restaurants, setRestaurants] = useState<FoodRestaurantView[]>([]);
  const [categories, setCategories] = useState([
    { slug: 'all', label: 'All Dining' },
    { slug: 'fine_dining', label: 'Fine Dining' },
    { slug: 'casual', label: 'Casual & Gastropub' },
    { slug: 'cafe_bakery', label: 'Cafés & Bakeries' },
    { slug: 'bbq_grill', label: 'BBQ & Charcoal Grill' },
    { slug: 'regional', label: 'Regional Heritage' },
  ]);
  const [activeCategory, setActiveCategory] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Selected Restaurant Storefront
  const [activeRest, setActiveRest] = useState<FoodRestaurantView | null>(null);
  const [storeTab, setStoreTab] = useState<'menu' | 'reserve'>('menu');

  // Dish Customization Modal
  const [customDish, setCustomDish] = useState<FoodMenuItemView | null>(null);
  const [chosenSize, setChosenSize] = useState('');
  const [chosenAddons, setChosenAddons] = useState<string[]>([]);
  const [dishNotes, setDishNotes] = useState('');

  // Food Ordering Bag (single restaurant at a time)
  const [bag, setBag] = useState<FoodBagLine[]>([]);
  const [bagOpen, setBagOpen] = useState(false);
  const [orderMode, setOrderMode] = useState<'delivery' | 'pickup'>('delivery');
  const [ordName, setOrdName] = useState('');
  const [ordPhone, setOrdPhone] = useState('');
  const [ordAddress, setOrdAddress] = useState('');
  const [ordCity, setOrdCity] = useState('');
  const [ordLandmark, setOrdLandmark] = useState('');
  const [ordPromo, setOrdPromo] = useState('');
  const [ordNotes, setOrdNotes] = useState('');
  const [ordPayment, setOrdPayment] = useState<'cod' | 'pay_at_pickup' | 'bank_pending'>('cod');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [deliveryDraft, setDeliveryDraft] = useState<DeliveryLocationDraft | null>(() => readGuestDeliveryAddress());
  const [serviceCheck, setServiceCheck] = useState<ServiceabilityResult | null>(null);
  const [locationModalOpen, setLocationModalOpen] = useState(false);

  // Real-Time Table Reservation State
  const [resDate, setResDate] = useState(getTodayIso());
  const [resGuests, setResGuests] = useState(2);
  const [resSeating, setResSeating] = useState<'any' | 'indoor' | 'outdoor'>('indoor');
  const [resSmoking, setResSmoking] = useState<'non_smoking' | 'smoking'>('non_smoking');
  const [resSlot, setResSlot] = useState('');
  const [resOccasion, setResOccasion] = useState('');
  const [resRequests, setResRequests] = useState('');
  const [resGuestName, setResGuestName] = useState('');
  const [resGuestPhone, setResGuestPhone] = useState('');
  const [slots, setSlots] = useState<ReservationSlotAvailability[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<FoodReservationView | null>(null);

  // History (Orders & Reservations)
  const [myOrders, setMyOrders] = useState<FoodOrderView[]>([]);
  const [myReservations, setMyReservations] = useState<FoodReservationView[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [editingRes, setEditingRes] = useState<FoodReservationView | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editSlot, setEditSlot] = useState('');
  const [editGuests, setEditGuests] = useState(2);

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 3600);
  }, []);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({
      country: countryCode,
      category: activeCategory,
      service: serviceFilter,
    });
    if (searchQuery.trim()) params.set('q', searchQuery.trim());
    try {
      const res = await apiFetch(`/api/food?${params.toString()}`);
      if (!res.ok) throw new Error('Unable to load regional restaurant directory.');
      const data = await res.json();
      setRestaurants(Array.isArray(data.restaurants) ? data.restaurants : []);
      if (Array.isArray(data.categories) && data.categories.length > 0) setCategories(data.categories);
      setNotice(data.notice ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load restaurants.');
    } finally {
      setLoading(false);
    }
  }, [countryCode, activeCategory, serviceFilter, searchQuery]);

  useEffect(() => {
    const t = setTimeout(() => {
      void loadRestaurants();
    }, 150);
    return () => clearTimeout(t);
  }, [loadRestaurants]);

  const loadHistory = useCallback(async () => {
    if (!isSignedIn) return;
    setLoadingHistory(true);
    try {
      const [oRes, rRes] = await Promise.all([
        authFetch('/api/food/orders/mine'),
        authFetch('/api/food/reservations/mine'),
      ]);
      if (oRes.ok) {
        const od = await oRes.json();
        setMyOrders(Array.isArray(od.orders) ? od.orders : []);
      }
      if (rRes.ok) {
        const rd = await rRes.json();
        setMyReservations(Array.isArray(rd.reservations) ? rd.reservations : []);
      }
    } finally {
      setLoadingHistory(false);
    }
  }, [isSignedIn]);

  useEffect(() => {
    if (tab === 'history' && isSignedIn) void loadHistory();
  }, [tab, isSignedIn, loadHistory]);

  const loadAvailability = useCallback(async () => {
    if (!activeRest || storeTab !== 'reserve') return;
    setLoadingSlots(true);
    setResSlot('');
    try {
      const params = new URLSearchParams({
        date: resDate,
        guests: String(resGuests),
        seating: resSeating,
      });
      const res = await apiFetch(`/api/food/restaurants/${activeRest.id}/availability?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setSlots(Array.isArray(data.slots) ? data.slots : []);
      }
    } finally {
      setLoadingSlots(false);
    }
  }, [activeRest, storeTab, resDate, resGuests, resSeating]);

  useEffect(() => {
    void loadAvailability();
  }, [loadAvailability]);

  const openRestaurant = (rest: FoodRestaurantView, initialTab: 'menu' | 'reserve' = 'menu') => {
    setActiveRest(rest);
    setStoreTab(initialTab);
    setConfirmedBooking(null);
    setResSeating(rest.indoorTables > 0 ? 'indoor' : 'any');
    setResSmoking('non_smoking');
  };

  const openCustomizeDish = (dish: FoodMenuItemView) => {
    setCustomDish(dish);
    setChosenSize(dish.sizes[0]?.label ?? 'Regular');
    setChosenAddons([]);
    setDishNotes('');
  };

  const addConfiguredDishToBag = () => {
    if (!customDish || !activeRest) return;
    const switchingRest = bag.length > 0 && bag[0]!.restaurantId !== activeRest.id;
    const sizeObj = customDish.sizes.find((s) => s.label === chosenSize);
    const sizeDelta = sizeObj?.priceDeltaCents ?? 0;
    const addonsDelta = chosenAddons.reduce((sum, label) => {
      const found = customDish.addons.find((a) => a.label === label);
      return sum + (found?.priceCents ?? 0);
    }, 0);
    const unitPriceUsdCents = Math.max(50, customDish.priceUsdCents + sizeDelta + addonsDelta);
    const key = `${customDish.id}::${chosenSize}::${[...chosenAddons].sort().join(',')}`;

    setBag((prev) => {
      const cleaned = prev.length > 0 && prev[0]!.restaurantId !== activeRest.id ? [] : prev;
      const existing = cleaned.find((l) => l.key === key);
      if (existing) {
        return cleaned.map((l) => (l.key === key ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...cleaned,
        {
          key,
          restaurantId: activeRest.id,
          restaurantName: activeRest.name,
          item: customDish,
          sizeLabel: chosenSize || 'Regular',
          addons: chosenAddons,
          specialInstructions: dishNotes,
          unitPriceUsdCents,
          quantity: 1,
        },
      ];
    });
    setCustomDish(null);
    flashToast(
      switchingRest
        ? `Started a new order from ${activeRest.name} with ${customDish.name}`
        : `Added ${customDish.name} to Food Bag`,
    );
  };

  const bagCount = bag.reduce((sum, l) => sum + l.quantity, 0);
  const bagSubtotal = bag.reduce((sum, l) => sum + l.unitPriceUsdCents * l.quantity, 0);
  const deliveryFee = orderMode === 'pickup' ? 0 : bag.length > 0 ? 299 : 0;
  const promoDiscount = ordPromo.trim().toUpperCase() === 'VINTORA10' ? Math.round(bagSubtotal * 0.1) : 0;

  const handlePlaceFoodOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bag.length === 0) return;
    if (!isSignedIn) {
      onRequireAuth?.('Sign in to place your restaurant order.');
      return;
    }
    if (orderMode === 'delivery' && serviceCheck && !serviceCheck.serviceable) {
      flashToast('This pin is outside the restaurant delivery radius. Switch to Pickup or adjust your pin.');
      return;
    }
    setPlacingOrder(true);
    try {
      const res = await authFetch('/api/food/orders', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: bag[0]!.restaurantId,
          orderMode,
          recipientName: ordName,
          phone: ordPhone,
          address: orderMode === 'delivery' ? ordAddress : '',
          city: ordCity,
          landmark: orderMode === 'delivery' ? ordLandmark : '',
          latitude: orderMode === 'delivery' ? deliveryDraft?.latitude ?? null : null,
          longitude: orderMode === 'delivery' ? deliveryDraft?.longitude ?? null : null,
          isGpsVerified: orderMode === 'delivery' ? Boolean(deliveryDraft?.isGpsVerified) : false,
          promoCode: ordPromo.trim() || undefined,
          specialInstructions: ordNotes,
          paymentMethod: orderMode === 'pickup' ? 'pay_at_pickup' : ordPayment,
          items: bag.map((l) => ({
            menuItemId: l.item.id,
            sizeLabel: l.sizeLabel,
            addons: l.addons,
            specialInstructions: l.specialInstructions,
            quantity: l.quantity,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Order failed.');
      setBag([]);
      setBagOpen(false);
      setActiveRest(null);
      setTab('history');
      flashToast(`Order ${data.order.orderNumber} sent to kitchen (preview).`);
      void loadHistory();
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Order failed.');
    } finally {
      setPlacingOrder(false);
    }
  };

  const handleCreateReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRest) return;
    if (!isSignedIn) {
      onRequireAuth?.('Sign in to confirm your table reservation.');
      return;
    }
    if (!resSlot) {
      flashToast('Select an available time slot first.');
      return;
    }
    setBookingBusy(true);
    try {
      const res = await authFetch('/api/food/reservations', {
        method: 'POST',
        body: JSON.stringify({
          restaurantId: activeRest.id,
          reservationDate: resDate,
          timeSlot: resSlot,
          guestCount: resGuests,
          seatingPreference: resSeating,
          smokingPreference: resSmoking,
          occasion: resOccasion,
          specialRequests: resRequests,
          guestName: resGuestName,
          guestPhone: resGuestPhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reserve table.');
      setConfirmedBooking(data.reservation);
      flashToast(`Table confirmed! Ref ${data.reservation.bookingRef}`);
      void loadAvailability();
      void loadHistory();
    } catch (err) {
      flashToast(err instanceof Error ? err.message : 'Reservation failed.');
    } finally {
      setBookingBusy(false);
    }
  };

  const handleCancelReservation = async (id: number) => {
    const res = await authFetch(`/api/food/reservations/${id}/cancel`, { method: 'POST' });
    if (res.ok) {
      flashToast('Reservation cancelled.');
      void loadHistory();
    }
  };

  const handleModifyReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRes) return;
    const res = await authFetch(`/api/food/reservations/${editingRes.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        reservationDate: editDate,
        timeSlot: editSlot,
        guestCount: Number(editGuests),
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      flashToast(data.error || 'Could not modify reservation.');
      return;
    }
    setEditingRes(null);
    flashToast(`Reservation ${data.reservation.bookingRef} updated.`);
    void loadHistory();
  };

  const handleCancelFoodOrder = async (id: number) => {
    const res = await authFetch(`/api/food/orders/${id}/cancel`, { method: 'POST' });
    if (res.ok) {
      flashToast('Food order cancelled.');
      void loadHistory();
    }
  };

  const menuByCategory = useMemo(() => {
    if (!activeRest) return [];
    const map = new Map<string, FoodMenuItemView[]>();
    for (const m of activeRest.menuItems) {
      const list = map.get(m.category) ?? [];
      list.push(m);
      map.set(m.category, list);
    }
    return Array.from(map.entries());
  }, [activeRest]);

  return (
    <div className="vintora-surface-parchment min-h-[78vh] pb-16">
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] bg-[#1B1612] text-[#F7F3EC] border border-[#C9A46B]/40 px-5 py-3 rounded-[6px] shadow-2xl text-xs font-medium max-w-[92vw]"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Rich Burgundy Editorial Banner */}
      <section className="vintora-ambient-burgundy border-b border-[#C9A46B]/25 text-[#F7F3EC]">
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
              <UtensilsCrossed className="w-3.5 h-3.5" />
              <VintoraWordmark /> Food · {country.name}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl leading-[1.08] text-[#F7F3EC]">
              Dining Rooms, Online Delivery &amp; Table Reservations
            </h1>
            <p className="text-sm text-[#E2D6C8] max-w-xl leading-relaxed">
              Discover regional kitchens, customize dishes for delivery or pickup, and book real-time table seating in {currency}.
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
                <ShoppingBag className="w-3.5 h-3.5" /> Food Bag ({bagCount})
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <div className="overflow-hidden rounded-[6px] border border-[#C9A46B]/30 shadow-xl aspect-[4/3]">
              <EditorialImage src={FOOD_INTERIOR_IMG} alt="Candlelit walnut restaurant dining room" priority className="w-full h-full object-cover" />
            </div>
            <div className="overflow-hidden rounded-[6px] border border-[#C9A46B]/30 shadow-xl aspect-[4/3]">
              <EditorialImage src={FOOD_BANNER_IMG} alt="Artisan saffron dining table" priority className="w-full h-full object-cover" />
            </div>
          </div>
        </div>
      </section>

      <div className="vintora-container py-8 space-y-6">
        <div className="rounded-[6px] border border-[#C9B696] dark:border-[#4C3E2F] bg-[#EFE6D6] dark:bg-[#241E18] p-4 flex items-start gap-3">
          <Info className="w-4 h-4 mt-0.5 shrink-0 text-[#6A2832] dark:text-[#DFC08A]" />
          <p className="text-xs leading-relaxed text-[#4E3F34] dark:text-[#D8CBB8]">
            <strong>Live Reservation Engine &amp; Preview Directory:</strong>{' '}
            {notice ||
              'Seeded restaurants are marked onboarding preview. Table reservations check live database capacity inside transactions; live rider dispatch and payments require partner integration.'}
          </p>
        </div>

        {/* Sub-navigation */}
        <div className="flex flex-wrap items-center gap-6 border-b border-[#DACCB5] dark:border-[#3A3127] pb-3">
          <button
            type="button"
            onClick={() => setTab('discover')}
            className={`text-sm font-medium pb-2 border-b-2 transition-colors ${
              tab === 'discover'
                ? 'border-[#6A2832] text-[#16120F] dark:text-[#F7F3EC] dark:border-[#DFC08A]'
                : 'border-transparent text-[#5F5247] hover:text-[#16120F] dark:text-[#B9A896] dark:hover:text-[#F7F3EC]'
            }`}
          >
            Discover Restaurants ({restaurants.length})
          </button>
          <button
            type="button"
            onClick={() => {
              if (!isSignedIn) {
                onRequireAuth?.('Sign in to view your food orders and table reservations.');
                return;
              }
              setTab('history');
            }}
            className={`text-sm font-medium pb-2 border-b-2 transition-colors ${
              tab === 'history'
                ? 'border-[#6A2832] text-[#16120F] dark:text-[#F7F3EC] dark:border-[#DFC08A]'
                : 'border-transparent text-[#5F5247] hover:text-[#16120F] dark:text-[#B9A896] dark:hover:text-[#F7F3EC]'
            }`}
          >
            My Orders &amp; Reservations
          </button>
          <button
            type="button"
            onClick={() => setTab('partner')}
            className={`text-sm font-medium pb-2 border-b-2 transition-colors ${
              tab === 'partner'
                ? 'border-[#6A2832] text-[#16120F] dark:text-[#F7F3EC] dark:border-[#DFC08A]'
                : 'border-transparent text-[#5F5247] hover:text-[#16120F] dark:text-[#B9A896] dark:hover:text-[#F7F3EC]'
            }`}
          >
            Restaurant Partner Hub
          </button>
        </div>

        {tab === 'partner' ? (
          <FoodPartnerPanel
            countryCode={countryCode}
            currency={currency}
            rateFromUsd={rateFromUsd}
            isSignedIn={isSignedIn}
            onRequireAuth={onRequireAuth}
            onToast={flashToast}
            onCatalogChanged={() => void loadRestaurants()}
          />
        ) : tab === 'history' ? (
          <div className="space-y-8">
            {loadingHistory ? (
              <div className="h-44 rounded-[6px] vintora-shimmer" />
            ) : (
              <>
                <div className="space-y-3">
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC] flex items-center gap-2">
                    <CalendarDays className="w-5 h-5 text-[#6A2832]" /> Table Reservations ({myReservations.length})
                  </h2>
                  {myReservations.length === 0 ? (
                    <div className="vintora-surface p-6 text-xs text-[#706256]">No table reservations yet. Open any restaurant to check live open slots.</div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {myReservations.map((r) => (
                        <article key={r.id} className="vintora-surface p-5 space-y-3">
                          <div className="flex items-start justify-between gap-3 border-b border-[#E7DDD0] dark:border-[#342B23] pb-2">
                            <div>
                              <p className="text-[11px] font-mono text-[#6A2832] dark:text-[#DFC08A]">Ref: {r.bookingRef}</p>
                              <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">{r.restaurantName}</h3>
                              <p className="text-xs text-[#706256]">{r.restaurantCity}</p>
                            </div>
                            <span className="text-[11px] uppercase tracking-wider font-medium text-[#6A2832] dark:text-[#DFC08A]">
                              {r.status}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#4E3F34] dark:text-[#D8CBB8]">
                            <span>{r.reservationDate} at {r.timeSlot}</span>
                            <span>{r.guestCount} guests</span>
                            <span>{r.seatingPreference} · {r.smokingPreference.replace('_', ' ')}</span>
                          </div>
                          {r.occasion && <p className="text-[11px] text-[#706256]">Occasion: {r.occasion}</p>}
                          {r.status !== 'cancelled' && r.status !== 'completed' && (
                            <div className="flex items-center gap-4 pt-2 border-t border-[#EFE7D8] dark:border-[#2B231C] text-xs">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRes(r);
                                  setEditDate(r.reservationDate);
                                  setEditSlot(r.timeSlot);
                                  setEditGuests(r.guestCount);
                                }}
                                className="font-medium text-[#6A2832] dark:text-[#DFC08A] hover:underline"
                              >
                                Modify
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleCancelReservation(r.id)}
                                className="font-medium text-[#8C2D2D] hover:underline"
                              >
                                Cancel Table
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC] flex items-center gap-2">
                    <ShoppingBag className="w-5 h-5 text-[#6A2832]" /> Food Orders ({myOrders.length})
                  </h2>
                  {myOrders.length === 0 ? (
                    <div className="vintora-surface p-6 text-xs text-[#706256]">No restaurant delivery or pickup orders yet.</div>
                  ) : (
                    <div className="space-y-3">
                      {myOrders.map((o) => (
                        <article key={o.id} className="vintora-surface p-5 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#E7DDD0] pb-2">
                            <div>
                              <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                                {o.orderNumber} · {o.restaurantName}
                              </h3>
                              <p className="text-xs text-[#706256]">{o.orderMode === 'pickup' ? 'Pickup' : 'Delivery'} · {o.city}</p>
                            </div>
                            <div className="text-right">
                              <p className="font-semibold text-sm tabular-nums">{formatMoney(o.totalCents, currency, rateFromUsd)}</p>
                              <p className="text-[11px] uppercase tracking-wider text-[#6A2832] dark:text-[#DFC08A]">{o.status.replace(/_/g, ' ')}</p>
                            </div>
                          </div>
                          <div className="space-y-1 text-xs">
                            {o.items.map((it) => (
                              <div key={it.id} className="flex justify-between gap-2">
                                <span>{it.quantity}× {it.itemName} ({it.sizeLabel}){it.addons.length ? ` + ${it.addons.join(', ')}` : ''}</span>
                                <span className="tabular-nums">{formatMoney(it.lineTotalCents, currency, rateFromUsd)}</span>
                              </div>
                            ))}
                          </div>
                          {o.status !== 'cancelled' && o.status !== 'completed' && o.status !== 'out_for_delivery' && (
                            <div className="flex justify-end pt-1">
                              <button type="button" onClick={() => void handleCancelFoodOrder(o.id)} className="text-xs font-medium text-[#8C2D2D] hover:underline">
                                Cancel Order
                              </button>
                            </div>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          /* Discover Restaurants */
          <>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {categories.map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => setActiveCategory(c.slug)}
                  className={`shrink-0 px-3.5 py-2 rounded-[6px] text-xs font-medium border transition-colors ${
                    activeCategory === c.slug
                      ? 'bg-[#6A2832] text-[#F7F3EC] border-[#6A2832]'
                      : 'bg-[#FCFBF8] dark:bg-[#1E1915] border-[#DACCB5] dark:border-[#3D3329] text-[#4E3F34] dark:text-[#D8CBB8]'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>

            <div className="vintora-surface p-4 grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="relative sm:col-span-8">
                <Search className="w-4 h-4 text-[#7D6C5D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search restaurants, cuisines, biryani, pasta, chai..."
                  className="w-full pl-9 pr-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329]"
                />
              </div>
              <select
                aria-label="Filter by dining service"
                value={serviceFilter}
                onChange={(e) => setServiceFilter(e.target.value)}
                className="sm:col-span-4 px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-[#FCFBF8] dark:bg-[#181410] dark:border-[#3D3329]"
              >
                <option value="all">All Services</option>
                <option value="reservations">Accepts Reservations</option>
                <option value="delivery">Delivery Available</option>
                <option value="pickup">Pickup Available</option>
              </select>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-80 rounded-[6px] vintora-shimmer" />
                ))}
              </div>
            ) : error ? (
              <div className="rounded-[6px] border border-[#9E4545]/40 bg-[#FDF3F2] p-6 text-sm text-[#7A2727]">{error}</div>
            ) : restaurants.length === 0 ? (
              <div className="vintora-surface p-12 text-center space-y-3">
                <UtensilsCrossed className="w-9 h-9 mx-auto text-[#6A2832]" />
                <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">No Matching Restaurants</h2>
                <p className="text-sm text-[#6A584A] max-w-md mx-auto">
                  Switch country to PK, IN, US, GB, or AE to explore seeded restaurants—or register your own in the Partner Hub.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {restaurants.map((rest, idx) => (
                  <AtelierReveal
                    key={rest.id}
                    as="article"
                    delay={idx * 0.04}
                    className="vintora-surface overflow-hidden flex flex-col justify-between group"
                  >
                    <div>
                      <button
                        type="button"
                        onClick={() => openRestaurant(rest, 'menu')}
                        className="block w-full aspect-[16/10] overflow-hidden bg-[#EAE2D5]"
                      >
                        <EditorialImage
                          src={resolveSuperAppImage(rest.gallery[0], 'food')}
                          alt={rest.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        />
                      </button>
                      <div className="p-5 space-y-2">
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-medium text-[#6A2832] dark:text-[#DFC08A] truncate">{rest.cuisine}</span>
                          <span className="font-semibold text-[#8A653A] shrink-0">{rest.priceTier}</span>
                        </div>
                        <button type="button" onClick={() => openRestaurant(rest, 'menu')} className="text-left block w-full">
                          <h2 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC] hover:text-[#6A2832] transition-colors">
                            {rest.name}
                          </h2>
                        </button>
                        <p className="text-xs text-[#6A584A] dark:text-[#B9A896] line-clamp-2 leading-relaxed">
                          {rest.description}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#706256] pt-1">
                          <span className="inline-flex items-center gap-1"><MapPin className="w-3 h-3 text-[#6A2832]" /> {rest.city}</span>
                          <span className="inline-flex items-center gap-1"><Clock className="w-3 h-3 text-[#8A653A]" /> {rest.hoursLabel}</span>
                          <span className="inline-flex items-center gap-1"><Users className="w-3 h-3 text-[#6A2832]" /> {rest.indoorTables + rest.outdoorTables} tables</span>
                        </div>
                      </div>
                    </div>
                    <div className="p-5 pt-3 border-t border-[#ECE3D4] dark:border-[#342B23] grid grid-cols-2 gap-2">
                      <button type="button" onClick={() => openRestaurant(rest, 'menu')} className="vintora-btn-secondary py-2 text-xs">
                        View Menu
                      </button>
                      <button
                        type="button"
                        disabled={!rest.reservationEnabled}
                        onClick={() => openRestaurant(rest, 'reserve')}
                        className="vintora-btn-primary py-2 text-xs"
                      >
                        <CalendarDays className="w-3.5 h-3.5" /> Reserve Table
                      </button>
                    </div>
                  </AtelierReveal>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      {/* Restaurant Storefront & Live Reservation Modal */}
      <AnimatePresence>
        {activeRest && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-3 sm:p-5"
            onClick={() => setActiveRest(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ ease: VINTORA_EASE, duration: 0.22 }}
              onClick={(e) => e.stopPropagation()}
              className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] max-w-4xl w-full max-h-[92vh] overflow-y-auto"
            >
              <div className="grid grid-cols-1 md:grid-cols-12 relative">
                <div className="md:col-span-7 aspect-[16/9] md:aspect-auto md:h-56 overflow-hidden">
                  <EditorialImage src={resolveSuperAppImage(activeRest.gallery[0], 'food')} alt={activeRest.name} className="w-full h-full object-cover" />
                </div>
                <div className="md:col-span-5 aspect-[16/9] md:aspect-auto md:h-56 overflow-hidden hidden md:block">
                  <EditorialImage src={resolveSuperAppImage(activeRest.gallery[1] ?? activeRest.gallery[0], 'food')} alt={`${activeRest.name} ambience`} className="w-full h-full object-cover" />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveRest(null)}
                  className="absolute top-3 right-3 bg-[#1B1612]/80 text-[#F7F3EC] p-2 rounded-full hover:bg-[#1B1612]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E3D8C6] dark:border-[#342B23] pb-4">
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-[#6A2832] dark:text-[#DFC08A]">
                      {activeRest.cuisine} · {activeRest.priceTier} · {activeRest.isDemoData ? 'Onboarding Preview' : 'Active Partner'}
                    </p>
                    <h2 className="font-display text-3xl text-[#16120F] dark:text-[#F7F3EC]">{activeRest.name}</h2>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#5F5247] dark:text-[#B5A796]">
                      <span className="inline-flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {activeRest.address || activeRest.city}</span>
                      <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> {activeRest.phone}</span>
                      <span className="inline-flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> {activeRest.hoursLabel}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setStoreTab('menu')}
                      className={`px-4 py-2 rounded-[6px] text-xs font-medium border transition-colors ${
                        storeTab === 'menu'
                          ? 'bg-[#6A2832] text-[#F7F3EC] border-[#6A2832] dark:border-[#C9A46B]/60'
                          : 'border-[#C5B69F] dark:border-[#5C4A3B] text-[#1D1713] dark:text-[#E7DCCA] hover:border-[#6A2832] dark:hover:border-[#DFC08A]'
                      }`}
                    >
                      Order Menu
                    </button>
                    <button
                      type="button"
                      onClick={() => setStoreTab('reserve')}
                      className={`px-4 py-2 rounded-[6px] text-xs font-medium border transition-colors ${
                        storeTab === 'reserve'
                          ? 'bg-[#6A2832] text-[#F7F3EC] border-[#6A2832] dark:border-[#C9A46B]/60'
                          : 'border-[#C5B69F] dark:border-[#5C4A3B] text-[#1D1713] dark:text-[#E7DCCA] hover:border-[#6A2832] dark:hover:border-[#DFC08A]'
                      }`}
                    >
                      Reserve Table
                    </button>
                  </div>
                </div>

                {activeRest.policyNote && (
                  <p className="text-[11px] text-[#4E433A] dark:text-[#D6CBB9] bg-[#EFE6D6]/70 dark:bg-[#241E18] p-3 rounded-[6px]">
                    <strong>Dining Policy:</strong> {activeRest.policyNote}
                  </p>
                )}

                {storeTab === 'menu' ? (
                  <div className="space-y-6">
                    {menuByCategory.map(([cat, dishes]) => (
                      <div key={cat} className="space-y-3">
                        <h3 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC] border-b border-[#EFE7D8] pb-1.5">{cat}</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {dishes.map((dish) => (
                            <div key={dish.id} className="rounded-[6px] border border-[#E3D8C6] dark:border-[#342B23] p-4 flex justify-between gap-4 bg-[#FCFBF8] dark:bg-[#1E1915]">
                              <div className="space-y-1 min-w-0">
                                <p className="font-display text-base text-[#16120F] dark:text-[#F7F3EC]">{dish.name}</p>
                                {dish.dietaryTag && <span className="text-[10px] font-medium text-[#2E4630] dark:text-[#A9C7A3]">{dish.dietaryTag}{dish.isCombo ? ' · Combo' : ''}</span>}
                                <p className="text-xs text-[#6A584A] dark:text-[#B9A896] leading-relaxed">{dish.description}</p>
                                <p className="font-semibold text-sm tabular-nums pt-1">{formatMoney(dish.priceUsdCents, currency, rateFromUsd)}</p>
                              </div>
                              <div className="flex flex-col items-end justify-between shrink-0">
                                <button
                                  type="button"
                                  disabled={!dish.available}
                                  onClick={() => openCustomizeDish(dish)}
                                  className="vintora-btn-primary py-1.5 px-3 text-xs"
                                >
                                  <Plus className="w-3.5 h-3.5" /> Add
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : confirmedBooking ? (
                  <div className="rounded-[6px] border border-[#2E4630]/40 bg-[#F2F6F1] dark:bg-[#1D241C] p-6 text-center space-y-3">
                    <Check className="w-10 h-10 mx-auto text-[#2E4630]" />
                    <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">Table Reservation Confirmed</h3>
                    <p className="font-mono text-base font-semibold text-[#6A2832] dark:text-[#DFC08A]">
                      {confirmedBooking.bookingRef}
                    </p>
                    <p className="text-sm text-[#4E3F34] dark:text-[#D8CBB8]">
                      {confirmedBooking.guestCount} guests · {confirmedBooking.reservationDate} at {confirmedBooking.timeSlot} · {confirmedBooking.seatingPreference} ({confirmedBooking.smokingPreference.replace('_', ' ')})
                    </p>
                    <p className="text-xs text-[#5F5247] dark:text-[#B5A796]">
                      Show this booking reference at reception. You can modify or cancel anytime from “My Orders &amp; Reservations”.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleCreateReservation} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <label className="space-y-1">
                        <span className="font-medium text-[#4E433A] dark:text-[#D6CBB9]">Date</span>
                        <input type="date" min={getTodayIso()} required value={resDate} onChange={(e) => setResDate(e.target.value)} className="w-full px-3 py-2 rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC]" />
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-[#4E433A] dark:text-[#D6CBB9]">Guests</span>
                        <select value={resGuests} onChange={(e) => setResGuests(Number(e.target.value))} className="w-full px-3 py-2 rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC]">
                          {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => (
                            <option key={n} value={n}>{n} {n === 1 ? 'Guest' : 'Guests'}</option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-[#4E433A] dark:text-[#D6CBB9]">Seating</span>
                        <select value={resSeating} onChange={(e) => setResSeating(e.target.value as 'any' | 'indoor' | 'outdoor')} className="w-full px-3 py-2 rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC]">
                          <option value="indoor">Indoor Dining ({activeRest.indoorTables} tables)</option>
                          <option value="outdoor">Outdoor Terrace ({activeRest.outdoorTables} tables)</option>
                          <option value="any">Any Available Table</option>
                        </select>
                      </label>
                      <label className="space-y-1">
                        <span className="font-medium text-[#4E433A] dark:text-[#D6CBB9]">Preference</span>
                        <select value={resSmoking} onChange={(e) => setResSmoking(e.target.value as 'non_smoking' | 'smoking')} className="w-full px-3 py-2 rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC]">
                          <option value="non_smoking">Non-Smoking</option>
                          {activeRest.smokingAvailable && <option value="smoking">Smoking Section</option>}
                        </select>
                      </label>
                    </div>

                    <div className="space-y-2">
                      <p className="text-xs font-medium text-[#4E433A] dark:text-[#D6CBB9]">Real-Time Available Slots ({resDate})</p>
                      {loadingSlots ? (
                        <div className="h-20 rounded-[6px] vintora-shimmer" />
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-7 gap-2">
                          {slots.map((s) => (
                            <button
                              key={s.timeSlot}
                              type="button"
                              disabled={!s.available}
                              onClick={() => setResSlot(s.timeSlot)}
                              title={s.available ? `${s.remainingGuests} seats open` : s.reason}
                              className={`py-2 px-2 rounded-[6px] text-xs font-medium border tabular-nums transition-colors ${
                                resSlot === s.timeSlot
                                  ? 'bg-[#6A2832] text-[#F7F3EC] border-[#6A2832] dark:border-[#DFC08A]'
                                  : s.available
                                    ? 'border-[#C5B69F] dark:border-[#4A3B30] text-[#1D1713] dark:text-[#F7F3EC] hover:border-[#6A2832] dark:hover:border-[#DFC08A] bg-white dark:bg-[#1E1915]'
                                    : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#EFE9DF] dark:bg-[#14110E] text-[#5F5247] dark:text-[#A89A8A] opacity-75 line-through cursor-not-allowed'
                              }`}
                            >
                              {s.timeSlot}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      <input required value={resGuestName} onChange={(e) => setResGuestName(e.target.value)} placeholder="Guest full name" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC] placeholder:text-[#5F5247] dark:placeholder:text-[#A89A8A]" />
                      <input required value={resGuestPhone} onChange={(e) => setResGuestPhone(e.target.value)} placeholder="Contact phone" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC] placeholder:text-[#5F5247] dark:placeholder:text-[#A89A8A]" />
                      <input value={resOccasion} onChange={(e) => setResOccasion(e.target.value)} placeholder="Occasion (optional)" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC] placeholder:text-[#5F5247] dark:placeholder:text-[#A89A8A]" />
                    </div>
                    <textarea value={resRequests} onChange={(e) => setResRequests(e.target.value)} rows={2} placeholder="Allergies, high chair, quiet corner, or special requests..." className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] dark:border-[#4A3B30] bg-white dark:bg-[#14110E] text-[#1D1713] dark:text-[#F7F3EC] placeholder:text-[#5F5247] dark:placeholder:text-[#A89A8A]" />

                    <button type="submit" disabled={bookingBusy || !resSlot} className="vintora-btn-primary text-xs py-2.5">
                      <CalendarDays className="w-4 h-4" /> {bookingBusy ? 'Confirming Table…' : resSlot ? `Confirm Table for ${resSlot}` : 'Select an Open Time Slot'}
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Dish Customization Modal */}
      <AnimatePresence>
        {customDish && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[55] bg-black/65 flex items-center justify-center p-4"
            onClick={() => setCustomDish(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              onClick={(e) => e.stopPropagation()}
              className="vintora-surface max-w-md w-full p-5 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">{customDish.name}</h3>
                  <p className="text-xs text-[#706256]">{customDish.description}</p>
                </div>
                <button type="button" onClick={() => setCustomDish(null)}><X className="w-4 h-4" /></button>
              </div>
              {customDish.sizes.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <p className="font-semibold">Select Portion Size</p>
                  {customDish.sizes.map((s) => (
                    <label key={s.label} className="flex items-center justify-between p-2 rounded border border-[#E3D8C6] cursor-pointer">
                      <span className="flex items-center gap-2">
                        <input type="radio" name="size" checked={chosenSize === s.label} onChange={() => setChosenSize(s.label)} className="accent-[#6A2832]" />
                        {s.label}
                      </span>
                      <span className="tabular-nums text-[#706256]">
                        {s.priceDeltaCents === 0 ? 'Included' : `${s.priceDeltaCents > 0 ? '+' : ''}${formatMoney(s.priceDeltaCents, currency, rateFromUsd)}`}
                      </span>
                    </label>
                  ))}
                </div>
              )}
              {customDish.addons.length > 0 && (
                <div className="space-y-1.5 text-xs">
                  <p className="font-semibold">Optional Add-Ons</p>
                  {customDish.addons.map((a) => {
                    const checked = chosenAddons.includes(a.label);
                    return (
                      <label key={a.label} className="flex items-center justify-between p-2 rounded border border-[#E3D8C6] cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setChosenAddons((prev) =>
                                checked ? prev.filter((x) => x !== a.label) : [...prev, a.label],
                              )
                            }
                            className="accent-[#6A2832]"
                          />
                          {a.label}
                        </span>
                        <span className="tabular-nums">+{formatMoney(a.priceCents, currency, rateFromUsd)}</span>
                      </label>
                    );
                  })}
                </div>
              )}
              <input
                value={dishNotes}
                onChange={(e) => setDishNotes(e.target.value)}
                placeholder="Special kitchen instructions (e.g. mild spice)"
                className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
              />
              <button type="button" onClick={addConfiguredDishToBag} className="w-full vintora-btn-primary text-xs py-2.5">
                Add to Food Bag
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Food Order Bag & Checkout Drawer */}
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
              <div className="p-5 border-b border-[#E3D8C6] flex items-center justify-between">
                <div>
                  <h2 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">Food Order Bag</h2>
                  <p className="text-[11px] text-[#706256]">{bag[0]?.restaurantName || 'Select dishes from any restaurant'}</p>
                </div>
                <button type="button" onClick={() => setBagOpen(false)}><X className="w-5 h-5" /></button>
              </div>
              <div className="p-5 flex-1 space-y-4">
                {bag.length === 0 ? (
                  <p className="py-16 text-center text-sm text-[#706256]">Your food bag is empty.</p>
                ) : (
                  <form onSubmit={handlePlaceFoodOrder} className="space-y-4">
                    <div className="space-y-2.5">
                      {bag.map((line) => (
                        <div key={line.key} className="flex items-center justify-between gap-2 text-xs border-b border-[#EFE7D8] pb-2">
                          <div className="min-w-0">
                            <p className="font-medium truncate">{line.item.name} ({line.sizeLabel})</p>
                            {line.addons.length > 0 && <p className="text-[10px] text-[#706256]">+ {line.addons.join(', ')}</p>}
                            <p className="text-[11px] tabular-nums">{formatMoney(line.unitPriceUsdCents, currency, rateFromUsd)}</p>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() =>
                                setBag((prev) =>
                                  prev
                                    .map((l) => (l.key === line.key ? { ...l, quantity: l.quantity - 1 } : l))
                                    .filter((l) => l.quantity > 0),
                                )
                              }
                              className="p-1 rounded border border-[#D4C5AE]"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="w-5 text-center tabular-nums">{line.quantity}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setBag((prev) =>
                                  prev.map((l) => (l.key === line.key ? { ...l, quantity: l.quantity + 1 } : l)),
                                )
                              }
                              className="p-1 rounded border border-[#D4C5AE]"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {(['delivery', 'pickup'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setOrderMode(m)}
                          className={`py-2 text-xs font-medium rounded-[6px] border ${
                            orderMode === m ? 'bg-[#6A2832] text-[#F7F3EC] border-[#6A2832]' : 'border-[#D4C5AE]'
                          }`}
                        >
                          {m === 'delivery' ? 'Delivery' : 'Self-Pickup (Free)'}
                        </button>
                      ))}
                    </div>

                    <input required value={ordName} onChange={(e) => setOrdName(e.target.value)} placeholder="Your name" className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    <input required value={ordPhone} onChange={(e) => setOrdPhone(e.target.value)} placeholder="Phone number" className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    {orderMode === 'delivery' && (
                      <div className="space-y-1.5 rounded-[6px] border border-[#DACCB5] dark:border-[#3D3329] bg-[#F7F2E9] dark:bg-[#221C16] p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[#6A2832] dark:text-[#DFC08A] inline-flex items-center gap-1">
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
                    {orderMode === 'delivery' && (
                      <input required value={ordAddress} onChange={(e) => setOrdAddress(e.target.value)} placeholder="Delivery street address" className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    )}
                    <input required value={ordCity} onChange={(e) => setOrdCity(e.target.value)} placeholder="City" className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    {orderMode === 'delivery' && (
                      <input value={ordLandmark} onChange={(e) => setOrdLandmark(e.target.value)} placeholder="Nearby landmark (optional)" className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    )}
                    <input value={ordPromo} onChange={(e) => setOrdPromo(e.target.value)} placeholder="Promo code (try VINTORA10)" className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    <textarea value={ordNotes} onChange={(e) => setOrdNotes(e.target.value)} rows={2} placeholder="Order / delivery notes (optional)" className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />

                    {orderMode === 'delivery' && (
                      <select value={ordPayment} onChange={(e) => setOrdPayment(e.target.value as 'cod' | 'bank_pending')} className="w-full px-3 py-2 text-xs rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]">
                        <option value="cod">Cash on Delivery (Preview)</option>
                        <option value="bank_pending">Bank Transfer Pending Verification</option>
                      </select>
                    )}

                    <div className="border-t border-[#E3D8C6] pt-3 space-y-1 text-xs">
                      <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatMoney(bagSubtotal, currency, rateFromUsd)}</span></div>
                      {promoDiscount > 0 && <div className="flex justify-between text-[#2E4630]"><span>VINTORA10 (10% off)</span><span className="tabular-nums">-{formatMoney(promoDiscount, currency, rateFromUsd)}</span></div>}
                      <div className="flex justify-between"><span>Delivery fee</span><span className="tabular-nums">{formatMoney(deliveryFee, currency, rateFromUsd)}</span></div>
                      <div className="flex justify-between font-semibold text-sm pt-1 border-t border-[#EFE7D8]">
                        <span>Total</span>
                        <span className="tabular-nums">{formatMoney(Math.max(0, bagSubtotal - promoDiscount + deliveryFee), currency, rateFromUsd)}</span>
                      </div>
                    </div>

                    <button type="submit" disabled={placingOrder} className="w-full vintora-btn-primary text-xs py-2.5 disabled:opacity-50">
                      {placingOrder ? 'Placing Order…' : 'Place Food Order (Preview)'}
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modify Reservation Modal */}
      <AnimatePresence>
        {editingRes && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] bg-black/65 flex items-center justify-center p-4"
            onClick={() => setEditingRes(null)}
          >
            <motion.form
              onSubmit={handleModifyReservation}
              onClick={(e) => e.stopPropagation()}
              className="vintora-surface max-w-sm w-full p-5 space-y-3 text-xs"
            >
              <h3 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">Modify {editingRes.bookingRef}</h3>
              <input type="date" required value={editDate} onChange={(e) => setEditDate(e.target.value)} className="w-full px-3 py-2 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
              <input required value={editSlot} onChange={(e) => setEditSlot(e.target.value)} placeholder="Time slot (e.g. 19:30)" className="w-full px-3 py-2 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
              <input type="number" min={1} max={16} required value={editGuests} onChange={(e) => setEditGuests(Number(e.target.value))} className="w-full px-3 py-2 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingRes(null)} className="vintora-btn-secondary py-1.5 px-3 text-xs">Cancel</button>
                <button type="submit" className="vintora-btn-primary py-1.5 px-3 text-xs">Save Changes</button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      <LocationPickerModal
        open={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        serviceType="food"
        countryCode={countryCode}
        isSignedIn={isSignedIn}
        restaurantId={bag[0]?.restaurantId}
        defaultRecipientName={ordName}
        defaultPhone={ordPhone}
        initialDraft={deliveryDraft}
        title="Food Delivery Location"
        onConfirm={(draft, result) => {
          setDeliveryDraft(draft);
          setServiceCheck(result);
          setOrdName(draft.recipientName || ordName);
          setOrdPhone(draft.phone || ordPhone);
          setOrdAddress(
            [draft.streetAddress, draft.apartment, draft.buildingFloor, draft.area].filter(Boolean).join(', '),
          );
          setOrdCity(draft.city);
          setOrdLandmark(draft.landmark);
          if (draft.deliveryInstructions) setOrdNotes(draft.deliveryInstructions);
          setLocationModalOpen(false);
          flashToast(result?.serviceable === false ? 'Outside restaurant delivery radius — try Pickup.' : 'Food delivery pin confirmed.');
        }}
      />
    </div>
  );
}
