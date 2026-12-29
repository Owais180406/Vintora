/**
 * Shared math and unit conversion helpers for Vintora Grocery, Food & Delivery.
 * Used identically on both server (Express) and client (React).
 */

export const MAX_GROCERY_WEIGHT_GRAMS = 100_000; // 100 kg max per weight-based product per order
export const MIN_GROCERY_WEIGHT_GRAMS = 100; // 100 g minimum for custom weight entry
export const MAX_GROCERY_WEIGHT_KG = 100;

export const GROCERY_WEIGHT_PRESETS_GRAMS: Array<{ grams: number; label: string }> = [
  { grams: 250, label: '250 g' },
  { grams: 500, label: '500 g' },
  { grams: 750, label: '750 g' },
  { grams: 1000, label: '1 kg' },
  { grams: 1500, label: '1.5 kg' },
  { grams: 2000, label: '2 kg' },
  { grams: 5000, label: '5 kg' },
  { grams: 10000, label: '10 kg' },
  { grams: 25000, label: '25 kg' },
  { grams: 50000, label: '50 kg' },
  { grams: 100000, label: '100 kg' },
];

/**
 * Formats grams into clean human-readable g / kg label.
 * Examples: 250 -> "250 g", 500 -> "500 g", 1000 -> "1 kg", 1500 -> "1.5 kg"
 */
export function formatGramsLabel(grams: number): string {
  const safe = Math.max(0, Math.round(grams));
  if (safe < 1000) return `${safe} g`;
  const kg = safe / 1000;
  const formatted = Number.isInteger(kg) ? String(kg) : kg.toFixed(kg % 0.1 === 0 ? 1 : 2).replace(/\.?0+$/, '');
  return `${formatted} kg`;
}

/**
 * Parse a weight label like "500 g", "1.5 kg", "250g" into grams.
 * Returns null if not a recognizable weight label.
 */
export function parseWeightLabelToGrams(label?: string | null): number | null {
  if (!label) return null;
  const trimmed = label.trim().toLowerCase();
  const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|gram|grams|kilogram|kilograms)$/);
  if (!match) return null;
  const value = Number.parseFloat(match[1]!);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[2]!;
  if (unit.startsWith('k')) return Math.round(value * 1000);
  return Math.round(value);
}

/**
 * Compute price in cents given a base unit price (in baseUnitLabel, e.g. "500 g" or "1 kg" or "2 kg")
 * and requested grams. Uses exact linear proportion rounded to nearest cent.
 */
export function computeWeightPriceCents(
  basePriceUsdCents: number,
  baseUnitLabel: string,
  requestedGrams: number,
): number {
  const baseGrams = parseWeightLabelToGrams(baseUnitLabel) ?? 1000;
  const ratio = Math.max(MIN_GROCERY_WEIGHT_GRAMS, requestedGrams) / baseGrams;
  return Math.max(10, Math.round(basePriceUsdCents * ratio));
}

/**
 * Validate custom weight in grams.
 */
export function validateGroceryWeightGrams(grams: number): { ok: true; grams: number } | { ok: false; error: string } {
  if (!Number.isFinite(grams) || grams <= 0) {
    return { ok: false, error: 'Please enter a valid positive weight.' };
  }
  const rounded = Math.round(grams);
  if (rounded < MIN_GROCERY_WEIGHT_GRAMS) {
    return { ok: false, error: `Minimum order weight is ${MIN_GROCERY_WEIGHT_GRAMS} g (0.1 kg).` };
  }
  if (rounded > MAX_GROCERY_WEIGHT_GRAMS) {
    return { ok: false, error: `Maximum ${MAX_GROCERY_WEIGHT_KG} kg per weight-based grocery item per order.` };
  }
  return { ok: true, grams: rounded };
}

/**
 * Great-circle Haversine distance in kilometers between two lat/lng points.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

export function isValidCoordinatePair(lat?: number | null, lng?: number | null): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}
