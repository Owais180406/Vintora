import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertCircle,
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { apiFetch } from '../lib/apiClient.ts';
import { COUNTRY_LIST, getCountryConfig } from '../lib/commerceConfig.ts';
import type {
  DeliveryLocationDraft,
  SavedAddress,
  ServiceabilityResult,
} from '../types.ts';

export const GUEST_LOCATION_KEY = 'vintora_guest_delivery_address_v1';

const COUNTRY_DEFAULT_CENTERS: Record<string, { lat: number; lng: number }> = {
  PK: { lat: 24.8607, lng: 67.0011 },
  IN: { lat: 19.076, lng: 72.8777 },
  US: { lat: 40.7233, lng: -74.003 },
  GB: { lat: 51.5074, lng: -0.1278 },
  AE: { lat: 25.2048, lng: 55.2708 },
};

const MAPS_API_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

export function readGuestDeliveryAddress(): DeliveryLocationDraft | null {
  try {
    const raw = window.localStorage.getItem(GUEST_LOCATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as DeliveryLocationDraft;
    if (!parsed || typeof parsed.city !== 'string') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeGuestDeliveryAddress(draft: DeliveryLocationDraft): void {
  try {
    window.localStorage.setItem(GUEST_LOCATION_KEY, JSON.stringify(draft));
  } catch {
    // ignore storage errors
  }
}

interface LocationPickerModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: (draft: DeliveryLocationDraft, serviceability: ServiceabilityResult | null) => void;
  serviceType: 'grocery' | 'food' | 'marketplace';
  countryCode: string;
  isSignedIn: boolean;
  defaultRecipientName?: string;
  defaultPhone?: string;
  storeId?: number;
  restaurantId?: number;
  initialDraft?: DeliveryLocationDraft | null;
  title?: string;
}

interface PlaceAddressComponent {
  longText?: string | null;
  shortText?: string | null;
  types: string[];
}

interface PlaceLike {
  location?: { lat: () => number; lng: () => number } | null;
  formattedAddress?: string | null;
  addressComponents?: PlaceAddressComponent[] | null;
  fetchFields: (opts: { fields: string[] }) => Promise<unknown>;
}

interface AutocompleteSuggestionRaw {
  placePrediction?: {
    placeId: string;
    text: { toString: () => string };
    toPlace: () => PlaceLike;
  } | null;
}

interface SuggestionItem {
  placeId: string;
  text: string;
  toPlace: () => PlaceLike;
}

function MapPanController({ center }: { center: { lat: number; lng: number } | null }) {
  const map = useMap();
  const prevKey = useRef<string>('');
  useEffect(() => {
    if (!map || !center) return;
    const key = `${center.lat.toFixed(5)},${center.lng.toFixed(5)}`;
    if (prevKey.current === key) return;
    prevKey.current = key;
    map.panTo(center);
  }, [map, center]);
  return null;
}

function PlacesAutocompleteBox({
  countryCode,
  onSelectPlace,
  fallbackSearch,
}: {
  countryCode: string;
  onSelectPlace: (parsed: {
    streetAddress: string;
    area: string;
    city: string;
    regionState: string;
    postalCode: string;
    countryCode: string;
    latitude: number;
    longitude: number;
  }) => void;
  fallbackSearch: (query: string) => void;
}) {
  const placesLib = useMapsLibrary('places');
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>([]);
  const [searching, setSearching] = useState(false);
  const tokenRef = useRef<unknown>(null);

  useEffect(() => {
    if (!placesLib) return;
    if (!tokenRef.current) {
      tokenRef.current = new placesLib.AutocompleteSessionToken();
    }
  }, [placesLib]);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 3 || !placesLib) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const result = (await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: (tokenRef.current as undefined) ?? undefined,
          includedRegionCodes: COUNTRY_LIST.some((c) => c.code === countryCode)
            ? [countryCode.toLowerCase()]
            : undefined,
        })) as { suggestions?: AutocompleteSuggestionRaw[] };
        const items: SuggestionItem[] = (result.suggestions ?? [])
          .filter((s): s is AutocompleteSuggestionRaw & { placePrediction: NonNullable<AutocompleteSuggestionRaw['placePrediction']> } =>
            Boolean(s.placePrediction),
          )
          .slice(0, 5)
          .map((s) => ({
            placeId: s.placePrediction.placeId,
            text: s.placePrediction.text.toString(),
            toPlace: () => s.placePrediction.toPlace(),
          }));
        setSuggestions(items);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 320);
    return () => window.clearTimeout(timer);
  }, [query, placesLib, countryCode]);

  const handleChoose = async (item: SuggestionItem) => {
    setSuggestions([]);
    setQuery(item.text);
    try {
      const place = item.toPlace();
      await place.fetchFields({
        fields: ['location', 'formattedAddress', 'addressComponents'],
      });
      if (placesLib) {
        tokenRef.current = new placesLib.AutocompleteSessionToken();
      }
      const loc = place.location;
      if (!loc) return;
      const comps: PlaceAddressComponent[] = place.addressComponents ?? [];
      const find = (...types: string[]) => comps.find((c) => types.some((t) => c.types.includes(t)));
      const streetNum = find('street_number')?.longText ?? '';
      const route = find('route')?.longText ?? '';
      const area =
        find('neighborhood', 'sublocality_level_2', 'sublocality_level_1', 'sublocality')?.longText ?? '';
      const city =
        find('locality')?.longText ||
        find('postal_town')?.longText ||
        find('administrative_area_level_2')?.longText ||
        area;
      const regionState = find('administrative_area_level_1')?.longText ?? '';
      const postalCode = find('postal_code')?.longText ?? '';
      const cCode = (find('country')?.shortText ?? countryCode).toUpperCase();
      onSelectPlace({
        streetAddress: [streetNum, route].filter(Boolean).join(' ') || (place.formattedAddress?.split(',')[0]?.trim() ?? item.text),
        area,
        city,
        regionState,
        postalCode,
        countryCode: cCode,
        latitude: loc.lat(),
        longitude: loc.lng(),
      });
    } catch {
      fallbackSearch(item.text);
    }
  };

  return (
    <div className="relative">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#8A653A] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search street, building, or neighborhood..."
            className="w-full pl-9 pr-3 py-2 text-xs rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F] text-[#16120F] dark:text-[#F7F3EC]"
          />
        </div>
        <button
          type="button"
          onClick={() => fallbackSearch(query)}
          disabled={query.trim().length < 3}
          className="px-3 py-2 text-xs border border-[#C9A46B]/50 rounded-[4px] text-[#5B4737] dark:text-[#DFC08A] hover:bg-[#EFE9DF] dark:hover:bg-[#2A221B] disabled:opacity-50"
        >
          {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Find'}
        </button>
      </div>
      {suggestions.length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-1 z-30 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] shadow-xl max-h-48 overflow-y-auto">
          {suggestions.map((s) => (
            <button
              key={s.placeId}
              type="button"
              onClick={() => handleChoose(s)}
              className="w-full text-left px-3 py-2 text-xs hover:bg-[#F7F3EC] dark:hover:bg-[#2A221B] flex items-start gap-2 border-b border-[#EFE9DF] dark:border-[#2E251E] last:border-b-0"
            >
              <MapPin className="w-3.5 h-3.5 text-[#8A653A] shrink-0 mt-0.5" />
              <span className="text-[#16120F] dark:text-[#F7F3EC]">{s.text}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function LocationPickerModal({
  open,
  onClose,
  onConfirm,
  serviceType,
  countryCode,
  isSignedIn,
  defaultRecipientName = '',
  defaultPhone = '',
  storeId,
  restaurantId,
  initialDraft,
  title = 'Delivery Location & Service Check',
}: LocationPickerModalProps) {
  const defaultCenter = useMemo(
    () => COUNTRY_DEFAULT_CENTERS[countryCode] ?? COUNTRY_DEFAULT_CENTERS['US']!,
    [countryCode],
  );

  const [mode, setMode] = useState<'choose' | 'map' | 'manual' | 'saved'>('choose');
  const [savedAddresses, setSavedAddresses] = useState<SavedAddress[]>([]);
  const [loadingSaved, setLoadingSaved] = useState(false);

  const [draft, setDraft] = useState<DeliveryLocationDraft>({
    label: 'Home',
    recipientName: defaultRecipientName,
    phone: defaultPhone,
    streetAddress: '',
    apartment: '',
    buildingFloor: '',
    area: '',
    city: '',
    regionState: '',
    countryCode,
    postalCode: '',
    landmark: '',
    deliveryInstructions: '',
    latitude: null,
    longitude: null,
    gpsAccuracyMeters: null,
    isGpsVerified: false,
  });

  const [pinPos, setPinPos] = useState<{ lat: number; lng: number }>(defaultCenter);
  const [geoLoading, setGeoLoading] = useState(false);
  const [reverseLoading, setReverseLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [accuracyWarning, setAccuracyWarning] = useState<string | null>(null);
  const [serviceability, setServiceability] = useState<ServiceabilityResult | null>(null);
  const [checkingService, setCheckingService] = useState(false);
  const [savingAddress, setSavingAddress] = useState(false);
  const [saveToBook, setSaveToBook] = useState(true);
  const [quotaBlocked, setQuotaBlocked] = useState(false);
  const [manualQuery, setManualQuery] = useState('');

  useEffect(() => {
    const onQuota = () => setQuotaBlocked(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    if (!open) return;
    setGeoError(null);
    setAccuracyWarning(null);
    setServiceability(null);
    if (initialDraft) {
      setDraft(initialDraft);
      if (initialDraft.latitude != null && initialDraft.longitude != null) {
        setPinPos({ lat: initialDraft.latitude, lng: initialDraft.longitude });
      }
      setMode('manual');
    } else {
      setDraft((prev) => ({
        ...prev,
        recipientName: prev.recipientName || defaultRecipientName,
        phone: prev.phone || defaultPhone,
        countryCode,
      }));
      setPinPos(defaultCenter);
      setMode('choose');
    }
    if (isSignedIn) {
      setLoadingSaved(true);
      authFetch('/api/addresses')
        .then(async (res) => {
          if (!res.ok) return;
          const data = await res.json();
          setSavedAddresses((data.addresses ?? []) as SavedAddress[]);
        })
        .catch(() => {})
        .finally(() => setLoadingSaved(false));
    }
  }, [open, initialDraft, isSignedIn, countryCode, defaultCenter, defaultRecipientName, defaultPhone]);

  const checkServiceability = useCallback(
    async (cCode: string, lat: number | null, lng: number | null) => {
      setCheckingService(true);
      try {
        const res = await apiFetch('/api/location/check-serviceability', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceType,
            countryCode: cCode,
            latitude: lat,
            longitude: lng,
            storeId,
            restaurantId,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as ServiceabilityResult;
        setServiceability(data);
      } catch {
        // non-blocking
      } finally {
        setCheckingService(false);
      }
    },
    [serviceType, storeId, restaurantId],
  );

  const reverseGeocode = useCallback(
    async (lat: number, lng: number, accuracy?: number | null) => {
      setReverseLoading(true);
      setGeoError(null);
      try {
        const res = await apiFetch(`/api/location/reverse-geocode?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`);
        const data = await res.json();
        if (res.status === 429) setQuotaBlocked(true);
        if (!res.ok) {
          setDraft((prev) => ({
            ...prev,
            latitude: lat,
            longitude: lng,
            gpsAccuracyMeters: accuracy ?? prev.gpsAccuracyMeters,
            isGpsVerified: true,
          }));
          setGeoError(data.error || 'Could not resolve street address for this pin. Please complete fields manually.');
        } else if (data.address) {
          const a = data.address;
          setDraft((prev) => ({
            ...prev,
            streetAddress: a.streetAddress || prev.streetAddress,
            area: a.area || prev.area,
            city: a.city || prev.city,
            regionState: a.regionState || prev.regionState,
            postalCode: a.postalCode || prev.postalCode,
            countryCode: a.countryCode || prev.countryCode,
            landmark: a.landmark || prev.landmark,
            latitude: lat,
            longitude: lng,
            gpsAccuracyMeters: accuracy ?? prev.gpsAccuracyMeters,
            isGpsVerified: true,
          }));
          await checkServiceability(a.countryCode || countryCode, lat, lng);
          return;
        }
      } catch {
        setDraft((prev) => ({
          ...prev,
          latitude: lat,
          longitude: lng,
          gpsAccuracyMeters: accuracy ?? prev.gpsAccuracyMeters,
          isGpsVerified: true,
        }));
        setGeoError('Address lookup is unavailable. You can still confirm your pin and enter street details manually.');
      } finally {
        setReverseLoading(false);
      }
      await checkServiceability(countryCode, lat, lng);
    },
    [checkServiceability, countryCode],
  );

  const forwardGeocode = async (query: string) => {
    const trimmed = query.trim();
    if (trimmed.length < 3) return;
    setReverseLoading(true);
    setGeoError(null);
    try {
      const res = await apiFetch(
        `/api/location/geocode?address=${encodeURIComponent(trimmed)}&region=${encodeURIComponent(countryCode.toLowerCase())}`,
      );
      const data = await res.json();
      if (res.status === 429) setQuotaBlocked(true);
      if (!res.ok || !data.results?.[0]) {
        setGeoError(data.error || 'No matching address found. Try placing the pin on the map.');
        return;
      }
      const r = data.results[0];
      if (r.latitude != null && r.longitude != null) {
        setPinPos({ lat: r.latitude, lng: r.longitude });
        setDraft((prev) => ({
          ...prev,
          streetAddress: r.streetAddress || prev.streetAddress,
          area: r.area || prev.area,
          city: r.city || prev.city,
          regionState: r.regionState || prev.regionState,
          postalCode: r.postalCode || prev.postalCode,
          countryCode: r.countryCode || prev.countryCode,
          landmark: r.landmark || prev.landmark,
          latitude: r.latitude,
          longitude: r.longitude,
          isGpsVerified: true,
        }));
        await checkServiceability(r.countryCode || countryCode, r.latitude, r.longitude);
      }
    } catch {
      setGeoError('Address search failed. Please move the map pin or enter fields manually.');
    } finally {
      setReverseLoading(false);
    }
  };

  // Explicit user-triggered browser geolocation ONLY
  const handleUseCurrentLocation = () => {
    setGeoError(null);
    setAccuracyWarning(null);
    if (!navigator.geolocation) {
      setGeoError('Your browser does not support GPS location. Please choose a pin on the map or enter your address manually.');
      setMode('manual');
      return;
    }
    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        setGeoLoading(false);
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const acc = Math.round(pos.coords.accuracy);
        setPinPos({ lat, lng });
        setMode('map');
        if (acc > 150) {
          setAccuracyWarning(
            `GPS signal is approximate (±${acc} m). Please drag the pin to your exact entrance for accurate delivery.`,
          );
        }
        await reverseGeocode(lat, lng, acc);
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError('Location permission was denied. You can select a pin on the map or enter your delivery address manually.');
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError('Location signal is currently unavailable. Please search or place a pin on the map.');
        } else if (err.code === err.TIMEOUT) {
          setGeoError('GPS lookup timed out. Please retry or select your address manually.');
        } else {
          setGeoError('Could not detect your current location. Please enter your address manually.');
        }
        setMode('map');
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 },
    );
  };

  const handleSelectSaved = async (addr: SavedAddress) => {
    const nextDraft: DeliveryLocationDraft = {
      id: addr.id,
      label: addr.label,
      recipientName: addr.recipientName,
      phone: addr.phone,
      streetAddress: addr.streetAddress,
      apartment: addr.apartment,
      buildingFloor: addr.buildingFloor || '',
      area: addr.area || '',
      city: addr.city,
      regionState: addr.regionState,
      countryCode: addr.countryCode,
      postalCode: addr.postalCode,
      landmark: addr.landmark || '',
      deliveryInstructions: addr.deliveryInstructions || '',
      latitude: addr.latitude,
      longitude: addr.longitude,
      gpsAccuracyMeters: addr.gpsAccuracyMeters,
      isGpsVerified: addr.isGpsVerified,
    };
    setDraft(nextDraft);
    if (addr.latitude != null && addr.longitude != null) {
      setPinPos({ lat: addr.latitude, lng: addr.longitude });
    }
    await checkServiceability(addr.countryCode, addr.latitude, addr.longitude);
    setMode('manual');
  };

  const handleDeleteSaved = async (id: number) => {
    try {
      const res = await authFetch(`/api/addresses/${id}`, { method: 'DELETE' });
      if (res.ok) setSavedAddresses((prev) => prev.filter((a) => a.id !== id));
    } catch {
      // ignore
    }
  };

  const handleConfirm = async () => {
    if (draft.streetAddress.trim().length < 4 || draft.city.trim().length < 2) {
      setGeoError('Please enter at least a street address and city before confirming.');
      return;
    }

    let finalServiceability = serviceability;
    if (!finalServiceability) {
      try {
        const res = await apiFetch('/api/location/check-serviceability', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            serviceType,
            countryCode: draft.countryCode,
            latitude: draft.latitude,
            longitude: draft.longitude,
            storeId,
            restaurantId,
          }),
        });
        if (res.ok) {
          finalServiceability = (await res.json()) as ServiceabilityResult;
          setServiceability(finalServiceability);
        }
      } catch {
        // ignore
      }
    }

    // Persist to DB if signed in and saveToBook checked (and not already selected verbatim)
    if (isSignedIn && saveToBook && !draft.id && draft.recipientName.trim().length >= 2 && draft.phone.trim().length >= 5) {
      setSavingAddress(true);
      try {
        const res = await authFetch('/api/addresses', {
          method: 'POST',
          body: JSON.stringify({
            label: draft.label || 'Home',
            recipientName: draft.recipientName.trim(),
            phone: draft.phone.trim(),
            streetAddress: draft.streetAddress.trim(),
            apartment: draft.apartment.trim(),
            buildingFloor: draft.buildingFloor.trim(),
            area: draft.area.trim(),
            city: draft.city.trim(),
            regionState: draft.regionState.trim(),
            countryCode: draft.countryCode,
            postalCode: draft.postalCode.trim(),
            landmark: draft.landmark.trim(),
            deliveryInstructions: draft.deliveryInstructions.trim(),
            latitude: draft.latitude,
            longitude: draft.longitude,
            gpsAccuracyMeters: draft.gpsAccuracyMeters,
            isGpsVerified: draft.isGpsVerified,
            isDefaultShipping: savedAddresses.length === 0,
          }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data.address?.id) {
            onConfirm({ ...draft, id: data.address.id }, finalServiceability);
            setSavingAddress(false);
            return;
          }
        }
      } catch {
        // still allow confirming the draft for checkout
      } finally {
        setSavingAddress(false);
      }
    }

    if (!isSignedIn) {
      writeGuestDeliveryAddress(draft);
    }
    onConfirm(draft, finalServiceability);
  };

  if (!open) return null;

  const countryCfg = getCountryConfig(draft.countryCode);

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#FAF7F2] dark:bg-[#1A1512] border border-[#C9A46B]/40 rounded-[6px] max-w-2xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-20 bg-[#16120F] text-[#F7F3EC] px-5 py-4 flex items-center justify-between border-b border-[#C9A46B]/30">
          <div className="flex items-center gap-2.5">
            <MapPin className="w-4 h-4 text-[#DFC08A]" />
            <div>
              <h2 className="font-display text-lg leading-tight">{title}</h2>
              <p className="text-[11px] text-[#C9C1B4]">
                Your location is only requested when you tap below — never shared publicly.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-[4px] hover:bg-white/10 text-[#DFC08A]"
            aria-label="Close location picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-4 flex flex-wrap gap-2 border-b border-[#E5DAC8] dark:border-[#2E251E] pb-3">
          <button
            type="button"
            onClick={() => setMode('choose')}
            className={`px-3 py-1.5 text-xs rounded-[4px] border transition-colors ${
              mode === 'choose'
                ? 'bg-[#16120F] text-[#DFC08A] border-[#C9A46B]'
                : 'border-[#D4C8B8] dark:border-[#3D3027] text-[#5B4737] dark:text-[#D6D4C8]'
            }`}
          >
            Quick Options
          </button>
          <button
            type="button"
            onClick={() => setMode('map')}
            className={`px-3 py-1.5 text-xs rounded-[4px] border transition-colors ${
              mode === 'map'
                ? 'bg-[#16120F] text-[#DFC08A] border-[#C9A46B]'
                : 'border-[#D4C8B8] dark:border-[#3D3027] text-[#5B4737] dark:text-[#D6D4C8]'
            }`}
          >
            Pin on Map
          </button>
          <button
            type="button"
            onClick={() => setMode('manual')}
            className={`px-3 py-1.5 text-xs rounded-[4px] border transition-colors ${
              mode === 'manual'
                ? 'bg-[#16120F] text-[#DFC08A] border-[#C9A46B]'
                : 'border-[#D4C8B8] dark:border-[#3D3027] text-[#5B4737] dark:text-[#D6D4C8]'
            }`}
          >
            Address Details
          </button>
          {isSignedIn && (
            <button
              type="button"
              onClick={() => setMode('saved')}
              className={`px-3 py-1.5 text-xs rounded-[4px] border transition-colors ${
                mode === 'saved'
                  ? 'bg-[#16120F] text-[#DFC08A] border-[#C9A46B]'
                  : 'border-[#D4C8B8] dark:border-[#3D3027] text-[#5B4737] dark:text-[#D6D4C8]'
              }`}
            >
              Saved ({savedAddresses.length})
            </button>
          )}
        </div>

        <div className="p-5 space-y-4">
          {/* Status / Error / Accuracy Alerts */}
          {geoError && (
            <div className="flex items-start gap-2 rounded-[4px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{geoError}</span>
            </div>
          )}
          {accuracyWarning && (
            <div className="flex items-start gap-2 rounded-[4px] border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
              <Crosshair className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{accuracyWarning}</span>
            </div>
          )}

          {/* CHOOSE MODE */}
          {mode === 'choose' && (
            <div className="space-y-4">
              <div className="rounded-[4px] border border-[#E5DAC8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] p-4 space-y-1">
                <p className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                  Would you like to share your current location for delivery?
                </p>
                <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                  We use your pin strictly to check delivery availability, estimate distance, and help the courier find your entrance.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={handleUseCurrentLocation}
                  disabled={geoLoading}
                  className="p-4 rounded-[4px] border border-[#C9A46B] bg-[#16120F] text-[#F7F3EC] hover:bg-[#241E19] text-left space-y-1 transition-colors"
                >
                  <div className="flex items-center gap-2 text-[#DFC08A] font-medium text-sm">
                    {geoLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Navigation className="w-4 h-4" />}
                    Use My Current Location
                  </div>
                  <p className="text-[11px] text-[#C9C1B4]">
                    Detect GPS coordinates & verify delivery zone
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('map')}
                  className="p-4 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] hover:border-[#C9A46B] text-left space-y-1 transition-colors"
                >
                  <div className="flex items-center gap-2 text-[#16120F] dark:text-[#F7F3EC] font-medium text-sm">
                    <MapPin className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                    Select Location on Map
                  </div>
                  <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                    Search & drag pin to exact building entrance
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className="p-4 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] hover:border-[#C9A46B] text-left space-y-1 transition-colors"
                >
                  <div className="flex items-center gap-2 text-[#16120F] dark:text-[#F7F3EC] font-medium text-sm">
                    <Search className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                    Enter Address Manually
                  </div>
                  <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                    Type street, floor, landmark & instructions
                  </p>
                </button>
                {isSignedIn && (
                  <button
                    type="button"
                    onClick={() => setMode('saved')}
                    className="p-4 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] hover:border-[#C9A46B] text-left space-y-1 transition-colors"
                  >
                    <div className="flex items-center gap-2 text-[#16120F] dark:text-[#F7F3EC] font-medium text-sm">
                      <CheckCircle2 className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                      Choose Saved Address
                    </div>
                    <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                      {savedAddresses.length > 0
                        ? `${savedAddresses.length} address(es) saved to your account`
                        : 'No saved addresses yet'}
                    </p>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* MAP MODE */}
          {mode === 'map' && (
            <div className="space-y-3">
              {MAPS_API_KEY && !quotaBlocked ? (
                <APIProvider
                  apiKey={MAPS_API_KEY}
                  language="en"
                  region={countryCode.toLowerCase()}
                >
                  <PlacesAutocompleteBox
                    countryCode={draft.countryCode}
                    onSelectPlace={(p) => {
                      setPinPos({ lat: p.latitude, lng: p.longitude });
                      setDraft((prev) => ({
                        ...prev,
                        ...p,
                        isGpsVerified: true,
                      }));
                      checkServiceability(p.countryCode, p.latitude, p.longitude);
                    }}
                    fallbackSearch={forwardGeocode}
                  />
                  <div className="flex items-center justify-between text-[11px] text-[#706256] dark:text-[#A89A8A]">
                    <span>Tap map or drag pin to refine entrance.</span>
                    <button
                      type="button"
                      onClick={handleUseCurrentLocation}
                      disabled={geoLoading}
                      className="inline-flex items-center gap-1 text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                    >
                      {geoLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Crosshair className="w-3 h-3" />}
                      Re-center GPS
                    </button>
                  </div>
                  <div className="h-[280px] w-full rounded-[4px] overflow-hidden border border-[#D4C8B8] dark:border-[#3D3027]">
                    <GoogleMap
                      defaultCenter={pinPos}
                      defaultZoom={14}
                      mapId="DEMO_MAP_ID"
                      internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                      gestureHandling="greedy"
                      disableDefaultUI={false}
                      streetViewControl={false}
                      mapTypeControl={false}
                      onClick={(ev) => {
                        const latLng = ev.detail.latLng;
                        if (!latLng) return;
                        setPinPos({ lat: latLng.lat, lng: latLng.lng });
                        setAccuracyWarning(null);
                        reverseGeocode(latLng.lat, latLng.lng);
                      }}
                    >
                      <MapPanController center={pinPos} />
                      <AdvancedMarker
                        position={pinPos}
                        draggable
                        title="Delivery Location Pin"
                        onDragEnd={(ev) => {
                          const pos = ev.latLng;
                          if (!pos) return;
                          const next = { lat: pos.lat(), lng: pos.lng() };
                          setPinPos(next);
                          setAccuracyWarning(null);
                          reverseGeocode(next.lat, next.lng);
                        }}
                      >
                        <Pin background="#C9A46B" borderColor="#16120F" glyphColor="#16120F" />
                      </AdvancedMarker>
                    </GoogleMap>
                  </div>
                </APIProvider>
              ) : (
                <div className="rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] p-4 space-y-3">
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                    {quotaBlocked
                      ? 'Interactive map preview reached its temporary quota. You can still enter or search your delivery address below.'
                      : 'Interactive map key is unavailable right now. You can use GPS detection or enter your address below.'}
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={manualQuery}
                      onChange={(e) => setManualQuery(e.target.value)}
                      placeholder="Enter street address or neighborhood..."
                      className="flex-1 px-3 py-2 text-xs rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-[#FAF7F2] dark:bg-[#16120F]"
                    />
                    <button
                      type="button"
                      onClick={() => forwardGeocode(manualQuery)}
                      className="px-3 py-2 text-xs bg-[#16120F] text-[#DFC08A] rounded-[4px]"
                    >
                      Search
                    </button>
                  </div>
                </div>
              )}

              {reverseLoading && (
                <div className="flex items-center gap-2 text-xs text-[#8A653A] dark:text-[#DFC08A]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Resolving street address for selected pin...
                </div>
              )}

              <div className="rounded-[4px] border border-[#E5DAC8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] p-3 text-xs space-y-1">
                <p className="font-medium text-[#16120F] dark:text-[#F7F3EC]">
                  {draft.streetAddress || 'No street selected yet — tap the map or search above'}
                </p>
                <p className="text-[#706256] dark:text-[#A89A8A]">
                  {[draft.area, draft.city, draft.regionState, draft.postalCode].filter(Boolean).join(', ') ||
                    `Coordinates: ${pinPos.lat.toFixed(4)}, ${pinPos.lng.toFixed(4)}`}
                </p>
                <button
                  type="button"
                  onClick={() => setMode('manual')}
                  className="text-[#8A653A] dark:text-[#DFC08A] underline text-[11px] pt-1"
                >
                  Edit building, floor, landmark & delivery instructions
                </button>
              </div>
            </div>
          )}

          {/* MANUAL / DETAILS FORM */}
          {mode === 'manual' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {['Home', 'Work', 'Other'].map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => setDraft((prev) => ({ ...prev, label: lbl }))}
                    className={`px-3 py-1 text-xs rounded-[4px] border ${
                      draft.label === lbl
                        ? 'bg-[#16120F] text-[#DFC08A] border-[#C9A46B]'
                        : 'border-[#D4C8B8] dark:border-[#3D3027] text-[#5B4737] dark:text-[#D6D4C8]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
                {draft.isGpsVerified && (
                  <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] rounded-[4px] bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                    <CheckCircle2 className="w-3 h-3" />
                    GPS Pin Attached
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <input
                  value={draft.recipientName}
                  onChange={(e) => setDraft((p) => ({ ...p, recipientName: e.target.value }))}
                  placeholder="Recipient Full Name *"
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.phone}
                  onChange={(e) => setDraft((p) => ({ ...p, phone: e.target.value }))}
                  placeholder={`Phone (${countryCfg.phonePlaceholder}) *`}
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.streetAddress}
                  onChange={(e) => setDraft((p) => ({ ...p, streetAddress: e.target.value }))}
                  placeholder="Street Address / House # *"
                  className="sm:col-span-2 px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.apartment}
                  onChange={(e) => setDraft((p) => ({ ...p, apartment: e.target.value }))}
                  placeholder="Apartment / Suite / Flat"
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.buildingFloor}
                  onChange={(e) => setDraft((p) => ({ ...p, buildingFloor: e.target.value }))}
                  placeholder="Building / Floor"
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.area}
                  onChange={(e) => setDraft((p) => ({ ...p, area: e.target.value }))}
                  placeholder="Area / Block / Neighborhood"
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.city}
                  onChange={(e) => setDraft((p) => ({ ...p, city: e.target.value }))}
                  placeholder="City *"
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.regionState}
                  onChange={(e) => setDraft((p) => ({ ...p, regionState: e.target.value }))}
                  placeholder="State / Province / Region"
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.postalCode}
                  onChange={(e) => setDraft((p) => ({ ...p, postalCode: e.target.value }))}
                  placeholder={`${countryCfg.postalLabel}${draft.isGpsVerified ? ' (optional)' : ''}`}
                  className="px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <input
                  value={draft.landmark}
                  onChange={(e) => setDraft((p) => ({ ...p, landmark: e.target.value }))}
                  placeholder="Nearby Landmark (optional)"
                  className="sm:col-span-2 px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
                <textarea
                  value={draft.deliveryInstructions}
                  onChange={(e) => setDraft((p) => ({ ...p, deliveryInstructions: e.target.value }))}
                  rows={2}
                  placeholder="Delivery instructions (e.g. gate code, ring bell twice, call on arrival)"
                  className="sm:col-span-2 px-3 py-2 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#16120F]"
                />
              </div>

              {isSignedIn && !draft.id && (
                <label className="flex items-center gap-2 text-xs text-[#5B4737] dark:text-[#D6D4C8] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveToBook}
                    onChange={(e) => setSaveToBook(e.target.checked)}
                    className="accent-[#8A653A]"
                  />
                  Save this address to my account for faster checkout
                </label>
              )}
            </div>
          )}

          {/* SAVED ADDRESSES MODE */}
          {mode === 'saved' && (
            <div className="space-y-2.5">
              {loadingSaved ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#706256]">
                  <Loader2 className="w-4 h-4 animate-spin" /> Loading saved addresses...
                </div>
              ) : savedAddresses.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#706256] dark:text-[#A89A8A]">
                  No saved addresses yet. Add one via GPS, Map Pin, or Manual entry.
                </p>
              ) : (
                savedAddresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="p-3 rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] bg-white dark:bg-[#1E1915] flex items-start justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectSaved(addr)}
                      className="text-left flex-1 space-y-0.5"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">{addr.label}</span>
                        {addr.isGpsVerified && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-[2px] bg-emerald-500/15 text-emerald-800 dark:text-emerald-300">
                            GPS Verified
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#5B4737] dark:text-[#D6D4C8]">
                        {addr.streetAddress}
                        {addr.apartment ? `, ${addr.apartment}` : ''}
                        {addr.buildingFloor ? `, ${addr.buildingFloor}` : ''}
                      </p>
                      <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                        {[addr.area, addr.city, addr.countryCode].filter(Boolean).join(' · ')}
                        {addr.landmark ? ` · Near ${addr.landmark}` : ''}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(addr.id)}
                      className="p-1.5 text-[#706256] hover:text-red-600"
                      aria-label={`Delete ${addr.label}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* LIVE SERVICEABILITY BANNER */}
          {checkingService && (
            <div className="flex items-center gap-2 text-xs text-[#706256] dark:text-[#A89A8A]">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Checking delivery coverage...
            </div>
          )}
          {serviceability && !checkingService && (
            <div
              className={`rounded-[4px] border px-3 py-2.5 text-xs space-y-1 ${
                serviceability.serviceable
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                  : 'border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200'
              }`}
            >
              <div className="flex items-center gap-1.5 font-medium">
                {serviceability.serviceable ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {serviceability.serviceable ? 'Delivery Available' : 'Outside Delivery Zone'}
                  {serviceability.distanceKm != null ? ` · ${serviceability.distanceKm.toFixed(1)} km` : ''}
                </span>
              </div>
              <p className="text-[11px] opacity-90">{serviceability.reason}</p>
              {serviceability.deliveryWindow && serviceability.serviceable && (
                <p className="text-[11px] opacity-80">Window: {serviceability.deliveryWindow}</p>
              )}
              {serviceability.alternatives && serviceability.alternatives.length > 0 && (
                <p className="text-[11px] opacity-90 pt-1">
                  Nearby available: {serviceability.alternatives.map((a) => `${a.name} (${a.distanceKm?.toFixed(1)} km)`).join(', ')}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="sticky bottom-0 bg-[#FAF7F2] dark:bg-[#1A1512] border-t border-[#E5DAC8] dark:border-[#2E251E] px-5 py-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs rounded-[4px] border border-[#D4C8B8] dark:border-[#3D3027] text-[#5B4737] dark:text-[#D6D4C8]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={savingAddress || (draft.streetAddress.trim().length < 4 && mode !== 'map')}
            className="vintora-btn-gold px-5 py-2 text-xs disabled:opacity-50"
          >
            {savingAddress ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
            Confirm Delivery Location
          </button>
        </div>
      </div>
    </div>
  );
}
