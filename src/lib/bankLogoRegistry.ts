/**
 * Centralized Global Bank & Financial Institution Logo Registry for VINTORA.
 *
 * Design principles:
 * - Every institution has a globally unique, stable `id` (never fuzzy-matched by name).
 * - Official logos come strictly from verified sources:
 *     1. `simple_icon` — CC0 official brand marks bundled via `simple-icons` with exact brand hex.
 *     2. `local_svg` / `local_png` — freely licensed official marks verified on Wikimedia Commons
 *        and stored locally in `/public/assets/bank-logos/` (source & license tracked below).
 *     3. `unavailable` — institutions whose official artwork requires brand-portal permission.
 *        NEVER substitute another bank's logo or a generic bank icon for an individual institution.
 * - `getLogoCoverageReport()` reports honest verified vs. pending counts with zero inflated claims.
 */

export type InstitutionCategory =
  | 'national_bank'
  | 'commercial_bank'
  | 'private_bank'
  | 'government_bank'
  | 'islamic_bank'
  | 'digital_bank'
  | 'neobank'
  | 'savings_bank'
  | 'regional_bank'
  | 'credit_union'
  | 'mobile_wallet'
  | 'instant_payment'
  | 'card_network'
  | 'payment_processor'
  | 'international_payment';

export type LogoVerificationStatus =
  | 'verified_official'
  | 'pending_authorized_asset';

export type LogoAssetRef =
  | {
      type: 'simple_icon';
      slug: string;
      brandHex: string;
      darkModeHex?: string;
      plate: 'light' | 'dark' | 'brand';
    }
  | {
      type: 'local_svg' | 'local_png';
      src: string;
      darkSrc?: string;
      plate: 'light' | 'dark';
    }
  | {
      type: 'unavailable';
      monogram: string;
      reason: string;
    };

export interface InstitutionSource {
  provider: 'simple-icons' | 'wikimedia-commons' | 'pending-brand-portal';
  reference: string;
  license: string;
}

export interface BankInstitutionRecord {
  id: string;
  code: string;
  name: string;
  countryCode: string; // ISO 3166-1 alpha-2 or 'GLOBAL'
  category: InstitutionCategory;
  asset: LogoAssetRef;
  website: string;
  capabilities: string[];
  verificationStatus: LogoVerificationStatus;
  source: InstitutionSource;
  note?: string;
}

export const INSTITUTION_CATEGORY_LABELS: Record<InstitutionCategory, string> = {
  national_bank: 'National Bank',
  commercial_bank: 'Commercial Bank',
  private_bank: 'Private Bank',
  government_bank: 'Government-Owned Bank',
  islamic_bank: 'Islamic Bank',
  digital_bank: 'Digital Bank',
  neobank: 'Neobank',
  savings_bank: 'Savings Bank / Building Society',
  regional_bank: 'Regional Bank',
  credit_union: 'Credit Union',
  mobile_wallet: 'Mobile Wallet',
  instant_payment: 'Instant Payment System',
  card_network: 'Card Network',
  payment_processor: 'Payment Processor',
  international_payment: 'International Payment Service',
};

function si(
  id: string,
  code: string,
  countryCode: string,
  name: string,
  category: InstitutionCategory,
  slug: string,
  brandHex: string,
  website: string,
  capabilities: string[],
  opts: { plate?: 'light' | 'dark' | 'brand'; darkModeHex?: string; note?: string } = {},
): BankInstitutionRecord {
  return {
    id,
    code,
    name,
    countryCode,
    category,
    asset: {
      type: 'simple_icon',
      slug,
      brandHex,
      darkModeHex: opts.darkModeHex,
      plate: opts.plate ?? 'light',
    },
    website,
    capabilities,
    verificationStatus: 'verified_official',
    source: {
      provider: 'simple-icons',
      reference: `simple-icons:${slug}`,
      license: 'CC0-1.0 (Brand guidelines apply)',
    },
    note: opts.note,
  };
}

function local(
  id: string,
  code: string,
  countryCode: string,
  name: string,
  category: InstitutionCategory,
  src: string,
  type: 'local_svg' | 'local_png',
  commonsTitle: string,
  license: string,
  website: string,
  capabilities: string[],
  opts: { plate?: 'light' | 'dark'; note?: string } = {},
): BankInstitutionRecord {
  return {
    id,
    code,
    name,
    countryCode,
    category,
    asset: {
      type,
      src,
      plate: opts.plate ?? 'light',
    },
    website,
    capabilities,
    verificationStatus: 'verified_official',
    source: {
      provider: 'wikimedia-commons',
      reference: commonsTitle,
      license,
    },
    note: opts.note,
  };
}

function pending(
  id: string,
  code: string,
  countryCode: string,
  name: string,
  category: InstitutionCategory,
  monogram: string,
  website: string,
  capabilities: string[],
  reason: string,
): BankInstitutionRecord {
  return {
    id,
    code,
    name,
    countryCode,
    category,
    asset: {
      type: 'unavailable',
      monogram: monogram.slice(0, 4).toUpperCase(),
      reason,
    },
    website,
    capabilities,
    verificationStatus: 'pending_authorized_asset',
    source: {
      provider: 'pending-brand-portal',
      reference: website,
      license: 'Official brand portal authorization required',
    },
    note: reason,
  };
}

export const BANK_INSTITUTIONS: BankInstitutionRecord[] = [
  // ===================== PAKISTAN (PK) =====================
  local('pk-hbl', 'HBL', 'PK', 'Habib Bank Limited (HBL)', 'commercial_bank', '/assets/bank-logos/pk-hbl.svg', 'local_svg', 'File:Logo of Habib Bank.svg', 'Public domain', 'https://www.hbl.com/', ['bank_transfer', 'ibft', 'raast']),
  local('pk-meezan', 'MEEZAN', 'PK', 'Meezan Bank', 'islamic_bank', '/assets/bank-logos/pk-meezan.png', 'local_png', 'File:Meezan Bank logo.png', 'Public domain', 'https://www.meezanbank.com/', ['bank_transfer', 'ibft', 'raast']),
  local('pk-ubl', 'UBL', 'PK', 'United Bank Limited (UBL)', 'commercial_bank', '/assets/bank-logos/pk-ubl.svg', 'local_svg', 'File:United Bank Limited logo.svg', 'Public domain', 'https://www.ubldirect.com/', ['bank_transfer', 'ibft', 'raast']),
  local('pk-mcb', 'MCB', 'PK', 'MCB Bank Limited', 'commercial_bank', '/assets/bank-logos/pk-mcb.svg', 'local_svg', 'File:MCB Bank Limited logo (2026).svg', 'Public domain', 'https://www.mcb.com.pk/', ['bank_transfer', 'ibft', 'raast']),
  local('pk-abl', 'ABL', 'PK', 'Allied Bank Limited (ABL)', 'commercial_bank', '/assets/bank-logos/pk-abl.png', 'local_png', 'File:Allied Bank Limited logo (2022).png', 'Public domain', 'https://www.abl.com/', ['bank_transfer', 'ibft', 'raast']),
  local('pk-alfalah', 'ALFALAH', 'PK', 'Bank Alfalah', 'commercial_bank', '/assets/bank-logos/pk-alfalah.svg', 'local_svg', 'File:Bank Alfalah Limited logo (2026).svg', 'Public domain', 'https://www.bankalfalah.com/', ['bank_transfer', 'ibft', 'raast']),
  local('pk-faysal', 'FAYSAL', 'PK', 'Faysal Bank', 'islamic_bank', '/assets/bank-logos/pk-faysal.svg', 'local_svg', 'File:Faysal Bank Limited logo (2026).svg', 'Public domain', 'https://www.faysalbank.com/', ['bank_transfer', 'ibft', 'raast']),
  local('pk-scb', 'SCB_PK', 'PK', 'Standard Chartered Pakistan', 'commercial_bank', '/assets/bank-logos/pk-scb.svg', 'local_svg', 'File:Standard Chartered (2021).svg', 'Public domain', 'https://www.sc.com/pk/', ['bank_transfer', 'ibft', 'raast']),
  pending('pk-bahl', 'BAHL', 'PK', 'Bank Al Habib', 'commercial_bank', 'BAH', 'https://www.bankalhabib.com/', ['bank_transfer', 'ibft', 'raast'], 'Official vector logo requires Bank Al Habib brand kit authorization.'),
  pending('pk-askari', 'ASKARI', 'PK', 'Askari Bank', 'commercial_bank', 'AKBL', 'https://www.askaribank.com/', ['bank_transfer', 'ibft', 'raast'], 'Official vector logo requires Askari Bank brand authorization.'),
  pending('pk-nbp', 'NBP', 'PK', 'National Bank of Pakistan (NBP)', 'government_bank', 'NBP', 'https://www.nbp.com.pk/', ['bank_transfer', 'ibft', 'raast'], 'Official vector logo requires National Bank of Pakistan brand authorization.'),
  local('pk-easypaisa', 'EASYPAISA', 'PK', 'Easypaisa', 'mobile_wallet', '/assets/bank-logos/pk-easypaisa.png', 'local_png', 'File:Easypaisa Digital Bank logo.png', 'Public domain / Wikimedia Commons', 'https://easypaisa.com.pk/', ['wallet', 'merchant_api']),
  pending('pk-jazzcash', 'JAZZCASH', 'PK', 'JazzCash', 'mobile_wallet', 'JC', 'https://www.jazzcash.com.pk/', ['wallet', 'merchant_api'], 'Official logo requires JazzCash merchant brand kit authorization.'),
  pending('pk-sadapay', 'SADAPAY', 'PK', 'SadaPay', 'digital_bank', 'SP', 'https://www.sadapay.pk/', ['wallet', 'debit_card'], 'Official logo requires SadaPay press/brand kit authorization.'),
  pending('pk-nayapay', 'NAYAPAY', 'PK', 'NayaPay', 'digital_bank', 'NP', 'https://www.nayapay.com/', ['wallet', 'debit_card'], 'Official logo requires NayaPay brand kit authorization.'),
  pending('pk-raast', 'RAAST', 'PK', 'Raast Instant Payment', 'instant_payment', 'RST', 'https://www.sbp.org.pk/dfs/Raast.html', ['instant_payment', 'p2m'], 'Official logo requires State Bank of Pakistan Raast identity pack.'),

  // ===================== INDIA (IN) =====================
  local('in-sbi', 'SBI', 'IN', 'State Bank of India (SBI)', 'government_bank', '/assets/bank-logos/in-sbi.svg', 'local_svg', 'File:State Bank of India.svg', 'Public domain', 'https://sbi.co.in/', ['bank_transfer', 'imps', 'neft', 'rtgs', 'upi']),
  si('in-hdfc', 'HDFC', 'IN', 'HDFC Bank', 'private_bank', 'hdfcbank', '#004B8D', 'https://www.hdfcbank.com/', ['bank_transfer', 'imps', 'neft', 'rtgs', 'upi']),
  si('in-icici', 'ICICI', 'IN', 'ICICI Bank', 'private_bank', 'icicibank', '#AE282E', 'https://www.icicibank.com/', ['bank_transfer', 'imps', 'neft', 'rtgs', 'upi']),
  si('in-axis', 'AXIS', 'IN', 'Axis Bank', 'private_bank', 'axisbank', '#971A4D', 'https://www.axisbank.com/', ['bank_transfer', 'imps', 'neft', 'rtgs', 'upi']),
  local('in-pnb', 'PNB', 'IN', 'Punjab National Bank (PNB)', 'government_bank', '/assets/bank-logos/in-pnb.svg', 'local_svg', 'File:Punjab National Bank.svg', 'Public domain', 'https://www.pnbindia.in/', ['bank_transfer', 'imps', 'neft']),
  local('in-bob', 'BOB', 'IN', 'Bank of Baroda', 'government_bank', '/assets/bank-logos/in-bob.png', 'local_png', 'File:Bank of Baroda Logo since Dec 19.png', 'CC BY-SA 4.0', 'https://www.bankofbaroda.in/', ['bank_transfer', 'imps', 'neft']),
  pending('in-kotak', 'KOTAK', 'IN', 'Kotak Mahindra Bank', 'private_bank', 'KMB', 'https://www.kotak.com/', ['bank_transfer', 'imps', 'neft', 'upi'], 'Official logo requires Kotak Mahindra Bank brand kit authorization.'),
  local('in-upi', 'UPI', 'IN', 'UPI (Unified Payments Interface)', 'instant_payment', '/assets/bank-logos/in-upi.svg', 'local_svg', 'File:UPI logo.svg', 'Public domain', 'https://www.npci.org.in/', ['upi', 'instant_payment']),
  local('in-bhim', 'BHIM', 'IN', 'BHIM', 'mobile_wallet', '/assets/bank-logos/in-bhim.svg', 'local_svg', 'File:BHIM SVG Logo.svg', 'Public domain', 'https://www.bhimupi.org.in/', ['upi', 'wallet']),
  si('in-phonepe', 'PHONEPE', 'IN', 'PhonePe', 'mobile_wallet', 'phonepe', '#5F259F', 'https://www.phonepe.com/', ['upi', 'wallet']),
  si('in-paytm', 'PAYTM', 'IN', 'Paytm', 'mobile_wallet', 'paytm', '#20336B', 'https://paytm.com/', ['upi', 'wallet']),
  si('in-razorpay', 'RAZORPAY', 'IN', 'Razorpay', 'payment_processor', 'razorpay', '#0C2451', 'https://razorpay.com/', ['cards', 'upi', 'netbanking']),

  // ===================== UNITED STATES (US) =====================
  si('us-chase', 'CHASE', 'US', 'Chase Bank', 'commercial_bank', 'chase', '#117ACA', 'https://www.chase.com/', ['bank_transfer', 'ach', 'wire']),
  si('us-bofa', 'BOFA', 'US', 'Bank of America', 'commercial_bank', 'bankofamerica', '#012169', 'https://www.bankofamerica.com/', ['bank_transfer', 'ach', 'wire']),
  si('us-wellsfargo', 'WELLSFARGO', 'US', 'Wells Fargo', 'commercial_bank', 'wellsfargo', '#D71E28', 'https://www.wellsfargo.com/', ['bank_transfer', 'ach', 'wire']),
  local('us-citi', 'CITI', 'US', 'Citibank', 'commercial_bank', '/assets/bank-logos/us-citi.svg', 'local_svg', 'File:Citibank.svg', 'Public domain', 'https://www.citi.com/', ['bank_transfer', 'ach', 'wire']),
  local('us-capitalone', 'CAPITALONE', 'US', 'Capital One', 'commercial_bank', '/assets/bank-logos/us-capitalone.svg', 'local_svg', 'File:Capital One logo.svg', 'Public domain', 'https://www.capitalone.com/', ['bank_transfer', 'ach', 'wire']),
  si('us-goldman', 'GOLDMAN', 'US', 'Goldman Sachs / Marcus', 'private_bank', 'goldmansachs', '#7399C6', 'https://www.marcus.com/', ['bank_transfer', 'ach']),
  local('us-chime', 'CHIME', 'US', 'Chime', 'neobank', '/assets/bank-logos/us-chime.svg', 'local_svg', 'File:Chime company logo.svg', 'Public domain / Wikidata P154', 'https://www.chime.com/', ['ach', 'debit_card']),
  si('us-zelle', 'ZELLE', 'US', 'Zelle', 'instant_payment', 'zelle', '#6D1ED4', 'https://www.zellepay.com/', ['instant_payment']),
  si('us-venmo', 'VENMO_BIZ', 'US', 'Venmo', 'mobile_wallet', 'venmo', '#008CFF', 'https://venmo.com/', ['wallet', 'business_checkout']),
  si('us-cashapp', 'CASHAPP_BIZ', 'US', 'Cash App', 'mobile_wallet', 'cashapp', '#00C244', 'https://cash.app/', ['wallet', 'cash_app_pay']),
  pending('us-ach', 'US_ACH', 'US', 'ACH Bank Transfer (US Routing)', 'commercial_bank', 'ACH', 'https://www.nacha.org/', ['ach', 'bank_transfer'], 'National clearing rail — no single commercial bank logo applies.'),
  pending('us-wire', 'US_WIRE', 'US', 'Domestic Wire Transfer (Fedwire)', 'national_bank', 'WIRE', 'https://www.frbservices.org/', ['wire', 'bank_transfer'], 'Federal Reserve wire rail — no single commercial bank logo applies.'),

  // ===================== UNITED KINGDOM (GB) =====================
  si('gb-barclays', 'BARCLAYS', 'GB', 'Barclays', 'commercial_bank', 'barclays', '#00AEEF', 'https://www.barclays.co.uk/', ['bank_transfer', 'fps', 'chaps']),
  si('gb-hsbc', 'HSBC_UK', 'GB', 'HSBC UK', 'commercial_bank', 'hsbc', '#DB0011', 'https://www.hsbc.co.uk/', ['bank_transfer', 'fps', 'chaps']),
  local('gb-lloyds', 'LLOYDS', 'GB', 'Lloyds Bank', 'commercial_bank', '/assets/bank-logos/gb-lloyds.svg', 'local_svg', 'File:Lloyds Bank 1965 wordmark.svg', 'Public domain', 'https://www.lloydsbank.com/', ['bank_transfer', 'fps', 'chaps']),
  local('gb-natwest', 'NATWEST', 'GB', 'NatWest', 'commercial_bank', '/assets/bank-logos/gb-natwest.svg', 'local_svg', 'File:Natwest 2014 logo.svg', 'Public domain', 'https://www.natwest.com/', ['bank_transfer', 'fps', 'chaps']),
  pending('gb-nationwide', 'NATIONWIDE', 'GB', 'Nationwide Building Society', 'savings_bank', 'NWBS', 'https://www.nationwide.co.uk/', ['bank_transfer', 'fps'], 'Official logo requires Nationwide Building Society media kit authorization.'),
  si('gb-monzo', 'MONZO', 'GB', 'Monzo', 'neobank', 'monzo', '#14233C', 'https://monzo.com/', ['digital_bank', 'fps', 'open_banking']),
  si('gb-starling', 'STARLING', 'GB', 'Starling Bank', 'digital_bank', 'starlingbank', '#6935D3', 'https://www.starlingbank.com/', ['digital_bank', 'fps', 'open_banking']),
  si('gb-revolut', 'REVOLUT', 'GB', 'Revolut', 'neobank', 'revolut', '#191C1F', 'https://www.revolut.com/', ['digital_bank', 'open_banking', 'cards']),
  si('gb-wise', 'WISE', 'GB', 'Wise', 'international_payment', 'wise', '#9FE870', 'https://wise.com/', ['multi_currency', 'bank_transfer']),
  pending('gb-fps', 'UK_FPS', 'GB', 'Faster Payments (Sort Code)', 'instant_payment', 'FPS', 'https://www.wearepay.uk/', ['fps', 'instant_payment'], 'UK Pay.UK network rail — official artwork requires Pay.UK approval.'),

  // ===================== UNITED ARAB EMIRATES (AE) =====================
  pending('ae-enbd', 'ENBD', 'AE', 'Emirates NBD', 'commercial_bank', 'ENBD', 'https://www.emiratesnbd.com/', ['bank_transfer', 'uaefts'], 'Official vector logo requires Emirates NBD brand authorization.'),
  local('ae-adcb', 'ADCB', 'AE', 'Abu Dhabi Commercial Bank (ADCB)', 'commercial_bank', '/assets/bank-logos/ae-adcb.svg', 'local_svg', 'File:Abu Dhabi Commercial Bank logo.svg', 'Public domain', 'https://www.adcb.com/', ['bank_transfer', 'uaefts']),
  local('ae-fab', 'FAB', 'AE', 'First Abu Dhabi Bank (FAB)', 'commercial_bank', '/assets/bank-logos/ae-fab.svg', 'local_svg', 'File:First Abu Dhabi Bank Logo.svg', 'Public domain', 'https://www.bankfab.com/', ['bank_transfer', 'uaefts']),
  local('ae-mashreq', 'MASHREQ', 'AE', 'Mashreq Bank', 'commercial_bank', '/assets/bank-logos/ae-mashreq.png', 'local_png', 'File:Mashreq-new-logo.png', 'CC BY-SA 4.0', 'https://www.mashreq.com/', ['bank_transfer', 'uaefts']),
  pending('ae-wio', 'WIO', 'AE', 'Wio Bank', 'digital_bank', 'WIO', 'https://wio.io/', ['digital_bank', 'uaefts'], 'Official logo requires Wio Bank brand kit authorization.'),
  pending('ae-zand', 'ZAND', 'AE', 'Zand Bank', 'digital_bank', 'ZAND', 'https://www.zand.ae/', ['digital_bank', 'uaefts'], 'Official logo requires Zand Bank brand kit authorization.'),
  pending('ae-eand', 'EAND_MONEY', 'AE', 'e& money', 'mobile_wallet', 'E&', 'https://www.eandmoney.com/', ['wallet'], 'Official logo requires e& money merchant brand kit.'),
  pending('ae-careem', 'CAREEM_PAY', 'AE', 'Careem Pay', 'mobile_wallet', 'CP', 'https://www.careem.com/', ['wallet'], 'Official logo requires Careem Pay brand authorization.'),

  // ===================== SAUDI ARABIA (SA) =====================
  local('sa-alrajhi', 'ALRAJHI', 'SA', 'Al Rajhi Bank', 'islamic_bank', '/assets/bank-logos/sa-alrajhi.svg', 'local_svg', 'File:Al Rajhi Bank Logo.svg', 'Public domain', 'https://www.alrajhibank.com.sa/', ['bank_transfer', 'sarie']),
  local('sa-snb', 'SNB', 'SA', 'Saudi National Bank (SNB)', 'commercial_bank', '/assets/bank-logos/sa-snb.svg', 'local_svg', 'File:Saudi National Bank Logo.svg', 'Public domain', 'https://www.alahli.com/', ['bank_transfer', 'sarie']),
  local('sa-riyad', 'RIYAD', 'SA', 'Riyad Bank', 'commercial_bank', '/assets/bank-logos/sa-riyad.svg', 'local_svg', 'File:Riyad Bank logo.svg', 'Public domain', 'https://www.riyadbank.com/', ['bank_transfer', 'sarie']),
  local('sa-alinma', 'ALINMA', 'SA', 'Alinma Bank', 'islamic_bank', '/assets/bank-logos/sa-alinma.svg', 'local_svg', 'File:Alinma Bank logo.svg', 'Public domain', 'https://www.alinma.com/', ['bank_transfer', 'sarie']),
  local('sa-mada', 'MADA', 'SA', 'mada (Saudi Payments)', 'card_network', '/assets/bank-logos/sa-mada.svg', 'local_svg', 'File:Mada Logo.svg', 'Public domain', 'https://www.mada.com.sa/', ['debit_card', 'instant_payment']),
  pending('sa-stc-bank', 'STC_BANK', 'SA', 'STC Bank', 'digital_bank', 'STCB', 'https://www.stcbank.com.sa/', ['digital_bank', 'sarie'], 'Official logo requires STC Bank brand kit authorization.'),
  local('sa-stc-pay', 'STC_PAY', 'SA', 'STC Pay', 'mobile_wallet', '/assets/bank-logos/sa-stc-pay.svg', 'local_svg', 'File:Stc pay.svg', 'Public domain / Wikimedia Commons', 'https://stcpay.com.sa/', ['wallet']),

  // ===================== GERMANY (DE) =====================
  si('de-deutsche-bank', 'DEUTSCHE_BANK', 'DE', 'Deutsche Bank', 'commercial_bank', 'deutschebank', '#0018A8', 'https://www.db.com/', ['bank_transfer', 'sepa']),
  si('de-commerzbank', 'COMMERZBANK', 'DE', 'Commerzbank', 'commercial_bank', 'commerzbank', '#FFCC33', 'https://www.commerzbank.de/', ['bank_transfer', 'sepa']),
  si('de-n26', 'N26', 'DE', 'N26', 'neobank', 'n26', '#48AC98', 'https://n26.com/', ['digital_bank', 'sepa']),
  pending('de-sepa', 'SEPA', 'DE', 'SEPA Credit Transfer (EUR)', 'instant_payment', 'SEPA', 'https://www.europeanpaymentscouncil.eu/', ['sepa', 'bank_transfer'], 'European Payments Council network rail — no single bank logo applies.'),

  // ===================== FRANCE (FR) =====================
  local('fr-bnp-paribas', 'BNP_PARIBAS', 'FR', 'BNP Paribas', 'commercial_bank', '/assets/bank-logos/fr-bnp-paribas.svg', 'local_svg', 'File:BNP Paribas.svg', 'Public domain', 'https://www.bnpparibas.fr/', ['bank_transfer', 'sepa']),
  local('fr-credit-agricole', 'CREDIT_AGRICOLE', 'FR', 'Crédit Agricole', 'commercial_bank', '/assets/bank-logos/fr-credit-agricole.svg', 'local_svg', 'File:Crédit Agricole 2020 logo.svg', 'Public domain', 'https://www.credit-agricole.com/', ['bank_transfer', 'sepa']),
  local('fr-societe-generale', 'SOCGEN', 'FR', 'Société Générale', 'commercial_bank', '/assets/bank-logos/fr-societe-generale.svg', 'local_svg', 'File:Logo-SG-Société-Générale.svg', 'Public domain', 'https://www.societegenerale.com/', ['bank_transfer', 'sepa']),
  pending('fr-sepa', 'SEPA', 'FR', 'SEPA Credit Transfer (EUR)', 'instant_payment', 'SEPA', 'https://www.europeanpaymentscouncil.eu/', ['sepa', 'bank_transfer'], 'European Payments Council network rail — no single bank logo applies.'),

  // ===================== CANADA (CA) =====================
  local('ca-rbc', 'RBC', 'CA', 'Royal Bank of Canada (RBC)', 'commercial_bank', '/assets/bank-logos/ca-rbc.jpg', 'local_png', 'File:RBC logo.jpg', 'CC0', 'https://www.rbc.com/', ['bank_transfer', 'eft', 'wire']),
  local('ca-td', 'TD', 'CA', 'TD Canada Trust', 'commercial_bank', '/assets/bank-logos/ca-td.svg', 'local_svg', 'File:Toronto-Dominion Bank logo.svg', 'Public domain', 'https://www.td.com/', ['bank_transfer', 'eft', 'wire']),
  local('ca-scotiabank', 'SCOTIABANK', 'CA', 'Scotiabank', 'commercial_bank', '/assets/bank-logos/ca-scotiabank.svg', 'local_svg', 'File:Scotiabank logo.svg', 'Public domain', 'https://www.scotiabank.com/', ['bank_transfer', 'eft', 'wire']),
  local('ca-bmo', 'BMO', 'CA', 'Bank of Montreal (BMO)', 'commercial_bank', '/assets/bank-logos/ca-bmo.svg', 'local_svg', 'File:BMO Logo.svg', 'Public domain', 'https://www.bmo.com/', ['bank_transfer', 'eft', 'wire']),
  pending('ca-cibc', 'CIBC', 'CA', 'CIBC', 'commercial_bank', 'CIBC', 'https://www.cibc.com/', ['bank_transfer', 'eft', 'wire'], 'Official vector logo requires CIBC brand portal authorization.'),
  local('ca-interac', 'INTERAC', 'CA', 'Interac e-Transfer / Online', 'instant_payment', '/assets/bank-logos/ca-interac.svg', 'local_svg', 'File:InteracLogo.svg', 'Public domain / Wikimedia Commons', 'https://www.interac.ca/', ['instant_payment', 'eft']),

  // ===================== AUSTRALIA (AU) =====================
  local('au-commbank', 'CBA', 'AU', 'Commonwealth Bank (CommBank)', 'commercial_bank', '/assets/bank-logos/au-commbank.svg', 'local_svg', 'File:Commonwealth Bank Logo.svg', 'Public domain', 'https://www.commbank.com.au/', ['bank_transfer', 'npp', 'payid']),
  local('au-anz', 'ANZ', 'AU', 'ANZ Bank', 'commercial_bank', '/assets/bank-logos/au-anz.svg', 'local_svg', 'File:ANZ-Logo-2009.svg', 'Public domain', 'https://www.anz.com.au/', ['bank_transfer', 'npp', 'payid']),
  local('au-westpac', 'WESTPAC', 'AU', 'Westpac', 'commercial_bank', '/assets/bank-logos/au-westpac.svg', 'local_svg', 'File:Westpac logo.svg', 'Public domain', 'https://www.westpac.com.au/', ['bank_transfer', 'npp', 'payid']),
  pending('au-nab', 'NAB', 'AU', 'National Australia Bank (NAB)', 'commercial_bank', 'NAB', 'https://www.nab.com.au/', ['bank_transfer', 'npp', 'payid'], 'Official vector logo requires NAB brand portal authorization.'),
  pending('au-payid', 'AU_PAYID', 'AU', 'PayID / NPP Instant Payment', 'instant_payment', 'PID', 'https://www.payid.com.au/', ['npp', 'instant_payment'], 'Official PayID logo requires NPP Australia trademark license.'),

  // ===================== JAPAN (JP) =====================
  local('jp-mufg', 'MUFG', 'JP', 'MUFG Bank', 'commercial_bank', '/assets/bank-logos/jp-mufg.svg', 'local_svg', 'File:Mitsubishi UFJ logo.svg', 'Public domain', 'https://www.bk.mufg.jp/', ['bank_transfer', 'zengin']),
  local('jp-smbc', 'SMBC', 'JP', 'Sumitomo Mitsui Banking Corp. (SMBC)', 'commercial_bank', '/assets/bank-logos/jp-smbc.svg', 'local_svg', 'File:Smbc logo.svg', 'Public domain', 'https://www.smbc.co.jp/', ['bank_transfer', 'zengin']),
  local('jp-mizuho', 'MIZUHO', 'JP', 'Mizuho Bank', 'commercial_bank', '/assets/bank-logos/jp-mizuho.svg', 'local_svg', 'File:Mizuho bank logo.svg', 'Public domain', 'https://www.mizuhobank.co.jp/', ['bank_transfer', 'zengin']),
  si('jp-jcb', 'JCB', 'JP', 'JCB', 'card_network', 'jcb', '#0B4EA2', 'https://www.global.jcb/', ['cards']),
  si('jp-rakuten', 'RAKUTEN', 'JP', 'Rakuten Pay / Bank', 'digital_bank', 'rakuten', '#BF0000', 'https://www.rakuten-bank.co.jp/', ['wallet', 'digital_bank']),
  pending('jp-paypay', 'PAYPAY', 'JP', 'PayPay', 'mobile_wallet', 'PP', 'https://paypay.ne.jp/', ['wallet', 'merchant_api'], 'Official logo requires PayPay merchant brand authorization.'),

  // ===================== CHINA (CN) =====================
  si('cn-alipay', 'ALIPAY', 'CN', 'Alipay', 'mobile_wallet', 'alipay', '#1677FF', 'https://www.alipay.com/', ['wallet', 'cross_border']),
  si('cn-wechat', 'WECHAT_PAY', 'CN', 'WeChat Pay', 'mobile_wallet', 'wechat', '#07C160', 'https://pay.weixin.qq.com/', ['wallet', 'cross_border']),
  local('cn-unionpay', 'UNIONPAY', 'CN', 'UnionPay', 'card_network', '/assets/bank-logos/cn-unionpay.svg', 'local_svg', 'File:UnionPay logo.svg', 'Public domain / Wikidata P154', 'https://www.unionpayintl.com/', ['cards']),

  // ===================== BRAZIL (BR) =====================
  si('br-nubank', 'NUBANK', 'BR', 'Nubank', 'neobank', 'nubank', '#820AD1', 'https://nubank.com.br/', ['digital_bank', 'pix']),
  local('br-itau', 'ITAU', 'BR', 'Itaú Unibanco', 'commercial_bank', '/assets/bank-logos/br-itau.svg', 'local_svg', 'File:Banco Itaú logo.svg', 'Public domain', 'https://www.itau.com.br/', ['bank_transfer', 'pix']),
  local('br-bradesco', 'BRADESCO', 'BR', 'Banco Bradesco', 'commercial_bank', '/assets/bank-logos/br-bradesco.svg', 'local_svg', 'File:Banco Bradesco logo.svg', 'Public domain', 'https://www.bradesco.com.br/', ['bank_transfer', 'pix']),
  si('br-pix', 'PIX', 'BR', 'Pix Instant Payment', 'instant_payment', 'pix', '#77B6A8', 'https://www.bcb.gov.br/estabilidadefinanceira/pix', ['pix', 'instant_payment']),
  si('br-mercadopago', 'MERCADO_PAGO', 'BR', 'Mercado Pago', 'mobile_wallet', 'mercadopago', '#00B1EA', 'https://www.mercadopago.com.br/', ['wallet', 'cards']),
  si('br-picpay', 'PICPAY', 'BR', 'PicPay', 'mobile_wallet', 'picpay', '#21C25E', 'https://picpay.com/', ['wallet', 'pix']),

  // ===================== SINGAPORE (SG) =====================
  pending('sg-dbs', 'DBS', 'SG', 'DBS Bank', 'commercial_bank', 'DBS', 'https://www.dbs.com.sg/', ['bank_transfer', 'fast', 'paynow'], 'Official logo requires DBS Bank brand portal authorization.'),
  local('sg-ocbc', 'OCBC', 'SG', 'OCBC Bank', 'commercial_bank', '/assets/bank-logos/sg-ocbc.png', 'local_png', 'File:OCBC Bank logo.png', 'Public domain', 'https://www.ocbc.com/', ['bank_transfer', 'fast', 'paynow']),
  local('sg-uob', 'UOB', 'SG', 'United Overseas Bank (UOB)', 'commercial_bank', '/assets/bank-logos/sg-uob.svg', 'local_svg', 'File:UOB Logo (2022).svg', 'Public domain', 'https://www.uobgroup.com/', ['bank_transfer', 'fast', 'paynow']),
  si('sg-grab', 'GRABPAY', 'SG', 'GrabPay', 'mobile_wallet', 'grab', '#00B14F', 'https://www.grab.com/sg/pay/', ['wallet']),
  pending('sg-paynow', 'PAYNOW', 'SG', 'PayNow Corporate', 'instant_payment', 'PN', 'https://www.abs.org.sg/consumer-banking/pay-now', ['paynow', 'instant_payment'], 'Official logo requires Association of Banks in Singapore (ABS) permission.'),

  // ===================== MALAYSIA (MY) =====================
  local('my-cimb', 'CIMB', 'MY', 'CIMB Bank', 'commercial_bank', '/assets/bank-logos/my-cimb.svg', 'local_svg', 'File:CIMB Group Logo.svg', 'Public domain', 'https://www.cimb.com.my/', ['bank_transfer', 'duitnow', 'fpx']),
  pending('my-maybank', 'MAYBANK', 'MY', 'Maybank', 'commercial_bank', 'MBB', 'https://www.maybank2u.com.my/', ['bank_transfer', 'duitnow', 'fpx'], 'Official logo requires Maybank brand portal authorization.'),
  pending('my-duitnow', 'DUITNOW', 'MY', 'DuitNow QR / FPX', 'instant_payment', 'DN', 'https://www.duitnow.my/', ['duitnow', 'fpx', 'instant_payment'], 'Official logo requires PayNet Malaysia brand authorization.'),

  // ===================== INDONESIA (ID) =====================
  local('id-bca', 'BCA', 'ID', 'Bank Central Asia (BCA)', 'private_bank', '/assets/bank-logos/id-bca.svg', 'local_svg', 'File:Bank Central Asia.svg', 'Public domain', 'https://www.bca.co.id/', ['bank_transfer', 'bi_fast', 'va']),
  local('id-mandiri', 'MANDIRI', 'ID', 'Bank Mandiri', 'government_bank', '/assets/bank-logos/id-mandiri.svg', 'local_svg', 'File:Bank Mandiri logo 2016.svg', 'Public domain', 'https://www.bankmandiri.co.id/', ['bank_transfer', 'bi_fast', 'va']),
  local('id-bri', 'BRI', 'ID', 'Bank Rakyat Indonesia (BRI)', 'government_bank', '/assets/bank-logos/id-bri.svg', 'local_svg', 'File:BRI 2025 (with full name).svg', 'Public domain', 'https://www.bri.co.id/', ['bank_transfer', 'bi_fast', 'va']),
  local('id-bni', 'BNI', 'ID', 'Bank Negara Indonesia (BNI)', 'government_bank', '/assets/bank-logos/id-bni.svg', 'local_svg', 'File:Bank Negara Indonesia logo (2004).svg', 'Public domain', 'https://www.bni.co.id/', ['bank_transfer', 'bi_fast', 'va']),
  si('id-gojek', 'GOPAY', 'ID', 'GoPay (Gojek)', 'mobile_wallet', 'gojek', '#00AA13', 'https://gopay.co.id/', ['wallet', 'qris']),
  si('id-shopeepay', 'SHOPEEPAY', 'ID', 'ShopeePay', 'mobile_wallet', 'shopee', '#EE4D2D', 'https://shopeepay.co.id/', ['wallet', 'qris']),
  pending('id-qris', 'QRIS', 'ID', 'QRIS (National QR Standard)', 'instant_payment', 'QRIS', 'https://www.bi.go.id/', ['qris', 'instant_payment'], 'Official QRIS mark requires Bank Indonesia / ASPI merchant kit.'),

  // ===================== BANGLADESH (BD) =====================
  local('bd-bkash', 'BKASH', 'BD', 'bKash', 'mobile_wallet', '/assets/bank-logos/bd-bkash.svg', 'local_svg', 'File:BKash Logo (bangla).svg', 'Public domain / Wikimedia Commons', 'https://www.bkash.com/', ['wallet', 'merchant_api']),
  pending('bd-nagad', 'NAGAD', 'BD', 'Nagad', 'mobile_wallet', 'NG', 'https://nagad.com.bd/', ['wallet', 'merchant_api'], 'Official logo requires Nagad merchant brand authorization.'),

  // ===================== TURKEY (TR) =====================
  local('tr-isbank', 'ISBANK', 'TR', 'Türkiye İş Bankası', 'commercial_bank', '/assets/bank-logos/tr-isbank.svg', 'local_svg', 'File:Türkiye İş Bankası logo.svg', 'Public domain', 'https://www.isbank.com.tr/', ['bank_transfer', 'fast', 'eft']),
  local('tr-akbank', 'AKBANK', 'TR', 'Akbank', 'private_bank', '/assets/bank-logos/tr-akbank.svg', 'local_svg', 'File:Akbank logo 2025.svg', 'Public domain', 'https://www.akbank.com/', ['bank_transfer', 'fast', 'eft']),
  local('tr-garanti', 'GARANTI', 'TR', 'Garanti BBVA', 'private_bank', '/assets/bank-logos/tr-garanti.svg', 'local_svg', 'File:Garanti Bankası Logo.svg', 'Public domain / Wikidata P154', 'https://www.garantibbva.com.tr/', ['bank_transfer', 'fast', 'eft']),

  // ===================== SOUTH AFRICA (ZA) =====================
  local('za-capitec', 'CAPITEC', 'ZA', 'Capitec Bank', 'commercial_bank', '/assets/bank-logos/za-capitec.svg', 'local_svg', 'File:Capitec Bank logo.svg', 'Public domain', 'https://www.capitecbank.co.za/', ['bank_transfer', 'eft', 'payshap']),
  local('za-absa', 'ABSA', 'ZA', 'Absa Bank', 'commercial_bank', '/assets/bank-logos/za-absa.svg', 'local_svg', 'File:Absa Logo.svg', 'Public domain', 'https://www.absa.africa/', ['bank_transfer', 'eft', 'payshap']),
  pending('za-fnb', 'FNB', 'ZA', 'First National Bank (FNB)', 'commercial_bank', 'FNB', 'https://www.fnb.co.za/', ['bank_transfer', 'eft', 'payshap'], 'Official South Africa FNB logo requires FirstRand brand authorization (ambiguous Wikimedia file excluded).'),
  pending('za-standard-bank', 'STANDARD_BANK', 'ZA', 'Standard Bank', 'commercial_bank', 'SBSA', 'https://www.standardbank.co.za/', ['bank_transfer', 'eft', 'payshap'], 'Official logo requires Standard Bank brand portal authorization.'),
  pending('za-payshap', 'PAYSHAP', 'ZA', 'PayShap', 'instant_payment', 'PS', 'https://www.payshap.co.za/', ['payshap', 'instant_payment'], 'Official logo requires BankservAfrica PayShap brand kit.'),

  // ===================== SWITZERLAND (CH) =====================
  local('ch-ubs', 'UBS', 'CH', 'UBS', 'private_bank', '/assets/bank-logos/ch-ubs.png', 'local_png', 'File:UBS Logo.png', 'Public domain', 'https://www.ubs.com/', ['bank_transfer', 'sepa', 'sic']),

  // ===================== NETHERLANDS (NL) =====================
  local('nl-abn-amro', 'ABN_AMRO', 'NL', 'ABN AMRO', 'commercial_bank', '/assets/bank-logos/nl-abn-amro.svg', 'local_svg', 'File:ABN AMRO logo.svg', 'Public domain', 'https://www.abnamro.com/', ['bank_transfer', 'sepa', 'ideal']),
  si('nl-bunq', 'BUNQ', 'NL', 'bunq', 'neobank', 'bunq', '#3394D7', 'https://www.bunq.com/', ['digital_bank', 'sepa', 'ideal']),

  // ===================== SPAIN (ES) =====================
  local('es-santander', 'SANTANDER', 'ES', 'Banco Santander', 'commercial_bank', '/assets/bank-logos/es-santander.svg', 'local_svg', 'File:Banco Santander Logotipo.svg', 'Public domain', 'https://www.santander.com/', ['bank_transfer', 'sepa']),
  local('es-bbva', 'BBVA', 'ES', 'BBVA', 'commercial_bank', '/assets/bank-logos/es-bbva.svg', 'local_svg', 'File:BBVA logo 2025.svg', 'Public domain', 'https://www.bbva.com/', ['bank_transfer', 'sepa']),
  si('es-caixabank', 'CAIXABANK', 'ES', 'CaixaBank', 'commercial_bank', 'caixabank', '#007EAE', 'https://www.caixabank.es/', ['bank_transfer', 'sepa']),

  // ===================== ITALY (IT) =====================
  local('it-unicredit', 'UNICREDIT', 'IT', 'UniCredit', 'commercial_bank', '/assets/bank-logos/it-unicredit.svg', 'local_svg', 'File:Unicredit logo.svg', 'Public domain', 'https://www.unicreditgroup.eu/', ['bank_transfer', 'sepa']),
  local('it-intesa', 'INTESA', 'IT', 'Intesa Sanpaolo', 'commercial_bank', '/assets/bank-logos/it-intesa.svg', 'local_svg', 'File:Intesa Sanpaolo - logo (Italy, 2007-).svg', 'Public domain', 'https://www.intesasanpaolo.com/', ['bank_transfer', 'sepa']),

  // ===================== NORDICS (SE / NO) =====================
  local('se-nordea', 'NORDEA', 'SE', 'Nordea', 'commercial_bank', '/assets/bank-logos/se-nordea.svg', 'local_svg', 'File:Nordea.svg', 'Public domain', 'https://www.nordea.com/', ['bank_transfer', 'sepa']),
  local('se-swedbank', 'SWEDBANK', 'SE', 'Swedbank', 'savings_bank', '/assets/bank-logos/se-swedbank.svg', 'local_svg', 'File:Swedbank wordmark.svg', 'Public domain', 'https://www.swedbank.com/', ['bank_transfer', 'sepa']),
  si('se-klarna', 'KLARNA', 'SE', 'Klarna', 'payment_processor', 'klarna', '#FFB3C7', 'https://www.klarna.com/', ['bnpl', 'cards']),
  local('no-dnb', 'DNB', 'NO', 'DNB Bank', 'commercial_bank', '/assets/bank-logos/no-dnb.svg', 'local_svg', 'File:DNB Logo.svg', 'Public domain', 'https://www.dnb.no/', ['bank_transfer', 'sepa']),

  // ===================== SOUTH KOREA (KR) =====================
  local('kr-kb', 'KB_KOOKMIN', 'KR', 'KB Kookmin Bank', 'commercial_bank', '/assets/bank-logos/kr-kb.svg', 'local_svg', 'File:KB logo.svg', 'Public domain', 'https://www.kbstar.com/', ['bank_transfer', 'domestic']),
  local('kr-shinhan', 'SHINHAN', 'KR', 'Shinhan Bank', 'commercial_bank', '/assets/bank-logos/kr-shinhan.svg', 'local_svg', 'File:Shinhan Bank Logo (ENG).svg', 'Public domain', 'https://www.shinhan.com/', ['bank_transfer', 'domestic']),

  // ===================== MEXICO (MX) =====================
  local('mx-banamex', 'BANAMEX', 'MX', 'Banamex', 'commercial_bank', '/assets/bank-logos/mx-banamex.svg', 'local_svg', 'File:Banamex.svg', 'Public domain', 'https://www.banamex.com/', ['bank_transfer', 'spei']),

  // ===================== EGYPT (EG) =====================
  local('eg-nbe', 'NBE', 'EG', 'National Bank of Egypt (NBE)', 'national_bank', '/assets/bank-logos/eg-nbe.svg', 'local_svg', 'File:National Bank of Egypt.svg', 'Public domain', 'https://www.nbe.com.eg/', ['bank_transfer', 'instapay']),

  // ===================== NIGERIA (NG) =====================
  local('ng-gtbank', 'GTBANK', 'NG', 'Guaranty Trust Bank (GTBank)', 'commercial_bank', '/assets/bank-logos/ng-gtbank.svg', 'local_svg', 'File:Logo GuarantyTrustBank.svg', 'Public domain', 'https://www.gtbank.com/', ['bank_transfer', 'nip']),
  local('ng-access', 'ACCESS_NG', 'NG', 'Access Bank', 'commercial_bank', '/assets/bank-logos/ng-access.png', 'local_png', 'File:Accessbank1.png', 'CC BY-SA 4.0', 'https://www.accessbankplc.com/', ['bank_transfer', 'nip']),

  // ===================== QATAR (QA) & KUWAIT (KW) =====================
  local('qa-qnb', 'QNB', 'QA', 'Qatar National Bank (QNB)', 'national_bank', '/assets/bank-logos/qa-qnb.svg', 'local_svg', 'File:QNB Logo.svg', 'Public domain', 'https://www.qnb.com/', ['bank_transfer', 'swift']),
  local('kw-nbk', 'NBK', 'KW', 'National Bank of Kuwait (NBK)', 'national_bank', '/assets/bank-logos/kw-nbk.svg', 'local_svg', 'File:NBK.svg', 'Public domain', 'https://www.nbk.com/', ['bank_transfer', 'knet']),

  // ===================== POLAND (PL) =====================
  local('pl-pko', 'PKO_BP', 'PL', 'PKO Bank Polski', 'national_bank', '/assets/bank-logos/pl-pko.svg', 'local_svg', 'File:PKO BP logo 2026.svg', 'Public domain', 'https://www.pkobp.pl/', ['bank_transfer', 'sepa', 'blik']),

  // ===================== NEW ZEALAND (NZ) =====================
  local('nz-kiwibank', 'KIWIBANK', 'NZ', 'Kiwibank', 'government_bank', '/assets/bank-logos/nz-kiwibank.svg', 'local_svg', 'File:Kiwibank Logo.svg', 'Public domain', 'https://www.kiwibank.co.nz/', ['bank_transfer', 'eft']),
  local('nz-bnz', 'BNZ', 'NZ', 'Bank of New Zealand (BNZ)', 'commercial_bank', '/assets/bank-logos/nz-bnz.svg', 'local_svg', 'File:Bank of New Zealand 2008 new logo.svg', 'Public domain', 'https://www.bnz.co.nz/', ['bank_transfer', 'eft']),

  // ===================== GLOBAL NETWORKS, WALLETS & PROCESSORS =====================
  si('global-google-pay', 'GOOGLE_PAY', 'GLOBAL', 'Google Pay', 'mobile_wallet', 'googlepay', '#4285F4', 'https://pay.google.com/', ['express_wallet']),
  si('global-apple-pay', 'APPLE_PAY', 'GLOBAL', 'Apple Pay', 'mobile_wallet', 'applepay', '#000000', 'https://www.apple.com/apple-pay/', ['express_wallet'], { darkModeHex: '#FFFFFF' }),
  si('global-samsung-pay', 'SAMSUNG_PAY', 'GLOBAL', 'Samsung Pay', 'mobile_wallet', 'samsungpay', '#1428A0', 'https://www.samsung.com/samsung-pay/', ['express_wallet']),
  si('global-paypal', 'PAYPAL', 'GLOBAL', 'PayPal', 'international_payment', 'paypal', '#002991', 'https://www.paypal.com/', ['checkout', 'wallet']),
  si('global-stripe', 'STRIPE', 'GLOBAL', 'Stripe', 'payment_processor', 'stripe', '#635BFF', 'https://stripe.com/', ['cards', 'wallets']),
  si('global-adyen', 'ADYEN', 'GLOBAL', 'Adyen', 'payment_processor', 'adyen', '#0ABF53', 'https://www.adyen.com/', ['cards', 'local_methods']),
  si('global-visa', 'VISA', 'GLOBAL', 'Visa', 'card_network', 'visa', '#1A1F71', 'https://www.visa.com/', ['cards']),
  si('global-mastercard', 'MASTERCARD', 'GLOBAL', 'Mastercard', 'card_network', 'mastercard', '#EB001B', 'https://www.mastercard.com/', ['cards']),
  si('global-amex', 'AMEX', 'GLOBAL', 'American Express', 'card_network', 'americanexpress', '#2E77BC', 'https://www.americanexpress.com/', ['cards']),
  si('global-discover', 'DISCOVER', 'GLOBAL', 'Discover', 'card_network', 'discover', '#FF6000', 'https://www.discover.com/', ['cards']),
  si('global-payoneer', 'PAYONEER', 'GLOBAL', 'Payoneer', 'international_payment', 'payoneer', '#FF4800', 'https://www.payoneer.com/', ['cross_border']),
  si('global-westernunion', 'WESTERN_UNION', 'GLOBAL', 'Western Union', 'international_payment', 'westernunion', '#FFDD00', 'https://www.westernunion.com/', ['remittance']),
  si('global-moneygram', 'MONEYGRAM', 'GLOBAL', 'MoneyGram', 'international_payment', 'moneygram', '#DA291C', 'https://www.moneygram.com/', ['remittance']),
  si('global-coinbase', 'COINBASE', 'GLOBAL', 'Coinbase Commerce', 'payment_processor', 'coinbase', '#0052FF', 'https://www.coinbase.com/commerce', ['crypto']),
  si('global-bitcoin', 'BTC', 'GLOBAL', 'Bitcoin', 'international_payment', 'bitcoin', '#F7931A', 'https://bitcoin.org/', ['crypto']),
  si('global-ethereum', 'ETH', 'GLOBAL', 'Ethereum', 'international_payment', 'ethereum', '#3C3C3D', 'https://ethereum.org/', ['crypto']),
  si('global-tether', 'USDT', 'GLOBAL', 'Tether (USDT)', 'international_payment', 'tether', '#50AF95', 'https://tether.to/', ['crypto']),
  si('global-solana', 'SOL', 'GLOBAL', 'Solana', 'international_payment', 'solana', '#9945FF', 'https://solana.com/', ['crypto']),
  si('global-braintree', 'BRAINTREE', 'GLOBAL', 'Braintree', 'payment_processor', 'braintree', '#000000', 'https://www.braintreepayments.com/', ['cards'], { darkModeHex: '#FFFFFF' }),
  si('global-square', 'SQUARE', 'GLOBAL', 'Square', 'payment_processor', 'square', '#3E4348', 'https://squareup.com/', ['cards'], { darkModeHex: '#FFFFFF' }),
  si('global-afterpay', 'AFTERPAY', 'GLOBAL', 'Afterpay', 'payment_processor', 'afterpay', '#B2FCE4', 'https://www.afterpay.com/', ['bnpl']),
];

const BY_ID = new Map<string, BankInstitutionRecord>();
const BY_COUNTRY_CODE = new Map<string, BankInstitutionRecord>();
const BY_GLOBAL_CODE = new Map<string, BankInstitutionRecord>();

for (const inst of BANK_INSTITUTIONS) {
  BY_ID.set(inst.id, inst);
  BY_COUNTRY_CODE.set(`${inst.countryCode}:${inst.code.toUpperCase()}`, inst);
  if (inst.countryCode === 'GLOBAL') {
    BY_GLOBAL_CODE.set(inst.code.toUpperCase(), inst);
  }
}

export function getBankInstitutionById(id?: string | null): BankInstitutionRecord | undefined {
  if (!id) return undefined;
  return BY_ID.get(id.trim());
}

/**
 * Resolves a bank/provider deterministically by country code + stable provider code
 * (or global provider code such as GOOGLE_PAY, APPLE_PAY, PAYPAL, STRIPE).
 * Never uses fuzzy text matching against unrelated institutions.
 */
export function getBankInstitutionByCode(
  countryCode?: string | null,
  code?: string | null,
): BankInstitutionRecord | undefined {
  if (!code) return undefined;
  const upperCode = code.trim().toUpperCase();
  const upperCountry = (countryCode || '').trim().toUpperCase();

  if (upperCountry) {
    const exact = BY_COUNTRY_CODE.get(`${upperCountry}:${upperCode}`);
    if (exact) return exact;
  }

  // Known cross-country global identifiers
  if (upperCode.startsWith('GOOGLE_PAY')) return BY_ID.get('global-google-pay');
  if (upperCode.startsWith('APPLE_PAY')) return BY_ID.get('global-apple-pay');
  if (upperCode.startsWith('PAYPAL')) return BY_ID.get('global-paypal');
  if (upperCode.startsWith('STRIPE')) return BY_ID.get('global-stripe');
  if (upperCode.includes('CARDS_')) return BY_ID.get('global-visa');
  if (upperCode === 'CRYPTO') return BY_ID.get('global-bitcoin');

  return BY_GLOBAL_CODE.get(upperCode);
}

export function getInstitutionsForCountry(countryCode?: string | null): BankInstitutionRecord[] {
  const upper = (countryCode || 'US').trim().toUpperCase();
  return BANK_INSTITUTIONS.filter((i) => i.countryCode === upper);
}

export interface CountryLogoCoverage {
  countryCode: string;
  total: number;
  verified: number;
  pending: number;
  coveragePercent: number;
}

export interface GlobalLogoCoverageReport {
  totalInstitutions: number;
  verifiedCount: number;
  pendingCount: number;
  verifiedPercent: number;
  countriesCovered: number;
  byCountry: CountryLogoCoverage[];
  pendingAssets: Array<{
    id: string;
    countryCode: string;
    name: string;
    category: InstitutionCategory;
    website: string;
    reason: string;
  }>;
}

export function getLogoCoverageReport(): GlobalLogoCoverageReport {
  const map = new Map<string, { total: number; verified: number; pending: number }>();
  let verifiedCount = 0;
  let pendingCount = 0;
  const pendingAssets: GlobalLogoCoverageReport['pendingAssets'] = [];

  for (const inst of BANK_INSTITUTIONS) {
    const entry = map.get(inst.countryCode) ?? { total: 0, verified: 0, pending: 0 };
    entry.total += 1;
    if (inst.verificationStatus === 'verified_official') {
      entry.verified += 1;
      verifiedCount += 1;
    } else {
      entry.pending += 1;
      pendingCount += 1;
      pendingAssets.push({
        id: inst.id,
        countryCode: inst.countryCode,
        name: inst.name,
        category: inst.category,
        website: inst.website,
        reason: inst.asset.type === 'unavailable' ? inst.asset.reason : 'Pending authorized artwork.',
      });
    }
    map.set(inst.countryCode, entry);
  }

  const byCountry: CountryLogoCoverage[] = Array.from(map.entries())
    .map(([countryCode, c]) => ({
      countryCode,
      total: c.total,
      verified: c.verified,
      pending: c.pending,
      coveragePercent: c.total > 0 ? Math.round((c.verified / c.total) * 100) : 0,
    }))
    .sort((a, b) => a.countryCode.localeCompare(b.countryCode));

  const totalInstitutions = BANK_INSTITUTIONS.length;
  return {
    totalInstitutions,
    verifiedCount,
    pendingCount,
    verifiedPercent: totalInstitutions > 0 ? Math.round((verifiedCount / totalInstitutions) * 100) : 0,
    countriesCovered: byCountry.filter((c) => c.countryCode !== 'GLOBAL').length,
    byCountry,
    pendingAssets,
  };
}
