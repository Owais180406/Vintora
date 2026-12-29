import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  Ban,
  Bell,
  CheckCircle2,
  CreditCard,
  EyeOff,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Wifi,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { VintoraLogo } from './VintoraLogo.tsx';
import { VINTORA_EASE } from './MotionPrimitives.tsx';
import { getCountryConfig } from '../lib/commerceConfig.ts';
import type { CurrencyCode, UserProfile } from '../types.ts';

type CardEdition = 'standard' | 'premium';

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

function statusBadgeClasses(status: string): string {
  if (status === 'issued' || status === 'approved' || status === 'active' || status === 'verified') {
    return 'bg-[#EDF5F0] text-[#2C5E44] border-[#2C5E44]/30 dark:bg-[#192A21] dark:text-[#8FD1AE] dark:border-[#2C5E44]/50';
  }
  if (status === 'cancelled' || status === 'not_started') {
    return 'bg-[#EFE9DF] text-[#5B4F44] border-[#DCD2C2] dark:bg-[#261E18] dark:text-[#CBBFAE] dark:border-[#3D3027]';
  }
  if (status === 'declined' || status === 'reported_lost' || status === 'reported_stolen') {
    return 'bg-[#F9EFEE] text-[#8E2D24] border-[#8E2D24]/30 dark:bg-[#2E1917] dark:text-[#F09A91] dark:border-[#8E2D24]/50';
  }
  return 'bg-[#FBF4E6] text-[#7D5A2B] border-[#C9A46B]/50 dark:bg-[#2D2216] dark:text-[#DFC08A] dark:border-[#C9A46B]/40';
}

function CardArtwork({
  edition,
  cardholderName,
  cardLast4,
  issued,
}: {
  edition: CardEdition;
  cardholderName: string;
  cardLast4: string | null;
  issued: boolean;
}) {
  const prefersReduced = useReducedMotion();
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, sx: 50, sy: 50 });

  const handleMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReduced) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 10,
      ry: (px - 0.5) * 12,
      sx: px * 100,
      sy: py * 100,
    });
  };

  const resetTilt = () => setTilt({ rx: 0, ry: 0, sx: 50, sy: 50 });

  const isPremium = edition === 'premium';
  const displayName = (cardholderName || 'VINTORA MEMBER').toUpperCase().slice(0, 26);

  return (
    <div
      className="relative w-full max-w-[430px] mx-auto select-none"
      style={{ perspective: '1200px' }}
      onMouseMove={handleMove}
      onMouseLeave={resetTilt}
    >
      {/* Ambient studio pedestal glow */}
      <div
        aria-hidden="true"
        className={`absolute -inset-4 rounded-[28px] blur-2xl opacity-55 pointer-events-none transition-opacity duration-500 ${
          isPremium
            ? 'bg-[radial-gradient(ellipse_at_center,rgba(223,192,138,0.34),rgba(97,41,48,0.22),transparent_72%)]'
            : 'bg-[radial-gradient(ellipse_at_center,rgba(166,129,82,0.22),rgba(43,33,27,0.12),transparent_72%)]'
        }`}
      />

      <motion.div
        animate={
          prefersReduced
            ? undefined
            : {
                rotateX: tilt.rx,
                rotateY: tilt.ry,
              }
        }
        transition={{ type: 'spring', stiffness: 260, damping: 24, mass: 0.6 }}
        className={`relative aspect-[1.586/1] w-full rounded-[16px] p-5 sm:p-6 flex flex-col justify-between overflow-hidden ${
          isPremium
            ? 'border border-[#E7CA94]/70 shadow-[0_26px_60px_rgba(12,9,7,0.58),0_0_0_1px_rgba(201,164,107,0.28),inset_0_1px_0_rgba(255,244,218,0.38)]'
            : 'border border-[#C9A46B]/45 shadow-[0_20px_44px_rgba(22,18,15,0.32),inset_0_1px_0_rgba(255,248,232,0.22)]'
        }`}
        style={{
          transformStyle: 'preserve-3d',
          background: isPremium
            ? 'radial-gradient(ellipse 90% 80% at 88% 12%, rgba(223,192,138,0.24), transparent 55%), radial-gradient(ellipse 70% 70% at 10% 92%, rgba(97,41,48,0.48), transparent 62%), linear-gradient(135deg, #130E0B 0%, #1B1410 46%, #0D0907 100%)'
            : 'radial-gradient(ellipse 80% 70% at 85% 15%, rgba(201,164,107,0.18), transparent 58%), linear-gradient(135deg, #3A2E25 0%, #261E18 54%, #1C1612 100%)',
        }}
      >
        {/* Architectural guilloché hairline pattern for Premium */}
        {isPremium && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-25"
            style={{
              backgroundImage:
                'repeating-linear-gradient(120deg, rgba(223,192,138,0.26) 0px, rgba(223,192,138,0.26) 1px, transparent 1px, transparent 18px)',
            }}
          />
        )}

        {/* Fine inner atelier double-rule frame */}
        <div
          aria-hidden="true"
          className={`absolute inset-2.5 rounded-[11px] pointer-events-none border ${
            isPremium ? 'border-[#E7CA94]/35' : 'border-[#C9A46B]/22'
          }`}
        />

        {/* Interactive metallic foil specular sheen */}
        {!prefersReduced && (
          <div
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none opacity-65 transition-opacity duration-300"
            style={{
              background: isPremium
                ? `radial-gradient(circle 240px at ${tilt.sx}% ${tilt.sy}%, rgba(255,244,212,0.22), rgba(201,164,107,0.06) 45%, transparent 72%)`
                : `radial-gradient(circle 220px at ${tilt.sx}% ${tilt.sy}%, rgba(244,230,204,0.14), transparent 68%)`,
            }}
          />
        )}

        {/* Top row: Exact connected cursive Vintora wordmark + edition badge */}
        <div className="relative z-10 flex items-start justify-between gap-2">
          <div className="-ml-3 -mt-1.5">
            <VintoraLogo
              tone={isPremium ? 'gold' : 'light'}
              size="sm"
              alignLeft
              className="text-[28px] sm:text-[32px]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1.5 pr-1">
            <Wifi
              className={`w-4 h-4 rotate-90 ${
                isPremium ? 'text-[#E7CA94]/85' : 'text-[#DFC08A]/65'
              }`}
              aria-hidden="true"
            />
            <span
              className={`text-[10px] font-semibold tracking-[0.22em] uppercase ${
                isPremium ? 'text-[#F0D9AA]' : 'text-[#D8CBB8]'
              }`}
            >
              {isPremium ? 'PREMIUM' : 'STANDARD'}
            </span>
          </div>
        </div>

        {/* Middle row: Brushed metallic EMV chip + honest PAN placeholder */}
        <div className="relative z-10 space-y-4 my-auto pt-1">
          <div className="flex items-center justify-between">
            <div
              className={`w-11 h-8 rounded-[6px] relative overflow-hidden border ${
                isPremium
                  ? 'border-[#F2DDA9]/80 bg-gradient-to-br from-[#F3DFB0] via-[#C9A46B] to-[#8C6735]'
                  : 'border-[#C9A46B]/55 bg-gradient-to-br from-[#CFC2AF] via-[#9E886D] to-[#6E5B45]'
              }`}
              aria-hidden="true"
            >
              <div className="absolute inset-x-0 top-1/2 h-[1px] bg-[#16120F]/35" />
              <div className="absolute inset-y-0 left-1/3 w-[1px] bg-[#16120F]/35" />
              <div className="absolute inset-y-0 right-1/3 w-[1px] bg-[#16120F]/35" />
            </div>

            {isPremium && (
              <span className="text-[9px] tracking-[0.24em] uppercase text-[#DFC08A]/75 border border-[#C9A46B]/40 px-2 py-0.5 rounded-[2px]">
                Atelier Edition
              </span>
            )}
          </div>

          <p
            className={`font-mono-tabular text-base sm:text-lg tracking-[0.2em] ${
              isPremium ? 'text-[#F6EAD1]' : 'text-[#EFE8DC]'
            }`}
          >
            {issued && cardLast4
              ? `••••  ••••  ••••  ${cardLast4}`
              : '••••  ••••  ••••  ····'}
          </p>
        </div>

        {/* Bottom row: Cardholder & honest status */}
        <div className="relative z-10 flex items-end justify-between gap-3 pt-1">
          <div className="min-w-0">
            <p className="text-[9px] uppercase tracking-[0.18em] text-[#B5A796]">Cardholder</p>
            <p className="text-xs sm:text-[13px] font-medium tracking-[0.12em] text-[#F7F3EC] truncate">
              {displayName}
            </p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-[9px] uppercase tracking-[0.18em] text-[#B5A796]">Status</p>
            <p
              className={`text-[10px] sm:text-[11px] font-semibold tracking-[0.12em] uppercase ${
                issued ? 'text-[#8FD1AE]' : 'text-[#E7CA94]'
              }`}
            >
              {issued ? 'Issued' : 'Not Issued'}
            </p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function VintoraCardsView({
  user,
  countryCode,
  currency,
  onRequireAuth,
}: VintoraCardsViewProps) {
  const prefersReduced = useReducedMotion();
  const [selectedEdition, setSelectedEdition] = useState<CardEdition>('standard');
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
  const [draftControls, setDraftControls] = useState<CardControls>(defaultControls('standard'));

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
  }, [user?.displayName]);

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
          setDraftControls(data.controls[selectedEdition] ?? defaultControls(selectedEdition));
        }
        setEvents(Array.isArray(data.events) ? data.events : []);
        setDeliveryAddresses(Array.isArray(data.deliveryAddresses) ? data.deliveryAddresses : []);
      } else {
        const res = await fetch('/api/cards/status');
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

  const activeSpec =
    editions.find((e) => e.id === selectedEdition) ?? {
      id: selectedEdition,
      name: selectedEdition === 'premium' ? 'VINTORA PREMIUM' : 'VINTORA STANDARD',
      tagline:
        selectedEdition === 'premium'
          ? 'Elevated obsidian & brushed-gold edition crafted for private atelier members.'
          : 'Everyday heritage access for shopping, groceries, dining, and global checkout.',
      material:
        selectedEdition === 'premium'
          ? 'Obsidian Alloy with Brushed Antique-Gold Foil Edge'
          : 'Brushed Espresso-Bronze Composite',
      annualFeeLabel: 'Pending approved issuing partner schedule',
      defaultDailyLimitUsdCents: selectedEdition === 'premium' ? 500000 : 100000,
      maxDailyLimitUsdCents: selectedEdition === 'premium' ? 2500000 : 500000,
      defaultMonthlyLimitUsdCents: selectedEdition === 'premium' ? 2000000 : 500000,
      maxMonthlyLimitUsdCents: selectedEdition === 'premium' ? 10000000 : 2500000,
      highlights: [],
      eligibilityNote:
        'Requires an approved issuing partner, completed KYC verification, and local regulatory authorization.',
    };

  const activeApp =
    applications.find(
      (a) => a.edition === selectedEdition && a.status !== 'cancelled' && a.status !== 'declined',
    ) ?? null;
  const recentEditionApps = applications.filter((a) => a.edition === selectedEdition);
  const editionEvents = events.filter((e) => e.edition === selectedEdition);
  const isIssued = Boolean(activeApp && activeApp.cardState !== 'not_issued' && activeApp.cardLast4);

  const handleApply = async (e: React.FormEvent) => {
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

  const handleReportSubmit = async (e: React.FormEvent) => {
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
          : `${activeSpec.name} spending & transaction permission preferences saved (will synchronize automatically once issued).`,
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
      className="space-y-6"
    >
      {/* Hero Edition Stage */}
      <div className="vintora-ambient-espresso rounded-[8px] border border-[#C9A46B]/30 p-5 sm:p-8 text-[#F7F3EC] overflow-hidden relative">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#C9A46B]/20 pb-5">
          <div>
            <div className="flex items-center gap-2 -ml-3">
              <VintoraLogo tone="gold" size="sm" alignLeft />
              <span className="vintora-kicker-gold text-[10px] sm:text-xs">Card Atelier</span>
            </div>
            <h2 className="mt-1 font-display text-2xl sm:text-3xl text-[#F7F3EC]">
              VINTORA Cards
            </h2>
            <p className="text-xs text-[#CBBFAE] mt-1 max-w-xl">
              Apply for and manage your VINTORA Standard or Premium card edition. Card issuance connects strictly to approved issuing partners — no cards are simulated or falsely issued.
            </p>
          </div>

          {/* Animated Edition Switcher (exactly 2 editions) */}
          <div
            role="tablist"
            aria-label="VINTORA Card Edition"
            className="inline-flex p-1 rounded-[6px] bg-[#0F0C09]/70 border border-[#C9A46B]/30 self-start sm:self-auto shrink-0"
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
                  className={`relative px-4 py-2 text-[11px] sm:text-xs font-semibold tracking-[0.12em] uppercase rounded-[4px] transition-colors ${
                    active ? 'text-[#16120F]' : 'text-[#CBBFAE] hover:text-[#F7F3EC]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="vintora-card-edition-pill"
                      transition={prefersReduced ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
                      className={`absolute inset-0 rounded-[4px] ${
                        ed === 'premium'
                          ? 'bg-gradient-to-r from-[#EBD1A0] via-[#DFC08A] to-[#B68D4D]'
                          : 'bg-[#EDE4D4]'
                      }`}
                    />
                  )}
                  <span className="relative z-10 inline-flex items-center gap-1.5">
                    {ed === 'premium' && <Sparkles className="w-3 h-3" />}
                    {ed === 'standard' ? 'Standard' : 'Premium'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Card Showcase + Edition Overview */}
        <AnimatePresence mode="wait">
          <motion.div
            key={selectedEdition}
            initial={prefersReduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0, y: -10, scale: 0.98 }}
            transition={{ duration: 0.34, ease: VINTORA_EASE }}
            className="grid grid-cols-1 xl:grid-cols-12 gap-7 items-center pt-7"
          >
            <div className="xl:col-span-6">
              <CardArtwork
                edition={selectedEdition}
                cardholderName={activeApp?.cardholderName || user?.displayName || 'VINTORA MEMBER'}
                cardLast4={activeApp?.cardLast4 ?? null}
                issued={isIssued}
              />
            </div>

            <div className="xl:col-span-6 space-y-4">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3
                  className={`font-display text-2xl sm:text-3xl tracking-wide ${
                    selectedEdition === 'premium' ? 'vintora-gold-text' : 'text-[#F7F3EC]'
                  }`}
                >
                  {activeSpec.name}
                </h3>
                {activeApp && (
                  <span
                    className={`px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] rounded-[3px] border ${statusBadgeClasses(activeApp.status)}`}
                  >
                    {activeApp.statusLabel}
                  </span>
                )}
              </div>

              <p className="text-xs sm:text-sm text-[#D6CBB9] leading-relaxed">
                {activeSpec.tagline}
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px] pt-1">
                <div className="p-3 rounded-[4px] bg-[#1D1611]/70 border border-[#C9A46B]/20">
                  <p className="text-[#B5A796] uppercase tracking-[0.12em] text-[9px]">Finish</p>
                  <p className="text-[#F7F3EC] font-medium mt-0.5">{activeSpec.material}</p>
                </div>
                <div className="p-3 rounded-[4px] bg-[#1D1611]/70 border border-[#C9A46B]/20">
                  <p className="text-[#B5A796] uppercase tracking-[0.12em] text-[9px]">Fee Schedule</p>
                  <p className="text-[#F7F3EC] font-medium mt-0.5">{activeSpec.annualFeeLabel}</p>
                </div>
              </div>

              {activeSpec.highlights.length > 0 && (
                <ul className="space-y-1.5 text-xs text-[#D6CBB9]">
                  {activeSpec.highlights.map((h) => (
                    <li key={h} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#DFC08A] shrink-0 mt-0.5" />
                      <span>{h}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-2 flex flex-wrap items-center gap-3">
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
                    className={
                      selectedEdition === 'premium' ? 'vintora-btn-gold' : 'vintora-btn-outline-light'
                    }
                  >
                    <CreditCard className="w-4 h-4" />
                    {showApplyForm
                      ? 'Close Application Form'
                      : `Apply for ${selectedEdition === 'premium' ? 'Premium' : 'Standard'}`}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-2 text-xs text-[#DFC08A] font-mono-tabular">
                    <ShieldCheck className="w-4 h-4" />
                    Ref: {activeApp.applicationRef} · {activeApp.cardStateLabel}
                  </span>
                )}
              </div>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Feedback banners */}
      {notice && (
        <div className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#2C5E44]/40 bg-[#EDF5F0] dark:bg-[#1A2A21] text-xs text-[#2C5E44] dark:text-[#8FD1AE]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#8E2D24]/40 bg-[#F9EFEE] dark:bg-[#2E1917] text-xs text-[#8E2D24] dark:text-[#F09A91]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {/* Honest Infrastructure & Issuing Connectivity Status */}
      {capabilities && (
        <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                Issuing Infrastructure &amp; Wallet Status
              </h3>
              <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                Live server connectivity for card issuance, identity verification (KYC), and VINTORA Wallet.
              </p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-[3px] border text-[11px] font-medium ${
                capabilities.issuerConfigured
                  ? statusBadgeClasses('active')
                  : statusBadgeClasses('pending_issuer_onboarding')
              }`}
            >
              {capabilities.issuerStatusLabel}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div className="p-3.5 rounded-[4px] bg-[#FCFBF8] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-1">
              <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">Card Issuer</p>
              <p className="text-[#4E433A] dark:text-[#CBBFAE]">
                {capabilities.issuerConfigured
                  ? `Provider: ${capabilities.issuerProvider}`
                  : 'Not connected (credentials pending)'}
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] bg-[#FCFBF8] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-1">
              <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">Identity Verification (KYC)</p>
              <p className="text-[#4E433A] dark:text-[#CBBFAE]">
                {capabilities.kycProviderConfigured
                  ? `Connected: ${capabilities.kycProviderName}`
                  : 'Awaiting regulated KYC provider'}
              </p>
            </div>
            <div className="p-3.5 rounded-[4px] bg-[#FCFBF8] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-1">
              <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">VINTORA Wallet Ledger</p>
              <p className="text-[#4E433A] dark:text-[#CBBFAE]">
                {capabilities.walletLedgerConnected
                  ? 'Connected'
                  : 'Not yet provisioned (express checkout only)'}
              </p>
            </div>
          </div>

          {!capabilities.issuerConfigured && (
            <div className="p-3.5 rounded-[4px] bg-[#EDE4D4]/75 dark:bg-[#261E18] border border-[#C9A46B]/40 text-xs text-[#3C3026] dark:text-[#E7DCCA] flex items-start gap-2.5">
              <Lock className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A] shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p>{capabilities.issuerStatusDetail}</p>
                <p className="text-[11px] text-[#5B4F44] dark:text-[#CBBFAE]">
                  Sensitive card numbers, CVVs, PINs, and identity documents are never collected or stored by VINTORA.
                </p>
              </div>
            </div>
          )}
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
            className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-4 overflow-hidden"
          >
            <div>
              <h3 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC]">
                Apply for {activeSpec.name}
              </h3>
              <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                Market: <strong>{countryCfg.name}</strong> ({currency}). {activeSpec.eligibilityNote}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="vintora-label dark:text-[#D6CBB9]">Name on Card</label>
                <input
                  required
                  minLength={2}
                  maxLength={64}
                  value={cardholderName}
                  onChange={(e) => setCardholderName(e.target.value)}
                  placeholder="As shown on your legal ID"
                  className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                />
              </div>

              <div>
                <label className="vintora-label dark:text-[#D6CBB9]">
                  Preferred Delivery Address (Optional)
                </label>
                <select
                  value={deliveryAddressId}
                  onChange={(e) => setDeliveryAddressId(e.target.value)}
                  className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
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
              <label className="vintora-label dark:text-[#D6CBB9]">Optional Note</label>
              <textarea
                rows={2}
                maxLength={400}
                value={applicantNote}
                onChange={(e) => setApplicantNote(e.target.value)}
                placeholder="Any preferred contact or travel market details (do not enter ID numbers or passwords)."
                className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button type="submit" disabled={busy} className="vintora-btn-primary">
                {busy ? 'Submitting...' : `Submit ${selectedEdition === 'premium' ? 'Premium' : 'Standard'} Application`}
              </button>
              <button
                type="button"
                onClick={() => setShowApplyForm(false)}
                className="vintora-btn-secondary dark:border-[#5C4A3B] dark:text-[#D6CBB9]"
              >
                Cancel
              </button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Active Application Status, KYC & Lifecycle Controls */}
      {user && activeApp && (
        <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#DCD2C2] dark:border-[#3D3027] pb-4">
            <div>
              <p className="text-[11px] uppercase tracking-[0.14em] text-[#8A653A] dark:text-[#DFC08A] font-semibold">
                Application Reference: <span className="font-mono-tabular">{activeApp.applicationRef}</span>
              </p>
              <h3 className="font-display text-xl text-[#16120F] dark:text-[#F7F3EC] mt-0.5">
                {activeSpec.name} — {activeApp.statusLabel}
              </h3>
              <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                {activeApp.statusReason}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span className={`px-2.5 py-1 rounded-[3px] border text-[10px] font-semibold uppercase ${statusBadgeClasses(activeApp.kycStatus)}`}>
                KYC: {activeApp.kycStatus.replace(/_/g, ' ')}
              </span>
              <span className={`px-2.5 py-1 rounded-[3px] border text-[10px] font-semibold uppercase ${statusBadgeClasses(activeApp.cardState)}`}>
                Card: {activeApp.cardStateLabel}
              </span>
            </div>
          </div>

          {/* Supported Application & Issuer-Gated Actions */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              disabled={busy || activeApp.kycStatus === 'pending_provider'}
              onClick={() => handleRequestKyc(activeApp.id)}
              className="p-3.5 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] hover:border-[#C9A46B] text-left transition-colors disabled:opacity-60"
            >
              <ShieldCheck className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A] mb-1.5" />
              <p className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                {activeApp.kycStatus === 'pending_provider'
                  ? 'KYC Readiness Noted'
                  : 'Identity Verification'}
              </p>
              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-0.5">
                {capabilities?.kycProviderConfigured
                  ? 'Start provider verification'
                  : 'Register readiness (no ID uploaded)'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleIssuerOnlyProbe('secure-details')}
              className="p-3.5 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] opacity-75 hover:opacity-100 text-left transition-opacity"
            >
              <EyeOff className="w-4 h-4 text-[#706256] dark:text-[#A89A8A] mb-1.5" />
              <p className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                Secure Card Details
              </p>
              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-0.5">
                {isIssued ? 'Ephemeral issuer session' : 'Locked until issued'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleIssuerOnlyProbe('activate')}
              className="p-3.5 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] opacity-75 hover:opacity-100 text-left transition-opacity"
            >
              <RefreshCw className="w-4 h-4 text-[#706256] dark:text-[#A89A8A] mb-1.5" />
              <p className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                Activate Card
              </p>
              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-0.5">
                {isIssued ? 'Activate issued card' : 'Requires issued card'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => handleIssuerOnlyProbe('freeze')}
              className="p-3.5 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] opacity-75 hover:opacity-100 text-left transition-opacity"
            >
              <Snowflake className="w-4 h-4 text-[#706256] dark:text-[#A89A8A] mb-1.5" />
              <p className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                Freeze / Unfreeze
              </p>
              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-0.5">
                {isIssued ? 'Toggle live freeze state' : 'Requires issued card'}
              </p>
            </button>
          </div>

          {/* Report Lost/Compromised/Replacement & Cancel Application */}
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#E6DDD0] dark:border-[#2C241E]">
            <button
              type="button"
              onClick={() => {
                setShowReportForm((v) => !v);
                setConfirmCancelId(null);
              }}
              className="vintora-btn-secondary py-2 px-3.5 text-xs dark:border-[#5C4A3B] dark:text-[#E7DCCA]"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              Report Lost / Request Replacement
            </button>

            <button
              type="button"
              onClick={handleLoadTransactions}
              className="vintora-btn-secondary py-2 px-3.5 text-xs dark:border-[#5C4A3B] dark:text-[#E7DCCA]"
            >
              <History className="w-3.5 h-3.5" />
              Review Card Transactions
            </button>

            {confirmCancelId === activeApp.id ? (
              <div className="flex items-center gap-2 ml-auto">
                <span className="text-xs text-[#8E2D24] dark:text-[#F09A91]">Cancel this application?</span>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleCancelApplication(activeApp.id)}
                  className="px-3 py-1.5 rounded-[4px] bg-[#8E2D24] text-white text-xs font-semibold"
                >
                  Confirm Cancel
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmCancelId(null)}
                  className="px-3 py-1.5 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] text-xs"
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
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs rounded-[4px] border border-[#8E2D24]/40 text-[#8E2D24] dark:text-[#F09A91] hover:bg-[#F9EFEE] dark:hover:bg-[#2E1917] ml-auto"
              >
                <Ban className="w-3.5 h-3.5" />
                {isIssued ? 'Cancel Card' : 'Cancel Application'}
              </button>
            )}
          </div>

          {txMessage && (
            <div className="p-3 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] text-xs text-[#4E433A] dark:text-[#CBBFAE]">
              {txMessage}
            </div>
          )}

          {showReportForm && (
            <form
              onSubmit={handleReportSubmit}
              className="p-4 rounded-[6px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-3"
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                <AlertTriangle className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                Report Lost, Compromised, or Request Replacement
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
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
                    className={`px-3 py-2 text-xs rounded-[4px] border ${
                      reportType === opt.id
                        ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F]'
                        : 'bg-[#FCFBF8] dark:bg-[#1E1915] text-[#4E433A] dark:text-[#CBBFAE] border-[#DCD2C2] dark:border-[#3D3027]'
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
                className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
              />
              <div className="flex gap-2">
                <button type="submit" disabled={busy} className="vintora-btn-primary py-2 text-xs">
                  {busy ? 'Recording...' : 'Submit Report'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowReportForm(false)}
                  className="vintora-btn-secondary py-2 text-xs"
                >
                  Close
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Transaction Permissions & Spending Limit Preferences */}
      <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
              <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                Transaction Permissions &amp; Spending Limits
              </h3>
            </div>
            <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-0.5">
              Saved preferences for <strong>{activeSpec.name}</strong>. Enforcement synchronizes automatically once issued by an approved partner bank.
            </p>
          </div>
          {!isIssued && (
            <span className="px-2 py-0.5 text-[10px] font-medium rounded-[3px] border border-[#C9A46B]/45 bg-[#FBF4E6] dark:bg-[#2D2216] text-[#7D5A2B] dark:text-[#DFC08A]">
              Preferences — Awaiting Issuer Sync
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              { key: 'allowOnline', label: 'Online & E-Commerce Payments', note: 'Allow web and mobile checkout purchases.' },
              { key: 'allowInternational', label: 'International Transactions', note: 'Allow cross-border merchant charges.' },
              { key: 'allowContactless', label: 'Contactless Tap-to-Pay', note: 'Allow NFC tap terminals once issued.' },
              { key: 'allowAtm', label: 'ATM Cash Withdrawals', note: 'Allow supported ATM withdrawals once issued.' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="p-3.5 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] flex items-start justify-between gap-3 cursor-pointer"
            >
              <div>
                <p className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">{item.label}</p>
                <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] mt-0.5">{item.note}</p>
              </div>
              <input
                type="checkbox"
                checked={draftControls[item.key]}
                onChange={(e) =>
                  setDraftControls((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="w-4 h-4 accent-[#4A1F24] mt-0.5 shrink-0"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="vintora-label dark:text-[#D6CBB9]">
              Daily Limit Preference (USD, max ${(activeSpec.maxDailyLimitUsdCents / 100).toLocaleString()})
            </label>
            <input
              type="number"
              min={10}
              max={activeSpec.maxDailyLimitUsdCents / 100}
              step={50}
              value={Math.round(draftControls.dailyLimitUsdCents / 100)}
              onChange={(e) =>
                setDraftControls((prev) => ({
                  ...prev,
                  dailyLimitUsdCents: Math.max(0, Number(e.target.value) || 0) * 100,
                }))
              }
              className="vintora-input font-mono-tabular dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
            />
          </div>
          <div>
            <label className="vintora-label dark:text-[#D6CBB9]">
              Monthly Limit Preference (USD, max ${(activeSpec.maxMonthlyLimitUsdCents / 100).toLocaleString()})
            </label>
            <input
              type="number"
              min={50}
              max={activeSpec.maxMonthlyLimitUsdCents / 100}
              step={100}
              value={Math.round(draftControls.monthlyLimitUsdCents / 100)}
              onChange={(e) =>
                setDraftControls((prev) => ({
                  ...prev,
                  monthlyLimitUsdCents: Math.max(0, Number(e.target.value) || 0) * 100,
                }))
              }
              className="vintora-input font-mono-tabular dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
            />
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => handleSaveControls('controls')}
          className="vintora-btn-primary py-2 text-xs"
        >
          {busy ? 'Saving...' : 'Save Spending & Permission Preferences'}
        </button>
      </div>

      {/* Card Notifications */}
      <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
          <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
            Card Notification Preferences
          </h3>
        </div>

        <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
          {(
            [
              { key: 'notifTransactions', label: 'Transaction Alerts', note: 'Instant notices when a card charge settles.' },
              { key: 'notifSecurity', label: 'Security & Freeze Alerts', note: 'Application updates, KYC steps, and security reports.' },
              { key: 'notifDeclines', label: 'Declined Attempts', note: 'Alerts if a transaction is declined by a limit or rule.' },
              { key: 'notifLimitAlerts', label: 'Spending Limit Alerts', note: 'Reminders when approaching daily or monthly thresholds.' },
              { key: 'notifStatements', label: 'Monthly Statement Summaries', note: 'Digest notifications for card activity statements.' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="py-3 flex items-center justify-between gap-4 cursor-pointer"
            >
              <div>
                <p className="text-xs sm:text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">{item.label}</p>
                <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">{item.note}</p>
              </div>
              <input
                type="checkbox"
                checked={draftControls[item.key]}
                onChange={(e) =>
                  setDraftControls((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
                className="w-4 h-4 accent-[#4A1F24] shrink-0"
              />
            </label>
          ))}
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => handleSaveControls('notifications')}
          className="vintora-btn-primary py-2 text-xs"
        >
          {busy ? 'Saving...' : 'Save Card Notifications'}
        </button>
      </div>

      {/* Application History & Card Activity Timeline */}
      {user && (
        <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
            <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
              {activeSpec.name} Activity &amp; Application History
            </h3>
          </div>

          {recentEditionApps.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#706256] dark:text-[#A89A8A]">
                Applications
              </p>
              <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E] border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px]">
                {recentEditionApps.map((app) => (
                  <div
                    key={app.id}
                    className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FCFBF8] dark:bg-[#14110E]"
                  >
                    <div>
                      <span className="font-mono-tabular font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                        {app.applicationRef}
                      </span>
                      <span className="text-[#706256] dark:text-[#A89A8A]">
                        {' '}· {app.cardholderName} · {app.countryCode} ({app.currency})
                      </span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <span className={`px-2 py-0.5 rounded-[3px] border text-[10px] font-medium ${statusBadgeClasses(app.status)}`}>
                        {app.statusLabel}
                      </span>
                      <span className="text-[11px] text-[#706256] dark:text-[#A89A8A] tabular-nums">
                        {new Date(app.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {editionEvents.length === 0 ? (
            <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
              No activity recorded yet for {activeSpec.name}.
            </p>
          ) : (
            <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E] border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px] max-h-64 overflow-y-auto">
              {editionEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#FCFBF8] dark:bg-[#14110E]"
                >
                  <span className="text-[#3C3026] dark:text-[#E7DCCA]">{ev.summary}</span>
                  <span className="text-[#706256] dark:text-[#A89A8A] tabular-nums shrink-0">
                    {new Date(ev.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
