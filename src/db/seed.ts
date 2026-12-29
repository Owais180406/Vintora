import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  categories,
  products,
  reviews,
  sellers,
  shoppableVideos,
  users,
} from './schema.ts';

dotenv.config();

async function seed() {
  console.log('Seeding VINTORA demo catalog into Cloud SQL PostgreSQL...');

  // Demo seed accounts (explicitly marked as showcase demo records)
  const demoUsers = [
    {
      uid: 'demo-atelier-geneve',
      email: 'concierge@aurelius-geneve.example',
      displayName: 'Aurelius Genève',
      role: 'seller',
    },
    {
      uid: 'demo-bottega-milano',
      email: 'studio@bottega-valori.example',
      displayName: 'Bottega Valori',
      role: 'seller',
    },
    {
      uid: 'demo-nordic-atelier',
      email: 'hello@koren-objects.example',
      displayName: 'Koren Objects',
      role: 'seller',
    },
  ];

  const userMap = new Map<string, number>();
  for (const u of demoUsers) {
    const [row] = await db
      .insert(users)
      .values(u)
      .onConflictDoUpdate({
        target: users.uid,
        set: { displayName: u.displayName },
      })
      .returning();
    userMap.set(u.uid, row.id);
  }

  const demoCategories = [
    { name: 'Watches', slug: 'watches', description: 'Mechanical chronographs and heritage timepieces.' },
    { name: 'Audio Hardware', slug: 'audio', description: 'Reference acoustics machined from bronze and leather.' },
    { name: 'Furniture', slug: 'furniture', description: 'Sculptural solid timber seating and living objects.' },
    { name: 'Kitchen', slug: 'kitchen', description: 'Heirloom brass coffee apparatus and countertop essentials.' },
    { name: 'Leather Goods', slug: 'leather-goods', description: 'Full-grain Italian weekender bags and travel editions.' },
  ];

  const catMap = new Map<string, number>();
  for (const c of demoCategories) {
    const [row] = await db
      .insert(categories)
      .values(c)
      .onConflictDoUpdate({
        target: categories.slug,
        set: { name: c.name, description: c.description },
      })
      .returning();
    catMap.set(c.slug, row.id);
  }

  const demoSellers = [
    {
      userId: userMap.get('demo-atelier-geneve')!,
      storeName: 'Aurelius Horology',
      slug: 'aurelius-horology',
      description: 'Independent watchmaking workshop specializing in column-wheel chronographs and hand-finished dials.',
      country: 'Switzerland',
      city: 'Geneva',
      status: 'verified',
      returnPolicy: '30-day unworn return with serialized archive box.',
      shippingLeadDays: 2,
    },
    {
      userId: userMap.get('demo-bottega-milano')!,
      storeName: 'Bottega Valori',
      slug: 'bottega-valori',
      description: 'Third-generation Tuscan leatherhouse and Milanese brass coffee engineering atelier.',
      country: 'Italy',
      city: 'Milan',
      status: 'verified',
      returnPolicy: '30-day international return with prepaid courier.',
      shippingLeadDays: 3,
    },
    {
      userId: userMap.get('demo-nordic-atelier')!,
      storeName: 'Koren Objects',
      slug: 'koren-objects',
      description: 'Architectural furniture and tactile acoustic hardware crafted for serene interiors.',
      country: 'Denmark',
      city: 'Copenhagen',
      status: 'verified',
      returnPolicy: '30-day trial period inside original crate.',
      shippingLeadDays: 5,
    },
  ];

  const sellerMap = new Map<string, number>();
  for (const s of demoSellers) {
    const [row] = await db
      .insert(sellers)
      .values(s)
      .onConflictDoUpdate({
        target: sellers.slug,
        set: { description: s.description, status: 'verified' },
      })
      .returning();
    sellerMap.set(s.slug, row.id);
  }

  const catalogSeed = [
    {
      sellerSlug: 'aurelius-horology',
      categorySlug: 'watches',
      title: 'Calibre IV Heritage Chronograph',
      slug: 'calibre-iv-heritage-chronograph',
      brand: 'Aurelius',
      description:
        'A 39mm brushed stainless steel mechanical chronograph featuring a warm champagne sunburst dial, domed sapphire crystal, and hand-stitched espresso alligator strap. Powered by an in-house column-wheel automatic movement with 62-hour reserve.',
      priceCents: 285000,
      compareAtPriceCents: 315000,
      stock: 14,
      imageUrl: '/src/assets/images/product_chronograph_watch_1798393065386.jpg',
      specs: {
        'Case Diameter': '39 mm',
        Movement: 'Automatic column-wheel',
        'Power Reserve': '62 hours',
        Crystal: 'Domed sapphire',
        'Water Resistance': '50 meters',
      },
      variants: [
        { label: 'Champagne / Espresso', colorHex: '#D8BE8F' },
        { label: 'Brushed Steel / Obsidian', colorHex: '#4A4946' },
        { label: 'Antique Bronze / Cognac', colorHex: '#8B6B43' },
      ],
      modelType: 'chronograph',
      model3dEnabled: true,
      shipsInternationally: true,
      originCountry: 'Switzerland',
      featured: true,
    },
    {
      sellerSlug: 'koren-objects',
      categorySlug: 'audio',
      title: 'No. 02 Reference Acoustic Headphones',
      slug: 'no-02-reference-acoustic-headphones',
      brand: 'Koren',
      description:
        'Closed-back wireless reference headphones machined from muted bronze aluminum with vegetable-tanned saddle leather cushions. Custom 45mm berrylium-coated drivers deliver studio-flat imaging with 38-hour battery life.',
      priceCents: 68000,
      compareAtPriceCents: 74000,
      stock: 22,
      imageUrl: '/src/assets/images/product_acoustic_headphones_1798393066299.jpg',
      specs: {
        Drivers: '45 mm custom dynamic',
        Chassis: 'Anodized bronze aluminum',
        Cushions: 'Full-grain lambskin leather',
        Battery: '38 hours (ANC active)',
        Connectivity: 'Bluetooth 5.4 + USB-C lossless',
      },
      variants: [
        { label: 'Muted Bronze / Cognac', colorHex: '#8F7A5B' },
        { label: 'Obsidian / Charcoal', colorHex: '#272624' },
        { label: 'Raw Silver / Stone', colorHex: '#B8B4AC' },
      ],
      modelType: 'headphones',
      model3dEnabled: true,
      shipsInternationally: true,
      originCountry: 'Denmark',
      featured: true,
    },
    {
      sellerSlug: 'koren-objects',
      categorySlug: 'furniture',
      title: 'Alvar Sculptural Walnut Lounge Chair',
      slug: 'alvar-sculptural-walnut-lounge-chair',
      brand: 'Koren',
      description:
        'Hand-shaped solid European walnut armrests embrace deeply cushioned warm ivory bouclé upholstery. Engineered with mortise-and-tenon joinery and finished in satin linseed oil for quiet, enduring living spaces.',
      priceCents: 149000,
      compareAtPriceCents: null,
      stock: 7,
      imageUrl: '/src/assets/images/product_lounge_chair_1798393065812.jpg',
      specs: {
        Frame: 'Solid European walnut',
        Upholstery: 'Belgian ivory bouclé',
        Dimensions: '74 W × 81 D × 79 H cm',
        'Seat Height': '41 cm',
        Assembly: 'Delivered fully assembled',
      },
      variants: [
        { label: 'Walnut / Ivory Bouclé', colorHex: '#EDE6DA' },
        { label: 'Smoked Oak / Slate Linen', colorHex: '#59554F' },
      ],
      modelType: 'chair',
      model3dEnabled: true,
      shipsInternationally: true,
      originCountry: 'Denmark',
      featured: true,
    },
    {
      sellerSlug: 'bottega-valori',
      categorySlug: 'kitchen',
      title: 'Officina Manual Lever Espresso Machine',
      slug: 'officina-manual-lever-espresso-machine',
      brand: 'Bottega Valori',
      description:
        'A tactile manual lever espresso machine uniting matte charcoal steel, solid brushed antique brass fittings, and turned walnut portafilter handles. Dual analog pressure gauges give baristas exact feedback across every extraction.',
      priceCents: 124000,
      compareAtPriceCents: 138000,
      stock: 9,
      imageUrl: '/src/assets/images/product_espresso_machine_1798393066179.jpg',
      specs: {
        Boiler: '1.6 L solid brass heat-exchanger',
        Pressure: 'Manual spring lever (9 bar peak)',
        Housing: 'Powder-coated steel & brass',
        Handle: 'Turned Italian walnut',
        Voltage: '220V / 110V options available',
      },
      variants: [
        { label: 'Charcoal / Antique Brass', colorHex: '#3A3936' },
        { label: 'Brushed Steel / Walnut', colorHex: '#9C968E' },
      ],
      modelType: 'espresso',
      model3dEnabled: true,
      shipsInternationally: true,
      originCountry: 'Italy',
      featured: true,
    },
    {
      sellerSlug: 'bottega-valori',
      categorySlug: 'leather-goods',
      title: 'Via Veneto Full-Grain Weekender',
      slug: 'via-veneto-full-grain-weekender',
      brand: 'Bottega Valori',
      description:
        'Cut from vegetable-tanned Tuscan full-grain calfskin that deepens in patina with every voyage. Detailed with solid brushed brass buckles, heavy linen lining, exterior buckled folio pocket, and detachable shoulder strap.',
      priceCents: 79000,
      compareAtPriceCents: null,
      stock: 18,
      imageUrl: '/src/assets/images/product_leather_weekender_1798393066104.jpg',
      specs: {
        Leather: 'Full-grain Tuscan calfskin',
        Hardware: 'Solid brushed antique brass',
        Dimensions: '52 L × 27 W × 30 H cm',
        Volume: '42 Liters (cabin approved)',
        Lining: 'Heavy unbleached Belgian linen',
      },
      variants: [
        { label: 'Cognac / Antique Brass', colorHex: '#8E522B' },
        { label: 'Espresso / Matte Brass', colorHex: '#3C281C' },
      ],
      modelType: 'weekender',
      model3dEnabled: true,
      shipsInternationally: true,
      originCountry: 'Italy',
      featured: true,
    },
    {
      sellerSlug: 'aurelius-horology',
      categorySlug: 'watches',
      title: 'Geneva Atelier Desk Monograph & Edition',
      slug: 'geneva-atelier-desk-monograph',
      brand: 'Aurelius',
      description:
        'Hardcover linen-bound horological study printed on archival cotton stock paired with a solid antique bronze paper sculpture cast for collectors and quiet architectural workspaces.',
      priceCents: 24500,
      compareAtPriceCents: null,
      stock: 31,
      imageUrl: '/src/assets/images/hero_vintora_editorial_1798393065613.jpg',
      specs: {
        Pages: '312 archival plates',
        Binding: 'Unbleached linen hardcover',
        Object: 'Sand-cast bronze desk form',
        Edition: 'Numbered gallery run',
      },
      variants: [
        { label: 'Natural Linen / Bronze', colorHex: '#C7BDAE' },
      ],
      modelType: 'none',
      model3dEnabled: false,
      shipsInternationally: true,
      originCountry: 'Switzerland',
      featured: false,
    },
  ];

  const productMap = new Map<string, number>();
  for (const p of catalogSeed) {
    const [row] = await db
      .insert(products)
      .values({
        sellerId: sellerMap.get(p.sellerSlug)!,
        categoryId: catMap.get(p.categorySlug)!,
        title: p.title,
        slug: p.slug,
        brand: p.brand,
        description: p.description,
        priceCents: p.priceCents,
        compareAtPriceCents: p.compareAtPriceCents,
        stock: p.stock,
        imageUrl: p.imageUrl,
        specsJson: JSON.stringify(p.specs),
        variantsJson: JSON.stringify(p.variants),
        modelType: p.modelType,
        model3dEnabled: p.model3dEnabled,
        shipsInternationally: p.shipsInternationally,
        originCountry: p.originCountry,
        featured: p.featured,
        isDemoData: true,
        status: 'active',
      })
      .onConflictDoUpdate({
        target: products.slug,
        set: {
          title: p.title,
          imageUrl: p.imageUrl,
          modelType: p.modelType,
          model3dEnabled: p.model3dEnabled,
        },
      })
      .returning();
    productMap.set(p.slug, row.id);
  }

  // Only seed reviews if none exist yet
  const existingReviews = await db.select({ id: reviews.id }).from(reviews).limit(1);
  if (existingReviews.length === 0) {
    const authorId = userMap.get('demo-atelier-geneve')!;
    await db.insert(reviews).values([
      {
        productId: productMap.get('calibre-iv-heritage-chronograph')!,
        userId: authorId,
        authorName: 'Henrik Lindholm',
        rating: 5,
        title: 'Balanced proportions and crisp chronograph action',
        body: 'The 39mm case sits effortlessly beneath a cuff and the champagne dial shifts subtly from ivory to pale gold depending on daylight. (Demo seed review)',
        verifiedPurchase: true,
      },
      {
        productId: productMap.get('no-02-reference-acoustic-headphones')!,
        userId: authorId,
        authorName: 'Amira Rahman',
        rating: 5,
        title: 'Warm acoustics without fatigue',
        body: 'Machined bronze detailing feels noticeably more solid than plastic competitors, and the lambskin earcups seal cleanly on long flights. (Demo seed review)',
        verifiedPurchase: true,
      },
      {
        productId: productMap.get('officina-manual-lever-espresso-machine')!,
        userId: authorId,
        authorName: 'Matteo Conti',
        rating: 4,
        title: 'Rewarding morning ritual',
        body: 'Requires a careful grind dialing session, yet once tuned the lever feedback produces remarkably syrupy espresso shots. (Demo seed review)',
        verifiedPurchase: true,
      },
    ]);
  }

  // Only seed shoppable stories if none exist yet
  const existingVideos = await db.select({ id: shoppableVideos.id }).from(shoppableVideos).limit(1);
  if (existingVideos.length === 0) {
    await db.insert(shoppableVideos).values([
      {
        sellerId: sellerMap.get('aurelius-horology')!,
        productId: productMap.get('calibre-iv-heritage-chronograph')!,
        title: 'Inside the Column-Wheel Assembly',
        caption: 'Macro bench view showing hand-beveled bridges and sunburst champagne dial finishing in Geneva.',
        posterUrl: '/src/assets/images/product_chronograph_watch_1798393065386.jpg',
        durationLabel: '0:48',
        likesCount: 142,
      },
      {
        sellerId: sellerMap.get('bottega-valori')!,
        productId: productMap.get('officina-manual-lever-espresso-machine')!,
        title: 'Dialing a 9-Bar Lever Pull',
        caption: 'Morning extraction ritual on the Officina brass-and-walnut lever machine in Milan.',
        posterUrl: '/src/assets/images/product_espresso_machine_1798393066179.jpg',
        durationLabel: '0:36',
        likesCount: 98,
      },
      {
        sellerId: sellerMap.get('bottega-valori')!,
        productId: productMap.get('via-veneto-full-grain-weekender')!,
        title: 'Saddle Stitching Full-Grain Calfskin',
        caption: 'Watch our Florentine leatherworkers burnish the edges of the Via Veneto travel bag.',
        posterUrl: '/src/assets/images/product_leather_weekender_1798393066104.jpg',
        durationLabel: '1:04',
        likesCount: 184,
      },
      {
        sellerId: sellerMap.get('koren-objects')!,
        productId: productMap.get('alvar-sculptural-walnut-lounge-chair')!,
        title: 'Morning Light in the Gallery',
        caption: 'Inspect how Belgian bouclé and oil-finished European walnut age across natural daylight.',
        posterUrl: '/src/assets/images/product_lounge_chair_1798393065812.jpg',
        durationLabel: '0:52',
        likesCount: 121,
      },
    ]);
  }

  console.log('VINTORA demo seed complete.');
  const countCheck = await db.select().from(products).where(eq(products.status, 'active'));
  console.log(`Active catalog products in PostgreSQL: ${countCheck.length}`);
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  });
