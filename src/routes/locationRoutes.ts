import { Router, type Request, type Response } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { getCleanEnv } from '../lib/env.ts';
import { foodRestaurants, freshStores } from '../db/schema.ts';
import { haversineDistanceKm, isValidCoordinatePair } from '../lib/locationUtils.ts';

export const locationRouter = Router();

interface GeocodeComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface ParsedGeocode {
  formattedAddress: string;
  streetAddress: string;
  area: string;
  city: string;
  regionState: string;
  postalCode: string;
  countryCode: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
}

function parseGoogleGeocodeResult(result: {
  formatted_address?: string;
  address_components?: GeocodeComponent[];
  geometry?: { location?: { lat?: number; lng?: number } };
}): ParsedGeocode {
  const comps = result.address_components ?? [];
  const find = (...types: string[]) => comps.find((c) => types.some((t) => c.types.includes(t)));

  const streetNumber = find('street_number')?.long_name ?? '';
  const route = find('route')?.long_name ?? '';
  const premise = find('premise', 'subpremise')?.long_name ?? '';
  const neighborhood = find('neighborhood', 'sublocality_level_2', 'sublocality_level_1', 'sublocality')?.long_name ?? '';
  const city =
    find('locality')?.long_name ||
    find('postal_town')?.long_name ||
    find('administrative_area_level_2')?.long_name ||
    neighborhood ||
    '';
  const regionState = find('administrative_area_level_1')?.long_name ?? '';
  const postalCode = find('postal_code')?.long_name ?? '';
  const countryCode = (find('country')?.short_name ?? '').toUpperCase();
  const landmark = find('point_of_interest', 'establishment', 'landmark')?.long_name ?? '';

  const streetParts = [premise, streetNumber, route].filter(Boolean);
  const streetAddress = streetParts.length > 0 ? streetParts.join(' ') : (result.formatted_address?.split(',')[0]?.trim() ?? '');

  return {
    formattedAddress: result.formatted_address ?? '',
    streetAddress,
    area: neighborhood,
    city,
    regionState,
    postalCode,
    countryCode,
    landmark,
    latitude: typeof result.geometry?.location?.lat === 'number' ? result.geometry.location.lat : null,
    longitude: typeof result.geometry?.location?.lng === 'number' ? result.geometry.location.lng : null,
  };
}

function getMapsApiKey(): string {
  return getCleanEnv('GOOGLE_MAPS_SERVER_KEY') || getCleanEnv('VITE_GOOGLE_MAPS_API_KEY');
}

// GET /api/location/reverse-geocode?lat=..&lng=..
locationRouter.get('/reverse-geocode', async (req: Request, res: Response) => {
  const lat = Number(req.query['lat']);
  const lng = Number(req.query['lng']);
  if (!isValidCoordinatePair(lat, lng)) {
    res.status(400).json({ error: 'Provide valid numeric lat and lng coordinates.' });
    return;
  }

  const apiKey = getMapsApiKey();
  if (!apiKey) {
    res.status(503).json({
      error: 'Geocoding service is not configured on this server. You can enter your address manually.',
      code: 'GEOCODING_UNCONFIGURED',
    });
    return;
  }

  try {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('latlng', `${lat},${lng}`);
    url.searchParams.set('key', apiKey);

    const response = await fetch(url.toString(), { signal: AbortSignal.timeout(7000) });
    if (response.status === 429) {
      res.status(429).json({
        error: 'Location lookup limit reached. Please enter or adjust your address manually.',
        code: 'QUOTA_EXCEEDED',
      });
      return;
    }

    const data = (await response.json()) as {
      status?: string;
      error_message?: string;
      results?: Array<{
        formatted_address?: string;
        address_components?: GeocodeComponent[];
        geometry?: { location?: { lat?: number; lng?: number } };
      }>;
    };

    if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
      res.status(429).json({
        error: 'Location lookup limit reached. Please enter your address manually.',
        code: 'QUOTA_EXCEEDED',
      });
      return;
    }

    if (data.status === 'ZERO_RESULTS' || !data.results || data.results.length === 0) {
      res.status(404).json({
        error: 'No readable street address was found at this pin. Please move the pin or enter your address manually.',
        code: 'ZERO_RESULTS',
      });
      return;
    }

    if (data.status !== 'OK') {
      res.status(502).json({
        error: 'Reverse geocoding could not verify this pin right now. You may confirm or type your address manually.',
        code: data.status ?? 'GEOCODE_ERROR',
      });
      return;
    }

    const parsed = parseGoogleGeocodeResult(data.results[0]!);
    res.json({
      address: {
        ...parsed,
        latitude: lat,
        longitude: lng,
      },
    });
  } catch (error) {
    console.error('Reverse geocode proxy failed:', error);
    res.status(502).json({
      error: 'Could not reach the address lookup service. Please enter your address manually.',
      code: 'NETWORK_ERROR',
    });
  }
});

// GET /api/location/geocode?address=...&region=...
locationRouter.get('/geocode', async (req: Request, res: Response) => {
  const query = typeof req.query['address'] === 'string' ? req.query['address'].trim() : '';
  const region = typeof req.query['region'] === 'string' ? req.query['region'].trim().toLowerCase() : '';
  if (query.length < 3 || query.length > 240) {
    res.status(400).json({ error: 'Enter at least 3 characters to locate an address.' });
    return;
  }

  const apiKey = getMapsApiKey();
  if (!apiKey) {
    res.status(503).json({
      error: 'Geocoding service is not configured on this server.',
      code: 'GEOCODING_UNCONFIGURED',
    });
    return;
  }

  try {
    const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
    url.searchParams.set('address', query);
    if (/^[a-z]{2}$/.test(region)) url.searchParams.set('region', region);
    url.searchParams.set('key', apiKey);

    const response = await fetch(url.toString(), { signal: AbortSignal.timeout(7000) });
    if (response.status === 429) {
      res.status(429).json({
        error: 'Location lookup limit reached. Please try again shortly or place the pin manually.',
        code: 'QUOTA_EXCEEDED',
      });
      return;
    }

    const data = (await response.json()) as {
      status?: string;
      results?: Array<{
        formatted_address?: string;
        address_components?: GeocodeComponent[];
        geometry?: { location?: { lat?: number; lng?: number } };
      }>;
    };

    if (data.status === 'OVER_QUERY_LIMIT' || data.status === 'OVER_DAILY_LIMIT') {
      res.status(429).json({ error: 'Location lookup limit reached.', code: 'QUOTA_EXCEEDED' });
      return;
    }

    if (data.status === 'ZERO_RESULTS' || !data.results || data.results.length === 0) {
      res.status(404).json({ error: 'Address not found. Try a nearby street or landmark.', code: 'ZERO_RESULTS' });
      return;
    }

    if (data.status !== 'OK') {
      res.status(502).json({ error: 'Address search is temporarily unavailable.', code: data.status ?? 'GEOCODE_ERROR' });
      return;
    }

    res.json({
      results: data.results.slice(0, 5).map(parseGoogleGeocodeResult),
    });
  } catch (error) {
    console.error('Geocode proxy failed:', error);
    res.status(502).json({ error: 'Could not reach the address lookup service.', code: 'NETWORK_ERROR' });
  }
});

const serviceabilitySchema = z.object({
  serviceType: z.enum(['grocery', 'food', 'marketplace']),
  countryCode: z.string().min(2).max(4).default('US'),
  latitude: z.number().min(-90).max(90).nullable().optional(),
  longitude: z.number().min(-180).max(180).nullable().optional(),
  storeId: z.number().int().positive().optional(),
  restaurantId: z.number().int().positive().optional(),
});

// POST /api/location/check-serviceability
locationRouter.post('/check-serviceability', async (req: Request, res: Response) => {
  const parsed = serviceabilitySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid serviceability check payload.' });
    return;
  }

  const { serviceType, countryCode, latitude, longitude, storeId, restaurantId } = parsed.data;
  const code = countryCode.toUpperCase();
  const hasCoords = isValidCoordinatePair(latitude, longitude);

  try {
    if (serviceType === 'marketplace') {
      const supportedLocal = ['PK', 'IN', 'US', 'GB', 'AE'].includes(code);
      res.json({
        serviceable: true,
        serviceType: 'marketplace',
        distanceKm: null,
        radiusKm: null,
        estimatedDeliveryFeeUsdCents: supportedLocal ? 800 : 1800,
        deliveryWindow: supportedLocal ? '2–6 business days (regional courier)' : '7–14 business days (cross-border)',
        providerName: 'Vintora Global Marketplace',
        reason: supportedLocal
          ? `Regional marketplace shipping is supported in ${code}.`
          : `International cross-border shipping is available to ${code}; duties/taxes may apply.`,
        alternatives: [],
      });
      return;
    }

    if (serviceType === 'grocery') {
      const stores = await db
        .select()
        .from(freshStores)
        .where(eq(freshStores.countryCode, code));

      if (stores.length === 0) {
        res.json({
          serviceable: false,
          serviceType: 'grocery',
          distanceKm: null,
          radiusKm: null,
          estimatedDeliveryFeeUsdCents: null,
          deliveryWindow: 'Unavailable',
          reason: `Grocery delivery is not yet active in ${code}. Try Pickup or switch country.`,
          alternatives: [],
        });
        return;
      }

      const targetStore = (storeId ? stores.find((s) => s.id === storeId) : stores[0]) ?? stores[0]!;
      if (!hasCoords || targetStore.latitude == null || targetStore.longitude == null) {
        res.json({
          serviceable: true,
          serviceType: 'grocery',
          distanceKm: null,
          radiusKm: targetStore.serviceRadiusKm,
          estimatedDeliveryFeeUsdCents: 350,
          deliveryWindow: targetStore.deliveryWindow,
          providerName: targetStore.name,
          reason: `Serving ${targetStore.city}. Share a GPS pin for exact distance verification.`,
          alternatives: [],
        });
        return;
      }

      const dist = haversineDistanceKm(latitude!, longitude!, targetStore.latitude, targetStore.longitude);
      const serviceable = dist <= targetStore.serviceRadiusKm;
      const feeCents = serviceable ? (dist > 15 ? 550 : dist > 7 ? 450 : 350) : null;

      res.json({
        serviceable,
        serviceType: 'grocery',
        distanceKm: dist,
        radiusKm: targetStore.serviceRadiusKm,
        estimatedDeliveryFeeUsdCents: feeCents,
        deliveryWindow: targetStore.deliveryWindow,
        providerName: targetStore.name,
        reason: serviceable
          ? `Delivery available — ${dist.toFixed(1)} km from ${targetStore.name} (within ${targetStore.serviceRadiusKm} km radius).`
          : `Outside ${targetStore.name}'s ${targetStore.serviceRadiusKm} km delivery zone (${dist.toFixed(1)} km away). Try Pickup or another pin.`,
        alternatives: [],
      });
      return;
    }

    // serviceType === 'food'
    const rests = await db
      .select()
      .from(foodRestaurants)
      .where(eq(foodRestaurants.countryCode, code));

    if (rests.length === 0) {
      res.json({
        serviceable: false,
        serviceType: 'food',
        distanceKm: null,
        radiusKm: null,
        estimatedDeliveryFeeUsdCents: null,
        deliveryWindow: 'Unavailable',
        reason: `No restaurants are currently active for delivery in ${code}.`,
        alternatives: [],
      });
      return;
    }

    const targetRest = (restaurantId ? rests.find((r) => r.id === restaurantId) : rests[0]) ?? rests[0]!;
    if (!targetRest.deliveryEnabled) {
      res.json({
        serviceable: false,
        serviceType: 'food',
        distanceKm: null,
        radiusKm: targetRest.deliveryRadiusKm,
        estimatedDeliveryFeeUsdCents: null,
        deliveryWindow: 'Pickup only',
        providerName: targetRest.name,
        reason: `${targetRest.name} currently offers pickup or dine-in reservations only.`,
        alternatives: [],
      });
      return;
    }

    if (!hasCoords || targetRest.latitude == null || targetRest.longitude == null) {
      res.json({
        serviceable: true,
        serviceType: 'food',
        distanceKm: null,
        radiusKm: targetRest.deliveryRadiusKm,
        estimatedDeliveryFeeUsdCents: 299,
        deliveryWindow: `~${targetRest.avgPrepMins + 15} mins prep + dispatch (preview)`,
        providerName: targetRest.name,
        reason: `Serving ${targetRest.city}. Share a GPS pin to confirm exact delivery range.`,
        alternatives: [],
      });
      return;
    }

    const dist = haversineDistanceKm(latitude!, longitude!, targetRest.latitude, targetRest.longitude);
    const serviceable = dist <= targetRest.deliveryRadiusKm;
    const feeCents = serviceable ? (dist > 10 ? 499 : dist > 5 ? 399 : 299) : null;

    const alternatives = !serviceable
      ? rests
          .filter((r) => r.id !== targetRest.id && r.deliveryEnabled && r.latitude != null && r.longitude != null)
          .map((r) => ({
            id: r.id,
            name: r.name,
            city: r.city,
            distanceKm: haversineDistanceKm(latitude!, longitude!, r.latitude!, r.longitude!),
            radiusKm: r.deliveryRadiusKm,
          }))
          .filter((r) => r.distanceKm != null && r.distanceKm <= r.radiusKm)
          .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
          .slice(0, 3)
      : [];

    res.json({
      serviceable,
      serviceType: 'food',
      distanceKm: dist,
      radiusKm: targetRest.deliveryRadiusKm,
      estimatedDeliveryFeeUsdCents: feeCents,
      deliveryWindow: `~${targetRest.avgPrepMins + Math.min(35, Math.round(dist * 2.5))} mins prep + transit (preview)`,
      providerName: targetRest.name,
      reason: serviceable
        ? `Delivery available — ${dist.toFixed(1)} km from ${targetRest.name} (within ${targetRest.deliveryRadiusKm} km radius).`
        : `Outside ${targetRest.name}'s ${targetRest.deliveryRadiusKm} km delivery radius (${dist.toFixed(1)} km away). Try Pickup or a nearby restaurant.`,
      alternatives,
    });
  } catch (error) {
    console.error('Serviceability check failed:', error);
    res.status(500).json({ error: 'Could not check delivery availability right now.' });
  }
});
