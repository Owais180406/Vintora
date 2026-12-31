import 'dotenv/config';
import { eq, inArray } from 'drizzle-orm';
import { db, closePool } from '../src/db/index.ts';
import {
  authSessions,
  cartItems,
  categories,
  orders,
  products,
  sellerCodCoverage,
  sellers,
  users,
} from '../src/db/schema.ts';
import {
  evaluateCartCodEligibility,
  evaluateSellerShipmentCod,
  matchPostalPattern,
  validatePostalPatterns,
  type SellerCodCoverageRecord,
  type SellerCodProfile,
} from '../src/lib/codEligibility.ts';
import { SESSION_COOKIE_NAME, generateOpaqueToken, hashToken } from '../src/lib/authCrypto.ts';

async function makeSession(userId: number): Promise<string> {
  const { raw: opaque } = generateOpaqueToken(32);
  const raw = `vt_${opaque}`;
  await db.insert(authSessions).values({
    userId,
    tokenHash: hashToken(raw),
    userAgent: 'verify-cod',
    expiresAt: new Date(Date.now() + 60 * 60 * 1000),
  });
  return raw;
}

const BASE_URL = process.env['VERIFY_BASE_URL'] || 'http://127.0.0.1:3000';

let passed = 0;
let failed = 0;

function check(name: string, ok: boolean, detail: string) {
  if (ok) {
    passed += 1;
    console.log(`PASS | ${name} — ${detail}`);
  } else {
    failed += 1;
    console.error(`FAIL | ${name} — ${detail}`);
  }
}

async function runUnitChecks() {
  const baseSeller: SellerCodProfile = {
    id: 9001,
    storeName: 'Karachi Atelier',
    countryCode: 'PK',
    regionState: 'Sindh',
    city: 'Karachi',
    postalCode: '75500',
    codEnabled: true,
    codCrossBorderEnabled: false,
    codShippingProvider: 'tcs',
  };

  const baseCov: SellerCodCoverageRecord[] = [
    {
      id: 1,
      sellerId: 9001,
      countryCode: 'PK',
      regionState: 'Sindh',
      city: 'Karachi',
      postalPrefixesJson: JSON.stringify(['75*', '74000-74999']),
      shippingProvider: 'tcs',
      isActive: true,
      notes: 'Main Karachi zone',
    },
    {
      id: 2,
      sellerId: 9001,
      countryCode: 'PK',
      regionState: 'Punjab',
      city: 'Lahore',
      postalPrefixesJson: '[]',
      shippingProvider: 'leopards',
      isActive: true,
      notes: 'Lahore citywide',
    },
  ];

  // 1. Same configured city + matching postal prefix
  const r1 = evaluateSellerShipmentCod({
    seller: baseSeller,
    coverageRows: baseCov,
    destination: { countryCode: 'PK', regionState: 'Sindh', city: 'Karachi', postalCode: '75500' },
    marketCodAvailable: true,
    isKeyConfigured: () => false,
  });
  check(
    'unit_1_same_configured_city_eligible',
    r1.eligible && r1.providerLiveVerified === false,
    `eligible=${r1.eligible}, reason=${r1.reasonCode}, liveVerified=${r1.providerLiveVerified}`,
  );

  // 2. Different city explicitly inside coverage
  const r2 = evaluateSellerShipmentCod({
    seller: baseSeller,
    coverageRows: baseCov,
    destination: { countryCode: 'PK', regionState: 'Punjab', city: 'Lahore', postalCode: '54000' },
    marketCodAvailable: true,
  });
  check(
    'unit_2_other_covered_city_eligible',
    r2.eligible && r2.shippingProvider === 'leopards',
    `eligible=${r2.eligible}, provider=${r2.shippingProvider}`,
  );

  // 3. Different city outside coverage (must NOT auto-enable whole country!)
  const r3 = evaluateSellerShipmentCod({
    seller: baseSeller,
    coverageRows: baseCov,
    destination: { countryCode: 'PK', regionState: 'KPK', city: 'Peshawar', postalCode: '25000' },
    marketCodAvailable: true,
  });
  check(
    'unit_3_uncovered_city_blocked',
    !r3.eligible && r3.reasonCode === 'region_not_covered',
    `eligible=${r3.eligible}, reason=${r3.reasonCode}`,
  );

  // 4. Cross-border blocked when codCrossBorderEnabled=false
  const r4 = evaluateSellerShipmentCod({
    seller: baseSeller,
    coverageRows: [
      ...baseCov,
      {
        id: 3,
        sellerId: 9001,
        countryCode: 'AE',
        regionState: '',
        city: 'Dubai',
        postalPrefixesJson: '[]',
        shippingProvider: 'aramex',
        isActive: true,
        notes: 'Cross-border attempt',
      },
    ],
    destination: { countryCode: 'AE', city: 'Dubai', postalCode: '00000' },
    marketCodAvailable: true,
  });
  check(
    'unit_4_cross_border_disabled_blocked',
    !r4.eligible && r4.reasonCode === 'cross_border_disabled',
    `eligible=${r4.eligible}, reason=${r4.reasonCode}`,
  );

  // 4b. Cross-border still blocked by carrier capability even when seller toggles flag ON
  const r4b = evaluateSellerShipmentCod({
    seller: { ...baseSeller, codCrossBorderEnabled: true },
    coverageRows: [
      {
        id: 3,
        sellerId: 9001,
        countryCode: 'AE',
        regionState: '',
        city: 'Dubai',
        postalPrefixesJson: '[]',
        shippingProvider: 'dhl_express',
        isActive: true,
        notes: 'DHL international',
      },
    ],
    destination: { countryCode: 'AE', city: 'Dubai', postalCode: '00000' },
    marketCodAvailable: true,
  });
  check(
    'unit_4b_cross_border_carrier_blocked',
    !r4b.eligible && r4b.reasonCode === 'provider_cross_border_unsupported',
    `eligible=${r4b.eligible}, reason=${r4b.reasonCode}`,
  );

  // 5. Seller COD disabled
  const r5 = evaluateSellerShipmentCod({
    seller: { ...baseSeller, codEnabled: false },
    coverageRows: baseCov,
    destination: { countryCode: 'PK', regionState: 'Sindh', city: 'Karachi', postalCode: '75500' },
    marketCodAvailable: true,
  });
  check(
    'unit_5_seller_cod_disabled',
    !r5.eligible && r5.reasonCode === 'seller_cod_disabled',
    `eligible=${r5.eligible}, reason=${r5.reasonCode}`,
  );

  // 6. Seller COD enabled with zero coverage rows
  const r6 = evaluateSellerShipmentCod({
    seller: baseSeller,
    coverageRows: [],
    destination: { countryCode: 'PK', regionState: 'Sindh', city: 'Karachi', postalCode: '75500' },
    marketCodAvailable: true,
  });
  check(
    'unit_6_zero_coverage_blocked',
    !r6.eligible && r6.reasonCode === 'no_coverage_configured',
    `eligible=${r6.eligible}, reason=${r6.reasonCode}`,
  );

  // 7. Multi-seller mixed cart (partialEligible => whole-order COD blocked!)
  const secondSeller: SellerCodProfile = {
    ...baseSeller,
    id: 9002,
    storeName: 'Geneva Watch Co',
    countryCode: 'CH',
    regionState: 'Geneva',
    city: 'Geneva',
    codEnabled: false,
    codShippingProvider: 'dhl_express',
  };
  const r7 = evaluateCartCodEligibility({
    shipmentsInput: [
      { seller: baseSeller, coverageRows: baseCov, itemTitles: ['Jacket'] },
      { seller: secondSeller, coverageRows: [], itemTitles: ['Chronograph'] },
    ],
    destination: { countryCode: 'PK', regionState: 'Sindh', city: 'Karachi', postalCode: '75500' },
    marketCodAvailable: true,
  });
  check(
    'unit_7_multi_seller_mixed_blocked',
    !r7.allEligible && r7.partialEligible && r7.anyEligible,
    `allEligible=${r7.allEligible}, partial=${r7.partialEligible}`,
  );

  // 8. Postal code prefix, range, and validation checks
  const vOk = validatePostalPatterns(['75*', '74000-74999', '75500']);
  const vBad = validatePostalPatterns(['99999-10000', 'bad$code']);
  check(
    'unit_8_postal_patterns',
    vOk.valid &&
      !vBad.valid &&
      matchPostalPattern('75300', ['75*']) &&
      matchPostalPattern('74500', ['74000-74999']) &&
      !matchPostalPattern('73999', ['74000-74999']) &&
      !matchPostalPattern('76000', ['75*', '74000-74999']),
    `validOk=${vOk.valid}, validBad=${vBad.valid}`,
  );

  // 9. Shipping provider country mismatch (PK carrier used for US destination)
  const r9 = evaluateSellerShipmentCod({
    seller: { ...baseSeller, countryCode: 'US', city: 'New York', codShippingProvider: 'tcs' },
    coverageRows: [
      {
        id: 9,
        sellerId: 9001,
        countryCode: 'US',
        regionState: '',
        city: 'New York',
        postalPrefixesJson: '[]',
        shippingProvider: 'tcs',
        isActive: true,
        notes: 'Mismatch carrier',
      },
    ],
    destination: { countryCode: 'US', city: 'New York', postalCode: '10001' },
    marketCodAvailable: true,
  });
  check(
    'unit_9_provider_country_mismatch',
    !r9.eligible && r9.reasonCode === 'provider_country_unsupported',
    `eligible=${r9.eligible}, reason=${r9.reasonCode}`,
  );
}

async function runIntegrationChecks() {
  const stamp = Date.now();
  const createdUserIds: number[] = [];
  const createdSellerIds: number[] = [];
  const createdProductIds: number[] = [];
  const createdOrderIds: number[] = [];

  try {
    const [cat] = await db.select().from(categories).limit(1);
    if (!cat) throw new Error('No categories seeded in DB.');

    // Create Seller A (PK, Karachi) + Seller B (CH, Geneva, COD off) + Buyer
    const [sellerAUser] = await db
      .insert(users)
      .values({
        uid: `qa_cod_sa_${stamp}`,
        email: `qa_cod_sa_${stamp}@example.test`,
        displayName: 'QA Seller A',
        role: 'seller',
      })
      .returning();
    createdUserIds.push(sellerAUser.id);

    const [sellerBUser] = await db
      .insert(users)
      .values({
        uid: `qa_cod_sb_${stamp}`,
        email: `qa_cod_sb_${stamp}@example.test`,
        displayName: 'QA Seller B',
        role: 'seller',
      })
      .returning();
    createdUserIds.push(sellerBUser.id);

    const [buyerUser] = await db
      .insert(users)
      .values({
        uid: `qa_cod_buyer_${stamp}`,
        email: `qa_cod_buyer_${stamp}@example.test`,
        displayName: 'QA Buyer',
        role: 'customer',
      })
      .returning();
    createdUserIds.push(buyerUser.id);

    const [sellerA] = await db
      .insert(sellers)
      .values({
        userId: sellerAUser.id,
        storeName: `QA Karachi Store ${stamp}`,
        slug: `qa-karachi-${stamp}`,
        description: 'Temporary QA store for COD verification',
        country: 'Pakistan',
        countryCode: 'PK',
        regionState: 'Sindh',
        city: 'Karachi',
        postalCode: '75500',
        codEnabled: false,
        codCrossBorderEnabled: false,
        codShippingProvider: 'tcs',
        status: 'verified',
      })
      .returning();
    createdSellerIds.push(sellerA.id);

    const [sellerB] = await db
      .insert(sellers)
      .values({
        userId: sellerBUser.id,
        storeName: `QA Geneva Store ${stamp}`,
        slug: `qa-geneva-${stamp}`,
        description: 'Temporary QA cross-border store',
        country: 'Switzerland',
        countryCode: 'CH',
        regionState: 'Geneva',
        city: 'Geneva',
        postalCode: '1204',
        codEnabled: false,
        codCrossBorderEnabled: false,
        codShippingProvider: 'dhl_express',
        status: 'verified',
      })
      .returning();
    createdSellerIds.push(sellerB.id);

    const [prodA] = await db
      .insert(products)
      .values({
        sellerId: sellerA.id,
        categoryId: cat.id,
        title: `QA Leather Belt ${stamp}`,
        slug: `qa-belt-${stamp}`,
        brand: 'QA Atelier',
        description: 'Temporary product for COD integration test',
        priceCents: 4500,
        stock: 10,
        imageUrl: '/assets/placeholder.jpg',
        originCountry: 'Pakistan',
        status: 'active',
      })
      .returning();
    createdProductIds.push(prodA.id);

    const [prodB] = await db
      .insert(products)
      .values({
        sellerId: sellerB.id,
        categoryId: cat.id,
        title: `QA Swiss Watch ${stamp}`,
        slug: `qa-watch-${stamp}`,
        brand: 'QA Horology',
        description: 'Temporary product for mixed-cart COD test',
        priceCents: 12000,
        stock: 5,
        imageUrl: '/assets/placeholder.jpg',
        originCountry: 'Switzerland',
        status: 'active',
      })
      .returning();
    createdProductIds.push(prodB.id);

    const tokenA = await makeSession(sellerAUser.id);
    const tokenB = await makeSession(sellerBUser.id);
    const tokenBuyer = await makeSession(buyerUser.id);
    const hdr = (token: string) => ({
      'Content-Type': 'application/json',
      Origin: BASE_URL,
      Cookie: `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    });

    // Enable COD for Seller A and add Karachi 75* coverage rule
    const putA = await fetch(`${BASE_URL}/api/seller/cod-settings`, {
      method: 'PUT',
      headers: hdr(tokenA),
      body: JSON.stringify({
        countryCode: 'PK',
        country: 'Pakistan',
        regionState: 'Sindh',
        city: 'Karachi',
        postalCode: '75500',
        codEnabled: true,
        codCrossBorderEnabled: false,
        codShippingProvider: 'tcs',
      }),
    });
    const covRes = await fetch(`${BASE_URL}/api/seller/cod-coverage`, {
      method: 'POST',
      headers: hdr(tokenA),
      body: JSON.stringify({
        countryCode: 'PK',
        regionState: 'Sindh',
        city: 'Karachi',
        postalPrefixes: ['75*'],
        shippingProvider: 'tcs',
        notes: 'QA zone',
      }),
    });
    const covData = await covRes.json();
    const covId = covData.coverage?.id as number;
    check('api_seller_a_configured', putA.ok && covRes.status === 201 && Boolean(covId), `put=${putA.status}, cov=${covRes.status}`);

    // Ownership check: Seller B must NOT be able to delete Seller A's coverage rule!
    const crossDel = await fetch(`${BASE_URL}/api/seller/cod-coverage/${covId}`, {
      method: 'DELETE',
      headers: hdr(tokenB),
    });
    check('api_cross_seller_ownership_blocked', crossDel.status === 404, `status=${crossDel.status}`);

    // Checkout eligibility recalculation when buyer switches city/postal
    const eligKarachi = await (
      await fetch(`${BASE_URL}/api/checkout/cod-eligibility`, {
        method: 'POST',
        headers: hdr(tokenBuyer),
        body: JSON.stringify({
          countryCode: 'PK',
          regionState: 'Sindh',
          city: 'Karachi',
          postalCode: '75500',
          productIds: [prodA.id],
        }),
      })
    ).json();
    const eligIslamabad = await (
      await fetch(`${BASE_URL}/api/checkout/cod-eligibility`, {
        method: 'POST',
        headers: hdr(tokenBuyer),
        body: JSON.stringify({
          countryCode: 'PK',
          regionState: 'Islamabad',
          city: 'Islamabad',
          postalCode: '44000',
          productIds: [prodA.id],
        }),
      })
    ).json();
    check(
      'api_address_change_recalculation',
      eligKarachi.allEligible === true && eligIslamabad.allEligible === false,
      `karachi=${eligKarachi.allEligible}, islamabad=${eligIslamabad.allEligible}`,
    );

    // Direct API bypass attempt: put Seller A product in buyer bag & POST /api/orders with COD to Islamabad (must reject 400!)
    await db.insert(cartItems).values({
      userId: buyerUser.id,
      productId: prodA.id,
      variantLabel: 'Standard',
      quantity: 1,
    });
    const bypassRes = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: hdr(tokenBuyer),
      body: JSON.stringify({
        paymentMethod: 'cod',
        shippingMethod: 'standard',
        shippingName: 'QA Buyer',
        shippingPhone: '+923001234567',
        shippingAddress: 'Street 12 Sector F-7',
        shippingCity: 'Islamabad',
        shippingRegion: 'Islamabad',
        shippingCountry: 'Pakistan',
        shippingCountryCode: 'PK',
        postalCode: '44000',
      }),
    });
    check('api_direct_cod_bypass_blocked', bypassRes.status === 400, `status=${bypassRes.status}`);

    // Mid-checkout rule update: pause Seller A rule => Karachi COD immediately blocked on backend!
    const pauseRes = await fetch(`${BASE_URL}/api/seller/cod-coverage/${covId}`, {
      method: 'PATCH',
      headers: hdr(tokenA),
      body: JSON.stringify({ isActive: false }),
    });
    const pausedOrderRes = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: hdr(tokenBuyer),
      body: JSON.stringify({
        paymentMethod: 'cod',
        shippingMethod: 'standard',
        shippingName: 'QA Buyer',
        shippingPhone: '+923001234567',
        shippingAddress: 'Clifton Block 5',
        shippingCity: 'Karachi',
        shippingRegion: 'Sindh',
        shippingCountry: 'Pakistan',
        shippingCountryCode: 'PK',
        postalCode: '75500',
      }),
    });
    if (pausedOrderRes.status === 201) {
      const pData = await pausedOrderRes.json().catch(() => ({}));
      if (pData.order?.id) createdOrderIds.push(pData.order.id);
    }
    check(
      'api_mid_checkout_rule_update_blocked',
      pauseRes.ok && pausedOrderRes.status === 400,
      `patch=${pauseRes.status}, order=${pausedOrderRes.status}`,
    );

    // Re-activate rule & add Seller B product => multi-seller mixed cart blocked!
    const resumeRes = await fetch(`${BASE_URL}/api/seller/cod-coverage/${covId}`, {
      method: 'PATCH',
      headers: hdr(tokenA),
      body: JSON.stringify({ isActive: true }),
    });
    if (!resumeRes.ok) throw new Error(`Failed to re-activate rule: ${resumeRes.status}`);
    await db.insert(cartItems).values({
      userId: buyerUser.id,
      productId: prodB.id,
      variantLabel: 'Standard',
      quantity: 1,
    });
    const mixedOrderRes = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: hdr(tokenBuyer),
      body: JSON.stringify({
        paymentMethod: 'cod',
        shippingMethod: 'standard',
        shippingName: 'QA Buyer',
        shippingPhone: '+923001234567',
        shippingAddress: 'Clifton Block 5',
        shippingCity: 'Karachi',
        shippingRegion: 'Sindh',
        shippingCountry: 'Pakistan',
        shippingCountryCode: 'PK',
        postalCode: '75500',
      }),
    });
    const mixedOrderBody = await mixedOrderRes.json();
    check(
      'api_multi_seller_mixed_order_blocked',
      mixedOrderRes.status === 400 && mixedOrderBody.codEligibility?.partialEligible === true,
      `status=${mixedOrderRes.status}, partial=${mixedOrderBody.codEligibility?.partialEligible}`,
    );

    // Remove Seller B item so valid single-seller Karachi COD succeeds & stores snapshot!
    await db.delete(cartItems).where(eq(cartItems.productId, prodB.id));
    const validOrderRes = await fetch(`${BASE_URL}/api/orders`, {
      method: 'POST',
      headers: hdr(tokenBuyer),
      body: JSON.stringify({
        paymentMethod: 'cod',
        shippingMethod: 'standard',
        shippingName: 'QA Buyer',
        shippingPhone: '+923001234567',
        shippingAddress: 'Clifton Block 5',
        shippingCity: 'Karachi',
        shippingRegion: 'Sindh',
        shippingCountry: 'Pakistan',
        shippingCountryCode: 'PK',
        postalCode: '75500',
      }),
    });
    const validOrderData = await validOrderRes.json();
    if (validOrderData.order?.id) createdOrderIds.push(validOrderData.order.id);
    let hasSnapshot = false;
    if (validOrderData.order?.id) {
      const [ordRow] = await db
        .select({ snap: orders.codEligibilitySnapshotJson })
        .from(orders)
        .where(eq(orders.id, validOrderData.order.id))
        .limit(1);
      hasSnapshot = Boolean(ordRow?.snap && ordRow.snap.includes('"allEligible":true'));
    }
    check(
      'api_valid_cod_order_saved_with_snapshot',
      validOrderRes.status === 201 && hasSnapshot,
      `status=${validOrderRes.status}, hasSnapshot=${hasSnapshot}`,
    );
  } finally {
    // Clean up ALL temporary QA records without touching real data
    if (createdUserIds.length > 0) {
      await db.delete(orders).where(inArray(orders.userId, createdUserIds));
    }
    if (createdOrderIds.length > 0) {
      await db.delete(orders).where(inArray(orders.id, createdOrderIds));
    }
    if (createdProductIds.length > 0) {
      await db.delete(products).where(inArray(products.id, createdProductIds));
    }
    if (createdSellerIds.length > 0) {
      await db.delete(sellerCodCoverage).where(inArray(sellerCodCoverage.sellerId, createdSellerIds));
      await db.delete(sellers).where(inArray(sellers.id, createdSellerIds));
    }
    if (createdUserIds.length > 0) {
      await db.delete(users).where(inArray(users.id, createdUserIds));
    }
    await closePool();
  }
}

async function main() {
  await runUnitChecks();
  await runIntegrationChecks();
  console.log(`\nCOD VERIFICATION SUMMARY: ${passed} passed, ${failed} failed.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('verify-cod fatal:', err);
  process.exit(1);
});
