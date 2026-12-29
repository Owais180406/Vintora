import { and, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import { foodMenuItems, foodRestaurants, freshItems, freshStores } from './schema.ts';

interface FreshSeedItem {
  name: string;
  category: string;
  department: string;
  fulfillmentType: 'fresh_grocery' | 'packaged_pantry' | 'appliance' | 'household' | 'furniture';
  brand: string;
  modelNumber?: string;
  unitType?: 'weight' | 'volume' | 'count' | 'unit';
  unitLabel: string;
  baseUnitLabel?: string;
  minQty?: number;
  maxQty?: number;
  allowCustomWeight?: boolean;
  priceUsdCents: number;
  freshnessNote: string;
  warrantyLabel?: string;
  returnPolicy?: string;
  storageNote?: string;
  weightOptions?: Array<{ label: string; multiplier: number }>;
  specs?: Record<string, string>;
  imageUrl: string;
  images?: string[];
  stockQty?: number;
  isOrganic?: boolean;
}

interface MenuSizeOption {
  label: string;
  priceDeltaCents: number;
}

interface MenuAddonOption {
  label: string;
  priceCents: number;
}

interface FoodSeedRestaurant {
  countryCode: string;
  city: string;
  name: string;
  slug: string;
  cuisine: string;
  categorySlug: string;
  hoursLabel: string;
  address: string;
  phone: string;
  openHour: number;
  closeHour: number;
  priceTier: string;
  deliveryPartnerNote: string;
  description: string;
  policyNote: string;
  avgPrepMins: number;
  indoorTables: number;
  outdoorTables: number;
  smokingAvailable: boolean;
  maxGuestsPerSlot: number;
  gallery: string[];
  items: Array<{
    name: string;
    category: string;
    description: string;
    priceUsdCents: number;
    imageUrl: string;
    sizes?: MenuSizeOption[];
    addons?: MenuAddonOption[];
    isCombo?: boolean;
    dietaryTag?: string;
  }>;
}

const IMG_FRESH = '/src/assets/images/landing_fresh_groceries_1798398842115.jpg';
const IMG_APPLIANCES = '/src/assets/images/fresh_kitchen_appliances_1798463214133.jpg';
const IMG_COOKWARE = '/src/assets/images/fresh_cookware_tableware_1798463214955.jpg';
const IMG_PANTRY = '/src/assets/images/fresh_meat_pantry_1798463217491.jpg';
const IMG_ESPRESSO = '/src/assets/images/product_espresso_machine_1798393066179.jpg';
const IMG_FOOD = '/src/assets/images/landing_food_dining_1798398842047.jpg';
const IMG_INTERIOR = '/src/assets/images/food_restaurant_interior_1798463215161.jpg';

// Unique product-specific images
const IMG_REFRIGERATOR = '/src/assets/images/grocery_refrigerator_1798464609598.jpg';
const IMG_DISHWASHER = '/src/assets/images/grocery_dishwasher_1798464607904.jpg';
const IMG_KETTLE = '/src/assets/images/grocery_electric_kettle_1798464608306.jpg';
const IMG_STAND_MIXER = '/src/assets/images/grocery_stand_mixer_1798464608905.jpg';
const IMG_AIR_FRYER = '/src/assets/images/grocery_air_fryer_1798464609900.jpg';
const IMG_INDUCTION = '/src/assets/images/grocery_induction_hob_1798464609728.jpg';
const IMG_CHICKEN = '/src/assets/images/grocery_fresh_chicken_1798464626743.jpg';
const IMG_BEEF = '/src/assets/images/grocery_beef_mince_1798464627525.jpg';
const IMG_SALMON = '/src/assets/images/grocery_salmon_fillet_1798464627657.jpg';
const IMG_BUTTER = '/src/assets/images/grocery_cultured_butter_1798464629626.jpg';
const IMG_OLIVE_OIL = '/src/assets/images/grocery_olive_oil_1798464627759.jpg';
const IMG_KNIFE_BLOCK = '/src/assets/images/grocery_knife_block_1798464629427.jpg';
const IMG_STONEWARE = '/src/assets/images/grocery_stoneware_set_1798464648086.jpg';
const IMG_CLEANING = '/src/assets/images/grocery_cleaning_kit_1798464648068.jpg';
const IMG_STOOL = '/src/assets/images/grocery_counter_stool_1798464648300.jpg';
const IMG_SMART_SCALE = '/src/assets/images/grocery_smart_scale_1798464648460.jpg';
const IMG_SPICES_TEA = '/src/assets/images/grocery_spices_tea_1798466517182.jpg';
const IMG_DAIRY_MILK = '/src/assets/images/grocery_dairy_milk_1798466517249.jpg';
const IMG_BEVERAGES = '/src/assets/images/grocery_beverages_juice_1798466517882.jpg';
const IMG_RICE_GRAINS = '/src/assets/images/grocery_rice_grains_1798466517875.jpg';
const IMG_PERSONAL_CARE = '/src/assets/images/grocery_personal_care_1798466517786.jpg';

const MEAT_WEIGHTS = [
  { label: '250 g', multiplier: 0.5 },
  { label: '500 g', multiplier: 1.0 },
  { label: '750 g', multiplier: 1.5 },
  { label: '1 kg', multiplier: 2.0 },
  { label: '1.5 kg', multiplier: 3.0 },
  { label: '2 kg', multiplier: 4.0 },
  { label: '5 kg', multiplier: 10.0 },
  { label: '10 kg', multiplier: 20.0 },
];

const PRODUCE_WEIGHTS = [
  { label: '250 g', multiplier: 0.25 },
  { label: '500 g', multiplier: 0.5 },
  { label: '750 g', multiplier: 0.75 },
  { label: '1 kg', multiplier: 1.0 },
  { label: '2 kg', multiplier: 2.0 },
  { label: '5 kg', multiplier: 5.0 },
  { label: '10 kg', multiplier: 10.0 },
  { label: '25 kg', multiplier: 25.0 },
  { label: '50 kg', multiplier: 50.0 },
  { label: '100 kg', multiplier: 100.0 },
];

const GRAIN_WEIGHTS = [
  { label: '500 g', multiplier: 0.25 },
  { label: '1 kg', multiplier: 0.5 },
  { label: '2 kg', multiplier: 1.0 },
  { label: '5 kg', multiplier: 2.5 },
  { label: '10 kg', multiplier: 5.0 },
  { label: '25 kg', multiplier: 12.5 },
  { label: '50 kg', multiplier: 25.0 },
  { label: '100 kg', multiplier: 50.0 },
];

const STORE_COORDS: Record<string, { lat: number; lng: number; radiusKm: number }> = {
  PK: { lat: 24.8607, lng: 67.0011, radiusKm: 35 }, // Karachi
  IN: { lat: 19.076, lng: 72.8777, radiusKm: 35 }, // Mumbai
  US: { lat: 40.7233, lng: -74.003, radiusKm: 35 }, // New York
  GB: { lat: 51.5074, lng: -0.1278, radiusKm: 35 }, // London
  AE: { lat: 25.2048, lng: 55.2708, radiusKm: 40 }, // Dubai
};

const RESTAURANT_COORDS: Record<string, { lat: number; lng: number; radiusKm: number }> = {
  'food-pk-charcoal': { lat: 24.8138, lng: 67.03, radiusKm: 18 },
  'food-pk-saffron-tea': { lat: 24.8176, lng: 67.0345, radiusKm: 15 },
  'food-pk-haveli-courtyard': { lat: 31.5102, lng: 74.3511, radiusKm: 20 },
  'food-in-dakshin': { lat: 19.0596, lng: 72.8295, radiusKm: 18 },
  'food-in-malabar-roast': { lat: 19.0607, lng: 72.8266, radiusKm: 14 },
  'food-us-mercer': { lat: 40.7236, lng: -73.9999, radiusKm: 16 },
  'food-us-osteria-velluto': { lat: 40.7248, lng: -73.9983, radiusKm: 14 },
  'food-gb-soho': { lat: 51.5136, lng: -0.1365, radiusKm: 16 },
  'food-gb-chiltern-salon': { lat: 51.5194, lng: -0.1558, radiusKm: 15 },
  'food-ae-marina': { lat: 25.0805, lng: 55.1403, radiusKm: 22 },
  'food-ae-atelier-levantine': { lat: 25.2121, lng: 55.2804, radiusKm: 20 },
};

const DEFAULT_RETURN_FRESH = 'Report damaged or unripe items within 6 hours of delivery for credit or replacement.';
const DEFAULT_RETURN_PANTRY = '7-day sealed unopened return window from delivery date.';
const DEFAULT_RETURN_APPLIANCE = '14-day return window in original packaging with intact warranty seal.';
const DEFAULT_RETURN_HOUSEHOLD = '14-day unused return window in original packaging.';
const DEFAULT_RETURN_FURNITURE = '30-day scheduled pickup return window; assembly damage excluded.';

interface RegionalBrands {
  meat: string;
  pantry: string;
  clean: string;
  voltage: string;
  fridge: { brand: string; model: string };
  dishwasher: { brand: string; model: string };
  kettle: { brand: string; model: string };
  mixer: { brand: string; model: string };
  airFryer: { brand: string; model: string };
  induction: { brand: string; model: string };
  smartScale: { brand: string; model: string };
}

const REGIONAL_BRANDS: Record<string, RegionalBrands> = {
  PK: {
    meat: 'Indus Butcher Co. (Preview)',
    pantry: 'Mehran Heritage (Preview)',
    clean: 'Hearth Pure PK (Preview)',
    voltage: '220–240V · Type G/D',
    fridge: { brand: 'Dawlance (Preview / Onboarding)', model: 'DWB-91999 WB Inverter' },
    dishwasher: { brand: 'Haier (Preview / Onboarding)', model: 'HDW14-0939B Quiet' },
    kettle: { brand: 'PEL (Preview / Onboarding)', model: 'PEK-170 Brass Edition' },
    mixer: { brand: 'Kenwood (Preview / Onboarding)', model: 'KVC3110S Chef' },
    airFryer: { brand: 'Anex (Preview / Onboarding)', model: 'AG-3085 Dual Ceramic' },
    induction: { brand: 'Orient (Preview / Onboarding)', model: 'OIH-2200 Smart Hob' },
    smartScale: { brand: 'Philips (Preview / Onboarding)', model: 'HR-PS520 Smart Probe' },
  },
  IN: {
    meat: 'Deccan Fresh Cut (Preview)',
    pantry: 'Malabar Pantry (Preview)',
    clean: 'Neem Home IN (Preview)',
    voltage: '230V · Type D/M',
    fridge: { brand: 'Godrej (Preview / Onboarding)', model: 'RT-EON540B Inverter' },
    dishwasher: { brand: 'IFB (Preview / Onboarding)', model: 'Neptune VX14 Built-In' },
    kettle: { brand: 'Bajaj (Preview / Onboarding)', model: 'KTX-18 Atelier' },
    mixer: { brand: 'Havells (Preview / Onboarding)', model: 'SM-1000 Planetary' },
    airFryer: { brand: 'Prestige (Preview / Onboarding)', model: 'PAF-8.5 Dual Zone' },
    induction: { brand: 'Voltas (Preview / Onboarding)', model: 'VIH-2200 Ceramic' },
    smartScale: { brand: 'Whirlpool (Preview / Onboarding)', model: 'WS-PRO520 Probe' },
  },
  US: {
    meat: 'Hudson Pasture (Preview)',
    pantry: 'Mercer Mill (Preview)',
    clean: 'Alder Clean US (Preview)',
    voltage: '120V · Type A/B',
    fridge: { brand: 'Whirlpool (Preview / Onboarding)', model: 'WRF535SWHZ 540L' },
    dishwasher: { brand: 'GE Appliances (Preview / Onboarding)', model: 'PDT715SYVFS 42dBA' },
    kettle: { brand: 'Breville (Preview / Onboarding)', model: 'BKE845BSS Luxe Suite' },
    mixer: { brand: 'KitchenAid (Preview / Onboarding)', model: 'KSM150PS Artisan 5L' },
    airFryer: { brand: 'Ninja (Preview / Onboarding)', model: 'DZ401 Foodi Dual' },
    induction: { brand: 'Frigidaire (Preview / Onboarding)', model: 'FHIC2200 Portable' },
    smartScale: { brand: 'Vitamix (Preview / Onboarding)', model: 'VM-PS520 Smart Kit' },
  },
  GB: {
    meat: 'Cotswold Farm Butcher (Preview)',
    pantry: 'Borough Provisions (Preview)',
    clean: 'Thames Botanical (Preview)',
    voltage: '230V · Type G',
    fridge: { brand: 'Hotpoint (Preview / Onboarding)', model: 'FFAL54X Dual Zone' },
    dishwasher: { brand: 'Beko (Preview / Onboarding)', model: 'DIN46X30 Built-In' },
    kettle: { brand: 'Russell Hobbs (Preview / Onboarding)', model: 'RH-26080 Attentiv' },
    mixer: { brand: 'Kenwood (Preview / Onboarding)', model: 'KVL85 Titanium Chef' },
    airFryer: { brand: 'Dualit (Preview / Onboarding)', model: 'DAF-85 Dual Basket' },
    induction: { brand: 'Morphy Richards (Preview / Onboarding)', model: 'MR-IH2200 Ceramic' },
    smartScale: { brand: 'Smeg (Preview / Onboarding)', model: 'SM-KSC01 Smart Kit' },
  },
  AE: {
    meat: 'Emirates Oasis Cut (Preview)',
    pantry: 'Al Zahra Reserve (Preview)',
    clean: 'Desert Linen Care (Preview)',
    voltage: '220–240V · Type G',
    fridge: { brand: 'Samsung (Preview / Onboarding)', model: 'RT54K6000 Twin Cooling' },
    dishwasher: { brand: 'Bosch (Preview / Onboarding)', model: 'SMS6ZCI49E Series 6' },
    kettle: { brand: 'Smeg (Preview / Onboarding)', model: 'KLF04 Matte Suite' },
    mixer: { brand: 'Kenwood (Preview / Onboarding)', model: 'KVL85.004SI Chef XL' },
    airFryer: { brand: 'Philips (Preview / Onboarding)', model: 'HD9867/90 Dual Zone' },
    induction: { brand: 'LG (Preview / Onboarding)', model: 'LIH-2200E Portable' },
    smartScale: { brand: 'Bosch (Preview / Onboarding)', model: 'BS-PS520 Smart Kit' },
  },
};

function buildSharedDepartments(countryCode: string): FreshSeedItem[] {
  const b = REGIONAL_BRANDS[countryCode] ?? REGIONAL_BRANDS['US']!;

  return [
    // B. Meat, Seafood & Poultry (weight-based, max 100 kg)
    {
      name: 'Pasture-Raised Boneless Chicken Breast',
      category: 'Poultry',
      department: 'meat_seafood',
      fulfillmentType: 'fresh_grocery',
      brand: b.meat,
      modelNumber: `CHB-${countryCode}-500`,
      unitType: 'weight',
      unitLabel: '500 g',
      baseUnitLabel: '500 g',
      minQty: 0.25,
      maxQty: 100,
      allowCustomWeight: true,
      priceUsdCents: countryCode === 'PK' || countryCode === 'IN' ? 320 : 790,
      freshnessNote: 'Chilled vacuum-sealed pack · antibiotic-free preview lot',
      storageNote: 'Keep refrigerated at 0–4°C. Use within 48 hours or freeze.',
      returnPolicy: DEFAULT_RETURN_FRESH,
      weightOptions: MEAT_WEIGHTS,
      specs: { Cut: 'Skinless Boneless Fillet', Handling: 'Cold-chain packed', Origin: countryCode, MaxOrder: '100 kg per order' },
      imageUrl: IMG_CHICKEN,
      images: [IMG_CHICKEN],
      stockQty: 80,
      isOrganic: false,
    },
    {
      name: 'Prime Beef Mince (85/15 Lean)',
      category: 'Beef & Mutton',
      department: 'meat_seafood',
      fulfillmentType: 'fresh_grocery',
      brand: b.meat,
      modelNumber: `BFM-${countryCode}-500`,
      unitType: 'weight',
      unitLabel: '500 g',
      baseUnitLabel: '500 g',
      minQty: 0.25,
      maxQty: 100,
      allowCustomWeight: true,
      priceUsdCents: countryCode === 'PK' || countryCode === 'IN' ? 480 : 950,
      freshnessNote: 'Freshly ground to order for kofta, burgers, or ragu',
      storageNote: 'Refrigerate at 0–4°C; consume within 24–36 hours.',
      returnPolicy: DEFAULT_RETURN_FRESH,
      weightOptions: MEAT_WEIGHTS,
      specs: { Blend: '85% Lean / 15% Fat', Texture: 'Medium Grind', Handling: 'Insulated chill pack', MaxOrder: '100 kg per order' },
      imageUrl: IMG_BEEF,
      images: [IMG_BEEF],
      stockQty: 75,
      isOrganic: false,
    },
    {
      name: 'Wild-Caught Salmon / Sea Bass Fillet',
      category: 'Seafood',
      department: 'meat_seafood',
      fulfillmentType: 'fresh_grocery',
      brand: b.meat,
      modelNumber: `SLM-${countryCode}-500`,
      unitType: 'weight',
      unitLabel: '500 g',
      baseUnitLabel: '500 g',
      minQty: 0.25,
      maxQty: 100,
      allowCustomWeight: true,
      priceUsdCents: countryCode === 'PK' || countryCode === 'IN' ? 790 : 1490,
      freshnessNote: 'Line-caught coastal fillet, pin-boned and chilled on ice',
      storageNote: 'Cook same day or store on ice tray at 0–2°C.',
      returnPolicy: DEFAULT_RETURN_FRESH,
      weightOptions: MEAT_WEIGHTS,
      specs: { Preparation: 'Skin-on Fillet', Sourcing: 'Regional coastal catch', MaxOrder: '100 kg per order' },
      imageUrl: IMG_SALMON,
      images: [IMG_SALMON],
      stockQty: 50,
      isOrganic: false,
    },
    // C. Dairy, Bakery & Breakfast
    {
      name: 'Artisanal Cultured Sea-Salt Butter',
      category: 'Dairy & Eggs',
      department: 'dairy_bakery',
      fulfillmentType: 'fresh_grocery',
      brand: b.pantry,
      modelNumber: `BTR-${countryCode}-250`,
      unitType: 'weight',
      unitLabel: '250 g',
      baseUnitLabel: '250 g',
      minQty: 0.25,
      maxQty: 100,
      allowCustomWeight: true,
      priceUsdCents: countryCode === 'PK' || countryCode === 'IN' ? 290 : 540,
      freshnessNote: 'Small-batch churned from grass-fed cream',
      storageNote: 'Keep refrigerated below 5°C.',
      returnPolicy: DEFAULT_RETURN_FRESH,
      weightOptions: [
        { label: '250 g', multiplier: 1 },
        { label: '500 g', multiplier: 2 },
        { label: '1 kg', multiplier: 4 },
        { label: '2 kg', multiplier: 8 },
      ],
      specs: { Fat: '82% Butterfat', Salt: 'Flaky Sea Salt', Format: 'Parchment Block' },
      imageUrl: IMG_BUTTER,
      images: [IMG_BUTTER],
      stockQty: 60,
      isOrganic: true,
    },
    // D. Pantry & Cooking Ingredients
    {
      name: 'Single-Estate Cold-Pressed Extra Virgin Olive Oil',
      category: 'Oils & Vinegars',
      department: 'pantry',
      fulfillmentType: 'packaged_pantry',
      brand: b.pantry,
      modelNumber: `EVOO-${countryCode}-750`,
      unitType: 'volume',
      unitLabel: '750 ml',
      baseUnitLabel: '750 ml',
      minQty: 1,
      maxQty: 24,
      allowCustomWeight: false,
      priceUsdCents: 1650,
      freshnessNote: 'First harvest dark amber bottle · peppery finish',
      storageNote: 'Store in a cool, dark pantry away from stovetop heat.',
      returnPolicy: DEFAULT_RETURN_PANTRY,
      weightOptions: [
        { label: '500 ml', multiplier: 0.7 },
        { label: '750 ml', multiplier: 1.0 },
        { label: '1 L', multiplier: 1.3 },
        { label: '2 L', multiplier: 2.45 },
      ],
      specs: { Extraction: 'Cold-pressed <27°C', Acidity: '<0.3%', Vessel: 'UV-protected glass' },
      imageUrl: IMG_OLIVE_OIL,
      images: [IMG_OLIVE_OIL],
      stockQty: 45,
      isOrganic: true,
    },
    {
      name: 'Aged Reserve Basmati Rice & Spice Jar Trio',
      category: 'Grains & Spices',
      department: 'pantry',
      fulfillmentType: 'packaged_pantry',
      brand: b.pantry,
      modelNumber: `BSM-${countryCode}-2KG`,
      unitType: 'weight',
      unitLabel: '2 kg',
      baseUnitLabel: '2 kg',
      minQty: 0.5,
      maxQty: 100,
      allowCustomWeight: true,
      priceUsdCents: countryCode === 'PK' || countryCode === 'IN' ? 580 : 1280,
      freshnessNote: 'Two-year aged extra-long grain paired with whole cardamom & cumin',
      storageNote: 'Keep sealed in airtight apothecary jars.',
      returnPolicy: DEFAULT_RETURN_PANTRY,
      weightOptions: GRAIN_WEIGHTS,
      specs: { Aging: '24 months', Grain: 'Extra-long', Packaging: 'Resealable kraft', MaxOrder: '100 kg per order' },
      imageUrl: IMG_RICE_GRAINS,
      images: [IMG_RICE_GRAINS],
      stockQty: 90,
      isOrganic: false,
    },
    // E. Major Kitchen Appliances (DISTINCT images + country-specific brands/models)
    {
      name: 'Dual-Zone Inverter Refrigerator (540 L)',
      category: 'Refrigerators',
      department: 'appliances_major',
      fulfillmentType: 'appliance',
      brand: b.fridge.brand,
      modelNumber: b.fridge.model,
      unitType: 'unit',
      unitLabel: '1 unit',
      baseUnitLabel: '1 unit',
      minQty: 1,
      maxQty: 5,
      allowCustomWeight: false,
      priceUsdCents: 129000,
      freshnessNote: 'Dedicated freight delivery · room-of-choice placement (preview)',
      warrantyLabel: '2-year full appliance + 10-year compressor warranty (preview)',
      returnPolicy: DEFAULT_RETURN_APPLIANCE,
      storageNote: 'Requires 5 cm rear ventilation clearance.',
      specs: { Model: b.fridge.model, Capacity: '540 Liters', Voltage: b.voltage, Finish: 'Matte Stainless Steel', Energy: 'A++ Inverter' },
      imageUrl: IMG_REFRIGERATOR,
      images: [IMG_REFRIGERATOR],
      stockQty: 6,
      isOrganic: false,
    },
    {
      name: 'Built-In Quiet Dishwasher (14 Place Settings)',
      category: 'Dishwashers',
      department: 'appliances_major',
      fulfillmentType: 'appliance',
      brand: b.dishwasher.brand,
      modelNumber: b.dishwasher.model,
      unitType: 'unit',
      unitLabel: '1 unit',
      baseUnitLabel: '1 unit',
      minQty: 1,
      maxQty: 5,
      allowCustomWeight: false,
      priceUsdCents: 74000,
      freshnessNote: 'Scheduled appliance freight · standard plumbing hookup excluded',
      warrantyLabel: '2-year manufacturer parts & labor warranty (preview)',
      returnPolicy: DEFAULT_RETURN_APPLIANCE,
      specs: { Model: b.dishwasher.model, Capacity: '14 Place Settings', Noise: '42 dBA', Voltage: b.voltage, Programs: '6 Auto Cycles' },
      imageUrl: IMG_DISHWASHER,
      images: [IMG_DISHWASHER],
      stockQty: 8,
      isOrganic: false,
    },
    // F. Small Kitchen Appliances
    {
      name: 'Heritage Matte Espresso & Brass Kettle Suite',
      category: 'Coffee & Kettles',
      department: 'appliances_small',
      fulfillmentType: 'appliance',
      brand: b.kettle.brand,
      modelNumber: b.kettle.model,
      unitType: 'unit',
      unitLabel: '1 unit',
      baseUnitLabel: '1 unit',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 24500,
      freshnessNote: 'Countertop heirloom edition · ships in padded gift crate',
      warrantyLabel: '2-year limited countertop warranty (preview)',
      returnPolicy: DEFAULT_RETURN_APPLIANCE,
      specs: { Model: b.kettle.model, Capacity: '1.7 L Kettle', Power: '1850 W', Voltage: b.voltage, Material: 'Brushed Steel & Brass' },
      imageUrl: IMG_KETTLE,
      images: [IMG_KETTLE, IMG_ESPRESSO, IMG_APPLIANCES],
      stockQty: 14,
      isOrganic: false,
    },
    {
      name: 'Planetary Stand Mixer (5 L Stainless Bowl)',
      category: 'Mixers & Blenders',
      department: 'appliances_small',
      fulfillmentType: 'appliance',
      brand: b.mixer.brand,
      modelNumber: b.mixer.model,
      unitType: 'unit',
      unitLabel: '1 unit',
      baseUnitLabel: '1 unit',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 34900,
      freshnessNote: 'All-metal gear drive with dough hook, whisk & flat beater',
      warrantyLabel: '3-year motor warranty (preview)',
      returnPolicy: DEFAULT_RETURN_APPLIANCE,
      specs: { Model: b.mixer.model, Bowl: '5.0 L Brushed Steel', Speeds: '10-Step Dial', Power: '1000 W', Voltage: b.voltage },
      imageUrl: IMG_STAND_MIXER,
      images: [IMG_STAND_MIXER],
      stockQty: 12,
      isOrganic: false,
    },
    // G. Cooking Appliances
    {
      name: 'Dual-Zone Ceramic Air Fryer & Convection Oven',
      category: 'Air Fryers & Ovens',
      department: 'appliances_cooking',
      fulfillmentType: 'appliance',
      brand: b.airFryer.brand,
      modelNumber: b.airFryer.model,
      unitType: 'unit',
      unitLabel: '1 unit',
      baseUnitLabel: '1 unit',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 18900,
      freshnessNote: 'Crisp roasting, baking, and dehydrating with PFAS-free trays',
      warrantyLabel: '2-year warranty (preview)',
      returnPolicy: DEFAULT_RETURN_APPLIANCE,
      specs: { Model: b.airFryer.model, Capacity: '8.5 L Dual Basket', MaxTemp: '230°C / 450°F', Voltage: b.voltage, Controls: 'Brass Dial + LED' },
      imageUrl: IMG_AIR_FRYER,
      images: [IMG_AIR_FRYER],
      stockQty: 18,
      isOrganic: false,
    },
    {
      name: 'Portable Precision Induction Hob (2200 W)',
      category: 'Induction & Stoves',
      department: 'appliances_cooking',
      fulfillmentType: 'appliance',
      brand: b.induction.brand,
      modelNumber: b.induction.model,
      unitType: 'unit',
      unitLabel: '1 unit',
      baseUnitLabel: '1 unit',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 11900,
      freshnessNote: 'Slim ceramic glass surface with instant boil and simmer lock',
      warrantyLabel: '1-year warranty (preview)',
      returnPolicy: DEFAULT_RETURN_APPLIANCE,
      specs: { Model: b.induction.model, Power: '2200 W', Surface: 'Black Ceramic Glass', Voltage: b.voltage, Timer: '180 min auto-off' },
      imageUrl: IMG_INDUCTION,
      images: [IMG_INDUCTION],
      stockQty: 20,
      isOrganic: false,
    },
    // H. Kitchen Tools & Accessories
    {
      name: 'Forged Walnut Chef Knife & Honing Block (3-Piece)',
      category: 'Knives & Prep',
      department: 'tools',
      fulfillmentType: 'household',
      brand: 'Solingen Forge (Preview)',
      modelNumber: 'SF-WN300',
      unitType: 'unit',
      unitLabel: '3-pc set',
      baseUnitLabel: '3-pc set',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 14500,
      freshnessNote: 'High-carbon stainless steel balanced with oiled walnut scales',
      warrantyLabel: 'Lifetime blade defect warranty (preview)',
      returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
      storageNote: 'Hand-wash and dry immediately after use.',
      specs: { Steel: 'X50CrMoV15', Hardness: '58 HRC', Handle: 'American Walnut' },
      imageUrl: IMG_KNIFE_BLOCK,
      images: [IMG_KNIFE_BLOCK],
      stockQty: 22,
      isOrganic: false,
    },
    // I. Cookware & Tableware
    {
      name: 'Enameled Cast Iron Dutch Oven (5.2 L)',
      category: 'Dutch Ovens & Pots',
      department: 'cookware',
      fulfillmentType: 'household',
      brand: 'Foundry Heirloom (Preview)',
      modelNumber: 'FH-DO520',
      unitType: 'unit',
      unitLabel: '1 pot',
      baseUnitLabel: '1 pot',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 16800,
      freshnessNote: 'Oven-safe to 260°C · compatible with gas, electric & induction',
      warrantyLabel: 'Limited lifetime enamel warranty (preview)',
      returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
      specs: { Capacity: '5.2 L / 5.5 qt', Weight: '5.1 kg', Compatibility: 'All hobs incl. induction', Lid: 'Self-basting brass knob' },
      imageUrl: IMG_COOKWARE,
      images: [IMG_COOKWARE],
      stockQty: 16,
      isOrganic: false,
    },
    {
      name: 'Hand-Glazed Stoneware Dinnerware Set (16-Piece)',
      category: 'Dinnerware',
      department: 'cookware',
      fulfillmentType: 'household',
      brand: 'Kiln & Linen (Preview)',
      modelNumber: 'KL-ST16',
      unitType: 'unit',
      unitLabel: '16-pc set',
      baseUnitLabel: '16-pc set',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 11200,
      freshnessNote: 'Warm sand reactive glaze · dishwasher & microwave safe',
      returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
      specs: { Service: 'For 4 Guests', Material: 'Vitrified Stoneware', Dishwasher: 'Safe' },
      imageUrl: IMG_STONEWARE,
      images: [IMG_STONEWARE],
      stockQty: 20,
      isOrganic: false,
    },
    // J. Kitchen Storage & Organization
    {
      name: 'Borosilicate Apothecary Pantry Jars (Set of 6)',
      category: 'Airtight Canisters',
      department: 'storage',
      fulfillmentType: 'household',
      brand: b.pantry,
      modelNumber: `BAP-${countryCode}-6`,
      unitType: 'unit',
      unitLabel: '6 jars',
      baseUnitLabel: '6 jars',
      minQty: 1,
      maxQty: 15,
      allowCustomWeight: false,
      priceUsdCents: 5400,
      freshnessNote: 'Silicone-sealed brass lids keep spices, coffee & grains aromatic',
      returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
      specs: { Sizes: '2×1.5L, 2×1L, 2×600ml', Glass: 'Borosilicate', Lids: 'Brushed Brass Seal' },
      imageUrl: IMG_PANTRY,
      images: [IMG_PANTRY],
      stockQty: 30,
      isOrganic: false,
    },
    // K. Cleaning & Household Essentials
    {
      name: 'Botanical Dish & Surface Refill Kit',
      category: 'Cleaning Supplies',
      department: 'cleaning',
      fulfillmentType: 'household',
      brand: b.clean,
      modelNumber: `BDK-${countryCode}-3`,
      unitType: 'unit',
      unitLabel: '3-bottle kit',
      baseUnitLabel: '3-bottle kit',
      minQty: 1,
      maxQty: 20,
      allowCustomWeight: false,
      priceUsdCents: 2800,
      freshnessNote: 'Plant-derived degreasing soap, stone counter spray & linen cloths',
      returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
      specs: { Scent: 'Cedar & Citrus', Formula: 'Biodegradable', Bottles: 'Refillable Amber Glass' },
      imageUrl: IMG_CLEANING,
      images: [IMG_CLEANING],
      stockQty: 50,
      isOrganic: true,
    },
    // L. Kitchen Furniture & Home Dining
    {
      name: 'Solid Walnut & Saddle Leather Counter Stool',
      category: 'Bar Stools & Seating',
      department: 'furniture',
      fulfillmentType: 'furniture',
      brand: 'Atelier Joinery (Preview)',
      modelNumber: 'AJ-CS65',
      unitType: 'unit',
      unitLabel: '1 stool',
      baseUnitLabel: '1 stool',
      minQty: 1,
      maxQty: 8,
      allowCustomWeight: false,
      priceUsdCents: 28500,
      freshnessNote: 'Scheduled freight delivery · arrives pre-assembled',
      warrantyLabel: '5-year structural joinery warranty (preview)',
      returnPolicy: DEFAULT_RETURN_FURNITURE,
      specs: { SeatHeight: '65 cm (Counter)', Frame: 'Kiln-Dried Walnut', Upholstery: 'Vegetable-tanned leather' },
      imageUrl: IMG_STOOL,
      images: [IMG_STOOL],
      stockQty: 10,
      isOrganic: false,
    },
    // M. Kitchen Technology & Smart Devices
    {
      name: 'Wi-Fi Precision Meat Probe & Smart Kitchen Scale',
      category: 'Smart Gadgets',
      department: 'smart_kitchen',
      fulfillmentType: 'appliance',
      brand: b.smartScale.brand,
      modelNumber: b.smartScale.model,
      unitType: 'unit',
      unitLabel: '1 bundle',
      baseUnitLabel: '1 bundle',
      minQty: 1,
      maxQty: 10,
      allowCustomWeight: false,
      priceUsdCents: 9800,
      freshnessNote: '0.1 g espresso precision scale paired with dual-sensor probe',
      warrantyLabel: '1-year electronics warranty (preview)',
      returnPolicy: DEFAULT_RETURN_APPLIANCE,
      specs: { Model: b.smartScale.model, Accuracy: '0.1 g / ±0.5°C', Connectivity: 'Bluetooth 5.2 & Wi-Fi', Battery: 'USB-C Rechargeable' },
      imageUrl: IMG_SMART_SCALE,
      images: [IMG_SMART_SCALE],
      stockQty: 24,
      isOrganic: false,
    },
    // N. Country-Specific Regional Brand Showcase (Preview / Onboarding only)
    ...buildRegionalBrandItems(countryCode),
  ];
}

function buildRegionalBrandItems(countryCode: string): FreshSeedItem[] {
  switch (countryCode) {
    case 'PK':
      return [
        {
          name: 'Classic Black Tea Leaf Tin (Family Pack)',
          category: 'Tea & Coffee',
          department: 'beverages',
          fulfillmentType: 'packaged_pantry',
          brand: 'Tapal (Preview / Onboarding)',
          modelNumber: 'TPL-DD-900',
          unitType: 'weight',
          unitLabel: '500 g',
          baseUnitLabel: '500 g',
          minQty: 0.25,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 380,
          freshnessNote: 'Illustrative Pakistan regional tea listing · onboarding preview',
          storageNote: 'Keep sealed in a cool dry pantry.',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: MEAT_WEIGHTS,
          specs: { Type: 'Loose Black Tea', Region: 'Pakistan', Status: 'Preview / Onboarding' },
          imageUrl: IMG_SPICES_TEA,
          images: [IMG_SPICES_TEA],
          stockQty: 80,
          isOrganic: false,
        },
        {
          name: 'Aromatic Biryani & Karahi Whole Spice Blend',
          category: 'Spices & Masalas',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'Shan Foods (Preview / Onboarding)',
          modelNumber: 'SHN-SP-200',
          unitType: 'weight',
          unitLabel: '250 g',
          baseUnitLabel: '250 g',
          minQty: 0.25,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 210,
          freshnessNote: 'Illustrative regional spice listing · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: PRODUCE_WEIGHTS,
          specs: { Blend: 'Whole & Roasted Spices', Region: 'Pakistan', Status: 'Preview / Onboarding' },
          imageUrl: IMG_SPICES_TEA,
          images: [IMG_SPICES_TEA],
          stockQty: 120,
          isOrganic: false,
        },
        {
          name: 'Full Cream Fresh Dairy Milk & Breakfast Pack',
          category: 'Milk & Cream',
          department: 'dairy_bakery',
          fulfillmentType: 'fresh_grocery',
          brand: "Olper's (Preview / Onboarding)",
          modelNumber: 'OLP-1L-CS',
          unitType: 'volume',
          unitLabel: '1 L carton',
          baseUnitLabel: '1 L carton',
          minQty: 1,
          maxQty: 24,
          allowCustomWeight: false,
          priceUsdCents: 130,
          freshnessNote: 'Chilled UHT dairy staple · onboarding preview',
          returnPolicy: DEFAULT_RETURN_FRESH,
          weightOptions: [
            { label: '1 L carton', multiplier: 1 },
            { label: '2 × 1 L', multiplier: 2 },
            { label: '6 × 1 L pack', multiplier: 5.8 },
          ],
          specs: { Volume: '1 Litre', Type: 'Full Cream Milk', Status: 'Preview / Onboarding' },
          imageUrl: IMG_DAIRY_MILK,
          images: [IMG_DAIRY_MILK],
          stockQty: 95,
          isOrganic: false,
        },
        {
          name: 'Super Kernel Basmati Rice & Lentils Staple Sack',
          category: 'Rice & Pulses',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'National Foods (Preview / Onboarding)',
          modelNumber: 'NTL-GR-5KG',
          unitType: 'weight',
          unitLabel: '2 kg',
          baseUnitLabel: '2 kg',
          minQty: 0.5,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 520,
          freshnessNote: 'Aged extra-long grain pantry staple · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: GRAIN_WEIGHTS,
          specs: { MaxOrder: '100 kg per order', Region: 'Pakistan', Status: 'Preview / Onboarding' },
          imageUrl: IMG_RICE_GRAINS,
          images: [IMG_RICE_GRAINS],
          stockQty: 110,
          isOrganic: false,
        },
        {
          name: 'Refined Cooking Oil Pantry Bottle',
          category: 'Cooking Oils & Ghee',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'Dalda (Preview / Onboarding)',
          modelNumber: 'DLD-OIL-3L',
          unitType: 'volume',
          unitLabel: '1 L bottle',
          baseUnitLabel: '1 L bottle',
          minQty: 1,
          maxQty: 20,
          allowCustomWeight: false,
          priceUsdCents: 245,
          freshnessNote: 'Everyday regional cooking oil · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: [
            { label: '1 L bottle', multiplier: 1 },
            { label: '3 L pouch', multiplier: 2.9 },
            { label: '5 L tin', multiplier: 4.75 },
          ],
          specs: { Format: 'Sealed Bottle / Tin', Region: 'Pakistan', Status: 'Preview / Onboarding' },
          imageUrl: IMG_OLIVE_OIL,
          images: [IMG_OLIVE_OIL],
          stockQty: 75,
          isOrganic: false,
        },
        {
          name: 'Cold-Pressed Citrus Juice & Mineral Water Duo',
          category: 'Juices & Water',
          department: 'beverages',
          fulfillmentType: 'fresh_grocery',
          brand: 'Vital Tea & Beverages (Preview / Onboarding)',
          modelNumber: 'VTL-JV-2',
          unitType: 'volume',
          unitLabel: '1 L pack',
          baseUnitLabel: '1 L pack',
          minQty: 1,
          maxQty: 24,
          allowCustomWeight: false,
          priceUsdCents: 210,
          freshnessNote: 'Chilled beverage pack · onboarding preview',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Includes: 'Citrus Juice + Mineral Water', Status: 'Preview / Onboarding' },
          imageUrl: IMG_BEVERAGES,
          images: [IMG_BEVERAGES],
          stockQty: 65,
          isOrganic: false,
        },
        {
          name: 'Gentle Baby Bath Wash & Chamomile Care Set',
          category: 'Baby & Personal Care',
          department: 'baby_personal',
          fulfillmentType: 'household',
          brand: 'NurtureCare PK (Preview / Onboarding)',
          modelNumber: 'NC-PK-BB1',
          unitType: 'unit',
          unitLabel: '1 care set',
          baseUnitLabel: '1 care set',
          minQty: 1,
          maxQty: 12,
          allowCustomWeight: false,
          priceUsdCents: 890,
          freshnessNote: 'Dermatologically gentle everyday hygiene · onboarding preview',
          returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
          specs: { Includes: 'Wash, Soap & Soft Brush', Status: 'Preview / Onboarding' },
          imageUrl: IMG_PERSONAL_CARE,
          images: [IMG_PERSONAL_CARE],
          stockQty: 42,
          isOrganic: true,
        },
      ];
    case 'IN':
      return [
        {
          name: 'Fresh Pasteurized Whole Milk & Cultured Dahi',
          category: 'Milk & Yogurt',
          department: 'dairy_bakery',
          fulfillmentType: 'fresh_grocery',
          brand: 'Amul (Preview / Onboarding)',
          modelNumber: 'AML-MK-1L',
          unitType: 'volume',
          unitLabel: '1 L pack',
          baseUnitLabel: '1 L pack',
          minQty: 1,
          maxQty: 20,
          allowCustomWeight: false,
          priceUsdCents: 110,
          freshnessNote: 'Illustrative India dairy staple · onboarding preview',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Volume: '1 L', Region: 'India', Status: 'Preview / Onboarding' },
          imageUrl: IMG_DAIRY_MILK,
          images: [IMG_DAIRY_MILK],
          stockQty: 100,
          isOrganic: false,
        },
        {
          name: 'Whole Wheat Chakki Atta & Multigrain Flour',
          category: 'Flour & Grains',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'Aashirvaad (Preview / Onboarding)',
          modelNumber: 'ASH-AT-5KG',
          unitType: 'weight',
          unitLabel: '5 kg',
          baseUnitLabel: '5 kg',
          minQty: 1,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 460,
          freshnessNote: 'Stone-ground everyday flour · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: GRAIN_WEIGHTS,
          specs: { Grain: '100% Whole Wheat', MaxOrder: '100 kg per order', Status: 'Preview / Onboarding' },
          imageUrl: IMG_RICE_GRAINS,
          images: [IMG_RICE_GRAINS],
          stockQty: 85,
          isOrganic: false,
        },
        {
          name: 'Unpolished Toor Dal & Whole Spice Collection',
          category: 'Pulses & Spices',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'Tata Sampann (Preview / Onboarding)',
          modelNumber: 'TSM-DL-1KG',
          unitType: 'weight',
          unitLabel: '1 kg',
          baseUnitLabel: '1 kg',
          minQty: 0.25,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 310,
          freshnessNote: 'Naturally unpolished pulses · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: GRAIN_WEIGHTS,
          specs: { Type: 'Unpolished Pulses', Region: 'India', Status: 'Preview / Onboarding' },
          imageUrl: IMG_SPICES_TEA,
          images: [IMG_SPICES_TEA],
          stockQty: 90,
          isOrganic: true,
        },
        {
          name: 'Cold-Pressed Citrus & Botanical Refresh Pack',
          category: 'Juices & Drinks',
          department: 'beverages',
          fulfillmentType: 'fresh_grocery',
          brand: 'Dabur (Preview / Onboarding)',
          modelNumber: 'DBR-JV-1L',
          unitType: 'volume',
          unitLabel: '1 L bottle',
          baseUnitLabel: '1 L bottle',
          minQty: 1,
          maxQty: 24,
          allowCustomWeight: false,
          priceUsdCents: 240,
          freshnessNote: 'Beverage assortment preview · onboarding catalog',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Volume: '1 Litre', Status: 'Preview / Onboarding' },
          imageUrl: IMG_BEVERAGES,
          images: [IMG_BEVERAGES],
          stockQty: 70,
          isOrganic: false,
        },
        {
          name: 'Herbal Baby Bath & Gentle Skin Care Kit',
          category: 'Baby & Personal Care',
          department: 'baby_personal',
          fulfillmentType: 'household',
          brand: 'Patanjali (Preview / Onboarding)',
          modelNumber: 'PTJ-BC-01',
          unitType: 'unit',
          unitLabel: '1 kit',
          baseUnitLabel: '1 kit',
          minQty: 1,
          maxQty: 15,
          allowCustomWeight: false,
          priceUsdCents: 740,
          freshnessNote: 'Mild botanical hygiene essentials · onboarding preview',
          returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
          specs: { Formula: 'Botanical Mild', Status: 'Preview / Onboarding' },
          imageUrl: IMG_PERSONAL_CARE,
          images: [IMG_PERSONAL_CARE],
          stockQty: 55,
          isOrganic: true,
        },
      ];
    case 'US':
      return [
        {
          name: 'Organic Grade A Whole Milk & Pasture Eggs Bundle',
          category: 'Milk & Eggs',
          department: 'dairy_bakery',
          fulfillmentType: 'fresh_grocery',
          brand: 'Kirkland Signature (Preview / Onboarding)',
          modelNumber: 'KS-DM-202',
          unitType: 'count',
          unitLabel: '1 bundle',
          baseUnitLabel: '1 bundle',
          minQty: 1,
          maxQty: 12,
          allowCustomWeight: false,
          priceUsdCents: 1180,
          freshnessNote: 'Chilled US warehouse-style staple preview',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Grade: 'Organic Grade A', Region: 'United States', Status: 'Preview / Onboarding' },
          imageUrl: IMG_DAIRY_MILK,
          images: [IMG_DAIRY_MILK],
          stockQty: 60,
          isOrganic: true,
        },
        {
          name: 'Whole-Grain Pantry Staples & Oat Flour Sack',
          category: 'Breakfast & Grains',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'General Mills (Preview / Onboarding)',
          modelNumber: 'GM-WG-2KG',
          unitType: 'weight',
          unitLabel: '1 kg',
          baseUnitLabel: '1 kg',
          minQty: 0.5,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 690,
          freshnessNote: 'Illustrative US breakfast pantry staple · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: GRAIN_WEIGHTS,
          specs: { MaxOrder: '100 kg per order', Status: 'Preview / Onboarding' },
          imageUrl: IMG_RICE_GRAINS,
          images: [IMG_RICE_GRAINS],
          stockQty: 85,
          isOrganic: false,
        },
        {
          name: 'Classic Condiments, Sauces & Spice Trio',
          category: 'Sauces & Condiments',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'Kraft Heinz (Preview / Onboarding)',
          modelNumber: 'KH-SC-03',
          unitType: 'unit',
          unitLabel: '3-jar set',
          baseUnitLabel: '3-jar set',
          minQty: 1,
          maxQty: 20,
          allowCustomWeight: false,
          priceUsdCents: 990,
          freshnessNote: 'Everyday US pantry condiment set · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          specs: { Format: 'Sealed Glass Set', Status: 'Preview / Onboarding' },
          imageUrl: IMG_SPICES_TEA,
          images: [IMG_SPICES_TEA],
          stockQty: 70,
          isOrganic: false,
        },
        {
          name: 'Cold-Pressed Citrus & Sparkling Refreshment Pack',
          category: 'Juices & Sodas',
          department: 'beverages',
          fulfillmentType: 'fresh_grocery',
          brand: 'Coca-Cola / Minute Maid (Preview / Onboarding)',
          modelNumber: 'CC-BV-06',
          unitType: 'volume',
          unitLabel: '1.5 L pack',
          baseUnitLabel: '1.5 L pack',
          minQty: 1,
          maxQty: 20,
          allowCustomWeight: false,
          priceUsdCents: 750,
          freshnessNote: 'Chilled beverage pack preview · onboarding catalog',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Volume: '1.5 L', Status: 'Preview / Onboarding' },
          imageUrl: IMG_BEVERAGES,
          images: [IMG_BEVERAGES],
          stockQty: 90,
          isOrganic: false,
        },
        {
          name: 'Hypoallergenic Baby Wash & Linen Care Set',
          category: 'Baby & Personal Care',
          department: 'baby_personal',
          fulfillmentType: 'household',
          brand: 'PureKind US (Preview / Onboarding)',
          modelNumber: 'PKU-BC-01',
          unitType: 'unit',
          unitLabel: '1 set',
          baseUnitLabel: '1 set',
          minQty: 1,
          maxQty: 15,
          allowCustomWeight: false,
          priceUsdCents: 1850,
          freshnessNote: 'Fragrance-free gentle family care · onboarding preview',
          returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
          specs: { Safety: 'Dermatologist Tested', Status: 'Preview / Onboarding' },
          imageUrl: IMG_PERSONAL_CARE,
          images: [IMG_PERSONAL_CARE],
          stockQty: 48,
          isOrganic: true,
        },
      ];
    case 'GB':
      return [
        {
          name: 'British Free-Range Whole Milk & Farmhouse Eggs',
          category: 'Dairy & Eggs',
          department: 'dairy_bakery',
          fulfillmentType: 'fresh_grocery',
          brand: "Waitrose (Preview / Onboarding)",
          modelNumber: 'WTR-DM-02',
          unitType: 'volume',
          unitLabel: '2 L bottle',
          baseUnitLabel: '2 L bottle',
          minQty: 1,
          maxQty: 16,
          allowCustomWeight: false,
          priceUsdCents: 680,
          freshnessNote: 'Illustrative UK chilled dairy preview · onboarding catalog',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Region: 'United Kingdom', Status: 'Preview / Onboarding' },
          imageUrl: IMG_DAIRY_MILK,
          images: [IMG_DAIRY_MILK],
          stockQty: 75,
          isOrganic: true,
        },
        {
          name: 'English Breakfast Loose Tea & Pantry Spices',
          category: 'Tea & Spices',
          department: 'beverages',
          fulfillmentType: 'packaged_pantry',
          brand: 'Tesco Finest (Preview / Onboarding)',
          modelNumber: 'TSC-BT-500',
          unitType: 'weight',
          unitLabel: '500 g',
          baseUnitLabel: '500 g',
          minQty: 0.25,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 840,
          freshnessNote: 'Small-leaf breakfast blend · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: MEAT_WEIGHTS,
          specs: { Format: 'Tin Caddy', Status: 'Preview / Onboarding' },
          imageUrl: IMG_SPICES_TEA,
          images: [IMG_SPICES_TEA],
          stockQty: 68,
          isOrganic: false,
        },
        {
          name: 'Classic Pantry Grains, Lentils & Flour Assortment',
          category: 'Grains & Baking',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: "Sainsbury's (Preview / Onboarding)",
          modelNumber: 'SNB-GR-2KG',
          unitType: 'weight',
          unitLabel: '2 kg',
          baseUnitLabel: '2 kg',
          minQty: 0.5,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 720,
          freshnessNote: 'UK everyday cupboard essentials · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: GRAIN_WEIGHTS,
          specs: { MaxOrder: '100 kg per order', Status: 'Preview / Onboarding' },
          imageUrl: IMG_RICE_GRAINS,
          images: [IMG_RICE_GRAINS],
          stockQty: 82,
          isOrganic: false,
        },
        {
          name: 'Pressed Citrus Juice & Sparkling Spring Water',
          category: 'Juices & Water',
          department: 'beverages',
          fulfillmentType: 'fresh_grocery',
          brand: 'M&S Food (Preview / Onboarding)',
          modelNumber: 'MNS-BV-01',
          unitType: 'volume',
          unitLabel: '1 L pack',
          baseUnitLabel: '1 L pack',
          minQty: 1,
          maxQty: 20,
          allowCustomWeight: false,
          priceUsdCents: 640,
          freshnessNote: 'Chilled UK beverage duo · onboarding preview',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Volume: '1 Litre', Status: 'Preview / Onboarding' },
          imageUrl: IMG_BEVERAGES,
          images: [IMG_BEVERAGES],
          stockQty: 58,
          isOrganic: false,
        },
        {
          name: 'Gentle Chamomile Baby Wash & Organic Towels',
          category: 'Baby & Personal Care',
          department: 'baby_personal',
          fulfillmentType: 'household',
          brand: 'MeadowBath UK (Preview / Onboarding)',
          modelNumber: 'MBK-BC-01',
          unitType: 'unit',
          unitLabel: '1 set',
          baseUnitLabel: '1 set',
          minQty: 1,
          maxQty: 12,
          allowCustomWeight: false,
          priceUsdCents: 1620,
          freshnessNote: 'Plant-derived UK nursery care · onboarding preview',
          returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
          specs: { Material: 'Organic Cotton & Botanical Soap', Status: 'Preview / Onboarding' },
          imageUrl: IMG_PERSONAL_CARE,
          images: [IMG_PERSONAL_CARE],
          stockQty: 40,
          isOrganic: true,
        },
      ];
    case 'AE':
      return [
        {
          name: 'Fresh Full-Cream Milk, Laban & Farm Eggs Pack',
          category: 'Dairy & Eggs',
          department: 'dairy_bakery',
          fulfillmentType: 'fresh_grocery',
          brand: 'Almarai (Preview / Onboarding)',
          modelNumber: 'ALM-DM-2L',
          unitType: 'volume',
          unitLabel: '2 L pack',
          baseUnitLabel: '2 L pack',
          minQty: 1,
          maxQty: 20,
          allowCustomWeight: false,
          priceUsdCents: 590,
          freshnessNote: 'Illustrative Gulf dairy staple · onboarding preview',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Region: 'UAE / GCC', Status: 'Preview / Onboarding' },
          imageUrl: IMG_DAIRY_MILK,
          images: [IMG_DAIRY_MILK],
          stockQty: 95,
          isOrganic: false,
        },
        {
          name: 'Cardamom Black Tea, Saffron & Baharat Spice Caddy',
          category: 'Tea & Spices',
          department: 'beverages',
          fulfillmentType: 'packaged_pantry',
          brand: 'Lulu Selection (Preview / Onboarding)',
          modelNumber: 'LUL-SP-500',
          unitType: 'weight',
          unitLabel: '500 g',
          baseUnitLabel: '500 g',
          minQty: 0.25,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 1090,
          freshnessNote: 'Regional Gulf spice & tea preview · onboarding catalog',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: MEAT_WEIGHTS,
          specs: { Includes: 'Black Tea, Cardamom & Saffron', Status: 'Preview / Onboarding' },
          imageUrl: IMG_SPICES_TEA,
          images: [IMG_SPICES_TEA],
          stockQty: 72,
          isOrganic: false,
        },
        {
          name: 'Basmati Rice, Chickpeas & Lentils Pantry Bundle',
          category: 'Rice & Pulses',
          department: 'pantry',
          fulfillmentType: 'packaged_pantry',
          brand: 'Carrefour Bio (Preview / Onboarding)',
          modelNumber: 'CRF-GR-5KG',
          unitType: 'weight',
          unitLabel: '2 kg',
          baseUnitLabel: '2 kg',
          minQty: 0.5,
          maxQty: 100,
          allowCustomWeight: true,
          priceUsdCents: 890,
          freshnessNote: 'Everyday UAE pantry staple · onboarding preview',
          returnPolicy: DEFAULT_RETURN_PANTRY,
          weightOptions: GRAIN_WEIGHTS,
          specs: { MaxOrder: '100 kg per order', Status: 'Preview / Onboarding' },
          imageUrl: IMG_RICE_GRAINS,
          images: [IMG_RICE_GRAINS],
          stockQty: 84,
          isOrganic: true,
        },
        {
          name: 'Chilled Citrus Juice & Sparkling Water Duo',
          category: 'Juices & Water',
          department: 'beverages',
          fulfillmentType: 'fresh_grocery',
          brand: 'Nadec (Preview / Onboarding)',
          modelNumber: 'NDC-BV-1L',
          unitType: 'volume',
          unitLabel: '1 L pack',
          baseUnitLabel: '1 L pack',
          minQty: 1,
          maxQty: 24,
          allowCustomWeight: false,
          priceUsdCents: 490,
          freshnessNote: 'Gulf chilled beverages preview · onboarding catalog',
          returnPolicy: DEFAULT_RETURN_FRESH,
          specs: { Volume: '1 Litre', Status: 'Preview / Onboarding' },
          imageUrl: IMG_BEVERAGES,
          images: [IMG_BEVERAGES],
          stockQty: 78,
          isOrganic: false,
        },
        {
          name: 'Botanical Baby Bath & Chamomile Care Bundle',
          category: 'Baby & Personal Care',
          department: 'baby_personal',
          fulfillmentType: 'household',
          brand: 'Americana Care (Preview / Onboarding)',
          modelNumber: 'AMR-BC-01',
          unitType: 'unit',
          unitLabel: '1 set',
          baseUnitLabel: '1 set',
          minQty: 1,
          maxQty: 12,
          allowCustomWeight: false,
          priceUsdCents: 1490,
          freshnessNote: 'Gentle nursery & personal care · onboarding preview',
          returnPolicy: DEFAULT_RETURN_HOUSEHOLD,
          specs: { Region: 'UAE / GCC', Status: 'Preview / Onboarding' },
          imageUrl: IMG_PERSONAL_CARE,
          images: [IMG_PERSONAL_CARE],
          stockQty: 50,
          isOrganic: true,
        },
      ];
    default:
      return [];
  }
}

const EXTRA_RESTAURANTS: FoodSeedRestaurant[] = [
  // PK
  {
    countryCode: 'PK',
    city: 'Karachi / Clifton',
    name: 'Saffron & Brass Tea Room (Preview)',
    slug: 'food-pk-saffron-tea',
    cuisine: 'Café · Artisanal Bakery & Chai',
    categorySlug: 'cafe_bakery',
    hoursLabel: '08:00 – 22:00',
    address: 'Block 4, Clifton Promenade, Karachi (Preview Address)',
    phone: '+92 21 0000 0142',
    openHour: 8,
    closeHour: 22,
    priceTier: '$$',
    deliveryPartnerNote: 'Local café dispatch onboarding required',
    description: 'Slow-brewed cardamom chai, pistachio viennoiserie, and warm sourdough breakfast plates.',
    policyNote: 'Tables held for 15 minutes past reservation time. Outdoor courtyard seating weather-permitting.',
    avgPrepMins: 22,
    indoorTables: 7,
    outdoorTables: 5,
    smokingAvailable: true,
    maxGuestsPerSlot: 22,
    gallery: [IMG_INTERIOR, IMG_FOOD],
    items: [
      {
        name: 'Cardamom Doodh Patti & Saffron Croissant',
        category: 'Breakfast & Combos',
        description: 'Copper-pot spiced tea paired with a flaky butter-laminated pistachio croissant.',
        priceUsdCents: 540,
        imageUrl: IMG_FOOD,
        isCombo: true,
        dietaryTag: 'Vegetarian',
        sizes: [{ label: 'Single', priceDeltaCents: 0 }, { label: 'For Two', priceDeltaCents: 460 }],
        addons: [{ label: 'Extra Clotted Cream', priceCents: 110 }, { label: 'Warm Almond Drizzle', priceCents: 90 }],
      },
      {
        name: 'Smoked Chicken & Herb Focaccia',
        category: 'Sandwiches',
        description: 'Wood-roasted rosemary focaccia with pickled red onion and mint aioli.',
        priceUsdCents: 620,
        imageUrl: IMG_INTERIOR,
        addons: [{ label: 'Side Salad', priceCents: 160 }, { label: 'Extra Aged Cheddar', priceCents: 120 }],
      },
      {
        name: 'Date & Walnut Sticky Cake',
        category: 'Bakery & Desserts',
        description: 'Served warm with espresso caramel glaze.',
        priceUsdCents: 440,
        imageUrl: IMG_FOOD,
        dietaryTag: 'Vegetarian',
      },
    ],
  },
  {
    countryCode: 'PK',
    city: 'Lahore / Gulberg',
    name: 'Haveli Courtyard Fine Dining (Preview)',
    slug: 'food-pk-haveli-courtyard',
    cuisine: 'Pakistani · Heritage Fine Dining',
    categorySlug: 'fine_dining',
    hoursLabel: '18:00 – 23:30',
    address: 'MM Alam Road Heritage Lane, Lahore (Preview Address)',
    phone: '+92 42 0000 0198',
    openHour: 18,
    closeHour: 23,
    priceTier: '$$$$',
    deliveryPartnerNote: 'Private dining & curated box pickup only during preview',
    description: 'Candlelit courtyard tasting menus reinterpreting royal Lahori and Mughal kitchen recipes.',
    policyNote: 'Smart casual dress code. Groups of 6+ are seated inside the main conservatory.',
    avgPrepMins: 40,
    indoorTables: 6,
    outdoorTables: 4,
    smokingAvailable: false,
    maxGuestsPerSlot: 18,
    gallery: [IMG_INTERIOR, IMG_FOOD],
    items: [
      {
        name: 'Slow-Braised Lamb Nihari (24-Hour)',
        category: 'Signature Mains',
        description: 'Bone-marrow saffron reduction, toasted ginger, crisp kulcha.',
        priceUsdCents: 1650,
        imageUrl: IMG_INTERIOR,
        sizes: [{ label: 'Regular', priceDeltaCents: 0 }, { label: 'Sharing Pot', priceDeltaCents: 1200 }],
        addons: [{ label: 'Extra Saffron Kulcha', priceCents: 150 }],
      },
      {
        name: 'Charred Paneer & Walnut Kofta',
        category: 'Vegetarian',
        description: 'Silky saffron-cashew velouté with crispy shallots.',
        priceUsdCents: 1280,
        imageUrl: IMG_FOOD,
        dietaryTag: 'Vegetarian',
      },
    ],
  },
  // IN
  {
    countryCode: 'IN',
    city: 'Mumbai / Bandra',
    name: 'Malabar Roast & Bakery (Preview)',
    slug: 'food-in-malabar-roast',
    cuisine: 'Café · Filter Coffee & Coastal Plates',
    categorySlug: 'cafe_bakery',
    hoursLabel: '08:00 – 22:00',
    address: 'Pali Hill Lane, Bandra West, Mumbai (Preview Address)',
    phone: '+91 22 0000 0214',
    openHour: 8,
    closeHour: 22,
    priceTier: '$$',
    deliveryPartnerNote: 'Local dispatch integration pending onboarding',
    description: 'Chikmagalur single-estate filter coffee, sourdough appam toast, and artisanal desserts.',
    policyNote: 'Pet-friendly veranda tables available on request.',
    avgPrepMins: 25,
    indoorTables: 6,
    outdoorTables: 4,
    smokingAvailable: false,
    maxGuestsPerSlot: 20,
    gallery: [IMG_FOOD, IMG_INTERIOR],
    items: [
      {
        name: 'Estate Filter Coffee & Masala Brioche',
        category: 'Breakfast & Combos',
        description: 'Brass-tumbler decoction coffee with warm spiced potato brioche.',
        priceUsdCents: 520,
        imageUrl: IMG_FOOD,
        isCombo: true,
        dietaryTag: 'Vegetarian',
      },
      {
        name: 'Malabar Pepper Mushroom Toast',
        category: 'Small Plates',
        description: 'Charred wild mushrooms, coconut cream, curry-leaf oil on sourdough.',
        priceUsdCents: 680,
        imageUrl: IMG_INTERIOR,
        dietaryTag: 'Vegan',
      },
    ],
  },
  // US
  {
    countryCode: 'US',
    city: 'New York / SoHo',
    name: 'Osteria Velluto (Preview)',
    slug: 'food-us-osteria-velluto',
    cuisine: 'Italian · Fine Dining & Pasta',
    categorySlug: 'fine_dining',
    hoursLabel: '12:00 – 23:00',
    address: '148 Mercer Street, New York (Preview Address)',
    phone: '+1 212 555 0148',
    openHour: 12,
    closeHour: 23,
    priceTier: '$$$$',
    deliveryPartnerNote: 'Partner dispatch onboarding required for delivery orders',
    description: 'Hand-rolled Roman pastas, wood-oven seasonal vegetables, and candlelit walnut dining.',
    policyNote: '15-minute grace period on reserved tables. Corkage fee applies.',
    avgPrepMins: 35,
    indoorTables: 8,
    outdoorTables: 4,
    smokingAvailable: false,
    maxGuestsPerSlot: 24,
    gallery: [IMG_INTERIOR, IMG_FOOD],
    items: [
      {
        name: 'Saffron & Bone-Marrow Risotto',
        category: 'Primi',
        description: 'Carnaroli rice finished with aged Parmigiano and gremolata.',
        priceUsdCents: 2800,
        imageUrl: IMG_FOOD,
        sizes: [{ label: 'Half Course', priceDeltaCents: -600 }, { label: 'Main Course', priceDeltaCents: 0 }],
        addons: [{ label: 'Shaved Black Truffle', priceCents: 1100 }],
      },
      {
        name: 'Tajarin al Tartufo',
        category: 'Primi',
        description: 'Silky 40-yolk ribbon pasta with cultured butter and sage.',
        priceUsdCents: 3100,
        imageUrl: IMG_INTERIOR,
        dietaryTag: 'Vegetarian',
      },
    ],
  },
  // GB
  {
    countryCode: 'GB',
    city: 'London / Marylebone',
    name: 'Chiltern Brass Salon (Preview)',
    slug: 'food-gb-chiltern-salon',
    cuisine: 'European · Fine Dining & Bakery',
    categorySlug: 'fine_dining',
    hoursLabel: '11:00 – 23:00',
    address: '42 Chiltern Street, London W1U (Preview Address)',
    phone: '+44 20 7946 0142',
    openHour: 11,
    closeHour: 23,
    priceTier: '$$$$',
    deliveryPartnerNote: 'Courier partner integration required',
    description: 'Seasonal British produce dressed in classic French technique inside a velvet-lined room.',
    policyNote: 'Cancellation free up to 4 hours before seating.',
    avgPrepMins: 35,
    indoorTables: 8,
    outdoorTables: 3,
    smokingAvailable: false,
    maxGuestsPerSlot: 22,
    gallery: [IMG_INTERIOR, IMG_FOOD],
    items: [
      {
        name: 'Cornish Turbot & Brown-Butter Leeks',
        category: 'Mains',
        description: 'Line-caught turbot with Champagne velouté and samphire.',
        priceUsdCents: 3400,
        imageUrl: IMG_FOOD,
        dietaryTag: 'Gluten-Free',
      },
      {
        name: 'Roasted Heirloom Carrot Tart',
        category: 'Vegetarian',
        description: 'Caramelized shallots, whipped goat curd, toasted hazelnuts.',
        priceUsdCents: 1950,
        imageUrl: IMG_INTERIOR,
        dietaryTag: 'Vegetarian',
      },
    ],
  },
  // AE
  {
    countryCode: 'AE',
    city: 'Dubai / DIFC',
    name: 'Atelier Levantine Lounge (Preview)',
    slug: 'food-ae-atelier-levantine',
    cuisine: 'Levantine · Rooftop Fine Dining',
    categorySlug: 'fine_dining',
    hoursLabel: '12:00 – 23:30',
    address: 'Gate Village Building 6, DIFC, Dubai (Preview Address)',
    phone: '+971 4 000 0194',
    openHour: 12,
    closeHour: 23,
    priceTier: '$$$$',
    deliveryPartnerNote: 'White-glove delivery integration pending onboarding',
    description: 'Architectural dining lounge overlooking the skyline with wood-fired mezze and saffron grill.',
    policyNote: 'Outdoor terrace smoking section available after sunset.',
    avgPrepMins: 35,
    indoorTables: 9,
    outdoorTables: 6,
    smokingAvailable: true,
    maxGuestsPerSlot: 30,
    gallery: [IMG_INTERIOR, IMG_FOOD],
    items: [
      {
        name: 'Charcoal Lamb Cutlets & Pomegranate Jus',
        category: 'Signature Grill',
        description: 'Sumac-marinated cutlets with smoked eggplant purée and warm khubz.',
        priceUsdCents: 3200,
        imageUrl: IMG_INTERIOR,
        sizes: [{ label: '3 Cutlets', priceDeltaCents: 0 }, { label: 'Sharing Platter (6)', priceDeltaCents: 2600 }],
        addons: [{ label: 'Truffle Hummus', priceCents: 650 }],
      },
      {
        name: 'Golden Saffron Pistachio Baklava',
        category: 'Desserts',
        description: 'Crisp hand-stretched filo with orange-blossom cream.',
        priceUsdCents: 1150,
        imageUrl: IMG_FOOD,
        dietaryTag: 'Vegetarian',
      },
    ],
  },
];

export async function ensureSuperAppSeeded(): Promise<void> {
  // 1. Seed GPS coordinates & delivery radii on stores
  const stores = await db.select().from(freshStores);
  for (const store of stores) {
    const coord = STORE_COORDS[store.countryCode];
    if (coord && (store.latitude == null || store.longitude == null)) {
      await db
        .update(freshStores)
        .set({
          latitude: coord.lat,
          longitude: coord.lng,
          serviceRadiusKm: coord.radiusKm,
        })
        .where(eq(freshStores.id, store.id));
    }

    // 2. Ensure all 13 departments exist AND backfill unique images, model numbers, smart weight/unit metadata
    const itemsToEnsure = buildSharedDepartments(store.countryCode);
    const desiredByName = new Map(itemsToEnsure.map((i) => [i.name.toLowerCase(), i]));
    const currentItems = await db
      .select()
      .from(freshItems)
      .where(eq(freshItems.storeId, store.id));
    const existingNames = new Set(currentItems.map((i) => i.name.toLowerCase()));

    for (const existing of currentItems) {
      const target = desiredByName.get(existing.name.toLowerCase());
      if (target) {
        const nextImagesJson = JSON.stringify(target.images ?? [target.imageUrl]);
        const nextWeightsJson = JSON.stringify(target.weightOptions ?? []);
        const needsUpdate =
          existing.imageUrl !== target.imageUrl ||
          existing.imagesJson !== nextImagesJson ||
          existing.brand !== target.brand ||
          existing.modelNumber !== (target.modelNumber ?? '') ||
          existing.unitType !== (target.unitType ?? 'unit') ||
          existing.allowCustomWeight !== (target.allowCustomWeight ?? false) ||
          existing.weightOptionsJson !== nextWeightsJson;

        if (needsUpdate) {
          await db
            .update(freshItems)
            .set({
              imageUrl: target.imageUrl,
              imagesJson: nextImagesJson,
              brand: target.brand,
              modelNumber: target.modelNumber ?? '',
              unitType: target.unitType ?? 'unit',
              baseUnitLabel: target.baseUnitLabel ?? target.unitLabel,
              minQty: target.minQty ?? 1,
              maxQty: target.maxQty ?? 100,
              allowCustomWeight: target.allowCustomWeight ?? false,
              weightOptionsJson: nextWeightsJson,
              specsJson: JSON.stringify(target.specs ?? {}),
            })
            .where(eq(freshItems.id, existing.id));
        }
      } else {
        // Legacy regional produce / dairy / eggs / rice items
        const lowerName = existing.name.toLowerCase();
        const lowerCat = existing.category.toLowerCase();
        let unitType: 'weight' | 'volume' | 'count' | 'unit' = 'unit';
        let allowCustomWeight = false;
        let maxQty = 100;
        let weightOptionsJson = existing.weightOptionsJson;
        let department = existing.department;
        let fulfillmentType = existing.fulfillmentType;
        let imageUrl = existing.imageUrl || IMG_FRESH;
        let returnPolicy = existing.returnPolicy || DEFAULT_RETURN_FRESH;
        let isOrganic = existing.isOrganic;

        if (lowerName.includes('egg')) {
          unitType = 'count';
          weightOptionsJson = JSON.stringify([
            { label: '6 pcs (Half Dozen)', multiplier: 0.55 },
            { label: '12 pcs (1 Dozen)', multiplier: 1.0 },
            { label: '30 pcs (Tray)', multiplier: 2.35 },
          ]);
        } else if (lowerName.includes('milk') || lowerName.includes('laban')) {
          unitType = 'volume';
          weightOptionsJson = JSON.stringify([
            { label: '500 ml', multiplier: 0.55 },
            { label: '1 L', multiplier: 1.0 },
            { label: '2 L', multiplier: 1.9 },
          ]);
        } else if (lowerName.includes('bread') || lowerName.includes('boule') || lowerName.includes('loaf')) {
          unitType = 'unit';
          weightOptionsJson = JSON.stringify([
            { label: '1 loaf', multiplier: 1.0 },
            { label: '2 loaves', multiplier: 1.95 },
          ]);
        } else if (
          lowerCat.includes('fruit') ||
          lowerCat.includes('veg') ||
          lowerCat.includes('produce') ||
          lowerName.includes('rice') ||
          lowerName.includes('dal') ||
          lowerName.includes('paneer') ||
          lowerName.includes('dates')
        ) {
          unitType = 'weight';
          allowCustomWeight = true;
          maxQty = 100;
          weightOptionsJson = JSON.stringify(lowerName.includes('rice') || lowerName.includes('dal') ? GRAIN_WEIGHTS : PRODUCE_WEIGHTS);
        }

        if (lowerCat.includes('fruit') || lowerCat.includes('veg') || lowerCat.includes('produce')) {
          department = 'produce';
          fulfillmentType = 'fresh_grocery';
          imageUrl = IMG_FRESH;
          isOrganic = true;
        } else if (lowerCat.includes('dairy') || lowerName.includes('milk')) {
          department = 'dairy_bakery';
          fulfillmentType = 'fresh_grocery';
          imageUrl = IMG_DAIRY_MILK;
        } else if (lowerCat.includes('bakery')) {
          department = 'dairy_bakery';
          fulfillmentType = 'fresh_grocery';
          imageUrl = IMG_FRESH;
        } else if (lowerName.includes('rice') || lowerName.includes('dal') || lowerName.includes('flour')) {
          department = 'pantry';
          fulfillmentType = 'packaged_pantry';
          imageUrl = IMG_RICE_GRAINS;
          returnPolicy = DEFAULT_RETURN_PANTRY;
        } else if (lowerCat.includes('pantry')) {
          department = 'pantry';
          fulfillmentType = 'packaged_pantry';
          imageUrl = IMG_PANTRY;
          returnPolicy = DEFAULT_RETURN_PANTRY;
        }

        if (
          existing.unitType !== unitType ||
          existing.allowCustomWeight !== allowCustomWeight ||
          existing.weightOptionsJson !== weightOptionsJson ||
          existing.imagesJson === '[]' ||
          existing.department !== department
        ) {
          await db
            .update(freshItems)
            .set({
              department,
              fulfillmentType,
              imageUrl,
              imagesJson: JSON.stringify([imageUrl]),
              unitType,
              baseUnitLabel: existing.unitLabel || '1 kg',
              minQty: unitType === 'weight' ? 0.1 : 1,
              maxQty,
              allowCustomWeight,
              weightOptionsJson,
              returnPolicy,
              isOrganic,
              brand: existing.brand || 'Regional Harvest Partner (Preview)',
            })
            .where(eq(freshItems.id, existing.id));
        }
      }
    }

    for (const seedItem of itemsToEnsure) {
      if (existingNames.has(seedItem.name.toLowerCase())) continue;
      await db.insert(freshItems).values({
        storeId: store.id,
        countryCode: store.countryCode,
        name: seedItem.name,
        category: seedItem.category,
        department: seedItem.department,
        fulfillmentType: seedItem.fulfillmentType,
        brand: seedItem.brand,
        modelNumber: seedItem.modelNumber ?? '',
        unitType: seedItem.unitType ?? 'unit',
        unitLabel: seedItem.unitLabel,
        baseUnitLabel: seedItem.baseUnitLabel ?? seedItem.unitLabel,
        minQty: seedItem.minQty ?? 1,
        maxQty: seedItem.maxQty ?? 100,
        allowCustomWeight: seedItem.allowCustomWeight ?? false,
        priceUsdCents: seedItem.priceUsdCents,
        freshnessNote: seedItem.freshnessNote,
        warrantyLabel: seedItem.warrantyLabel ?? '',
        returnPolicy: seedItem.returnPolicy ?? '',
        storageNote: seedItem.storageNote ?? '',
        weightOptionsJson: JSON.stringify(seedItem.weightOptions ?? []),
        specsJson: JSON.stringify(seedItem.specs ?? {}),
        imageUrl: seedItem.imageUrl,
        imagesJson: JSON.stringify(seedItem.images ?? [seedItem.imageUrl]),
        stockQty: seedItem.stockQty ?? 25,
        isOrganic: seedItem.isOrganic ?? false,
        inStock: true,
        isDemoData: true,
      });
    }
  }

  // 3. Backfill existing Food restaurants with GPS coordinates, delivery radius, rich metadata, galleries
  const existingRests = await db.select().from(foodRestaurants);
  for (const rest of existingRests) {
    const coord = RESTAURANT_COORDS[rest.slug] ?? STORE_COORDS[rest.countryCode];
    const needsCoord = coord && (rest.latitude == null || rest.longitude == null);
    const needsMeta = !rest.address || rest.galleryJson === '[]';
    if (needsCoord || needsMeta) {
      const catSlug = rest.cuisine.toLowerCase().includes('bbq')
        ? 'bbq_grill'
        : rest.cuisine.toLowerCase().includes('gastropub')
          ? 'casual'
          : 'regional';
      await db
        .update(foodRestaurants)
        .set({
          categorySlug: rest.categorySlug === 'casual' ? catSlug : rest.categorySlug,
          address: rest.address || `${rest.city} Dining Quarter (Preview Address)`,
          phone: rest.phone || '+00 000 000 0100',
          policyNote:
            rest.policyNote ||
            'Preview reservation policy: tables are held for 15 minutes past the scheduled slot. Please modify or cancel early.',
          galleryJson: rest.galleryJson === '[]' ? JSON.stringify([IMG_FOOD, IMG_INTERIOR]) : rest.galleryJson,
          smokingAvailable: rest.smokingAvailable || rest.countryCode === 'AE' || rest.countryCode === 'PK',
          ...(needsCoord
            ? {
                latitude: coord.lat,
                longitude: coord.lng,
                deliveryRadiusKm: Math.min(25, coord.radiusKm),
              }
            : {}),
        })
        .where(eq(foodRestaurants.id, rest.id));
    }
  }

  const existingDishes = await db.select().from(foodMenuItems);
  for (const dish of existingDishes) {
    if (!dish.imageUrl || dish.sizesJson === '[]') {
      const isMain = dish.category.toLowerCase().includes('main') || dish.category.toLowerCase().includes('rice') || dish.category.toLowerCase().includes('pizza');
      await db
        .update(foodMenuItems)
        .set({
          imageUrl: dish.imageUrl || (isMain ? IMG_FOOD : IMG_INTERIOR),
          sizesJson:
            dish.sizesJson === '[]' && isMain
              ? JSON.stringify([
                  { label: 'Regular', priceDeltaCents: 0 },
                  { label: 'Large / Sharing', priceDeltaCents: Math.max(300, Math.round(dish.priceUsdCents * 0.65)) },
                ])
              : dish.sizesJson,
          addonsJson:
            dish.addonsJson === '[]' && isMain
              ? JSON.stringify([
                  { label: 'House Side Bread / Raita', priceCents: 180 },
                  { label: 'Extra Signature Sauce', priceCents: 120 },
                ])
              : dish.addonsJson,
          dietaryTag:
            dish.dietaryTag ||
            (dish.name.toLowerCase().includes('paneer') ||
            dish.name.toLowerCase().includes('dosa') ||
            dish.name.toLowerCase().includes('kale') ||
            dish.name.toLowerCase().includes('margherita')
              ? 'Vegetarian'
              : ''),
        })
        .where(eq(foodMenuItems.id, dish.id));
    }
  }

  // 4. Insert extra fine-dining / café / bakery preview restaurants across PK, IN, US, GB, AE
  for (const r of EXTRA_RESTAURANTS) {
    const [existing] = await db
      .select({ id: foodRestaurants.id })
      .from(foodRestaurants)
      .where(and(sql`${foodRestaurants.slug} = ${r.slug}`))
      .limit(1);
    if (existing) continue;

    const [inserted] = await db
      .insert(foodRestaurants)
      .values({
        countryCode: r.countryCode,
        city: r.city,
        name: r.name,
        slug: r.slug,
        cuisine: r.cuisine,
        categorySlug: r.categorySlug,
        hoursLabel: r.hoursLabel,
        address: r.address,
        phone: r.phone,
        openHour: r.openHour,
        closeHour: r.closeHour,
        priceTier: r.priceTier,
        deliveryPartnerNote: r.deliveryPartnerNote,
        description: r.description,
        policyNote: r.policyNote,
        avgPrepMins: r.avgPrepMins,
        reservationEnabled: true,
        deliveryEnabled: true,
        pickupEnabled: true,
        maxGuestsPerSlot: r.maxGuestsPerSlot,
        slotDurationMins: 90,
        indoorTables: r.indoorTables,
        outdoorTables: r.outdoorTables,
        smokingAvailable: r.smokingAvailable,
        galleryJson: JSON.stringify(r.gallery),
        latitude: RESTAURANT_COORDS[r.slug]?.lat ?? STORE_COORDS[r.countryCode]?.lat ?? null,
        longitude: RESTAURANT_COORDS[r.slug]?.lng ?? STORE_COORDS[r.countryCode]?.lng ?? null,
        deliveryRadiusKm: RESTAURANT_COORDS[r.slug]?.radiusKm ?? 18,
        status: 'onboarding_preview',
        isDemoData: true,
      })
      .returning({ id: foodRestaurants.id });

    if (inserted?.id) {
      for (const item of r.items) {
        await db.insert(foodMenuItems).values({
          restaurantId: inserted.id,
          name: item.name,
          category: item.category,
          description: item.description,
          priceUsdCents: item.priceUsdCents,
          imageUrl: item.imageUrl,
          sizesJson: JSON.stringify(item.sizes ?? []),
          addonsJson: JSON.stringify(item.addons ?? []),
          isCombo: item.isCombo ?? false,
          dietaryTag: item.dietaryTag ?? '',
          available: true,
        });
      }
    }
  }
}
