import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  ExternalLink,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { apiFetch } from '../lib/apiClient.ts';
import {
  CRYPTO_ASSETS,
  CRYPTO_TX_STATUS_META,
  type CryptoAssetSymbol,
  type CryptoCountryEligibility,
  type CryptoNetworkId,
  type CryptoTxStatus,
} from '../lib/cryptoRegistry.ts';
import { VintoraLogo } from './VintoraLogo.tsx';

interface CryptoDirectoryAsset {
  symbol: CryptoAssetSymbol;
  name: string;
  decimals: number;
  isStablecoin: boolean;
  usdRate: number | null;
  estimatedAmount: string | null;
  rateAvailable: boolean;
  networks: Array<{
    id: CryptoNetworkId;
    label: string;
    tokenStandard: string;
    requiredConfirmations: number;
    avgConfirmationMins: string;
    feeEstimateNote: string;
    explorerLabel: string;
    warning: string;
  }>;
}

interface CryptoDirectoryResponse {
  countryCode: string;
  eligibility: CryptoCountryEligibility;
  providerConfigured: boolean;
  activeProvider: string | null;
  missingCredentials: string[];
  rateSource: string;
  ratesLive: boolean;
  rateQuotedAt: string;
  rateExpiresAt: string;
  quoteValidityMins: number;
  assets: CryptoDirectoryAsset[];
}

interface CryptoIntentRecord {
  id: number;
  provider: string;
  providerChargeId: string | null;
  assetSymbol: string;
  network: string;
  fiatAmountUsdCents: number;
  cryptoAmountExpected: string;
  exchangeRateUsd: string;
  paymentAddress: string;
  hostedUrl: string;
  paymentUri: string;
  status: CryptoTxStatus;
  requiredConfirmations: number;
  receivedConfirmations: number;
  txHash: string | null;
  amountReceived: string;
  expiresAt: string;
  rateExpiresAt: string;
}

interface CryptoRefundRecord {
  id: number;
  originalTxRef: string;
  assetSymbol: string;
  network: string;
  refundEligibility: string;
  refundAmountCrypto: string;
  refundAmountUsdCents: number;
  destinationAddress: string;
  destinationVerified: boolean;
  applicableFeeNote: string;
  exchangeRateTreatment: string;
  refundTxRef: string;
  status: string;
  createdAt: string;
}

interface CryptoCheckoutPanelProps {
  countryCode: string;
  amountUsdCents: number;
  orderNumber?: string;
  mode?: 'preview' | 'settlement';
  onSelectionChange?: (selection: { asset: CryptoAssetSymbol; network: CryptoNetworkId }) => void;
  onPaymentConfirmed?: () => void;
}

export function CryptoCheckoutPanel({
  countryCode,
  amountUsdCents,
  orderNumber,
  mode = 'preview',
  onSelectionChange,
  onPaymentConfirmed,
}: CryptoCheckoutPanelProps) {
  const [directory, setDirectory] = useState<CryptoDirectoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedAsset, setSelectedAsset] = useState<CryptoAssetSymbol>('USDC');
  const [selectedNetwork, setSelectedNetwork] = useState<CryptoNetworkId>('polygon');
  const [intent, setIntent] = useState<CryptoIntentRecord | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [refunds, setRefunds] = useState<CryptoRefundRecord[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [refundAddress, setRefundAddress] = useState('');
  const [refundNotice, setRefundNotice] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadDirectory = async () => {
    setLoading(true);
    try {
      const res = await apiFetch(
        `/api/payments/crypto/directory?country=${encodeURIComponent(countryCode)}&amountUsdCents=${Math.max(0, Math.round(amountUsdCents))}`,
      );
      if (!res.ok) throw new Error('Unable to load cryptocurrency rates.');
      const data = (await res.json()) as CryptoDirectoryResponse;
      setDirectory(data);
    } catch {
      setDirectory(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDirectory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countryCode, amountUsdCents]);

  // Countdown tick for rate/invoice expiration
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Poll existing crypto intent when orderNumber is available
  useEffect(() => {
    if (!orderNumber) return;
    let cancelled = false;
    const poll = async () => {
      try {
        const res = await authFetch(`/api/payments/crypto/intents/${encodeURIComponent(orderNumber)}`);
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as {
          intent?: CryptoIntentRecord | null;
          qrDataUrl?: string | null;
          refunds?: CryptoRefundRecord[];
        };
        if (cancelled) return;
        if (data.intent) {
          setIntent(data.intent);
          setQrDataUrl(data.qrDataUrl ?? null);
          if (data.intent.status === 'confirmed' && onPaymentConfirmed) {
            onPaymentConfirmed();
          }
        }
        if (Array.isArray(data.refunds)) setRefunds(data.refunds);
      } catch {
        // ignore transient poll failure
      }
    };
    void poll();
    const timer = window.setInterval(() => void poll(), 12000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [orderNumber, onPaymentConfirmed]);

  const assets = directory?.assets ?? CRYPTO_ASSETS.map((a) => ({
    ...a,
    usdRate: null,
    estimatedAmount: null,
    rateAvailable: false,
  }));

  const currentAsset = useMemo(
    () => assets.find((a) => a.symbol === selectedAsset) ?? assets[0]!,
    [assets, selectedAsset],
  );

  const currentNetwork = useMemo(
    () => currentAsset.networks.find((n) => n.id === selectedNetwork) ?? currentAsset.networks[0]!,
    [currentAsset, selectedNetwork],
  );

  useEffect(() => {
    if (!currentAsset.networks.some((n) => n.id === selectedNetwork)) {
      const nextNet = currentAsset.networks[0]!.id;
      setSelectedNetwork(nextNet);
      onSelectionChange?.({ asset: currentAsset.symbol, network: nextNet });
    } else {
      onSelectionChange?.({ asset: currentAsset.symbol, network: selectedNetwork });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAsset.symbol, selectedNetwork]);

  const expiryTargetMs = intent
    ? new Date(intent.expiresAt).getTime()
    : directory?.rateExpiresAt
      ? new Date(directory.rateExpiresAt).getTime()
      : 0;
  const remainingSec = expiryTargetMs ? Math.max(0, Math.floor((expiryTargetMs - nowMs) / 1000)) : 0;
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  const handleCreateInvoice = async () => {
    if (!orderNumber) return;
    setBusy(true);
    setError(null);
    try {
      const res = await authFetch('/api/payments/crypto/intents', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber,
          assetSymbol: currentAsset.symbol,
          network: currentNetwork.id,
          idempotencyKey: `crp_${orderNumber}_${currentAsset.symbol}_${currentNetwork.id}_${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not initialize cryptocurrency invoice.');
      }
      setIntent(data.intent as CryptoIntentRecord);
      setQrDataUrl(data.qrDataUrl ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start crypto payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyAddress = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard refusal
    }
  };

  const handleRequestRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!intent) return;
    setError(null);
    setRefundNotice(null);
    try {
      const res = await authFetch('/api/payments/crypto/refunds', {
        method: 'POST',
        body: JSON.stringify({
          cryptoIntentId: intent.id,
          destinationAddress: refundAddress.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit refund request.');
      setRefunds((prev) => [data.refund as CryptoRefundRecord, ...prev]);
      setRefundAddress('');
      setRefundNotice('Refund request submitted for destination verification and review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Refund request failed.');
    }
  };

  if (loading && !directory) {
    return (
      <div className="p-4 rounded-[6px] border border-[#DCD2C2] dark:border-[#3D3027] text-xs text-[#706256] dark:text-[#A89A8A]">
        Checking jurisdiction eligibility &amp; live cryptocurrency rates...
      </div>
    );
  }

  // Country-restricted jurisdiction block
  if (directory && !directory.eligibility.allowed) {
    return (
      <div className="p-4 rounded-[6px] border border-[#8E2D24]/40 bg-[#F9EFEE] dark:bg-[#2E1917] text-xs space-y-2">
        <div className="flex items-start gap-2 text-[#8E2D24] dark:text-[#F09A91]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Cryptocurrency Payments Unavailable in {directory.countryCode}
            </p>
            <p className="mt-1 leading-relaxed">{directory.eligibility.reason}</p>
          </div>
        </div>
        <p className="text-[11px] text-[#706256] dark:text-[#CBBFAE]">
          Please select an eligible bank, card, mobile wallet, or Cash on Delivery method for this jurisdiction.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-5 rounded-[6px] border border-[#C9A46B]/45 bg-[#FCFBF8] dark:bg-[#171310] space-y-4 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E6DDD0] dark:border-[#2C241E] pb-3">
        <div className="flex items-center gap-2">
          <Coins className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
          <div>
            <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <span>Non-Custodial Cryptocurrency Checkout</span>
              <VintoraLogo tone="dark" size="xs" className="dark:hidden" />
              <VintoraLogo tone="gold" size="xs" className="hidden dark:inline-block" />
            </p>
            <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
              Zero private keys or seed phrases collected · Verified provider callbacks only
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDirectory()}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] text-[11px] text-[#4E433A] dark:text-[#CBBFAE] hover:border-[#C9A46B]"
        >
          <RefreshCw className="w-3 h-3" />
          Refresh Rate
        </button>
      </div>

      {/* Asset Selector */}
      <div className="space-y-2">
        <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
          1. Select Verified Cryptocurrency
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {assets.map((asset) => {
            const active = asset.symbol === currentAsset.symbol;
            return (
              <button
                key={asset.symbol}
                type="button"
                onClick={() => setSelectedAsset(asset.symbol)}
                className={`p-2.5 rounded-[4px] border text-left transition-colors ${
                  active
                    ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#2A2018] text-[#16120F] dark:text-[#F7F3EC]'
                    : 'border-[#DCD2C2] dark:border-[#3D3027] bg-white dark:bg-[#14110E] text-[#4E433A] dark:text-[#CBBFAE]'
                }`}
              >
                <p className="font-bold text-xs">{asset.symbol}</p>
                <p className="text-[10px] text-[#706256] dark:text-[#A89A8A] truncate">{asset.name}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Network Selector (Strictly Separate) */}
      <div className="space-y-2">
        <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
          2. Select Exact Blockchain Network (Not Interchangeable)
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {currentAsset.networks.map((net) => {
            const active = net.id === currentNetwork.id;
            return (
              <button
                key={net.id}
                type="button"
                onClick={() => setSelectedNetwork(net.id)}
                className={`p-3 rounded-[4px] border text-left transition-colors ${
                  active
                    ? 'border-[#C9A46B] bg-[#EDE4D4] dark:bg-[#2A2018]'
                    : 'border-[#DCD2C2] dark:border-[#3D3027] bg-white dark:bg-[#14110E]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">{net.label}</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#16120F] text-[#DFC08A] dark:bg-[#C9A46B] dark:text-[#16120F]">
                    {net.tokenStandard}
                  </span>
                </div>
                <p className="text-[10px] text-[#706256] dark:text-[#A89A8A] mt-1">
                  {net.requiredConfirmations} conf. · ~{net.avgConfirmationMins} · {net.feeEstimateNote}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Prominent Wrong-Network Warning */}
      <div className="p-3 rounded-[4px] border border-[#B5651D]/45 bg-[#FFF6EA] dark:bg-[#2A1D12] text-[#78350F] dark:text-[#FCD34D] flex items-start gap-2 text-[11px]">
        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong>Network Protection Warning:</strong> {currentNetwork.warning}
        </p>
      </div>

      {/* Live Rate & Quote Window */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
        <div className="p-3 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027]">
          <p className="text-[#706256] dark:text-[#A89A8A]">Estimated Total ({currentAsset.symbol})</p>
          <p className="font-bold text-sm tabular-nums text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
            {currentAsset.estimatedAmount
              ? `${currentAsset.estimatedAmount} ${currentAsset.symbol}`
              : 'Rate unavailable'}
          </p>
          <p className="text-[10px] text-[#706256] dark:text-[#A89A8A]">
            Settlement ref: ${(amountUsdCents / 100).toFixed(2)} USD
          </p>
        </div>
        <div className="p-3 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027]">
          <p className="text-[#706256] dark:text-[#A89A8A]">Spot Conversion Rate</p>
          <p className="font-semibold tabular-nums text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
            {currentAsset.usdRate ? `1 ${currentAsset.symbol} ≈ $${currentAsset.usdRate.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : 'Unavailable'}
          </p>
          <p className="text-[10px] text-[#706256] dark:text-[#A89A8A]">
            Source: {directory?.ratesLive ? 'CoinGecko Live USD' : 'Waiting for rate feed'}
          </p>
        </div>
        <div className="p-3 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027]">
          <p className="text-[#706256] dark:text-[#A89A8A]">Quote Validity Window</p>
          <p className="font-semibold tabular-nums text-[#16120F] dark:text-[#F7F3EC] mt-0.5 inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#8A653A] dark:text-[#DFC08A]" />
            {mm}:{ss}
          </p>
          <p className="text-[10px] text-[#706256] dark:text-[#A89A8A]">15-minute lock at invoice time</p>
        </div>
      </div>

      {error && (
        <p className="p-3 rounded-[4px] border border-[#8E2D24]/40 bg-[#F9EFEE] dark:bg-[#2E1917] text-[#8E2D24] dark:text-[#F09A91] text-[11px]">
          {error}
        </p>
      )}

      {/* Provider Status / Active Invoice */}
      {!directory?.providerConfigured && !intent && (
        <div className="p-4 rounded-[6px] border border-[#C9A46B]/50 bg-[#EDE4D4]/75 dark:bg-[#241D17] space-y-1.5 text-[11px]">
          <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
            Verified Processor Credentials Required Before Live Address Generation
          </p>
          <p className="text-[#4E433A] dark:text-[#D6CBB9] leading-relaxed">
            No live payment address or QR code is generated in this preview because neither{' '}
            <span className="font-mono text-[10px]">COINBASE_COMMERCE_API_KEY</span> nor{' '}
            <span className="font-mono text-[10px]">NOWPAYMENTS_API_KEY</span> is configured on the server.
            Screenshots or manually typed transaction hashes are never accepted as proof of payment.
          </p>
        </div>
      )}

      {mode === 'settlement' && orderNumber && directory?.providerConfigured && !intent && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreateInvoice()}
          className="vintora-btn-gold w-full sm:w-auto px-6 py-2.5 text-xs"
        >
          {busy ? 'Generating Verified Invoice...' : `Generate ${currentAsset.symbol} (${currentNetwork.label}) Invoice`}
        </button>
      )}

      {/* Active Real Provider Invoice */}
      {intent && (
        <div className="p-4 rounded-[6px] border border-[#C9A46B] bg-white dark:bg-[#14110E] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                Invoice via {intent.provider.replace('_', ' ')}
              </p>
              <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                {intent.cryptoAmountExpected} {intent.assetSymbol} · {intent.network.toUpperCase()}
              </p>
            </div>
            <span className="px-2.5 py-1 rounded-[3px] text-[10px] font-semibold bg-[#EDE4D4] text-[#78532B] border border-[#C9A46B]/50">
              {CRYPTO_TX_STATUS_META[intent.status]?.label ?? intent.status}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
            {qrDataUrl && (
              <div className="sm:col-span-4 flex justify-center">
                <img
                  src={qrDataUrl}
                  alt={`${intent.assetSymbol} ${intent.network} payment QR code`}
                  className="w-40 h-40 rounded border border-[#DCD2C2] bg-white p-1"
                />
              </div>
            )}
            <div className={`${qrDataUrl ? 'sm:col-span-8' : 'sm:col-span-12'} space-y-2.5`}>
              {intent.paymentAddress && (
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-[#706256] dark:text-[#A89A8A]">
                    Verified Payment Address ({intent.network})
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <code className="flex-1 p-2 rounded bg-[#EFE9DF] dark:bg-[#1E1915] text-[11px] break-all">
                      {intent.paymentAddress}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyAddress(intent.paymentAddress)}
                      className="p-2 rounded border border-[#C9A46B] text-[#8A653A] dark:text-[#DFC08A] shrink-0"
                      aria-label="Copy payment address"
                    >
                      {copied ? <CheckCircle2 className="w-4 h-4 text-[#2C5E44]" /> : <Copy className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
              {intent.hostedUrl && (
                <a
                  href={intent.hostedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A653A] dark:text-[#DFC08A] underline"
                >
                  Open Hosted Processor Checkout
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                Confirmations: {intent.receivedConfirmations} / {intent.requiredConfirmations} · Expires in {mm}:{ss}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-[#4E433A] dark:text-[#CBBFAE]">
            {CRYPTO_TX_STATUS_META[intent.status]?.description}
          </p>

          {/* Transparent Crypto Refund Workflow */}
          <form onSubmit={handleRequestRefund} className="pt-3 border-t border-[#E6DDD0] dark:border-[#2C241E] space-y-2.5">
            <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
              Cryptocurrency Refund Request
            </p>
            <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
              Refunds return on <strong>{intent.network}</strong> in <strong>{intent.assetSymbol}</strong> valued against your USD order amount at execution spot rate, minus on-chain network fees.
            </p>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                value={refundAddress}
                onChange={(e) => setRefundAddress(e.target.value)}
                placeholder={`Destination ${intent.assetSymbol} (${intent.network}) wallet address`}
                className="vintora-input flex-1 text-xs dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                required
              />
              <button type="submit" className="vintora-btn-secondary py-2 text-xs shrink-0">
                Request Refund Review
              </button>
            </div>
            {refundNotice && (
              <p className="text-[11px] text-[#2C5E44] dark:text-[#8FD1AE]">{refundNotice}</p>
            )}
            {refunds.length > 0 && (
              <div className="space-y-1.5 pt-1">
                {refunds.map((rf) => (
                  <div key={rf.id} className="p-2.5 rounded bg-[#EFE9DF] dark:bg-[#1E1915] text-[10px] space-y-0.5">
                    <p className="font-semibold">
                      Refund #{rf.id} · {rf.status.replace('_', ' ')} ({rf.refundEligibility})
                    </p>
                    <p>Original ref: {rf.originalTxRef} · {rf.refundAmountCrypto} {rf.assetSymbol} ({rf.network})</p>
                    <p>{rf.applicableFeeNote} {rf.exchangeRateTreatment}</p>
                  </div>
                ))}
              </div>
            )}
          </form>
        </div>
      )}

      {/* Non-custodial & Compliance Footnote */}
      <div className="flex items-start gap-2 text-[10px] text-[#706256] dark:text-[#A89A8A]">
        <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#8A653A] dark:text-[#DFC08A]" />
        <p>
          Supported statuses: Awaiting Payment, Payment Detected, Confirmation Pending, Confirmed, Underpaid, Overpaid, Expired, Failed, Refunded, and Manual Review Required. AML/sanctions screening applies before fulfillment.
        </p>
      </div>
    </div>
  );
}
