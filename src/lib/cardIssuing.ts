export type CardEdition = 'standard' | 'premium';

export type CardApplicationStatus =
  | 'pending_issuer_onboarding'
  | 'kyc_required'
  | 'under_review'
  | 'approved'
  | 'issued'
  | 'declined'
  | 'cancelled';

export type CardKycStatus =
  | 'not_started'
  | 'pending_provider'
  | 'verified'
  | 'action_required';

export type CardState =
  | 'not_issued'
  | 'inactive'
  | 'active'
  | 'frozen'
  | 'reported_lost'
  | 'reported_stolen'
  | 'replacement_requested'
  | 'cancelled';

export interface CardEditionSpec {
  id: CardEdition;
  name: string;
  tagline: string;
  material: string;
  annualFeeLabel: string;
  defaultDailyLimitUsdCents: number;
  maxDailyLimitUsdCents: number;
  defaultMonthlyLimitUsdCents: number;
  maxMonthlyLimitUsdCents: number;
  highlights: string[];
  eligibilityNote: string;
}

export const CARD_EDITIONS: Record<CardEdition, CardEditionSpec> = {
  standard: {
    id: 'standard',
    name: 'VINTORA STANDARD',
    tagline: 'Everyday heritage access for shopping, groceries, dining, and global checkout.',
    material: 'Brushed Espresso-Bronze Composite',
    annualFeeLabel: 'Pricing pending approved issuing partner schedule',
    defaultDailyLimitUsdCents: 100000, // $1,000
    maxDailyLimitUsdCents: 500000, // $5,000
    defaultMonthlyLimitUsdCents: 500000, // $5,000
    maxMonthlyLimitUsdCents: 2500000, // $25,000
    highlights: [
      'Designed for VINTORA Marketplace, Fresh, and Food everyday purchases',
      'Online, contactless, and international spend control preferences',
      'Instant card freeze, loss reporting, and replacement workflow support',
      'Real-time security alerts and monthly statement notification controls',
    ],
    eligibilityNote:
      'Card issuance requires an approved issuing partner, completed KYC verification, and local market regulatory authorization.',
  },
  premium: {
    id: 'premium',
    name: 'VINTORA PREMIUM',
    tagline: 'Elevated obsidian & brushed-gold edition crafted for private atelier members and international travel.',
    material: 'Obsidian Alloy with Brushed Antique-Gold Foil Edge',
    annualFeeLabel: 'Membership & issuer schedule pending program approval',
    defaultDailyLimitUsdCents: 500000, // $5,000
    maxDailyLimitUsdCents: 2500000, // $25,000
    defaultMonthlyLimitUsdCents: 2000000, // $20,000
    maxMonthlyLimitUsdCents: 10000000, // $100,000
    highlights: [
      'Higher configurable daily & monthly spending limit ceilings once issued',
      'Priority global concierge support and dedicated replacement handling',
      'Enhanced international travel & ATM withdrawal permission controls',
      'Exclusive obsidian-and-gold presentation designed for VINTORA Elite tiers',
    ],
    eligibilityNote:
      'Subject to approved issuing partner underwriting, enhanced identity verification (KYC/AML), and regional availability.',
  },
};

export interface CardIssuingCapabilities {
  issuerConfigured: boolean;
  issuerProvider: 'none' | 'stripe_issuing' | 'marqeta' | 'lithic';
  issuerStatusLabel: string;
  issuerStatusDetail: string;
  kycProviderConfigured: boolean;
  kycProviderName: string;
  walletLedgerConnected: boolean;
  walletStatusDetail: string;
  supportedNow: string[];
  pendingIssuerActions: string[];
  missingRequirements: string[];
}

export function getCardIssuingCapabilities(): CardIssuingCapabilities {
  const hasStripeIssuing =
    Boolean(process.env['STRIPE_ISSUING_SECRET_KEY']?.trim()) ||
    (Boolean(process.env['STRIPE_SECRET_KEY']?.trim()) &&
      process.env['STRIPE_ISSUING_ENABLED']?.trim().toLowerCase() === 'true');
  const hasMarqeta =
    Boolean(process.env['MARQETA_APP_TOKEN']?.trim()) &&
    Boolean(process.env['MARQETA_ADMIN_TOKEN']?.trim());
  const hasLithic = Boolean(process.env['LITHIC_API_KEY']?.trim());

  const issuerProvider: CardIssuingCapabilities['issuerProvider'] = hasStripeIssuing
    ? 'stripe_issuing'
    : hasMarqeta
      ? 'marqeta'
      : hasLithic
        ? 'lithic'
        : 'none';
  const issuerConfigured = issuerProvider !== 'none';

  const kycProviderConfigured = Boolean(
    process.env['KYC_PROVIDER_API_KEY']?.trim() ||
      process.env['STRIPE_IDENTITY_ENABLED']?.trim().toLowerCase() === 'true',
  );
  const kycProviderName = kycProviderConfigured
    ? process.env['KYC_PROVIDER_NAME']?.trim() || 'Connected KYC Provider'
    : 'Not connected';

  const missingRequirements: string[] = [];
  if (!issuerConfigured) {
    missingRequirements.push(
      'Approved card-issuing partner credentials (Stripe Issuing, Marqeta, or Lithic)',
    );
  }
  if (!kycProviderConfigured) {
    missingRequirements.push(
      'Regulated KYC / identity verification provider integration (no ID documents collected until live)',
    );
  }
  missingRequirements.push(
    'Program bank / sponsor agreement, BIN sponsorship, and regional regulatory authorization',
  );
  missingRequirements.push(
    'VINTORA Wallet stored-value ledger connection (not yet provisioned in this environment)',
  );

  return {
    issuerConfigured,
    issuerProvider,
    issuerStatusLabel: issuerConfigured
      ? `Connected (${issuerProvider.replace('_', ' ')})`
      : 'Awaiting Issuing Partner Integration',
    issuerStatusDetail: issuerConfigured
      ? 'Card-issuing API credentials are detected on the server. Live card issuance still requires program bank approval and completed KYC verification.'
      : 'No card-issuing partner credentials are configured on this server. Applications, notification settings, and spending-control preferences are stored securely in PostgreSQL, and no virtual or physical cards are issued or simulated.',
    kycProviderConfigured,
    kycProviderName,
    walletLedgerConnected: false,
    walletStatusDetail:
      'VINTORA Wallet balance ledger is not yet provisioned. Currently connected wallet records cover checkout express wallets (Google Pay / Apple Pay) only.',
    supportedNow: [
      'Submit and track VINTORA Standard or Premium card applications',
      'Request identity verification (KYC) readiness status',
      'Pre-configure spending limits and transaction permission preferences',
      'Manage card notification preferences',
      'Report lost/compromised interest, request replacement review, or cancel pending applications',
      'Inspect complete card application & security activity log',
    ],
    pendingIssuerActions: [
      'View full card number, expiry, and CVV via ephemeral issuer iframe/token',
      'Activate a physical or virtual issued card',
      'Live issuer-level freeze / unfreeze of active PAN',
      'Real-time cleared & pending card settlement transactions',
    ],
    missingRequirements,
  };
}

export const APPLICATION_STATUS_META: Record<
  CardApplicationStatus,
  { label: string; tone: 'neutral' | 'amber' | 'green' | 'red' }
> = {
  pending_issuer_onboarding: { label: 'Pending Issuer Integration', tone: 'amber' },
  kyc_required: { label: 'KYC Verification Required', tone: 'amber' },
  under_review: { label: 'Under Review', tone: 'neutral' },
  approved: { label: 'Approved', tone: 'green' },
  issued: { label: 'Issued', tone: 'green' },
  declined: { label: 'Declined', tone: 'red' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};

export const CARD_STATE_META: Record<
  CardState,
  { label: string; tone: 'neutral' | 'amber' | 'green' | 'red' }
> = {
  not_issued: { label: 'Not Issued', tone: 'amber' },
  inactive: { label: 'Inactive — Awaiting Activation', tone: 'amber' },
  active: { label: 'Active', tone: 'green' },
  frozen: { label: 'Frozen', tone: 'neutral' },
  reported_lost: { label: 'Reported Lost', tone: 'red' },
  reported_stolen: { label: 'Reported Compromised', tone: 'red' },
  replacement_requested: { label: 'Replacement Requested', tone: 'amber' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
};
