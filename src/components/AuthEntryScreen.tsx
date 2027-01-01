import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  User,
  X,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  Globe,
} from 'lucide-react';
import { VintoraLogo, VintoraWordmark, renderVintoraText } from './VintoraLogo.tsx';
import { CountryCurrencySelector } from './CountryCurrencySelector.tsx';
import { WelcomeSlideshow } from './WelcomeSlideshow.tsx';
import {
  completePasswordReset,
  formatAuthError,
  loginWithPassword,
  registerAccount,
  resetPassword,
  signInWithGoogle,
  verifyEmailWithToken,
} from '../lib/firebase.ts';
import { GLOBAL_LANGUAGES } from '../lib/i18n.ts';
import type { ProductSummary, UserProfile } from '../types.ts';

function computePasswordStrength(pw: string): {
  score: 0 | 1 | 2 | 3 | 4;
  label: string;
  barClass: string;
  hasLength: boolean;
  hasLetter: boolean;
  hasNumber: boolean;
} {
  const hasLength = pw.length >= 8;
  const hasLetter = /[A-Za-z]/.test(pw);
  const hasNumber = /[0-9]/.test(pw);
  const hasVariety = /[^A-Za-z0-9]/.test(pw) || (/[A-Z]/.test(pw) && /[a-z]/.test(pw));
  if (!pw) {
    return { score: 0, label: '', barClass: 'bg-[#3D3027]', hasLength, hasLetter, hasNumber };
  }
  let raw = 0;
  if (hasLength) raw += 1;
  if (hasLetter) raw += 1;
  if (hasNumber) raw += 1;
  if (hasLength && hasLetter && hasNumber && (hasVariety || pw.length >= 12)) raw += 1;
  const score = Math.min(4, Math.max(1, raw)) as 1 | 2 | 3 | 4;
  const meta: Record<1 | 2 | 3 | 4, { label: string; barClass: string }> = {
    1: { label: 'Weak', barClass: 'bg-[#D96B61]' },
    2: { label: 'Fair', barClass: 'bg-[#D4A054]' },
    3: { label: 'Good', barClass: 'bg-[#B9B068]' },
    4: { label: 'Strong', barClass: 'bg-[#6DA888]' },
  };
  return { score, ...meta[score], hasLength, hasLetter, hasNumber };
}

const EMAIL_SIMPLE_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthScreenTab = 'welcome' | 'signin' | 'signup' | 'forgot' | 'reset' | 'verify';

interface AuthEntryScreenProps {
  mode: 'entry' | 'modal';
  initialTab?: AuthScreenTab;
  initialToken?: string | null;
  contextMessage?: string | null;
  guestBagCount?: number;
  countryCode?: string;
  languageCode?: string;
  googleOAuthConfigured?: boolean;
  products?: ProductSummary[];
  onCountryChange?: (code: string) => void;
  onLanguageChange?: (lang: string) => void;
  onAuthenticated: (user?: UserProfile, meta?: { emailVerificationSent?: boolean; emailDeliveryConfigured?: boolean }) => void;
  onContinueAsGuest: () => void;
  onExploreSlide?: (target: { productSlug?: string; categoryQuery?: string }) => void;
  onClose?: () => void;
}

export function AuthEntryScreen({
  mode,
  initialTab = 'welcome',
  initialToken = null,
  contextMessage,
  guestBagCount = 0,
  countryCode = 'US',
  languageCode = 'en',
  googleOAuthConfigured = true,
  products = [],
  onCountryChange,
  onLanguageChange,
  onAuthenticated,
  onContinueAsGuest,
  onExploreSlide,
  onClose,
}: AuthEntryScreenProps) {
  const [tab, setTab] = useState<AuthScreenTab>(initialTab);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [selectedCountry, setSelectedCountry] = useState(countryCode);
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState<{ name?: boolean; email?: boolean; password?: boolean }>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const submitInFlightRef = useRef(false);

  const pwStrength = computePasswordStrength(password);
  const nameInvalid = tab === 'signup' && touched.name && name.trim().length < 2;
  const emailInvalid = tab !== 'reset' && touched.email && !EMAIL_SIMPLE_RE.test(email.trim());
  const pwInvalid =
    (tab === 'signup' || tab === 'reset') &&
    touched.password &&
    (!pwStrength.hasLength || !pwStrength.hasLetter || !pwStrength.hasNumber);

  const handleGoogle = async () => {
    if (submitInFlightRef.current) return;
    submitInFlightRef.current = true;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const user = await signInWithGoogle(selectedCountry || countryCode);
      onAuthenticated(user);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      submitInFlightRef.current = false;
      setBusy(false);
    }
  };

  const handleVerifyEmailNow = async () => {
    if (submitInFlightRef.current) return;
    if (!initialToken) {
      setError('Missing verification token.');
      return;
    }
    submitInFlightRef.current = true;
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const msg = await verifyEmailWithToken(initialToken);
      setNotice(msg);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      submitInFlightRef.current = false;
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitInFlightRef.current) return;
    setError(null);
    setNotice(null);

    if (tab === 'signup') {
      setTouched({ name: true, email: true, password: true });
      if (name.trim().length < 2) {
        setError('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!EMAIL_SIMPLE_RE.test(email.trim())) {
        setError('Please enter a valid email address.');
        return;
      }
      if (!pwStrength.hasLength || !pwStrength.hasLetter || !pwStrength.hasNumber) {
        setError('Password must be at least 8 characters and include both letters and numbers.');
        return;
      }
    }

    if (tab === 'signin') {
      setTouched({ email: true, password: true });
      if (!EMAIL_SIMPLE_RE.test(email.trim())) {
        setError('Please enter a valid email address.');
        return;
      }
      if (!password) {
        setError('Please enter your password.');
        return;
      }
    }

    if (tab === 'forgot') {
      setTouched({ email: true });
      if (!EMAIL_SIMPLE_RE.test(email.trim())) {
        setError('Please enter a valid email address.');
        return;
      }
    }

    if (tab === 'reset') {
      setTouched({ password: true });
      if (!initialToken) {
        setError('Reset link token is missing or invalid.');
        return;
      }
      if (!pwStrength.hasLength || !pwStrength.hasLetter || !pwStrength.hasNumber) {
        setError('New password must be at least 8 characters with letters and numbers.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    submitInFlightRef.current = true;
    setBusy(true);
    try {
      if (tab === 'signin') {
        const user = await loginWithPassword(email.trim(), password);
        onAuthenticated(user);
      } else if (tab === 'signup') {
        const activeCountry = selectedCountry || countryCode || 'US';
        const result = await registerAccount({
          fullName: name.trim(),
          email: email.trim(),
          password,
          countryCode: activeCountry,
          acceptTerms: true,
        });
        onCountryChange?.(activeCountry);
        onAuthenticated(result.user, {
          emailVerificationSent: result.emailVerificationSent,
          emailDeliveryConfigured: result.emailDeliveryConfigured,
        });
      } else if (tab === 'forgot') {
        const res = await resetPassword(email.trim());
        setNotice(res.message);
      } else if (tab === 'reset' && initialToken) {
        const msg = await completePasswordReset(initialToken, password, confirmPassword);
        setNotice(msg);
        setPassword('');
        setConfirmPassword('');
        setTab('signin');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      submitInFlightRef.current = false;
      setBusy(false);
    }
  };

  const switchTab = (next: AuthScreenTab) => {
    setTab(next);
    setError(null);
    setNotice(null);
    setPassword('');
    setConfirmPassword('');
    setTouched({});
  };

  const cardContent = (
    <div className="w-full max-w-[440px] mx-auto space-y-5">
      <div className="text-center lg:text-left space-y-2 overflow-visible">
        <div className="flex justify-center lg:justify-start overflow-visible">
          <VintoraLogo
            tone="gold"
            size={mode === 'entry' ? 'lg' : 'md'}
            className={mode === 'entry' ? 'lg:-ml-[0.24em]' : ''}
          />
        </div>
        {tab === 'welcome' && (
          <>
            <h1 className="font-display text-3xl sm:text-[34px] leading-[1.12] text-[#F7F3EC]">
              How Would You Like to Continue?
            </h1>
            <p className="text-sm text-[#CBBFAE] leading-relaxed">
              {contextMessage ? (
                renderVintoraText(contextMessage)
              ) : (
                <>
                  Choose how you would like to enter <VintoraWordmark />. Create an account for synced orders and wishlists, sign in to an existing account, or browse freely as a guest.
                </>
              )}
            </p>
          </>
        )}
        {tab === 'signin' && (
          <>
            <h2 className="font-display text-2xl sm:text-3xl text-[#F7F3EC]">Welcome Back</h2>
            <p className="text-sm text-[#CBBFAE]">
              {contextMessage ? renderVintoraText(contextMessage) : 'Sign in to access your bag, saved pieces, and order history.'}
            </p>
          </>
        )}
        {tab === 'signup' && (
          <>
            <h2 className="font-display text-2xl sm:text-3xl text-[#F7F3EC]">Create Your Account</h2>
            <p className="text-sm text-[#CBBFAE]">
              Join <VintoraWordmark /> to sync your bag, track orders, and shop your local market.
            </p>
          </>
        )}
        {tab === 'forgot' && (
          <>
            <h2 className="font-display text-2xl text-[#F7F3EC]">Forgot Password</h2>
            <p className="text-sm text-[#CBBFAE]">
              Enter your email address to request a single-use password reset link.
            </p>
          </>
        )}
        {tab === 'reset' && (
          <>
            <h2 className="font-display text-2xl text-[#F7F3EC]">Set a New Password</h2>
            <p className="text-sm text-[#CBBFAE]">
              Choose a strong password (8+ characters with letters and numbers).
            </p>
          </>
        )}
        {tab === 'verify' && (
          <>
            <h2 className="font-display text-2xl text-[#F7F3EC]">Verify Email Address</h2>
            <p className="text-sm text-[#CBBFAE]">
              Confirm your email address using the button below.
            </p>
          </>
        )}
      </div>

      {guestBagCount > 0 && (
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-[4px] border border-[#C9A46B]/35 bg-[#C9A46B]/10 text-xs text-[#E7CE9F]">
          <ShieldCheck className="w-4 h-4 shrink-0 text-[#DFC08A]" />
          <span>
            Your guest bag ({guestBagCount} {guestBagCount === 1 ? 'item' : 'items'}) will automatically sync when you sign in or create an account.
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2.5 p-3 rounded-[4px] border border-[#D96B61]/40 bg-[#4A1F24]/70 text-xs text-[#F9D8D5]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#F19A92]" />
          <span>{renderVintoraText(error)}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2.5 p-3 rounded-[4px] border border-[#6DA888]/40 bg-[#232B24]/80 text-xs text-[#D6EEE0]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#8BC9A7]" />
          <span>{renderVintoraText(notice)}</span>
        </div>
      )}

      {tab === 'verify' ? (
        <div className="space-y-3 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={handleVerifyEmailNow}
            className="vintora-btn-gold w-full py-3"
          >
            {busy ? 'Verifying...' : 'Confirm Email Address'}
          </button>
          <button
            type="button"
            onClick={() => switchTab('signin')}
            className="w-full text-center text-xs text-[#DFC08A] hover:underline"
          >
            Continue to Sign In
          </button>
        </div>
      ) : tab === 'welcome' ? (
        <div className="space-y-3 pt-1">
          {mode === 'entry' && (onCountryChange || onLanguageChange) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pb-1">
              {onCountryChange && (
                <div className="block space-y-1">
                  <CountryCurrencySelector
                    countryCode={countryCode}
                    onCountryChange={(code) => {
                      setSelectedCountry(code);
                      onCountryChange(code);
                    }}
                    onSuggestLanguage={onLanguageChange}
                    mode="country"
                    variant="welcome-dark"
                    label="Shopping Market"
                  />
                </div>
              )}
              {onLanguageChange && (
                <label className="block space-y-1">
                  <span className="text-[10px] uppercase tracking-[0.16em] text-[#CBBFAE]">
                    Language
                  </span>
                  <select
                    value={languageCode}
                    onChange={(e) => onLanguageChange(e.target.value)}
                    className="vintora-input-dark py-2 text-xs min-h-[44px]"
                    aria-label="Select language"
                  >
                    {GLOBAL_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code} className="bg-[#1D1713] text-[#F7F3EC]">
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={() => switchTab('signup')}
            className="vintora-btn-gold w-full py-3 px-4 justify-between text-left"
          >
            <span>
              <span className="block text-sm font-semibold text-[#16120F]">Create Account</span>
              <span className="block text-[11px] font-normal text-[#3C2F1E]">
                New to <VintoraWordmark />? Register for wishlists, synced bag &amp; checkout
              </span>
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => switchTab('signin')}
            className="vintora-btn-outline-light w-full py-3 px-4 justify-between text-left"
          >
            <span>
              <span className="block text-sm font-semibold text-[#F7F3EC]">Sign In</span>
              <span className="block text-[11px] font-normal text-[#CBBFAE]">
                Existing member? Access your account and order history
              </span>
            </span>
            <ArrowRight className="w-4 h-4 shrink-0 text-[#DFC08A]" />
          </button>

          <button
            type="button"
            onClick={onContinueAsGuest}
            className="w-full rounded-[4px] border border-[#3D3027] bg-[#201A16]/75 hover:bg-[#2B211B] px-4 py-3 flex items-center justify-between text-left transition-colors"
          >
            <span>
              <span className="block text-sm font-medium text-[#E7CE9F]">Continue as Guest</span>
              <span className="block text-[11px] text-[#A89A8A]">
                Explore products, groceries &amp; restaurants without an account
              </span>
            </span>
            <ArrowRight className="w-4 h-4 shrink-0 text-[#C9A46B]" />
          </button>

          {googleOAuthConfigured && (
            <>
              <div className="flex items-center gap-3 py-1">
                <div className="h-px flex-1 bg-[#3D3027]" />
                <span className="text-[11px] text-[#9E8F7E] uppercase tracking-[0.1em]">or</span>
                <div className="h-px flex-1 bg-[#3D3027]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full inline-flex items-center justify-center gap-2.5 py-3 px-4 text-sm font-medium rounded-[4px] bg-[#FCFBF8] text-[#16120F] hover:bg-[#EFE9DF] transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                {busy ? 'Opening Google...' : 'Continue with Google'}
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {tab !== 'forgot' && tab !== 'reset' && (
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#201A16] border border-[#3D3027] rounded-[4px]">
              <button
                type="button"
                onClick={() => switchTab('signin')}
                className={`py-2 text-xs font-medium rounded-[3px] transition-colors ${
                  tab === 'signin' ? 'bg-[#C9A46B] text-[#16120F]' : 'text-[#CBBFAE] hover:text-white'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => switchTab('signup')}
                className={`py-2 text-xs font-medium rounded-[3px] transition-colors ${
                  tab === 'signup' ? 'bg-[#C9A46B] text-[#16120F]' : 'text-[#CBBFAE] hover:text-white'
                }`}
              >
                Create Account
              </button>
            </div>
          )}

          <form onSubmit={handleEmailSubmit} noValidate className="space-y-3">
            {tab === 'signup' && (
              <div>
                <label htmlFor="auth-full-name" className="block text-xs font-medium text-[#DFC08A] mb-1">
                  Full Name
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#A89A8A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-full-name"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                    placeholder="Your full name"
                    autoComplete="name"
                    aria-invalid={nameInvalid ? 'true' : undefined}
                    className={`vintora-input-dark pl-10 py-2.5 text-sm ${
                      nameInvalid ? 'border-[#D96B61] focus:border-[#D96B61]' : ''
                    }`}
                  />
                </div>
                {nameInvalid && (
                  <p className="mt-1 text-[11px] text-[#F19A92]">Enter at least 2 characters.</p>
                )}
              </div>
            )}

            {tab !== 'reset' && (
              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-[#DFC08A] mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#A89A8A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-email"
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, email: true }))}
                    placeholder="you@example.com"
                    autoComplete="email"
                    aria-invalid={emailInvalid ? 'true' : undefined}
                    className={`vintora-input-dark pl-10 py-2.5 text-sm ${
                      emailInvalid ? 'border-[#D96B61] focus:border-[#D96B61]' : ''
                    }`}
                  />
                </div>
                {emailInvalid && (
                  <p className="mt-1 text-[11px] text-[#F19A92]">Enter a valid email address.</p>
                )}
              </div>
            )}

            {tab !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="auth-password" className="block text-xs font-medium text-[#DFC08A]">
                    {tab === 'reset' ? 'New Password' : 'Password'}
                  </label>
                  {tab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchTab('forgot')}
                      className="text-[11px] text-[#CBBFAE] hover:text-[#DFC08A]"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#A89A8A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    required
                    type={showPw ? 'text' : 'password'}
                    minLength={tab === 'signin' ? 1 : 8}
                    maxLength={128}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
                    placeholder={tab === 'signin' ? 'Enter your password' : 'Create a password (8+ characters)'}
                    autoComplete={tab === 'signin' ? 'current-password' : 'new-password'}
                    aria-invalid={pwInvalid ? 'true' : undefined}
                    className={`vintora-input-dark pl-10 pr-10 py-2.5 text-sm ${
                      pwInvalid ? 'border-[#D96B61] focus:border-[#D96B61]' : ''
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#A89A8A] hover:text-[#F7F3EC]"
                    aria-label={showPw ? 'Hide password' : 'Show password'}
                  >
                    {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {(tab === 'signup' || tab === 'reset') && (
                  <div className="mt-2 space-y-1.5" aria-live="polite">
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4].map((seg) => (
                        <span
                          key={seg}
                          className={`h-1 flex-1 rounded-full transition-colors ${
                            pwStrength.score >= seg ? pwStrength.barClass : 'bg-[#3D3027]'
                          }`}
                        />
                      ))}
                      {pwStrength.label && (
                        <span className="text-[10px] font-medium text-[#CBBFAE] pl-1 shrink-0">
                          {pwStrength.label}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px]">
                      <span className={pwStrength.hasLength ? 'text-[#8BC9A7]' : 'text-[#9E8F7E]'}>
                        {pwStrength.hasLength ? '✓' : '·'} 8+ characters
                      </span>
                      <span className={pwStrength.hasLetter ? 'text-[#8BC9A7]' : 'text-[#9E8F7E]'}>
                        {pwStrength.hasLetter ? '✓' : '·'} Letter
                      </span>
                      <span className={pwStrength.hasNumber ? 'text-[#8BC9A7]' : 'text-[#9E8F7E]'}>
                        {pwStrength.hasNumber ? '✓' : '·'} Number
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {tab === 'reset' && (
              <div>
                <label htmlFor="auth-confirm-password" className="block text-xs font-medium text-[#DFC08A] mb-1">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#A89A8A] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-confirm-password"
                    required
                    type={showPw ? 'text' : 'password'}
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className="vintora-input-dark pl-10 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            {tab === 'signup' && (
              <p className="text-[11px] leading-relaxed text-[#A89A8A] pt-0.5">
                By creating an account, you agree to <VintoraWordmark />&apos;s{' '}
                <strong className="text-[#E7CE9F] font-medium">Terms of Service</strong> and{' '}
                <strong className="text-[#E7CE9F] font-medium">Privacy Policy</strong>.
              </p>
            )}

            <button type="submit" disabled={busy} className="vintora-btn-gold w-full py-3 mt-1 disabled:opacity-60">
              {busy
                ? tab === 'signup'
                  ? 'Creating account...'
                  : 'Please wait...'
                : tab === 'signin'
                  ? 'Sign In'
                  : tab === 'signup'
                    ? 'Create Account'
                    : tab === 'reset'
                      ? 'Update Password'
                      : 'Send Reset Instructions'}
            </button>
          </form>

          {tab !== 'forgot' && tab !== 'reset' && googleOAuthConfigured && (
            <>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-[#3D3027]" />
                <span className="text-[11px] text-[#9E8F7E]">or continue with</span>
                <div className="h-px flex-1 bg-[#3D3027]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogle}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 text-xs font-medium rounded-[4px] bg-[#FCFBF8] text-[#16120F] hover:bg-[#EFE9DF] transition-colors disabled:opacity-50"
              >
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Continue with Google
              </button>
            </>
          )}

          <div className="flex items-center justify-between pt-1 text-xs">
            <button
              type="button"
              onClick={() => switchTab(tab === 'forgot' || tab === 'reset' ? 'signin' : 'welcome')}
              className="text-[#CBBFAE] hover:text-white"
            >
              ← Back
            </button>
            <button
              type="button"
              onClick={onContinueAsGuest}
              className="text-[#DFC08A] hover:text-white underline underline-offset-4"
            >
              Continue as Guest
            </button>
          </div>
        </div>
      )}

      {mode === 'entry' && (
        <div className="pt-4 border-t border-[#3D3027]/80 flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-[11px] text-[#A89A8A]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C9A46B]" />
            Verified server-side security
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-[#C9A46B]" />
            Global multi-currency catalog
          </span>
        </div>
      )}
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center p-4 overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-label="Vintora Authentication"
      >
        <div className="fixed inset-0 bg-[#0E0B09]/75 backdrop-blur-sm" onClick={onClose} />
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="relative z-10 w-full max-w-[490px] my-auto vintora-ambient-espresso border border-[#C9A46B]/35 rounded-[8px] shadow-2xl p-6 sm:p-8"
        >
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="absolute top-4 right-4 p-1.5 text-[#CBBFAE] hover:text-white"
              aria-label="Close sign in window"
            >
              <X className="w-5 h-5" />
            </button>
          )}
          {cardContent}
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full vintora-ambient-espresso grid grid-cols-1 lg:grid-cols-12 relative overflow-x-clip">
      <div className="pointer-events-none vintora-gold-rule absolute top-0 inset-x-0" />
      <div className="lg:col-span-5 xl:col-span-5 flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-14 relative z-10 overflow-visible">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
        >
          {cardContent}
        </motion.div>
      </div>
      <div className="lg:col-span-7 xl:col-span-7 relative">
        <WelcomeSlideshow
          products={products}
          countryCode={countryCode}
          variant="hero"
          onExploreSlide={(target) => {
            if (onExploreSlide) {
              onExploreSlide(target);
            } else {
              onContinueAsGuest();
            }
          }}
        />
      </div>
    </div>
  );
}
