import { useState } from 'react';
import { ArrowRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { VintoraLogo, VintoraWordmark, renderVintoraText } from './VintoraLogo.tsx';
import { CountryCurrencySelector } from './CountryCurrencySelector.tsx';
import { apiFetch, parseApiJson } from '../lib/apiClient.ts';
import type { UiStrings } from '../lib/i18n.ts';

interface NewsletterFooterProps {
  ui: UiStrings;
  countryCode: string;
  isSignedIn: boolean;
  onCountryChange: (code: string) => void;
  onNavigate: (view: 'home' | 'marketplace' | 'fresh' | 'food' | 'cart' | 'settings' | 'stories' | 'showroom' | 'sell') => void;
  onOpenConcierge: () => void;
  onOpenAuth: (tab: 'signin' | 'signup') => void;
  onOpenWelcome?: () => void;
}

export function NewsletterFooter({
  ui,
  countryCode,
  isSignedIn,
  onCountryChange,
  onNavigate,
  onOpenConcierge,
  onOpenAuth,
  onOpenWelcome,
}: NewsletterFooterProps) {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    if (!email.trim()) return;
    setBusy(true);
    try {
      const res = await apiFetch('/api/newsletter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), countryCode }),
      });
      const data = await parseApiJson(res);
      if (!res.ok) {
        setError(String(data.error || 'Could not subscribe. Please try again.'));
      } else {
        setNotice(String(data.message || 'Subscribed to VINTORA dispatches.'));
        if (!data.alreadySubscribed) setEmail('');
      }
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <footer className="bg-[#16120F] text-[#D6CBB9]">
      <div className="vintora-gold-rule" />

      {/* Newsletter Dispatch Band */}
      <div className="border-b border-[#2F251E]">
        <div className="vintora-container py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-1.5">
            <p className="vintora-kicker-gold">Seasonal Dispatches</p>
            <h2 className="font-display text-2xl sm:text-3xl text-[#F7F3EC]">
              New Ateliers &amp; Curated Releases
            </h2>
            <p className="text-xs text-[#B5A796] max-w-md">
              Receive occasional notes on verified maker launches, regional market openings, and editorial editions.
            </p>
          </div>
          <div className="lg:col-span-6">
            <form onSubmit={handleSubscribe} className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="vintora-input-dark flex-1 py-3 text-sm"
                aria-label="Email address for VINTORA dispatches"
              />
              <button type="submit" disabled={busy} className="vintora-btn-gold py-3 px-6 shrink-0">
                {busy ? 'Subscribing...' : 'Subscribe'}
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
            {notice && (
              <p className="mt-2.5 text-xs text-[#8FD1AE] inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{renderVintoraText(notice)}</span>
              </p>
            )}
            {error && (
              <p className="mt-2.5 text-xs text-[#F19A92] inline-flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{renderVintoraText(error)}</span>
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Column Brand & Navigation Footer */}
      <div className="vintora-container py-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 items-start overflow-visible">
        <div className="lg:col-span-4 space-y-4 overflow-visible">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="inline-flex items-center text-left focus:outline-none overflow-visible max-w-full"
            aria-label="Vintora Home"
          >
            <VintoraLogo tone="gold" size="lg" alignLeft />
          </button>
          <p className="text-xs text-[#B5A796] leading-relaxed max-w-xs">
            A global editorial marketplace connecting independent workshops, luxury houses, local grocers, and kitchens with discerning buyers worldwide.
          </p>
          <div className="pt-1">
            <CountryCurrencySelector
              countryCode={countryCode}
              onCountryChange={onCountryChange}
              mode="country"
              variant="footer-dark"
            />
          </div>
        </div>

        <div className="lg:col-span-3 space-y-3 text-xs">
          <p className="font-semibold text-[#F7F3EC] tracking-wide">Destinations</p>
          <div className="flex flex-col items-start gap-2.5 text-[#B5A796]">
            <button type="button" onClick={() => onNavigate('marketplace')} className="vintora-link-underline hover:text-[#DFC08A]">
              {ui.marketplace}
            </button>
            <button type="button" onClick={() => onNavigate('fresh')} className="vintora-link-underline hover:text-[#DFC08A]">
              {ui.fresh}
            </button>
            <button type="button" onClick={() => onNavigate('food')} className="vintora-link-underline hover:text-[#DFC08A]">
              {ui.food}
            </button>
            <button type="button" onClick={() => onNavigate('stories')} className="vintora-link-underline hover:text-[#DFC08A]">
              {ui.stories}
            </button>
            <button type="button" onClick={() => onNavigate('showroom')} className="vintora-link-underline hover:text-[#DFC08A]">
              {ui.showroom}
            </button>
          </div>
        </div>

        <div className="lg:col-span-3 space-y-3 text-xs">
          <p className="font-semibold text-[#F7F3EC] tracking-wide">Account &amp; Studio</p>
          <div className="flex flex-col items-start gap-2.5 text-[#B5A796]">
            <button type="button" onClick={() => onNavigate('cart')} className="vintora-link-underline hover:text-[#DFC08A]">
              Shopping Cart
            </button>
            <button type="button" onClick={() => onNavigate('settings')} className="vintora-link-underline hover:text-[#DFC08A]">
              {ui.settings}
            </button>
            <button type="button" onClick={() => onNavigate('sell')} className="vintora-link-underline hover:text-[#DFC08A]">
              Become a Seller
            </button>
            <button type="button" onClick={onOpenConcierge} className="vintora-link-underline hover:text-[#DFC08A]">
              AI Shopping Concierge
            </button>
            {!isSignedIn && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  className="text-[#DFC08A] hover:text-white font-medium"
                >
                  Sign In
                </button>
                <span aria-hidden="true" className="text-[#5C4A3B]">·</span>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="text-[#F7F3EC] hover:text-[#DFC08A] font-medium"
                >
                  Create Account
                </button>
                {onOpenWelcome && (
                  <>
                    <span aria-hidden="true" className="text-[#5C4A3B]">·</span>
                    <button
                      type="button"
                      onClick={onOpenWelcome}
                      className="text-[#B5A796] hover:text-[#DFC08A]"
                    >
                      Welcome Screen
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-2 space-y-3 text-xs text-[#9E8F7E]">
          <p className="font-semibold text-[#F7F3EC] tracking-wide">Policies &amp; Trust</p>
          <p className="leading-relaxed">30-day return window for eligible atelier orders.</p>
          <p className="leading-relaxed">Regional preview listings &amp; payment setups are clearly labeled.</p>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="vintora-link-underline text-[#DFC08A] hover:text-[#F7F3EC]"
          >
            Privacy &amp; Security Center
          </button>
        </div>
      </div>

      <div className="border-t border-[#2F251E]">
        <div className="vintora-container py-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-[11px] text-[#B5A796]">
          <p className="whitespace-normal">© 2027 <VintoraWordmark />. All rights reserved.</p>
          <p className="whitespace-normal sm:text-right">Managed by <VintoraWordmark /> Group of Companies</p>
        </div>
      </div>
    </footer>
  );
}
