import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  cartItems,
  categories,
  orderItems,
  orders,
  products,
  reviews,
  sellers,
  shoppableVideos,
  users,
  wishlistItems,
} from './schema.ts';
import type { ProductSummary, ProductVariant } from '../types.ts';

function safeJsonParse<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function upsertUserByUid(
  uid: string,
  email: string,
  displayName?: string | null,
  photoUrl?: string | null,
) {
  const normalizedEmail = email.trim().toLowerCase();
  try {
    // Check if an existing user row matches this exact uid
    const [existingByUid] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existingByUid) {
      const [updated] = await db
        .update(users)
        .set({
          email: normalizedEmail || existingByUid.email,
          ...(displayName && !existingByUid.displayName ? { displayName } : {}),
          ...(photoUrl && !existingByUid.photoUrl ? { photoUrl } : {}),
          lastLoginAt: new Date(),
        })
        .where(eq(users.id, existingByUid.id))
        .returning();
      return updated;
    }

    const [row] = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        displayName: displayName ?? normalizedEmail.split('@')[0] ?? 'Member',
        photoUrl: photoUrl ?? null,
        lastLoginAt: new Date(),
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          ...(displayName ? { displayName } : {}),
          ...(photoUrl ? { photoUrl } : {}),
          lastLoginAt: new Date(),
        },
      })
      .returning();
    return row;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Could not synchronize your account profile.', { cause: error });
  }
}

export async function getUserWithSeller(uid: string) {
  try {
    const [user] = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (!user) return null;
    const [seller] = await db
      .select()
      .from(sellers)
      .where(eq(sellers.userId, user.id))
      .limit(1);
    return {
      id: user.id,
      uid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoUrl: user.photoUrl,
      phone: user.phone,
      authProvider: (user.authProvider || 'google') as 'email' | 'google' | 'both',
      emailVerified: Boolean(user.emailVerified),
      accountStatus: (user.accountStatus || 'active') as 'active' | 'suspended',
      lastLoginAt: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
      role: user.role as 'customer' | 'seller' | 'admin',
      authorizedMarkets: safeJsonParse<string[]>(user.authorizedMarketsJson, ['ALL']),
      preferredCurrency: user.preferredCurrency,
      preferredCountry: user.preferredCountry,
      preferredRegion: user.preferredRegion,
      preferredLanguage: user.preferredLanguage,
      timeZone: user.timeZone,
      dateFormat: user.dateFormat,
      measurementUnit: user.measurementUnit as 'metric' | 'imperial',
      themeMode: user.themeMode as 'light' | 'dark' | 'system',
      preferredPaymentMethod: user.preferredPaymentMethod,
      favoriteCategories: safeJsonParse<string[]>(user.favoriteCategoriesJson, []),
      aiPersonalization: user.aiPersonalization,
      notifOrderUpdates: user.notifOrderUpdates,
      notifShipping: user.notifShipping,
      notifPayments: user.notifPayments,
      notifPromos: user.notifPromos,
      notifAiSuggestions: user.notifAiSuggestions,
      notifSellerUpdates: user.notifSellerUpdates,
      privacyAnalytics: user.privacyAnalytics,
      deletionRequestedAt: user.deletionRequestedAt ? user.deletionRequestedAt.toISOString() : null,
      seller: seller ?? null,
    };
  } catch (error) {
    console.error('Database getUserWithSeller failed:', error);
    throw new Error('Unable to load account details.', { cause: error });
  }
}

export async function listCategories() {
  try {
    const rows = await db
      .select({
        id: categories.id,
        name: categories.name,
        slug: categories.slug,
        description: categories.description,
        productCount: sql<number>`count(${products.id})::int`,
      })
      .from(categories)
      .leftJoin(
        products,
        and(eq(products.categoryId, categories.id), eq(products.status, 'active')),
      )
      .groupBy(categories.id)
      .orderBy(categories.name);
    return rows;
  } catch (error) {
    console.error('Database listCategories failed:', error);
    throw new Error('Unable to load categories.', { cause: error });
  }
}

export interface ProductFilterParams {
  q?: string;
  category?: string;
  brand?: string;
  origin?: string;
  country?: string;
  tier?: string;
  scope?: 'all' | 'local' | 'international';
  minPriceCents?: number;
  maxPriceCents?: number;
  only3d?: boolean;
  international?: boolean;
  featured?: boolean;
  inStock?: boolean;
  sort?: string;
  limit?: number;
}

export async function listProducts(filters: ProductFilterParams = {}): Promise<ProductSummary[]> {
  try {
    const conditions = [eq(products.status, 'active')];

    if (filters.q && filters.q.trim()) {
      const pattern = `%${filters.q.trim()}%`;
      conditions.push(
        or(
          ilike(products.title, pattern),
          ilike(products.brand, pattern),
          ilike(products.description, pattern),
          ilike(categories.name, pattern),
          ilike(sellers.storeName, pattern),
        )!,
      );
    }
    if (filters.category && filters.category !== 'all') {
      conditions.push(eq(categories.slug, filters.category));
    }
    if (filters.brand && filters.brand !== 'all') {
      conditions.push(eq(products.brand, filters.brand));
    }
    if (filters.origin && filters.origin !== 'all') {
      conditions.push(eq(products.originCountry, filters.origin));
    }
    if (typeof filters.minPriceCents === 'number' && Number.isFinite(filters.minPriceCents)) {
      conditions.push(gte(products.priceCents, filters.minPriceCents));
    }
    if (typeof filters.maxPriceCents === 'number' && Number.isFinite(filters.maxPriceCents)) {
      conditions.push(lte(products.priceCents, filters.maxPriceCents));
    }
    if (filters.only3d) {
      conditions.push(eq(products.model3dEnabled, true));
    }
    if (filters.international) {
      conditions.push(eq(products.shipsInternationally, true));
    }
    if (filters.featured) {
      conditions.push(eq(products.featured, true));
    }
    if (filters.inStock) {
      conditions.push(gte(products.stock, 1));
    }

    const orderByClause =
      filters.sort === 'price_asc'
        ? products.priceCents
        : filters.sort === 'price_desc'
          ? desc(products.priceCents)
          : desc(products.featured);

    const rows = await db
      .select({
        id: products.id,
        sellerId: products.sellerId,
        sellerName: sellers.storeName,
        sellerSlug: sellers.slug,
        sellerCountry: sellers.country,
        sellerStatus: sellers.status,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        title: products.title,
        slug: products.slug,
        brand: products.brand,
        subcategory: products.subcategory,
        brandTier: products.brandTier,
        availableMarketsJson: products.availableMarketsJson,
        authenticityStatus: products.authenticityStatus,
        description: products.description,
        priceCents: products.priceCents,
        compareAtPriceCents: products.compareAtPriceCents,
        currency: products.currency,
        stock: products.stock,
        imageUrl: products.imageUrl,
        specsJson: products.specsJson,
        variantsJson: products.variantsJson,
        modelType: products.modelType,
        model3dEnabled: products.model3dEnabled,
        shipsInternationally: products.shipsInternationally,
        originCountry: products.originCountry,
        featured: products.featured,
        isDemoData: products.isDemoData,
        status: products.status,
      })
      .from(products)
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(and(...conditions))
      .orderBy(orderByClause, desc(products.createdAt))
      .limit(Math.min(filters.limit ?? 60, 100));

    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    const reviewStats = await db
      .select({
        productId: reviews.productId,
        avgRating: sql<number>`coalesce(round(avg(${reviews.rating})::numeric, 1), 0)::float`,
        reviewCount: sql<number>`count(*)::int`,
      })
      .from(reviews)
      .where(inArray(reviews.productId, ids))
      .groupBy(reviews.productId);

    const statsMap = new Map(reviewStats.map((s) => [s.productId, s]));
    const targetCountry = filters.country ? filters.country.toUpperCase() : null;
    const countryNameMap: Record<string, string> = {
      PK: 'pakistan',
      IN: 'india',
      US: 'united states',
      GB: 'united kingdom',
      AE: 'uae',
      DE: 'germany',
      SA: 'saudi arabia',
      CA: 'canada',
      AU: 'australia',
    };
    const mapped = rows.map((r) => {
      const stat = statsMap.get(r.id);
      const avail = safeJsonParse<string[]>(r.availableMarketsJson, ['ALL']);
      const originLower = r.originCountry.toLowerCase();
      const targetName = targetCountry ? countryNameMap[targetCountry] : undefined;
      const isLocalOrigin = targetName ? originLower.includes(targetName) : false;
      const isCrossBorder = targetCountry ? !isLocalOrigin : false;
      return {
        id: r.id,
        sellerId: r.sellerId,
        sellerName: r.sellerName,
        sellerSlug: r.sellerSlug,
        sellerCountry: r.sellerCountry,
        sellerStatus: r.sellerStatus,
        categoryId: r.categoryId,
        categoryName: r.categoryName,
        categorySlug: r.categorySlug,
        title: r.title,
        slug: r.slug,
        brand: r.brand,
        subcategory: r.subcategory,
        brandTier: (r.brandTier || 'premium') as ProductSummary['brandTier'],
        availableMarkets: avail,
        authenticityStatus: r.authenticityStatus,
        isCrossBorder,
        description: r.description,
        priceCents: r.priceCents,
        compareAtPriceCents: r.compareAtPriceCents,
        currency: r.currency,
        stock: r.stock,
        imageUrl: r.imageUrl,
        specs: safeJsonParse<Record<string, string>>(r.specsJson, {}),
        variants: safeJsonParse<ProductVariant[]>(r.variantsJson, []),
        modelType: (r.modelType || 'none') as ProductSummary['modelType'],
        model3dEnabled: r.model3dEnabled,
        shipsInternationally: r.shipsInternationally,
        originCountry: r.originCountry,
        featured: r.featured,
        isDemoData: r.isDemoData,
        status: r.status,
        avgRating: stat?.avgRating ?? 0,
        reviewCount: stat?.reviewCount ?? 0,
      };
    });

    return mapped.filter((p) => {
      if (filters.tier && filters.tier !== 'all' && p.brandTier !== filters.tier) return false;
      if (targetCountry) {
        const eligible =
          p.availableMarkets.includes('ALL') ||
          p.availableMarkets.includes(targetCountry) ||
          p.shipsInternationally;
        if (!eligible) return false;
        if (filters.scope === 'local' && p.isCrossBorder) return false;
        if (filters.scope === 'international' && !p.isCrossBorder) return false;
      }
      return true;
    });
  } catch (error) {
    console.error('Database listProducts failed:', error);
    throw new Error('Unable to load marketplace catalog.', { cause: error });
  }
}

export async function getProductBySlug(slug: string) {
  try {
    const [row] = await db
      .select({
        id: products.id,
        sellerId: products.sellerId,
        sellerName: sellers.storeName,
        sellerSlug: sellers.slug,
        sellerCountry: sellers.country,
        sellerCity: sellers.city,
        sellerDescription: sellers.description,
        sellerReturnPolicy: sellers.returnPolicy,
        sellerLeadDays: sellers.shippingLeadDays,
        sellerStatus: sellers.status,
        categoryId: products.categoryId,
        categoryName: categories.name,
        categorySlug: categories.slug,
        title: products.title,
        slug: products.slug,
        brand: products.brand,
        description: products.description,
        priceCents: products.priceCents,
        compareAtPriceCents: products.compareAtPriceCents,
        currency: products.currency,
        stock: products.stock,
        imageUrl: products.imageUrl,
        specsJson: products.specsJson,
        variantsJson: products.variantsJson,
        modelType: products.modelType,
        model3dEnabled: products.model3dEnabled,
        shipsInternationally: products.shipsInternationally,
        originCountry: products.originCountry,
        featured: products.featured,
        isDemoData: products.isDemoData,
        status: products.status,
      })
      .from(products)
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(products.slug, slug))
      .limit(1);

    if (!row) return null;

    const productReviews = await db
      .select()
      .from(reviews)
      .where(eq(reviews.productId, row.id))
      .orderBy(desc(reviews.createdAt))
      .limit(40);

    const avgRating =
      productReviews.length > 0
        ? Math.round(
            (productReviews.reduce((acc, r) => acc + r.rating, 0) / productReviews.length) * 10,
          ) / 10
        : 0;

    return {
      product: {
        id: row.id,
        sellerId: row.sellerId,
        sellerName: row.sellerName,
        sellerSlug: row.sellerSlug,
        sellerCountry: row.sellerCountry,
        sellerStatus: row.sellerStatus,
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        categorySlug: row.categorySlug,
        title: row.title,
        slug: row.slug,
        brand: row.brand,
        description: row.description,
        priceCents: row.priceCents,
        compareAtPriceCents: row.compareAtPriceCents,
        currency: row.currency,
        stock: row.stock,
        imageUrl: row.imageUrl,
        specs: safeJsonParse<Record<string, string>>(row.specsJson, {}),
        variants: safeJsonParse<ProductVariant[]>(row.variantsJson, []),
        modelType: (row.modelType || 'none') as ProductSummary['modelType'],
        model3dEnabled: row.model3dEnabled,
        shipsInternationally: row.shipsInternationally,
        originCountry: row.originCountry,
        featured: row.featured,
        isDemoData: row.isDemoData,
        status: row.status,
        avgRating,
        reviewCount: productReviews.length,
      } satisfies ProductSummary,
      sellerDetails: {
        storeName: row.sellerName,
        slug: row.sellerSlug,
        country: row.sellerCountry,
        city: row.sellerCity,
        description: row.sellerDescription,
        returnPolicy: row.sellerReturnPolicy,
        shippingLeadDays: row.sellerLeadDays,
        status: row.sellerStatus,
      },
      reviews: productReviews.map((r) => ({
        id: r.id,
        productId: r.productId,
        authorName: r.authorName,
        rating: r.rating,
        title: r.title,
        body: r.body,
        verifiedPurchase: r.verifiedPurchase,
        createdAt: r.createdAt.toISOString(),
      })),
    };
  } catch (error) {
    console.error('Database getProductBySlug failed:', error);
    throw new Error('Unable to load product details.', { cause: error });
  }
}

export async function listShoppableVideos() {
  try {
    return await db
      .select({
        id: shoppableVideos.id,
        sellerId: shoppableVideos.sellerId,
        sellerName: sellers.storeName,
        sellerCountry: sellers.country,
        productId: shoppableVideos.productId,
        productSlug: products.slug,
        productTitle: products.title,
        productPriceCents: products.priceCents,
        productImageUrl: products.imageUrl,
        title: shoppableVideos.title,
        caption: shoppableVideos.caption,
        posterUrl: shoppableVideos.posterUrl,
        durationLabel: shoppableVideos.durationLabel,
        likesCount: shoppableVideos.likesCount,
      })
      .from(shoppableVideos)
      .innerJoin(sellers, eq(shoppableVideos.sellerId, sellers.id))
      .innerJoin(products, eq(shoppableVideos.productId, products.id))
      .where(eq(products.status, 'active'))
      .orderBy(desc(shoppableVideos.createdAt))
      .limit(24);
  } catch (error) {
    console.error('Database listShoppableVideos failed:', error);
    throw new Error('Unable to load shoppable stories.', { cause: error });
  }
}

export async function listCartForUser(userId: number) {
  try {
    return await db
      .select({
        id: cartItems.id,
        productId: cartItems.productId,
        title: products.title,
        slug: products.slug,
        brand: products.brand,
        imageUrl: products.imageUrl,
        priceCents: products.priceCents,
        stock: products.stock,
        sellerId: products.sellerId,
        sellerName: sellers.storeName,
        variantLabel: cartItems.variantLabel,
        quantity: cartItems.quantity,
        originCountry: products.originCountry,
      })
      .from(cartItems)
      .innerJoin(products, eq(cartItems.productId, products.id))
      .innerJoin(sellers, eq(products.sellerId, sellers.id))
      .where(eq(cartItems.userId, userId))
      .orderBy(desc(cartItems.createdAt));
  } catch (error) {
    console.error('Database listCartForUser failed:', error);
    throw new Error('Unable to load your shopping bag.', { cause: error });
  }
}

export async function listOrdersForUser(userId: number) {
  try {
    const orderRows = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt))
      .limit(50);

    if (orderRows.length === 0) return [];
    const orderIds = orderRows.map((o) => o.id);
    const items = await db
      .select()
      .from(orderItems)
      .where(inArray(orderItems.orderId, orderIds));

    const itemsByOrder = new Map<number, typeof items>();
    for (const item of items) {
      const list = itemsByOrder.get(item.orderId) ?? [];
      list.push(item);
      itemsByOrder.set(item.orderId, list);
    }

    return orderRows.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      paymentMethod: o.paymentMethod,
      paymentStatus: o.paymentStatus,
      selectedBankCode: o.selectedBankCode,
      selectedBankName: o.selectedBankName,
      paymentReference: o.paymentReference,
      shippingMethod: o.shippingMethod,
      subtotalCents: o.subtotalCents,
      discountCents: o.discountCents,
      shippingCents: o.shippingCents,
      taxCents: o.taxCents,
      codFeeCents: o.codFeeCents,
      totalCents: o.totalCents,
      promoCode: o.promoCode,
      currency: o.currency,
      displayCurrency: o.displayCurrency,
      shippingName: o.shippingName,
      shippingPhone: o.shippingPhone,
      shippingAddress: o.shippingAddress,
      shippingCity: o.shippingCity,
      shippingRegion: o.shippingRegion,
      shippingCountry: o.shippingCountry,
      shippingCountryCode: o.shippingCountryCode,
      postalCode: o.postalCode,
      trackingNumber: o.trackingNumber,
      createdAt: o.createdAt.toISOString(),
      items: (itemsByOrder.get(o.id) ?? []).map((it) => ({
        id: it.id,
        productId: it.productId,
        sellerId: it.sellerId,
        productTitle: it.productTitle,
        variantLabel: it.variantLabel,
        unitPriceCents: it.unitPriceCents,
        quantity: it.quantity,
        fulfillmentStatus: it.fulfillmentStatus,
      })),
    }));
  } catch (error) {
    console.error('Database listOrdersForUser failed:', error);
    throw new Error('Unable to load orders.', { cause: error });
  }
}

export async function listWishlistProductIds(userId: number): Promise<number[]> {
  try {
    const rows = await db
      .select({ productId: wishlistItems.productId })
      .from(wishlistItems)
      .where(eq(wishlistItems.userId, userId));
    return rows.map((r) => r.productId);
  } catch (error) {
    console.error('Database listWishlistProductIds failed:', error);
    throw new Error('Unable to load saved items.', { cause: error });
  }
}

export async function recordAuditLog(
  actorUserId: number | null,
  action: string,
  entityType: string,
  entityId: string | null,
  details: string,
) {
  try {
    await db.insert(auditLogs).values({
      actorUserId,
      action,
      entityType,
      entityId,
      details,
    });
  } catch (error) {
    console.error('Audit log insert failed:', error);
  }
}

export async function listVerifiedSellers() {
  try {
    return await db
      .select({
        id: sellers.id,
        storeName: sellers.storeName,
        slug: sellers.slug,
        description: sellers.description,
        country: sellers.country,
        city: sellers.city,
        status: sellers.status,
        shippingLeadDays: sellers.shippingLeadDays,
        productCount: sql<number>`count(${products.id})::int`,
      })
      .from(sellers)
      .leftJoin(products, and(eq(products.sellerId, sellers.id), eq(products.status, 'active')))
      .where(eq(sellers.status, 'verified'))
      .groupBy(sellers.id)
      .orderBy(sellers.storeName);
  } catch (error) {
    console.error('Database listVerifiedSellers failed:', error);
    throw new Error('Unable to load featured sellers.', { cause: error });
  }
}
