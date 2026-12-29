export type CryptoAssetSymbol = 'BTC' | 'ETH' | 'USDC' | 'USDT' | 'LTC' | 'SOL';

export type CryptoNetworkId =
  | 'bitcoin'
  | 'ethereum'
  | 'polygon'
  | 'arbitrum'
  | 'base'
  | 'tron'
  | 'litecoin'
  | 'solana';

export type CryptoTxStatus =
  | 'awaiting_payment'
  | 'payment_detected'
  | 'confirmation_pending'
  | 'confirmed'
  | 'underpaid'
  | 'overpaid'
  | 'expired'
  | 'failed'
  | 'refunded'
  | 'manual_review_required';

export type CryptoEligibilityState =
  | 'eligible_pending_provider'
  | 'restricted_review'
  | 'prohibited';

export interface CryptoNetworkOption {
  id: CryptoNetworkId;
  label: string;
  tokenStandard: string;
  requiredConfirmations: number;
  avgConfirmationMins: string;
  feeEstimateNote: string;
  explorerLabel: string;
  uriScheme: string;
  addressPattern: string;
  warning: string;
}

export interface CryptoAssetDefinition {
  symbol: CryptoAssetSymbol;
  name: string;
  coingeckoId: string;
  decimals: number;
  isStablecoin: boolean;
  networks: CryptoNetworkOption[];
}

export interface CryptoStatusMeta {
  label: string;
  tone: 'pending' | 'progress' | 'confirmed' | 'warning' | 'danger' | 'neutral';
  description: string;
}

export const CRYPTO_TX_STATUS_META: Record<CryptoTxStatus, CryptoStatusMeta> = {
  awaiting_payment: {
    label: 'Awaiting Payment',
    tone: 'pending',
    description: 'Waiting for the verified payment processor to detect an incoming on-chain transfer.',
  },
  payment_detected: {
    label: 'Payment Detected',
    tone: 'progress',
    description: 'A transfer was spotted on the blockchain mempool. Do not close or resubmit payment.',
  },
  confirmation_pending: {
    label: 'Confirmation Pending',
    tone: 'progress',
    description: 'Awaiting the required number of immutable blockchain confirmations before order confirmation.',
  },
  confirmed: {
    label: 'Confirmed',
    tone: 'confirmed',
    description: 'Payment fully verified by the provider webhook and required network confirmations.',
  },
  underpaid: {
    label: 'Underpaid',
    tone: 'warning',
    description: 'Received amount is below the quoted total. Order remains on hold pending top-up or refund review.',
  },
  overpaid: {
    label: 'Overpaid',
    tone: 'warning',
    description: 'Received amount exceeded the quoted total. Excess balance requires refund verification.',
  },
  expired: {
    label: 'Expired',
    tone: 'danger',
    description: 'The quoted exchange-rate window expired before payment was detected.',
  },
  failed: {
    label: 'Failed',
    tone: 'danger',
    description: 'The payment request failed verification or was rejected by the processor.',
  },
  refunded: {
    label: 'Refunded',
    tone: 'neutral',
    description: 'A verified refund transaction has been completed on-chain.',
  },
  manual_review_required: {
    label: 'Manual Review Required',
    tone: 'warning',
    description: 'Flagged for compliance, sanctions/AML, or amount reconciliation review before fulfillment.',
  },
};

export const CRYPTO_ASSETS: CryptoAssetDefinition[] = [
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    coingeckoId: 'bitcoin',
    decimals: 8,
    isStablecoin: false,
    networks: [
      {
        id: 'bitcoin',
        label: 'Bitcoin Mainnet',
        tokenStandard: 'Native BTC',
        requiredConfirmations: 2,
        avgConfirmationMins: '20–40 min',
        feeEstimateNote: 'Variable Bitcoin miner fee (paid by sender wallet)',
        explorerLabel: 'Mempool / Blockstream',
        uriScheme: 'bitcoin',
        addressPattern: '^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$',
        warning: 'Send ONLY native BTC on Bitcoin Mainnet. Wrapped BTC (WBTC, BTCB) sent to a Bitcoin address will be permanently lost.',
      },
    ],
  },
  {
    symbol: 'ETH',
    name: 'Ethereum',
    coingeckoId: 'ethereum',
    decimals: 6,
    isStablecoin: false,
    networks: [
      {
        id: 'ethereum',
        label: 'Ethereum Mainnet',
        tokenStandard: 'Native ETH',
        requiredConfirmations: 12,
        avgConfirmationMins: '3–6 min',
        feeEstimateNote: 'Ethereum gas fee (paid by sender wallet)',
        explorerLabel: 'Etherscan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Send ONLY native ETH on Ethereum Mainnet. Do NOT send over BSC, Tron, or exchange-only chains.',
      },
      {
        id: 'base',
        label: 'Base Mainnet',
        tokenStandard: 'Base ETH',
        requiredConfirmations: 15,
        avgConfirmationMins: '1–2 min',
        feeEstimateNote: 'Low L2 gas fee (paid by sender wallet)',
        explorerLabel: 'BaseScan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Ensure your wallet is switched to Base Mainnet — Ethereum L1 and Base addresses look identical but are NOT interchangeable.',
      },
      {
        id: 'arbitrum',
        label: 'Arbitrum One',
        tokenStandard: 'Arbitrum ETH',
        requiredConfirmations: 15,
        avgConfirmationMins: '1–2 min',
        feeEstimateNote: 'Low L2 gas fee (paid by sender wallet)',
        explorerLabel: 'Arbiscan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Ensure your wallet is switched to Arbitrum One. Transfers sent over another EVM chain cannot be auto-recovered.',
      },
    ],
  },
  {
    symbol: 'USDC',
    name: 'USD Coin',
    coingeckoId: 'usd-coin',
    decimals: 2,
    isStablecoin: true,
    networks: [
      {
        id: 'ethereum',
        label: 'Ethereum (ERC-20)',
        tokenStandard: 'ERC-20',
        requiredConfirmations: 12,
        avgConfirmationMins: '3–6 min',
        feeEstimateNote: 'Ethereum ERC-20 gas fee',
        explorerLabel: 'Etherscan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Send ONLY ERC-20 USDC on Ethereum Mainnet. Do NOT send Polygon USDC or USDT to this invoice.',
      },
      {
        id: 'polygon',
        label: 'Polygon PoS',
        tokenStandard: 'Polygon USDC',
        requiredConfirmations: 32,
        avgConfirmationMins: '1–2 min',
        feeEstimateNote: 'Very low Polygon network fee',
        explorerLabel: 'PolygonScan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Send ONLY native USDC on Polygon PoS. Ethereum Mainnet and Polygon are NOT interchangeable.',
      },
      {
        id: 'base',
        label: 'Base (Native USDC)',
        tokenStandard: 'Base ERC-20',
        requiredConfirmations: 15,
        avgConfirmationMins: '1–2 min',
        feeEstimateNote: 'Low Base L2 network fee',
        explorerLabel: 'BaseScan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Send ONLY USDC on the Base network. Wrong-network transfers may be unrecoverable.',
      },
      {
        id: 'arbitrum',
        label: 'Arbitrum One',
        tokenStandard: 'Arbitrum ERC-20',
        requiredConfirmations: 15,
        avgConfirmationMins: '1–2 min',
        feeEstimateNote: 'Low Arbitrum L2 network fee',
        explorerLabel: 'Arbiscan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Send ONLY USDC on Arbitrum One. Never assume 0x addresses work across different networks.',
      },
    ],
  },
  {
    symbol: 'USDT',
    name: 'Tether USD',
    coingeckoId: 'tether',
    decimals: 2,
    isStablecoin: true,
    networks: [
      {
        id: 'ethereum',
        label: 'Ethereum (ERC-20)',
        tokenStandard: 'ERC-20',
        requiredConfirmations: 12,
        avgConfirmationMins: '3–6 min',
        feeEstimateNote: 'Ethereum ERC-20 gas fee',
        explorerLabel: 'Etherscan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Send ONLY USDT (ERC-20) on Ethereum Mainnet. Do NOT send TRC-20 USDT to an Ethereum address.',
      },
      {
        id: 'tron',
        label: 'Tron (TRC-20)',
        tokenStandard: 'TRC-20',
        requiredConfirmations: 20,
        avgConfirmationMins: '1–3 min',
        feeEstimateNote: 'Tron TRX energy / bandwidth fee',
        explorerLabel: 'TronScan',
        uriScheme: 'tron',
        addressPattern: '^T[1-9A-HJ-NP-Za-km-z]{33}$',
        warning: 'Send ONLY USDT (TRC-20) on the Tron network. ERC-20 and TRC-20 are completely separate blockchains.',
      },
      {
        id: 'polygon',
        label: 'Polygon PoS',
        tokenStandard: 'Polygon USDT',
        requiredConfirmations: 32,
        avgConfirmationMins: '1–2 min',
        feeEstimateNote: 'Very low Polygon network fee',
        explorerLabel: 'PolygonScan',
        uriScheme: 'ethereum',
        addressPattern: '^0x[a-fA-F0-9]{40}$',
        warning: 'Send ONLY USDT on Polygon PoS. Wrong-network transfers may be permanently lost.',
      },
    ],
  },
  {
    symbol: 'LTC',
    name: 'Litecoin',
    coingeckoId: 'litecoin',
    decimals: 6,
    isStablecoin: false,
    networks: [
      {
        id: 'litecoin',
        label: 'Litecoin Mainnet',
        tokenStandard: 'Native LTC',
        requiredConfirmations: 6,
        avgConfirmationMins: '10–20 min',
        feeEstimateNote: 'Low Litecoin miner fee',
        explorerLabel: 'Blockchair / Litecoinspace',
        uriScheme: 'litecoin',
        addressPattern: '^(ltc1[ac-hj-np-z02-9]{11,71}|[LM3][a-km-zA-HJ-NP-Z1-9]{26,33})$',
        warning: 'Send ONLY native LTC on Litecoin Mainnet. Do NOT send Bitcoin or wrapped LTC.',
      },
    ],
  },
  {
    symbol: 'SOL',
    name: 'Solana',
    coingeckoId: 'solana',
    decimals: 5,
    isStablecoin: false,
    networks: [
      {
        id: 'solana',
        label: 'Solana Mainnet',
        tokenStandard: 'Native SOL',
        requiredConfirmations: 32,
        avgConfirmationMins: '< 1 min',
        feeEstimateNote: 'Minimal Solana transaction fee',
        explorerLabel: 'Solscan',
        uriScheme: 'solana',
        addressPattern: '^[1-9A-HJ-NP-Za-km-z]{32,44}$',
        warning: 'Send ONLY native SOL on Solana Mainnet (not SPL tokens or wrapped SOL).',
      },
    ],
  },
];

// Conservative country-level regulatory & sanctions eligibility matrix.
// Unknown jurisdictions default to 'restricted_review' (fail-safe compliance posture).
const PROHIBITED_CRYPTO_COUNTRIES = new Set([
  'CN', 'BD', 'PK', 'DZ', 'MA', 'NP', 'BO', 'EG', 'IQ', 'QA', 'TN', 'AF', 'VN',
  'KP', 'IR', 'SY', 'CU', 'RU', 'BY',
]);

const REGULATED_ELIGIBLE_CRYPTO_COUNTRIES = new Set([
  'US', 'GB', 'CA', 'AU', 'DE', 'FR', 'NL', 'ES', 'IT', 'CH', 'SG', 'JP',
  'AE', 'BR', 'ZA', 'MY', 'ID', 'TR', 'NZ', 'KR', 'HK', 'PT', 'SE', 'NO',
  'DK', 'FI', 'IE', 'AT', 'BE', 'PL', 'MX', 'AR', 'CZ', 'LU', 'EE', 'LT', 'LV',
]);

const REVIEW_REQUIRED_CRYPTO_COUNTRIES: Record<string, string> = {
  IN: 'Cryptocurrency commerce in India requires FIU-IND compliant provider onboarding and applicable VDA tax handling.',
  SA: 'Saudi Arabian banking rules restrict direct retail crypto merchant settlement pending licensed approval.',
};

export interface CryptoCountryEligibility {
  countryCode: string;
  state: CryptoEligibilityState;
  allowed: boolean;
  reason: string;
  requiresAmlScreening: boolean;
  providerNotice: string;
}

export function getCryptoEligibilityForCountry(countryCode: string): CryptoCountryEligibility {
  const code = (countryCode || 'US').trim().toUpperCase();

  if (PROHIBITED_CRYPTO_COUNTRIES.has(code)) {
    return {
      countryCode: code,
      state: 'prohibited',
      allowed: false,
      reason: `Cryptocurrency checkout is disabled for ${code} due to local regulatory prohibitions, banking restrictions, or sanctions compliance controls.`,
      requiresAmlScreening: true,
      providerNotice: 'Unavailable in this jurisdiction.',
    };
  }

  if (REVIEW_REQUIRED_CRYPTO_COUNTRIES[code]) {
    return {
      countryCode: code,
      state: 'restricted_review',
      allowed: false,
      reason: REVIEW_REQUIRED_CRYPTO_COUNTRIES[code]!,
      requiresAmlScreening: true,
      providerNotice: 'Requires regional legal approval and licensed local PSP onboarding.',
    };
  }

  if (REGULATED_ELIGIBLE_CRYPTO_COUNTRIES.has(code)) {
    return {
      countryCode: code,
      state: 'eligible_pending_provider',
      allowed: true,
      reason: `Eligible jurisdiction for non-custodial cryptocurrency payments via a licensed merchant processor (subject to AML/sanctions screening and provider approval).`,
      requiresAmlScreening: true,
      providerNotice: 'Requires live Coinbase Commerce or NOWPayments merchant credentials.',
    };
  }

  return {
    countryCode: code,
    state: 'restricted_review',
    allowed: false,
    reason: `Cryptocurrency checkout is paused for ${code} until legal, merchant-entity, and sanctions eligibility are formally verified.`,
    requiresAmlScreening: true,
    providerNotice: 'Legal & provider availability review required for this country.',
  };
}

export function findCryptoAssetAndNetwork(
  symbol: string,
  networkId: string,
): { asset: CryptoAssetDefinition; network: CryptoNetworkOption } | null {
  const upper = symbol.trim().toUpperCase();
  const net = networkId.trim().toLowerCase();
  const asset = CRYPTO_ASSETS.find((a) => a.symbol === upper);
  if (!asset) return null;
  const network = asset.networks.find((n) => n.id === net);
  if (!network) return null;
  return { asset, network };
}

export function validateCryptoAddressFormat(
  symbol: string,
  networkId: string,
  address: string,
): boolean {
  const pair = findCryptoAssetAndNetwork(symbol, networkId);
  if (!pair) return false;
  try {
    return new RegExp(pair.network.addressPattern).test(address.trim());
  } catch {
    return false;
  }
}

export function formatCryptoAmount(usdCents: number, rateUsdPerCoin: number, decimals: number): string {
  if (!Number.isFinite(rateUsdPerCoin) || rateUsdPerCoin <= 0) return '0';
  const raw = usdCents / 100 / rateUsdPerCoin;
  return raw.toFixed(Math.min(8, Math.max(2, decimals))).replace(/\.?0+$/, '') || '0';
}
