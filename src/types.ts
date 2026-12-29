export type FeaturedCurrencyCode = 'USD' | 'PKR' | 'INR' | 'GBP' | 'EUR' | 'AED' | 'SAR' | 'CAD' | 'AUD';
export type CurrencyCode = FeaturedCurrencyCode | (string & {});
export type BrandTier = 'affordable' | 'premium' | 'elite';

export interface ProductVariant {
  label: string;
  colorHex?: string;
  priceDeltaCents?: number;
}

export interface ProductSummary {
  id: number;
  sellerId: number;
  sellerName: string;
  sellerSlug: string;
  sellerCountry: string;
  sellerStatus: string;
  categoryId: number;
  categoryName: string;
  categorySlug: string;
  title: string;
  slug: string;
  brand: string;
  subcategory?: string;
  brandTier?: BrandTier;
  availableMarkets?: string[];
  authenticityStatus?: string;
  isCrossBorder?: boolean;
  description: string;
  priceCents: number;
  compareAtPriceCents: number | null;
  currency: string;
  stock: number;
  imageUrl: string;
  specs: Record<string, string>;
  variants: ProductVariant[];
  modelType: 'chronograph' | 'headphones' | 'chair' | 'espresso' | 'weekender' | 'none';
  model3dEnabled: boolean;
  shipsInternationally: boolean;
  originCountry: string;
  featured: boolean;
  isDemoData: boolean;
  status: string;
  avgRating: number;
  reviewCount: number;
}

export interface MarketRecord {
  id: number;
  countryCode: string;
  name: string;
  defaultCurrency: CurrencyCode;
  locale: string;
  active: boolean;
  codAvailable: boolean;
  codFeeUsdCents: number;
  taxRatePercent: number;
  taxLabel: string;
  regionLabel: string;
  postalLabel: string;
  postalPlaceholder: string;
  postalPattern: string;
  phonePlaceholder: string;
  shippingStandardUsdCents: number;
  shippingExpressUsdCents: number;
  freeShippingThresholdCents: number;
  deliveryPartnersNote: string;
  crossBorderDutyNote: string;
  brandCount?: number;
  paymentCount?: number;
  freshStoreCount?: number;
  restaurantCount?: number;
  ordersCount?: number;
}

export interface MarketBrandItem {
  id: number;
  name: string;
  slug: string;
  countryCode: string;
  availableMarkets: string[];
  tier: BrandTier;
  categoryLabel: string;
  originCountry: string;
  description: string;
  verificationStatus: 'illustrative_onboarding' | 'verified';
}

export interface MarketPaymentMethodItem {
  id: number;
  countryCode: string;
  code: string;
  name: string;
  kind: 'cod' | 'bank' | 'upi' | 'wallet' | 'card_gateway';
  rail: string;
  configStatus: 'live' | 'directory_manual' | 'requires_credentials';
  note: string;
  active: boolean;
}

export type FreshFulfillmentType =
  | 'fresh_grocery'
  | 'packaged_pantry'
  | 'appliance'
  | 'household'
  | 'furniture';

export interface FreshWeightOption {
  label: string;
  multiplier: number;
}

export type FreshUnitType = 'weight' | 'volume' | 'count' | 'unit';

export interface FreshItemView {
  id: number;
  storeId: number;
  countryCode: string;
  name: string;
  category: string;
  department: string;
  fulfillmentType: FreshFulfillmentType;
  brand: string;
  modelNumber: string;
  unitType: FreshUnitType;
  unitLabel: string;
  baseUnitLabel: string;
  minQty: number;
  maxQty: number;
  allowCustomWeight: boolean;
  priceUsdCents: number;
  freshnessNote: string;
  warrantyLabel: string;
  returnPolicy: string;
  storageNote: string;
  weightOptions: FreshWeightOption[];
  specs: Record<string, string>;
  imageUrl: string;
  images: string[];
  stockQty: number;
  isOrganic: boolean;
  inStock: boolean;
  isDemoData: boolean;
}

export interface FreshStoreView {
  id: number;
  countryCode: string;
  city: string;
  name: string;
  slug: string;
  description: string;
  deliveryWindow: string;
  minOrderUsdCents: number;
  coverageNote: string;
  latitude: number | null;
  longitude: number | null;
  serviceRadiusKm: number;
  status: string;
  isDemoData: boolean;
  items: FreshItemView[];
}

export interface FreshOrderItemView {
  id: number;
  freshItemId: number;
  itemName: string;
  unitType: FreshUnitType;
  weightLabel: string;
  requestedGrams: number | null;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface FreshOrderView {
  id: number;
  orderNumber: string;
  countryCode: string;
  fulfillmentType: FreshFulfillmentType;
  deliveryMode: 'delivery' | 'pickup';
  scheduledSlot: string;
  subscriptionCadence: 'one_time' | 'weekly' | 'biweekly' | 'monthly';
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  isGpsVerified: boolean;
  notes: string;
  subtotalCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  currency: string;
  paymentMethod: 'cod' | 'bank_pending';
  status: string;
  isDemoOrder: boolean;
  createdAt: string;
  items: FreshOrderItemView[];
}

export interface FoodSizeOption {
  label: string;
  priceDeltaCents: number;
}

export interface FoodAddonOption {
  label: string;
  priceCents: number;
}

export interface FoodMenuItemView {
  id: number;
  restaurantId: number;
  name: string;
  category: string;
  description: string;
  priceUsdCents: number;
  imageUrl: string;
  sizes: FoodSizeOption[];
  addons: FoodAddonOption[];
  isCombo: boolean;
  dietaryTag: string;
  available: boolean;
}

export interface FoodRestaurantView {
  id: number;
  ownerUserId: number | null;
  countryCode: string;
  city: string;
  name: string;
  slug: string;
  cuisine: string;
  categorySlug: string;
  hoursLabel: string;
  address: string;
  phone: string;
  latitude: number | null;
  longitude: number | null;
  deliveryRadiusKm: number;
  openHour: number;
  closeHour: number;
  priceTier: string;
  deliveryPartnerNote: string;
  description: string;
  policyNote: string;
  avgPrepMins: number;
  reservationEnabled: boolean;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  maxGuestsPerSlot: number;
  slotDurationMins: number;
  indoorTables: number;
  outdoorTables: number;
  smokingAvailable: boolean;
  gallery: string[];
  status: string;
  isDemoData: boolean;
  menuItems: FoodMenuItemView[];
}

export interface FoodOrderItemView {
  id: number;
  menuItemId: number;
  itemName: string;
  sizeLabel: string;
  addons: string[];
  specialInstructions: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface FoodOrderView {
  id: number;
  orderNumber: string;
  restaurantId: number;
  restaurantName: string;
  countryCode: string;
  orderMode: 'delivery' | 'pickup';
  recipientName: string;
  phone: string;
  address: string;
  city: string;
  landmark: string;
  latitude: number | null;
  longitude: number | null;
  isGpsVerified: boolean;
  promoCode: string | null;
  specialInstructions: string;
  subtotalCents: number;
  discountCents: number;
  deliveryFeeCents: number;
  totalCents: number;
  currency: string;
  paymentMethod: string;
  status: string;
  isDemoOrder: boolean;
  createdAt: string;
  items: FoodOrderItemView[];
}

export interface ReservationSlotAvailability {
  timeSlot: string;
  available: boolean;
  remainingGuests: number;
  remainingTables: number;
  reason?: string;
}

export interface FoodReservationView {
  id: number;
  bookingRef: string;
  restaurantId: number;
  restaurantName: string;
  restaurantCity: string;
  restaurantAddress: string;
  reservationDate: string;
  timeSlot: string;
  guestCount: number;
  seatingPreference: 'indoor' | 'outdoor' | 'any';
  smokingPreference: 'non_smoking' | 'smoking';
  occasion: string;
  specialRequests: string;
  guestName: string;
  guestPhone: string;
  status: 'confirmed' | 'modified' | 'cancelled' | 'completed';
  isDemoBooking: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PartnerDashboardView {
  restaurants: FoodRestaurantView[];
  orders: FoodOrderView[];
  reservations: FoodReservationView[];
  summary: {
    totalRestaurants: number;
    activeOrders: number;
    upcomingReservations: number;
    totalOrderRevenueUsdCents: number;
  };
}

export interface ReviewItem {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  title: string;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string;
}

export interface SellerProfile {
  id: number;
  userId: number;
  storeName: string;
  slug: string;
  description: string;
  country: string;
  city: string;
  status: string;
  returnPolicy: string;
  shippingLeadDays: number;
  createdAt: string;
}

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  displayName: string | null;
  photoUrl: string | null;
  phone: string;
  authProvider?: 'email' | 'google' | 'both';
  emailVerified?: boolean;
  accountStatus?: 'active' | 'suspended';
  lastLoginAt?: string | null;
  role: 'customer' | 'seller' | 'admin';
  authorizedMarkets?: string[];
  preferredCurrency: CurrencyCode;
  preferredCountry: string;
  preferredRegion: string;
  preferredLanguage: string;
  timeZone: string;
  dateFormat: string;
  measurementUnit: 'metric' | 'imperial';
  themeMode: 'light' | 'dark' | 'system';
  preferredPaymentMethod: string;
  favoriteCategories: string[];
  aiPersonalization: boolean;
  notifOrderUpdates: boolean;
  notifShipping: boolean;
  notifPayments: boolean;
  notifPromos: boolean;
  notifAiSuggestions: boolean;
  notifSellerUpdates: boolean;
  privacyAnalytics: boolean;
  deletionRequestedAt: string | null;
  seller?: SellerProfile | null;
}

export interface SavedAddress {
  id: number;
  label: string;
  recipientName: string;
  phone: string;
  streetAddress: string;
  apartment: string;
  buildingFloor: string;
  area: string;
  city: string;
  regionState: string;
  countryCode: string;
  postalCode: string;
  landmark: string;
  deliveryInstructions: string;
  latitude: number | null;
  longitude: number | null;
  gpsAccuracyMeters: number | null;
  isGpsVerified: boolean;
  isDefaultShipping: boolean;
  isDefaultBilling: boolean;
}

export interface ServiceabilityResult {
  serviceable: boolean;
  serviceType: 'grocery' | 'food' | 'marketplace';
  distanceKm: number | null;
  radiusKm: number | null;
  estimatedDeliveryFeeUsdCents: number | null;
  deliveryWindow: string;
  providerName?: string;
  reason: string;
  alternatives: Array<{ id: number; name: string; city: string; distanceKm: number | null; radiusKm: number }>;
}

export interface DeliveryLocationDraft {
  id?: number;
  label: string;
  recipientName: string;
  phone: string;
  streetAddress: string;
  apartment: string;
  buildingFloor: string;
  area: string;
  city: string;
  regionState: string;
  countryCode: string;
  postalCode: string;
  landmark: string;
  deliveryInstructions: string;
  latitude: number | null;
  longitude: number | null;
  gpsAccuracyMeters: number | null;
  isGpsVerified: boolean;
}

export interface CartItemView {
  id: number;
  productId: number;
  title: string;
  slug: string;
  brand: string;
  imageUrl: string;
  priceCents: number;
  stock: number;
  sellerId: number;
  sellerName: string;
  variantLabel: string;
  quantity: number;
  originCountry: string;
}

export interface SavedForLaterItem {
  id: number;
  productId: number;
  title: string;
  slug: string;
  brand: string;
  imageUrl: string;
  priceCents: number;
  stock: number;
  variantLabel: string;
}

export interface PromoSummary {
  code: string;
  description: string;
  discountType: 'percent' | 'fixed_usd_cents';
  discountValue: number;
  minSubtotalCents: number;
  discountCents: number;
}

export interface OrderItemView {
  id: number;
  productId: number;
  sellerId: number;
  productTitle: string;
  variantLabel: string;
  unitPriceCents: number;
  quantity: number;
  fulfillmentStatus: string;
}

export interface OrderView {
  id: number;
  orderNumber: string;
  status: string;
  paymentMethod: string;
  paymentStatus: string;
  selectedBankCode: string | null;
  selectedBankName: string | null;
  paymentReference: string | null;
  shippingMethod: string;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  codFeeCents: number;
  totalCents: number;
  promoCode: string | null;
  currency: string;
  displayCurrency: string;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  shippingCity: string;
  shippingRegion: string;
  shippingCountry: string;
  shippingCountryCode: string;
  postalCode: string;
  trackingNumber: string | null;
  createdAt: string;
  items: OrderItemView[];
}

export interface BankTransferRecordView {
  id: number;
  orderId: number;
  orderNumber: string;
  countryCode: string;
  bankCode: string;
  bankName: string;
  amountUsdCents: number;
  displayCurrency: string;
  transactionReference: string;
  customerNote: string;
  status: string;
  adminNote: string;
  createdAt: string;
}

export interface SupportTicketView {
  id: number;
  category: string;
  orderNumber: string | null;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

export interface ShoppableVideoView {
  id: number;
  sellerId: number;
  sellerName: string;
  sellerCountry: string;
  productId: number;
  productSlug: string;
  productTitle: string;
  productPriceCents: number;
  productImageUrl: string;
  title: string;
  caption: string;
  posterUrl: string;
  durationLabel: string;
  likesCount: number;
}

export interface CategoryView {
  id: number;
  name: string;
  slug: string;
  description: string;
  productCount: number;
}

export interface AiChatMessage {
  role: 'user' | 'assistant';
  text: string;
  recommendedProducts?: ProductSummary[];
  imagePreview?: string;
  createdAt: number;
}
