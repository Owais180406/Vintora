import type { CurrencyCode } from '../types.ts';
import { GLOBAL_LANGUAGES } from './i18n.ts';
import { GLOBAL_COUNTRIES, getGlobalCountry } from './globalCountries.ts';

export interface BankEntry {
  code: string;
  name: string;
  rail: string;
  kind?: 'bank' | 'upi' | 'wallet';
  directGatewayIntegrated: boolean;
  note: string;
}

export interface ShippingOption {
  id: 'standard' | 'express';
  label: string;
  etaLabel: string;
  feeCentsUsd: number;
  freeThresholdCentsUsd: number | null;
}

export interface CountryConfig {
  code: string;
  name: string;
  shortName: string;
  defaultCurrency: CurrencyCode;
  locale: string;
  addressRegionLabel: string;
  postalLabel: string;
  postalPlaceholder: string;
  postalPattern: string;
  phonePlaceholder: string;
  codAvailable: boolean;
  codFeeCentsUsd: number;
  codNote: string;
  taxRatePercent: number;
  taxLabel: string;
  deliveryPartnersNote: string;
  crossBorderDutyNote: string;
  isConfiguredMarket?: boolean;
  flag?: string;
  onlineProviders: Array<{
    id: 'stripe_pending' | 'paypal_pending';
    label: string;
    availableLive: boolean;
    note: string;
  }>;
  bankTransferSupported: boolean;
  bankTransferNote: string;
  banks: BankEntry[];
  shippingOptions: ShippingOption[];
}

export const SUPPORTED_CURRENCIES: CurrencyCode[] = [
  'USD',
  'PKR',
  'INR',
  'GBP',
  'EUR',
  'AED',
  'SAR',
  'CAD',
  'AUD',
];

export const LANGUAGES = GLOBAL_LANGUAGES.map((l) => ({
  code: l.code,
  label: `${l.label} (${l.nativeLabel})`,
}));

export const COUNTRY_CONFIGS: Record<string, CountryConfig> = {
  PK: {
    code: 'PK',
    name: 'Pakistan',
    shortName: 'Pakistan',
    defaultCurrency: 'PKR',
    locale: 'en-PK',
    addressRegionLabel: 'Province',
    postalLabel: 'Postal Code',
    postalPlaceholder: '75500',
    postalPattern: '^\\d{5}$',
    phonePlaceholder: '+92 300 1234567',
    codAvailable: true,
    codFeeCentsUsd: 150,
    codNote: 'Cash on Delivery is live across major cities in Pakistan. Exact PKR amount due upon delivery.',
    taxRatePercent: 0,
    taxLabel: 'GST / Import duties calculated by courier on cross-border items if applicable',
    deliveryPartnersNote: 'TCS / Leopards / PostEx integration slot (manual dispatch currently)',
    crossBorderDutyNote: 'International shipments into Pakistan may incur customs duties collected by courier upon arrival.',
    onlineProviders: [
      {
        id: 'stripe_pending',
        label: 'Debit / Credit Card (International Processor)',
        availableLive: false,
        note: 'Requires live merchant API credentials. Saves order as pending without charging.',
      },
    ],
    bankTransferSupported: true,
    bankTransferNote:
      'Pakistan bank & wallet directory. Transfer references remain pending manual verification — never auto-marked paid. Verified merchant IBANs required before live transfers.',
    banks: [
      { code: 'HBL', name: 'Habib Bank Limited (HBL)', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'MEEZAN', name: 'Meezan Bank', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'UBL', name: 'United Bank Limited (UBL)', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'MCB', name: 'MCB Bank', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'ABL', name: 'Allied Bank Limited (ABL)', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'ALFALAH', name: 'Bank Alfalah', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'FAYSAL', name: 'Faysal Bank', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'BAHL', name: 'Bank Al Habib', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'SCB_PK', name: 'Standard Chartered Pakistan', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'ASKARI', name: 'Askari Bank', rail: 'IBFT / Raast', kind: 'bank', directGatewayIntegrated: false, note: 'Manual transfer reference (reconciliation required)' },
      { code: 'EASYPAISA', name: 'Easypaisa Mobile Wallet', rail: 'Wallet (Setup Required)', kind: 'wallet', directGatewayIntegrated: false, note: 'Requires live Easypaisa merchant credentials' },
      { code: 'JAZZCASH', name: 'JazzCash Mobile Wallet', rail: 'Wallet (Setup Required)', kind: 'wallet', directGatewayIntegrated: false, note: 'Requires live JazzCash merchant credentials' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Standard Domestic / Regional Courier', etaLabel: '4–8 business days', feeCentsUsd: 1800, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Express Air Priority', etaLabel: '2–4 business days', feeCentsUsd: 4200, freeThresholdCentsUsd: null },
    ],
  },
  IN: {
    code: 'IN',
    name: 'India',
    shortName: 'India',
    defaultCurrency: 'INR',
    locale: 'en-IN',
    addressRegionLabel: 'State',
    postalLabel: 'PIN Code',
    postalPlaceholder: '400001',
    postalPattern: '^[1-9]\\d{5}$',
    phonePlaceholder: '+91 98765 43210',
    codAvailable: true,
    codFeeCentsUsd: 100,
    codNote: 'Cash on Delivery available on eligible Indian domestic & partner listings where permitted.',
    taxRatePercent: 18.0,
    taxLabel: 'Estimated Indian GST (18% standard reference — category rates vary)',
    deliveryPartnersNote: 'Blue Dart / Delhivery / Shiprocket integration slot',
    crossBorderDutyNote: 'Cross-border imports into India are subject to applicable Indian customs duty and IGST.',
    onlineProviders: [
      {
        id: 'stripe_pending',
        label: 'Cards / Razorpay / Stripe India',
        availableLive: false,
        note: 'Requires live Razorpay or Stripe India merchant API keys. Order records as pending payment.',
      },
    ],
    bankTransferSupported: true,
    bankTransferNote:
      'India UPI & bank directory (IMPS / NEFT / RTGS). Never asks for UPI PIN or netbanking password. Transfers remain pending manual verification until reconciled.',
    banks: [
      { code: 'UPI_DIRECT', name: 'UPI (BHIM / Google Pay / PhonePe)', rail: 'UPI', kind: 'upi', directGatewayIntegrated: false, note: 'Requires live UPI gateway / PSP merchant integration' },
      { code: 'HDFC', name: 'HDFC Bank', rail: 'IMPS / NEFT / UPI', kind: 'bank', directGatewayIntegrated: false, note: 'Manual bank transfer reference (reconciliation required)' },
      { code: 'ICICI', name: 'ICICI Bank', rail: 'IMPS / NEFT / UPI', kind: 'bank', directGatewayIntegrated: false, note: 'Manual bank transfer reference (reconciliation required)' },
      { code: 'SBI', name: 'State Bank of India (SBI)', rail: 'IMPS / NEFT / UPI', kind: 'bank', directGatewayIntegrated: false, note: 'Manual bank transfer reference (reconciliation required)' },
      { code: 'AXIS', name: 'Axis Bank', rail: 'IMPS / NEFT / UPI', kind: 'bank', directGatewayIntegrated: false, note: 'Manual bank transfer reference (reconciliation required)' },
      { code: 'KOTAK', name: 'Kotak Mahindra Bank', rail: 'IMPS / NEFT / UPI', kind: 'bank', directGatewayIntegrated: false, note: 'Manual bank transfer reference (reconciliation required)' },
      { code: 'PNB', name: 'Punjab National Bank (PNB)', rail: 'IMPS / NEFT', kind: 'bank', directGatewayIntegrated: false, note: 'Manual bank transfer reference (reconciliation required)' },
      { code: 'BOB', name: 'Bank of Baroda', rail: 'IMPS / NEFT', kind: 'bank', directGatewayIntegrated: false, note: 'Manual bank transfer reference (reconciliation required)' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Tracked India Standard Courier', etaLabel: '4–7 business days', feeCentsUsd: 1600, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Express Air Priority India', etaLabel: '2–3 business days', feeCentsUsd: 3900, freeThresholdCentsUsd: null },
    ],
  },
  US: {
    code: 'US',
    name: 'United States',
    shortName: 'USA',
    defaultCurrency: 'USD',
    locale: 'en-US',
    addressRegionLabel: 'State',
    postalLabel: 'ZIP Code',
    postalPlaceholder: '10001',
    postalPattern: '^\\d{5}(-\\d{4})?$',
    phonePlaceholder: '+1 (555) 234-5678',
    codAvailable: false,
    codFeeCentsUsd: 0,
    codNote: 'Cash on Delivery is not supported for United States deliveries.',
    taxRatePercent: 7.0,
    taxLabel: 'Estimated US Sales Tax (7.0% reference rule)',
    deliveryPartnersNote: 'UPS / FedEx / USPS integration slot',
    crossBorderDutyNote: 'International shipments above US de minimis threshold may incur import duties.',
    onlineProviders: [
      { id: 'stripe_pending', label: 'Credit / Debit Card (Stripe)', availableLive: false, note: 'Requires live Stripe API key & webhook setup. Order records as pending payment.' },
      { id: 'paypal_pending', label: 'PayPal Checkout', availableLive: false, note: 'Requires live PayPal merchant credentials. Order records as pending payment.' },
    ],
    bankTransferSupported: true,
    bankTransferNote: 'US domestic ACH / Wire transfer directory. Never asks for banking passwords. Orders stay pending until verified merchant reconciliation.',
    banks: [
      { code: 'US_ACH', name: 'ACH Bank Transfer (US Routing)', rail: 'ACH', kind: 'bank', directGatewayIntegrated: false, note: 'Requires verified merchant routing details' },
      { code: 'US_WIRE', name: 'Domestic Wire Transfer', rail: 'Fedwire', kind: 'bank', directGatewayIntegrated: false, note: 'Recommended for high-value orders over $2,000' },
      { code: 'CHASE', name: 'Chase / Major US Bank Transfer', rail: 'ACH / Wire', kind: 'bank', directGatewayIntegrated: false, note: 'Reference recorded as pending verification' },
      { code: 'BOFA', name: 'Bank of America Transfer', rail: 'ACH / Wire', kind: 'bank', directGatewayIntegrated: false, note: 'Reference recorded as pending verification' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Insured Standard Courier', etaLabel: '5–9 business days', feeCentsUsd: 2500, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Express Air Courier', etaLabel: '2–3 business days', feeCentsUsd: 5500, freeThresholdCentsUsd: null },
    ],
  },
  GB: {
    code: 'GB',
    name: 'United Kingdom',
    shortName: 'UK',
    defaultCurrency: 'GBP',
    locale: 'en-GB',
    addressRegionLabel: 'County',
    postalLabel: 'Postcode',
    postalPlaceholder: 'SW1A 1AA',
    postalPattern: '^[A-Za-z0-9 ]{4,10}$',
    phonePlaceholder: '+44 20 7946 0958',
    codAvailable: false,
    codFeeCentsUsd: 0,
    codNote: 'Cash on Delivery is unavailable in the United Kingdom.',
    taxRatePercent: 20.0,
    taxLabel: 'Estimated UK VAT (20% standard reference)',
    deliveryPartnersNote: 'Royal Mail / DPD / DHL UK integration slot',
    crossBorderDutyNote: 'Cross-border orders imported into the UK may be subject to UK VAT and customs clearance.',
    onlineProviders: [
      { id: 'stripe_pending', label: 'Card via Stripe UK', availableLive: false, note: 'Requires live Stripe keys.' },
      { id: 'paypal_pending', label: 'PayPal', availableLive: false, note: 'Requires live PayPal credentials.' },
    ],
    bankTransferSupported: true,
    bankTransferNote: 'UK Faster Payments reference recorded for manual verification.',
    banks: [
      { code: 'UK_FPS', name: 'Faster Payments (Sort Code)', rail: 'FPS', kind: 'bank', directGatewayIntegrated: false, note: 'Pending merchant account configuration' },
      { code: 'BARCLAYS', name: 'Barclays / HSBC / Lloyds Transfer', rail: 'FPS / CHAPS', kind: 'bank', directGatewayIntegrated: false, note: 'Manual reconciliation required' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Tracked Royal Mail / International', etaLabel: '4–7 business days', feeCentsUsd: 2200, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Express Air Courier', etaLabel: '2–3 business days', feeCentsUsd: 4900, freeThresholdCentsUsd: null },
    ],
  },
  AE: {
    code: 'AE',
    name: 'United Arab Emirates',
    shortName: 'UAE',
    defaultCurrency: 'AED',
    locale: 'en-AE',
    addressRegionLabel: 'Emirate',
    postalLabel: 'P.O. Box / Postal',
    postalPlaceholder: '00000',
    postalPattern: '^[A-Za-z0-9 -]{2,12}$',
    phonePlaceholder: '+971 50 123 4567',
    codAvailable: true,
    codFeeCentsUsd: 300,
    codNote: 'Cash on Delivery available across Dubai, Abu Dhabi, and Sharjah.',
    taxRatePercent: 5.0,
    taxLabel: 'Estimated UAE VAT (5%)',
    deliveryPartnersNote: 'Aramex / Quiqup / Fetchr integration slot',
    crossBorderDutyNote: 'International shipments above UAE threshold may incur 5% customs duty + 5% VAT.',
    onlineProviders: [
      { id: 'stripe_pending', label: 'Card via Stripe / Checkout.com UAE', availableLive: false, note: 'Requires live merchant gateway keys.' },
    ],
    bankTransferSupported: true,
    bankTransferNote: 'UAE local bank transfer recorded as pending verification.',
    banks: [
      { code: 'ENBD', name: 'Emirates NBD', rail: 'UAEFTS', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant account' },
      { code: 'ADCB', name: 'Abu Dhabi Commercial Bank (ADCB)', rail: 'UAEFTS', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant account' },
      { code: 'FAB', name: 'First Abu Dhabi Bank (FAB)', rail: 'UAEFTS', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant account' },
      { code: 'MASHREQ', name: 'Mashreq Bank', rail: 'UAEFTS', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant account' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Regional Express Courier', etaLabel: '3–6 business days', feeCentsUsd: 2000, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Priority Air Courier', etaLabel: '2–3 business days', feeCentsUsd: 4500, freeThresholdCentsUsd: null },
    ],
  },
  DE: {
    code: 'DE',
    name: 'European Union (Germany / France / Italy)',
    shortName: 'EU',
    defaultCurrency: 'EUR',
    locale: 'en-IE',
    addressRegionLabel: 'Region / State',
    postalLabel: 'Postal Code',
    postalPlaceholder: '10115',
    postalPattern: '^[A-Za-z0-9 -]{4,10}$',
    phonePlaceholder: '+49 30 123456',
    codAvailable: false,
    codFeeCentsUsd: 0,
    codNote: 'Cash on Delivery is not available for EU shipments.',
    taxRatePercent: 19.0,
    taxLabel: 'Estimated EU VAT (19% standard reference)',
    deliveryPartnersNote: 'DHL Paket / DPD / GLS Europe integration slot',
    crossBorderDutyNote: 'Non-EU imports are subject to EU VAT and customs duty assessment.',
    onlineProviders: [
      { id: 'stripe_pending', label: 'Card via Stripe EU', availableLive: false, note: 'Requires live Stripe keys.' },
      { id: 'paypal_pending', label: 'PayPal', availableLive: false, note: 'Requires live PayPal credentials.' },
    ],
    bankTransferSupported: true,
    bankTransferNote: 'SEPA Credit Transfer reference recorded as pending verification.',
    banks: [
      { code: 'SEPA', name: 'SEPA Bank Transfer (EUR)', rail: 'SEPA', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant IBAN' },
      { code: 'DE_BANK', name: 'Deutsche Bank / BNP Paribas Transfer', rail: 'SEPA Instant', kind: 'bank', directGatewayIntegrated: false, note: 'Manual reconciliation required' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Insured EU Courier', etaLabel: '3–6 business days', feeCentsUsd: 2000, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Express Air Next-Day EU', etaLabel: '1–2 business days', feeCentsUsd: 4500, freeThresholdCentsUsd: null },
    ],
  },
  SA: {
    code: 'SA',
    name: 'Saudi Arabia',
    shortName: 'KSA',
    defaultCurrency: 'SAR',
    locale: 'en-SA',
    addressRegionLabel: 'Province',
    postalLabel: 'Postal Code',
    postalPlaceholder: '11564',
    postalPattern: '^\\d{5}$',
    phonePlaceholder: '+966 50 123 4567',
    codAvailable: true,
    codFeeCentsUsd: 400,
    codNote: 'Cash on Delivery available across Riyadh, Jeddah, and Dammam.',
    taxRatePercent: 15.0,
    taxLabel: 'Estimated KSA VAT (15%)',
    deliveryPartnersNote: 'SMSA / Aramex KSA integration slot',
    crossBorderDutyNote: 'Cross-border imports may incur KSA customs duty and 15% VAT.',
    onlineProviders: [
      { id: 'stripe_pending', label: 'Card / Mada (Provider Setup Required)', availableLive: false, note: 'Requires live gateway keys.' },
    ],
    bankTransferSupported: true,
    bankTransferNote: 'SARIE bank transfer reference recorded pending manual verification.',
    banks: [
      { code: 'ALRAJHI', name: 'Al Rajhi Bank', rail: 'SARIE', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant IBAN' },
      { code: 'SNB', name: 'Saudi National Bank (SNB)', rail: 'SARIE', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant IBAN' },
      { code: 'RIYAD', name: 'Riyad Bank', rail: 'SARIE', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant IBAN' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Regional Tracked Courier', etaLabel: '4–8 business days', feeCentsUsd: 2400, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Priority Air Express', etaLabel: '2–4 business days', feeCentsUsd: 5000, freeThresholdCentsUsd: null },
    ],
  },
  CA: {
    code: 'CA',
    name: 'Canada',
    shortName: 'Canada',
    defaultCurrency: 'CAD',
    locale: 'en-CA',
    addressRegionLabel: 'Province',
    postalLabel: 'Postal Code',
    postalPlaceholder: 'M5V 3L9',
    postalPattern: '^[A-Za-z]\\d[A-Za-z][ -]?\\d[A-Za-z]\\d$',
    phonePlaceholder: '+1 (416) 555-0199',
    codAvailable: false,
    codFeeCentsUsd: 0,
    codNote: 'Cash on Delivery is unavailable in Canada.',
    taxRatePercent: 13.0,
    taxLabel: 'Estimated Canadian HST/GST reference (13%)',
    deliveryPartnersNote: 'Canada Post / Purolator / UPS integration slot',
    crossBorderDutyNote: 'International shipments may be assessed GST/HST and customs duties.',
    onlineProviders: [
      { id: 'stripe_pending', label: 'Card via Stripe', availableLive: false, note: 'Requires live Stripe keys.' },
      { id: 'paypal_pending', label: 'PayPal', availableLive: false, note: 'Requires live PayPal credentials.' },
    ],
    bankTransferSupported: true,
    bankTransferNote: 'Canadian bank wire / EFT reference recorded pending verification.',
    banks: [
      { code: 'CA_EFT', name: 'Interac / EFT Bank Transfer', rail: 'EFT', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant account' },
      { code: 'RBC', name: 'RBC / TD / Scotiabank Transfer', rail: 'Wire / EFT', kind: 'bank', directGatewayIntegrated: false, note: 'Manual reconciliation required' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Tracked International Standard', etaLabel: '5–9 business days', feeCentsUsd: 2500, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Express Air Courier', etaLabel: '2–4 business days', feeCentsUsd: 5200, freeThresholdCentsUsd: null },
    ],
  },
  AU: {
    code: 'AU',
    name: 'Australia',
    shortName: 'Australia',
    defaultCurrency: 'AUD',
    locale: 'en-AU',
    addressRegionLabel: 'State / Territory',
    postalLabel: 'Postcode',
    postalPlaceholder: '2000',
    postalPattern: '^\\d{4}$',
    phonePlaceholder: '+61 2 9374 4000',
    codAvailable: false,
    codFeeCentsUsd: 0,
    codNote: 'Cash on Delivery is unavailable in Australia.',
    taxRatePercent: 10.0,
    taxLabel: 'Estimated Australian GST (10%)',
    deliveryPartnersNote: 'Australia Post / StarTrack integration slot',
    crossBorderDutyNote: 'Low-value imports into Australia may incur 10% GST.',
    onlineProviders: [
      { id: 'stripe_pending', label: 'Card via Stripe', availableLive: false, note: 'Requires live Stripe keys.' },
      { id: 'paypal_pending', label: 'PayPal', availableLive: false, note: 'Requires live PayPal credentials.' },
    ],
    bankTransferSupported: true,
    bankTransferNote: 'Australian PayID / Bank transfer recorded pending verification.',
    banks: [
      { code: 'AU_PAYID', name: 'PayID / NPP Bank Transfer', rail: 'NPP', kind: 'bank', directGatewayIntegrated: false, note: 'Pending verified merchant account' },
      { code: 'CBA', name: 'CommBank / ANZ / Westpac Transfer', rail: 'BSB / Wire', kind: 'bank', directGatewayIntegrated: false, note: 'Manual reconciliation required' },
    ],
    shippingOptions: [
      { id: 'standard', label: 'Tracked Air International', etaLabel: '6–10 business days', feeCentsUsd: 2800, freeThresholdCentsUsd: 50000 },
      { id: 'express', label: 'Express Air Priority', etaLabel: '3–5 business days', feeCentsUsd: 5800, freeThresholdCentsUsd: null },
    ],
  },
};

export const COUNTRY_LIST = Object.values(COUNTRY_CONFIGS);

export function getCountryConfig(code?: string | null): CountryConfig {
  const key = (code || 'US').trim().toUpperCase();
  const configured = COUNTRY_CONFIGS[key];
  const global = getGlobalCountry(key);
  if (configured) {
    return {
      ...configured,
      flag: global.flag,
      isConfiguredMarket: true,
    };
  }
  // Worldwide dynamic configuration for any ISO 3166-1 country/territory
  return {
    code: global.code,
    name: global.name,
    shortName: global.name,
    defaultCurrency: global.currencyCode,
    locale: 'en-US',
    addressRegionLabel: 'State / Province / Region',
    postalLabel: 'Postal / ZIP Code',
    postalPlaceholder: '00000',
    postalPattern: '^.{2,16}$',
    phonePlaceholder: global.callingCode ? `${global.callingCode} 555 0100` : '+00 555 0100',
    codAvailable: false,
    codFeeCentsUsd: 0,
    codNote: `Cash on Delivery is not yet enabled for ${global.name}. Cross-border orders require advance payment once merchant gateways are live.`,
    taxRatePercent: 0,
    taxLabel: `Estimated import duties & VAT in ${global.name} assessed by carrier at customs`,
    deliveryPartnersNote: 'DHL Express / FedEx International / Aramex cross-border slot',
    crossBorderDutyNote: `Shipments to ${global.name} are fulfilled internationally; local customs duties and import taxes may apply upon arrival.`,
    isConfiguredMarket: false,
    flag: global.flag,
    onlineProviders: [
      {
        id: 'stripe_pending',
        label: 'International Card Payment (Setup Required)',
        availableLive: false,
        note: 'Requires live merchant API credentials. Saves order as pending without charging.',
      },
    ],
    bankTransferSupported: true,
    bankTransferNote: `International wire / SWIFT transfer reference for ${global.name}. Orders remain pending manual verification until reconciled.`,
    banks: [
      {
        code: 'INTL_SWIFT',
        name: 'International Wire Transfer (SWIFT)',
        rail: 'SWIFT',
        kind: 'bank',
        directGatewayIntegrated: false,
        note: 'Requires verified merchant beneficiary IBAN / SWIFT details',
      },
    ],
    shippingOptions: [
      { id: 'standard', label: 'International Tracked Courier', etaLabel: '7–14 business days', feeCentsUsd: 2600, freeThresholdCentsUsd: 75000 },
      { id: 'express', label: 'Express International Air', etaLabel: '3–6 business days', feeCentsUsd: 5900, freeThresholdCentsUsd: null },
    ],
  };
}

export { GLOBAL_COUNTRIES };

export function getPaymentRecommendation(
  countryCode: string,
  orderTotalCentsUsd: number,
): { method: 'cod' | 'bank_transfer' | 'stripe_pending'; reason: string } {
  const cfg = getCountryConfig(countryCode);
  if (cfg.codAvailable && orderTotalCentsUsd <= 150000) {
    return {
      method: 'cod',
      reason: `Cash on Delivery is live today in ${cfg.name} and recommended for orders under $1,500 because no external payment gateway keys are required.`,
    };
  }
  if (cfg.bankTransferSupported && orderTotalCentsUsd > 150000) {
    return {
      method: 'bank_transfer',
      reason: `For higher-value orders shipped to ${cfg.name}, a verified ${cfg.name} bank transfer is recommended once merchant settlement details are active.`,
    };
  }
  return {
    method: 'stripe_pending',
    reason: `Online card payment is the standard checkout method in ${cfg.name}. Connect live payment gateway credentials to enable instant settlement.`,
  };
}
