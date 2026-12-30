import { getGlobalCountry } from './globalCountries.ts';
import { getCryptoEligibilityForCountry } from './cryptoRegistry.ts';
import {
  getBankInstitutionByCode,
  getInstitutionsForCountry,
  type BankInstitutionRecord,
} from './bankLogoRegistry.ts';

export type PaymentEntityType =
  | 'traditional_bank'
  | 'digital_bank'
  | 'mobile_wallet'
  | 'google_pay'
  | 'apple_pay'
  | 'instant_payment'
  | 'card_network'
  | 'payment_processor'
  | 'cryptocurrency'
  | 'international_payment'
  | 'bank_transfer'
  | 'cod';

export type PaymentFilterCategory =
  | 'all'
  | 'banks'
  | 'digital_banks'
  | 'wallets'
  | 'google_pay'
  | 'apple_pay'
  | 'cards'
  | 'bank_transfers'
  | 'crypto'
  | 'international'
  | 'cod'
  | 'instant';

export type PaymentAvailabilityStatus =
  | 'live'
  | 'directory_manual'
  | 'requires_credentials'
  | 'requires_merchant_approval'
  | 'not_for_marketplace'
  | 'restricted_jurisdiction';

export type CheckoutMethodId =
  | 'cod'
  | 'bank_transfer'
  | 'stripe_pending'
  | 'paypal_pending'
  | 'google_pay'
  | 'apple_pay'
  | 'crypto';

export interface PaymentProviderRecord {
  id: string;
  code: string;
  countryCode: string;
  name: string;
  entityType: PaymentEntityType;
  category: Exclude<PaymentFilterCategory, 'all'>;
  rail: string;
  currencies: string[];
  status: PaymentAvailabilityStatus;
  feeSummary: string;
  processingTime: string;
  note: string;
  requiresEnvKey?: string;
  checkoutMethodId?: CheckoutMethodId;
  bankCode?: string;
  institutionId?: string;
  deviceRequirement?: 'any' | 'google_pay_browser' | 'apple_pay_safari_ios';
}

export interface ProviderRuntimeFlags {
  stripeConfigured?: boolean;
  stripeWebhookConfigured?: boolean;
  paypalConfigured?: boolean;
  razorpayConfigured?: boolean;
  easypaisaConfigured?: boolean;
  jazzcashConfigured?: boolean;
  checkoutComConfigured?: boolean;
  adyenConfigured?: boolean;
  googlePayConfigured?: boolean;
  applePayConfigured?: boolean;
  applePayDomainVerified?: boolean;
  coinbaseCommerceConfigured?: boolean;
  nowpaymentsConfigured?: boolean;
  bitpayConfigured?: boolean;
  cryptoProviderConfigured?: boolean;
}

export const PAYMENT_ENTITY_LABELS: Record<PaymentEntityType, string> = {
  traditional_bank: 'Traditional Bank',
  digital_bank: 'Digital Bank / Neobank',
  mobile_wallet: 'Mobile Wallet',
  google_pay: 'Express Wallet — Google Pay',
  apple_pay: 'Express Wallet — Apple Pay',
  instant_payment: 'Instant Payment System',
  card_network: 'Card / Debit Network',
  payment_processor: 'Payment Processor',
  cryptocurrency: 'Non-Custodial Cryptocurrency',
  international_payment: 'International Payment',
  bank_transfer: 'Bank Transfer',
  cod: 'Cash on Delivery',
};

export const PAYMENT_STATUS_META: Record<
  PaymentAvailabilityStatus,
  { label: string; tone: 'live' | 'manual' | 'pending' | 'restricted' }
> = {
  live: { label: 'Live', tone: 'live' },
  directory_manual: { label: 'Manual Transfer (Pending IBAN)', tone: 'manual' },
  requires_credentials: { label: 'Credentials Required', tone: 'pending' },
  requires_merchant_approval: { label: 'Merchant Approval Required', tone: 'pending' },
  not_for_marketplace: { label: 'Eligible Merchant Arrangement Req.', tone: 'restricted' },
  restricted_jurisdiction: { label: 'Restricted / Unavailable', tone: 'restricted' },
};

export const PAYMENT_FILTER_TABS: Array<{ id: PaymentFilterCategory; label: string }> = [
  { id: 'all', label: 'All Methods' },
  { id: 'banks', label: 'Traditional Banks' },
  { id: 'digital_banks', label: 'Digital Banks' },
  { id: 'wallets', label: 'Mobile Wallets' },
  { id: 'google_pay', label: 'Google Pay' },
  { id: 'apple_pay', label: 'Apple Pay' },
  { id: 'cards', label: 'Debit & Credit Cards' },
  { id: 'bank_transfers', label: 'Bank Transfers' },
  { id: 'crypto', label: 'Cryptocurrency' },
  { id: 'international', label: 'International Payment Services' },
  { id: 'cod', label: 'Cash on Delivery' },
  { id: 'instant', label: 'Instant Rails' },
];

const REGISTRY_BUILDERS: Record<string, () => PaymentProviderRecord[]> = {
  PK: () => [
    {
      id: 'pk-cod', code: 'COD', countryCode: 'PK', name: 'Cash on Delivery (PKR)',
      entityType: 'cod', category: 'cod', rail: 'Courier Collection',
      currencies: ['PKR', 'USD'], status: 'live', feeSummary: '$1.50 USD equiv. handling fee',
      processingTime: 'Collected at delivery', checkoutMethodId: 'cod',
      note: 'Active across major Pakistani cities. Exact PKR amount due upon arrival.',
    },
    ...([
      ['HBL', 'Habib Bank Limited (HBL)'],
      ['MEEZAN', 'Meezan Bank'],
      ['UBL', 'United Bank Limited (UBL)'],
      ['MCB', 'MCB Bank'],
      ['ABL', 'Allied Bank Limited (ABL)'],
      ['ALFALAH', 'Bank Alfalah'],
      ['FAYSAL', 'Faysal Bank'],
      ['BAHL', 'Bank Al Habib'],
      ['SCB_PK', 'Standard Chartered Pakistan'],
      ['ASKARI', 'Askari Bank'],
      ['NBP', 'National Bank of Pakistan (NBP)'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `pk-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'PK', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'IBFT / 1LINK',
      currencies: ['PKR'], status: 'directory_manual', feeSummary: 'Sender bank transfer fee may apply',
      processingTime: 'Manual reconciliation (1–2 business days)', checkoutMethodId: 'bank_transfer',
      note: 'Traditional commercial bank. Official VINTORA merchant IBAN is required before live transfers; references stay pending verification.',
    })),
    {
      id: 'pk-sadapay', code: 'SADAPAY', countryCode: 'PK', name: 'SadaPay',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'Wallet / Mastercard Debit',
      currencies: ['PKR', 'USD'], status: 'requires_merchant_approval', feeSummary: 'Provider merchant fee TBD',
      processingTime: 'Instant once onboarded',
      note: 'Digital banking / EMI wallet in Pakistan. Requires approved business merchant API before checkout activation.',
    },
    {
      id: 'pk-nayapay', code: 'NAYAPAY', countryCode: 'PK', name: 'NayaPay',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'Wallet / Visa Debit',
      currencies: ['PKR', 'USD'], status: 'requires_merchant_approval', feeSummary: 'Provider merchant fee TBD',
      processingTime: 'Instant once onboarded',
      note: 'Digital banking / EMI platform in Pakistan. Requires business merchant integration (NayaPay Arc) before activation.',
    },
    {
      id: 'pk-easypaisa', code: 'EASYPAISA', countryCode: 'PK', name: 'Easypaisa',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Easypaisa Merchant API',
      currencies: ['PKR'], status: 'requires_credentials', requiresEnvKey: 'EASYPAISA_STORE_ID',
      feeSummary: 'Standard merchant MDR', processingTime: 'Instant once integrated',
      note: 'Mobile wallet (not a commercial bank). Requires live Easypaisa merchant credentials and webhook verification.',
    },
    {
      id: 'pk-jazzcash', code: 'JAZZCASH', countryCode: 'PK', name: 'JazzCash',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'JazzCash Merchant API',
      currencies: ['PKR'], status: 'requires_credentials', requiresEnvKey: 'JAZZCASH_MERCHANT_ID',
      feeSummary: 'Standard merchant MDR', processingTime: 'Instant once integrated',
      note: 'Mobile wallet (not a commercial bank). Requires live JazzCash merchant credentials and signed callbacks.',
    },
    {
      id: 'pk-raast', code: 'RAAST', countryCode: 'PK', name: 'Raast Instant Payment',
      entityType: 'instant_payment', category: 'instant', rail: 'State Bank of Pakistan — Raast P2M',
      currencies: ['PKR'], status: 'requires_merchant_approval', feeSummary: 'Per SBP / acquiring bank schedule',
      processingTime: 'Near-instant once approved',
      note: 'National instant payment system. Requires approved Raast merchant (P2M) onboarding through an acquiring bank.',
    },
    {
      id: 'pk-cards', code: 'CARDS_INTL', countryCode: 'PK', name: 'Debit / Credit & Prepaid Cards',
      entityType: 'card_network', category: 'cards', rail: 'Visa / Mastercard / PayPak',
      currencies: ['USD', 'PKR'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Acquiring / FX fees disclosed before charge', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending',
      note: 'Processed strictly through tokenized hosted checkout — VINTORA never stores raw card numbers or CVV.',
    },
  ],

  IN: () => [
    {
      id: 'in-cod', code: 'COD', countryCode: 'IN', name: 'Cash on Delivery (INR)',
      entityType: 'cod', category: 'cod', rail: 'Courier Collection',
      currencies: ['INR', 'USD'], status: 'live', feeSummary: '$1.00 USD equiv. handling fee',
      processingTime: 'Collected at delivery', checkoutMethodId: 'cod',
      note: 'Available on eligible Indian domestic and partner orders.',
    },
    {
      id: 'in-upi', code: 'UPI', countryCode: 'IN', name: 'UPI (Unified Payments Interface)',
      entityType: 'instant_payment', category: 'instant', rail: 'NPCI UPI Merchant',
      currencies: ['INR'], status: 'requires_merchant_approval', requiresEnvKey: 'RAZORPAY_KEY_ID',
      feeSummary: 'Per PSP / RBI rules', processingTime: 'Instant once PSP is live',
      note: 'Instant bank-to-bank payment network. Requires Indian PSP merchant approval (e.g., Razorpay / Stripe India). Never asks for UPI PIN.',
    },
    ...([
      ['PHONEPE', 'PhonePe'],
      ['GPAY_IN', 'Google Pay (India)'],
      ['PAYTM', 'Paytm'],
      ['BHIM', 'BHIM'],
      ['AMAZON_PAY', 'Amazon Pay'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `in-wallet-${code.toLowerCase()}`, code, countryCode: 'IN', name,
      entityType: 'mobile_wallet', category: 'wallets', rail: 'UPI / PSP Checkout',
      currencies: ['INR'], status: 'requires_credentials', requiresEnvKey: 'RAZORPAY_KEY_ID',
      feeSummary: 'PSP merchant fee TBD', processingTime: 'Instant once integrated',
      note: 'Payment app / wallet — not a commercial bank. Activated via certified Indian payment processor credentials.',
    })),
    ...([
      ['HDFC', 'HDFC Bank'],
      ['ICICI', 'ICICI Bank'],
      ['SBI', 'State Bank of India (SBI)'],
      ['AXIS', 'Axis Bank'],
      ['KOTAK', 'Kotak Mahindra Bank'],
      ['PNB', 'Punjab National Bank (PNB)'],
      ['BOB', 'Bank of Baroda'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `in-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'IN', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'IMPS / NEFT / RTGS',
      currencies: ['INR'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation (1–2 business days)', checkoutMethodId: 'bank_transfer',
      note: 'Traditional commercial bank. Never asks for netbanking passwords. Transfer stays pending until verified.',
    })),
    {
      id: 'in-cards', code: 'CARDS_IN', countryCode: 'IN', name: 'RuPay / Visa / Mastercard Cards',
      entityType: 'card_network', category: 'cards', rail: 'Razorpay / Stripe India',
      currencies: ['INR', 'USD'], status: 'requires_credentials', requiresEnvKey: 'RAZORPAY_KEY_ID',
      feeSummary: 'Standard acquiring fee', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending',
      note: 'Tokenized checkout with 3DS/AFA compliance required before accepting live Indian cards.',
    },
  ],

  US: () => [
    ...([
      ['CHASE', 'Chase Bank'],
      ['BOFA', 'Bank of America'],
      ['WELLSFARGO', 'Wells Fargo'],
      ['CITI', 'Citibank'],
      ['CAPITALONE', 'Capital One'],
      ['GOLDMAN', 'Goldman Sachs / Marcus'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `us-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'US', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'ACH / Wire',
      currencies: ['USD'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation (1–3 business days)', checkoutMethodId: 'bank_transfer',
      note: 'US commercial bank. Never asks for online banking passwords. Transfer reference remains pending until verified.',
    })),
    {
      id: 'us-ach', code: 'US_ACH', bankCode: 'US_ACH', countryCode: 'US', name: 'ACH Bank Transfer',
      entityType: 'bank_transfer', category: 'banks', rail: 'NACHA ACH',
      currencies: ['USD'], status: 'directory_manual', feeSummary: 'Low/zero domestic fee once active',
      processingTime: '2–5 business days settlement', checkoutMethodId: 'bank_transfer',
      note: 'Requires verified US merchant routing & account details (never invented).',
    },
    {
      id: 'us-wire', code: 'US_WIRE', bankCode: 'US_WIRE', countryCode: 'US', name: 'Domestic Wire Transfer (Fedwire)',
      entityType: 'traditional_bank', category: 'banks', rail: 'Fedwire',
      currencies: ['USD'], status: 'directory_manual', feeSummary: 'Sender bank wire fee applies',
      processingTime: 'Same-day / 1 business day reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Recommended for high-value orders over $2,000 once merchant account is verified.',
    },
    {
      id: 'us-chime', code: 'CHIME', countryCode: 'US', name: 'Chime (Digital Banking)',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'ACH / Visa Debit',
      currencies: ['USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard card / ACH fee', processingTime: 'Per underlying rail',
      note: 'Financial technology company providing digital banking via partner banks. Accepted via Visa debit or ACH once live.',
    },
    {
      id: 'us-zelle', code: 'ZELLE', countryCode: 'US', name: 'Zelle (Merchant Eligibility Req.)',
      entityType: 'instant_payment', category: 'instant', rail: 'Early Warning Network',
      currencies: ['USD'], status: 'not_for_marketplace', feeSummary: 'N/A — P2P network restrictions',
      processingTime: 'Unavailable for automated marketplace checkout',
      note: 'Zelle is primarily a person-to-person network and does not automatically support multi-vendor marketplace merchant checkout without approved bank arrangements.',
    },
    {
      id: 'us-venmo', code: 'VENMO_BIZ', countryCode: 'US', name: 'Venmo Business Payments',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'PayPal Commerce Platform',
      currencies: ['USD'], status: 'requires_merchant_approval', requiresEnvKey: 'PAYPAL_CLIENT_ID',
      feeSummary: 'Standard merchant fee', processingTime: 'Instant once approved',
      note: 'Only Business / PayPal-integrated Venmo checkout is permitted for commerce (never personal P2P handles).',
    },
    {
      id: 'us-cashapp', code: 'CASHAPP_BIZ', countryCode: 'US', name: 'Cash App Pay (Business)',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Block / Stripe Cash App Pay',
      currencies: ['USD'], status: 'requires_merchant_approval', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor fee', processingTime: 'Instant once approved',
      note: 'Requires eligible Business merchant API integration — personal $cashtags are not used for marketplace orders.',
    },
    {
      id: 'us-apple-pay', code: 'APPLE_PAY_US', countryCode: 'US', name: 'Apple Pay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Tokenized Card Wallet',
      currencies: ['USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Same as underlying card', processingTime: 'Instant once domain-verified',
      note: 'Requires Apple merchant domain verification + live Stripe / PSP credentials.',
    },
    {
      id: 'us-google-pay', code: 'GOOGLE_PAY_US', countryCode: 'US', name: 'Google Pay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Tokenized Card Wallet',
      currencies: ['USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Same as underlying card', processingTime: 'Instant once PSP is live',
      note: 'Express wallet powered by tokenized debit/credit cards via certified PSP.',
    },
    {
      id: 'us-paypal', code: 'PAYPAL', countryCode: 'US', name: 'PayPal Checkout',
      entityType: 'international_payment', category: 'international', rail: 'PayPal API',
      currencies: ['USD', 'EUR', 'GBP', 'CAD', 'AUD'], status: 'requires_credentials',
      requiresEnvKey: 'PAYPAL_CLIENT_ID', feeSummary: 'Standard PayPal merchant rate',
      processingTime: 'Instant with webhook verification', checkoutMethodId: 'paypal_pending',
      note: 'Global payment processor — not a commercial bank. Server-side capture verification required.',
    },
    {
      id: 'us-cards', code: 'STRIPE_CARDS_US', countryCode: 'US', name: 'Debit, Credit & Prepaid Cards (Stripe)',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / Amex / Discover',
      currencies: ['USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor rate', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending',
      note: 'PCI-DSS hosted checkout / tokenization only — VINTORA never touches raw card numbers or CVVs.',
    },
  ],

  GB: () => [
    ...([
      ['MONZO', 'Monzo'],
      ['STARLING', 'Starling Bank'],
      ['REVOLUT', 'Revolut'],
      ['WISE', 'Wise (Multi-Currency)'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `gb-dig-${code.toLowerCase()}`, code, countryCode: 'GB', name,
      entityType: code === 'WISE' ? 'international_payment' : 'digital_bank',
      category: code === 'WISE' ? 'international' : 'digital_banks',
      rail: 'FPS / Open Banking / Debit Card',
      currencies: code === 'WISE' ? ['GBP', 'EUR', 'USD'] : ['GBP'],
      status: 'requires_merchant_approval',
      feeSummary: 'No surcharge; provider FX rules apply',
      processingTime: 'Instant once Open Banking / card PSP is live',
      note: code === 'REVOLUT'
        ? 'Digital financial institution. Supported via card or Open Banking once merchant PSP is active.'
        : code === 'WISE'
          ? 'Cross-border multi-currency account provider (EMI, not a UK retail bank).'
          : 'Licensed UK digital bank. Accepted via Open Banking PIS or debit card once configured.',
    })),
    ...([
      ['BARCLAYS', 'Barclays'],
      ['HSBC_UK', 'HSBC UK'],
      ['LLOYDS', 'Lloyds Bank'],
      ['NATWEST', 'NatWest'],
      ['NATIONWIDE', 'Nationwide Building Society'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `gb-bank-${code.toLowerCase()}`, code, bankCode: code,
      countryCode: 'GB', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'Faster Payments / CHAPS',
      currencies: ['GBP'], status: 'directory_manual', feeSummary: 'Free domestic Faster Payment',
      processingTime: 'Manual reconciliation until merchant account active', checkoutMethodId: 'bank_transfer',
      note: 'Traditional UK bank / building society. Never asks for online banking credentials.',
    })),
    {
      id: 'gb-fps', code: 'UK_FPS', bankCode: 'UK_FPS', countryCode: 'GB', name: 'Faster Payments (FPS)',
      entityType: 'instant_payment', category: 'instant', rail: 'Pay.UK Faster Payments',
      currencies: ['GBP'], status: 'directory_manual', feeSummary: 'Zero domestic sender fee',
      processingTime: 'Near-instant bank rail; manual reconciliation currently', checkoutMethodId: 'bank_transfer',
      note: 'Real-time UK bank transfer rail awaiting verified business Sort Code & Account Number.',
    },
    {
      id: 'gb-open-banking', code: 'UK_OB_PIS', countryCode: 'GB', name: 'Open Banking Payment Initiation',
      entityType: 'instant_payment', category: 'instant', rail: 'UK Open Banking (PIS)',
      currencies: ['GBP'], status: 'requires_merchant_approval',
      feeSummary: 'Lower than card processing', processingTime: 'Instant once regulated PIS partner connected',
      note: 'Requires FCA-regulated Payment Initiation Service provider onboarding.',
    },
    {
      id: 'gb-apple-pay', code: 'APPLE_PAY_GB', countryCode: 'GB', name: 'Apple Pay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Tokenized Card Wallet',
      currencies: ['GBP'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Same as card rate', processingTime: 'Instant once verified',
      note: 'Requires live Stripe UK / acquiring keys and domain verification.',
    },
    {
      id: 'gb-google-pay', code: 'GOOGLE_PAY_GB', countryCode: 'GB', name: 'Google Pay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Tokenized Card Wallet',
      currencies: ['GBP'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Same as card rate', processingTime: 'Instant once verified',
      note: 'Requires live Stripe UK / acquiring keys.',
    },
    {
      id: 'gb-cards', code: 'STRIPE_CARDS_GB', countryCode: 'GB', name: 'Debit & Credit Cards (Stripe UK)',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / Amex',
      currencies: ['GBP', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard UK merchant fee', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending',
      note: 'Tokenized SCA/3DS2 card checkout — no raw PAN or CVV stored.',
    },
  ],

  AE: () => [
    {
      id: 'ae-cod', code: 'COD', countryCode: 'AE', name: 'Cash on Delivery (AED)',
      entityType: 'cod', category: 'cod', rail: 'Courier Collection',
      currencies: ['AED', 'USD'], status: 'live', feeSummary: '$3.00 USD equiv. handling fee',
      processingTime: 'Collected at delivery', checkoutMethodId: 'cod',
      note: 'Available across Dubai, Abu Dhabi, and Sharjah.',
    },
    ...([
      ['ENBD', 'Emirates NBD'],
      ['ADCB', 'Abu Dhabi Commercial Bank (ADCB)'],
      ['FAB', 'First Abu Dhabi Bank (FAB)'],
      ['MASHREQ', 'Mashreq Bank'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `ae-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'AE', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'UAEFTS / IBAN',
      currencies: ['AED'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation (1–2 business days)', checkoutMethodId: 'bank_transfer',
      note: 'Traditional UAE bank. Pending verified corporate UAE IBAN before live settlement.',
    })),
    {
      id: 'ae-wio', code: 'WIO', countryCode: 'AE', name: 'Wio Bank',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'UAEFTS / Card',
      currencies: ['AED', 'USD'], status: 'requires_merchant_approval', feeSummary: 'TBD by acquiring partner',
      processingTime: 'Instant via card or bank transfer once live',
      note: 'UAE digital bank. Requires approved corporate settlement integration.',
    },
    {
      id: 'ae-zand', code: 'ZAND', countryCode: 'AE', name: 'Zand Bank',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'UAEFTS / API',
      currencies: ['AED'], status: 'requires_merchant_approval', feeSummary: 'TBD by acquiring partner',
      processingTime: '1 business day once onboarded',
      note: 'UAE AI-powered digital bank. Corporate onboarding required before live use.',
    },
    {
      id: 'ae-eand', code: 'EAND_MONEY', countryCode: 'AE', name: 'e& money',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'UAE Wallet API',
      currencies: ['AED'], status: 'requires_merchant_approval', feeSummary: 'Standard wallet MDR',
      processingTime: 'Instant once onboarded',
      note: 'Digital financial super-app wallet (not a traditional bank). Requires merchant approval.',
    },
    {
      id: 'ae-careem', code: 'CAREEM_PAY', countryCode: 'AE', name: 'Careem Pay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Careem Pay Merchant',
      currencies: ['AED'], status: 'requires_merchant_approval', feeSummary: 'Standard merchant fee',
      processingTime: 'Instant once approved',
      note: 'Regional payment wallet. Requires Careem Pay merchant partnership before activation.',
    },
    {
      id: 'ae-cards', code: 'CARDS_AE', countryCode: 'AE', name: 'Cards via Stripe / Checkout.com UAE',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / Apple Pay',
      currencies: ['AED', 'USD'], status: 'requires_credentials', requiresEnvKey: 'CHECKOUT_SECRET_KEY',
      feeSummary: 'Standard UAE acquiring fee', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending',
      note: 'Tokenized PCI-compliant card processing — requires live UAE gateway keys.',
    },
  ],

  SA: () => [
    {
      id: 'sa-cod', code: 'COD', countryCode: 'SA', name: 'Cash on Delivery (SAR)',
      entityType: 'cod', category: 'cod', rail: 'Courier Collection',
      currencies: ['SAR', 'USD'], status: 'live', feeSummary: '$4.00 USD equiv. handling fee',
      processingTime: 'Collected at delivery', checkoutMethodId: 'cod',
      note: 'Available across Riyadh, Jeddah, and Dammam.',
    },
    ...([
      ['ALRAJHI', 'Al Rajhi Bank'],
      ['SNB', 'Saudi National Bank (SNB)'],
      ['RIYAD', 'Riyad Bank'],
      ['ALINMA', 'Alinma Bank'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `sa-bank-${code.toLowerCase()}`, code, bankCode: code,
      countryCode: 'SA', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'SARIE / IBAN',
      currencies: ['SAR'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation (1–2 business days)', checkoutMethodId: 'bank_transfer',
      note: 'Saudi commercial bank. Official KSA merchant IBAN required prior to live transfers.',
    })),
    {
      id: 'sa-stc-bank', code: 'STC_BANK', countryCode: 'SA', name: 'STC Bank',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'SARIE / Digital Banking',
      currencies: ['SAR'], status: 'requires_merchant_approval', feeSummary: 'Per merchant agreement',
      processingTime: 'Subject to merchant capabilities',
      note: 'Saudi digital bank — merchant checkout subject to acquiring bank approval.',
    },
    {
      id: 'sa-stc-pay', code: 'STC_PAY', countryCode: 'SA', name: 'STC Pay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'STC Pay Merchant API',
      currencies: ['SAR'], status: 'requires_merchant_approval', feeSummary: 'Standard KSA wallet MDR',
      processingTime: 'Instant once onboarded',
      note: 'Digital wallet (distinct from commercial banks). Requires SAMA-compliant gateway integration.',
    },
    {
      id: 'sa-mada', code: 'MADA', countryCode: 'SA', name: 'mada (Saudi Payments)',
      entityType: 'card_network', category: 'cards', rail: 'Saudi Payments mada',
      currencies: ['SAR'], status: 'requires_merchant_approval', feeSummary: 'Per Saudi Payments schedule',
      processingTime: 'Instant once KSA acquirer connected',
      checkoutMethodId: 'stripe_pending',
      note: 'National debit card network in Saudi Arabia. Requires local acquiring merchant approval.',
    },
    {
      id: 'sa-apple-pay', code: 'APPLE_PAY_SA', countryCode: 'SA', name: 'Apple Pay (KSA)',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'mada / Visa / Mastercard',
      currencies: ['SAR'], status: 'requires_credentials', requiresEnvKey: 'CHECKOUT_SECRET_KEY',
      feeSummary: 'Same as underlying card', processingTime: 'Instant once verified',
      note: 'Supported once KSA acquiring gateway and Apple merchant ID are active.',
    },
  ],

  CA: () => [
    {
      id: 'ca-interac', code: 'INTERAC', bankCode: 'INTERAC', countryCode: 'CA', name: 'Interac e-Transfer / Online',
      entityType: 'instant_payment', category: 'instant', rail: 'Interac Network',
      currencies: ['CAD'], status: 'requires_merchant_approval', feeSummary: 'Per acquiring partner',
      processingTime: 'Instant once approved', checkoutMethodId: 'bank_transfer',
      note: 'Requires approved Canadian Interac merchant integration (not personal email transfers).',
    },
    ...([
      ['RBC', 'Royal Bank of Canada (RBC)'],
      ['TD', 'TD Canada Trust'],
      ['SCOTIABANK', 'Scotiabank'],
      ['BMO', 'Bank of Montreal (BMO)'],
      ['CIBC', 'CIBC'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `ca-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'CA', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'Canadian EFT / Wire',
      currencies: ['CAD'], status: 'directory_manual', feeSummary: 'Bank fee may apply',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified Canadian corporate settlement account.',
    })),
    {
      id: 'ca-cards', code: 'STRIPE_CA', countryCode: 'CA', name: 'Cards via Stripe Canada',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / Amex',
      currencies: ['CAD', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor fee', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending', note: 'Tokenized PCI-compliant card processing.',
    },
    {
      id: 'ca-paypal', code: 'PAYPAL_CA', countryCode: 'CA', name: 'PayPal',
      entityType: 'international_payment', category: 'international', rail: 'PayPal API',
      currencies: ['CAD', 'USD'], status: 'requires_credentials', requiresEnvKey: 'PAYPAL_CLIENT_ID',
      feeSummary: 'Standard PayPal fee', processingTime: 'Instant once live',
      checkoutMethodId: 'paypal_pending', note: 'Requires live PayPal merchant credentials.',
    },
  ],

  AU: () => [
    {
      id: 'au-payid', code: 'AU_PAYID', bankCode: 'AU_PAYID', countryCode: 'AU', name: 'PayID / NPP Instant Bank Payment',
      entityType: 'instant_payment', category: 'instant', rail: 'New Payments Platform (NPP)',
      currencies: ['AUD'], status: 'requires_merchant_approval', feeSummary: 'Low domestic rail fee',
      processingTime: 'Near-instant once connected', checkoutMethodId: 'bank_transfer',
      note: 'Requires Australian PayID / PayTo merchant bank agreement.',
    },
    ...([
      ['CBA', 'Commonwealth Bank (CommBank)'],
      ['ANZ', 'ANZ Bank'],
      ['WESTPAC', 'Westpac'],
      ['NAB', 'National Australia Bank (NAB)'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `au-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'AU', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'BSB / NPP',
      currencies: ['AUD'], status: 'directory_manual', feeSummary: 'Sender fee may apply',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified Australian corporate BSB/Account.',
    })),
    {
      id: 'au-cards', code: 'STRIPE_AU', countryCode: 'AU', name: 'Cards via Stripe Australia',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / eftpos',
      currencies: ['AUD', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor fee', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending', note: 'Tokenized PCI-compliant checkout.',
    },
  ],

  DE: () => [
    ...([
      ['DEUTSCHE_BANK', 'Deutsche Bank'],
      ['COMMERZBANK', 'Commerzbank'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `de-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'DE', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'SEPA / SEPA Instant',
      currencies: ['EUR'], status: 'directory_manual', feeSummary: 'Standard EU bank fee',
      processingTime: '1–2 business days (manual reconciliation)', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified German / EU corporate IBAN before live settlement.',
    })),
    {
      id: 'de-n26', code: 'N26', bankCode: 'N26', countryCode: 'DE', name: 'N26',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'SEPA / Debit Card',
      currencies: ['EUR'], status: 'requires_merchant_approval', feeSummary: 'Per acquiring partner',
      processingTime: 'Instant once Open Banking / card PSP is live',
      note: 'Licensed German digital bank.',
    },
    ...buildEuroProviders('DE', 'SEPA Instant'),
  ],

  FR: () => [
    ...([
      ['BNP_PARIBAS', 'BNP Paribas'],
      ['CREDIT_AGRICOLE', 'Crédit Agricole'],
      ['SOCGEN', 'Société Générale'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `fr-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'FR', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'SEPA / SEPA Instant',
      currencies: ['EUR'], status: 'directory_manual', feeSummary: 'Standard EU bank fee',
      processingTime: '1–2 business days (manual reconciliation)', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified French / EU corporate IBAN before live settlement.',
    })),
    ...buildEuroProviders('FR', 'SEPA Instant'),
  ],

  JP: () => [
    ...([
      ['MUFG', 'MUFG Bank'],
      ['SMBC', 'Sumitomo Mitsui Banking Corp. (SMBC)'],
      ['MIZUHO', 'Mizuho Bank'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `jp-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'JP', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'Zengin System / Furikomi',
      currencies: ['JPY'], status: 'directory_manual', feeSummary: 'Sender bank transfer fee',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Requires verified Japanese corporate bank account.',
    })),
    {
      id: 'jp-paypay', code: 'PAYPAY', countryCode: 'JP', name: 'PayPay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'PayPay Merchant API',
      currencies: ['JPY'], status: 'requires_merchant_approval', feeSummary: 'Standard Japan MDR',
      processingTime: 'Instant once approved', note: 'Requires local Japanese entity & merchant approval.',
    },
    {
      id: 'jp-rakuten', code: 'RAKUTEN', countryCode: 'JP', name: 'Rakuten Pay / Bank',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'Rakuten Pay',
      currencies: ['JPY'], status: 'requires_merchant_approval', feeSummary: 'Standard Japan MDR',
      processingTime: 'Instant once approved', note: 'Requires local merchant onboarding.',
    },
    {
      id: 'jp-jcb', code: 'JCB', countryCode: 'JP', name: 'JCB Card Network',
      entityType: 'card_network', category: 'cards', rail: 'JCB / Stripe JP',
      currencies: ['JPY', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor fee', processingTime: 'Instant upon authorization',
      checkoutMethodId: 'stripe_pending', note: 'Zero-decimal JPY handled cleanly.',
    },
  ],

  CN: () => [
    {
      id: 'cn-alipay', code: 'ALIPAY', countryCode: 'CN', name: 'Alipay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Alipay Global / Cross-Border',
      currencies: ['CNY', 'USD'], status: 'requires_merchant_approval',
      feeSummary: 'Per cross-border agreement', processingTime: 'Instant once approved',
      note: 'Requires eligible cross-border Alipay merchant onboarding.',
    },
    {
      id: 'cn-wechat', code: 'WECHAT_PAY', countryCode: 'CN', name: 'WeChat Pay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'WeChat Pay Cross-Border',
      currencies: ['CNY', 'USD'], status: 'requires_merchant_approval',
      feeSummary: 'Per cross-border agreement', processingTime: 'Instant once approved',
      note: 'Requires eligible WeChat Pay merchant integration.',
    },
    {
      id: 'cn-unionpay', code: 'UNIONPAY', countryCode: 'CN', name: 'UnionPay & International Cards',
      entityType: 'card_network', category: 'cards', rail: 'UnionPay / Visa / Mastercard',
      currencies: ['CNY', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard acquiring fee', processingTime: 'Instant once live',
      checkoutMethodId: 'stripe_pending', note: 'Hosted tokenized checkout only.',
    },
  ],

  BR: () => [
    {
      id: 'br-pix', code: 'PIX', countryCode: 'BR', name: 'Pix Instant Payment',
      entityType: 'instant_payment', category: 'instant', rail: 'Banco Central do Brasil — Pix',
      currencies: ['BRL'], status: 'requires_merchant_approval',
      feeSummary: 'Per Brazilian PSP agreement', processingTime: 'Instant once live',
      note: 'Requires approved Brazil PSP merchant onboarding.',
    },
    {
      id: 'br-nubank', code: 'NUBANK', bankCode: 'NUBANK', countryCode: 'BR', name: 'Nubank',
      entityType: 'digital_bank', category: 'digital_banks', rail: 'Pix / Card',
      currencies: ['BRL'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Leading Brazilian digital bank.',
    },
    ...([
      ['ITAU', 'Itaú Unibanco'],
      ['BRADESCO', 'Banco Bradesco'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `br-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'BR', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'Pix / TED',
      currencies: ['BRL'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified Brazilian corporate settlement account.',
    })),
    {
      id: 'br-mercadopago', code: 'MERCADO_PAGO', countryCode: 'BR', name: 'Mercado Pago',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Mercado Pago Checkout',
      currencies: ['BRL'], status: 'requires_merchant_approval', feeSummary: 'Standard MDR',
      processingTime: 'Instant once live', note: 'Requires merchant API integration.',
    },
    {
      id: 'br-picpay', code: 'PICPAY', countryCode: 'BR', name: 'PicPay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'PicPay / Pix',
      currencies: ['BRL'], status: 'requires_merchant_approval', feeSummary: 'Standard MDR',
      processingTime: 'Instant once live', note: 'Requires merchant API integration.',
    },
    {
      id: 'br-cards', code: 'STRIPE_BR', countryCode: 'BR', name: 'Debit / Credit Cards',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / Elo',
      currencies: ['BRL', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor fee', processingTime: 'Instant once live',
      checkoutMethodId: 'stripe_pending', note: 'Tokenized checkout with server-side verification.',
    },
  ],

  SG: () => [
    {
      id: 'sg-paynow', code: 'PAYNOW', countryCode: 'SG', name: 'PayNow Corporate',
      entityType: 'instant_payment', category: 'instant', rail: 'FAST / PayNow SGQR',
      currencies: ['SGD'], status: 'requires_merchant_approval',
      feeSummary: 'Low instant rail fee', processingTime: 'Instant once connected',
      note: 'Requires Singapore UEN corporate merchant onboarding.',
    },
    ...([
      ['DBS', 'DBS Bank'],
      ['OCBC', 'OCBC Bank'],
      ['UOB', 'United Overseas Bank (UOB)'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `sg-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'SG', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'FAST / GIRO',
      currencies: ['SGD'], status: 'directory_manual', feeSummary: 'Sender fee may apply',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified Singapore corporate bank account.',
    })),
    {
      id: 'sg-grab', code: 'GRABPAY', countryCode: 'SG', name: 'GrabPay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'GrabPay Merchant API',
      currencies: ['SGD'], status: 'requires_merchant_approval',
      feeSummary: 'Standard wallet MDR', processingTime: 'Instant once live',
      note: 'Requires GrabPay merchant onboarding.',
    },
    {
      id: 'sg-cards', code: 'STRIPE_SG', countryCode: 'SG', name: 'Cards via Stripe Singapore',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / Amex',
      currencies: ['SGD', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor fee', processingTime: 'Instant once live',
      checkoutMethodId: 'stripe_pending', note: 'Tokenized PCI-compliant checkout.',
    },
  ],

  MY: () => [
    {
      id: 'my-duitnow', code: 'DUITNOW', countryCode: 'MY', name: 'DuitNow QR / FPX',
      entityType: 'instant_payment', category: 'instant', rail: 'PayNet Malaysia',
      currencies: ['MYR'], status: 'requires_merchant_approval',
      feeSummary: 'Per Malaysian acquirer schedule', processingTime: 'Instant once approved',
      note: 'Requires PayNet / local PSP merchant approval.',
    },
    ...([
      ['MAYBANK', 'Maybank'],
      ['CIMB', 'CIMB Bank'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `my-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'MY', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'DuitNow / FPX',
      currencies: ['MYR'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified Malaysian corporate bank account.',
    })),
    {
      id: 'my-cards', code: 'STRIPE_MY', countryCode: 'MY', name: 'Debit & Credit Cards',
      entityType: 'payment_processor', category: 'cards', rail: 'Visa / Mastercard / MyDebit',
      currencies: ['MYR', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard processor fee', processingTime: 'Instant once live',
      checkoutMethodId: 'stripe_pending', note: 'Tokenized checkout only.',
    },
  ],

  ID: () => [
    {
      id: 'id-qris', code: 'QRIS', countryCode: 'ID', name: 'QRIS (National QR Standard)',
      entityType: 'instant_payment', category: 'instant', rail: 'Bank Indonesia QRIS',
      currencies: ['IDR'], status: 'requires_merchant_approval',
      feeSummary: 'Per Indonesian PSP schedule', processingTime: 'Instant once approved',
      note: 'Requires Indonesian PSP merchant onboarding.',
    },
    ...([
      ['BCA', 'Bank Central Asia (BCA)'],
      ['MANDIRI', 'Bank Mandiri'],
      ['BRI', 'Bank Rakyat Indonesia (BRI)'],
      ['BNI', 'Bank Negara Indonesia (BNI)'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `id-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'ID', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'BI-FAST / VA',
      currencies: ['IDR'], status: 'directory_manual', feeSummary: 'Standard VA fee once live',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Requires local payment gateway or corporate account setup.',
    })),
    {
      id: 'id-gopay', code: 'GOPAY', countryCode: 'ID', name: 'GoPay (Gojek)',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'QRIS / GoPay API',
      currencies: ['IDR'], status: 'requires_merchant_approval',
      feeSummary: 'Standard MDR', processingTime: 'Instant once live',
      note: 'Requires Indonesian PSP integration.',
    },
    {
      id: 'id-shopeepay', code: 'SHOPEEPAY', countryCode: 'ID', name: 'ShopeePay',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'QRIS / ShopeePay API',
      currencies: ['IDR'], status: 'requires_merchant_approval',
      feeSummary: 'Standard MDR', processingTime: 'Instant once live',
      note: 'Requires Indonesian PSP integration.',
    },
  ],

  BD: () => [
    {
      id: 'bd-bkash', code: 'BKASH', countryCode: 'BD', name: 'bKash Merchant',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'bKash Tokenized Checkout',
      currencies: ['BDT'], status: 'requires_merchant_approval',
      feeSummary: 'Standard MFS merchant fee', processingTime: 'Instant once live',
      note: 'Mobile financial service wallet — requires approved bKash merchant API.',
    },
    {
      id: 'bd-nagad', code: 'NAGAD', countryCode: 'BD', name: 'Nagad Merchant',
      entityType: 'mobile_wallet', category: 'wallets', rail: 'Nagad Merchant API',
      currencies: ['BDT'], status: 'requires_merchant_approval',
      feeSummary: 'Standard MFS merchant fee', processingTime: 'Instant once live',
      note: 'Mobile financial service wallet — requires Nagad merchant onboarding.',
    },
    {
      id: 'bd-swift', code: 'INTL_SWIFT', countryCode: 'BD', name: 'Local / International Bank Transfer',
      entityType: 'international_payment', category: 'international', rail: 'NPSB / SWIFT',
      currencies: ['BDT', 'USD'], status: 'directory_manual',
      feeSummary: 'Sender bank fee applies', processingTime: 'Manual reconciliation',
      checkoutMethodId: 'bank_transfer', note: 'Pending verified merchant settlement account.',
    },
  ],

  TR: () => [
    ...([
      ['ISBANK', 'Türkiye İş Bankası'],
      ['AKBANK', 'Akbank'],
      ['GARANTI', 'Garanti BBVA'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `tr-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'TR', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'CBRT FAST / EFT',
      currencies: ['TRY'], status: 'directory_manual', feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Traditional Turkish bank via verified corporate IBAN.',
    })),
    {
      id: 'tr-cards', code: 'TR_CARDS', countryCode: 'TR', name: 'Troy / Visa / Mastercard',
      entityType: 'card_network', category: 'cards', rail: 'Local Acquirer / International',
      currencies: ['TRY', 'USD'], status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard acquiring fee', processingTime: 'Instant once live',
      checkoutMethodId: 'stripe_pending', note: 'Hosted tokenized checkout only.',
    },
  ],

  ZA: () => [
    {
      id: 'za-payshap', code: 'PAYSHAP', countryCode: 'ZA', name: 'PayShap / Instant EFT',
      entityType: 'instant_payment', category: 'instant', rail: 'BankservAfrica PayShap',
      currencies: ['ZAR'], status: 'requires_merchant_approval',
      feeSummary: 'Per South African PSP', processingTime: 'Instant once approved',
      note: 'Requires approved South African merchant PSP integration.',
    },
    ...([
      ['CAPITEC', 'Capitec Bank'],
      ['ABSA', 'Absa Bank'],
      ['FNB', 'First National Bank (FNB)'],
      ['STANDARD_BANK', 'Standard Bank'],
    ] as const).map(([code, name]): PaymentProviderRecord => ({
      id: `za-bank-${code.toLowerCase()}`, code, bankCode: code, countryCode: 'ZA', name,
      entityType: 'traditional_bank', category: 'banks', rail: 'EFT / PayShap',
      currencies: ['ZAR'], status: 'directory_manual', feeSummary: 'Sender bank fee',
      processingTime: 'Manual reconciliation', checkoutMethodId: 'bank_transfer',
      note: 'Pending verified corporate South African bank account.',
    })),
  ],
};

function buildEuroProviders(countryCode: string, bankExamples: string): PaymentProviderRecord[] {
  return [
    {
      id: `${countryCode.toLowerCase()}-sepa`, code: 'SEPA', bankCode: 'SEPA', countryCode,
      name: 'SEPA Credit Transfer (EUR)', entityType: 'bank_transfer', category: 'banks',
      rail: 'SEPA', currencies: ['EUR'], status: 'directory_manual',
      feeSummary: 'Standard zero/low EU bank fee', processingTime: '1–2 business days (manual reconciliation)',
      checkoutMethodId: 'bank_transfer',
      note: 'Pending verified EU corporate IBAN before live transfers.',
    },
    {
      id: `${countryCode.toLowerCase()}-sepa-inst`, code: 'DE_BANK', bankCode: 'DE_BANK', countryCode,
      name: `${bankExamples} (SEPA Instant)`, entityType: 'traditional_bank', category: 'instant',
      rail: 'SEPA Instant', currencies: ['EUR'], status: 'requires_merchant_approval',
      feeSummary: 'Per acquiring partner', processingTime: 'Near-instant once bank API / PIS active',
      checkoutMethodId: 'bank_transfer',
      note: 'Requires EU Payment Initiation / corporate IBAN onboarding.',
    },
    {
      id: `${countryCode.toLowerCase()}-cards`, code: 'STRIPE_EU', countryCode,
      name: 'Debit / Credit Cards (Stripe EU)', entityType: 'payment_processor', category: 'cards',
      rail: 'Visa / Mastercard / Cartes Bancaires', currencies: ['EUR', 'USD'],
      status: 'requires_credentials', requiresEnvKey: 'STRIPE_SECRET_KEY',
      feeSummary: 'Standard EU merchant fee', processingTime: 'Instant once live',
      checkoutMethodId: 'stripe_pending', note: 'SCA / 3DS2 compliant hosted checkout.',
    },
    {
      id: `${countryCode.toLowerCase()}-paypal`, code: 'PAYPAL_EU', countryCode,
      name: 'PayPal', entityType: 'international_payment', category: 'international',
      rail: 'PayPal API', currencies: ['EUR', 'USD'],
      status: 'requires_credentials', requiresEnvKey: 'PAYPAL_CLIENT_ID',
      feeSummary: 'Standard PayPal fee', processingTime: 'Instant once live',
      checkoutMethodId: 'paypal_pending', note: 'Requires live PayPal credentials.',
    },
  ];
}

export function getPaymentProvidersForCountry(
  countryCode: string,
  runtimeFlags: ProviderRuntimeFlags = {},
): PaymentProviderRecord[] {
  const code = (countryCode || 'US').trim().toUpperCase();
  const global = getGlobalCountry(code);
  const builder = REGISTRY_BUILDERS[code];

  const mapInstitutionToProvider = (inst: BankInstitutionRecord): PaymentProviderRecord => {
    const isDigital = inst.category === 'digital_bank' || inst.category === 'neobank';
    const isWallet = inst.category === 'mobile_wallet';
    const isInstant = inst.category === 'instant_payment';
    const isProcessor = inst.category === 'payment_processor';
    const entityType: PaymentEntityType = isDigital
      ? 'digital_bank'
      : isWallet
        ? 'mobile_wallet'
        : isInstant
          ? 'instant_payment'
          : isProcessor
            ? 'payment_processor'
            : 'traditional_bank';
    const category: Exclude<PaymentFilterCategory, 'all'> = isDigital
      ? 'digital_banks'
      : isWallet
        ? 'wallets'
        : isInstant
          ? 'instant'
          : isProcessor
            ? 'cards'
            : 'banks';
    return {
      id: inst.id,
      code: inst.code,
      bankCode: inst.code,
      institutionId: inst.id,
      countryCode: inst.countryCode,
      name: inst.name,
      entityType,
      category,
      rail: inst.capabilities.map((c) => c.toUpperCase().replace(/_/g, ' ')).join(' / ') || 'Local / SWIFT',
      currencies: [global.currencyCode, 'USD'].filter((v, i, a) => a.indexOf(v) === i),
      status: 'directory_manual',
      feeSummary: 'Sender bank fee may apply',
      processingTime: 'Manual reconciliation (1–3 business days)',
      checkoutMethodId: 'bank_transfer',
      note: `${inst.name} (${inst.countryCode}). Pending verified corporate settlement details before live transfers.`,
    };
  };

  const baseList: PaymentProviderRecord[] = builder
    ? builder()
    : [
        ...getInstitutionsForCountry(code).map(mapInstitutionToProvider),
        {
          id: `${code.toLowerCase()}-swift`,
          code: 'INTL_SWIFT',
          bankCode: 'INTL_SWIFT',
          countryCode: code,
          name: 'International Bank Wire (SWIFT)',
          entityType: 'international_payment',
          category: 'international',
          rail: 'SWIFT',
          currencies: ['USD', global.currencyCode].filter((v, i, a) => a.indexOf(v) === i),
          status: 'directory_manual',
          feeSummary: 'Intermediary bank SWIFT fees may apply',
          processingTime: '2–5 business days (manual reconciliation)',
          checkoutMethodId: 'bank_transfer',
          note: `International wire reference for ${global.name}. Verified corporate IBAN/SWIFT details required before live settlement.`,
        },
        {
          id: `${code.toLowerCase()}-cards`,
          code: 'INTL_CARDS',
          countryCode: code,
          name: 'International Debit & Credit Cards',
          entityType: 'payment_processor',
          category: 'cards',
          rail: 'Visa / Mastercard',
          currencies: ['USD', global.currencyCode].filter((v, i, a) => a.indexOf(v) === i),
          status: 'requires_credentials',
          requiresEnvKey: 'STRIPE_SECRET_KEY',
          feeSummary: 'FX conversion may apply by card issuer',
          processingTime: 'Instant once live',
          checkoutMethodId: 'stripe_pending',
          note: 'Tokenized checkout — requires live merchant processor credentials.',
        },
      ];

  // Remove duplicate inline Apple/Google Pay wallet entries in favor of dedicated top-level categories
  const normalizedBase = baseList
    .filter((p) => !p.code.startsWith('APPLE_PAY_') && !p.code.startsWith('GOOGLE_PAY_'))
    .map((p) => {
      if (p.entityType === 'bank_transfer') {
        return { ...p, category: 'bank_transfers' as const };
      }
      return p;
    });

  // Dedicated Google Pay entry (category: 'google_pay')
  const googlePaySupportedCountries = new Set([
    'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'NL', 'ES', 'IT', 'CH', 'SG', 'JP',
    'AE', 'SA', 'BR', 'ZA', 'MY', 'ID', 'IN', 'TR', 'PL', 'SE', 'NO', 'DK',
    'FI', 'IE', 'AT', 'BE', 'NZ', 'KR', 'HK', 'MX', 'PK',
  ]);
  if (googlePaySupportedCountries.has(code)) {
    const gpayReady = Boolean(
      runtimeFlags.googlePayConfigured &&
        (runtimeFlags.stripeConfigured || runtimeFlags.checkoutComConfigured || runtimeFlags.adyenConfigured),
    );
    normalizedBase.push({
      id: `${code.toLowerCase()}-google-pay`,
      code: 'GOOGLE_PAY',
      countryCode: code,
      name: 'Google Pay (Web & Android)',
      entityType: 'google_pay',
      category: 'google_pay',
      rail: 'Google Pay API v2 (Tokenized Card)',
      currencies: ['USD', global.currencyCode].filter((v, i, a) => a.indexOf(v) === i),
      status: gpayReady ? 'live' : 'requires_credentials',
      requiresEnvKey: gpayReady ? undefined : 'GOOGLE_PAY_MERCHANT_ID / STRIPE_SECRET_KEY',
      feeSummary: 'No extra wallet surcharge; standard card rate',
      processingTime: 'Instant upon backend processor verification',
      checkoutMethodId: 'google_pay',
      deviceRequirement: 'google_pay_browser',
      note: gpayReady
        ? 'Official Google Pay API configured with server-verified tokenization. Available on compatible browsers and Android devices.'
        : 'Uses the official Google Pay Web API. Requires GOOGLE_PAY_MERCHANT_ID, GOOGLE_PAY_GATEWAY, and a live card processor key before charges execute.',
    });
  }

  // Dedicated Apple Pay entry (category: 'apple_pay')
  const applePaySupportedCountries = new Set([
    'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'NL', 'ES', 'IT', 'CH', 'SG', 'JP',
    'AE', 'SA', 'BR', 'ZA', 'MY', 'NZ', 'KR', 'HK', 'SE', 'NO', 'DK', 'FI',
    'IE', 'AT', 'BE', 'PL', 'MX',
  ]);
  if (applePaySupportedCountries.has(code)) {
    const appleReady = Boolean(
      runtimeFlags.applePayConfigured &&
        runtimeFlags.applePayDomainVerified &&
        (runtimeFlags.stripeConfigured || runtimeFlags.checkoutComConfigured || runtimeFlags.adyenConfigured),
    );
    normalizedBase.push({
      id: `${code.toLowerCase()}-apple-pay`,
      code: 'APPLE_PAY',
      countryCode: code,
      name: 'Apple Pay (Safari, iPhone & iPad)',
      entityType: 'apple_pay',
      category: 'apple_pay',
      rail: 'Apple Pay on the Web / PassKit',
      currencies: ['USD', global.currencyCode].filter((v, i, a) => a.indexOf(v) === i),
      status: appleReady ? 'live' : 'requires_credentials',
      requiresEnvKey: appleReady ? undefined : 'APPLE_PAY_MERCHANT_ID / APPLE_PAY_DOMAIN_ASSOCIATION',
      feeSummary: 'No extra wallet surcharge; standard card rate',
      processingTime: 'Instant upon merchant validation & PSP capture',
      checkoutMethodId: 'apple_pay',
      deviceRequirement: 'apple_pay_safari_ios',
      note: appleReady
        ? 'Apple Pay merchant certificate and domain verification active. Shown strictly on capable Apple/Safari devices.'
        : 'Requires Apple Developer merchant identity certificate, domain verification file, and a live PSP. Hidden as payable on unsupported browsers/devices.',
    });
  }

  // Dedicated Cryptocurrency entry (category: 'crypto', strictly jurisdiction-gated)
  const cryptoPolicy = getCryptoEligibilityForCountry(code);
  const cryptoLive = cryptoPolicy.allowed && Boolean(runtimeFlags.cryptoProviderConfigured);
  normalizedBase.push({
    id: `${code.toLowerCase()}-crypto`,
    code: 'CRYPTO',
    countryCode: code,
    name: cryptoPolicy.allowed
      ? 'Cryptocurrency (BTC, ETH, USDC, USDT, LTC, SOL)'
      : 'Cryptocurrency (Unavailable in Market)',
    entityType: 'cryptocurrency',
    category: 'crypto',
    rail: 'Non-Custodial Processor (Bitcoin, Ethereum, Polygon, Base, Arbitrum, Tron, Litecoin, Solana)',
    currencies: ['BTC', 'ETH', 'USDC', 'USDT', 'LTC', 'SOL'],
    status: !cryptoPolicy.allowed
      ? 'restricted_jurisdiction'
      : cryptoLive
        ? 'live'
        : 'requires_credentials',
    requiresEnvKey:
      cryptoPolicy.allowed && !cryptoLive
        ? 'COINBASE_COMMERCE_API_KEY / NOWPAYMENTS_API_KEY'
        : undefined,
    feeSummary: 'Network miner/gas fee paid by sender; exchange rate locked 15 min',
    processingTime: 'Confirmed only after required blockchain confirmations',
    checkoutMethodId: cryptoPolicy.allowed ? 'crypto' : undefined,
    deviceRequirement: 'any',
    note: cryptoPolicy.allowed
      ? cryptoLive
        ? 'Non-custodial crypto processor connected. Orders confirm only after signed webhook + required blockchain confirmations.'
        : `${cryptoPolicy.reason} Live invoices require COINBASE_COMMERCE_API_KEY or NOWPAYMENTS_API_KEY — screenshots and manual tx hashes are never accepted as proof.`
      : cryptoPolicy.reason,
  });

  // Upgrade status honestly ONLY when real server credentials exist and attach stable institutionId
  return normalizedBase.map((prov) => {
    const inst = prov.institutionId
      ? undefined
      : getBankInstitutionByCode(prov.countryCode, prov.code);
    const enriched = inst ? { ...prov, institutionId: inst.id } : prov;

    if (enriched.requiresEnvKey === 'STRIPE_SECRET_KEY' && runtimeFlags.stripeConfigured) {
      return {
        ...enriched,
        status: 'live' as const,
        note: 'Server Stripe API key detected. Verify webhook secret & sandbox/live mode before accepting customer funds.',
      };
    }
    if (enriched.requiresEnvKey === 'PAYPAL_CLIENT_ID' && runtimeFlags.paypalConfigured) {
      return {
        ...enriched,
        status: 'live' as const,
        note: 'Server PayPal credentials detected. Server-side capture verification enforced.',
      };
    }
    if (enriched.requiresEnvKey === 'RAZORPAY_KEY_ID' && runtimeFlags.razorpayConfigured) {
      return { ...enriched, status: 'live' as const };
    }
    return enriched;
  });
}

export function filterPaymentProviders(
  providers: PaymentProviderRecord[],
  opts: { category?: PaymentFilterCategory; query?: string },
): PaymentProviderRecord[] {
  const cat = opts.category ?? 'all';
  const q = (opts.query ?? '').trim().toLowerCase();
  return providers.filter((p) => {
    if (cat === 'bank_transfers') {
      if (p.category !== 'bank_transfers' && p.checkoutMethodId !== 'bank_transfer') return false;
    } else if (cat !== 'all' && p.category !== cat) {
      return false;
    }
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      p.code.toLowerCase().includes(q) ||
      p.rail.toLowerCase().includes(q) ||
      PAYMENT_ENTITY_LABELS[p.entityType].toLowerCase().includes(q) ||
      p.currencies.some((c) => c.toLowerCase().includes(q)) ||
      p.note.toLowerCase().includes(q)
    );
  });
}
