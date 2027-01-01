import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Ban,
  Bell,
  Check,
  CheckCircle2,
  EyeOff,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
} from 'lucide-react';
import { apiFetch } from '../lib/apiClient.ts';
import { authFetch } from '../lib/firebase.ts';
import { VintoraLogo, VintoraWordmark, renderVintoraText } from './VintoraLogo.tsx';
import { CardArtwork, VintoraEmvChip, type CardEdition } from './VintoraCardArtwork.tsx';
import { VintoraCardCinema } from './VintoraCardCinema.tsx';
import { AtelierReveal, VINTORA_EASE } from './MotionPrimitives.tsx';
import { getCountryConfig } from '../lib/commerceConfig.ts';
import type { CurrencyCode, UserProfile } from '../types.ts';

interface CardEditionSpec {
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

interface CardIssuingCapabilities {
  issuerConfigured: boolean;
  issuerProvider: string;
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

interface CardApplication {
  id: number;
  applicationRef: string;
  edition: CardEdition;
  countryCode: string;
  currency: string;
  cardholderName: string;
  deliveryAddressId: number | null;
  status: string;
  statusLabel: string;
  kycStatus: string;
  issuerProvider: string;
  cardLast4: string | null;
  cardState: string;
  cardStateLabel: string;
  applicantNote: string;
  statusReason: string;
  kycRequestedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CardControls {
  edition: CardEdition;
  allowOnline: boolean;
  allowInternational: boolean;
  allowContactless: boolean;
  allowAtm: boolean;
  dailyLimitUsdCents: number;
  monthlyLimitUsdCents: number;
  notifTransactions: boolean;
  notifSecurity: boolean;
  notifDeclines: boolean;
  notifLimitAlerts: boolean;
  notifStatements: boolean;
  updatedAt: string | null;
}

interface CardEvent {
  id: number;
  applicationId: number | null;
  edition: CardEdition;
  eventType: string;
  summary: string;
  createdAt: string;
}

interface DeliveryAddrOption {
  id: number;
  label: string;
  city: string;
  countryCode: string;
  isDefaultShipping: boolean;
}

interface VintoraCardsViewProps {
  user: UserProfile | null;
  countryCode: string;
  currency: CurrencyCode;
  onRequireAuth: (message: string) => void;
}

function defaultControls(edition: CardEdition): CardControls {
  return {
    edition,
    allowOnline: true,
    allowInternational: edition === 'premium',
    allowContactless: true,
    allowAtm: false,
    dailyLimitUsdCents: edition === 'premium' ? 500000 : 100000,
    monthlyLimitUsdCents: edition === 'premium' ? 2000000 : 500000,
    notifTransactions: true,
    notifSecurity: true,
    notifDeclines: true,
    notifLimitAlerts: true,
    notifStatements: true,
    updatedAt: null,
  };
}

function statusTextClasses(status: string): string {
  if (status === 'issued' || status === 'approved' || status === 'active' || status === 'verified') {
    return 'text-[#2C5E44] dark:text-[#8FD1AE]';
  }
  if (status === 'cancelled' || status === 'not_started') {
    return 'text-[#6A5E52] dark:text-[#B5A796]';
  }
  if (status === 'declined' || status === 'reported_lost' || status === 'reported_stolen') {
    return 'text-[#8E2D24] dark:text-[#F09A91]';
  }
  return 'text-[#8A653A] dark:text-[#DFC08A]';
}

function fallbackSpec(edition: CardEdition): CardEditionSpec {
  return {
    id: edition,
    name: edition === 'premium' ? 'VINTORA PREMIUM' : 'VINTORA STANDARD',
    tagline:
      edition === 'premium'
        ? 'Piano-obsidian edition accented in 18K antique-gold guilloché engraving and bespoke crest detailing.'
        : 'Deep titanium-charcoal debit card crafted with understated brushed-silver precision for everyday access.',
    material:
      edition === 'premium'
        ? 'Piano-Obsidian Metal · 18K Antique-Gold Edge & Guilloché'
        : 'Brushed Titanium-Charcoal · Satin Silver Engraving',
    annualFeeLabel: 'Pending approved issuing partner schedule',
    defaultDailyLimitUsdCents: edition === 'premium' ? 500000 : 100000,
    maxDailyLimitUsdCents: edition === 'premium' ? 2500000 : 500000,
    defaultMonthlyLimitUsdCents: edition === 'premium' ? 2000000 : 500000,
    maxMonthlyLimitUsdCents: edition === 'premium' ? 10000000 : 2500000,
    highlights: [],
    eligibilityNote:
      'Requires an approved issuing partner, completed KYC verification, and local regulatory authorization.',
  };
}

function formatUsd(cents: number): string {
  return `$${Math.round(cents / 100).toLocaleString('en-US')}`;
}

function FintechToggle({
  checked,
  onChange,
  label,
  description,
  reducedMotion,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description: string;
  reducedMotion: boolean;
}) {
  return (
    <div className="py-3.5 sm:py-4 flex items-center justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">{label}</p>
        <p className="text-xs text-[#6B5D51] dark:text-[#A89A8A] mt-0.5 leading-relaxed">
          {description}
        </p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative shrink-0 w-12 h-7 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C9A46B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF7F2] dark:focus-visible:ring-offset-[#191512] ${
          checked
            ? 'bg-[#1D1611] dark:bg-[#DFC08A] border border-[#C9A46B]/60 dark:border-[#F0D9AA]'
            : 'bg-[#E2D9CB] dark:bg-[#2B231D] border border-[#C9BBA7] dark:border-[#4A3B30]'
        }`}
      >
        <motion.span
          aria-hidden="true"
          animate={{ x: checked ? 22 : 2 }}
          transition={reducedMotion ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 34 }}
          className={`block w-5 h-5 rounded-full shadow-sm ${
            checked
              ? 'bg-[#DFC08A] dark:bg-[#16120F]'
              : 'bg-[#FCFBF8] dark:bg-[#8E7F70]'
          }`}
        />
      </button>
    </div>
  );
}

function LimitSliderField({
  id,
  label,
  valueCents,
  minUsd,
  maxCents,
  stepUsd,
  onChangeCents,
  isPremium,
}: {
  id: string;
  label: string;
  valueCents: number;
  minUsd: number;
  maxCents: number;
  stepUsd: number;
  onChangeCents: (nextCents: number) => void;
  isPremium: boolean;
}) {
  const maxUsd = Math.max(minUsd, Math.round(maxCents / 100));
  const currentUsd = Math.min(maxUsd, Math.max(0, Math.round(valueCents / 100)));
  const pct = maxUsd > minUsd ? Math.min(100, Math.max(0, ((currentUsd - minUsd) / (maxUsd - minUsd)) * 100)) : 0;

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between gap-3">
        <label htmlFor={id} className="text-xs font-medium text-[#5A4E43] dark:text-[#CBBFAE]">
          {label}
          <span className="block text-[11px] font-normal text-[#7B6D60] dark:text-[#98897A] mt-0.5 tabular-nums">
            Range {formatUsd(minUsd * 100)} – {formatUsd(maxCents)} USD
          </span>
        </label>
        <div className="relative shrink-0 w-32">
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono-tabular text-[#7B6D60] dark:text-[#A89A8A]"
          >
            $
          </span>
          <input
            id={id}
            type="number"
            min={minUsd}
            max={maxUsd}
            step={stepUsd}
            value={currentUsd}
            onChange={(e) => {
              const raw = Number(e.target.value);
              const clamped = Number.isFinite(raw) ? Math.min(maxUsd, Math.max(0, raw)) : 0;
              onChangeCents(clamped * 100);
            }}
            className="w-full min-h-[44px] pl-7 pr-3 rounded-[4px] border border-[#D4C9B8] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#120F0C] text-right font-mono-tabular text-sm font-medium text-[#16120F] dark:text-[#F7F3EC] focus:outline-none focus:border-[#C9A46B]"
          />
        </div>
      </div>

      <div className="relative h-6 flex items-center">
        <div className="absolute inset-x-0 h-[3px] rounded-full bg-[#E1D8CA] dark:bg-[#2F261F]" />
        <div
          className={`absolute left-0 h-[3px] rounded-full ${
            isPremium
              ? 'bg-gradient-to-r from-[#B8904C] to-[#EBD1A0]'
              : 'bg-[#2B231D] dark:bg-[#C8CDD3]'
          }`}
          style={{ width: `${pct}%` }}
        />
        <input
          type="range"
          min={minUsd}
          max={maxUsd}
          step={stepUsd}
          value={Math.max(minUsd, currentUsd)}
          onChange={(e) => onChangeCents(Number(e.target.value) * 100)}
          aria-label={`${label} slider`}
          className="relative w-full h-6 appearance-none bg-transparent cursor-pointer accent-[#C9A46B]"
        />
      </div>
    </div>
  );
}

export function VintoraCardsView({
  user,
  countryCode,
  currency,
  onRequireAuth,
}: VintoraCardsViewProps) {
  const prefersReduced = Boolean(useReducedMotion());
  const [selectedEdition, setSelectedEdition] = useState<CardEdition>('premium');
  const [cardDisplayMode, setCardDisplayMode] = useState<'cinema' | 'interactive'>('cinema');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [capabilities, setCapabilities] = useState<CardIssuingCapabilities | null>(null);
  const [editions, setEditions] = useState<CardEditionSpec[]>([]);
  const [applications, setApplications] = useState<CardApplication[]>([]);
  const [controlsMap, setControlsMap] = useState<Record<CardEdition, CardControls>>({
    standard: defaultControls('standard'),
    premium: defaultControls('premium'),
  });
  const [events, setEvents] = useState<CardEvent[]>([]);
  const [deliveryAddresses, setDeliveryAddresses] = useState<DeliveryAddrOption[]>([]);

  // Apply form state
  const [showApplyForm, setShowApplyForm] = useState(false);
  const [cardholderName, setCardholderName] = useState(user?.displayName || '');
  const [deliveryAddressId, setDeliveryAddressId] = useState<string>('');
  const [applicantNote, setApplicantNote] = useState('');

  // Editable draft controls for current edition
  const [draftControls, setDraftControls] = useState<CardControls>(defaultControls('premium'));

  // Report lost/compromised/replacement state
  const [reportType, setReportType] = useState<'lost' | 'compromised' | 'replacement'>('lost');
  const [reportNote, setReportNote] = useState('');
  const [showReportForm, setShowReportForm] = useState(false);

  // Cancel confirmation state
  const [confirmCancelId, setConfirmCancelId] = useState<number | null>(null);

  // Transactions feedback
  const [txMessage, setTxMessage] = useState<string | null>(null);

  const countryCfg = getCountryConfig(countryCode);

  useEffect(() => {
    if (user?.displayName && !cardholderName) {
      setCardholderName(user.displayName);
    }
  }, [user?.displayName, cardholderName]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      if (user) {
        const res = await authFetch('/api/cards/overview');
        if (!res.ok) throw new Error('Could not load VINTORA Cards right now.');
        const data = await res.json();
        setCapabilities(data.capabilities ?? null);
        setEditions(Array.isArray(data.editions) ? data.editions : []);
        setApplications(Array.isArray(data.applications) ? data.applications : []);
        if (data.controls) {
          setControlsMap(data.controls);
        }
        setEvents(Array.isArray(data.events) ? data.events : []);
        setDeliveryAddresses(Array.isArray(data.deliveryAddresses) ? data.deliveryAddresses : []);
      } else {
        const res = await apiFetch('/api/cards/status');
        if (res.ok) {
          const data = await res.json();
          setCapabilities(data.capabilities ?? null);
          setEditions(Array.isArray(data.editions) ? data.editions : []);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load card details.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setDraftControls(controlsMap[selectedEdition] ?? defaultControls(selectedEdition));
    setShowApplyForm(false);
    setShowReportForm(false);
    setConfirmCancelId(null);
    setTxMessage(null);
  }, [selectedEdition, controlsMap]);

  const clearFeedback = () => {
    setNotice(null);
    setError(null);
  };

  const standardSpec = editions.find((e) => e.id === 'standard') ?? fallbackSpec('standard');
  const premiumSpec = editions.find((e) => e.id === 'premium') ?? fallbackSpec('premium');
  const activeSpec = selectedEdition === 'premium' ? premiumSpec : standardSpec;
  const isPremium = selectedEdition === 'premium';

  const activeApp =
    applications.find(
      (a) => a.edition === selectedEdition && a.status !== 'cancelled' && a.status !== 'declined',
    ) ?? null;
  const recentEditionApps = applications.filter((a) => a.edition === selectedEdition);
  const editionEvents = events.filter((e) => e.edition === selectedEdition);
  const isIssued = Boolean(activeApp && activeApp.cardState !== 'not_issued' && activeApp.cardLast4);

  const handleApply = async (e: FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!user) {
      onRequireAuth(`Sign in to apply for the ${activeSpec.name} card.`);
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch('/api/cards/applications', {
        method: 'POST',
        body: JSON.stringify({
          edition: selectedEdition,
          cardholderName: cardholderName.trim(),
          countryCode,
          currency,
          deliveryAddressId: deliveryAddressId ? Number(deliveryAddressId) : null,
          applicantNote: applicantNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit application.');
      setShowApplyForm(false);
      setApplicantNote('');
      setNotice(
        `Application ${data.application.applicationRef} recorded for ${activeSpec.name}. Status: ${data.application.statusLabel}.`,
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit application.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestKyc = async (appId: number) => {
    clearFeedback();
    setBusy(true);
    try {
      const res = await authFetch(`/api/cards/applications/${appId}/kyc-request`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not request verification.');
      setNotice(data.message || 'Identity verification readiness recorded.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to request identity verification.');
    } finally {
      setBusy(false);
    }
  };

  const handleCancelApplication = async (appId: number) => {
    clearFeedback();
    setBusy(true);
    try {
      const res = await authFetch(`/api/cards/applications/${appId}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Cancelled by cardholder in VINTORA Cards settings.' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not cancel application.');
      setConfirmCancelId(null);
      setNotice(`Application ${data.application.applicationRef} has been cancelled.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to cancel application.');
    } finally {
      setBusy(false);
    }
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeApp) return;
    clearFeedback();
    setBusy(true);
    try {
      const res = await authFetch(`/api/cards/applications/${activeApp.id}/report`, {
        method: 'POST',
        body: JSON.stringify({ type: reportType, note: reportNote.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not record report.');
      setReportNote('');
      setShowReportForm(false);
      setNotice(data.message || 'Security report recorded.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit report.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveControls = async (scope: 'controls' | 'notifications') => {
    clearFeedback();
    if (!user) {
      onRequireAuth('Sign in to save your VINTORA Cards preferences.');
      return;
    }
    setBusy(true);
    try {
      const payload =
        scope === 'notifications'
          ? {
              notifTransactions: draftControls.notifTransactions,
              notifSecurity: draftControls.notifSecurity,
              notifDeclines: draftControls.notifDeclines,
              notifLimitAlerts: draftControls.notifLimitAlerts,
              notifStatements: draftControls.notifStatements,
            }
          : {
              allowOnline: draftControls.allowOnline,
              allowInternational: draftControls.allowInternational,
              allowContactless: draftControls.allowContactless,
              allowAtm: draftControls.allowAtm,
              dailyLimitUsdCents: draftControls.dailyLimitUsdCents,
              monthlyLimitUsdCents: draftControls.monthlyLimitUsdCents,
            };

      const res = await authFetch(`/api/cards/controls/${selectedEdition}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save preferences.');
      setControlsMap((prev) => ({ ...prev, [selectedEdition]: data.controls }));
      setNotice(
        scope === 'notifications'
          ? `${activeSpec.name} notification preferences saved.`
          : `${activeSpec.name} spending and transaction permission preferences saved (will synchronize automatically once issued).`,
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save card preferences.');
    } finally {
      setBusy(false);
    }
  };

  const handleLoadTransactions = async () => {
    if (!activeApp) return;
    clearFeedback();
    try {
      const res = await authFetch(`/api/cards/applications/${activeApp.id}/transactions`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not check card transactions.');
      setTxMessage(data.message || 'No transactions found.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to check transactions.');
    }
  };

  const handleIssuerOnlyProbe = async (action: 'activate' | 'freeze' | 'secure-details') => {
    if (!activeApp) return;
    clearFeedback();
    try {
      const res = await authFetch(`/api/cards/applications/${activeApp.id}/${action}`, {
        method: 'POST',
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'This action requires a live issuing partner.');
      } else {
        setNotice(data.message || 'Action processed.');
      }
    } catch {
      setError('This action requires a live issuing partner connection.');
    }
  };

  return (
    <motion.div
      initial={prefersReduced ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: VINTORA_EASE }}
      className="space-y-8 overflow-x-clip"
    >
      {/* Ultra-Luxury Studio Hero Stage */}
      <section
        className="relative rounded-[12px] overflow-x-clip text-[#F7F3EC] border border-[#C9A46B]/30 shadow-[0_28px_70px_-24px_rgba(12,9,7,0.65)]"
        style={{
          background: isPremium
            ? 'radial-gradient(ellipse 75% 65% at 24% 48%, rgba(223,192,138,0.14), transparent 62%), radial-gradient(ellipse 65% 60% at 88% 12%, rgba(92,38,44,0.22), transparent 60%), linear-gradient(150deg, #0D0B09 0%, #15110E 48%, #090807 100%)'
            : 'radial-gradient(ellipse 75% 65% at 24% 48%, rgba(202,208,216,0.13), transparent 62%), radial-gradient(ellipse 65% 60% at 88% 14%, rgba(56,62,72,0.24), transparent 60%), linear-gradient(150deg, #131518 0%, #1A1C20 50%, #0E0F12 100%)',
        }}
      >
        {/* Top brushed metallic hairline */}
        <div
          aria-hidden="true"
          className={`h-[1px] w-full rounded-t-[12px] ${
            isPremium
              ? 'bg-gradient-to-r from-transparent via-[#E7CA94]/70 to-transparent'
              : 'bg-gradient-to-r from-transparent via-[#CFD4DA]/50 to-transparent'
          }`}
        />

        <div className="p-5 sm:p-8 lg:p-10 space-y-8">
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-white/10">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-3">
                <VintoraLogo tone={isPremium ? 'gold' : 'light'} size="sm" alignLeft />
                <span className="h-3.5 w-[1px] bg-[#C9A46B]/40" aria-hidden="true" />
                <span className="text-[11px] uppercase tracking-[0.22em] text-[#CBBFAE]">
                  Private Card Atelier
                </span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl leading-[1.2] tracking-tight text-[#F7F3EC]">
                <VintoraWordmark /> Cards
              </h2>
              <p className="text-xs sm:text-sm text-[#BEB3A4] max-w-xl leading-relaxed">
                Two distinct card editions crafted for global commerce. Issuance activates exclusively through approved banking partners — no simulated cards or balances.
              </p>
            </div>

            {/* Interactive Edition Switcher */}
            <div
              role="tablist"
              aria-label="VINTORA Card Edition"
              className="inline-flex p-1 rounded-[6px] bg-black/45 border border-white/15 self-start md:self-auto shrink-0"
            >
              {(['standard', 'premium'] as const).map((ed) => {
                const active = selectedEdition === ed;
                return (
                  <button
                    key={ed}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      clearFeedback();
                      setSelectedEdition(ed);
                    }}
                    className={`relative min-h-[44px] px-5 sm:px-6 text-[11px] sm:text-xs font-semibold tracking-[0.16em] uppercase rounded-[4px] transition-colors ${
                      active ? 'text-[#120E0B]' : 'text-[#BFB4A5] hover:text-[#F7F3EC]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="vintora-card-edition-switch"
                        transition={
                          prefersReduced
                            ? { duration: 0 }
                            : { type: 'spring', stiffness: 420, damping: 32 }
                        }
                        className={`absolute inset-0 rounded-[4px] ${
                          ed === 'premium'
                            ? 'bg-gradient-to-r from-[#F0D9AA] via-[#DFC08A] to-[#B68D4D]'
                            : 'bg-gradient-to-r from-[#E6E8EB] to-[#C8CDD3]'
                        }`}
                      />
                    )}
                    <span className="relative z-10">{ed === 'standard' ? 'Standard' : 'Premium'}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3D Interactive Showcase + Edition Narrative */}
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedEdition}
              initial={prefersReduced ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? undefined : { opacity: 0, y: -10 }}
              transition={{ duration: 0.32, ease: VINTORA_EASE }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center"
            >
              <div className="lg:col-span-6 xl:col-span-7 py-2 space-y-4 min-w-0">
                <AnimatePresence mode="wait">
                  {cardDisplayMode === 'cinema' ? (
                    <motion.div
                      key={`${selectedEdition}-cinema-mode`}
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.28, ease: VINTORA_EASE }}
                    >
                      <VintoraCardCinema
                        edition={selectedEdition}
                        cardholderName={activeApp?.cardholderName || user?.displayName || 'VINTORA MEMBER'}
                        cardLast4={activeApp?.cardLast4 ?? null}
                        issued={isIssued}
                      />
                    </motion.div>
                  ) : (
                    <motion.div
                      key={`${selectedEdition}-interactive-mode`}
                      initial={prefersReduced ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.28, ease: VINTORA_EASE }}
                    >
                      <CardArtwork
                        edition={selectedEdition}
                        cardholderName={activeApp?.cardholderName || user?.displayName || 'VINTORA MEMBER'}
                        cardLast4={activeApp?.cardLast4 ?? null}
                        issued={isIssued}
                        cardStateLabel={activeApp?.cardStateLabel}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex flex-col items-center gap-2">
                  <div
                    role="tablist"
                    aria-label="Card presentation mode"
                    className="inline-flex items-center gap-4 text-[11px] uppercase tracking-[0.16em]"
                  >
                    {(
                      [
                        { id: 'cinema', label: 'Cinematic Film' },
                        { id: 'interactive', label: 'Interactive 3D' },
                      ] as const
                    ).map((mode) => {
                      const active = cardDisplayMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setCardDisplayMode(mode.id)}
                          className={`relative pb-1.5 min-h-[36px] transition-colors cursor-pointer ${
                            active
                              ? isPremium
                                ? 'text-[#E7CA94]'
                                : 'text-[#F1F3F5]'
                              : 'text-[#8F8478] hover:text-[#D6CBB9]'
                          }`}
                        >
                          {mode.label}
                          {active && (
                            <motion.span
                              layoutId="vintora-card-mode-underline"
                              transition={
                                prefersReduced
                                  ? { duration: 0 }
                                  : { type: 'spring', stiffness: 420, damping: 32 }
                              }
                              className={`absolute inset-x-0 bottom-0 h-[1.5px] ${
                                isPremium ? 'bg-[#E7CA94]' : 'bg-[#D6DAE0]'
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-center text-[11px] text-[#9E9284]">
                    {cardDisplayMode === 'cinema'
                      ? 'Auto-playing muted presentation · EMV chip visual preview pending issuer approval'
                      : 'Move pointer to inspect brushed-metal engraving · click card to flip front/back'}
                  </p>
                </div>
              </div>

              <div className="lg:col-span-6 xl:col-span-5 space-y-6 min-w-0">
                <div className="space-y-3 min-w-0">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium uppercase tracking-[0.18em] leading-[1.5] text-[#CBBFAE]">
                    <span className="whitespace-nowrap">
                      {isPremium ? 'Flagship Edition' : 'Signature Edition'}
                    </span>
                    <span aria-hidden="true" className="text-[#C9A46B]/70">
                      ·
                    </span>
                    {activeApp ? (
                      <span className={`whitespace-nowrap ${statusTextClasses(activeApp.status)}`}>
                        {activeApp.statusLabel}
                      </span>
                    ) : (
                      <span className="whitespace-nowrap">Preview</span>
                    )}
                  </p>
                  <h3
                    aria-label={activeSpec.name}
                    className="flex flex-col items-start gap-1.5 min-w-0 overflow-visible"
                  >
                    <VintoraLogo
                      tone={isPremium ? 'gold' : 'light'}
                      size="lg"
                      alignLeft
                      className="max-w-full"
                    />
                    <span
                      className={`font-display text-[26px] sm:text-[32px] lg:text-[36px] leading-[1.14] tracking-[0.06em] uppercase ${
                        isPremium ? 'vintora-gold-text' : 'text-[#F1F3F5]'
                      }`}
                    >
                      {isPremium ? 'Premium' : 'Standard'}
                    </span>
                  </h3>
                  <p className="text-sm text-[#CFC4B5] leading-relaxed">{activeSpec.tagline}</p>
                </div>

                {/* Hairline Material & Fee Specifications (no nested boxes) */}
                <dl className="divide-y divide-white/10 border-y border-white/10 text-xs">
                  <div className="py-3 flex items-start justify-between gap-4">
                    <dt className="text-[#9E9284] uppercase tracking-[0.14em] text-[10px] pt-0.5 shrink-0">
                      Craftsmanship
                    </dt>
                    <dd className="text-right text-[#F7F3EC] font-medium">{activeSpec.material}</dd>
                  </div>
                  <div className="py-3 flex items-start justify-between gap-4">
                    <dt className="text-[#9E9284] uppercase tracking-[0.14em] text-[10px] pt-0.5 shrink-0">
                      EMV Contact
                    </dt>
                    <dd className="text-right text-[#F7F3EC] font-medium">
                      {isPremium ? '18K Brushed-Gold Six-Pad Module' : 'Brushed Titanium-Silver Six-Pad Module'}
                    </dd>
                  </div>
                  <div className="py-3 flex items-start justify-between gap-4">
                    <dt className="text-[#9E9284] uppercase tracking-[0.14em] text-[10px] pt-0.5 shrink-0">
                      Fee Schedule
                    </dt>
                    <dd className="text-right text-[#F7F3EC] font-medium">{activeSpec.annualFeeLabel}</dd>
                  </div>
                </dl>

                {activeSpec.highlights.length > 0 && (
                  <ul className="space-y-2 text-xs sm:text-[13px] text-[#D8CDBE]">
                    {activeSpec.highlights.slice(0, 4).map((h) => (
                      <li key={h} className="flex items-start gap-2.5">
                        <Check
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            isPremium ? 'text-[#DFC08A]' : 'text-[#C8CDD3]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>{renderVintoraText(h)}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="pt-1 flex flex-wrap items-center gap-4">
                  {!activeApp ? (
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => {
                        clearFeedback();
                        if (!user) {
                          onRequireAuth(`Sign in to apply for the ${activeSpec.name} card.`);
                          return;
                        }
                        setShowApplyForm((v) => !v);
                      }}
                      className={`min-h-[46px] px-6 ${
                        isPremium ? 'vintora-btn-gold' : 'vintora-btn-outline-light'
                      }`}
                    >
                      <span>
                        {showApplyForm
                          ? 'Close Application'
                          : `Apply for ${isPremium ? 'Premium' : 'Standard'}`}
                      </span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-[#DFC08A] font-mono-tabular">
                      <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        Ref {activeApp.applicationRef} · {activeApp.cardStateLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </section>

      {/* Honest 4-Column Financial & Issuance Overview Strip */}
      <AtelierReveal
        y={16}
        className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x-0 sm:divide-x divide-[#E3DACB] dark:divide-[#2D241E]"
      >
        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
            Issuance Status
          </p>
          <p
            className={`text-base sm:text-lg font-display tracking-tight ${
              activeApp ? statusTextClasses(activeApp.status) : 'text-[#16120F] dark:text-[#F7F3EC]'
            }`}
          >
            {activeApp ? activeApp.statusLabel : 'Not Applied'}
          </p>
          <p className="text-[11px] text-[#7A6B5E] dark:text-[#9E8F7E]">
            {isIssued ? `Ending ${activeApp?.cardLast4}` : 'No card number assigned'}
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
            Daily Limit Pref
          </p>
          <p className="text-base sm:text-lg font-mono-tabular font-medium text-[#16120F] dark:text-[#F7F3EC]">
            {formatUsd(draftControls.dailyLimitUsdCents)}
          </p>
          <p className="text-[11px] text-[#7A6B5E] dark:text-[#9E8F7E] tabular-nums">
            Ceiling {formatUsd(activeSpec.maxDailyLimitUsdCents)} USD
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
            Monthly Limit Pref
          </p>
          <p className="text-base sm:text-lg font-mono-tabular font-medium text-[#16120F] dark:text-[#F7F3EC]">
            {formatUsd(draftControls.monthlyLimitUsdCents)}
          </p>
          <p className="text-[11px] text-[#7A6B5E] dark:text-[#9E8F7E] tabular-nums">
            Ceiling {formatUsd(activeSpec.maxMonthlyLimitUsdCents)} USD
          </p>
        </div>

        <div className="p-4 sm:p-5 space-y-1">
          <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
            Linked Wallet
          </p>
          <p className="text-base sm:text-lg font-display tracking-tight text-[#16120F] dark:text-[#F7F3EC]">
            {capabilities?.walletLedgerConnected ? 'Connected' : 'Pending Provisioning'}
          </p>
          <p className="text-[11px] text-[#7A6B5E] dark:text-[#9E8F7E]">
            {countryCfg.name} · {currency}
          </p>
        </div>
      </AtelierReveal>

      {/* Feedback Banners */}
      {notice && (
        <div
          role="status"
          className="flex items-start gap-2.5 px-4 py-3.5 rounded-[6px] border border-[#2C5E44]/35 bg-[#EDF5F0] dark:bg-[#192820] text-xs sm:text-sm text-[#244E38] dark:text-[#9AD9B7]"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{renderVintoraText(notice)}</span>
        </div>
      )}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 px-4 py-3.5 rounded-[6px] border border-[#8E2D24]/35 bg-[#F9EFEE] dark:bg-[#2C1816] text-xs sm:text-sm text-[#8E2D24] dark:text-[#F09A91]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{renderVintoraText(error)}</span>
        </div>
      )}

      {/* Application Form */}
      <AnimatePresence>
        {showApplyForm && user && !activeApp && (
          <motion.form
            initial={prefersReduced ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.28, ease: VINTORA_EASE }}
            onSubmit={handleApply}
            className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] p-6 sm:p-7 space-y-5 overflow-hidden"
          >
            <div className="border-b border-[#E3DACB] dark:border-[#2D241E] pb-4">
              <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                Apply for {renderVintoraText(activeSpec.name)}
              </h3>
              <p className="text-xs sm:text-sm text-[#6B5D51] dark:text-[#A89A8A] mt-1">
                Market: <strong className="text-[#16120F] dark:text-[#F7F3EC]">{countryCfg.name}</strong> ({currency}). {activeSpec.eligibilityNote}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="vintora-card-holder" className="vintora-label dark:text-[#D6CBB9]">
                  Name on Card
                </label>
                <input
                  id="vintora-card-holder"
                  required
                  minLength={2}
                  maxLength={64}
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  placeholder="As shown on your legal ID"
                  className="vintora-input min-h-[44px] dark:bg-[#120F0C] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                />
              </div>

              <div>
                <label htmlFor="vintora-card-address" className="vintora-label dark:text-[#D6CBB9]">
                  Preferred Delivery Address (Optional)
                </label>
                <select
                  id="vintora-card-address"
                  value={deliveryAddressId}
                  onChange={(e) => setDeliveryAddressId(e.target.value)}
                  className="vintora-input min-h-[44px] dark:bg-[#120F0C] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                >
                  <option value="">Select later during KYC</option>
                  {deliveryAddresses.map((addr) => (
                    <option key={addr.id} value={String(addr.id)}>
                      {addr.label} — {addr.city}, {addr.countryCode}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="vintora-card-note" className="vintora-label dark:text-[#D6CBB9]">
                Optional Note
              </label>
              <textarea
                id="vintora-card-note"
                rows={2}
                maxLength={400}
                value={applicantNote}
                onChange={(e) => setApplicantNote(e.target.value)}
                placeholder="Preferred contact or travel market details (never enter ID numbers or passwords)."
                className="vintora-input dark:bg-[#120F0C] dark:border-[#3D3027] dark:text-[#F7F3EC]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" disabled={busy} className="vintora-btn-primary min-h-[44px]">
                {busy ? 'Submitting...' : `Submit ${isPremium ? 'Premium' : 'Standard'} Application`}
              </button>
              <button
                type="button"
                onClick={() => setShowApplyForm(false)}
                className="vintora-btn-secondary min-h-[44px]"
              >
                Cancel
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Active Application Status, KYC & Lifecycle Controls */}
      {user && activeApp && (
        <section className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] p-6 sm:p-7 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[#E3DACB] dark:border-[#2D241E] pb-5">
            <div className="space-y-1">
              <p className="text-[11px] uppercase tracking-[0.16em] text-[#8A653A] dark:text-[#DFC08A] font-medium">
                Reference <span className="font-mono-tabular">{activeApp.applicationRef}</span>
              </p>
              <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                {renderVintoraText(activeSpec.name)} · {activeApp.statusLabel}
              </h3>
              <p className="text-xs sm:text-sm text-[#6B5D51] dark:text-[#A89A8A]">
                {renderVintoraText(activeApp.statusReason)}
              </p>
            </div>
            <div className="text-xs text-[#6B5D51] dark:text-[#A89A8A] sm:text-right shrink-0 space-y-1">
              <p>
                KYC:{' '}
                <span className={`font-medium capitalize ${statusTextClasses(activeApp.kycStatus)}`}>
                  {activeApp.kycStatus.replace(/_/g, ' ')}
                </span>
              </p>
              <p>
                Card:{' '}
                <span className={`font-medium ${statusTextClasses(activeApp.cardState)}`}>
                  {activeApp.cardStateLabel}
                </span>
              </p>
            </div>
          </div>

          {/* Clean Action Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:gap-4">
            <button
              type="button"
              disabled={busy || activeApp.kycStatus === 'pending_provider'}
              onClick={() => handleRequestKyc(activeApp.id)}
              className="group min-h-[84px] py-4 sm:p-4 sm:rounded-[6px] sm:border border-[#E3DACB] dark:border-[#2F261F] hover:border-[#C9A46B] text-left transition-colors disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A] mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">
                {activeApp.kycStatus === 'pending_provider'
                  ? 'KYC Readiness Noted'
                  : 'Identity Verification'}
              </p>
              <p className="text-xs text-[#6B5D51] dark:text-[#A89A8A] mt-0.5">
                {capabilities?.kycProviderConfigured
                  ? 'Start provider verification'
                  : 'Register readiness (no ID uploaded)'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleIssuerOnlyProbe('secure-details')}
              className="min-h-[84px] py-4 sm:p-4 sm:rounded-[6px] sm:border border-[#E3DACB] dark:border-[#2F261F] hover:border-[#C9A46B]/60 text-left opacity-80 hover:opacity-100 transition-all"
            >
              <EyeOff className="w-4 h-4 text-[#7B6D60] dark:text-[#A89A8A] mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">
                Secure Card Details
              </p>
              <p className="text-xs text-[#6B5D51] dark:text-[#A89A8A] mt-0.5">
                {isIssued ? 'Ephemeral issuer session' : 'Locked until issued'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleIssuerOnlyProbe('activate')}
              className="min-h-[84px] py-4 sm:p-4 sm:rounded-[6px] sm:border border-[#E3DACB] dark:border-[#2F261F] hover:border-[#C9A46B]/60 text-left opacity-80 hover:opacity-100 transition-all"
            >
              <RefreshCw className="w-4 h-4 text-[#7B6D60] dark:text-[#A89A8A] mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">
                Activate Card
              </p>
              <p className="text-xs text-[#6B5D51] dark:text-[#A89A8A] mt-0.5">
                {isIssued ? 'Activate issued card' : 'Requires issued card'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleIssuerOnlyProbe('freeze')}
              className="min-h-[84px] py-4 sm:p-4 sm:rounded-[6px] sm:border border-[#E3DACB] dark:border-[#2F261F] hover:border-[#C9A46B]/60 text-left opacity-80 hover:opacity-100 transition-all"
            >
              <Snowflake className="w-4 h-4 text-[#7B6D60] dark:text-[#A89A8A] mb-2" aria-hidden="true" />
              <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">
                Freeze / Unfreeze
              </p>
              <p className="text-xs text-[#6B5D51] dark:text-[#A89A8A] mt-0.5">
                {isIssued ? 'Toggle live freeze state' : 'Requires issued card'}
              </p>
            </button>
          </div>

          {/* Secondary Lifecycle Controls */}
          <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#E3DACB] dark:border-[#2D241E]">
            <button
              type="button"
              onClick={() => {
                setShowReportForm((v) => !v);
                setConfirmCancelId(null);
              }}
              className="vintora-btn-secondary min-h-[44px] py-2 px-4 text-xs"
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              Report Lost / Replacement
            </button>

            <button
              type="button"
              onClick={handleLoadTransactions}
              className="vintora-btn-secondary min-h-[44px] py-2 px-4 text-xs"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              Review Card Transactions
            </button>

            {confirmCancelId === activeApp.id ? (
              <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
                <span className="text-xs text-[#8E2D24] dark:text-[#F09A91]">Cancel this application?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCancelApplication(activeApp.id)}
                  className="min-h-[40px] px-3.5 rounded-[4px] bg-[#8E2D24] text-white text-xs font-medium"
                >
                  Confirm Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancelId(null)}
                  className="min-h-[40px] px-3.5 rounded-[4px] border border-[#D4C9B8] dark:border-[#3D3027] text-xs text-[#16120F] dark:text-[#E7DCCA]"
                >
                  Keep
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setConfirmCancelId(activeApp.id);
                  setShowReportForm(false);
                }}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 text-xs rounded-[4px] border border-[#8E2D24]/40 dark:border-[#F09A91]/50 text-[#8E2D24] dark:text-[#F09A91] hover:bg-[#F9EFEE] dark:hover:bg-[#2E1917] dark:hover:text-[#F7D7D3] sm:ml-auto transition-colors"
              >
                <Ban className="w-3.5 h-3.5" aria-hidden="true" />
                {isIssued ? 'Cancel Card' : 'Cancel Application'}
              </button>
            )}
          </div>

          {txMessage && (
            <p className="text-xs sm:text-sm text-[#4E433A] dark:text-[#CBBFAE] pt-2 border-t border-[#E3DACB] dark:border-[#2D241E]">
              {txMessage}
            </p>
          )}

          <AnimatePresence>
            {showReportForm && (
              <motion.form
                initial={prefersReduced ? false : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={prefersReduced ? undefined : { opacity: 0, height: 0 }}
                transition={{ duration: 0.24, ease: VINTORA_EASE }}
                onSubmit={handleReportSubmit}
                className="pt-5 border-t border-[#E3DACB] dark:border-[#2D241E] space-y-4 overflow-hidden"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">
                  <AlertTriangle className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" aria-hidden="true" />
                  Report Lost, Compromised, or Request Replacement
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {(
                    [
                      { id: 'lost', label: 'Report Lost' },
                      { id: 'compromised', label: 'Report Compromised' },
                      { id: 'replacement', label: 'Request Replacement' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setReportType(opt.id)}
                      className={`min-h-[44px] px-3 text-xs font-medium rounded-[4px] border transition-colors ${
                        reportType === opt.id
                          ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F] dark:bg-[#DFC08A] dark:text-[#16120F] dark:border-[#DFC08A]'
                          : 'bg-transparent text-[#4E433A] dark:text-[#CBBFAE] border-[#D4C9B8] dark:border-[#3D3027] hover:border-[#C9A46B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={2}
                  maxLength={400}
                  value={reportNote}
                  onChange={(e) => setReportNote(e.target.value)}
                  placeholder="Describe your request (never include sensitive ID numbers or passwords)."
                  className="vintora-input dark:bg-[#120F0C] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                />
                <div className="flex flex-wrap gap-2.5">
                  <button type="submit" disabled={busy} className="vintora-btn-primary min-h-[44px] py-2 text-xs">
                    {busy ? 'Recording...' : 'Submit Report'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowReportForm(false)}
                    className="vintora-btn-secondary min-h-[44px] py-2 text-xs"
                  >
                    Close
                  </button>
                </div>
              </motion.form>
            )}
          </AnimatePresence>
        </section>
      )}

      {/* Side-by-Side Edition Comparison Matrix */}
      <section className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] p-6 sm:p-7 space-y-5">
        <div className="space-y-1">
          <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
            Compare Editions
          </h3>
          <p className="text-xs sm:text-sm text-[#6B5D51] dark:text-[#A89A8A]">
            Specification overview across <VintoraWordmark /> Standard and Premium. Final terms are confirmed by the approved issuing partner.
          </p>
        </div>

        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full min-w-[560px] text-left border-collapse">
            <thead>
              <tr className="border-b border-[#D9CFBF] dark:border-[#362B23]">
                <th className="py-4 pr-4 text-[11px] font-medium uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E] w-[34%]">
                  Specification
                </th>
                <th className="py-4 px-4 w-[33%]">
                  <div className="flex items-center gap-3">
                    <VintoraEmvChip edition="standard" className="w-9 h-7" />
                    <div>
                      <p className="font-display text-base text-[#16120F] dark:text-[#F1F3F5]">
                        Standard
                      </p>
                      <p className="text-[11px] font-normal text-[#7A6B5E] dark:text-[#9E8F7E]">
                        Titanium-Charcoal
                      </p>
                    </div>
                  </div>
                </th>
                <th className="py-4 pl-4 w-[33%]">
                  <div className="flex items-center gap-3">
                    <VintoraEmvChip edition="premium" className="w-9 h-7" />
                    <div>
                      <p className="font-display text-base text-[#8A653A] dark:text-[#DFC08A]">
                        Premium
                      </p>
                      <p className="text-[11px] font-normal text-[#7A6B5E] dark:text-[#9E8F7E]">
                        Obsidian &amp; 18K Gold
                      </p>
                    </div>
                  </div>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE2D6] dark:divide-[#2A211B] text-xs sm:text-[13px]">
              <tr>
                <td className="py-3.5 pr-4 text-[#6B5D51] dark:text-[#A89A8A]">Surface Finish</td>
                <td className="py-3.5 px-4 text-[#16120F] dark:text-[#E7DCCA]">
                  {standardSpec.material}
                </td>
                <td className="py-3.5 pl-4 text-[#16120F] dark:text-[#F3E2BA] font-medium">
                  {premiumSpec.material}
                </td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 text-[#6B5D51] dark:text-[#A89A8A]">EMV Chip Finish</td>
                <td className="py-3.5 px-4 text-[#16120F] dark:text-[#E7DCCA]">
                  Brushed Titanium-Silver 6-Pad
                </td>
                <td className="py-3.5 pl-4 text-[#16120F] dark:text-[#F3E2BA] font-medium">
                  18K Brushed-Gold 6-Pad
                </td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 text-[#6B5D51] dark:text-[#A89A8A]">Default Daily Pref</td>
                <td className="py-3.5 px-4 font-mono-tabular text-[#16120F] dark:text-[#E7DCCA]">
                  {formatUsd(standardSpec.defaultDailyLimitUsdCents)}
                </td>
                <td className="py-3.5 pl-4 font-mono-tabular text-[#16120F] dark:text-[#F3E2BA] font-medium">
                  {formatUsd(premiumSpec.defaultDailyLimitUsdCents)}
                </td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 text-[#6B5D51] dark:text-[#A89A8A]">Max Daily Ceiling</td>
                <td className="py-3.5 px-4 font-mono-tabular text-[#16120F] dark:text-[#E7DCCA]">
                  {formatUsd(standardSpec.maxDailyLimitUsdCents)}
                </td>
                <td className="py-3.5 pl-4 font-mono-tabular text-[#16120F] dark:text-[#F3E2BA] font-medium">
                  {formatUsd(premiumSpec.maxDailyLimitUsdCents)}
                </td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 text-[#6B5D51] dark:text-[#A89A8A]">Max Monthly Ceiling</td>
                <td className="py-3.5 px-4 font-mono-tabular text-[#16120F] dark:text-[#E7DCCA]">
                  {formatUsd(standardSpec.maxMonthlyLimitUsdCents)}
                </td>
                <td className="py-3.5 pl-4 font-mono-tabular text-[#16120F] dark:text-[#F3E2BA] font-medium">
                  {formatUsd(premiumSpec.maxMonthlyLimitUsdCents)}
                </td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 text-[#6B5D51] dark:text-[#A89A8A]">International Default</td>
                <td className="py-3.5 px-4 text-[#6B5D51] dark:text-[#A89A8A]">Opt-in</td>
                <td className="py-3.5 pl-4 text-[#16120F] dark:text-[#F3E2BA] font-medium">Enabled preference</td>
              </tr>
              <tr>
                <td className="py-3.5 pr-4 text-[#6B5D51] dark:text-[#A89A8A]">Fee Schedule</td>
                <td className="py-3.5 px-4 text-[#6B5D51] dark:text-[#A89A8A]">
                  {standardSpec.annualFeeLabel}
                </td>
                <td className="py-3.5 pl-4 text-[#6B5D51] dark:text-[#A89A8A]">
                  {premiumSpec.annualFeeLabel}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* Transaction Permissions & Spending Limits */}
      <section className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#E3DACB] dark:border-[#2D241E] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" aria-hidden="true" />
              <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                Permissions &amp; Spending Limits
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-[#6B5D51] dark:text-[#A89A8A]">
              Saved preferences for <strong className="text-[#16120F] dark:text-[#F7F3EC]">{renderVintoraText(activeSpec.name)}</strong>.
              {!isIssued && ' · Awaiting issuer sync'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-x-10 gap-y-2 divide-y lg:divide-y-0 divide-[#EAE2D6] dark:divide-[#2A211B]">
          <div className="divide-y divide-[#EAE2D6] dark:divide-[#2A211B]">
            <FintechToggle
              checked={draftControls.allowOnline}
              onChange={(next) => setDraftControls((prev) => ({ ...prev, allowOnline: next }))}
              label="Online & E-Commerce Payments"
              description="Allow web and mobile checkout purchases."
              reducedMotion={prefersReduced}
            />
            <FintechToggle
              checked={draftControls.allowInternational}
              onChange={(next) =>
                setDraftControls((prev) => ({ ...prev, allowInternational: next }))
              }
              label="International Transactions"
              description="Allow cross-border merchant charges."
              reducedMotion={prefersReduced}
            />
          </div>
          <div className="divide-y divide-[#EAE2D6] dark:divide-[#2A211B]">
            <FintechToggle
              checked={draftControls.allowContactless}
              onChange={(next) =>
                setDraftControls((prev) => ({ ...prev, allowContactless: next }))
              }
              label="Contactless Tap-to-Pay"
              description="Allow NFC tap terminals once issued."
              reducedMotion={prefersReduced}
            />
            <FintechToggle
              checked={draftControls.allowAtm}
              onChange={(next) => setDraftControls((prev) => ({ ...prev, allowAtm: next }))}
              label="ATM Cash Withdrawals"
              description="Allow supported ATM withdrawals once issued."
              reducedMotion={prefersReduced}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4 border-t border-[#E3DACB] dark:border-[#2D241E]">
          <LimitSliderField
            id="vintora-daily-limit"
            label="Daily Limit Preference"
            valueCents={draftControls.dailyLimitUsdCents}
            minUsd={10}
            maxCents={activeSpec.maxDailyLimitUsdCents}
            stepUsd={50}
            isPremium={isPremium}
            onChangeCents={(nextCents) =>
              setDraftControls((prev) => ({ ...prev, dailyLimitUsdCents: nextCents }))
            }
          />
          <LimitSliderField
            id="vintora-monthly-limit"
            label="Monthly Limit Preference"
            valueCents={draftControls.monthlyLimitUsdCents}
            minUsd={50}
            maxCents={activeSpec.maxMonthlyLimitUsdCents}
            stepUsd={100}
            isPremium={isPremium}
            onChangeCents={(nextCents) =>
              setDraftControls((prev) => ({ ...prev, monthlyLimitUsdCents: nextCents }))
            }
          />
        </div>

        <div className="pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSaveControls('controls')}
            className="vintora-btn-primary min-h-[44px] px-6 text-xs"
          >
            {busy ? 'Saving...' : 'Save Spending & Permission Preferences'}
          </button>
        </div>
      </section>

      {/* Card Notification Preferences */}
      <section className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] p-6 sm:p-7 space-y-5">
        <div className="flex items-center gap-2 border-b border-[#E3DACB] dark:border-[#2D241E] pb-4">
          <Bell className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" aria-hidden="true" />
          <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
            Card Notification Preferences
          </h3>
        </div>

        <div className="divide-y divide-[#EAE2D6] dark:divide-[#2A211B]">
          {(
            [
              {
                key: 'notifTransactions',
                label: 'Transaction Alerts',
                description: 'Instant notices when a card charge settles.',
              },
              {
                key: 'notifSecurity',
                label: 'Security & Freeze Alerts',
                description: 'Application updates, KYC steps, and security reports.',
              },
              {
                key: 'notifDeclines',
                label: 'Declined Attempts',
                description: 'Alerts if a transaction is declined by a limit or rule.',
              },
              {
                key: 'notifLimitAlerts',
                label: 'Spending Limit Alerts',
                description: 'Reminders when approaching daily or monthly thresholds.',
              },
              {
                key: 'notifStatements',
                label: 'Monthly Statement Summaries',
                description: 'Digest notifications for card activity statements.',
              },
            ] as const
          ).map((item) => (
            <FintechToggle
              key={item.key}
              checked={draftControls[item.key]}
              onChange={(next) =>
                setDraftControls((prev) => ({ ...prev, [item.key]: next }))
              }
              label={item.label}
              description={item.description}
              reducedMotion={prefersReduced}
            />
          ))}
        </div>

        <div className="pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleSaveControls('notifications')}
            className="vintora-btn-primary min-h-[44px] px-6 text-xs"
          >
            {busy ? 'Saving...' : 'Save Card Notifications'}
          </button>
        </div>
      </section>

      {/* Honest Issuing Infrastructure & Wallet Connectivity */}
      {capabilities && (
        <section className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] p-6 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-[#E3DACB] dark:border-[#2D241E] pb-4">
            <div className="space-y-1">
              <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                Issuing Infrastructure &amp; Wallet Status
              </h3>
              <p className="text-xs sm:text-sm text-[#6B5D51] dark:text-[#A89A8A]">
                Verified connectivity for card issuance, identity verification, and <VintoraWordmark /> Wallet.
              </p>
            </div>
            <p
              className={`text-xs font-medium shrink-0 ${
                capabilities.issuerConfigured
                  ? statusTextClasses('active')
                  : statusTextClasses('pending_issuer_onboarding')
              }`}
            >
              {capabilities.issuerStatusLabel}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#EAE2D6] dark:divide-[#2A211B] text-xs sm:text-sm">
            <div className="py-3 md:py-1 md:pr-6 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
                Card Issuer
              </p>
              <p className="font-medium text-[#16120F] dark:text-[#F7F3EC]">
                {capabilities.issuerConfigured
                  ? capabilities.issuerProvider
                  : 'Not connected (credentials pending)'}
              </p>
            </div>
            <div className="py-3 md:py-1 md:px-6 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
                Identity Verification (KYC)
              </p>
              <p className="font-medium text-[#16120F] dark:text-[#F7F3EC]">
                {capabilities.kycProviderConfigured
                  ? capabilities.kycProviderName
                  : 'Awaiting regulated KYC provider'}
              </p>
            </div>
            <div className="py-3 md:py-1 md:pl-6 space-y-1">
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
                <VintoraWordmark /> Wallet Ledger
              </p>
              <p className="font-medium text-[#16120F] dark:text-[#F7F3EC]">
                {capabilities.walletLedgerConnected
                  ? 'Connected'
                  : 'Not yet provisioned (express checkout only)'}
              </p>
            </div>
          </div>

          {!capabilities.issuerConfigured && (
            <div className="pt-4 border-t border-[#E3DACB] dark:border-[#2D241E] flex items-start gap-2.5 text-xs text-[#5A4E43] dark:text-[#CBBFAE]">
              <Lock className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1 leading-relaxed">
                <p>{renderVintoraText(capabilities.issuerStatusDetail)}</p>
                <p className="text-[#7A6B5E] dark:text-[#9E8F7E]">
                  Sensitive card numbers, CVVs, PINs, and identity documents are never collected or stored by <VintoraWordmark />.
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Application History & Card Activity Timeline */}
      {user && (
        <section className="vintora-surface dark:bg-[#191512] dark:border-[#362B23] p-6 sm:p-7 space-y-5">
          <div className="flex items-center gap-2 border-b border-[#E3DACB] dark:border-[#2D241E] pb-4">
            <History className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" aria-hidden="true" />
            <h3 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
              {renderVintoraText(activeSpec.name)} Activity &amp; History
            </h3>
          </div>

          {recentEditionApps.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#7A6B5E] dark:text-[#9E8F7E]">
                Applications
              </p>
              <div className="divide-y divide-[#EAE2D6] dark:divide-[#2A211B] border-y border-[#E3DACB] dark:border-[#2D241E]">
                {recentEditionApps.map((app) => (
                  <div
                    key={app.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm"
                  >
                    <div>
                      <span className="font-mono-tabular font-medium text-[#16120F] dark:text-[#F7F3EC]">
                        {app.applicationRef}
                      </span>
                      <span className="text-[#6B5D51] dark:text-[#A89A8A]">
                        {' '}· {app.cardholderName} · {app.countryCode} ({app.currency})
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={`text-xs font-medium ${statusTextClasses(app.status)}`}>
                        {app.statusLabel}
                      </span>
                      <span className="text-xs text-[#7A6B5E] dark:text-[#9E8F7E] tabular-nums">
                        {new Date(app.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {editionEvents.length === 0 ? (
            <p className="text-xs sm:text-sm text-[#6B5D51] dark:text-[#A89A8A]">
              No activity recorded yet for {renderVintoraText(activeSpec.name)}.
            </p>
          ) : (
            <div className="divide-y divide-[#EAE2D6] dark:divide-[#2A211B] max-h-72 overflow-y-auto pr-1">
              {editionEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="py-3 flex flex-wrap items-baseline justify-between gap-2 text-xs"
                >
                  <span className="text-[#3C3026] dark:text-[#E7DCCA]">
                    {renderVintoraText(ev.summary)}
                  </span>
                  <span className="text-[#7A6B5E] dark:text-[#9E8F7E] tabular-nums shrink-0">
                    {new Date(ev.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </motion.div>
  );
}
