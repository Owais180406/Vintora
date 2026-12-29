import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  foodMenuItems,
  foodRestaurants,
  freshItems,
  freshStores,
  marketBrands,
  marketPaymentMethods,
  markets,
  products,
} from './schema.ts';
import { COUNTRY_LIST } from '../lib/commerceConfig.ts';

export async function ensureGlobalMarketsSeeded() {
  // 1. Seed markets table from COUNTRY_LIST idempotently
  for (const cfg of COUNTRY_LIST) {
    await db
      .insert(markets)
      .values({
        countryCode: cfg.code,
        name: cfg.name,
        defaultCurrency: cfg.defaultCurrency,
        locale: cfg.locale,
        active: true,
        codAvailable: cfg.codAvailable,
        codFeeUsdCents: cfg.codFeeCentsUsd,
        taxRatePercent: cfg.taxRatePercent,
        taxLabel: cfg.taxLabel,
        regionLabel: cfg.addressRegionLabel,
        postalLabel: cfg.postalLabel,
        postalPlaceholder: cfg.postalPlaceholder,
        postalPattern: cfg.postalPattern,
        phonePlaceholder: cfg.phonePlaceholder,
        shippingStandardUsdCents: cfg.shippingOptions[0]?.feeCentsUsd ?? 2000,
        shippingExpressUsdCents: cfg.shippingOptions[1]?.feeCentsUsd ?? 4500,
        freeShippingThresholdCents: cfg.shippingOptions[0]?.freeThresholdCentsUsd ?? 50000,
        deliveryPartnersNote: cfg.deliveryPartnersNote,
        crossBorderDutyNote: cfg.crossBorderDutyNote,
      })
      .onConflictDoNothing({ target: markets.countryCode });
  }

  // 2. Seed country-specific payment methods & bank directories
  for (const cfg of COUNTRY_LIST) {
    if (cfg.codAvailable) {
      await db
        .insert(marketPaymentMethods)
        .values({
          countryCode: cfg.code,
          code: 'COD',
          name: `Cash on Delivery (${cfg.defaultCurrency})`,
          kind: 'cod',
          rail: 'Courier Collection',
          configStatus: 'live',
          note: cfg.codNote,
          active: true,
        })
        .onConflictDoNothing();
    }
    for (const bank of cfg.banks) {
      await db
        .insert(marketPaymentMethods)
        .values({
          countryCode: cfg.code,
          code: bank.code,
          name: bank.name,
          kind: bank.kind ?? 'bank',
          rail: bank.rail,
          configStatus: bank.kind === 'upi' || bank.kind === 'wallet' ? 'requires_credentials' : 'directory_manual',
          note: bank.note,
          active: true,
        })
        .onConflictDoNothing();
    }
    for (const op of cfg.onlineProviders) {
      await db
        .insert(marketPaymentMethods)
        .values({
          countryCode: cfg.code,
          code: op.id.toUpperCase(),
          name: op.label,
          kind: 'card_gateway',
          rail: 'Online Card / Wallet',
          configStatus: 'requires_credentials',
          note: op.note,
          active: true,
        })
        .onConflictDoNothing();
    }
  }

  // 3. Seed country-specific brand directories across all 3 tiers (honestly tagged illustrative_onboarding)
  const brandSeeds: Array<{
    name: string;
    slug: string;
    countryCode: string;
    availableMarkets: string[];
    tier: 'affordable' | 'premium' | 'elite';
    categoryLabel: string;
    originCountry: string;
    description: string;
  }> = [
    // Pakistan (PK)
    { name: 'J. (Junaid Jamshed)', slug: 'pk-j-dot', countryCode: 'PK', availableMarkets: ['PK', 'GB', 'AE', 'US'], tier: 'premium', categoryLabel: 'Apparel & Fragrances', originCountry: 'Pakistan', description: 'Illustrative brand directory entry — requires verified partnership onboarding before live sales.' },
    { name: 'Sapphire', slug: 'pk-sapphire', countryCode: 'PK', availableMarkets: ['PK', 'GB', 'AE'], tier: 'premium', categoryLabel: 'Fashion & Home', originCountry: 'Pakistan', description: 'Illustrative contemporary Pakistani textile & lifestyle brand slot.' },
    { name: 'Khaadi', slug: 'pk-khaadi', countryCode: 'PK', availableMarkets: ['PK', 'GB', 'AE', 'US'], tier: 'premium', categoryLabel: 'Handwoven Apparel & Home', originCountry: 'Pakistan', description: 'Illustrative heritage craft & ready-to-wear directory listing.' },
    { name: 'Gul Ahmed', slug: 'pk-gul-ahmed', countryCode: 'PK', availableMarkets: ['PK', 'AE', 'GB'], tier: 'affordable', categoryLabel: 'Everyday Apparel & Bedding', originCountry: 'Pakistan', description: 'Illustrative high-value textile & daily apparel brand slot.' },
    { name: 'Bonanza Satrangi', slug: 'pk-bonanza', countryCode: 'PK', availableMarkets: ['PK', 'AE'], tier: 'affordable', categoryLabel: 'Everyday Fashion & Fragrance', originCountry: 'Pakistan', description: 'Illustrative accessible seasonal apparel directory entry.' },
    { name: 'Lahore Leather Co-op', slug: 'pk-lahore-leather', countryCode: 'PK', availableMarkets: ['PK', 'AE', 'GB', 'US'], tier: 'affordable', categoryLabel: 'Local Leather Goods', originCountry: 'Pakistan', description: 'Sample regional workshop slot for independent Pakistani leather makers.' },

    // India (IN)
    { name: 'Tanishq', slug: 'in-tanishq', countryCode: 'IN', availableMarkets: ['IN', 'US', 'GB', 'AE'], tier: 'elite', categoryLabel: 'Fine Jewelry', originCountry: 'India', description: 'Illustrative Indian fine jewelry house slot — requires verified merchant onboarding.' },
    { name: 'Fabindia', slug: 'in-fabindia', countryCode: 'IN', availableMarkets: ['IN', 'US', 'GB', 'AE'], tier: 'premium', categoryLabel: 'Handloom Apparel & Home', originCountry: 'India', description: 'Illustrative Indian artisanal textiles and homeware directory entry.' },
    { name: 'Manyavar', slug: 'in-manyavar', countryCode: 'IN', availableMarkets: ['IN', 'US', 'GB', 'AE'], tier: 'premium', categoryLabel: 'Occasion & Festive Wear', originCountry: 'India', description: 'Illustrative celebratory fashion directory slot for India.' },
    { name: 'Titan', slug: 'in-titan', countryCode: 'IN', availableMarkets: ['IN', 'AE'], tier: 'affordable', categoryLabel: 'Watches & Eyewear', originCountry: 'India', description: 'Illustrative accessible horology & lifestyle brand slot.' },
    { name: 'Biba', slug: 'in-biba', countryCode: 'IN', availableMarkets: ['IN', 'GB', 'AE'], tier: 'affordable', categoryLabel: 'Everyday Ethnic Wear', originCountry: 'India', description: 'Illustrative everyday Indian apparel directory listing.' },
    { name: 'Jaipur Block Guild', slug: 'in-jaipur-guild', countryCode: 'IN', availableMarkets: ['IN', 'US', 'GB', 'DE'], tier: 'affordable', categoryLabel: 'Local Crafts & Home', originCountry: 'India', description: 'Sample independent Rajasthani artisan collective slot.' },

    // United States (US)
    { name: 'Shinola Detroit', slug: 'us-shinola', countryCode: 'US', availableMarkets: ['US', 'CA', 'GB'], tier: 'premium', categoryLabel: 'Watches & Leather', originCountry: 'United States', description: 'Illustrative American craft horology & leather directory entry.' },
    { name: 'Ralph Lauren Heritage', slug: 'us-rl-heritage', countryCode: 'US', availableMarkets: ['US', 'CA', 'GB', 'DE', 'AE'], tier: 'premium', categoryLabel: 'Classic Apparel & Home', originCountry: 'United States', description: 'Illustrative US heritage fashion house slot.' },
    { name: 'New England Maker Co.', slug: 'us-ne-maker', countryCode: 'US', availableMarkets: ['US', 'CA'], tier: 'affordable', categoryLabel: 'Everyday Goods & Home', originCountry: 'United States', description: 'Sample independent American workshop directory slot.' },
    { name: 'Brooklyn Audio Collective', slug: 'us-brooklyn-audio', countryCode: 'US', availableMarkets: ['US', 'CA', 'GB', 'AU'], tier: 'affordable', categoryLabel: 'Audio & Desk Tech', originCountry: 'United States', description: 'Sample accessible US audio hardware seller slot.' },

    // United Kingdom (GB)
    { name: 'Burberry London', slug: 'gb-burberry', countryCode: 'GB', availableMarkets: ['GB', 'DE', 'US', 'AE', 'IN', 'PK'], tier: 'elite', categoryLabel: 'Luxury Outerwear', originCountry: 'United Kingdom', description: 'Illustrative British luxury house slot — verification required.' },
    { name: 'Barbour', slug: 'gb-barbour', countryCode: 'GB', availableMarkets: ['GB', 'DE', 'US', 'CA'], tier: 'premium', categoryLabel: 'Heritage Outerwear', originCountry: 'United Kingdom', description: 'Illustrative British country heritage apparel directory entry.' },
    { name: 'Church’s Footwear', slug: 'gb-churchs', countryCode: 'GB', availableMarkets: ['GB', 'DE', 'US', 'AE'], tier: 'premium', categoryLabel: 'Northampton Shoes', originCountry: 'United Kingdom', description: 'Illustrative British shoemaking house slot.' },
    { name: 'Cotswold Linen Studio', slug: 'gb-cotswold-linen', countryCode: 'GB', availableMarkets: ['GB', 'DE'], tier: 'affordable', categoryLabel: 'Local Home & Textiles', originCountry: 'United Kingdom', description: 'Sample independent UK home textiles directory slot.' },

    // United Arab Emirates (AE)
    { name: 'The Giving Movement', slug: 'ae-tgm', countryCode: 'AE', availableMarkets: ['AE', 'SA', 'GB', 'US'], tier: 'premium', categoryLabel: 'Sustainable Streetwear', originCountry: 'UAE', description: 'Illustrative Dubai-born contemporary apparel slot.' },
    { name: 'Al Jaber Gallery Crafts', slug: 'ae-aljaber', countryCode: 'AE', availableMarkets: ['AE', 'SA'], tier: 'affordable', categoryLabel: 'Regional Gifts & Decor', originCountry: 'UAE', description: 'Illustrative UAE regional heritage gifts slot.' },
    { name: 'Dubai Horology Collective', slug: 'ae-horology', countryCode: 'AE', availableMarkets: ['AE', 'SA', 'GB', 'IN', 'PK'], tier: 'elite', categoryLabel: 'Authenticated Timepieces', originCountry: 'UAE', description: 'Illustrative authenticated watch dealer directory for Dubai.' },

    // Global VINTORA ELITE
    { name: 'Geneva Independent Horology', slug: 'global-geneva-elite', countryCode: 'GLOBAL', availableMarkets: ['ALL'], tier: 'elite', categoryLabel: 'Ultra-Luxury Watches', originCountry: 'Switzerland', description: 'Global authenticated horology tier — ships internationally with duties disclosed.' },
    { name: 'Milanese Heritage Leather', slug: 'global-milan-elite', countryCode: 'GLOBAL', availableMarkets: ['ALL'], tier: 'elite', categoryLabel: 'Ultra-Luxury Leather', originCountry: 'Italy', description: 'Global ultra-luxury Italian leather craftsmanship directory.' },
    { name: 'Parisian Atelier Objects', slug: 'global-paris-elite', countryCode: 'GLOBAL', availableMarkets: ['ALL'], tier: 'elite', categoryLabel: 'Ultra-Luxury Maison', originCountry: 'France', description: 'Curated global maison tier subject to seller verification & export eligibility.' },
  ];

  for (const b of brandSeeds) {
    await db
      .insert(marketBrands)
      .values({
        name: b.name,
        slug: b.slug,
        countryCode: b.countryCode,
        availableMarketsJson: JSON.stringify(b.availableMarkets),
        tier: b.tier,
        categoryLabel: b.categoryLabel,
        originCountry: b.originCountry,
        description: b.description,
        verificationStatus: 'illustrative_onboarding',
      })
      .onConflictDoNothing({ target: marketBrands.slug });
  }

  // 4. Tag existing catalog products cleanly with brand tiers & market eligibility
  await db.execute(sql`
    UPDATE products
    SET brand_tier = CASE
      WHEN price_cents >= 120000 THEN 'elite'
      WHEN price_cents >= 50000 THEN 'premium'
      ELSE 'affordable'
    END,
    authenticity_status = CASE
      WHEN price_cents >= 120000 THEN 'elite_authenticated'
      ELSE 'verified_atelier'
    END
    WHERE brand_tier = 'premium' AND authenticity_status = 'verified_atelier'
  `);

  // 5. Seed VINTORA FRESH regional grocery preview stores & produce (PK, IN, US, GB, AE)
  const freshSeeds = [
    {
      countryCode: 'PK',
      city: 'Karachi / Lahore',
      name: 'Punjab Fresh Market (Preview)',
      slug: 'fresh-pk-punjab',
      description: 'Regional grocery preview showcasing Pakistani seasonal produce and pantry staples.',
      deliveryWindow: 'Same-day slot once onboarded (45–90 min)',
      minOrderUsdCents: 1000,
      coverageNote: 'Clifton, DHA, Gulberg — preview coverage only',
      items: [
        { name: 'Sindhri / Chaunsa Mangoes', category: 'Fruits', unitLabel: '1 kg', priceUsdCents: 220, freshnessNote: 'Seasonal orchard harvest' },
        { name: 'Basmati Aged Rice (Super Kernel)', category: 'Pantry', unitLabel: '2 kg', priceUsdCents: 420, freshnessNote: 'Punjab grain mill' },
        { name: 'Farm Fresh Tomatoes & Red Onions', category: 'Vegetables', unitLabel: '2 kg', priceUsdCents: 160, freshnessNote: 'Morning mandi batch' },
        { name: 'Fresh Buffalo Milk', category: 'Dairy', unitLabel: '1 L', priceUsdCents: 110, freshnessNote: 'Chilled morning delivery' },
      ],
    },
    {
      countryCode: 'IN',
      city: 'Mumbai / Bengaluru',
      name: 'BazaarFresh Organics (Preview)',
      slug: 'fresh-in-bazaar',
      description: 'Sample Indian grocery store directory with seasonal produce, dal, and daily essentials.',
      deliveryWindow: 'Express grocery slot once onboarded (30–60 min)',
      minOrderUsdCents: 800,
      coverageNote: 'Bandra, Indiranagar — preview coverage only',
      items: [
        { name: 'Alphonso Mangoes (Ratnagiri)', category: 'Fruits', unitLabel: '1 dozen', priceUsdCents: 950, freshnessNote: 'GI-region seasonal fruit' },
        { name: 'Organic Toor Dal (Unpolished)', category: 'Pantry', unitLabel: '1 kg', priceUsdCents: 260, freshnessNote: 'Sealed regional pack' },
        { name: 'Coriander, Green Chili & Ginger Pack', category: 'Vegetables', unitLabel: '500 g', priceUsdCents: 120, freshnessNote: 'Farm-to-door morning pick' },
        { name: 'Fresh Malai Paneer', category: 'Dairy', unitLabel: '200 g', priceUsdCents: 140, freshnessNote: 'Cold-chain packed' },
      ],
    },
    {
      countryCode: 'US',
      city: 'New York / Austin',
      name: 'Corner Harvest Grocer (Preview)',
      slug: 'fresh-us-harvest',
      description: 'Sample US neighborhood grocery listing with organic produce and artisan bakery goods.',
      deliveryWindow: '2-hour delivery window once onboarded',
      minOrderUsdCents: 2500,
      coverageNote: 'Manhattan, Brooklyn, Downtown Austin — preview',
      items: [
        { name: 'Organic Honeycrisp Apples', category: 'Fruits', unitLabel: '2 lb', priceUsdCents: 649, freshnessNote: 'Local orchard harvest' },
        { name: 'Pasture-Raised Grade A Eggs', category: 'Dairy', unitLabel: '12 ct', priceUsdCents: 599, freshnessNote: 'Certified local farm' },
        { name: 'Avocados & Vine Tomatoes Bundle', category: 'Vegetables', unitLabel: '1 pack', priceUsdCents: 749, freshnessNote: 'Hand-selected ripe' },
        { name: 'Country Sourdough Boule', category: 'Bakery', unitLabel: '1 loaf', priceUsdCents: 650, freshnessNote: 'Baked daily at dawn' },
      ],
    },
    {
      countryCode: 'GB',
      city: 'London / Manchester',
      name: 'Thames Provisions & Produce (Preview)',
      slug: 'fresh-gb-thames',
      description: 'Sample British grocery listing featuring seasonal UK farm produce and pantry staples.',
      deliveryWindow: 'Same-day evening slot once onboarded',
      minOrderUsdCents: 2200,
      coverageNote: 'Zone 1–3 London — preview coverage only',
      items: [
        { name: 'Kentish Strawberries', category: 'Fruits', unitLabel: '400 g', priceUsdCents: 480, freshnessNote: 'British summer harvest' },
        { name: 'Free-Range Woodland Eggs', category: 'Dairy', unitLabel: '6 ct', priceUsdCents: 390, freshnessNote: 'British Lion Quality' },
        { name: 'New Jersey Royal Potatoes', category: 'Vegetables', unitLabel: '750 g', priceUsdCents: 320, freshnessNote: 'Seasonal UK crop' },
        { name: 'Wholemeal Farmhouse Loaf', category: 'Bakery', unitLabel: '800 g', priceUsdCents: 360, freshnessNote: 'Stoneground flour' },
      ],
    },
    {
      countryCode: 'AE',
      city: 'Dubai / Abu Dhabi',
      name: 'Oasis Fresh Grocer (Preview)',
      slug: 'fresh-ae-oasis',
      description: 'Sample UAE supermarket preview combining regional dates, local hydroponics, and imported produce.',
      deliveryWindow: '60-minute refrigerated slot once onboarded',
      minOrderUsdCents: 1800,
      coverageNote: 'Downtown Dubai, Marina, Saadiyat — preview',
      items: [
        { name: 'Medjool Dates (Premium Box)', category: 'Fruits', unitLabel: '500 g', priceUsdCents: 980, freshnessNote: 'Regional oasis harvest' },
        { name: 'Hydroponic Baby Spinach & Herbs', category: 'Vegetables', unitLabel: '300 g', priceUsdCents: 360, freshnessNote: 'UAE vertical farm' },
        { name: 'Fresh Laban & Arabic Bread Bundle', category: 'Dairy', unitLabel: '1 set', priceUsdCents: 420, freshnessNote: 'Daily local bakery' },
        { name: 'Imported Hass Avocados', category: 'Fruits', unitLabel: '4 pcs', priceUsdCents: 650, freshnessNote: 'Air-freighted chilled' },
      ],
    },
  ];

  for (const store of freshSeeds) {
    const [existing] = await db
      .select({ id: freshStores.id })
      .from(freshStores)
      .where(sql`${freshStores.slug} = ${store.slug}`)
      .limit(1);
    let storeId = existing?.id;
    if (!storeId) {
      const [inserted] = await db
        .insert(freshStores)
        .values({
          countryCode: store.countryCode,
          city: store.city,
          name: store.name,
          slug: store.slug,
          description: store.description,
          deliveryWindow: store.deliveryWindow,
          minOrderUsdCents: store.minOrderUsdCents,
          coverageNote: store.coverageNote,
          status: 'onboarding_preview',
          isDemoData: true,
        })
        .returning({ id: freshStores.id });
      storeId = inserted?.id;
      if (storeId) {
        for (const it of store.items) {
          await db.insert(freshItems).values({
            storeId,
            countryCode: store.countryCode,
            ...it,
            inStock: true,
            isDemoData: true,
          });
        }
      }
    }
  }

  // 6. Seed VINTORA FOOD regional restaurant discovery listings (PK, IN, US, GB, AE)
  const foodSeeds = [
    {
      countryCode: 'PK',
      city: 'Karachi / Lahore',
      name: 'Charcoal & Saffron Kitchen (Preview)',
      slug: 'food-pk-charcoal',
      cuisine: 'Pakistani · BBQ & Karahi',
      hoursLabel: '12:30 – 00:30',
      priceTier: '$$',
      deliveryPartnerNote: 'Partner dispatch onboarding required',
      description: 'Sample regional menu showcasing classic Pakistani charcoal grill and karahi specialties.',
      items: [
        { name: 'Mutton Peshawari Karahi (Half)', category: 'Mains', description: 'Slow-cooked in tomato, ginger, and cracked black pepper.', priceUsdCents: 950 },
        { name: 'Chicken Malai Boti Platter', category: 'BBQ', description: 'Creamy spiced charcoal skewers with garlic naan.', priceUsdCents: 580 },
        { name: 'Sindhi Chicken Biryani', category: 'Rice', description: 'Layered aged basmati with saffron and fried shallots.', priceUsdCents: 420 },
      ],
    },
    {
      countryCode: 'IN',
      city: 'Mumbai / Delhi',
      name: 'Dakshin & Tandoor House (Preview)',
      slug: 'food-in-dakshin',
      cuisine: 'Indian · North & South Regional',
      hoursLabel: '11:30 – 23:30',
      priceTier: '$$',
      deliveryPartnerNote: 'Partner dispatch onboarding required',
      description: 'Sample Indian restaurant directory entry pairing coastal dosa with classic tandoor mains.',
      items: [
        { name: 'Mysore Masala Dosa', category: 'South Indian', description: 'Crisp fermented crepe with spiced potato and coconut chutney.', priceUsdCents: 450 },
        { name: 'Paneer Butter Masala & Garlic Naan', category: 'Mains', description: 'Velvety tomato-cashew gravy with tandoor-baked flatbread.', priceUsdCents: 680 },
        { name: 'Hyderabadi Dum Biryani', category: 'Rice', description: 'Fragrant sealed-pot basmati with mint raita.', priceUsdCents: 720 },
      ],
    },
    {
      countryCode: 'US',
      city: 'New York / Chicago',
      name: 'Mercer Hearth & Bistro (Preview)',
      slug: 'food-us-mercer',
      cuisine: 'American · Wood-Fired Bistro',
      hoursLabel: '11:00 – 22:30',
      priceTier: '$$$',
      deliveryPartnerNote: 'Partner courier dispatch onboarding required',
      description: 'Sample US neighborhood dining listing featuring seasonal American comfort classics.',
      items: [
        { name: 'Dry-Aged Smash Burger & Herb Fries', category: 'Mains', description: 'Aged cheddar, caramelized shallots, brioche bun.', priceUsdCents: 1850 },
        { name: 'Wood-Fired Margherita Pizza', category: 'Pizza', description: 'San Marzano tomato, fresh mozzarella, basil.', priceUsdCents: 2100 },
        { name: 'Harvest Kale & Farro Bowl', category: 'Salads', description: 'Roasted squash, pecans, lemon-tahini dressing.', priceUsdCents: 1550 },
      ],
    },
    {
      countryCode: 'GB',
      city: 'London / Edinburgh',
      name: 'Soho Pie & Roast Room (Preview)',
      slug: 'food-gb-soho',
      cuisine: 'British · Modern Gastropub',
      hoursLabel: '12:00 – 23:00',
      priceTier: '$$$',
      deliveryPartnerNote: 'Partner courier dispatch onboarding required',
      description: 'Sample British restaurant menu celebrating seasonal pies, roasts, and pub classics.',
      items: [
        { name: 'Shortcrust Steak & Ale Pie', category: 'Mains', description: 'Slow-braised beef with buttery mash and seasonal greens.', priceUsdCents: 1950 },
        { name: 'Beer-Battered Haddock & Chips', category: 'Classics', description: 'Triple-cooked chips, crushed peas, house tartar.', priceUsdCents: 1800 },
        { name: 'Sticky Toffee Pudding', category: 'Desserts', description: 'Warm date sponge with clotted cream sauce.', priceUsdCents: 950 },
      ],
    },
    {
      countryCode: 'AE',
      city: 'Dubai / Abu Dhabi',
      name: 'Al Marina Levantine Grill (Preview)',
      slug: 'food-ae-marina',
      cuisine: 'Levantine & Emirati Fusion',
      hoursLabel: '12:00 – 01:00',
      priceTier: '$$$',
      deliveryPartnerNote: 'Partner dispatch onboarding required',
      description: 'Sample UAE restaurant listing featuring charcoal mezze, lamb machboos, and Arabic coffee.',
      items: [
        { name: 'Mixed Charcoal Grill & Mezze', category: 'Mains', description: 'Lamb chops, shish tawook, hummus, muhammara, warm pita.', priceUsdCents: 2250 },
        { name: 'Saffron Lamb Machboos', category: 'Rice', description: 'Slow-braised spiced lamb over fragrant Gulf rice.', priceUsdCents: 1850 },
        { name: 'Kunafa Nabulsieh', category: 'Desserts', description: 'Crisp shredded pastry, sweet cheese, orange-blossom syrup.', priceUsdCents: 980 },
      ],
    },
  ];

  for (const r of foodSeeds) {
    const [existing] = await db
      .select({ id: foodRestaurants.id })
      .from(foodRestaurants)
      .where(sql`${foodRestaurants.slug} = ${r.slug}`)
      .limit(1);
    let restId = existing?.id;
    if (!restId) {
      const [inserted] = await db
        .insert(foodRestaurants)
        .values({
          countryCode: r.countryCode,
          city: r.city,
          name: r.name,
          slug: r.slug,
          cuisine: r.cuisine,
          hoursLabel: r.hoursLabel,
          priceTier: r.priceTier,
          deliveryPartnerNote: r.deliveryPartnerNote,
          description: r.description,
          status: 'onboarding_preview',
          isDemoData: true,
        })
        .returning({ id: foodRestaurants.id });
      restId = inserted?.id;
      if (restId) {
        for (const it of r.items) {
          await db.insert(foodMenuItems).values({
            restaurantId: restId,
            ...it,
            available: true,
          });
        }
      }
    }
  }
}
