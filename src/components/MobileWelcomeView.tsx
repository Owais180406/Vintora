import { motion } from 'framer-motion';
import { ArrowRight, Globe, ShieldCheck } from 'lucide-react';
import { VintoraLogo, VintoraWordmark } from './VintoraLogo.tsx';
import { WelcomeSlideshow } from './WelcomeSlideshow.tsx';
import { CountryCurrencySelector } from './CountryCurrencySelector.tsx';
import { GLOBAL_LANGUAGES } from '../lib/i18n.ts';
import type { AuthScreenTab } from './AuthEntryScreen.tsx';
import type { ProductSummary } from '../types.ts';

interface MobileWelcomeViewProps {
  countryCode: string;
  languageCode: string;
  googleOAuthConfigured: boolean;
  products: ProductSummary[];
  slideshowPaused?: boolean;
  busyGoogle: boolean;
  googleError: string | null;
  onCountryChange: (code: string) => void;
  onLanguageChange: (lang: string) => void;
  onContinueGoogle: () => void;
  onOpenAuth: (tab: AuthScreenTab) => void;
  onContinueAsGuest: () => void;
  onExploreSlide: (target: { productSlug?: string; categoryQuery?: string }) => void;
}

export function MobileWelcomeView({
  countryCode,
  languageCode,
  googleOAuthConfigured,
  products,
  slideshowPaused = false,
  busyGoogle,
  googleError,
  onCountryChange,
  onLanguageChange,
  onContinueGoogle,
  onOpenAuth,
  onContinueAsGuest,
  onExploreSlide,
}: MobileWelcomeViewProps) {
  return (
    <div className="min-h-screen w-full vintora-ambient-espresso flex flex-col justify-between overflow-x-clip">
      <WelcomeSlideshow
        products={products}
        countryCode={countryCode}
        variant="mobile"
        pausedExternal={slideshowPaused}
        onExploreSlide={onExploreSlide}
        topOverlay={
          <>
            <VintoraLogo tone="gold" size="md" alignLeft />
            <span className="text-[11px] font-medium text-[#E7CE9F] inline-flex items-center gap-1.5 shrink-0 tracking-[0.06em]">
              <Globe className="w-3.5 h-3.5" />
              {countryCode}
            </span>
          </>
        }
      />

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
        className="flex-1 px-5 py-5 flex flex-col justify-between gap-4"
      >
        <div className="space-y-3.5">
          <div className="space-y-1">
            <p className="vintora-kicker-gold">
              Welcome to <VintoraWordmark />
            </p>
            <h1 className="font-display text-2xl text-[#F7F3EC] leading-tight">
              How would you like to continue?
            </h1>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <CountryCurrencySelector
              countryCode={countryCode}
              onCountryChange={onCountryChange}
              onSuggestLanguage={onLanguageChange}
              mode="country"
              variant="welcome-dark"
            />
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
          </div>

          {googleError && (
            <p className="text-xs text-[#F9D8D5] bg-[#4A1F24]/70 border border-[#D96B61]/40 rounded-[4px] px-3 py-2">
              {googleError}
            </p>
          )}

          <div className="space-y-2.5 pt-0.5">
            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => onOpenAuth('signup')}
              className="vintora-btn-gold w-full min-h-[52px] justify-between px-4 text-left"
            >
              <span>
                <span className="block text-sm font-semibold text-[#16120F]">Create Account</span>
                <span className="block text-[11px] font-normal text-[#3C2F1E]">
                  New to <VintoraWordmark />? Register in under a minute
                </span>
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={() => onOpenAuth('signin')}
              className="vintora-btn-outline-light w-full min-h-[52px] justify-between px-4 text-left"
            >
              <span>
                <span className="block text-sm font-semibold text-[#F7F3EC]">Sign In</span>
                <span className="block text-[11px] font-normal text-[#CBBFAE]">
                  Existing member? Access your bag &amp; orders
                </span>
              </span>
              <ArrowRight className="w-4 h-4 shrink-0 text-[#DFC08A]" />
            </motion.button>

            {googleOAuthConfigured && (
              <motion.button
                type="button"
                whileTap={{ scale: 0.985 }}
                disabled={busyGoogle}
                onClick={onContinueGoogle}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2.5 py-2.5 px-4 text-sm font-medium rounded-[4px] bg-[#FCFBF8] text-[#16120F] shadow-[inset_0_1px_0_rgba(255,255,255,0.8),0_6px_18px_rgba(0,0,0,0.2)] hover:bg-[#EFE9DF] transition-colors disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                  <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                  <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                  <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                </svg>
                {busyGoogle ? 'Opening Google...' : 'Continue with Google'}
              </motion.button>
            )}

            <motion.button
              type="button"
              whileTap={{ scale: 0.985 }}
              onClick={onContinueAsGuest}
              className="w-full min-h-[48px] rounded-[4px] border border-[#3D3027] bg-[#201A16]/80 hover:bg-[#2B211B] hover:border-[#C9A46B]/45 px-4 py-2 flex items-center justify-between text-left transition-colors"
            >
              <span>
                <span className="block text-sm font-medium text-[#E7CE9F]">Continue as Guest</span>
                <span className="block text-[11px] text-[#A89A8A]">
                  Explore products &amp; add to a guest bag without an account
                </span>
              </span>
              <ArrowRight className="w-4 h-4 shrink-0 text-[#C9A46B]" />
            </motion.button>
          </div>
        </div>

        <div className="space-y-1.5 text-center pt-1">
          <p className="text-[11px] text-[#A89A8A] flex items-center justify-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#C9A46B] shrink-0" />
            Browse freely — sign in anytime to sync bag &amp; orders
          </p>
          <div className="flex flex-col items-center gap-0.5 text-[10px] text-[#9E8F7E]">
            <p>© 2027 <VintoraWordmark />. All rights reserved.</p>
            <p>Managed by <VintoraWordmark /> Group of Companies</p>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
