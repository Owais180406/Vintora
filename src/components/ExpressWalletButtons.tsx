import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Lock, Smartphone } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { apiFetch, safeReadJson } from '../lib/apiClient.ts';
import { BankLogo } from './BankLogo.tsx';
import { VintoraWordmark } from './VintoraLogo.tsx';

interface GooglePayConfig {
  configured: boolean;
  environment: 'TEST' | 'PRODUCTION';
  merchantId: string | null;
  merchantName: string;
  gateway: string | null;
  gatewayMerchantId: string | null;
  allowedCardNetworks: string[];
  allowedAuthMethods: string[];
  countryCode: string;
  currencyCode: string;
  missingCredentials: string[];
}

interface ApplePayConfig {
  configured: boolean;
  merchantIdentifier: string | null;
  displayName: string;
  supportedNetworks: string[];
  merchantCapabilities: string[];
  countryCode: string;
  currencyCode: string;
  domainVerificationUrl: string;
  domainVerificationConfigured: boolean;
  certificateConfigured: boolean;
  processorConfigured: boolean;
  missingCredentials: string[];
}

interface ExpressWalletButtonsProps {
  walletType: 'google_pay' | 'apple_pay';
  countryCode: string;
  currency: string;
  amountUsdCents: number;
  orderNumber?: string;
  onPaymentVerified?: (processorTxId: string) => void;
}

declare global {
  interface Window {
    google?: {
      payments?: {
        api?: {
          PaymentsClient: new (opts: { environment: 'TEST' | 'PRODUCTION' }) => {
            isReadyToPay: (req: unknown) => Promise<{ result: boolean }>;
            loadPaymentData: (req: unknown) => Promise<{
              paymentMethodData?: {
                tokenizationData?: { token?: string };
                info?: { cardNetwork?: string; cardDetails?: string };
              };
            }>;
          };
        };
      };
    };
    ApplePaySession?: {
      canMakePayments: () => boolean;
      STATUS_SUCCESS: number;
      STATUS_FAILURE: number;
      new (version: number, request: unknown): {
        onvalidatemerchant: ((event: { validationURL: string }) => void) | null;
        onpaymentauthorized: ((event: {
          payment: {
            token: {
              paymentData: unknown;
              paymentMethod?: { network?: string; displayName?: string };
            };
          };
        }) => void) | null;
        oncancel: (() => void) | null;
        completeMerchantValidation: (session: unknown) => void;
        completePayment: (status: number) => void;
        abort: () => void;
        begin: () => void;
      };
    };
  }
}

function loadGooglePayScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.payments?.api?.PaymentsClient) return Promise.resolve(true);
  return new Promise((resolve) => {
    const existing = document.querySelector('script[src="https://pay.google.com/gp/p/js/pay.js"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.google?.payments?.api?.PaymentsClient)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://pay.google.com/gp/p/js/pay.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.google?.payments?.api?.PaymentsClient));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export function ExpressWalletButtons({
  walletType,
  countryCode,
  currency,
  amountUsdCents,
  orderNumber,
  onPaymentVerified,
}: ExpressWalletButtonsProps) {
  const [gpayCfg, setGpayCfg] = useState<GooglePayConfig | null>(null);
  const [appleCfg, setAppleCfg] = useState<ApplePayConfig | null>(null);
  const [deviceSupported, setDeviceSupported] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setMessage(null);
    setDeviceSupported(null);

    if (walletType === 'google_pay') {
      apiFetch(
        `/api/payments/google-pay/config?country=${encodeURIComponent(countryCode)}&currency=${encodeURIComponent(currency)}`,
      )
        .then((r) => (r.ok ? safeReadJson<GooglePayConfig>(r) : null))
        .then(async (cfg: GooglePayConfig | null) => {
          if (cancelled || !cfg) return;
          setGpayCfg(cfg);
          const loaded = await loadGooglePayScript();
          if (cancelled) return;
          if (!loaded || !window.google?.payments?.api?.PaymentsClient) {
            setDeviceSupported(false);
            return;
          }
          try {
            const client = new window.google.payments.api.PaymentsClient({ environment: cfg.environment });
            const ready = await client.isReadyToPay({
              apiVersion: 2,
              apiVersionMinor: 0,
              allowedPaymentMethods: [
                {
                  type: 'CARD',
                  parameters: {
                    allowedAuthMethods: cfg.allowedAuthMethods,
                    allowedCardNetworks: cfg.allowedCardNetworks,
                  },
                },
              ],
            });
            if (!cancelled) setDeviceSupported(Boolean(ready.result));
          } catch {
            if (!cancelled) setDeviceSupported(false);
          }
        })
        .catch(() => {
          if (!cancelled) setDeviceSupported(false);
        });
    } else {
      apiFetch(
        `/api/payments/apple-pay/config?country=${encodeURIComponent(countryCode)}&currency=${encodeURIComponent(currency)}`,
      )
        .then((r) => (r.ok ? safeReadJson<ApplePayConfig>(r) : null))
        .then((cfg: ApplePayConfig | null) => {
          if (cancelled || !cfg) return;
          setAppleCfg(cfg);
          const canPay =
            typeof window !== 'undefined' &&
            Boolean(window.ApplePaySession && typeof window.ApplePaySession.canMakePayments === 'function' && window.ApplePaySession.canMakePayments());
          setDeviceSupported(canPay);
        })
        .catch(() => {
          if (!cancelled) setDeviceSupported(false);
        });
    }

    return () => {
      cancelled = true;
    };
  }, [walletType, countryCode, currency]);

  const handleGooglePay = async () => {
    if (!gpayCfg || !gpayCfg.configured || !orderNumber || !window.google?.payments?.api?.PaymentsClient) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const client = new window.google.payments.api.PaymentsClient({ environment: gpayCfg.environment });
      const paymentData = await client.loadPaymentData({
        apiVersion: 2,
        apiVersionMinor: 0,
        merchantInfo: {
          merchantId: gpayCfg.merchantId || undefined,
          merchantName: gpayCfg.merchantName,
        },
        transactionInfo: {
          totalPriceStatus: 'FINAL',
          totalPrice: (amountUsdCents / 100).toFixed(2),
          currencyCode: 'USD',
          countryCode: gpayCfg.countryCode,
        },
        allowedPaymentMethods: [
          {
            type: 'CARD',
            parameters: {
              allowedAuthMethods: gpayCfg.allowedAuthMethods,
              allowedCardNetworks: gpayCfg.allowedCardNetworks,
            },
            tokenizationSpecification: {
              type: 'PAYMENT_GATEWAY',
              parameters: {
                gateway: gpayCfg.gateway!,
                gatewayMerchantId: gpayCfg.gatewayMerchantId!,
              },
            },
          },
        ],
      });

      const token = paymentData.paymentMethodData?.tokenizationData?.token ?? '';
      if (!token) throw new Error('Google Pay did not return a payment token.');
      const res = await authFetch('/api/payments/google-pay/authorize', {
        method: 'POST',
        body: JSON.stringify({
          orderNumber,
          paymentToken: token,
          cardNetwork: paymentData.paymentMethodData?.info?.cardNetwork ?? '',
          cardLast4: paymentData.paymentMethodData?.info?.cardDetails ?? '',
          idempotencyKey: `gpay_${orderNumber}_${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Google Pay server verification failed.');
      setMessage('Google Pay payment verified and confirmed by server.');
      onPaymentVerified?.(String(data.processorTxId ?? ''));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Pay cancelled or failed.';
      setError(msg.includes('CANCELED') ? 'Google Pay payment was cancelled.' : msg);
    } finally {
      setBusy(false);
    }
  };

  const handleApplePay = () => {
    if (!appleCfg || !appleCfg.configured || !orderNumber || !window.ApplePaySession) return;
    setError(null);
    setMessage(null);
    setBusy(true);

    const session = new window.ApplePaySession(3, {
      countryCode: appleCfg.countryCode,
      currencyCode: 'USD',
      merchantCapabilities: appleCfg.merchantCapabilities,
      supportedNetworks: appleCfg.supportedNetworks,
      total: {
        label: appleCfg.displayName,
        amount: (amountUsdCents / 100).toFixed(2),
      },
    });

    session.onvalidatemerchant = async (event) => {
      try {
        const res = await authFetch('/api/payments/apple-pay/validate-merchant', {
          method: 'POST',
          body: JSON.stringify({
            validationURL: event.validationURL,
            initiativeContext: window.location.hostname,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Merchant validation failed.');
        session.completeMerchantValidation(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Apple Pay merchant validation failed.');
        setBusy(false);
        session.abort();
      }
    };

    session.onpaymentauthorized = async (event) => {
      try {
        const res = await authFetch('/api/payments/apple-pay/authorize', {
          method: 'POST',
          body: JSON.stringify({
            orderNumber,
            paymentToken: JSON.stringify(event.payment.token.paymentData),
            cardNetwork: event.payment.token.paymentMethod?.network ?? '',
            cardLast4: event.payment.token.paymentMethod?.displayName ?? '',
            idempotencyKey: `apay_${orderNumber}_${Date.now()}`,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          session.completePayment(window.ApplePaySession!.STATUS_FAILURE);
          throw new Error(data.error || 'Apple Pay verification failed.');
        }
        session.completePayment(window.ApplePaySession!.STATUS_SUCCESS);
        setMessage('Apple Pay payment verified and confirmed by server.');
        onPaymentVerified?.(String(data.processorTxId ?? ''));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Apple Pay authorization failed.');
      } finally {
        setBusy(false);
      }
    };

    session.oncancel = () => {
      setBusy(false);
      setMessage('Apple Pay sheet cancelled.');
    };

    session.begin();
  };

  const isGoogle = walletType === 'google_pay';
  const cfg = isGoogle ? gpayCfg : appleCfg;
  const readyToRenderRealButton = Boolean(cfg?.configured && deviceSupported && orderNumber);

  return (
    <div className="p-4 rounded-[6px] border border-[#C9A46B]/45 bg-[#FCFBF8] dark:bg-[#171310] space-y-3 text-xs">
      <div className="flex items-start gap-3">
        <BankLogo
          institutionId={isGoogle ? 'global-google-pay' : 'global-apple-pay'}
          size="sm"
        />
        <div className="space-y-1">
          <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
            {isGoogle ? 'Google Pay — Official Web & Android Integration' : 'Apple Pay — Official Web & iOS PassKit Integration'}
          </p>
          <p className="text-[11px] text-[#4E433A] dark:text-[#CBBFAE]">
            Device / browser capability:{' '}
            <strong>
              {deviceSupported === null
                ? 'Checking compatibility...'
                : deviceSupported
                  ? 'Compatible browser / device detected'
                  : isGoogle
                    ? 'Google Pay API unavailable in this browser'
                    : 'Requires Safari on iPhone, iPad, or Mac with Apple Pay'}
            </strong>
          </p>
          <p className="text-[11px] text-[#4E433A] dark:text-[#CBBFAE]">
            Merchant &amp; processor status:{' '}
            <strong>{cfg?.configured ? 'Configured' : 'Awaiting Merchant Credentials / Verification'}</strong>
          </p>
        </div>
      </div>

      {!cfg?.configured && cfg && cfg.missingCredentials.length > 0 && (
        <div className="p-3 rounded-[4px] bg-[#EDE4D4]/75 dark:bg-[#241D17] border border-[#C9A46B]/35 text-[11px] text-[#3C3026] dark:text-[#D6CBB9] flex items-start gap-2">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#8A653A] dark:text-[#DFC08A]" />
          <p>
            To activate live {isGoogle ? 'Google Pay' : 'Apple Pay'} charges, configure:{' '}
            <span className="font-mono text-[10px]">{cfg.missingCredentials.join(', ')}</span>.
            No simulated or decorative payment button is shown when unconfigured.
          </p>
        </div>
      )}

      {readyToRenderRealButton && (
        <button
          type="button"
          disabled={busy}
          onClick={isGoogle ? () => void handleGooglePay() : handleApplePay}
          className="px-6 py-3 rounded-[4px] bg-[#000000] text-white font-semibold text-sm hover:bg-[#1E1E1E] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          {busy
            ? 'Opening Wallet...'
            : isGoogle
              ? 'Pay with Google Pay'
              : 'Pay with Apple Pay'}
        </button>
      )}

      {message && (
        <p className="flex items-center gap-1.5 text-[11px] text-[#2C5E44] dark:text-[#8FD1AE]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          {message}
        </p>
      )}
      {error && (
        <p className="text-[11px] text-[#8E2D24] dark:text-[#F09A91]">{error}</p>
      )}

      <p className="flex items-center gap-1.5 text-[10px] text-[#706256] dark:text-[#A89A8A]">
        <Lock className="w-3 h-3 shrink-0" />
        Tokens are verified strictly on the server against your database order total. <VintoraWordmark /> never stores raw card numbers or CVVs.
      </p>
    </div>
  );
}
