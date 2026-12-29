import { useCallback, useEffect, useState } from 'react';
import { CalendarDays, Plus, Store, Trash2, UtensilsCrossed } from 'lucide-react';
import type { CurrencyCode, PartnerDashboardView } from '../types.ts';
import { formatMoney } from '../lib/currency.ts';
import { authFetch } from '../lib/firebase.ts';

interface FoodPartnerPanelProps {
  countryCode: string;
  currency: CurrencyCode;
  rateFromUsd: number;
  isSignedIn: boolean;
  onRequireAuth?: (msg: string) => void;
  onToast: (msg: string) => void;
  onCatalogChanged: () => void;
}

export function FoodPartnerPanel({
  countryCode,
  currency,
  rateFromUsd,
  isSignedIn,
  onRequireAuth,
  onToast,
  onCatalogChanged,
}: FoodPartnerPanelProps) {
  const [dashboard, setDashboard] = useState<PartnerDashboardView | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedRestId, setSelectedRestId] = useState<number | null>(null);

  // Create restaurant form
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [categorySlug, setCategorySlug] = useState('casual');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [openHour, setOpenHour] = useState(11);
  const [closeHour, setCloseHour] = useState(23);
  const [priceTier, setPriceTier] = useState('$$');
  const [description, setDescription] = useState('');
  const [maxGuestsPerSlot, setMaxGuestsPerSlot] = useState(24);
  const [indoorTables, setIndoorTables] = useState(8);
  const [outdoorTables, setOutdoorTables] = useState(4);
  const [smokingAvailable, setSmokingAvailable] = useState(false);

  // Add menu item form
  const [dishName, setDishName] = useState('');
  const [dishCat, setDishCat] = useState('Mains');
  const [dishPriceUsd, setDishPriceUsd] = useState('14.00');
  const [dishDesc, setDishDesc] = useState('');
  const [dishDietary, setDishDietary] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!isSignedIn) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/food/partner/dashboard');
      if (res.ok) {
        const data = (await res.json()) as PartnerDashboardView;
        setDashboard(data);
        if (data.restaurants.length > 0 && !selectedRestId) {
          setSelectedRestId(data.restaurants[0]!.id);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [isSignedIn, selectedRestId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (!isSignedIn) {
    return (
      <div className="vintora-surface p-10 text-center space-y-3">
        <Store className="w-9 h-9 mx-auto text-[#6A2832]" />
        <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
          Restaurant Partner Studio
        </h2>
        <p className="text-sm text-[#6A584A] dark:text-[#C2B3A1] max-w-md mx-auto">
          Sign in to register your restaurant, manage menus, configure real-time table capacity, and track incoming food orders and reservations.
        </p>
        <button
          type="button"
          onClick={() => onRequireAuth?.('Sign in to access the Restaurant Partner Studio.')}
          className="vintora-btn-primary text-xs"
        >
          Sign In to Continue
        </button>
      </div>
    );
  }

  const handleCreateRestaurant = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await authFetch('/api/food/partner/restaurants', {
        method: 'POST',
        body: JSON.stringify({
          name,
          countryCode,
          city,
          cuisine,
          categorySlug,
          address,
          phone,
          openHour: Number(openHour),
          closeHour: Number(closeHour),
          priceTier,
          description,
          reservationEnabled: true,
          deliveryEnabled: true,
          pickupEnabled: true,
          maxGuestsPerSlot: Number(maxGuestsPerSlot),
          indoorTables: Number(indoorTables),
          outdoorTables: Number(outdoorTables),
          smokingAvailable,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create restaurant.');
      onToast(`${data.restaurant.name} published to Vintora Food!`);
      setCreating(false);
      setName('');
      setCity('');
      setCuisine('');
      setAddress('');
      setPhone('');
      setDescription('');
      setSelectedRestId(data.restaurant.id);
      void loadDashboard();
      onCatalogChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Creation failed.');
    }
  };

  const handleToggleService = async (
    restId: number,
    field: 'reservationEnabled' | 'deliveryEnabled' | 'pickupEnabled',
    nextVal: boolean,
  ) => {
    try {
      const res = await authFetch(`/api/food/partner/restaurants/${restId}`, {
        method: 'PATCH',
        body: JSON.stringify({ [field]: nextVal }),
      });
      if (!res.ok) throw new Error('Could not update toggle.');
      onToast('Restaurant service updated.');
      void loadDashboard();
      onCatalogChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleAddMenuItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRestId) return;
    const cents = Math.round(Number(dishPriceUsd) * 100);
    if (!Number.isFinite(cents) || cents < 50) {
      onToast('Enter a valid price in USD (e.g. 12.50).');
      return;
    }
    try {
      const res = await authFetch(`/api/food/partner/restaurants/${selectedRestId}/menu`, {
        method: 'POST',
        body: JSON.stringify({
          name: dishName,
          category: dishCat,
          priceUsdCents: cents,
          description: dishDesc,
          dietaryTag: dishDietary,
          available: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not add dish.');
      onToast(`Added "${data.item.name}" to menu.`);
      setDishName('');
      setDishDesc('');
      setDishDietary('');
      void loadDashboard();
      onCatalogChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to add dish.');
    }
  };

  const handleDeleteDish = async (itemId: number) => {
    try {
      const res = await authFetch(`/api/food/partner/menu/${itemId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete dish.');
      onToast('Dish removed.');
      void loadDashboard();
      onCatalogChanged();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleOrderStatus = async (orderId: number, status: string) => {
    const res = await authFetch(`/api/food/partner/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onToast(`Order marked ${status.replace(/_/g, ' ')}.`);
      void loadDashboard();
    }
  };

  const handleReservationStatus = async (resId: number, status: string) => {
    const res = await authFetch(`/api/food/partner/reservations/${resId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      onToast(`Reservation marked ${status}.`);
      void loadDashboard();
    }
  };

  const activeRest = dashboard?.restaurants.find((r) => r.id === selectedRestId) ?? dashboard?.restaurants[0] ?? null;

  return (
    <div className="space-y-6">
      {/* Analytics strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="vintora-surface p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#706256]">Restaurants</p>
          <p className="font-display text-2xl mt-1 text-[#16120F] dark:text-[#F7F3EC] tabular-nums">
            {dashboard?.summary.totalRestaurants ?? 0}
          </p>
        </div>
        <div className="vintora-surface p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#706256]">Active Orders</p>
          <p className="font-display text-2xl mt-1 text-[#16120F] dark:text-[#F7F3EC] tabular-nums">
            {dashboard?.summary.activeOrders ?? 0}
          </p>
        </div>
        <div className="vintora-surface p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#706256]">Upcoming Tables</p>
          <p className="font-display text-2xl mt-1 text-[#16120F] dark:text-[#F7F3EC] tabular-nums">
            {dashboard?.summary.upcomingReservations ?? 0}
          </p>
        </div>
        <div className="vintora-surface p-4">
          <p className="text-[11px] uppercase tracking-wider text-[#706256]">Order Volume</p>
          <p className="font-display text-2xl mt-1 text-[#6A2832] dark:text-[#DFC08A] tabular-nums">
            {formatMoney(dashboard?.summary.totalOrderRevenueUsdCents ?? 0, currency, rateFromUsd)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
          Your Partner Kitchens
        </h2>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="vintora-btn-primary text-xs py-2"
        >
          <Plus className="w-4 h-4" /> {creating ? 'Close Form' : 'Register Restaurant'}
        </button>
      </div>

      {creating && (
        <form onSubmit={handleCreateRestaurant} className="vintora-surface p-5 space-y-4">
          <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
            New Restaurant Profile ({countryCode})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
            <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Restaurant name" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <input required value={city} onChange={(e) => setCity(e.target.value)} placeholder="City" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <input required value={cuisine} onChange={(e) => setCuisine(e.target.value)} placeholder="Cuisine (e.g. Italian · Pasta)" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <select value={categorySlug} onChange={(e) => setCategorySlug(e.target.value)} className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]">
              <option value="casual">Casual &amp; Gastropub</option>
              <option value="fine_dining">Fine Dining</option>
              <option value="cafe_bakery">Café &amp; Bakery</option>
              <option value="bbq_grill">BBQ &amp; Grill</option>
              <option value="regional">Regional Heritage</option>
            </select>
            <input required value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Full street address" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <select value={priceTier} onChange={(e) => setPriceTier(e.target.value)} className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]">
              <option value="$">$ Budget</option>
              <option value="$$">$$ Moderate</option>
              <option value="$$$">$$$ Upscale</option>
              <option value="$$$$">$$$$ Fine Dining</option>
            </select>
            <input type="number" min={0} max={22} value={openHour} onChange={(e) => setOpenHour(Number(e.target.value))} placeholder="Open hour (0–22)" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <input type="number" min={1} max={23} value={closeHour} onChange={(e) => setCloseHour(Number(e.target.value))} placeholder="Close hour (1–23)" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <input type="number" min={2} max={120} value={maxGuestsPerSlot} onChange={(e) => setMaxGuestsPerSlot(Number(e.target.value))} placeholder="Max guests / slot" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <input type="number" min={0} max={50} value={indoorTables} onChange={(e) => setIndoorTables(Number(e.target.value))} placeholder="Indoor tables" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
            <input type="number" min={0} max={50} value={outdoorTables} onChange={(e) => setOutdoorTables(Number(e.target.value))} placeholder="Outdoor tables" className="px-3 py-2 rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
          </div>
          <textarea
            required
            minLength={10}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Describe your kitchen, atmosphere, and signature dishes..."
            className="w-full px-3 py-2 text-xs rounded-[6px] border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
          />
          <label className="flex items-center gap-2 text-xs text-[#4E3F34] dark:text-[#D8CBB8]">
            <input type="checkbox" checked={smokingAvailable} onChange={(e) => setSmokingAvailable(e.target.checked)} className="accent-[#6A2832]" />
            Designated outdoor smoking section available
          </label>
          <button type="submit" className="vintora-btn-primary text-xs">
            Create Restaurant Listing
          </button>
        </form>
      )}

      {loading ? (
        <div className="h-44 rounded-[6px] vintora-shimmer" />
      ) : !dashboard || dashboard.restaurants.length === 0 ? (
        <div className="vintora-surface p-10 text-center space-y-2 text-[#6A584A]">
          <UtensilsCrossed className="w-8 h-8 mx-auto text-[#6A2832]" />
          <p className="text-sm font-medium">No partner restaurants registered under your account yet.</p>
          <p className="text-xs">Click “Register Restaurant” above to launch your storefront with live table bookings and menus.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Restaurant selector */}
          <div className="flex flex-wrap gap-2">
            {dashboard.restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSelectedRestId(r.id)}
                className={`px-3.5 py-2 rounded-[6px] text-xs font-medium border ${
                  activeRest?.id === r.id
                    ? 'bg-[#6A2832] text-[#F7F3EC] border-[#6A2832]'
                    : 'bg-[#FCFBF8] dark:bg-[#1E1915] border-[#DACCB5] dark:border-[#3D3329]'
                }`}
              >
                {r.name} ({r.city})
              </button>
            ))}
          </div>

          {activeRest && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Controls + Menu CRUD */}
              <div className="lg:col-span-7 vintora-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DDD0] pb-3">
                  <div>
                    <h3 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">{activeRest.name}</h3>
                    <p className="text-xs text-[#706256]">{activeRest.hoursLabel} · {activeRest.indoorTables} indoor / {activeRest.outdoorTables} outdoor tables · {activeRest.maxGuestsPerSlot} guests/slot</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-4 text-xs">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={activeRest.reservationEnabled} onChange={(e) => void handleToggleService(activeRest.id, 'reservationEnabled', e.target.checked)} className="accent-[#6A2832]" />
                    Reservations Open
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={activeRest.deliveryEnabled} onChange={(e) => void handleToggleService(activeRest.id, 'deliveryEnabled', e.target.checked)} className="accent-[#6A2832]" />
                    Delivery Open
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="checkbox" checked={activeRest.pickupEnabled} onChange={(e) => void handleToggleService(activeRest.id, 'pickupEnabled', e.target.checked)} className="accent-[#6A2832]" />
                    Pickup Open
                  </label>
                </div>

                <form onSubmit={handleAddMenuItem} className="p-4 rounded-[6px] bg-[#EFE6D6]/60 dark:bg-[#241E18] space-y-2.5 text-xs">
                  <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">Add Dish to Menu</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input required value={dishName} onChange={(e) => setDishName(e.target.value)} placeholder="Dish name" className="px-2.5 py-1.5 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    <input required value={dishCat} onChange={(e) => setDishCat(e.target.value)} placeholder="Category" className="px-2.5 py-1.5 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    <input required type="number" step="0.01" min="0.50" value={dishPriceUsd} onChange={(e) => setDishPriceUsd(e.target.value)} placeholder="Price (USD)" className="px-2.5 py-1.5 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input value={dishDesc} onChange={(e) => setDishDesc(e.target.value)} placeholder="Short description" className="px-2.5 py-1.5 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                    <input value={dishDietary} onChange={(e) => setDishDietary(e.target.value)} placeholder="Dietary tag (e.g. Vegetarian)" className="px-2.5 py-1.5 rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]" />
                  </div>
                  <button type="submit" className="vintora-btn-primary py-1.5 px-3 text-xs">
                    <Plus className="w-3.5 h-3.5" /> Add Dish
                  </button>
                </form>

                <div className="divide-y divide-[#E7DDD0] dark:divide-[#342B23]">
                  {activeRest.menuItems.map((m) => (
                    <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-[#16120F] dark:text-[#F7F3EC] truncate">{m.name}</p>
                        <p className="text-[11px] text-[#706256]">{m.category}{m.dietaryTag ? ` · ${m.dietaryTag}` : ''}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="tabular-nums font-medium">{formatMoney(m.priceUsdCents, currency, rateFromUsd)}</span>
                        <button type="button" onClick={() => void handleDeleteDish(m.id)} aria-label={`Delete ${m.name}`} className="text-[#8C2D2D] hover:opacity-80">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                  {activeRest.menuItems.length === 0 && (
                    <p className="py-3 text-xs text-[#706256]">No dishes yet — add your first menu item above.</p>
                  )}
                </div>
              </div>

              {/* Live Orders & Reservations Feed */}
              <div className="lg:col-span-5 space-y-5">
                <div className="vintora-surface p-4 space-y-3">
                  <h4 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC] flex items-center gap-2">
                    <UtensilsCrossed className="w-4 h-4 text-[#6A2832]" /> Incoming Orders
                  </h4>
                  {dashboard.orders.filter((o) => o.restaurantId === activeRest.id).length === 0 ? (
                    <p className="text-xs text-[#706256]">No orders yet.</p>
                  ) : (
                    dashboard.orders
                      .filter((o) => o.restaurantId === activeRest.id)
                      .slice(0, 8)
                      .map((o) => (
                        <div key={o.id} className="p-3 rounded-[6px] border border-[#E3D8C6] dark:border-[#342B23] space-y-2 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold">{o.orderNumber} · {o.orderMode}</span>
                            <span className="tabular-nums font-medium">{formatMoney(o.totalCents, currency, rateFromUsd)}</span>
                          </div>
                          <p className="text-[11px] text-[#706256]">{o.recipientName} · {o.phone}</p>
                          <select
                            value={o.status}
                            onChange={(e) => void handleOrderStatus(o.id, e.target.value)}
                            className="w-full px-2 py-1 text-[11px] rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                          >
                            <option value="received">Received</option>
                            <option value="preparing">Preparing</option>
                            <option value="ready">Ready for Pickup / Dispatch</option>
                            <option value="out_for_delivery">Out for Delivery</option>
                            <option value="completed">Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                      ))
                  )}
                </div>

                <div className="vintora-surface p-4 space-y-3">
                  <h4 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC] flex items-center gap-2">
                    <CalendarDays className="w-4 h-4 text-[#6A2832]" /> Table Reservations
                  </h4>
                  {dashboard.reservations.filter((r) => r.restaurantId === activeRest.id).length === 0 ? (
                    <p className="text-xs text-[#706256]">No table bookings yet.</p>
                  ) : (
                    dashboard.reservations
                      .filter((r) => r.restaurantId === activeRest.id)
                      .slice(0, 8)
                      .map((r) => (
                        <div key={r.id} className="p-3 rounded-[6px] border border-[#E3D8C6] dark:border-[#342B23] space-y-2 text-xs">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold">{r.bookingRef}</span>
                            <span>{r.reservationDate} · {r.timeSlot}</span>
                          </div>
                          <p className="text-[11px] text-[#706256]">{r.guestName} · {r.guestCount} guests · {r.seatingPreference}</p>
                          <select
                            value={r.status}
                            onChange={(e) => void handleReservationStatus(r.id, e.target.value)}
                            className="w-full px-2 py-1 text-[11px] rounded border border-[#D4C5AE] bg-white dark:bg-[#14110E]"
                          >
                            <option value="confirmed">Confirmed</option>
                            <option value="completed">Seated / Completed</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
