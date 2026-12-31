import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  photoUrl: text('photo_url'),
  phone: text('phone').notNull().default(''),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('google'), // 'email' | 'google' | 'both'
  emailVerified: boolean('email_verified').notNull().default(false),
  accountStatus: text('account_status').notNull().default('active'), // 'active' | 'suspended'
  termsAcceptedAt: timestamp('terms_accepted_at'),
  lastLoginAt: timestamp('last_login_at'),
  role: text('role').notNull().default('customer'), // 'customer' | 'seller' | 'admin'
  authorizedMarketsJson: text('authorized_markets_json').notNull().default('["ALL"]'),
  preferredCurrency: text('preferred_currency').notNull().default('USD'),
  preferredCountry: text('preferred_country').notNull().default('US'),
  preferredRegion: text('preferred_region').notNull().default(''),
  preferredLanguage: text('preferred_language').notNull().default('en'),
  timeZone: text('time_zone').notNull().default('UTC'),
  dateFormat: text('date_format').notNull().default('MMM D, YYYY'),
  measurementUnit: text('measurement_unit').notNull().default('metric'), // 'metric' | 'imperial'
  themeMode: text('theme_mode').notNull().default('system'), // 'light' | 'dark' | 'system'
  preferredPaymentMethod: text('preferred_payment_method').notNull().default('cod'),
  favoriteCategoriesJson: text('favorite_categories_json').notNull().default('[]'),
  aiPersonalization: boolean('ai_personalization').notNull().default(true),
  notifOrderUpdates: boolean('notif_order_updates').notNull().default(true),
  notifShipping: boolean('notif_shipping').notNull().default(true),
  notifPayments: boolean('notif_payments').notNull().default(true),
  notifPromos: boolean('notif_promos').notNull().default(false),
  notifAiSuggestions: boolean('notif_ai_suggestions').notNull().default(true),
  notifSellerUpdates: boolean('notif_seller_updates').notNull().default(true),
  privacyAnalytics: boolean('privacy_analytics').notNull().default(true),
  deletionRequestedAt: timestamp('deletion_requested_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Server-side hashed authentication sessions (never store plaintext tokens)
export const authSessions = pgTable('auth_sessions', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  userAgent: text('user_agent').notNull().default(''),
  expiresAt: timestamp('expires_at').notNull(),
  revokedAt: timestamp('revoked_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Single-use expiring tokens for password reset & email verification (SHA-256 hashed)
export const authTokens = pgTable('auth_tokens', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  purpose: text('purpose').notNull(), // 'password_reset' | 'email_verify'
  expiresAt: timestamp('expires_at').notNull(),
  usedAt: timestamp('used_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Scalable global market configuration table (replaces hardcoded country-only lists)
export const markets = pgTable('markets', {
  id: serial('id').primaryKey(),
  countryCode: text('country_code').notNull().unique(), // 'PK', 'IN', 'US', 'GB', 'AE', 'SA', 'CA', 'AU', 'DE'
  name: text('name').notNull(),
  defaultCurrency: text('default_currency').notNull(),
  locale: text('locale').notNull().default('en-US'),
  active: boolean('active').notNull().default(true),
  codAvailable: boolean('cod_available').notNull().default(false),
  codFeeUsdCents: integer('cod_fee_usd_cents').notNull().default(0),
  taxRatePercent: real('tax_rate_percent').notNull().default(0),
  taxLabel: text('tax_label').notNull().default(''),
  regionLabel: text('region_label').notNull().default('State / Province'),
  postalLabel: text('postal_label').notNull().default('Postal Code'),
  postalPlaceholder: text('postal_placeholder').notNull().default('10001'),
  postalPattern: text('postal_pattern').notNull().default('^.+$'),
  phonePlaceholder: text('phone_placeholder').notNull().default('+1 555 000 0000'),
  shippingStandardUsdCents: integer('shipping_standard_usd_cents').notNull().default(2000),
  shippingExpressUsdCents: integer('shipping_express_usd_cents').notNull().default(4500),
  freeShippingThresholdCents: integer('free_shipping_threshold_cents').notNull().default(50000),
  deliveryPartnersNote: text('delivery_partners_note').notNull().default(''),
  crossBorderDutyNote: text('cross_border_duty_note').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const marketBrands = pgTable('market_brands', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  countryCode: text('country_code').notNull(), // 'PK', 'IN', 'US', 'GB', 'AE', 'GLOBAL'
  availableMarketsJson: text('available_markets_json').notNull().default('["ALL"]'),
  tier: text('tier').notNull().default('premium'), // 'affordable' | 'premium' | 'elite'
  categoryLabel: text('category_label').notNull().default('Fashion & Lifestyle'),
  originCountry: text('origin_country').notNull().default(''),
  description: text('description').notNull().default(''),
  verificationStatus: text('verification_status').notNull().default('illustrative_onboarding'), // 'illustrative_onboarding' | 'verified'
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const marketPaymentMethods = pgTable('market_payment_methods', {
  id: serial('id').primaryKey(),
  countryCode: text('country_code').notNull(),
  code: text('code').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull().default('bank'), // 'cod' | 'bank' | 'upi' | 'wallet' | 'card_gateway'
  rail: text('rail').notNull().default(''),
  configStatus: text('config_status').notNull().default('directory_manual'), // 'live' | 'directory_manual' | 'requires_credentials'
  note: text('note').notNull().default(''),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => [
  uniqueIndex('market_payment_country_code_idx').on(table.countryCode, table.code),
]);

// VINTORA FRESH — Regional grocery stores & fresh produce
export const freshStores = pgTable('fresh_stores', {
  id: serial('id').primaryKey(),
  countryCode: text('country_code').notNull(),
  city: text('city').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  deliveryWindow: text('delivery_window').notNull().default(''),
  minOrderUsdCents: integer('min_order_usd_cents').notNull().default(1500),
  coverageNote: text('coverage_note').notNull().default(''),
  latitude: real('latitude'),
  longitude: real('longitude'),
  serviceRadiusKm: real('service_radius_km').notNull().default(30),
  status: text('status').notNull().default('onboarding_preview'), // 'onboarding_preview' | 'live'
  isDemoData: boolean('is_demo_data').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const freshItems = pgTable('fresh_items', {
  id: serial('id').primaryKey(),
  storeId: integer('store_id')
    .references(() => freshStores.id, { onDelete: 'cascade' })
    .notNull(),
  countryCode: text('country_code').notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Produce'),
  department: text('department').notNull().default('produce'),
  fulfillmentType: text('fulfillment_type').notNull().default('fresh_grocery'),
  brand: text('brand').notNull().default(''),
  modelNumber: text('model_number').notNull().default(''),
  unitLabel: text('unit_label').notNull().default('1 kg'),
  unitType: text('unit_type').notNull().default('unit'), // 'weight' | 'volume' | 'count' | 'unit'
  baseUnitLabel: text('base_unit_label').notNull().default('1 unit'),
  minQty: real('min_qty').notNull().default(1),
  maxQty: real('max_qty').notNull().default(100), // 100 kg max for weight-based groceries
  allowCustomWeight: boolean('allow_custom_weight').notNull().default(false),
  priceUsdCents: integer('price_usd_cents').notNull(),
  freshnessNote: text('freshness_note').notNull().default('Regional seasonal harvest'),
  warrantyLabel: text('warranty_label').notNull().default(''),
  returnPolicy: text('return_policy').notNull().default(''),
  storageNote: text('storage_note').notNull().default(''),
  weightOptionsJson: text('weight_options_json').notNull().default('[]'),
  specsJson: text('specs_json').notNull().default('{}'),
  imageUrl: text('image_url').notNull().default(''),
  imagesJson: text('images_json').notNull().default('[]'),
  stockQty: integer('stock_qty').notNull().default(25),
  isOrganic: boolean('is_organic').notNull().default(false),
  inStock: boolean('in_stock').notNull().default(true),
  isDemoData: boolean('is_demo_data').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// VINTORA GROCERY — Dedicated orders (kept separate by fulfillmentType)
export const freshOrders = pgTable('fresh_orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  countryCode: text('country_code').notNull().default('US'),
  fulfillmentType: text('fulfillment_type').notNull().default('fresh_grocery'),
  deliveryMode: text('delivery_mode').notNull().default('delivery'),
  scheduledSlot: text('scheduled_slot').notNull().default(''),
  subscriptionCadence: text('subscription_cadence').notNull().default('one_time'),
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  address: text('address').notNull().default(''),
  city: text('city').notNull(),
  landmark: text('landmark').notNull().default(''),
  latitude: real('latitude'),
  longitude: real('longitude'),
  isGpsVerified: boolean('is_gps_verified').notNull().default(false),
  notes: text('notes').notNull().default(''),
  subtotalCents: integer('subtotal_cents').notNull(),
  deliveryFeeCents: integer('delivery_fee_cents').notNull().default(0),
  totalCents: integer('total_cents').notNull(),
  currency: text('currency').notNull().default('USD'),
  paymentMethod: text('payment_method').notNull().default('cod'),
  status: text('status').notNull().default('confirmed_cod'),
  isDemoOrder: boolean('is_demo_order').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const freshOrderItems = pgTable('fresh_order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => freshOrders.id, { onDelete: 'cascade' })
    .notNull(),
  freshItemId: integer('fresh_item_id')
    .references(() => freshItems.id, { onDelete: 'restrict' })
    .notNull(),
  itemName: text('item_name').notNull(),
  weightLabel: text('weight_label').notNull().default('Standard'),
  unitType: text('unit_type').notNull().default('unit'),
  requestedGrams: integer('requested_grams'),
  unitPriceCents: integer('unit_price_cents').notNull(),
  quantity: integer('quantity').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

// VINTORA FOOD — Regional restaurants, menus, online ordering & table reservations
export const foodRestaurants = pgTable('food_restaurants', {
  id: serial('id').primaryKey(),
  ownerUserId: integer('owner_user_id').references(() => users.id, { onDelete: 'set null' }),
  countryCode: text('country_code').notNull(),
  city: text('city').notNull(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  cuisine: text('cuisine').notNull(),
  categorySlug: text('category_slug').notNull().default('casual'), // 'fine_dining'|'casual'|'cafe_bakery'|'bbq_grill'|'regional'|'seafood'|'vegetarian'|'fast_casual'|'cloud_kitchen'
  hoursLabel: text('hours_label').notNull().default('11:00 – 23:00'),
  address: text('address').notNull().default(''),
  phone: text('phone').notNull().default(''),
  openHour: integer('open_hour').notNull().default(11),
  closeHour: integer('close_hour').notNull().default(23),
  priceTier: text('price_tier').notNull().default('$$'),
  deliveryPartnerNote: text('delivery_partner_note').notNull().default(''),
  description: text('description').notNull().default(''),
  policyNote: text('policy_note').notNull().default(''),
  avgPrepMins: integer('avg_prep_mins').notNull().default(35),
  reservationEnabled: boolean('reservation_enabled').notNull().default(true),
  deliveryEnabled: boolean('delivery_enabled').notNull().default(true),
  pickupEnabled: boolean('pickup_enabled').notNull().default(true),
  maxGuestsPerSlot: integer('max_guests_per_slot').notNull().default(24),
  slotDurationMins: integer('slot_duration_mins').notNull().default(90),
  indoorTables: integer('indoor_tables').notNull().default(8),
  outdoorTables: integer('outdoor_tables').notNull().default(4),
  smokingAvailable: boolean('smoking_available').notNull().default(false),
  latitude: real('latitude'),
  longitude: real('longitude'),
  deliveryRadiusKm: real('delivery_radius_km').notNull().default(18),
  galleryJson: text('gallery_json').notNull().default('[]'),
  status: text('status').notNull().default('onboarding_preview'), // 'onboarding_preview' | 'partner_active' | 'live'
  isDemoData: boolean('is_demo_data').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const foodMenuItems = pgTable('food_menu_items', {
  id: serial('id').primaryKey(),
  restaurantId: integer('restaurant_id')
    .references(() => foodRestaurants.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  category: text('category').notNull().default('Mains'),
  description: text('description').notNull().default(''),
  priceUsdCents: integer('price_usd_cents').notNull(),
  imageUrl: text('image_url').notNull().default(''),
  sizesJson: text('sizes_json').notNull().default('[]'),
  addonsJson: text('addons_json').notNull().default('[]'),
  isCombo: boolean('is_combo').notNull().default(false),
  dietaryTag: text('dietary_tag').notNull().default(''),
  available: boolean('available').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const foodOrders = pgTable('food_orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  restaurantId: integer('restaurant_id')
    .references(() => foodRestaurants.id, { onDelete: 'cascade' })
    .notNull(),
  countryCode: text('country_code').notNull().default('US'),
  orderMode: text('order_mode').notNull().default('delivery'), // 'delivery' | 'pickup'
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  address: text('address').notNull().default(''),
  city: text('city').notNull(),
  landmark: text('landmark').notNull().default(''),
  latitude: real('latitude'),
  longitude: real('longitude'),
  isGpsVerified: boolean('is_gps_verified').notNull().default(false),
  promoCode: text('promo_code'),
  specialInstructions: text('special_instructions').notNull().default(''),
  subtotalCents: integer('subtotal_cents').notNull(),
  discountCents: integer('discount_cents').notNull().default(0),
  deliveryFeeCents: integer('delivery_fee_cents').notNull().default(0),
  totalCents: integer('total_cents').notNull(),
  currency: text('currency').notNull().default('USD'),
  paymentMethod: text('payment_method').notNull().default('cod'), // 'cod' | 'pay_at_pickup' | 'bank_pending'
  status: text('status').notNull().default('received'), // 'received' | 'preparing' | 'ready' | 'out_for_delivery' | 'completed' | 'cancelled'
  isDemoOrder: boolean('is_demo_order').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const foodOrderItems = pgTable('food_order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => foodOrders.id, { onDelete: 'cascade' })
    .notNull(),
  menuItemId: integer('menu_item_id')
    .references(() => foodMenuItems.id, { onDelete: 'restrict' })
    .notNull(),
  itemName: text('item_name').notNull(),
  sizeLabel: text('size_label').notNull().default('Regular'),
  addonsJson: text('addons_json').notNull().default('[]'),
  specialInstructions: text('special_instructions').notNull().default(''),
  unitPriceCents: integer('unit_price_cents').notNull(),
  quantity: integer('quantity').notNull(),
  lineTotalCents: integer('line_total_cents').notNull(),
});

export const foodReservations = pgTable('food_reservations', {
  id: serial('id').primaryKey(),
  bookingRef: text('booking_ref').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  restaurantId: integer('restaurant_id')
    .references(() => foodRestaurants.id, { onDelete: 'cascade' })
    .notNull(),
  reservationDate: text('reservation_date').notNull(), // 'YYYY-MM-DD'
  timeSlot: text('time_slot').notNull(), // '19:00'
  guestCount: integer('guest_count').notNull(),
  seatingPreference: text('seating_preference').notNull().default('any'), // 'indoor' | 'outdoor' | 'any'
  smokingPreference: text('smoking_preference').notNull().default('non_smoking'), // 'non_smoking' | 'smoking'
  occasion: text('occasion').notNull().default(''),
  specialRequests: text('special_requests').notNull().default(''),
  guestName: text('guest_name').notNull(),
  guestPhone: text('guest_phone').notNull(),
  status: text('status').notNull().default('confirmed'), // 'confirmed' | 'modified' | 'cancelled' | 'completed'
  isDemoBooking: boolean('is_demo_booking').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userAddresses = pgTable('user_addresses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  label: text('label').notNull().default('Home'),
  recipientName: text('recipient_name').notNull(),
  phone: text('phone').notNull(),
  streetAddress: text('street_address').notNull(),
  apartment: text('apartment').notNull().default(''),
  buildingFloor: text('building_floor').notNull().default(''),
  area: text('area').notNull().default(''),
  city: text('city').notNull(),
  regionState: text('region_state').notNull().default(''),
  countryCode: text('country_code').notNull().default('US'),
  postalCode: text('postal_code').notNull(),
  landmark: text('landmark').notNull().default(''),
  deliveryInstructions: text('delivery_instructions').notNull().default(''),
  latitude: real('latitude'),
  longitude: real('longitude'),
  gpsAccuracyMeters: real('gps_accuracy_meters'),
  isGpsVerified: boolean('is_gps_verified').notNull().default(false),
  isDefaultShipping: boolean('is_default_shipping').notNull().default(false),
  isDefaultBilling: boolean('is_default_billing').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const sellers = pgTable('sellers', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  storeName: text('store_name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull(),
  country: text('country').notNull(),
  countryCode: text('country_code').notNull().default('US'),
  regionState: text('region_state').notNull().default(''),
  city: text('city').notNull().default(''),
  postalCode: text('postal_code').notNull().default(''),
  eligibleMarketsJson: text('eligible_markets_json').notNull().default('["ALL"]'),
  codEnabled: boolean('cod_enabled').notNull().default(false),
  codCrossBorderEnabled: boolean('cod_cross_border_enabled').notNull().default(false),
  codShippingProvider: text('cod_shipping_provider').notNull().default('local_courier'),
  status: text('status').notNull().default('pending'), // 'pending' | 'verified' | 'suspended'
  returnPolicy: text('return_policy').notNull().default('30-day return window in original packaging.'),
  shippingLeadDays: integer('shipping_lead_days').notNull().default(3),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Explicit seller-location-based Cash on Delivery (COD) coverage areas.
// Strict default: if a seller has zero active rows here, COD is unavailable everywhere.
export const sellerCodCoverage = pgTable('seller_cod_coverage', {
  id: serial('id').primaryKey(),
  sellerId: integer('seller_id')
    .references(() => sellers.id, { onDelete: 'cascade' })
    .notNull(),
  countryCode: text('country_code').notNull(), // ISO-2 uppercase
  regionState: text('region_state').notNull().default(''),
  city: text('city').notNull().default(''),
  postalPrefixesJson: text('postal_prefixes_json').notNull().default('[]'), // exact codes, prefixes (75*), or ranges (74000-75999)
  shippingProvider: text('shipping_provider').notNull().default('local_courier'),
  isActive: boolean('is_active').notNull().default(true),
  notes: text('notes').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  sellerId: integer('seller_id')
    .references(() => sellers.id, { onDelete: 'cascade' })
    .notNull(),
  categoryId: integer('category_id')
    .references(() => categories.id, { onDelete: 'restrict' })
    .notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  brand: text('brand').notNull(),
  subcategory: text('subcategory').notNull().default(''),
  brandTier: text('brand_tier').notNull().default('premium'), // 'affordable' | 'premium' | 'elite'
  availableMarketsJson: text('available_markets_json').notNull().default('["ALL"]'),
  authenticityStatus: text('authenticity_status').notNull().default('verified_atelier'), // 'standard' | 'verified_atelier' | 'elite_authenticated'
  localPricingJson: text('local_pricing_json').notNull().default('{}'),
  description: text('description').notNull(),
  priceCents: integer('price_cents').notNull(),
  compareAtPriceCents: integer('compare_at_price_cents'),
  currency: text('currency').notNull().default('USD'),
  stock: integer('stock').notNull().default(0),
  imageUrl: text('image_url').notNull(),
  specsJson: text('specs_json').notNull().default('{}'),
  variantsJson: text('variants_json').notNull().default('[]'),
  modelType: text('model_type').notNull().default('none'),
  model3dEnabled: boolean('model_3d_enabled').notNull().default(false),
  shipsInternationally: boolean('ships_internationally').notNull().default(true),
  originCountry: text('origin_country').notNull(),
  featured: boolean('featured').notNull().default(false),
  isDemoData: boolean('is_demo_data').notNull().default(false),
  status: text('status').notNull().default('active'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: serial('id').primaryKey(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  authorName: text('author_name').notNull(),
  rating: integer('rating').notNull(),
  title: text('title').notNull().default(''),
  body: text('body').notNull(),
  verifiedPurchase: boolean('verified_purchase').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cartItems = pgTable(
  'cart_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantLabel: text('variant_label').notNull().default('Standard'),
    quantity: integer('quantity').notNull().default(1),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('cart_user_product_variant_idx').on(
      table.userId,
      table.productId,
      table.variantLabel,
    ),
  ],
);

export const savedForLater = pgTable(
  'saved_for_later',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    variantLabel: text('variant_label').notNull().default('Standard'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('saved_user_product_variant_idx').on(
      table.userId,
      table.productId,
      table.variantLabel,
    ),
  ],
);

export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    productId: integer('product_id')
      .references(() => products.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('wishlist_user_product_idx').on(table.userId, table.productId)],
);

export const promoCodes = pgTable('promo_codes', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  description: text('description').notNull().default(''),
  discountType: text('discount_type').notNull().default('percent'), // 'percent' | 'fixed_usd_cents'
  discountValue: integer('discount_value').notNull(),
  minSubtotalCents: integer('min_subtotal_cents').notNull().default(0),
  marketScope: text('market_scope').notNull().default('ALL'), // 'ALL' or country code
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  orderNumber: text('order_number').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  idempotencyKey: text('idempotency_key').unique(),
  status: text('status').notNull().default('confirmed_cod'),
  paymentMethod: text('payment_method').notNull().default('cod'),
  paymentStatus: text('payment_status').notNull().default('cod_due'),
  selectedBankCode: text('selected_bank_code'),
  selectedBankName: text('selected_bank_name'),
  paymentReference: text('payment_reference'),
  shippingMethod: text('shipping_method').notNull().default('standard'),
  subtotalCents: integer('subtotal_cents').notNull(),
  discountCents: integer('discount_cents').notNull().default(0),
  shippingCents: integer('shipping_cents').notNull(),
  taxCents: integer('tax_cents').notNull().default(0),
  codFeeCents: integer('cod_fee_cents').notNull().default(0),
  totalCents: integer('total_cents').notNull(),
  promoCode: text('promo_code'),
  currency: text('currency').notNull().default('USD'),
  displayCurrency: text('display_currency').notNull().default('USD'),
  shippingName: text('shipping_name').notNull(),
  shippingPhone: text('shipping_phone').notNull(),
  shippingAddress: text('shipping_address').notNull(),
  shippingCity: text('shipping_city').notNull(),
  shippingRegion: text('shipping_region').notNull().default(''),
  shippingCountry: text('shipping_country').notNull(),
  shippingCountryCode: text('shipping_country_code').notNull().default('US'),
  postalCode: text('postal_code').notNull(),
  trackingNumber: text('tracking_number'),
  codEligibilitySnapshotJson: text('cod_eligibility_snapshot_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const bankTransferRecords = pgTable('bank_transfer_records', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  countryCode: text('country_code').notNull(),
  bankCode: text('bank_code').notNull(),
  bankName: text('bank_name').notNull(),
  amountUsdCents: integer('amount_usd_cents').notNull(),
  displayCurrency: text('display_currency').notNull(),
  transactionReference: text('transaction_reference').notNull().default(''),
  customerNote: text('customer_note').notNull().default(''),
  status: text('status').notNull().default('pending_verification'),
  adminNote: text('admin_note').notNull().default(''),
  verifiedAt: timestamp('verified_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Cryptocurrency payment intents (non-custodial provider-only — never stores private keys or seed phrases)
export const cryptoPaymentIntents = pgTable('crypto_payment_intents', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  provider: text('provider').notNull(), // 'coinbase_commerce' | 'nowpayments' | 'bitpay'
  providerChargeId: text('provider_charge_id').unique(),
  idempotencyKey: text('idempotency_key').notNull().unique(),
  assetSymbol: text('asset_symbol').notNull(), // 'BTC' | 'ETH' | 'USDC' | 'USDT' | 'LTC' | 'SOL'
  network: text('network').notNull(), // 'bitcoin' | 'ethereum' | 'polygon' | 'arbitrum' | 'base' | 'tron' | 'litecoin' | 'solana'
  countryCode: text('country_code').notNull(),
  fiatAmountUsdCents: integer('fiat_amount_usd_cents').notNull(),
  cryptoAmountExpected: text('crypto_amount_expected').notNull(),
  exchangeRateUsd: text('exchange_rate_usd').notNull(),
  rateQuotedAt: timestamp('rate_quoted_at').notNull(),
  rateExpiresAt: timestamp('rate_expires_at').notNull(),
  paymentAddress: text('payment_address').notNull().default(''),
  hostedUrl: text('hosted_url').notNull().default(''),
  paymentUri: text('payment_uri').notNull().default(''),
  status: text('status').notNull().default('awaiting_payment'),
  requiredConfirmations: integer('required_confirmations').notNull().default(2),
  receivedConfirmations: integer('received_confirmations').notNull().default(0),
  txHash: text('tx_hash').unique(),
  amountReceived: text('amount_received').notNull().default('0'),
  expiresAt: timestamp('expires_at').notNull(),
  providerPayloadNote: text('provider_payload_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Transparent cryptocurrency refund workflow records
export const cryptoRefundRequests = pgTable('crypto_refund_requests', {
  id: serial('id').primaryKey(),
  cryptoIntentId: integer('crypto_intent_id')
    .references(() => cryptoPaymentIntents.id, { onDelete: 'cascade' })
    .notNull(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  originalTxRef: text('original_tx_ref').notNull(),
  assetSymbol: text('asset_symbol').notNull(),
  network: text('network').notNull(),
  refundEligibility: text('refund_eligibility').notNull().default('pending_review'), // 'eligible' | 'pending_review' | 'ineligible'
  refundAmountCrypto: text('refund_amount_crypto').notNull().default(''),
  refundAmountUsdCents: integer('refund_amount_usd_cents').notNull(),
  destinationAddress: text('destination_address').notNull(),
  destinationVerified: boolean('destination_verified').notNull().default(false),
  applicableFeeNote: text('applicable_fee_note').notNull().default('On-chain network fee deducted at broadcast time.'),
  exchangeRateTreatment: text('exchange_rate_treatment').notNull().default('USD settlement value converted at refund execution spot rate.'),
  refundTxRef: text('refund_tx_ref').notNull().default(''),
  status: text('status').notNull().default('under_review'), // 'requested' | 'under_review' | 'approved' | 'sent' | 'rejected'
  adminNote: text('admin_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Tokenized Google Pay / Apple Pay payment attempts (never stores PAN, CVV, or raw wallet tokens)
export const walletPaymentAttempts = pgTable('wallet_payment_attempts', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  walletType: text('wallet_type').notNull(), // 'google_pay' | 'apple_pay'
  processor: text('processor').notNull().default('unconfigured'), // 'stripe' | 'checkout' | 'adyen' | 'unconfigured'
  idempotencyKey: text('idempotency_key').notNull().unique(),
  countryCode: text('country_code').notNull(),
  currency: text('currency').notNull().default('USD'),
  amountUsdCents: integer('amount_usd_cents').notNull(),
  cardNetwork: text('card_network').notNull().default(''),
  cardLast4: text('card_last4').notNull().default(''),
  tokenFingerprint: text('token_fingerprint').notNull().default(''),
  processorTxId: text('processor_tx_id').notNull().default(''),
  status: text('status').notNull().default('awaiting_processor'), // 'created' | 'authorizing' | 'verified' | 'failed' | 'cancelled' | 'awaiting_processor'
  failureReason: text('failure_reason').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const orderItems = pgTable('order_items', {
  id: serial('id').primaryKey(),
  orderId: integer('order_id')
    .references(() => orders.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'restrict' })
    .notNull(),
  sellerId: integer('seller_id')
    .references(() => sellers.id, { onDelete: 'restrict' })
    .notNull(),
  productTitle: text('product_title').notNull(),
  variantLabel: text('variant_label').notNull().default('Standard'),
  unitPriceCents: integer('unit_price_cents').notNull(),
  quantity: integer('quantity').notNull(),
  fulfillmentStatus: text('fulfillment_status').notNull().default('pending'),
});

export const shoppableVideos = pgTable('shoppable_videos', {
  id: serial('id').primaryKey(),
  sellerId: integer('seller_id')
    .references(() => sellers.id, { onDelete: 'cascade' })
    .notNull(),
  productId: integer('product_id')
    .references(() => products.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  caption: text('caption').notNull(),
  posterUrl: text('poster_url').notNull(),
  durationLabel: text('duration_label').notNull().default('0:42'),
  likesCount: integer('likes_count').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aiConversations = pgTable('ai_conversations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  recommendedSlugsJson: text('recommended_slugs_json').notNull().default('[]'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const supportTickets = pgTable('support_tickets', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  category: text('category').notNull().default('general'),
  orderNumber: text('order_number'),
  subject: text('subject').notNull(),
  message: text('message').notNull(),
  status: text('status').notNull().default('open'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: text('details').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// VINTORA Cards — Applications & issuance lifecycle (never stores PAN, CVV, PIN, or raw ID documents)
export const vintoraCardApplications = pgTable('vintora_card_applications', {
  id: serial('id').primaryKey(),
  applicationRef: text('application_ref').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  edition: text('edition').notNull(), // 'standard' | 'premium'
  countryCode: text('country_code').notNull().default('US'),
  currency: text('currency').notNull().default('USD'),
  cardholderName: text('cardholder_name').notNull(),
  deliveryAddressId: integer('delivery_address_id').references(() => userAddresses.id, {
    onDelete: 'set null',
  }),
  status: text('status').notNull().default('pending_issuer_onboarding'), // 'pending_issuer_onboarding' | 'kyc_required' | 'under_review' | 'approved' | 'issued' | 'declined' | 'cancelled'
  kycStatus: text('kyc_status').notNull().default('not_started'), // 'not_started' | 'pending_provider' | 'verified' | 'action_required'
  issuerProvider: text('issuer_provider').notNull().default('none'), // 'none' | 'stripe_issuing' | 'marqeta' | 'lithic'
  issuerApplicationId: text('issuer_application_id'),
  issuerCardId: text('issuer_card_id'),
  cardLast4: text('card_last4'),
  cardState: text('card_state').notNull().default('not_issued'), // 'not_issued' | 'inactive' | 'active' | 'frozen' | 'reported_lost' | 'reported_stolen' | 'replacement_requested' | 'cancelled'
  applicantNote: text('applicant_note').notNull().default(''),
  statusReason: text('status_reason').notNull().default(''),
  kycRequestedAt: timestamp('kyc_requested_at'),
  activatedAt: timestamp('activated_at'),
  frozenAt: timestamp('frozen_at'),
  cancelledAt: timestamp('cancelled_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// VINTORA Cards — User-owned control, spending limit & notification preferences (synced only once issuer is live)
export const vintoraCardControls = pgTable(
  'vintora_card_controls',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    edition: text('edition').notNull(), // 'standard' | 'premium'
    allowOnline: boolean('allow_online').notNull().default(true),
    allowInternational: boolean('allow_international').notNull().default(true),
    allowContactless: boolean('allow_contactless').notNull().default(true),
    allowAtm: boolean('allow_atm').notNull().default(false),
    dailyLimitUsdCents: integer('daily_limit_usd_cents').notNull().default(100000),
    monthlyLimitUsdCents: integer('monthly_limit_usd_cents').notNull().default(500000),
    notifTransactions: boolean('notif_transactions').notNull().default(true),
    notifSecurity: boolean('notif_security').notNull().default(true),
    notifDeclines: boolean('notif_declines').notNull().default(true),
    notifLimitAlerts: boolean('notif_limit_alerts').notNull().default(true),
    notifStatements: boolean('notif_statements').notNull().default(true),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [uniqueIndex('vintora_card_controls_user_edition_idx').on(table.userId, table.edition)],
);

// VINTORA Cards — Immutable user-facing activity & status event log
export const vintoraCardEvents = pgTable('vintora_card_events', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  applicationId: integer('application_id').references(() => vintoraCardApplications.id, {
    onDelete: 'cascade',
  }),
  edition: text('edition').notNull(), // 'standard' | 'premium'
  eventType: text('event_type').notNull(), // 'application_submitted' | 'kyc_requested' | 'controls_updated' | 'notifications_updated' | 'reported_lost' | 'reported_compromised' | 'replacement_requested' | 'application_cancelled' | 'card_cancelled' | 'card_frozen' | 'card_unfrozen' | 'card_activated'
  summary: text('summary').notNull(),
  metadataJson: text('metadata_json').notNull().default('{}'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  sellerProfile: one(sellers, { fields: [users.id], references: [sellers.userId] }),
  addresses: many(userAddresses),
  cartItems: many(cartItems),
  savedForLater: many(savedForLater),
  wishlistItems: many(wishlistItems),
  orders: many(orders),
  reviews: many(reviews),
  aiConversations: many(aiConversations),
  supportTickets: many(supportTickets),
  cardApplications: many(vintoraCardApplications),
  cardControls: many(vintoraCardControls),
  cardEvents: many(vintoraCardEvents),
}));

export const sellersRelations = relations(sellers, ({ one, many }) => ({
  user: one(users, { fields: [sellers.userId], references: [users.id] }),
  products: many(products),
  videos: many(shoppableVideos),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  products: many(products),
}));

export const productsRelations = relations(products, ({ one, many }) => ({
  seller: one(sellers, { fields: [products.sellerId], references: [sellers.id] }),
  category: one(categories, { fields: [products.categoryId], references: [categories.id] }),
  reviews: many(reviews),
}));

export const freshStoresRelations = relations(freshStores, ({ many }) => ({
  items: many(freshItems),
}));

export const freshOrdersRelations = relations(freshOrders, ({ one, many }) => ({
  user: one(users, { fields: [freshOrders.userId], references: [users.id] }),
  items: many(freshOrderItems),
}));

export const freshOrderItemsRelations = relations(freshOrderItems, ({ one }) => ({
  order: one(freshOrders, { fields: [freshOrderItems.orderId], references: [freshOrders.id] }),
  item: one(freshItems, { fields: [freshOrderItems.freshItemId], references: [freshItems.id] }),
}));

export const foodRestaurantsRelations = relations(foodRestaurants, ({ one, many }) => ({
  owner: one(users, { fields: [foodRestaurants.ownerUserId], references: [users.id] }),
  menuItems: many(foodMenuItems),
  orders: many(foodOrders),
  reservations: many(foodReservations),
}));

export const foodOrdersRelations = relations(foodOrders, ({ one, many }) => ({
  user: one(users, { fields: [foodOrders.userId], references: [users.id] }),
  restaurant: one(foodRestaurants, { fields: [foodOrders.restaurantId], references: [foodRestaurants.id] }),
  items: many(foodOrderItems),
}));

export const foodOrderItemsRelations = relations(foodOrderItems, ({ one }) => ({
  order: one(foodOrders, { fields: [foodOrderItems.orderId], references: [foodOrders.id] }),
  menuItem: one(foodMenuItems, { fields: [foodOrderItems.menuItemId], references: [foodMenuItems.id] }),
}));

export const foodReservationsRelations = relations(foodReservations, ({ one }) => ({
  user: one(users, { fields: [foodReservations.userId], references: [users.id] }),
  restaurant: one(foodRestaurants, { fields: [foodReservations.restaurantId], references: [foodRestaurants.id] }),
}));

export const ordersRelations = relations(orders, ({ one, many }) => ({
  user: one(users, { fields: [orders.userId], references: [users.id] }),
  items: many(orderItems),
  bankTransfers: many(bankTransferRecords),
}));
