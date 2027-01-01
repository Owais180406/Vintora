import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  User,
  Globe,
  ShoppingBag,
  MapPin,
  CreditCard,
  WalletCards,
  Bell,
  ShieldCheck,
  Palette,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Plus,
  Building2,
  Lock,
  Mail,
  Download,
  Laptop,
  KeyRound,
  LogOut,
  History,
} from 'lucide-react';
import {
  auth,
  authFetch,
  resendVerificationEmail,
  resetPassword,
} from '../lib/firebase.ts';
import { apiFetch, safeReadJson } from '../lib/apiClient.ts';
import {
  LANGUAGES,
  getCountryConfig,
} from '../lib/commerceConfig.ts';
import { CountryCurrencySelector } from './CountryCurrencySelector.tsx';
import { PaymentDirectoryExplorer } from './PaymentDirectoryExplorer.tsx';
import { BankLogo } from './BankLogo.tsx';
import { VintoraCardsView } from './VintoraCardsView.tsx';
import { VintoraLogo, VintoraWordmark, renderVintoraText } from './VintoraLogo.tsx';
import { formatMoney, formatPaymentStatus } from '../lib/currency.ts';
import type {
  CategoryView,
  CurrencyCode,
  OrderView,
  SavedAddress,
  UserProfile,
} from '../types.ts';

type SettingsTab =
  | 'account'
  | 'preferences'
  | 'shopping'
  | 'addresses'
  | 'payments'
  | 'cards'
  | 'notifications'
  | 'privacy'
  | 'appearance';

interface SettingsViewProps {
  user: UserProfile | null;
  categories: CategoryView[];
  orders: OrderView[];
  countryCode: string;
  currency: CurrencyCode;
  language?: string;
  fxRates: Record<string, number>;
  themeMode: 'light' | 'dark' | 'system';
  onCountryChange: (code: string, syncCurrency?: boolean) => void;
  onCurrencyChange: (next: CurrencyCode) => void;
  onLanguageChange?: (lang: string) => void;
  onThemeChange: (mode: 'light' | 'dark' | 'system') => void;
  onProfileUpdated: (next: UserProfile) => void;
  onRequireAuth: (message: string) => void;
  onBackToMarketplace: () => void;
}

const TIME_ZONES = [
  'UTC',
  'Asia/Karachi',
  'Asia/Dubai',
  'Asia/Riyadh',
  'Europe/London',
  'Europe/Berlin',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'America/Toronto',
  'Australia/Sydney',
];

const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD MMM YYYY'];

export function SettingsView({
  user,
  categories,
  orders,
  countryCode,
  currency,
  language = 'en',
  fxRates,
  themeMode,
  onCountryChange,
  onCurrencyChange,
  onLanguageChange,
  onThemeChange,
  onProfileUpdated,
  onRequireAuth,
  onBackToMarketplace,
}: SettingsViewProps) {
  const [tab, setTab] = useState<SettingsTab>('account');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Account fields
  const [displayName, setDisplayName] = useState(user?.displayName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');

  // Preferences fields
  const [preferredCountry, setPreferredCountry] = useState(user?.preferredCountry || countryCode);
  const [preferredRegion, setPreferredRegion] = useState(user?.preferredRegion ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState(user?.preferredLanguage || language || 'en');
  const [preferredCurrency, setPreferredCurrency] = useState<CurrencyCode>(
    user?.preferredCurrency || currency,
  );
  const [timeZone, setTimeZone] = useState(user?.timeZone || 'UTC');
  const [dateFormat, setDateFormat] = useState(user?.dateFormat || 'DD/MM/YYYY');
  const [measurementUnit, setMeasurementUnit] = useState<'metric' | 'imperial'>(
    user?.measurementUnit || 'metric',
  );

  // Shopping prefs
  const [favoriteCategories, setFavoriteCategories] = useState<string[]>(
    user?.favoriteCategories ?? [],
  );
  const [aiPersonalization, setAiPersonalization] = useState<boolean>(
    user?.aiPersonalization ?? true,
  );

  // Payments pref
  const [preferredPaymentMethod, setPreferredPaymentMethod] = useState<string>(
    user?.preferredPaymentMethod || 'cod',
  );

  // Notifications
  const [notifOrderUpdates, setNotifOrderUpdates] = useState(user?.notifOrderUpdates ?? true);
  const [notifShipping, setNotifShipping] = useState(user?.notifShipping ?? true);
  const [notifPayments, setNotifPayments] = useState(user?.notifPayments ?? true);
  const [notifPromos, setNotifPromos] = useState(user?.notifPromos ?? false);
  const [notifAiSuggestions, setNotifAiSuggestions] = useState(user?.notifAiSuggestions ?? true);
  const [notifSellerUpdates, setNotifSellerUpdates] = useState(user?.notifSellerUpdates ?? true);

  // Privacy & Security Center
  const [privacyAnalytics, setPrivacyAnalytics] = useState(user?.privacyAnalytics ?? false);
  const [deletionReason, setDeletionReason] = useState('');
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [activeSessions, setActiveSessions] = useState<
    Array<{ id: number; deviceLabel: string; createdAt: string; expiresAt: string; isCurrent: boolean }>
  >([]);
  const [securityEvents, setSecurityEvents] = useState<
    Array<{ id: number; action: string; entityType: string; summary: string; createdAt: string }>
  >([]);
  const [authConfig, setAuthConfig] = useState<{
    passwordHashing?: string;
    totpMfaAvailable?: boolean;
    passkeyWebAuthnAvailable?: boolean;
    emailDeliveryConfigured?: boolean;
  } | null>(null);
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [brokenAvatarUrl, setBrokenAvatarUrl] = useState<string | null>(null);

  // Password change
  const [showChangePw, setShowChangePw] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  // Addresses CRUD
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [showAddressForm, setShowAddressForm] = useState(false);
  const [addrLabel, setAddrLabel] = useState('Home');
  const [addrName, setAddrName] = useState(user?.displayName ?? '');
  const [addrPhone, setAddrPhone] = useState(user?.phone ?? '');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrApt, setAddrApt] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrRegion, setAddrRegion] = useState('');
  const [addrCountry, setAddrCountry] = useState(countryCode);
  const [addrPostal, setAddrPostal] = useState('');
  const [addrDefaultShip, setAddrDefaultShip] = useState(true);
  const [addrDefaultBill, setAddrDefaultBill] = useState(false);

  useEffect(() => {
    if (user) {
      setDisplayName(user.displayName ?? '');
      setPhone(user.phone ?? '');
      setPreferredCountry(user.preferredCountry || countryCode);
      setPreferredRegion(user.preferredRegion ?? '');
      setPreferredLanguage(user.preferredLanguage || 'en');
      setPreferredCurrency(user.preferredCurrency || currency);
      setTimeZone(user.timeZone || 'UTC');
      setDateFormat(user.dateFormat || 'DD/MM/YYYY');
      setMeasurementUnit(user.measurementUnit || 'metric');
      setFavoriteCategories(user.favoriteCategories ?? []);
      setAiPersonalization(user.aiPersonalization ?? true);
      setPreferredPaymentMethod(user.preferredPaymentMethod || 'cod');
      setNotifOrderUpdates(user.notifOrderUpdates ?? true);
      setNotifShipping(user.notifShipping ?? true);
      setNotifPayments(user.notifPayments ?? true);
      setNotifPromos(user.notifPromos ?? false);
      setNotifAiSuggestions(user.notifAiSuggestions ?? true);
      setNotifSellerUpdates(user.notifSellerUpdates ?? true);
      setPrivacyAnalytics(user.privacyAnalytics ?? false);
      setAddrName(user.displayName ?? '');
      setAddrPhone(user.phone ?? '');
    }
  }, [user, countryCode, currency]);

  const loadAddresses = async () => {
    if (!user) return;
    setLoadingAddresses(true);
    try {
      const res = await authFetch('/api/addresses');
      if (res.ok) {
        const data = await res.json();
        setAddresses(data.addresses ?? []);
      }
    } catch {
      // handled quietly
    } finally {
      setLoadingAddresses(false);
    }
  };

  const loadSecurityCenter = async () => {
    setLoadingSecurity(true);
    try {
      const cfgRes = await apiFetch('/api/auth/config-status');
      if (cfgRes.ok) {
        const cfg = await safeReadJson<{
          passwordHashing?: string;
          totpMfaAvailable?: boolean;
          passkeyWebAuthnAvailable?: boolean;
          emailDeliveryConfigured?: boolean;
        }>(cfgRes);
        if (cfg) setAuthConfig(cfg);
      }
      if (user) {
        const [sessRes, evRes] = await Promise.all([
          authFetch('/api/auth/sessions'),
          authFetch('/api/auth/security-events'),
        ]);
        if (sessRes.ok) {
          const sd = await safeReadJson<{
            sessions?: Array<{ id: number; deviceLabel: string; createdAt: string; expiresAt: string; isCurrent: boolean }>;
          }>(sessRes);
          setActiveSessions(Array.isArray(sd?.sessions) ? sd.sessions : []);
        }
        if (evRes.ok) {
          const ed = await safeReadJson<{
            events?: Array<{ id: number; action: string; entityType: string; summary: string; createdAt: string }>;
          }>(evRes);
          setSecurityEvents(Array.isArray(ed?.events) ? ed.events : []);
        }
      }
    } catch {
      // keep silent; UI shows empty states cleanly
    } finally {
      setLoadingSecurity(false);
    }
  };

  useEffect(() => {
    if (user && tab === 'addresses') {
      loadAddresses();
    }
    if (tab === 'privacy') {
      loadSecurityCenter();
    }
  }, [user, tab]);

  const clearFeedback = () => {
    setNotice(null);
    setError(null);
  };

  const patchSettings = async (payload: Record<string, unknown>, successMsg: string) => {
    clearFeedback();
    if (!user) {
      // Guest fallback for local country/currency/theme only
      if (typeof payload.preferredCountry === 'string') {
        onCountryChange(payload.preferredCountry, false);
      }
      if (typeof payload.preferredCurrency === 'string') {
        onCurrencyChange(payload.preferredCurrency as CurrencyCode);
      }
      if (typeof payload.preferredLanguage === 'string') {
        onLanguageChange?.(payload.preferredLanguage);
      }
      if (typeof payload.themeMode === 'string') {
        onThemeChange(payload.themeMode as 'light' | 'dark' | 'system');
      }
      setNotice('Saved in this browser. Sign in to sync across devices.');
      return;
    }

    setSaving(true);
    try {
      const res = await authFetch('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save settings.');
      if (data.user) {
        onProfileUpdated(data.user as UserProfile);
      }
      if (typeof payload.preferredCountry === 'string') {
        onCountryChange(payload.preferredCountry, false);
      }
      if (typeof payload.preferredCurrency === 'string') {
        onCurrencyChange(payload.preferredCurrency as CurrencyCode);
      }
      if (typeof payload.preferredLanguage === 'string') {
        onLanguageChange?.(payload.preferredLanguage);
      }
      if (typeof payload.themeMode === 'string') {
        onThemeChange(payload.themeMode as 'light' | 'dark' | 'system');
      }
      setNotice(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (!user) {
      onRequireAuth('Sign in to save shipping addresses to your account.');
      return;
    }
    const cfg = getCountryConfig(addrCountry);
    const re = new RegExp(cfg.postalPattern);
    if (!re.test(addrPostal.trim())) {
      setError(`Please enter a valid ${cfg.postalLabel} for ${cfg.name} (e.g. ${cfg.postalPlaceholder}).`);
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/addresses', {
        method: 'POST',
        body: JSON.stringify({
          label: addrLabel,
          recipientName: addrName,
          phone: addrPhone,
          streetAddress: addrStreet,
          apartment: addrApt,
          city: addrCity,
          regionState: addrRegion,
          countryCode: addrCountry,
          postalCode: addrPostal,
          isDefaultShipping: addrDefaultShip,
          isDefaultBilling: addrDefaultBill,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save address.');
      setAddrStreet('');
      setAddrApt('');
      setAddrCity('');
      setAddrRegion('');
      setAddrPostal('');
      setShowAddressForm(false);
      await loadAddresses();
      setNotice('Address saved to your account.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save address.');
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefaultAddress = async (id: number, type: 'shipping' | 'billing') => {
    clearFeedback();
    const res = await authFetch(`/api/addresses/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(
        type === 'shipping' ? { isDefaultShipping: true } : { isDefaultBilling: true },
      ),
    });
    if (res.ok) {
      await loadAddresses();
      setNotice(`Updated default ${type} address.`);
    }
  };

  const handleDeleteAddress = async (id: number) => {
    clearFeedback();
    const res = await authFetch(`/api/addresses/${id}`, { method: 'DELETE' });
    if (res.ok) {
      await loadAddresses();
      setNotice('Address removed.');
    }
  };

  const handlePasswordReset = async () => {
    clearFeedback();
    if (!user?.email) return;
    setSaving(true);
    try {
      const res = await resetPassword(user.email);
      if (res.emailDeliveryConfigured) {
        setNotice(res.message);
      } else {
        setNotice(`${res.message}`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset link.');
    } finally {
      setSaving(false);
    }
  };

  const handleResendVerification = async () => {
    clearFeedback();
    setSaving(true);
    try {
      const msg = await resendVerificationEmail();
      setNotice(msg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification email.');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword: confirmNewPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update password.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      setShowChangePw(false);
      setNotice(data.message || 'Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestDeletion = async () => {
    clearFeedback();
    setSaving(true);
    try {
      const res = await authFetch('/api/settings/request-deletion', {
        method: 'POST',
        body: JSON.stringify({ reason: deletionReason || 'Requested from Account Settings.' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit request.');
      if (data.user) onProfileUpdated(data.user as UserProfile);
      setConfirmDeleteOpen(false);
      setDeletionReason('');
      setNotice('Account deletion request recorded for privacy team review.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit request.');
    } finally {
      setSaving(false);
    }
  };

  const handleRevokeSession = async (sessionId: number) => {
    clearFeedback();
    try {
      const res = await authFetch(`/api/auth/sessions/${sessionId}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not revoke session.');
      setNotice(data.revokedCurrent ? 'Current session revoked. Please sign in again when needed.' : 'Device session revoked.');
      await loadSecurityCenter();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke session.');
    }
  };

  const handleRevokeAllSessions = async () => {
    clearFeedback();
    setSaving(true);
    try {
      const res = await authFetch('/api/auth/logout-all', { method: 'POST' });
      if (!res.ok) throw new Error('Could not revoke all sessions.');
      setActiveSessions([]);
      setNotice('All active sessions across your devices have been revoked.');
      await loadSecurityCenter();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke sessions.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportData = async () => {
    clearFeedback();
    setExportingData(true);
    try {
      const res = await authFetch('/api/privacy/export');
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error((d as { error?: string }).error || 'Could not export account data.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vintora-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setNotice('Your account data export (JSON) has been downloaded.');
      await loadSecurityCenter();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to download account data.');
    } finally {
      setExportingData(false);
    }
  };

  const toggleCategory = (slug: string) => {
    setFavoriteCategories((prev) =>
      prev.includes(slug) ? prev.filter((s) => s !== slug) : [...prev, slug],
    );
  };

  const activeCountryCfg = getCountryConfig(preferredCountry || countryCode);
  const addrCountryCfg = getCountryConfig(addrCountry);
  const rate = fxRates[currency];

  const navItems: Array<{ id: SettingsTab; label: string; icon: typeof User }> = [
    { id: 'account', label: 'Account Settings', icon: User },
    { id: 'preferences', label: 'Regional & Currency', icon: Globe },
    { id: 'shopping', label: 'Shopping Preferences', icon: ShoppingBag },
    { id: 'addresses', label: 'Address Management', icon: MapPin },
    { id: 'payments', label: 'Payment & Banking', icon: CreditCard },
    { id: 'cards', label: 'VINTORA Cards', icon: WalletCards },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'privacy', label: 'Privacy & Security', icon: ShieldCheck },
    { id: 'appearance', label: 'Appearance', icon: Palette },
  ];

  const emailVerified = Boolean(user?.emailVerified || auth.currentUser?.emailVerified);

  return (
    <div className="bg-[#EFE9DF] dark:bg-[#14110E] min-h-[78vh] transition-colors">
      <div className="vintora-ambient-espresso border-b border-[#C9A46B]/25">
        <div className="vintora-container py-9 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <VintoraLogo tone="gold" size="sm" alignLeft />
              <p className="vintora-kicker-gold">Control Center</p>
            </div>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl text-[#F7F3EC]">Settings</h1>
            <p className="text-xs text-[#B5A796] mt-1">
              Manage your account, regional currency, delivery addresses, payment preferences, and privacy.
            </p>
          </div>
          <button
            type="button"
            onClick={onBackToMarketplace}
            className="vintora-btn-outline-light py-2 text-xs self-start sm:self-auto"
          >
            Back to Marketplace
          </button>
        </div>
      </div>

      <section className="vintora-container py-8 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Desktop sidebar / Mobile horizontal scrollable tabs */}
          <aside className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    clearFeedback();
                    setTab(item.id);
                  }}
                  className={`relative inline-flex items-center gap-2.5 px-3.5 py-2.5 text-xs sm:text-sm font-medium rounded-[4px] whitespace-nowrap shrink-0 text-left transition-colors ${
                    active
                      ? 'text-[#DFC08A] dark:text-[#16120F]'
                      : 'text-[#4E433A] dark:text-[#CBBFAE] bg-[#FCFBF8]/70 dark:bg-[#201A16] hover:bg-[#FCFBF8] dark:hover:bg-[#2B211B] border border-transparent hover:border-[#DCD2C2] dark:hover:border-[#3D3027]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="settingsActiveTabBg"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-[4px] bg-[#16120F] dark:bg-[#C9A46B] shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 w-4 h-4 shrink-0" />
                  <span className="relative z-10">{renderVintoraText(item.label)}</span>
                </button>
              );
            })}
          </aside>

          <div className="lg:col-span-9 space-y-5">
            {!user && (
              <div className="p-4 rounded-[6px] bg-[#EDE4D4] dark:bg-[#261E18] border border-[#C9A46B]/45 flex flex-wrap items-center justify-between gap-3 text-xs text-[#3C3026] dark:text-[#E7DCCA]">
                <span>
                  Browsing as guest — country, currency, and appearance save locally in this browser. Sign in to sync addresses, notifications, and account details.
                </span>
                <button
                  type="button"
                  onClick={() => onRequireAuth('Sign in or create an account to sync all settings.')}
                  className="vintora-btn-primary py-1.5 px-3.5 text-xs"
                >
                  Sign In
                </button>
              </div>
            )}

            {notice && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#2C5E44]/40 bg-[#EDF5F0] dark:bg-[#1A2A21] text-xs text-[#2C5E44] dark:text-[#8FD1AE]"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{renderVintoraText(notice)}</span>
              </motion.div>
            )}

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#8E2D24]/40 bg-[#F9EFEE] dark:bg-[#2E1917] text-xs text-[#8E2D24] dark:text-[#F09A91]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{renderVintoraText(error)}</span>
              </motion.div>
            )}

            {/* 1. ACCOUNT SETTINGS */}
            {tab === 'account' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center gap-4 border-b border-[#DCD2C2] dark:border-[#3D3027] pb-5">
                  <div className="w-14 h-14 rounded-full bg-[#16120F] border border-[#C9A46B]/60 overflow-hidden flex items-center justify-center text-[#DFC08A] font-display text-xl shrink-0">
                    {user?.photoUrl && brokenAvatarUrl !== user.photoUrl ? (
                      <img
                        src={user.photoUrl}
                        alt={user.displayName || 'Profile'}
                        referrerPolicy="no-referrer"
                        onError={() => setBrokenAvatarUrl(user.photoUrl ?? null)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      (user?.displayName || user?.email || 'G')[0]?.toUpperCase()
                    )}
                  </div>
                  <div>
                    <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                      {user ? user.displayName || <><VintoraWordmark /> Member</> : 'Guest Visitor'}
                    </h2>
                    <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                      {user
                        ? `${user.email} · ${emailVerified ? 'Email verified' : 'Email verification pending'}`
                        : 'Sign in to manage account security and verified email.'}
                    </p>
                  </div>
                </div>

                {user ? (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="vintora-label dark:text-[#D6CBB9]">Full Name</label>
                        <input
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                        />
                      </div>
                      <div>
                        <label className="vintora-label dark:text-[#D6CBB9]">Phone Number</label>
                        <input
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder={activeCountryCfg.phonePlaceholder}
                          className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="vintora-label dark:text-[#D6CBB9]">Email Address</label>
                      <input
                        value={user.email}
                        readOnly
                        className="vintora-input opacity-75 cursor-not-allowed dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#CBBFAE]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => patchSettings({ displayName, phone }, 'Account profile saved.')}
                        className="vintora-btn-primary"
                      >
                        {saving ? 'Saving...' : 'Save Account Details'}
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={handlePasswordReset}
                        className="vintora-btn-secondary"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        Send Password Reset Link
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          clearFeedback();
                          setShowChangePw((v) => !v);
                        }}
                        className="vintora-btn-secondary"
                      >
                        <Lock className="w-3.5 h-3.5" />
                        {showChangePw ? 'Cancel Password Change' : 'Change Password'}
                      </button>
                      {!emailVerified && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleResendVerification}
                          className="vintora-btn-secondary"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Resend Verification Email
                        </button>
                      )}
                    </div>
                    {showChangePw && (
                      <form
                        onSubmit={handleChangePassword}
                        className="p-4 rounded-[6px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-3"
                      >
                        <p className="text-xs font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                          Update Account Password
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {user.authProvider !== 'google' && (
                            <input
                              type="password"
                              required
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              placeholder="Current password"
                              autoComplete="current-password"
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          )}
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            placeholder="New password (8+ chars)"
                            autoComplete="new-password"
                            className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          />
                          <input
                            type="password"
                            required
                            minLength={8}
                            value={confirmNewPassword}
                            onChange={(e) => setConfirmNewPassword(e.target.value)}
                            placeholder="Confirm new password"
                            autoComplete="new-password"
                            className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          />
                        </div>
                        <button type="submit" disabled={saving} className="vintora-btn-gold py-2 px-4 text-xs">
                          {saving ? 'Updating...' : 'Save New Password'}
                        </button>
                      </form>
                    )}
                  </>
                ) : (
                  <p className="text-sm text-[#4E433A] dark:text-[#CBBFAE]">
                    Create an account or sign in to edit your full name, phone number, and password security settings.
                  </p>
                )}
              </div>
            )}

            {/* 2. REGIONAL & CURRENCY PREFERENCES */}
            {tab === 'preferences' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Personal & Regional Preferences
                  </h2>
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                    Your selected country automatically adjusts available payment methods, bank directories, postal validation, and shipping options.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Country / Market</label>
                    <CountryCurrencySelector
                      countryCode={preferredCountry}
                      currency={preferredCurrency}
                      onCountryChange={(code) => {
                        setPreferredCountry(code);
                        const cfg = getCountryConfig(code);
                        setPreferredCurrency(cfg.defaultCurrency);
                      }}
                      onCurrencyChange={(code) => setPreferredCurrency(code)}
                      onSuggestLanguage={(lang) => setPreferredLanguage(lang)}
                      mode="country"
                      variant="surface"
                    />
                  </div>

                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">
                      {activeCountryCfg.addressRegionLabel}
                    </label>
                    <input
                      value={preferredRegion}
                      onChange={(e) => setPreferredRegion(e.target.value)}
                      placeholder={`Enter ${activeCountryCfg.addressRegionLabel.toLowerCase()}`}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    />
                  </div>

                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Display Currency</label>
                    <CountryCurrencySelector
                      countryCode={preferredCountry}
                      currency={preferredCurrency}
                      onCountryChange={(code) => setPreferredCountry(code)}
                      onCurrencyChange={(code) => setPreferredCurrency(code)}
                      mode="currency"
                      variant="surface"
                    />
                  </div>

                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Language Preference</label>
                    <select
                      value={preferredLanguage}
                      onChange={(e) => setPreferredLanguage(e.target.value)}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] text-[#706256] dark:text-[#A89A8A]">
                      Navigation and AI Concierge adapt independently of your country. Legal & payment policies remain in reviewed English.
                    </p>
                  </div>

                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Time Zone</label>
                    <select
                      value={timeZone}
                      onChange={(e) => setTimeZone(e.target.value)}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    >
                      {TIME_ZONES.map((tz) => (
                        <option key={tz} value={tz}>
                          {tz}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="vintora-label dark:text-[#D6CBB9]">Date Format</label>
                    <select
                      value={dateFormat}
                      onChange={(e) => setDateFormat(e.target.value)}
                      className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                    >
                      {DATE_FORMATS.map((fmt) => (
                        <option key={fmt} value={fmt}>
                          {fmt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="vintora-label dark:text-[#D6CBB9]">Measurement Units</label>
                  <div className="inline-flex border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px] overflow-hidden">
                    {(['metric', 'imperial'] as const).map((unit) => (
                      <button
                        key={unit}
                        type="button"
                        onClick={() => setMeasurementUnit(unit)}
                        className={`px-4 py-2 text-xs font-medium capitalize transition-colors ${
                          measurementUnit === unit
                            ? 'bg-[#16120F] text-[#DFC08A] dark:bg-[#C9A46B] dark:text-[#16120F]'
                            : 'bg-[#FCFBF8] dark:bg-[#14110E] text-[#4E433A] dark:text-[#CBBFAE] hover:text-[#16120F] dark:hover:text-[#F7F3EC]'
                        }`}
                      >
                        {unit === 'metric' ? 'Metric (cm / kg)' : 'Imperial (in / lb)'}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-4 rounded-[4px] bg-[#EDE4D4] dark:bg-[#261E18] border border-[#DCD2C2] dark:border-[#3D3027] text-xs text-[#4E433A] dark:text-[#D6CBB9] space-y-1">
                  <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                    Active Market Summary: {activeCountryCfg.name}
                  </p>
                  <p>
                    Cash on Delivery:{' '}
                    <strong>{activeCountryCfg.codAvailable ? 'Available' : 'Not supported'}</strong> ·
                    Bank directory entries: <strong>{activeCountryCfg.banks.length}</strong> · Tax rule:{' '}
                    {activeCountryCfg.taxLabel}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    patchSettings(
                      {
                        preferredCountry,
                        preferredRegion,
                        preferredLanguage,
                        preferredCurrency,
                        timeZone,
                        dateFormat,
                        measurementUnit,
                      },
                      `Regional preferences saved for ${activeCountryCfg.name}.`,
                    )
                  }
                  className="vintora-btn-primary"
                >
                  {saving ? 'Saving...' : 'Save Regional Preferences'}
                </button>
              </div>
            )}

            {/* 3. SHOPPING PREFERENCES */}
            {tab === 'shopping' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Shopping Preferences
                  </h2>
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                    Select departments you love and control how the <VintoraWordmark /> AI Concierge tailors suggestions.
                  </p>
                </div>

                <div className="space-y-2.5">
                  <p className="vintora-label dark:text-[#D6CBB9]">Favorite Categories</p>
                  <div className="flex flex-wrap gap-2">
                    {categories.map((cat) => {
                      const active = favoriteCategories.includes(cat.slug);
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => toggleCategory(cat.slug)}
                          className={`px-3.5 py-2 text-xs font-medium rounded-[4px] border transition-colors ${
                            active
                              ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F] dark:bg-[#C9A46B] dark:text-[#16120F] dark:border-[#C9A46B]'
                              : 'bg-[#FCFBF8] dark:bg-[#14110E] text-[#4E433A] dark:text-[#CBBFAE] border-[#DCD2C2] dark:border-[#3D3027] hover:border-[#76532A] dark:hover:border-[#C9A46B]'
                          }`}
                        >
                          {cat.name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="flex items-start gap-3 p-4 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={aiPersonalization}
                    onChange={(e) => setAiPersonalization(e.target.checked)}
                    className="mt-1 accent-[#4A1F24]"
                  />
                  <span className="text-xs">
                    <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC] block">
                      AI Shopping Personalization
                    </span>
                    <span className="text-[#706256] dark:text-[#A89A8A]">
                      Allow <VintoraWordmark /> Concierge to use your chosen country, currency, and cart context when suggesting real catalog items.
                    </span>
                  </span>
                </label>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    patchSettings(
                      { favoriteCategories, aiPersonalization },
                      'Shopping preferences updated.',
                    )
                  }
                  className="vintora-btn-primary"
                >
                  Save Shopping Preferences
                </button>
              </div>
            )}

            {/* 4. ADDRESS MANAGEMENT */}
            {tab === 'addresses' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                      Address Management
                    </h2>
                    <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                      Postal codes are validated using each country&apos;s official format before saving.
                    </p>
                  </div>
                  {user && (
                    <button
                      type="button"
                      onClick={() => setShowAddressForm((v) => !v)}
                      className="vintora-btn-primary py-2 text-xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      {showAddressForm ? 'Cancel' : 'Add Address'}
                    </button>
                  )}
                </div>

                {!user ? (
                  <p className="text-sm text-[#4E433A] dark:text-[#CBBFAE]">
                    Sign in to store and reuse multiple delivery and billing addresses across checkouts.
                  </p>
                ) : (
                  <>
                    {showAddressForm && (
                      <form
                        onSubmit={handleCreateAddress}
                        className="p-5 rounded-[6px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#DCD2C2] dark:border-[#3D3027] space-y-4"
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">Label</label>
                            <input
                              required
                              value={addrLabel}
                              onChange={(e) => setAddrLabel(e.target.value)}
                              placeholder="Home, Office"
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">Recipient Name</label>
                            <input
                              required
                              value={addrName}
                              onChange={(e) => setAddrName(e.target.value)}
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">Phone</label>
                            <input
                              required
                              value={addrPhone}
                              onChange={(e) => setAddrPhone(e.target.value)}
                              placeholder={addrCountryCfg.phonePlaceholder}
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="vintora-label dark:text-[#D6CBB9]">Street Address</label>
                            <input
                              required
                              value={addrStreet}
                              onChange={(e) => setAddrStreet(e.target.value)}
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">Apt / Suite (Optional)</label>
                            <input
                              value={addrApt}
                              onChange={(e) => setAddrApt(e.target.value)}
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">Country</label>
                            <CountryCurrencySelector
                              countryCode={addrCountry}
                              onCountryChange={(code) => setAddrCountry(code)}
                              mode="country"
                              variant="surface"
                            />
                          </div>
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">City</label>
                            <input
                              required
                              value={addrCity}
                              onChange={(e) => setAddrCity(e.target.value)}
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">
                              {addrCountryCfg.addressRegionLabel}
                            </label>
                            <input
                              value={addrRegion}
                              onChange={(e) => setAddrRegion(e.target.value)}
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">
                              {addrCountryCfg.postalLabel}
                            </label>
                            <input
                              required
                              value={addrPostal}
                              onChange={(e) => setAddrPostal(e.target.value)}
                              placeholder={addrCountryCfg.postalPlaceholder}
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-5 text-xs text-[#4E433A] dark:text-[#CBBFAE]">
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={addrDefaultShip}
                              onChange={(e) => setAddrDefaultShip(e.target.checked)}
                              className="accent-[#4A1F24]"
                            />
                            Default shipping address
                          </label>
                          <label className="inline-flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={addrDefaultBill}
                              onChange={(e) => setAddrDefaultBill(e.target.checked)}
                              className="accent-[#4A1F24]"
                            />
                            Default billing address
                          </label>
                        </div>

                        <button type="submit" disabled={saving} className="vintora-btn-gold py-2.5 px-5">
                          {saving ? 'Saving...' : 'Save Address'}
                        </button>
                      </form>
                    )}

                    {loadingAddresses ? (
                      <p className="text-xs text-[#5F5247] dark:text-[#B5A796]">Loading saved addresses...</p>
                    ) : addresses.length === 0 ? (
                      <p className="text-sm text-[#706256] dark:text-[#A89A8A] py-4">
                        No addresses saved yet. Add one above for faster checkout.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {addresses.map((addr) => {
                          const cName = getCountryConfig(addr.countryCode).name;
                          return (
                            <div
                              key={addr.id}
                              className="p-4 rounded-[6px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <p className="text-sm font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                                    {addr.label}
                                  </p>
                                  <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                                    {addr.isDefaultShipping ? 'Default Shipping' : ''}
                                    {addr.isDefaultShipping && addr.isDefaultBilling ? ' · ' : ''}
                                    {addr.isDefaultBilling ? 'Default Billing' : ''}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteAddress(addr.id)}
                                  className="text-[#5F5247] dark:text-[#B5A796] hover:text-[#8E2D24] dark:hover:text-[#F09A91] p-1 transition-colors"
                                  aria-label="Delete address"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                              <div className="text-xs text-[#4E433A] dark:text-[#D6CBB9] leading-relaxed">
                                <p className="font-medium text-[#16120F] dark:text-[#F7F3EC]">{addr.recipientName}</p>
                                <p>
                                  {addr.streetAddress}
                                  {addr.apartment ? `, ${addr.apartment}` : ''}
                                </p>
                                <p>
                                  {addr.city}
                                  {addr.regionState ? `, ${addr.regionState}` : ''} {addr.postalCode}
                                </p>
                                <p>{cName} · {addr.phone}</p>
                              </div>
                              <div className="flex gap-3 pt-2 border-t border-[#E6DDD0] dark:border-[#2C241E] text-[11px]">
                                {!addr.isDefaultShipping && (
                                  <button
                                    type="button"
                                    onClick={() => handleSetDefaultAddress(addr.id, 'shipping')}
                                    className="text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                                  >
                                    Set Default Shipping
                                  </button>
                                )}
                                {!addr.isDefaultBilling && (
                                  <button
                                    type="button"
                                    onClick={() => handleSetDefaultAddress(addr.id, 'billing')}
                                    className="text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                                  >
                                    Set Default Billing
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 5. PAYMENT & COUNTRY BANK DIRECTORY */}
            {tab === 'payments' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Payment Settings & Bank Directory
                  </h2>
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                    Showing payment options strictly relevant to <strong>{activeCountryCfg.name}</strong> ({currency}).
                  </p>
                </div>

                <div className="flex items-start gap-2.5 p-3.5 rounded-[4px] bg-[#EDE4D4] dark:bg-[#261E18] border border-[#C9A46B]/40 text-xs text-[#3C3026] dark:text-[#E7DCCA]">
                  <Lock className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A] shrink-0 mt-0.5" />
                  <span>
                    For your security, <VintoraWordmark /> never collects or stores raw card numbers, CVV codes, or online banking passwords. Live card processing activates only when verified Stripe or PayPal merchant credentials are connected.
                  </span>
                </div>

                <div className="space-y-2.5">
                  <label className="vintora-label dark:text-[#D6CBB9]">Preferred Checkout Method</label>
                  <select
                    value={preferredPaymentMethod}
                    onChange={(e) => setPreferredPaymentMethod(e.target.value)}
                    className="vintora-input max-w-md dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                  >
                    {activeCountryCfg.codAvailable && (
                      <option value="cod">Cash on Delivery (Live in {activeCountryCfg.name})</option>
                    )}
                    <option value="bank_transfer">Bank Transfer ({activeCountryCfg.name} Directory)</option>
                    <option value="stripe_pending">Card Payment via Stripe (Pending Live Keys)</option>
                    <option value="paypal_pending">PayPal (Pending Live Credentials)</option>
                  </select>
                  <div className="pt-1">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() =>
                        patchSettings({ preferredPaymentMethod }, 'Preferred payment method saved.')
                      }
                      className="vintora-btn-primary py-2 text-xs"
                    >
                      Save Payment Preference
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-3">
                  <div className="flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                    <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                      {activeCountryCfg.name} Digital Banking &amp; Payment Directory
                    </h3>
                  </div>
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                    Search and filter traditional banks, digital banks, mobile wallets, instant payment systems, and card processors for {activeCountryCfg.name}.
                  </p>
                  <PaymentDirectoryExplorer
                    countryCode={activeCountryCfg.code}
                    currency={preferredCurrency}
                    mode="directory"
                  />
                </div>

                {orders.length > 0 && (
                  <div className="pt-4 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-3">
                    <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                      Recent Payment History
                    </h3>
                    <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E] border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px]">
                      {orders.slice(0, 6).map((ord) => (
                        <div
                          key={ord.id}
                          className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FCFBF8] dark:bg-[#14110E]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {ord.paymentMethod !== 'cod' && (
                              <BankLogo
                                countryCode={ord.shippingCountry}
                                code={ord.selectedBankCode ?? ord.paymentMethod}
                                labelFallback={ord.selectedBankName || ord.paymentMethod}
                                size="xs"
                              />
                            )}
                            <div className="min-w-0">
                              <span className="font-mono-tabular font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                                {ord.orderNumber}
                              </span>
                              <span className="text-[#706256] dark:text-[#A89A8A]">
                                {' '}· {ord.selectedBankName || ord.paymentMethod}
                              </span>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="text-[#4E433A] dark:text-[#CBBFAE]">
                              {formatPaymentStatus(ord.paymentStatus)}
                            </span>
                            <span className="font-semibold tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                              {formatMoney(ord.totalCents, currency, rate)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 5b. VINTORA CARDS */}
            {tab === 'cards' && (
              <VintoraCardsView
                user={user}
                countryCode={preferredCountry || countryCode}
                currency={preferredCurrency || currency}
                onRequireAuth={onRequireAuth}
              />
            )}

            {/* 6. NOTIFICATIONS */}
            {tab === 'notifications' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-5">
                <div>
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Notification Preferences
                  </h2>
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                    Choose which order, shipping, payment, and marketplace updates you wish to receive.
                  </p>
                </div>

                <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                  {[
                    {
                      label: 'Order Updates',
                      note: 'Order confirmations, status updates, and receipts.',
                      val: notifOrderUpdates,
                      set: setNotifOrderUpdates,
                    },
                    {
                      label: 'Shipping & Delivery',
                      note: 'Dispatch confirmations and tracking milestones.',
                      val: notifShipping,
                      set: setNotifShipping,
                    },
                    {
                      label: 'Payment & Bank Verification',
                      note: 'Reconciliation updates for bank transfers and invoices.',
                      val: notifPayments,
                      set: setNotifPayments,
                    },
                    {
                      label: 'Promotions & Seasonal Drops',
                      note: 'Occasional promo codes and curated atelier launches.',
                      val: notifPromos,
                      set: setNotifPromos,
                    },
                    {
                      label: 'AI Concierge Suggestions',
                      note: 'Personalized product restock or comparison alerts.',
                      val: notifAiSuggestions,
                      set: setNotifAiSuggestions,
                    },
                    {
                      label: 'Seller Studio Updates',
                      note: 'New order alerts and low-stock notifications for sellers.',
                      val: notifSellerUpdates,
                      set: setNotifSellerUpdates,
                    },
                  ].map((item) => (
                    <label
                      key={item.label}
                      className="py-3.5 flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <div>
                        <p className="text-sm font-medium text-[#16120F] dark:text-[#F7F3EC]">{item.label}</p>
                        <p className="text-xs text-[#706256] dark:text-[#A89A8A]">{item.note}</p>
                      </div>
                      <input
                        type="checkbox"
                        checked={item.val}
                        onChange={(e) => item.set(e.target.checked)}
                        className="w-4 h-4 accent-[#4A1F24] shrink-0"
                      />
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={() =>
                    patchSettings(
                      {
                        notifOrderUpdates,
                        notifShipping,
                        notifPayments,
                        notifPromos,
                        notifAiSuggestions,
                        notifSellerUpdates,
                      },
                      'Notification settings saved.',
                    )
                  }
                  className="vintora-btn-primary"
                >
                  Save Notification Preferences
                </button>
              </div>
            )}

            {/* 7. PRIVACY & SECURITY CENTER */}
            {tab === 'privacy' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-7">
                <div>
                  <p className="vintora-kicker dark:text-[#DFC08A]">Privacy-by-Design</p>
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Privacy &amp; Security Center
                  </h2>
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                    Manage your personal data rights, AI &amp; analytics consent, active devices, password protection, and login activity in plain language.
                  </p>
                </div>

                {/* Privacy Preferences */}
                <div className="space-y-3">
                  <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                    Privacy &amp; Consent Preferences
                  </h3>
                  <div className="space-y-2.5">
                    <label className="flex items-start gap-3 p-4 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={privacyAnalytics}
                        onChange={(e) => setPrivacyAnalytics(e.target.checked)}
                        className="mt-1 accent-[#4A1F24]"
                      />
                      <span className="text-xs">
                        <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC] block">
                          Optional Product Analytics
                        </span>
                        <span className="text-[#706256] dark:text-[#A89A8A]">
                          Share anonymous usage trends to improve search relevance and site reliability. Off never affects shopping.
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 p-4 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={aiPersonalization}
                        onChange={(e) => setAiPersonalization(e.target.checked)}
                        className="mt-1 accent-[#4A1F24]"
                      />
                      <span className="text-xs">
                        <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC] block">
                          AI Concierge Personalization &amp; Chat History
                        </span>
                        <span className="text-[#706256] dark:text-[#A89A8A]">
                          When turned off, the AI Concierge will not read your order history or save new conversation logs to your account.
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-3 p-4 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={notifPromos}
                        onChange={(e) => setNotifPromos(e.target.checked)}
                        className="mt-1 accent-[#4A1F24]"
                      />
                      <span className="text-xs">
                        <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC] block">
                          Marketing &amp; Promotional Dispatches
                        </span>
                        <span className="text-[#706256] dark:text-[#A89A8A]">
                          Optional seasonal launch notes and offers. Transactional order &amp; security alerts remain active regardless.
                        </span>
                      </span>
                    </label>
                  </div>

                  <div className="p-3.5 rounded-[4px] bg-[#EDE4D4]/70 dark:bg-[#241D17] border border-[#C9A46B]/35 text-[11px] text-[#4E433A] dark:text-[#D6CBB9] space-y-1">
                    <p>
                      <strong>Cookies &amp; Local Storage:</strong> Only essential session cookies (HttpOnly) and local UI preferences (country, currency, theme, guest cart, recent searches) are used.
                    </p>
                    <p>
                      <strong>Location &amp; GPS:</strong> Your coordinates are requested only when you explicitly click &ldquo;Use Current Location&rdquo; inside the address picker — never tracked in the background.
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      patchSettings(
                        { privacyAnalytics, aiPersonalization, notifPromos },
                        'Privacy and consent preferences saved.',
                      )
                    }
                    className="vintora-btn-primary py-2 text-xs"
                  >
                    Save Privacy Preferences
                  </button>
                </div>

                {/* Account Protection & Honest MFA Status */}
                <div className="pt-6 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-4">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                    <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                      Account Protection &amp; Two-Factor Status
                    </h3>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-4 rounded-[4px] border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] space-y-1">
                      <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">Password Protection</p>
                      <p className="text-[#706256] dark:text-[#A89A8A]">
                        Server-side salted memory-hard hashing ({authConfig?.passwordHashing || 'scrypt'}) with rate-limited sign-in protection.
                      </p>
                      {user && (
                        <button
                          type="button"
                          onClick={() => setTab('account')}
                          className="text-[#8A653A] dark:text-[#DFC08A] font-medium hover:underline pt-1"
                        >
                          Manage password in Account Settings →
                        </button>
                      )}
                    </div>
                    <div className="p-4 rounded-[4px] border border-[#C9A46B]/45 bg-[#EDE4D4]/60 dark:bg-[#261E18] space-y-1">
                      <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                        2FA (Authenticator App) &amp; Passkeys
                      </p>
                      <p className="text-[#4E433A] dark:text-[#D6CBB9]">
                        TOTP authenticator apps and WebAuthn passkeys are <strong>not yet enrolled</strong> on this server. If you sign in with Google, your Google account&apos;s MFA protects your login.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Active Sessions & Device Management */}
                {user && (
                  <div className="pt-6 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Laptop className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                        <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                          Active Sessions ({activeSessions.length})
                        </h3>
                      </div>
                      {activeSessions.length > 0 && (
                        <button
                          type="button"
                          disabled={saving}
                          onClick={handleRevokeAllSessions}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[4px] border border-[#8E2D24]/45 dark:border-[#F09A91]/50 text-[#8E2D24] dark:text-[#F09A91] text-xs hover:bg-[#F9EFEE] dark:hover:bg-[#2E1917] dark:hover:text-[#F7D7D3] transition-colors"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          Sign Out All Devices
                        </button>
                      )}
                    </div>

                    {loadingSecurity ? (
                      <p className="text-xs text-[#706256] dark:text-[#A89A8A]">Loading active sessions...</p>
                    ) : activeSessions.length === 0 ? (
                      <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                        No server-stored browser sessions found (you may be signed in via Firebase Google session).
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E] border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px]">
                        {activeSessions.map((sess) => (
                          <div
                            key={sess.id}
                            className="p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-[#FCFBF8] dark:bg-[#14110E]"
                          >
                            <div>
                              <p className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                                {sess.deviceLabel}{' '}
                                {sess.isCurrent && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded-[3px] text-[10px] bg-[#EDF5F0] text-[#2C5E44] dark:bg-[#182920] dark:text-[#8FD1AE]">
                                    This device
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                                Signed in {new Date(sess.createdAt).toLocaleString()} · Expires{' '}
                                {new Date(sess.expiresAt).toLocaleDateString()}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRevokeSession(sess.id)}
                              className="px-2.5 py-1 rounded-[3px] border border-[#DCD2C2] dark:border-[#4A3B30] text-[#4E433A] dark:text-[#D6CBB9] hover:border-[#8E2D24] hover:text-[#8E2D24] dark:hover:border-[#F09A91] dark:hover:text-[#F09A91] dark:hover:bg-[#2E1917] text-[11px] transition-colors"
                            >
                              Revoke
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Recent Security & Login Events */}
                {user && (
                  <div className="pt-6 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-3">
                    <div className="flex items-center gap-2">
                      <History className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                      <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                        Recent Security &amp; Account Activity
                      </h3>
                    </div>
                    {securityEvents.length === 0 ? (
                      <p className="text-xs text-[#706256] dark:text-[#A89A8A]">No recent security events recorded.</p>
                    ) : (
                      <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E] border border-[#DCD2C2] dark:border-[#3D3027] rounded-[4px] max-h-64 overflow-y-auto">
                        {securityEvents.map((ev) => (
                          <div
                            key={ev.id}
                            className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] bg-[#FCFBF8] dark:bg-[#14110E]"
                          >
                            <div className="min-w-0">
                              <span className="font-mono-tabular font-medium text-[#16120F] dark:text-[#F7F3EC]">
                                {ev.action}
                              </span>
                              {ev.summary && (
                                <span className="text-[#706256] dark:text-[#A89A8A]"> · {ev.summary}</span>
                              )}
                            </div>
                            <span className="text-[#706256] dark:text-[#A89A8A] tabular-nums shrink-0">
                              {new Date(ev.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Personal Data Export & Deletion */}
                {user && (
                  <div className="pt-6 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-4">
                    <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                      Your Personal Data Rights
                    </h3>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={exportingData}
                        onClick={handleExportData}
                        className="vintora-btn-secondary py-2 px-4 text-xs"
                      >
                        <Download className="w-3.5 h-3.5" />
                        {exportingData ? 'Preparing Export...' : 'Download My Data (JSON)'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setTab('addresses')}
                        className="vintora-btn-secondary py-2 px-4 text-xs"
                      >
                        Manage Saved Addresses
                      </button>
                    </div>
                    <p className="text-[11px] text-[#706256] dark:text-[#A89A8A] leading-relaxed">
                      Designed to support data access, portability, minimization, and deletion workflows relevant to GDPR, UK GDPR, CCPA/CPRA, and regional privacy frameworks. Formal legal compliance review should be completed before large-scale production launch.
                    </p>

                    <div className="pt-2 space-y-3">
                      <h4 className="font-display text-base text-[#8E2D24] dark:text-[#F09A91]">
                        Account Deletion Request
                      </h4>
                      {user.deletionRequestedAt ? (
                        <p className="text-xs text-[#4E433A] dark:text-[#CBBFAE] p-3.5 rounded-[4px] bg-[#F9EFEE] dark:bg-[#2E1917] border border-[#8E2D24]/30">
                          A deletion request was submitted on{' '}
                          {new Date(user.deletionRequestedAt).toLocaleDateString()} and is recorded with our privacy team.
                        </p>
                      ) : !confirmDeleteOpen ? (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteOpen(true)}
                          className="px-4 py-2 text-xs font-medium rounded-[4px] border border-[#8E2D24]/50 dark:border-[#F09A91]/50 text-[#8E2D24] dark:text-[#F09A91] hover:bg-[#F9EFEE] dark:hover:bg-[#2E1917] dark:hover:text-[#F7D7D3] transition-colors"
                        >
                          Request Account Deletion
                        </button>
                      ) : (
                        <div className="p-4 rounded-[4px] border border-[#8E2D24]/40 bg-[#F9EFEE] dark:bg-[#2E1917] space-y-3">
                          <p className="text-xs text-[#8E2D24] dark:text-[#F09A91]">
                            This files a formal deletion request in our privacy queue while retaining legally required order audit records.
                          </p>
                          <textarea
                            rows={2}
                            value={deletionReason}
                            onChange={(e) => setDeletionReason(e.target.value)}
                            placeholder="Optional reason..."
                            className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              disabled={saving}
                              onClick={handleRequestDeletion}
                              className="px-4 py-2 text-xs font-semibold rounded-[4px] bg-[#8E2D24] text-white"
                            >
                              Confirm Deletion Request
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteOpen(false)}
                              className="vintora-btn-secondary py-2 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 8. APPEARANCE */}
            {tab === 'appearance' && (
              <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 sm:p-8 space-y-6">
                <div>
                  <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                    Appearance
                  </h2>
                  <p className="text-xs text-[#706256] dark:text-[#A89A8A] mt-1">
                    Switch between warm editorial parchment light mode, rich obsidian dark mode, or follow your device setting.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {[
                    { id: 'light' as const, label: 'Light Editorial', desc: 'Warm parchment & espresso headers' },
                    { id: 'dark' as const, label: 'Dark Obsidian', desc: 'Deep espresso & antique gold surfaces' },
                    { id: 'system' as const, label: 'Match System', desc: 'Follows your OS appearance setting' },
                  ].map((opt) => {
                    const active = themeMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          patchSettings({ themeMode: opt.id }, `Appearance set to ${opt.label}.`)
                        }
                        className={`p-5 rounded-[6px] border text-left transition-colors ${
                          active
                            ? 'border-[#C9A46B] bg-[#16120F] text-[#F7F3EC]'
                            : 'border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#14110E] text-[#16120F] dark:text-[#F7F3EC] hover:border-[#C9A46B]'
                        }`}
                      >
                        <p className={`text-sm font-semibold ${active ? 'text-[#DFC08A]' : ''}`}>
                          {opt.label}
                        </p>
                        <p className={`text-xs mt-1 ${active ? 'text-[#CBBFAE]' : 'text-[#706256] dark:text-[#A89A8A]'}`}>
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
