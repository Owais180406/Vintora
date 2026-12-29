import crypto from 'crypto';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  foodMenuItems,
  foodOrderItems,
  foodOrders,
  foodReservations,
  foodRestaurants,
  freshItems,
  freshOrderItems,
  freshOrders,
  freshStores,
} from '../db/schema.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { recordAuditLog, upsertUserByUid } from '../db/queries.ts';
import {
  computeWeightPriceCents,
  formatGramsLabel,
  haversineDistanceKm,
  isValidCoordinatePair,
  validateGroceryWeightGrams,
} from '../lib/locationUtils.ts';
import type {
  FoodAddonOption,
  FoodSizeOption,
  FreshFulfillmentType,
  FreshUnitType,
  FreshWeightOption,
} from '../types.ts';

async function resolveDbUser(req: AuthRequest) {
  const principal = req.user!;
  return upsertUserByUid(
    principal.uid,
    principal.email,
    principal.name ?? null,
    principal.picture ?? null,
  );
}

export const superAppRouter = Router();

export const FRESH_DEPARTMENTS: Array<{ slug: string; label: string; group: string }> = [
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

export const FOOD_CATEGORIES: Array<{ slug: string; label: string }> = [
  { slug: 'all', label: 'All Dining' },
  { slug: 'fine_dining', label: 'Fine Dining' },
  { slug: 'casual', label: 'Casual & Gastropub' },
  { slug: 'cafe_bakery', label: 'Cafés & Bakeries' },
  { slug: 'bbq_grill', label: 'BBQ & Charcoal Grill' },
  { slug: 'regional', label: 'Regional Heritage' },
];

const FULFILLMENT_FEE_USD_CENTS: Record<FreshFulfillmentType, number> = {
  fresh_grocery: 350,
  packaged_pantry: 450,
  household: 650,
  appliance: 1800,
  furniture: 2900,
};

function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
}

function genRef(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

function parseDateIso(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime());
}

function buildTimeSlots(openHour: number, closeHour: number): string[] {
  const start = Math.max(0, Math.min(23, openHour));
  const end = Math.max(start + 1, Math.min(23, closeHour));
  const slots: string[] = [];
  for (let h = start; h <= end; h++) {
    slots.push(`${String(h).padStart(2, '0')}:00`);
    if (h < end) slots.push(`${String(h).padStart(2, '0')}:30`);
  }
  return slots;
}

function formatFreshItem(row: typeof freshItems.$inferSelect) {
  const parsedImages = safeJsonParse<string[]>(row.imagesJson, []);
  const images = parsedImages.length > 0 ? parsedImages : row.imageUrl ? [row.imageUrl] : [];
  return {
    id: row.id,
    storeId: row.storeId,
    countryCode: row.countryCode,
    name: row.name,
    category: row.category,
    department: row.department,
    fulfillmentType: row.fulfillmentType as FreshFulfillmentType,
    brand: row.brand,
    modelNumber: row.modelNumber,
    unitType: (row.unitType || 'unit') as FreshUnitType,
    unitLabel: row.unitLabel,
    baseUnitLabel: row.baseUnitLabel || row.unitLabel,
    minQty: row.minQty ?? 1,
    maxQty: row.maxQty ?? 100,
    allowCustomWeight: Boolean(row.allowCustomWeight),
    priceUsdCents: row.priceUsdCents,
    freshnessNote: row.freshnessNote,
    warrantyLabel: row.warrantyLabel,
    returnPolicy: row.returnPolicy,
    storageNote: row.storageNote,
    weightOptions: safeJsonParse<FreshWeightOption[]>(row.weightOptionsJson, []),
    specs: safeJsonParse<Record<string, string>>(row.specsJson, {}),
    imageUrl: row.imageUrl,
    images,
    stockQty: row.stockQty,
    isOrganic: row.isOrganic,
    inStock: row.inStock && row.stockQty > 0,
    isDemoData: row.isDemoData,
  };
}

function formatMenuItem(row: typeof foodMenuItems.$inferSelect) {
  return {
    id: row.id,
    restaurantId: row.restaurantId,
    name: row.name,
    category: row.category,
    description: row.description,
    priceUsdCents: row.priceUsdCents,
    imageUrl: row.imageUrl,
    sizes: safeJsonParse<FoodSizeOption[]>(row.sizesJson, []),
    addons: safeJsonParse<FoodAddonOption[]>(row.addonsJson, []),
    isCombo: row.isCombo,
    dietaryTag: row.dietaryTag,
    available: row.available,
  };
}

function formatRestaurant(
  row: typeof foodRestaurants.$inferSelect,
  menuRows: Array<typeof foodMenuItems.$inferSelect>,
) {
  return {
    id: row.id,
    ownerUserId: row.ownerUserId,
    countryCode: row.countryCode,
    city: row.city,
    name: row.name,
    slug: row.slug,
    cuisine: row.cuisine,
    categorySlug: row.categorySlug,
    hoursLabel: row.hoursLabel,
    address: row.address,
    phone: row.phone,
    latitude: row.latitude ?? null,
    longitude: row.longitude ?? null,
    deliveryRadiusKm: row.deliveryRadiusKm ?? 18,
    openHour: row.openHour,
    closeHour: row.closeHour,
    priceTier: row.priceTier,
    deliveryPartnerNote: row.deliveryPartnerNote,
    description: row.description,
    policyNote: row.policyNote,
    avgPrepMins: row.avgPrepMins,
    reservationEnabled: row.reservationEnabled,
    deliveryEnabled: row.deliveryEnabled,
    pickupEnabled: row.pickupEnabled,
    maxGuestsPerSlot: row.maxGuestsPerSlot,
    slotDurationMins: row.slotDurationMins,
    indoorTables: row.indoorTables,
    outdoorTables: row.outdoorTables,
    smokingAvailable: row.smokingAvailable,
    gallery: safeJsonParse<string[]>(row.galleryJson, []),
    status: row.status,
    isDemoData: row.isDemoData,
    menuItems: menuRows.filter((m) => m.restaurantId === row.id).map(formatMenuItem),
  };
}

// ============================================================
// VINTORA FRESH — Catalog, Dedicated Fulfillment Orders
// ============================================================

superAppRouter.get('/fresh', async (req: Request, res: Response) => {
  try {
    const code = typeof req.query['country'] === 'string' ? req.query['country'].toUpperCase() : 'US';
    const department = typeof req.query['department'] === 'string' ? req.query['department'] : 'all';
    const fulfillmentFilter = typeof req.query['fulfillmentType'] === 'string' ? req.query['fulfillmentType'] : 'all';
    const brandFilter = typeof req.query['brand'] === 'string' ? req.query['brand'].trim().toLowerCase() : '';
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';
    const inStockOnly = req.query['inStock'] === 'true';
    const sort = typeof req.query['sort'] === 'string' ? req.query['sort'] : 'featured';
    const minPriceCents = req.query['minPrice'] ? Number(req.query['minPrice']) : null;
    const maxPriceCents = req.query['maxPrice'] ? Number(req.query['maxPrice']) : null;

    const stores = await db
      .select()
      .from(freshStores)
      .where(eq(freshStores.countryCode, code));
    const storeById = new Map(stores.map((s) => [s.id, s]));

    const allItemRows = await db
      .select()
      .from(freshItems)
      .where(eq(freshItems.countryCode, code));

    const allItems = allItemRows.map(formatFreshItem);
    const brands = Array.from(new Set(allItems.map((i) => i.brand).filter(Boolean))).sort();

    // Build real Brand Discovery cards directly from catalog records in this market
    const brandGroup = new Map<
      string,
      {
        brand: string;
        itemCount: number;
        inStockCount: number;
        thumbnailUrl: string;
        categories: Set<string>;
        departments: Set<string>;
        isPreview: boolean;
        minPriceUsdCents: number;
      }
    >();
    for (const item of allItems) {
      if (!item.brand) continue;
      const existing = brandGroup.get(item.brand);
      if (existing) {
        existing.itemCount += 1;
        if (item.inStock) existing.inStockCount += 1;
        existing.categories.add(item.category);
        existing.departments.add(item.department);
        existing.minPriceUsdCents = Math.min(existing.minPriceUsdCents, item.priceUsdCents);
      } else {
        brandGroup.set(item.brand, {
          brand: item.brand,
          itemCount: 1,
          inStockCount: item.inStock ? 1 : 0,
          thumbnailUrl: item.imageUrl,
          categories: new Set([item.category]),
          departments: new Set([item.department]),
          isPreview: item.isDemoData || /preview|onboarding/i.test(item.brand),
          minPriceUsdCents: item.priceUsdCents,
        });
      }
    }
    const brandCards = Array.from(brandGroup.values())
      .map((b) => ({
        brand: b.brand,
        displayName: b.brand.replace(/\s*\(Preview(?:\s*\/\s*Onboarding)?\)\s*/gi, '').trim(),
        itemCount: b.itemCount,
        inStockCount: b.inStockCount,
        thumbnailUrl: b.thumbnailUrl,
        categories: Array.from(b.categories).slice(0, 3),
        departments: Array.from(b.departments),
        isPreview: b.isPreview,
        minPriceUsdCents: b.minPriceUsdCents,
      }))
      .sort((a, b) => b.itemCount - a.itemCount || a.displayName.localeCompare(b.displayName));

    let filtered = allItems.filter((item) => {
      if (department !== 'all' && item.department !== department) return false;
      if (fulfillmentFilter !== 'all' && item.fulfillmentType !== fulfillmentFilter) return false;
      if (brandFilter && !item.brand.toLowerCase().includes(brandFilter)) return false;
      if (inStockOnly && !item.inStock) return false;
      if (minPriceCents !== null && Number.isFinite(minPriceCents) && item.priceUsdCents < minPriceCents) return false;
      if (maxPriceCents !== null && Number.isFinite(maxPriceCents) && item.priceUsdCents > maxPriceCents) return false;
      if (q) {
        const store = storeById.get(item.storeId);
        const hay = `${item.name} ${item.category} ${item.department} ${item.brand} ${item.modelNumber} ${item.freshnessNote} ${store?.name ?? ''} ${store?.city ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sort === 'price_asc') filtered = [...filtered].sort((a, b) => a.priceUsdCents - b.priceUsdCents);
    else if (sort === 'price_desc') filtered = [...filtered].sort((a, b) => b.priceUsdCents - a.priceUsdCents);
    else if (sort === 'name_asc') filtered = [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    else if (sort === 'popular') filtered = [...filtered].sort((a, b) => b.stockQty - a.stockQty || a.name.localeCompare(b.name));
    else if (sort === 'relevance' && q) {
      filtered = [...filtered].sort((a, b) => {
        const aScore = (a.brand.toLowerCase().includes(q) ? 4 : 0) + (a.name.toLowerCase().includes(q) ? 3 : 0);
        const bScore = (b.brand.toLowerCase().includes(q) ? 4 : 0) + (b.name.toLowerCase().includes(q) ? 3 : 0);
        return bScore - aScore || a.name.localeCompare(b.name);
      });
    }

    const storePayload = stores.map((s) => ({
      ...s,
      items: filtered.filter((i) => i.storeId === s.id),
    }));

    const suggestions = q
      ? allItems
          .filter((i) => {
            const hay = `${i.name} ${i.brand} ${i.category}`.toLowerCase();
            return hay.includes(q);
          })
          .slice(0, 6)
          .map((i) => ({
            id: i.id,
            name: i.name,
            brand: i.brand,
            category: i.category,
            priceUsdCents: i.priceUsdCents,
            imageUrl: i.imageUrl,
            inStock: i.inStock,
          }))
      : [];

    res.json({
      countryCode: code,
      isDemoPreview: true,
      notice:
        'Regional grocery, kitchen & appliance preview catalog. Brands labeled Preview / Onboarding illustrate local assortment slots until authorized sellers publish live inventory.',
      departments: FRESH_DEPARTMENTS,
      brands,
      brandCards,
      suggestions,
      stores: storePayload,
      items: filtered,
    });
  } catch (error) {
    console.error('Load Fresh failed:', error);
    res.status(500).json({ error: 'Could not load grocery and kitchen directory.' });
  }
});

// Admin Grocery Listing Management (authorized admins & verified sellers only)
const adminFreshItemSchema = z.object({
  countryCode: z.string().min(2).max(4),
  name: z.string().trim().min(3).max(160),
  brand: z.string().trim().min(2).max(120),
  brandAuthorizedConfirmed: z.literal(true, {
    message: 'Confirm brand authorization before publishing a listing.',
  }),
  category: z.string().trim().min(2).max(80),
  department: z.string().trim().min(2).max(60),
  fulfillmentType: z.enum(['fresh_grocery', 'packaged_pantry', 'appliance', 'household', 'furniture']).default('packaged_pantry'),
  unitType: z.enum(['weight', 'volume', 'count', 'unit']).default('unit'),
  unitLabel: z.string().trim().min(1).max(40).default('1 unit'),
  priceUsdCents: z.number().int().min(10).max(50000000),
  stockQty: z.number().int().min(0).max(100000).default(25),
  freshnessNote: z.string().trim().max(240).default(''),
  imageUrl: z.string().trim().max(400).optional(),
  isOrganic: z.boolean().optional().default(false),
});

superAppRouter.post('/fresh/admin/items', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    if (user.role !== 'admin' && user.role !== 'seller') {
      res.status(403).json({ error: 'Only administrators or authorized sellers can manage grocery listings.' });
      return;
    }
    const parsed = adminFreshItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid grocery item details.' });
      return;
    }
    const data = parsed.data;
    const code = data.countryCode.toUpperCase();
    const [store] = await db.select().from(freshStores).where(eq(freshStores.countryCode, code)).limit(1);
    if (!store) {
      res.status(400).json({ error: `No active grocery store hub is configured for ${code} yet.` });
      return;
    }

    const defaultImg = '/src/assets/images/grocery_rice_grains_1798466517875.jpg';
    const imageUrl = data.imageUrl && (data.imageUrl.startsWith('/src/') || data.imageUrl.startsWith('/assets/') || data.imageUrl.startsWith('https://'))
      ? data.imageUrl
      : defaultImg;

    const [created] = await db
      .insert(freshItems)
      .values({
        storeId: store.id,
        countryCode: code,
        name: data.name,
        category: data.category,
        department: data.department,
        fulfillmentType: data.fulfillmentType,
        brand: data.brand,
        unitType: data.unitType,
        unitLabel: data.unitLabel,
        baseUnitLabel: data.unitLabel,
        minQty: data.unitType === 'weight' ? 0.25 : 1,
        maxQty: data.unitType === 'weight' ? 100 : 50,
        allowCustomWeight: data.unitType === 'weight',
        priceUsdCents: data.priceUsdCents,
        freshnessNote: data.freshnessNote || 'Seller-managed listing',
        imageUrl,
        imagesJson: JSON.stringify([imageUrl]),
        stockQty: data.stockQty,
        isOrganic: data.isOrganic,
        inStock: data.stockQty > 0,
        isDemoData: false,
      })
      .returning();

    await recordAuditLog(user.id, 'fresh_item_created', 'fresh_item', String(created!.id), `${code} · ${data.brand} — ${data.name}`);
    res.status(201).json({ item: formatFreshItem(created!) });
  } catch (error) {
    console.error('Create fresh item failed:', error);
    res.status(500).json({ error: 'Could not create grocery listing.' });
  }
});

superAppRouter.patch('/fresh/admin/items/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    if (user.role !== 'admin' && user.role !== 'seller') {
      res.status(403).json({ error: 'Restricted to administrators and authorized sellers.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }
    const patchSchema = z.object({
      priceUsdCents: z.number().int().min(10).max(50000000).optional(),
      stockQty: z.number().int().min(0).max(100000).optional(),
      inStock: z.boolean().optional(),
      brand: z.string().trim().min(2).max(120).optional(),
      name: z.string().trim().min(3).max(160).optional(),
    });
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid update fields.' });
      return;
    }
    const updates: Record<string, unknown> = { ...parsed.data };
    if (typeof parsed.data.stockQty === 'number' && parsed.data.inStock === undefined) {
      updates['inStock'] = parsed.data.stockQty > 0;
    }
    if (Object.keys(updates).length === 0) {
      res.status(400).json({ error: 'Provide at least one field to update.' });
      return;
    }
    const [updated] = await db
      .update(freshItems)
      .set(updates)
      .where(eq(freshItems.id, id))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Grocery listing not found.' });
      return;
    }
    await recordAuditLog(user.id, 'fresh_item_updated', 'fresh_item', String(id), `Updated ${updated.name}`);
    res.json({ item: formatFreshItem(updated) });
  } catch (error) {
    console.error('Update fresh item failed:', error);
    res.status(500).json({ error: 'Could not update grocery listing.' });
  }
});

superAppRouter.delete('/fresh/admin/items/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    if (user.role !== 'admin') {
      res.status(403).json({ error: 'Only administrators can remove grocery listings.' });
      return;
    }
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid item ID.' });
      return;
    }
    const [deleted] = await db.delete(freshItems).where(eq(freshItems.id, id)).returning();
    if (!deleted) {
      res.status(404).json({ error: 'Grocery listing not found.' });
      return;
    }
    await recordAuditLog(user.id, 'fresh_item_deleted', 'fresh_item', String(id), `Removed ${deleted.name}`);
    res.json({ deleted: true, id });
  } catch (error) {
    console.error('Delete fresh item failed:', error);
    res.status(500).json({ error: 'Could not remove grocery listing.' });
  }
});

const freshOrderSchema = z.object({
  countryCode: z.string().min(2).max(4).default('US'),
  fulfillmentType: z.enum(['fresh_grocery', 'packaged_pantry', 'appliance', 'household', 'furniture']),
  deliveryMode: z.enum(['delivery', 'pickup']).default('delivery'),
  scheduledSlot: z.string().trim().min(2).max(80),
  subscriptionCadence: z.enum(['one_time', 'weekly', 'biweekly', 'monthly']).default('one_time'),
  recipientName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(32),
  address: z.string().trim().max(240).default(''),
  city: z.string().trim().min(2).max(80),
  landmark: z.string().trim().max(140).optional().default(''),
  latitude: z.number().min(-90).max(90).nullable().optional().default(null),
  longitude: z.number().min(-180).max(180).nullable().optional().default(null),
  isGpsVerified: z.boolean().optional().default(false),
  notes: z.string().trim().max(300).default(''),
  paymentMethod: z.enum(['cod', 'bank_pending']).default('cod'),
  items: z
    .array(
      z.object({
        freshItemId: z.number().int().positive(),
        weightLabel: z.string().trim().max(40).optional(),
        requestedGrams: z.number().finite().positive().optional(),
        quantity: z.number().int().min(1).max(25),
      }),
    )
    .min(1)
    .max(30),
});

superAppRouter.post('/fresh/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const parsed = freshOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid Grocery order details.', details: parsed.error.flatten() });
      return;
    }
    const input = parsed.data;
    if (input.deliveryMode === 'delivery' && input.address.trim().length < 5) {
      res.status(400).json({ error: 'Please provide a full delivery street address.' });
      return;
    }
    if (input.fulfillmentType !== 'fresh_grocery' && input.fulfillmentType !== 'packaged_pantry' && input.subscriptionCadence !== 'one_time') {
      res.status(400).json({ error: 'Recurring subscriptions are only available for groceries and pantry essentials.' });
      return;
    }

    const orderResult = await db.transaction(async (tx) => {
      const itemIds = Array.from(new Set(input.items.map((i) => i.freshItemId)));
      const dbItems = await tx.select().from(freshItems).where(inArray(freshItems.id, itemIds));
      const itemMap = new Map(dbItems.map((d) => [d.id, d]));

      // Verify store serviceability radius if customer passed GPS coordinates for delivery
      if (input.deliveryMode === 'delivery' && isValidCoordinatePair(input.latitude, input.longitude) && dbItems.length > 0) {
        const storeId = dbItems[0]!.storeId;
        const [store] = await tx.select().from(freshStores).where(eq(freshStores.id, storeId)).limit(1);
        if (store && store.latitude != null && store.longitude != null) {
          const dist = haversineDistanceKm(input.latitude!, input.longitude!, store.latitude, store.longitude);
          if (dist > store.serviceRadiusKm) {
            throw new Error(
              `Delivery address is ${dist.toFixed(1)} km away, outside ${store.name}'s ${store.serviceRadiusKm} km delivery zone. Switch to Pickup or pick another pin.`,
            );
          }
        }
      }

      let subtotalCents = 0;
      const lineItems: Array<{
        freshItemId: number;
        itemName: string;
        unitType: string;
        weightLabel: string;
        requestedGrams: number | null;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }> = [];

      for (const reqItem of input.items) {
        const dbItem = itemMap.get(reqItem.freshItemId);
        if (!dbItem) throw new Error('One or more selected items could not be found.');
        if (dbItem.fulfillmentType !== input.fulfillmentType) {
          throw new Error(
            `"${dbItem.name}" requires separate ${dbItem.fulfillmentType.replace('_', ' ')} fulfillment. Please check it out separately.`,
          );
        }
        if (!dbItem.inStock || dbItem.stockQty < reqItem.quantity) {
          throw new Error(`Insufficient stock for "${dbItem.name}" (${dbItem.stockQty} available).`);
        }

        const weights = safeJsonParse<FreshWeightOption[]>(dbItem.weightOptionsJson, []);
        let chosenLabel = dbItem.unitLabel;
        let requestedGrams: number | null = null;
        let unitPriceCents = dbItem.priceUsdCents;

        if (dbItem.unitType === 'weight' && reqItem.requestedGrams !== undefined) {
          const check = validateGroceryWeightGrams(reqItem.requestedGrams);
          if (!check.ok) throw new Error(`${dbItem.name}: ${check.error}`);
          if (check.grams * reqItem.quantity > 100_000) {
            throw new Error(`Maximum 100 kg allowed per order for "${dbItem.name}".`);
          }
          requestedGrams = check.grams;
          chosenLabel = formatGramsLabel(check.grams);
          unitPriceCents = computeWeightPriceCents(
            dbItem.priceUsdCents,
            dbItem.baseUnitLabel || dbItem.unitLabel,
            check.grams,
          );
        } else if (weights.length > 0 && reqItem.weightLabel) {
          const match = weights.find((w) => w.label === reqItem.weightLabel);
          if (!match) throw new Error(`Invalid option "${reqItem.weightLabel}" for ${dbItem.name}.`);
          chosenLabel = match.label;
          unitPriceCents = Math.max(10, Math.round(dbItem.priceUsdCents * match.multiplier));
        }

        const lineTotalCents = unitPriceCents * reqItem.quantity;
        subtotalCents += lineTotalCents;

        const [decremented] = await tx
          .update(freshItems)
          .set({
            stockQty: sql`${freshItems.stockQty} - ${reqItem.quantity}`,
            inStock: sql`(${freshItems.stockQty} - ${reqItem.quantity}) > 0`,
          })
          .where(and(eq(freshItems.id, dbItem.id), gte(freshItems.stockQty, reqItem.quantity)))
          .returning({ stockQty: freshItems.stockQty });
        if (!decremented) {
          throw new Error(`Insufficient stock for "${dbItem.name}".`);
        }

        lineItems.push({
          freshItemId: dbItem.id,
          itemName: dbItem.name,
          unitType: dbItem.unitType || 'unit',
          weightLabel: chosenLabel,
          requestedGrams,
          unitPriceCents,
          quantity: reqItem.quantity,
          lineTotalCents,
        });
      }

      const deliveryFeeCents =
        input.deliveryMode === 'pickup' ? 0 : FULFILLMENT_FEE_USD_CENTS[input.fulfillmentType];
      const totalCents = subtotalCents + deliveryFeeCents;
      const orderNumber = genRef('VNT-GR');
      const status = input.paymentMethod === 'cod' ? 'confirmed_cod' : 'pending_payment';

      const [created] = await tx
        .insert(freshOrders)
        .values({
          orderNumber,
          userId: user.id,
          countryCode: input.countryCode.toUpperCase(),
          fulfillmentType: input.fulfillmentType,
          deliveryMode: input.deliveryMode,
          scheduledSlot: input.scheduledSlot,
          subscriptionCadence: input.subscriptionCadence,
          recipientName: input.recipientName,
          phone: input.phone,
          address: input.address,
          city: input.city,
          landmark: input.landmark,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          isGpsVerified: Boolean(input.isGpsVerified && input.latitude != null && input.longitude != null),
          notes: input.notes,
          subtotalCents,
          deliveryFeeCents,
          totalCents,
          currency: 'USD',
          paymentMethod: input.paymentMethod,
          status,
          isDemoOrder: true,
        })
        .returning();

      const insertedItems = await tx
        .insert(freshOrderItems)
        .values(lineItems.map((l) => ({ orderId: created!.id, ...l })))
        .returning();

      return { ...created!, items: insertedItems };
    });

    await recordAuditLog(
      user.id,
      'fresh_order.created',
      'fresh_order',
      orderResult.orderNumber,
      `Fulfillment: ${orderResult.fulfillmentType}, items: ${orderResult.items.length}`,
    );

    res.status(201).json({ order: orderResult });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not place Grocery order.';
    const status =
      msg.includes('Invalid') ||
      msg.includes('separate') ||
      msg.includes('stock') ||
      msg.includes('found') ||
      msg.includes('Maximum') ||
      msg.includes('Minimum') ||
      msg.includes('outside')
        ? 400
        : 500;
    res.status(status).json({ error: msg });
  }
});

superAppRouter.get('/fresh/orders/mine', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const rows = await db
      .select()
      .from(freshOrders)
      .where(eq(freshOrders.userId, user.id))
      .orderBy(desc(freshOrders.createdAt));
    if (rows.length === 0) {
      res.json({ orders: [] });
      return;
    }
    const items = await db
      .select()
      .from(freshOrderItems)
      .where(inArray(freshOrderItems.orderId, rows.map((r) => r.id)));
    res.json({
      orders: rows.map((o) => ({
        ...o,
        createdAt: o.createdAt.toISOString(),
        items: items.filter((i) => i.orderId === o.id),
      })),
    });
  } catch (error) {
    console.error('List Fresh orders failed:', error);
    res.status(500).json({ error: 'Could not load your Fresh orders.' });
  }
});

superAppRouter.post('/fresh/orders/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const orderId = Number(req.params['id']);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'Invalid order ID.' });
      return;
    }

    const updated = await db.transaction(async (tx) => {
      const [order] = await tx
        .select()
        .from(freshOrders)
        .where(and(eq(freshOrders.id, orderId), eq(freshOrders.userId, user.id)))
        .limit(1);
      if (!order) return null;
      if (order.status === 'cancelled') throw new Error('Order is already cancelled.');
      if (order.status === 'delivered' || order.status === 'out_for_delivery') {
        throw new Error('Dispatched or delivered orders cannot be cancelled online.');
      }

      const [next] = await tx
        .update(freshOrders)
        .set({ status: 'cancelled' })
        .where(and(eq(freshOrders.id, order.id), ne(freshOrders.status, 'cancelled')))
        .returning();
      if (!next) throw new Error('Order is already cancelled.');

      const items = await tx
        .select()
        .from(freshOrderItems)
        .where(eq(freshOrderItems.orderId, order.id));
      for (const line of items) {
        await tx
          .update(freshItems)
          .set({
            stockQty: sql`${freshItems.stockQty} + ${line.quantity}`,
            inStock: true,
          })
          .where(eq(freshItems.id, line.freshItemId));
      }

      return { ...next, items };
    });

    if (!updated) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: updated });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not cancel order.';
    res.status(msg.includes('already') || msg.includes('cannot') ? 400 : 500).json({ error: msg });
  }
});

// ============================================================
// VINTORA FOOD — Discovery, Real-Time Reservations, Online Orders
// ============================================================

superAppRouter.get('/food', async (req: Request, res: Response) => {
  try {
    const code = typeof req.query['country'] === 'string' ? req.query['country'].toUpperCase() : 'US';
    const category = typeof req.query['category'] === 'string' ? req.query['category'] : 'all';
    const service = typeof req.query['service'] === 'string' ? req.query['service'] : 'all';
    const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().toLowerCase() : '';

    const restaurants = await db
      .select()
      .from(foodRestaurants)
      .where(eq(foodRestaurants.countryCode, code))
      .orderBy(desc(foodRestaurants.isDemoData), foodRestaurants.name);

    const restIds = restaurants.map((r) => r.id);
    const menuRows =
      restIds.length > 0
        ? await db.select().from(foodMenuItems).where(inArray(foodMenuItems.restaurantId, restIds))
        : [];

    const payload = restaurants
      .map((r) => formatRestaurant(r, menuRows))
      .filter((r) => {
        if (category !== 'all' && r.categorySlug !== category) return false;
        if (service === 'delivery' && !r.deliveryEnabled) return false;
        if (service === 'pickup' && !r.pickupEnabled) return false;
        if (service === 'reservations' && !r.reservationEnabled) return false;
        if (q) {
          const menuHay = r.menuItems.map((m) => `${m.name} ${m.category}`).join(' ');
          const hay = `${r.name} ${r.cuisine} ${r.city} ${r.description} ${menuHay}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

    res.json({
      countryCode: code,
      isDemoPreview: true,
      categories: FOOD_CATEGORIES,
      notice:
        'Regional restaurant directory with live reservation capacity tracking. Preview listings are marked onboarding preview until partner restaurants activate live kitchens and dispatch.',
      restaurants: payload,
    });
  } catch (error) {
    console.error('Load Food failed:', error);
    res.status(500).json({ error: 'Could not load restaurant directory.' });
  }
});

superAppRouter.get('/food/restaurants/:id/availability', async (req: Request, res: Response) => {
  try {
    const restId = Number(req.params['id']);
    const date = typeof req.query['date'] === 'string' ? req.query['date'] : '';
    const guests = Number(req.query['guests'] ?? 2);
    const seating = typeof req.query['seating'] === 'string' ? req.query['seating'] : 'any';

    if (!Number.isInteger(restId) || restId <= 0 || !parseDateIso(date)) {
      res.status(400).json({ error: 'Provide a valid restaurant ID and YYYY-MM-DD date.' });
      return;
    }
    const guestCount = Number.isInteger(guests) ? Math.max(1, Math.min(20, guests)) : 2;

    const [rest] = await db
      .select()
      .from(foodRestaurants)
      .where(eq(foodRestaurants.id, restId))
      .limit(1);
    if (!rest) {
      res.status(404).json({ error: 'Restaurant not found.' });
      return;
    }
    if (!rest.reservationEnabled) {
      res.json({ restaurantId: rest.id, date, slots: [], reservationEnabled: false });
      return;
    }

    const activeReservations = await db
      .select()
      .from(foodReservations)
      .where(
        and(
          eq(foodReservations.restaurantId, rest.id),
          eq(foodReservations.reservationDate, date),
          ne(foodReservations.status, 'cancelled'),
        ),
      );

    const slotList = buildTimeSlots(rest.openHour, rest.closeHour);
    const tablePool =
      seating === 'indoor'
        ? rest.indoorTables
        : seating === 'outdoor'
          ? rest.outdoorTables
          : rest.indoorTables + rest.outdoorTables;

    const slots = slotList.map((timeSlot) => {
      const matching = activeReservations.filter((r) => r.timeSlot === timeSlot);
      const bookedGuests = matching.reduce((sum, r) => sum + r.guestCount, 0);
      const bookedTables = matching.filter((r) => {
        if (seating === 'any') return true;
        return r.seatingPreference === seating || r.seatingPreference === 'any';
      }).length;
      const remainingGuests = Math.max(0, rest.maxGuestsPerSlot - bookedGuests);
      const remainingTables = Math.max(0, tablePool - bookedTables);
      const enoughGuests = remainingGuests >= guestCount;
      const enoughTables = remainingTables >= 1;
      const available = enoughGuests && enoughTables;
      return {
        timeSlot,
        available,
        remainingGuests,
        remainingTables,
        reason: available ? undefined : !enoughTables ? 'No tables left in section' : 'Slot capacity reached',
      };
    });

    res.json({
      restaurantId: rest.id,
      date,
      guestCount,
      seatingPreference: seating,
      maxGuestsPerSlot: rest.maxGuestsPerSlot,
      indoorTables: rest.indoorTables,
      outdoorTables: rest.outdoorTables,
      smokingAvailable: rest.smokingAvailable,
      reservationEnabled: true,
      slots,
    });
  } catch (error) {
    console.error('Availability check failed:', error);
    res.status(500).json({ error: 'Could not check table availability.' });
  }
});

const reservationCreateSchema = z.object({
  restaurantId: z.number().int().positive(),
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/),
  guestCount: z.number().int().min(1).max(16),
  seatingPreference: z.enum(['indoor', 'outdoor', 'any']).default('any'),
  smokingPreference: z.enum(['non_smoking', 'smoking']).default('non_smoking'),
  occasion: z.string().trim().max(80).default(''),
  specialRequests: z.string().trim().max(300).default(''),
  guestName: z.string().trim().min(2).max(100),
  guestPhone: z.string().trim().min(6).max(32),
});

superAppRouter.post('/food/reservations', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const parsed = reservationCreateSchema.safeParse(req.body);
    if (!parsed.success || !parseDateIso(parsed.data.reservationDate)) {
      res.status(400).json({ error: 'Invalid reservation request.' });
      return;
    }
    const input = parsed.data;

    const result = await db.transaction(async (tx) => {
      const [rest] = await tx
        .select()
        .from(foodRestaurants)
        .where(eq(foodRestaurants.id, input.restaurantId))
        .limit(1);
      if (!rest) throw new Error('NOT_FOUND:Restaurant not found.');
      if (!rest.reservationEnabled) throw new Error('BAD:This restaurant is not accepting reservations.');

      const validSlots = buildTimeSlots(rest.openHour, rest.closeHour);
      if (!validSlots.includes(input.timeSlot)) {
        throw new Error(`BAD:Selected time ${input.timeSlot} is outside operating hours (${rest.hoursLabel}).`);
      }
      if (input.smokingPreference === 'smoking' && !rest.smokingAvailable) {
        throw new Error('BAD:Smoking section is not available at this restaurant.');
      }

      const active = await tx
        .select()
        .from(foodReservations)
        .where(
          and(
            eq(foodReservations.restaurantId, rest.id),
            eq(foodReservations.reservationDate, input.reservationDate),
            eq(foodReservations.timeSlot, input.timeSlot),
            ne(foodReservations.status, 'cancelled'),
          ),
        );

      const bookedGuests = active.reduce((sum, r) => sum + r.guestCount, 0);
      if (bookedGuests + input.guestCount > rest.maxGuestsPerSlot) {
        throw new Error(`CONFLICT:Only ${Math.max(0, rest.maxGuestsPerSlot - bookedGuests)} seats remain for ${input.timeSlot}.`);
      }

      const tablePool =
        input.seatingPreference === 'indoor'
          ? rest.indoorTables
          : input.seatingPreference === 'outdoor'
            ? rest.outdoorTables
            : rest.indoorTables + rest.outdoorTables;
      const bookedTables = active.filter((r) => {
        if (input.seatingPreference === 'any') return true;
        return r.seatingPreference === input.seatingPreference || r.seatingPreference === 'any';
      }).length;
      if (bookedTables + 1 > tablePool) {
        throw new Error(`CONFLICT:No ${input.seatingPreference} tables remain at ${input.timeSlot}. Please pick another slot.`);
      }

      const [inserted] = await tx
        .insert(foodReservations)
        .values({
          bookingRef: genRef('VNT-TBL'),
          userId: user.id,
          restaurantId: rest.id,
          reservationDate: input.reservationDate,
          timeSlot: input.timeSlot,
          guestCount: input.guestCount,
          seatingPreference: input.seatingPreference,
          smokingPreference: input.smokingPreference,
          occasion: input.occasion,
          specialRequests: input.specialRequests,
          guestName: input.guestName,
          guestPhone: input.guestPhone,
          status: 'confirmed',
          isDemoBooking: rest.isDemoData,
        })
        .returning();

      return {
        ...inserted!,
        restaurantName: rest.name,
        restaurantCity: rest.city,
        restaurantAddress: rest.address,
        createdAt: inserted!.createdAt.toISOString(),
        updatedAt: inserted!.updatedAt.toISOString(),
      };
    });

    res.status(201).json({ reservation: result });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not book table.';
    if (msg.startsWith('NOT_FOUND:')) {
      res.status(404).json({ error: msg.replace('NOT_FOUND:', '') });
    } else if (msg.startsWith('CONFLICT:')) {
      res.status(409).json({ error: msg.replace('CONFLICT:', '') });
    } else if (msg.startsWith('BAD:')) {
      res.status(400).json({ error: msg.replace('BAD:', '') });
    } else {
      console.error('Create reservation failed:', error);
      res.status(500).json({ error: 'Could not create reservation.' });
    }
  }
});

superAppRouter.get('/food/reservations/mine', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const rows = await db
      .select()
      .from(foodReservations)
      .where(eq(foodReservations.userId, user.id))
      .orderBy(desc(foodReservations.createdAt));
    if (rows.length === 0) {
      res.json({ reservations: [] });
      return;
    }
    const restRows = await db
      .select()
      .from(foodRestaurants)
      .where(inArray(foodRestaurants.id, Array.from(new Set(rows.map((r) => r.restaurantId)))));
    const restMap = new Map(restRows.map((r) => [r.id, r]));

    res.json({
      reservations: rows.map((r) => {
        const rest = restMap.get(r.restaurantId);
        return {
          ...r,
          restaurantName: rest?.name ?? 'Restaurant',
          restaurantCity: rest?.city ?? '',
          restaurantAddress: rest?.address ?? '',
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    console.error('Load reservations failed:', error);
    res.status(500).json({ error: 'Could not load reservations.' });
  }
});

const reservationUpdateSchema = z.object({
  reservationDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  timeSlot: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  guestCount: z.number().int().min(1).max(16).optional(),
  seatingPreference: z.enum(['indoor', 'outdoor', 'any']).optional(),
  specialRequests: z.string().trim().max(300).optional(),
});

superAppRouter.patch('/food/reservations/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const id = Number(req.params['id']);
    const parsed = reservationUpdateSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Invalid reservation update.' });
      return;
    }
    const patch = parsed.data;

    const updated = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(foodReservations)
        .where(and(eq(foodReservations.id, id), eq(foodReservations.userId, user.id)))
        .limit(1);
      if (!existing) throw new Error('NOT_FOUND:Reservation not found.');
      if (existing.status === 'cancelled' || existing.status === 'completed') {
        throw new Error('BAD:This reservation can no longer be modified.');
      }

      const [rest] = await tx
        .select()
        .from(foodRestaurants)
        .where(eq(foodRestaurants.id, existing.restaurantId))
        .limit(1);
      if (!rest) throw new Error('NOT_FOUND:Restaurant not found.');

      const nextDate = patch.reservationDate ?? existing.reservationDate;
      const nextSlot = patch.timeSlot ?? existing.timeSlot;
      const nextGuests = patch.guestCount ?? existing.guestCount;
      const nextSeating = patch.seatingPreference ?? existing.seatingPreference;
      if (!parseDateIso(nextDate)) throw new Error('BAD:Invalid reservation date.');

      const validSlots = buildTimeSlots(rest.openHour, rest.closeHour);
      if (!validSlots.includes(nextSlot)) {
        throw new Error(`BAD:Time ${nextSlot} is outside hours (${rest.hoursLabel}).`);
      }

      const conflicts = await tx
        .select()
        .from(foodReservations)
        .where(
          and(
            eq(foodReservations.restaurantId, rest.id),
            eq(foodReservations.reservationDate, nextDate),
            eq(foodReservations.timeSlot, nextSlot),
            ne(foodReservations.status, 'cancelled'),
            ne(foodReservations.id, existing.id),
          ),
        );

      const bookedGuests = conflicts.reduce((sum, r) => sum + r.guestCount, 0);
      if (bookedGuests + nextGuests > rest.maxGuestsPerSlot) {
        throw new Error(`CONFLICT:Not enough seats left at ${nextSlot} on ${nextDate}.`);
      }

      const [saved] = await tx
        .update(foodReservations)
        .set({
          reservationDate: nextDate,
          timeSlot: nextSlot,
          guestCount: nextGuests,
          seatingPreference: nextSeating,
          specialRequests: patch.specialRequests ?? existing.specialRequests,
          status: 'modified',
          updatedAt: new Date(),
        })
        .where(eq(foodReservations.id, existing.id))
        .returning();

      return {
        ...saved!,
        restaurantName: rest.name,
        restaurantCity: rest.city,
        restaurantAddress: rest.address,
        createdAt: saved!.createdAt.toISOString(),
        updatedAt: saved!.updatedAt.toISOString(),
      };
    });

    res.json({ reservation: updated });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not update reservation.';
    if (msg.startsWith('NOT_FOUND:')) res.status(404).json({ error: msg.replace('NOT_FOUND:', '') });
    else if (msg.startsWith('CONFLICT:')) res.status(409).json({ error: msg.replace('CONFLICT:', '') });
    else if (msg.startsWith('BAD:')) res.status(400).json({ error: msg.replace('BAD:', '') });
    else res.status(500).json({ error: 'Could not update reservation.' });
  }
});

superAppRouter.post('/food/reservations/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const id = Number(req.params['id']);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid reservation ID.' });
      return;
    }
    const [updated] = await db
      .update(foodReservations)
      .set({ status: 'cancelled', updatedAt: new Date() })
      .where(and(eq(foodReservations.id, id), eq(foodReservations.userId, user.id)))
      .returning();
    if (!updated) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    res.json({ reservation: { ...updated, createdAt: updated.createdAt.toISOString(), updatedAt: updated.updatedAt.toISOString() } });
  } catch (error) {
    console.error('Cancel reservation failed:', error);
    res.status(500).json({ error: 'Could not cancel reservation.' });
  }
});

const foodOrderSchema = z.object({
  restaurantId: z.number().int().positive(),
  orderMode: z.enum(['delivery', 'pickup']).default('delivery'),
  recipientName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(6).max(32),
  address: z.string().trim().max(240).default(''),
  city: z.string().trim().min(2).max(80),
  landmark: z.string().trim().max(140).optional().default(''),
  latitude: z.number().min(-90).max(90).nullable().optional().default(null),
  longitude: z.number().min(-180).max(180).nullable().optional().default(null),
  isGpsVerified: z.boolean().optional().default(false),
  promoCode: z.string().trim().max(32).optional(),
  specialInstructions: z.string().trim().max(300).default(''),
  paymentMethod: z.enum(['cod', 'pay_at_pickup', 'bank_pending']).default('cod'),
  items: z
    .array(
      z.object({
        menuItemId: z.number().int().positive(),
        sizeLabel: z.string().trim().max(60).optional(),
        addons: z.array(z.string().trim().max(80)).max(10).default([]),
        specialInstructions: z.string().trim().max(200).default(''),
        quantity: z.number().int().min(1).max(20),
      }),
    )
    .min(1)
    .max(30),
});

superAppRouter.post('/food/orders', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const parsed = foodOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid food order details.' });
      return;
    }
    const input = parsed.data;
    if (input.orderMode === 'delivery' && input.address.trim().length < 5) {
      res.status(400).json({ error: 'Please provide a delivery street address.' });
      return;
    }

    const result = await db.transaction(async (tx) => {
      const [rest] = await tx
        .select()
        .from(foodRestaurants)
        .where(eq(foodRestaurants.id, input.restaurantId))
        .limit(1);
      if (!rest) throw new Error('NOT_FOUND:Restaurant not found.');
      if (input.orderMode === 'delivery' && !rest.deliveryEnabled) {
        throw new Error('BAD:Delivery is currently disabled for this restaurant.');
      }
      if (input.orderMode === 'pickup' && !rest.pickupEnabled) {
        throw new Error('BAD:Pickup is currently disabled for this restaurant.');
      }
      if (
        input.orderMode === 'delivery' &&
        isValidCoordinatePair(input.latitude, input.longitude) &&
        rest.latitude != null &&
        rest.longitude != null
      ) {
        const dist = haversineDistanceKm(input.latitude!, input.longitude!, rest.latitude, rest.longitude);
        if (dist > rest.deliveryRadiusKm) {
          throw new Error(
            `BAD:Delivery address is ${dist.toFixed(1)} km away, outside ${rest.name}'s ${rest.deliveryRadiusKm} km delivery radius. Switch to Pickup or pick another pin.`,
          );
        }
      }

      const menuIds = Array.from(new Set(input.items.map((i) => i.menuItemId)));
      const dbMenu = await tx
        .select()
        .from(foodMenuItems)
        .where(and(inArray(foodMenuItems.id, menuIds), eq(foodMenuItems.restaurantId, rest.id)));
      const menuMap = new Map(dbMenu.map((m) => [m.id, m]));

      let subtotalCents = 0;
      const lines: Array<{
        menuItemId: number;
        itemName: string;
        sizeLabel: string;
        addonsJson: string;
        specialInstructions: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }> = [];

      for (const reqItem of input.items) {
        const dish = menuMap.get(reqItem.menuItemId);
        if (!dish || !dish.available) {
          throw new Error('BAD:One or more dishes are unavailable from this restaurant.');
        }

        const sizes = safeJsonParse<FoodSizeOption[]>(dish.sizesJson, []);
        let sizeLabel = 'Regular';
        let sizeDelta = 0;
        if (sizes.length > 0 && reqItem.sizeLabel) {
          const matchedSize = sizes.find((s) => s.label === reqItem.sizeLabel);
          if (!matchedSize) throw new Error(`BAD:Invalid size "${reqItem.sizeLabel}" for ${dish.name}.`);
          sizeLabel = matchedSize.label;
          sizeDelta = matchedSize.priceDeltaCents;
        }

        const allowedAddons = safeJsonParse<FoodAddonOption[]>(dish.addonsJson, []);
        const validAddonLabels: string[] = [];
        let addonsTotal = 0;
        for (const addonLabel of reqItem.addons) {
          const found = allowedAddons.find((a) => a.label === addonLabel);
          if (found) {
            validAddonLabels.push(found.label);
            addonsTotal += found.priceCents;
          }
        }

        const unitPriceCents = Math.max(50, dish.priceUsdCents + sizeDelta + addonsTotal);
        const lineTotalCents = unitPriceCents * reqItem.quantity;
        subtotalCents += lineTotalCents;

        lines.push({
          menuItemId: dish.id,
          itemName: dish.name,
          sizeLabel,
          addonsJson: JSON.stringify(validAddonLabels),
          specialInstructions: reqItem.specialInstructions,
          unitPriceCents,
          quantity: reqItem.quantity,
          lineTotalCents,
        });
      }

      const promo = input.promoCode?.toUpperCase() === 'VINTORA10' ? 'VINTORA10' : null;
      const discountCents = promo ? Math.round(subtotalCents * 0.1) : 0;
      const deliveryFeeCents = input.orderMode === 'pickup' ? 0 : 299;
      const totalCents = Math.max(0, subtotalCents - discountCents + deliveryFeeCents);

      const [order] = await tx
        .insert(foodOrders)
        .values({
          orderNumber: genRef('VNT-FD'),
          userId: user.id,
          restaurantId: rest.id,
          countryCode: rest.countryCode,
          orderMode: input.orderMode,
          recipientName: input.recipientName,
          phone: input.phone,
          address: input.address,
          city: input.city,
          landmark: input.landmark,
          latitude: input.latitude ?? null,
          longitude: input.longitude ?? null,
          isGpsVerified: Boolean(input.isGpsVerified && input.latitude != null && input.longitude != null),
          promoCode: promo,
          specialInstructions: input.specialInstructions,
          subtotalCents,
          discountCents,
          deliveryFeeCents,
          totalCents,
          currency: 'USD',
          paymentMethod: input.orderMode === 'pickup' ? 'pay_at_pickup' : input.paymentMethod,
          status: 'received',
          isDemoOrder: rest.isDemoData,
        })
        .returning();

      const insertedLines = await tx
        .insert(foodOrderItems)
        .values(lines.map((l) => ({ orderId: order!.id, ...l })))
        .returning();

      return {
        ...order!,
        restaurantName: rest.name,
        createdAt: order!.createdAt.toISOString(),
        items: insertedLines.map((i) => ({
          ...i,
          addons: safeJsonParse<string[]>(i.addonsJson, []),
        })),
      };
    });

    res.status(201).json({ order: result });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Could not place food order.';
    if (msg.startsWith('NOT_FOUND:')) res.status(404).json({ error: msg.replace('NOT_FOUND:', '') });
    else if (msg.startsWith('BAD:')) res.status(400).json({ error: msg.replace('BAD:', '') });
    else res.status(500).json({ error: 'Could not place food order.' });
  }
});

superAppRouter.get('/food/orders/mine', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const rows = await db
      .select()
      .from(foodOrders)
      .where(eq(foodOrders.userId, user.id))
      .orderBy(desc(foodOrders.createdAt));
    if (rows.length === 0) {
      res.json({ orders: [] });
      return;
    }
    const restRows = await db
      .select({ id: foodRestaurants.id, name: foodRestaurants.name })
      .from(foodRestaurants)
      .where(inArray(foodRestaurants.id, Array.from(new Set(rows.map((r) => r.restaurantId)))));
    const restMap = new Map(restRows.map((r) => [r.id, r.name]));
    const items = await db
      .select()
      .from(foodOrderItems)
      .where(inArray(foodOrderItems.orderId, rows.map((r) => r.id)));

    res.json({
      orders: rows.map((o) => ({
        ...o,
        restaurantName: restMap.get(o.restaurantId) ?? 'Restaurant',
        createdAt: o.createdAt.toISOString(),
        items: items
          .filter((i) => i.orderId === o.id)
          .map((i) => ({ ...i, addons: safeJsonParse<string[]>(i.addonsJson, []) })),
      })),
    });
  } catch (error) {
    console.error('List food orders failed:', error);
    res.status(500).json({ error: 'Could not load food orders.' });
  }
});

superAppRouter.post('/food/orders/:id/cancel', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const id = Number(req.params['id']);
    const [existing] = await db
      .select()
      .from(foodOrders)
      .where(and(eq(foodOrders.id, id), eq(foodOrders.userId, user.id)))
      .limit(1);
    if (!existing) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (existing.status === 'completed' || existing.status === 'out_for_delivery') {
      res.status(400).json({ error: 'Dispatched or completed orders cannot be cancelled.' });
      return;
    }
    const [updated] = await db
      .update(foodOrders)
      .set({ status: 'cancelled' })
      .where(and(eq(foodOrders.id, id), eq(foodOrders.userId, user.id), ne(foodOrders.status, 'cancelled')))
      .returning();
    if (!updated) {
      res.status(409).json({ error: 'Order is already cancelled.' });
      return;
    }
    res.json({ order: { ...updated, createdAt: updated.createdAt.toISOString() } });
  } catch (error) {
    console.error('Cancel food order failed:', error);
    res.status(500).json({ error: 'Could not cancel order.' });
  }
});

// ============================================================
// RESTAURANT PARTNER DASHBOARD (Owner or Admin only)
// ============================================================

async function assertRestaurantOwnership(
  restId: number,
  userId: number,
  role: string,
): Promise<
  | { ok: true; rest: typeof foodRestaurants.$inferSelect }
  | { ok: false; error: string; status: 403 | 404 }
> {
  const [rest] = await db
    .select()
    .from(foodRestaurants)
    .where(eq(foodRestaurants.id, restId))
    .limit(1);
  if (!rest) return { ok: false, error: 'Restaurant not found.', status: 404 };
  if (role !== 'admin' && rest.ownerUserId !== userId) {
    return { ok: false, error: 'You do not have permission to manage this restaurant.', status: 403 };
  }
  return { ok: true, rest };
}

superAppRouter.get('/food/partner/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const owned =
      user.role === 'admin'
        ? await db.select().from(foodRestaurants).orderBy(desc(foodRestaurants.createdAt))
        : await db
            .select()
            .from(foodRestaurants)
            .where(eq(foodRestaurants.ownerUserId, user.id))
            .orderBy(desc(foodRestaurants.createdAt));

    if (owned.length === 0) {
      res.json({
        restaurants: [],
        orders: [],
        reservations: [],
        summary: { totalRestaurants: 0, activeOrders: 0, upcomingReservations: 0, totalOrderRevenueUsdCents: 0 },
      });
      return;
    }

    const ids = owned.map((r) => r.id);
    const restMap = new Map(owned.map((r) => [r.id, r]));
    const menuRows = await db.select().from(foodMenuItems).where(inArray(foodMenuItems.restaurantId, ids));
    const orderRows = await db
      .select()
      .from(foodOrders)
      .where(inArray(foodOrders.restaurantId, ids))
      .orderBy(desc(foodOrders.createdAt));
    const orderItems =
      orderRows.length > 0
        ? await db.select().from(foodOrderItems).where(inArray(foodOrderItems.orderId, orderRows.map((o) => o.id)))
        : [];
    const resRows = await db
      .select()
      .from(foodReservations)
      .where(inArray(foodReservations.restaurantId, ids))
      .orderBy(desc(foodReservations.createdAt));

    const activeOrders = orderRows.filter((o) => o.status !== 'cancelled' && o.status !== 'completed').length;
    const upcomingReservations = resRows.filter((r) => r.status === 'confirmed' || r.status === 'modified').length;
    const totalOrderRevenueUsdCents = orderRows
      .filter((o) => o.status !== 'cancelled')
      .reduce((sum, o) => sum + o.totalCents, 0);

    res.json({
      restaurants: owned.map((r) => formatRestaurant(r, menuRows)),
      orders: orderRows.map((o) => ({
        ...o,
        restaurantName: restMap.get(o.restaurantId)?.name ?? 'Restaurant',
        createdAt: o.createdAt.toISOString(),
        items: orderItems
          .filter((i) => i.orderId === o.id)
          .map((i) => ({ ...i, addons: safeJsonParse<string[]>(i.addonsJson, []) })),
      })),
      reservations: resRows.map((r) => {
        const rest = restMap.get(r.restaurantId);
        return {
          ...r,
          restaurantName: rest?.name ?? 'Restaurant',
          restaurantCity: rest?.city ?? '',
          restaurantAddress: rest?.address ?? '',
          createdAt: r.createdAt.toISOString(),
          updatedAt: r.updatedAt.toISOString(),
        };
      }),
      summary: {
        totalRestaurants: owned.length,
        activeOrders,
        upcomingReservations,
        totalOrderRevenueUsdCents,
      },
    });
  } catch (error) {
    console.error('Partner dashboard failed:', error);
    res.status(500).json({ error: 'Could not load partner dashboard.' });
  }
});

const partnerRestSchema = z.object({
  name: z.string().trim().min(2).max(120),
  countryCode: z.string().trim().min(2).max(4).default('US'),
  city: z.string().trim().min(2).max(80),
  cuisine: z.string().trim().min(2).max(100),
  categorySlug: z.enum(['fine_dining', 'casual', 'cafe_bakery', 'bbq_grill', 'regional']).default('casual'),
  address: z.string().trim().min(4).max(200),
  phone: z.string().trim().min(6).max(32),
  openHour: z.number().int().min(0).max(22).default(11),
  closeHour: z.number().int().min(1).max(23).default(23),
  priceTier: z.enum(['$', '$$', '$$$', '$$$$']).default('$$'),
  description: z.string().trim().min(10).max(400),
  policyNote: z.string().trim().max(300).default(''),
  reservationEnabled: z.boolean().default(true),
  deliveryEnabled: z.boolean().default(true),
  pickupEnabled: z.boolean().default(true),
  maxGuestsPerSlot: z.number().int().min(2).max(120).default(24),
  indoorTables: z.number().int().min(0).max(50).default(8),
  outdoorTables: z.number().int().min(0).max(50).default(4),
  smokingAvailable: z.boolean().default(false),
});

superAppRouter.post('/food/partner/restaurants', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const parsed = partnerRestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid restaurant profile details.' });
      return;
    }
    const d = parsed.data;
    if (d.closeHour <= d.openHour) {
      res.status(400).json({ error: 'Closing hour must be after opening hour.' });
      return;
    }
    const hoursLabel = `${String(d.openHour).padStart(2, '0')}:00 – ${String(d.closeHour).padStart(2, '0')}:00`;
    const uniqueSlug = `${slugify(d.name)}-${crypto.randomBytes(2).toString('hex')}`;

    const [created] = await db
      .insert(foodRestaurants)
      .values({
        ownerUserId: user.id,
        countryCode: d.countryCode.toUpperCase(),
        city: d.city,
        name: d.name,
        slug: uniqueSlug,
        cuisine: d.cuisine,
        categorySlug: d.categorySlug,
        hoursLabel,
        address: d.address,
        phone: d.phone,
        openHour: d.openHour,
        closeHour: d.closeHour,
        priceTier: d.priceTier,
        deliveryPartnerNote: 'Partner-managed listing',
        description: d.description,
        policyNote: d.policyNote,
        reservationEnabled: d.reservationEnabled,
        deliveryEnabled: d.deliveryEnabled,
        pickupEnabled: d.pickupEnabled,
        maxGuestsPerSlot: d.maxGuestsPerSlot,
        indoorTables: d.indoorTables,
        outdoorTables: d.outdoorTables,
        smokingAvailable: d.smokingAvailable,
        galleryJson: JSON.stringify(['/src/assets/images/food_restaurant_interior_1798463215161.jpg']),
        status: 'partner_active',
        isDemoData: false,
      })
      .returning();

    res.status(201).json({ restaurant: formatRestaurant(created!, []) });
  } catch (error) {
    console.error('Create partner restaurant failed:', error);
    res.status(500).json({ error: 'Could not create restaurant listing.' });
  }
});

superAppRouter.patch('/food/partner/restaurants/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const id = Number(req.params['id']);
    const check = await assertRestaurantOwnership(id, user.id, user.role);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }
    const parsed = partnerRestSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid restaurant updates.' });
      return;
    }
    const d = parsed.data;
    const openHour = d.openHour ?? check.rest.openHour;
    const closeHour = d.closeHour ?? check.rest.closeHour;
    if (closeHour <= openHour) {
      res.status(400).json({ error: 'Closing hour must be after opening hour.' });
      return;
    }
    const [updated] = await db
      .update(foodRestaurants)
      .set({
        ...d,
        hoursLabel: `${String(openHour).padStart(2, '0')}:00 – ${String(closeHour).padStart(2, '0')}:00`,
      })
      .where(eq(foodRestaurants.id, id))
      .returning();
    const menuRows = await db.select().from(foodMenuItems).where(eq(foodMenuItems.restaurantId, id));
    res.json({ restaurant: formatRestaurant(updated!, menuRows) });
  } catch (error) {
    console.error('Update partner restaurant failed:', error);
    res.status(500).json({ error: 'Could not update restaurant.' });
  }
});

const menuItemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60).default('Mains'),
  description: z.string().trim().max(300).default(''),
  priceUsdCents: z.number().int().min(50).max(50000),
  dietaryTag: z.string().trim().max(40).default(''),
  isCombo: z.boolean().default(false),
  available: z.boolean().default(true),
});

superAppRouter.post('/food/partner/restaurants/:id/menu', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const restId = Number(req.params['id']);
    const check = await assertRestaurantOwnership(restId, user.id, user.role);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }
    const parsed = menuItemSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid menu item details.' });
      return;
    }
    const [created] = await db
      .insert(foodMenuItems)
      .values({
        restaurantId: restId,
        ...parsed.data,
        imageUrl: '/src/assets/images/landing_food_dining_1798398842047.jpg',
        sizesJson: '[]',
        addonsJson: '[]',
      })
      .returning();
    res.status(201).json({ item: formatMenuItem(created!) });
  } catch (error) {
    console.error('Add menu item failed:', error);
    res.status(500).json({ error: 'Could not add menu item.' });
  }
});

superAppRouter.patch('/food/partner/menu/:itemId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const itemId = Number(req.params['itemId']);
    const [item] = await db.select().from(foodMenuItems).where(eq(foodMenuItems.id, itemId)).limit(1);
    if (!item) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    const check = await assertRestaurantOwnership(item.restaurantId, user.id, user.role);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }
    const parsed = menuItemSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid menu item update.' });
      return;
    }
    const [updated] = await db
      .update(foodMenuItems)
      .set(parsed.data)
      .where(eq(foodMenuItems.id, itemId))
      .returning();
    res.json({ item: formatMenuItem(updated!) });
  } catch (error) {
    console.error('Update menu item failed:', error);
    res.status(500).json({ error: 'Could not update menu item.' });
  }
});

superAppRouter.delete('/food/partner/menu/:itemId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const itemId = Number(req.params['itemId']);
    const [item] = await db.select().from(foodMenuItems).where(eq(foodMenuItems.id, itemId)).limit(1);
    if (!item) {
      res.status(404).json({ error: 'Menu item not found.' });
      return;
    }
    const check = await assertRestaurantOwnership(item.restaurantId, user.id, user.role);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }
    await db.delete(foodMenuItems).where(eq(foodMenuItems.id, itemId));
    res.json({ deleted: true });
  } catch (error) {
    console.error('Delete menu item failed:', error);
    res.status(500).json({ error: 'Cannot delete a dish already referenced by existing orders. Mark it unavailable instead.' });
  }
});

superAppRouter.patch('/food/partner/orders/:orderId/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const orderId = Number(req.params['orderId']);
    const parsed = z
      .object({ status: z.enum(['received', 'preparing', 'ready', 'out_for_delivery', 'completed', 'cancelled']) })
      .safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid order status.' });
      return;
    }
    const [order] = await db.select().from(foodOrders).where(eq(foodOrders.id, orderId)).limit(1);
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const check = await assertRestaurantOwnership(order.restaurantId, user.id, user.role);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }
    const [updated] = await db
      .update(foodOrders)
      .set({ status: parsed.data.status })
      .where(eq(foodOrders.id, orderId))
      .returning();
    res.json({ order: updated });
  } catch (error) {
    console.error('Update partner order status failed:', error);
    res.status(500).json({ error: 'Could not update order status.' });
  }
});

superAppRouter.patch('/food/partner/reservations/:reservationId/status', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = await resolveDbUser(req);
    const resId = Number(req.params['reservationId']);
    const parsed = z.object({ status: z.enum(['confirmed', 'completed', 'cancelled']) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid reservation status.' });
      return;
    }
    const [booking] = await db.select().from(foodReservations).where(eq(foodReservations.id, resId)).limit(1);
    if (!booking) {
      res.status(404).json({ error: 'Reservation not found.' });
      return;
    }
    const check = await assertRestaurantOwnership(booking.restaurantId, user.id, user.role);
    if (!check.ok) {
      res.status(check.status).json({ error: check.error });
      return;
    }
    const [updated] = await db
      .update(foodReservations)
      .set({ status: parsed.data.status, updatedAt: new Date() })
      .where(eq(foodReservations.id, resId))
      .returning();
    res.json({ reservation: updated });
  } catch (error) {
    console.error('Update partner reservation status failed:', error);
    res.status(500).json({ error: 'Could not update reservation status.' });
  }
});
