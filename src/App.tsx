import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User as FirebaseUser } from 'firebase/auth';
import { AnimatePresence, MotionConfig, motion } from 'framer-motion';
import {
  Search,
  ShoppingBag,
  Compass,
  SlidersHorizontal,
  Globe,
  Menu,
  X,
  Home,
  LayoutGrid,
  Play,
  User as UserIcon,
  Heart,
  Settings,
  ChevronDown,
  LogOut,
  ShoppingCart,
} from 'lucide-react';
import {
  auth,
  authFetch,
  fetchActiveSession,
  formatAuthError,
  logOut,
  signInWithGoogle,
} from './lib/firebase.ts';
import { apiFetch, parseApiJson, safeReadJson } from './lib/apiClient.ts';
import { CURRENCY_META } from './lib/currency.ts';
import { COUNTRY_LIST, SUPPORTED_CURRENCIES, getCountryConfig } from './lib/commerceConfig.ts';
import { getUiStrings, isRtlLanguage } from './lib/i18n.ts';
import { VintoraLogo, renderVintoraText } from './components/VintoraLogo.tsx';
import { CountryCurrencySelector } from './components/CountryCurrencySelector.tsx';
import { PageTransition, ScrollProgressBar, VINTORA_EASE } from './components/MotionPrimitives.tsx';
import { VintoraOpeningExperience } from './components/VintoraOpeningExperience.tsx';
import { AuthEntryScreen, type AuthScreenTab } from './components/AuthEntryScreen.tsx';
import { LandingPageView } from './components/LandingPageView.tsx';
import { MobileWelcomeView } from './components/MobileWelcomeView.tsx';
import { NewsletterFooter } from './components/NewsletterFooter.tsx';
import { ProductCard } from './components/ProductCard.tsx';
import { ProductDetailView } from './components/ProductDetailView.tsx';
import { BrandTiersSection } from './components/BrandTiersSection.tsx';
import { FreshView } from './components/FreshView.tsx';
import { FoodView } from './components/FoodView.tsx';
import { CartDrawer } from './components/CartDrawer.tsx';
import { CartPageView } from './components/CartPageView.tsx';
import { CheckoutView } from './components/CheckoutView.tsx';
import { SettingsView } from './components/SettingsView.tsx';
import { AiConciergeDrawer } from './components/AiConciergeDrawer.tsx';
import { ShowroomView } from './components/ShowroomView.tsx';
import { StoriesView } from './components/StoriesView.tsx';
import { SellerStudioView } from './components/SellerStudioView.tsx';
import { AccountAdminView } from './components/AccountAdminView.tsx';
import type {
  BrandTier,
  CartItemView,
  CategoryView,
  CurrencyCode,
  MarketBrandItem,
  OrderView,
  ProductSummary,
  PromoSummary,
  ReviewItem,
  ShoppableVideoView,
  UserProfile,
} from './types.ts';

type ActiveView =
  | 'home'
  | 'marketplace'
  | 'fresh'
  | 'food'
  | 'product'
  | 'showroom'
  | 'stories'
  | 'sell'
  | 'account'
  | 'settings'
  | 'cart'
  | 'checkout';
type PendingAction =
  | { type: 'checkout' }
  | { type: 'account' }
  | { type: 'settings' }
  | { type: 'wishlist'; productId: number }
  | null;

const GUEST_SESSION_KEY = 'vintora_guest_mode';
const GUEST_CART_KEY = 'vintora_guest_bag_v1';
const COUNTRY_KEY = 'vintora_country_v1';
const CURRENCY_KEY = 'vintora_currency_v1';
const LANG_KEY = 'vintora_lang_v1';
const THEME_KEY = 'vintora_theme_v1';

function readGuestPreference(): boolean {
  try {
    return (
      window.localStorage.getItem(GUEST_SESSION_KEY) === '1' ||
      window.sessionStorage.getItem(GUEST_SESSION_KEY) === '1'
    );
  } catch {
    return false;
  }
}

function writeGuestPreference(enabled: boolean) {
  try {
    if (enabled) {
      window.localStorage.setItem(GUEST_SESSION_KEY, '1');
      window.sessionStorage.setItem(GUEST_SESSION_KEY, '1');
    } else {
      window.localStorage.removeItem(GUEST_SESSION_KEY);
      window.sessionStorage.removeItem(GUEST_SESSION_KEY);
    }
  } catch {
    try {
      if (enabled) window.sessionStorage.setItem(GUEST_SESSION_KEY, '1');
      else window.sessionStorage.removeItem(GUEST_SESSION_KEY);
    } catch {
      // ignore
    }
  }
}

function loadGuestCart(): CartItemView[] {
  try {
    const raw = window.localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveGuestCart(items: CartItemView[]) {
  try {
    window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [googleOAuthConfigured, setGoogleOAuthConfigured] = useState(true);
  const [isGuest, setIsGuest] = useState<boolean>(() => readGuestPreference());
  const [entryFlowTab, setEntryFlowTab] = useState<'welcome' | 'reset' | 'verify'>('welcome');
  const [entryFlowToken, setEntryFlowToken] = useState<string | null>(null);
  const [entryFlowMessage, setEntryFlowMessage] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<AuthScreenTab>('welcome');
  const [authModalToken, setAuthModalToken] = useState<string | null>(null);
  const [authModalMessage, setAuthModalMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const syncInFlightRef = useRef<Promise<boolean> | null>(null);

  const [view, setView] = useState<ActiveView>('home');
  const [activeProductSlug, setActiveProductSlug] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(max-width: 767px)').matches;
  });
  const [mobileGoogleBusy, setMobileGoogleBusy] = useState(false);
  const [mobileGoogleError, setMobileGoogleError] = useState<string | null>(null);

  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [countryCode, setCountryCode] = useState<string>(() => {
    try {
      return window.localStorage.getItem(COUNTRY_KEY) || 'US';
    } catch {
      return 'US';
    }
  });
  const [currency, setCurrency] = useState<CurrencyCode>(() => {
    try {
      const saved = window.localStorage.getItem(CURRENCY_KEY) as CurrencyCode | null;
      return saved && SUPPORTED_CURRENCIES.includes(saved) ? saved : 'USD';
    } catch {
      return 'USD';
    }
  });
  const [language, setLanguage] = useState<string>(() => {
    try {
      return window.localStorage.getItem(LANG_KEY) || 'en';
    } catch {
      return 'en';
    }
  });
  const [themeMode, setThemeMode] = useState<'light' | 'dark' | 'system'>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_KEY);
      return saved === 'dark' || saved === 'light' || saved === 'system' ? saved : 'light';
    } catch {
      return 'light';
    }
  });
  const [fxRates, setFxRates] = useState<Record<string, number>>({});
  const [appliedPromo, setAppliedPromo] = useState<PromoSummary | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [suggestedCountry, setSuggestedCountry] = useState<string | null>(null);

  const [categories, setCategories] = useState<CategoryView[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [brands, setBrands] = useState<MarketBrandItem[]>([]);
  const [loadingBrands, setLoadingBrands] = useState(false);
  const [videos, setVideos] = useState<ShoppableVideoView[]>([]);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartItemView[]>([]);
  const [guestCart, setGuestCart] = useState<CartItemView[]>(() => loadGuestCart());
  const [wishlistIds, setWishlistIds] = useState<number[]>([]);
  const [orders, setOrders] = useState<OrderView[]>([]);

  const [cartOpen, setCartOpen] = useState(false);
  const [checkoutImmediately, setCheckoutImmediately] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInitialPrompt, setAiInitialPrompt] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Marketplace filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedTier, setSelectedTier] = useState<BrandTier | 'all'>('all');
  const [originScope, setOriginScope] = useState<'all' | 'local' | 'international'>('all');
  const [onlyInStock, setOnlyInStock] = useState(false);
  const [sortBy, setSortBy] = useState('featured');
  const [maxPrice, setMaxPrice] = useState('');

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3400);
  };

  const persistGuestCart = (next: CartItemView[]) => {
    setGuestCart(next);
    saveGuestCart(next);
  };

  const fetchBrands = async (code: string) => {
    setLoadingBrands(true);
    try {
      const res = await apiFetch(`/api/brands?country=${encodeURIComponent(code)}`);
      if (res.ok) {
        const data = await parseApiJson(res);
        setBrands(Array.isArray(data.brands) ? (data.brands as MarketBrandItem[]) : []);
      }
    } catch {
      // keep existing gracefully
    } finally {
      setLoadingBrands(false);
    }
  };

  const fetchCatalog = async (code = countryCode) => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [catRes, prodRes, vidRes] = await Promise.all([
        apiFetch('/api/categories'),
        apiFetch(`/api/products?limit=60&country=${encodeURIComponent(code)}`),
        apiFetch('/api/videos'),
      ]);
      if (!catRes.ok || !prodRes.ok) {
        throw new Error(
          catRes.status === 404 || prodRes.status === 404
            ? 'Marketplace API is unreachable (404). Please verify the backend server is running.'
            : 'Unable to load the marketplace catalog.',
        );
      }
      const catData = await parseApiJson(catRes);
      const prodData = await parseApiJson(prodRes);
      const vidData = vidRes.ok ? await parseApiJson(vidRes) : { videos: [] };
      setCategories((catData.categories as CategoryView[]) ?? []);
      setProducts((prodData.products as ProductSummary[]) ?? []);
      setVideos((vidData.videos as ShoppableVideoView[]) ?? []);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'Catalog loading failed.');
    } finally {
      setLoadingCatalog(false);
    }
  };

  const isSignedIn = Boolean(profile || fbUser);

  const mergeGuestCartAndSync = async (initialProfile?: UserProfile | null): Promise<boolean> => {
    if (initialProfile) {
      setProfile(initialProfile);
      if (initialProfile.preferredCurrency && SUPPORTED_CURRENCIES.includes(initialProfile.preferredCurrency)) {
        setCurrency(initialProfile.preferredCurrency);
      }
      if (initialProfile.preferredCountry) {
        setCountryCode(initialProfile.preferredCountry.toUpperCase());
      }
      if (initialProfile.preferredLanguage) {
        setLanguage(initialProfile.preferredLanguage);
      }
      if (initialProfile.themeMode) {
        setThemeMode(initialProfile.themeMode);
      }
    }

    if (syncInFlightRef.current) {
      return syncInFlightRef.current;
    }

    const runSync = async (): Promise<boolean> => {
      // Atomically snapshot and clear guest cart before awaiting network calls
      // so concurrent auth listeners can never merge the same items twice.
      const localItems = loadGuestCart();
      if (localItems.length > 0) {
        saveGuestCart([]);
        setGuestCart([]);
        try {
          const mergeRes = await authFetch('/api/cart/merge', {
            method: 'POST',
            body: JSON.stringify({
              items: localItems.map((item) => ({
                productId: item.productId,
                variantLabel: item.variantLabel,
                quantity: item.quantity,
              })),
            }),
          });
          if (!mergeRes.ok) {
            // Restore guest items if merge failed so nothing is ever lost
            saveGuestCart(localItems);
            setGuestCart(localItems);
          } else {
            const mergedData = await mergeRes.json();
            if (Array.isArray(mergedData.items)) {
              setCart(mergedData.items);
            }
          }
        } catch (err) {
          console.error('Guest cart merge failed:', err);
          saveGuestCart(localItems);
          setGuestCart(localItems);
        }
      }

      try {
        const [meRes, cartRes, wishRes, ordRes] = await Promise.all([
          authFetch('/api/me'),
          authFetch('/api/cart'),
          authFetch('/api/wishlist'),
          authFetch('/api/orders'),
        ]);
        if (meRes.ok) {
          const meData = await safeReadJson<{ user?: UserProfile | null }>(meRes);
          const u = meData?.user ?? null;
          setProfile(u);
          if (u?.preferredCurrency && SUPPORTED_CURRENCIES.includes(u.preferredCurrency)) {
            setCurrency(u.preferredCurrency);
          }
          if (u?.preferredCountry) {
            setCountryCode(u.preferredCountry.toUpperCase());
          }
          if (u?.preferredLanguage) {
            setLanguage(u.preferredLanguage);
          }
          if (u?.themeMode) {
            setThemeMode(u.themeMode);
          }
        } else if (!initialProfile) {
          console.error('Profile sync failed with status:', meRes.status);
          return false;
        }
        if (cartRes.ok) setCart((await safeReadJson<{ items?: CartItemView[] }>(cartRes))?.items ?? []);
        if (wishRes.ok) setWishlistIds((await safeReadJson<{ productIds?: number[] }>(wishRes))?.productIds ?? []);
        if (ordRes.ok) setOrders((await safeReadJson<{ orders?: OrderView[] }>(ordRes))?.orders ?? []);
        return true;
      } catch (err) {
        console.error('Session sync failed:', err);
        return false;
      } finally {
        syncInFlightRef.current = null;
      }
    };

    const promise = runSync();
    syncInFlightRef.current = promise;
    return promise;
  };

  useEffect(() => {
    const isDark =
      themeMode === 'dark' ||
      (themeMode === 'system' &&
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches);
    document.documentElement.classList.toggle('dark', Boolean(isDark));
    try {
      window.localStorage.setItem(THEME_KEY, themeMode);
    } catch {
      // ignore
    }
  }, [themeMode]);

  useEffect(() => {
    document.documentElement.dir = isRtlLanguage(language) ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    try {
      window.localStorage.setItem(LANG_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    fetchBrands(countryCode);
  }, [countryCode]);

  useEffect(() => {
    fetchCatalog(countryCode);
    apiFetch('/api/commerce/rates')
      .then((r) => (r.ok ? parseApiJson(r) : null))
      .then((data) => {
        if (data?.rates && typeof data.rates === 'object') {
          setFxRates(data.rates as Record<string, number>);
        }
      })
      .catch(() => {});

    apiFetch('/api/auth/config-status')
      .then((r) => (r.ok ? parseApiJson(r) : null))
      .then((data) => {
        if (data && typeof data.googleOAuthConfigured === 'boolean') {
          setGoogleOAuthConfigured(data.googleOAuthConfigured);
        }
      })
      .catch(() => {});

    // Optional opt-in country suggestion when no saved choice exists
    try {
      const savedCountry = window.localStorage.getItem(COUNTRY_KEY);
      if (!savedCountry) {
        apiFetch('/api/commerce/suggest-country')
          .then((r) => (r.ok ? parseApiJson(r) : null))
          .then((data) => {
            if (data?.suggestedCountryCode && data.suggestedCountryCode !== countryCode) {
              setSuggestedCountry(String(data.suggestedCountryCode));
            }
          })
          .catch(() => {});
      }
    } catch {
      // ignore
    }

    // Handle single-use password reset or email verification links from URL query params
    // without bypassing mandatory account selection as a fake guest.
    try {
      const params = new URLSearchParams(window.location.search);
      const modeParam = params.get('mode');
      const tokenParam = params.get('token');
      if (modeParam === 'resetPassword' && tokenParam) {
        setEntryFlowTab('reset');
        setEntryFlowToken(tokenParam);
        setEntryFlowMessage('Enter a new password for your VINTORA account.');
        window.history.replaceState({}, '', window.location.pathname);
      } else if (modeParam === 'verifyEmail' && tokenParam) {
        setEntryFlowTab('verify');
        setEntryFlowToken(tokenParam);
        setEntryFlowMessage('Confirm your email address below to complete verification.');
        window.history.replaceState({}, '', window.location.pathname);
      }
    } catch {
      // Ignore malformed query params
    }

    let mounted = true;
    const restoreSession = async () => {
      try {
        const activeUser = await fetchActiveSession();
        if (!mounted) return;
        if (activeUser) {
          await mergeGuestCartAndSync(activeUser);
        }
      } catch (err) {
        console.error('Session restore failed:', err);
      } finally {
        if (mounted) setAuthReady(true);
      }
    };
    restoreSession();

    const unsub = onAuthStateChanged(auth, async (u) => {
      if (!mounted) return;
      setFbUser(u);
      if (u) {
        await mergeGuestCartAndSync();
        if (mounted) setAuthReady(true);
      }
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const enterAsGuest = () => {
    setIsGuest(true);
    setEntryFlowTab('welcome');
    setEntryFlowToken(null);
    setEntryFlowMessage(null);
    writeGuestPreference(true);
    setAuthModalOpen(false);
    setPendingAction(null);
    showToast('Exploring as guest — your bag stays saved locally.');
  };

  const openWelcomeScreen = () => {
    setIsGuest(false);
    setEntryFlowTab('welcome');
    setEntryFlowToken(null);
    setEntryFlowMessage(null);
    writeGuestPreference(false);
    setProfileMenuOpen(false);
    setMobileMenuOpen(false);
    setAuthModalOpen(false);
    setPendingAction(null);
  };

  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  const openAuthPrompt = (
    message: string,
    tab: AuthScreenTab = 'welcome',
    action: PendingAction = null,
  ) => {
    setAuthModalMessage(message);
    setAuthModalTab(tab);
    setPendingAction(action);
    setAuthModalOpen(true);
  };

  const handleAuthenticated = async (
    userProfile?: UserProfile,
    meta?: { emailVerificationSent?: boolean; emailDeliveryConfigured?: boolean },
  ) => {
    setAuthModalOpen(false);
    setAuthModalToken(null);
    setEntryFlowTab('welcome');
    setEntryFlowToken(null);
    setEntryFlowMessage(null);
    setIsGuest(false);
    writeGuestPreference(false);
    const syncOk = await mergeGuestCartAndSync(userProfile);
    if (!syncOk) {
      showToast('Signed in, but could not refresh saved items. Please reload the page.');
    } else if (meta && meta.emailDeliveryConfigured === false) {
      showToast('Account created. Outbound verification email requires RESEND_API_KEY configuration.');
    } else if (meta && meta.emailVerificationSent) {
      showToast('Account created. Please check your email to verify your address.');
    } else {
      const firstName = userProfile?.displayName?.split(' ')[0];
      showToast(firstName ? `Welcome to Vintora, ${firstName}.` : 'Signed in to Vintora.');
    }

    const action = pendingAction;
    setPendingAction(null);
    if (action?.type === 'checkout') {
      setCartOpen(false);
      setCheckoutImmediately(false);
      setView('checkout');
    } else if (action?.type === 'account') {
      setView('account');
    } else if (action?.type === 'settings') {
      setView('settings');
    } else if (action?.type === 'wishlist') {
      const res = await authFetch('/api/wishlist/toggle', {
        method: 'POST',
        body: JSON.stringify({ productId: action.productId }),
      });
      if (res.ok) {
        const data = await res.json();
        setWishlistIds(data.productIds ?? []);
        showToast(data.saved ? 'Saved to wishlist.' : 'Removed from wishlist.');
      }
    }
  };

  const handleSignOut = async () => {
    await logOut();
    setFbUser(null);
    setProfile(null);
    setCart([]);
    setWishlistIds([]);
    setOrders([]);
    setAppliedPromo(null);
    setIsGuest(false);
    setEntryFlowTab('welcome');
    setEntryFlowToken(null);
    setEntryFlowMessage(null);
    writeGuestPreference(false);
    setView('home');
    showToast('Signed out. Choose how you would like to continue.');
  };

  const activeCart = isSignedIn ? cart : guestCart;
  const bagCount = activeCart.reduce((sum, it) => sum + it.quantity, 0);

  const handleAddToCart = async (
    product: ProductSummary,
    variantLabel = product.variants[0]?.label ?? 'Standard',
    quantity = 1,
    openCheckout = false,
  ) => {
    if (!isSignedIn) {
      const existing = guestCart.find(
        (it) => it.productId === product.id && it.variantLabel === variantLabel,
      );
      const next = existing
        ? guestCart.map((it) =>
            it.id === existing.id
              ? { ...it, quantity: Math.min(Math.max(1, product.stock), it.quantity + quantity) }
              : it,
          )
        : [
            ...guestCart,
            {
              id: Date.now() + Math.floor(Math.random() * 1000),
              productId: product.id,
              title: product.title,
              slug: product.slug,
              brand: product.brand,
              imageUrl: product.imageUrl,
              priceCents: product.priceCents,
              stock: product.stock,
              sellerId: product.sellerId,
              sellerName: product.sellerName,
              variantLabel,
              quantity: Math.min(Math.max(1, product.stock), quantity),
              originCountry: product.originCountry,
            },
          ];
      persistGuestCart(next);
      setCheckoutImmediately(false);
      setCartOpen(true);
      if (openCheckout) {
        openAuthPrompt(
          'Sign in or create an account to complete checkout. Your guest bag will be preserved.',
          'signin',
          { type: 'checkout' },
        );
      } else {
        showToast('Added to your guest bag.');
      }
      return;
    }

    const res = await authFetch('/api/cart', {
      method: 'POST',
      body: JSON.stringify({ productId: product.id, variantLabel, quantity }),
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Could not add item.');
      return;
    }
    setCart(data.items ?? []);
    setCheckoutImmediately(openCheckout);
    setCartOpen(true);
  };

  const handleUpdateCartQty = async (id: number, quantity: number) => {
    if (!isSignedIn) {
      if (quantity <= 0) {
        persistGuestCart(guestCart.filter((it) => it.id !== id));
      } else {
        persistGuestCart(
          guestCart.map((it) =>
            it.id === id ? { ...it, quantity: Math.min(Math.max(1, it.stock), quantity) } : it,
          ),
        );
      }
      return;
    }
    const res = await authFetch(`/api/cart/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ quantity }),
    });
    if (res.ok) setCart((await res.json()).items ?? []);
  };

  const handleRemoveCartItem = async (id: number) => {
    if (!isSignedIn) {
      persistGuestCart(guestCart.filter((it) => it.id !== id));
      return;
    }
    const res = await authFetch(`/api/cart/${id}`, { method: 'DELETE' });
    if (res.ok) setCart((await res.json()).items ?? []);
  };

  const handleToggleWishlist = async (productId: number) => {
    if (!isSignedIn) {
      openAuthPrompt(
        'Sign in or create an account to save pieces to your personal wishlist.',
        'welcome',
        { type: 'wishlist', productId },
      );
      return;
    }
    const res = await authFetch('/api/wishlist/toggle', {
      method: 'POST',
      body: JSON.stringify({ productId }),
    });
    if (res.ok) {
      const data = await res.json();
      setWishlistIds(data.productIds ?? []);
      showToast(data.saved ? 'Saved to wishlist.' : 'Removed from wishlist.');
    }
  };

  const handlePlaceOrder = async (payload: {
    paymentMethod: 'cod' | 'stripe_pending' | 'paypal_pending';
    shippingName: string;
    shippingPhone: string;
    shippingAddress: string;
    shippingCity: string;
    shippingCountry: string;
    postalCode: string;
  }) => {
    const res = await authFetch('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Order failed.');
    setCart([]);
    await Promise.all([mergeGuestCartAndSync(), fetchCatalog()]);
    return data.order as OrderView;
  };

  const handleSubmitReview = async (
    slug: string,
    rating: number,
    title: string,
    body: string,
  ): Promise<ReviewItem> => {
    const res = await authFetch(`/api/products/${encodeURIComponent(slug)}/reviews`, {
      method: 'POST',
      body: JSON.stringify({ rating, title, body }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to publish review.');
    fetchCatalog();
    return data.review;
  };

  const handleLikeVideo = async (videoId: number) => {
    const res = await apiFetch(`/api/videos/${videoId}/like`, { method: 'POST' });
    if (res.ok) {
      const updated = (await res.json()) as { id: number; likesCount: number };
      setVideos((prev) =>
        prev.map((v) => (v.id === updated.id ? { ...v, likesCount: updated.likesCount } : v)),
      );
    }
  };

  const handleCurrencyChange = async (next: CurrencyCode) => {
    setCurrency(next);
    try {
      window.localStorage.setItem(CURRENCY_KEY, next);
    } catch {
      // ignore
    }
    if (isSignedIn) {
      await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredCurrency: next }),
      }).catch(() => {});
    }
  };

  const handleLanguageChange = async (nextLang: string) => {
    setLanguage(nextLang);
    try {
      window.localStorage.setItem(LANG_KEY, nextLang);
    } catch {
      // ignore
    }
    if (isSignedIn) {
      await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLanguage: nextLang }),
      }).catch(() => {});
    }
  };

  const handleCountryChange = async (code: string, syncCurrency = true) => {
    const upper = code.toUpperCase();
    const changed = upper !== countryCode;
    setCountryCode(upper);
    setSuggestedCountry(null);
    try {
      window.localStorage.setItem(COUNTRY_KEY, upper);
    } catch {
      // ignore
    }
    const cfg = getCountryConfig(upper);
    if (syncCurrency) {
      setCurrency(cfg.defaultCurrency);
      try {
        window.localStorage.setItem(CURRENCY_KEY, cfg.defaultCurrency);
      } catch {
        // ignore
      }
    }
    if (changed) {
      setAppliedPromo(null);
      fetchCatalog(upper);
      fetchBrands(upper);
      const currentCount = (isSignedIn ? cart : guestCart).length;
      if (currentCount > 0) {
        showToast(
          `Switched to ${cfg.name} (${cfg.defaultCurrency}). Cart pricing, shipping, payments & banks revalidated.`,
        );
      } else {
        showToast(`Shopping in ${cfg.name} (${cfg.defaultCurrency}).`);
      }
    }
    if (isSignedIn) {
      await authFetch('/api/me/preferences', {
        method: 'PATCH',
        body: JSON.stringify(
          syncCurrency
            ? { preferredCountry: upper, preferredCurrency: cfg.defaultCurrency }
            : { preferredCountry: upper },
        ),
      }).catch(() => {});
    }
  };

  const handleThemeChange = (mode: 'light' | 'dark' | 'system') => {
    setThemeMode(mode);
  };

  const openProduct = (product: ProductSummary) => {
    setActiveProductSlug(product.slug);
    setView('product');
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigate = (next: ActiveView) => {
    setView(next);
    setMobileMenuOpen(false);
    setMobileFilterOpen(false);
    setProfileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const clearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setSelectedTier('all');
    setOriginScope('all');
    setMaxPrice('');
    setOnlyInStock(false);
    setSortBy('featured');
  };

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (selectedCategory !== 'all' ? 1 : 0) +
    (selectedTier !== 'all' ? 1 : 0) +
    (originScope !== 'all' ? 1 : 0) +
    (maxPrice ? 1 : 0) +
    (onlyInStock ? 1 : 0);

  const filteredProducts = products
    .filter((p) => {
      if (selectedCategory !== 'all' && p.categorySlug !== selectedCategory) return false;
      if (selectedTier !== 'all' && (p.brandTier ?? 'premium') !== selectedTier) return false;
      if (originScope === 'local' && p.isCrossBorder) return false;
      if (originScope === 'international' && !p.isCrossBorder) return false;
      if (onlyInStock && p.stock <= 0) return false;
      if (maxPrice && Number.isFinite(Number(maxPrice)) && p.priceCents > Number(maxPrice) * 100) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          p.title.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q) ||
          p.originCountry.toLowerCase().includes(q) ||
          p.sellerName.toLowerCase().includes(q)
        );
      }
      return true;
    })
    .sort((a, b) => {
      if (sortBy === 'price_asc') return a.priceCents - b.priceCents;
      if (sortBy === 'price_desc') return b.priceCents - a.priceCents;
      return Number(b.featured) - Number(a.featured);
    });

  const ui = getUiStrings(language);
  const activeCountryCfg = getCountryConfig(countryCode);

  // Track mobile viewport changes for separate mobile welcome experience
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Support deep-link ?q= search from Schema.org SearchAction
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search).get('q');
      if (q && q.trim()) {
        setSearchQuery(q.trim());
        setView('marketplace');
      }
    } catch {
      // ignore
    }
  }, []);

  const handleMobileGoogle = async () => {
    setMobileGoogleError(null);
    setMobileGoogleBusy(true);
    try {
      const u = await signInWithGoogle(countryCode);
      await handleAuthenticated(u);
    } catch (err) {
      setMobileGoogleError(formatAuthError(err));
    } finally {
      setMobileGoogleBusy(false);
    }
  };

  // Smooth branded splash while restoring session
  if (!authReady) {
    return (
      <div className="min-h-screen w-full vintora-ambient-espresso flex flex-col items-center justify-center gap-4 px-6">
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.55, ease: VINTORA_EASE }}
        >
          <VintoraLogo tone="gold" size="xl" />
        </motion.div>
        <div className="w-40 h-[1px] bg-[#3D3027] overflow-hidden">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '100%' }}
            transition={{ duration: 1.25, repeat: Infinity, ease: 'easeInOut' }}
            className="h-full w-full bg-gradient-to-r from-transparent via-[#E7CA94] to-transparent"
          />
        </div>
      </div>
    );
  }

  // Mandatory Welcome & Account Selection for ALL first-time visitors (desktop, tablet & mobile).
  // Valid authenticated sessions and returning guests bypass this gate automatically.
  // Invalid/expired sessions and explicit sign-out return here cleanly.
  if (!isSignedIn && !isGuest) {
    const handleExploreFromWelcome = (target: { productSlug?: string; categoryQuery?: string }) => {
      if (target.productSlug) {
        setActiveProductSlug(target.productSlug);
        setView('product');
      } else if (target.categoryQuery) {
        const matchedCat = categories.find(
          (c) =>
            c.slug.toLowerCase().includes(target.categoryQuery!.toLowerCase()) ||
            c.name.toLowerCase().includes(target.categoryQuery!.toLowerCase()),
        );
        if (matchedCat) {
          setSelectedCategory(matchedCat.slug);
          setSearchQuery('');
        } else {
          setSelectedCategory('all');
          setSearchQuery(target.categoryQuery);
        }
        setView('marketplace');
      } else {
        setView('home');
      }
      enterAsGuest();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    if (entryFlowTab === 'reset' || entryFlowTab === 'verify') {
      return (
        <MotionConfig reducedMotion="user">
          <AuthEntryScreen
            mode="entry"
            initialTab={entryFlowTab}
            initialToken={entryFlowToken}
            contextMessage={entryFlowMessage}
            guestBagCount={guestCart.reduce((s, it) => s + it.quantity, 0)}
            countryCode={countryCode}
            languageCode={language}
            googleOAuthConfigured={googleOAuthConfigured}
            products={products}
            onCountryChange={(code) => handleCountryChange(code, true)}
            onLanguageChange={handleLanguageChange}
            onAuthenticated={handleAuthenticated}
            onContinueAsGuest={enterAsGuest}
            onExploreSlide={handleExploreFromWelcome}
          />
        </MotionConfig>
      );
    }

    if (isMobileViewport) {
      return (
        <MotionConfig reducedMotion="user">
          <VintoraOpeningExperience />
          <MobileWelcomeView
            countryCode={countryCode}
            languageCode={language}
            googleOAuthConfigured={googleOAuthConfigured}
            products={products}
            slideshowPaused={authModalOpen}
            busyGoogle={mobileGoogleBusy}
            googleError={mobileGoogleError}
            onCountryChange={(code) => handleCountryChange(code, true)}
            onLanguageChange={handleLanguageChange}
            onContinueGoogle={handleMobileGoogle}
            onOpenAuth={(tab) => openAuthPrompt('Access your VINTORA bag, orders, and saved pieces.', tab)}
            onContinueAsGuest={enterAsGuest}
            onExploreSlide={handleExploreFromWelcome}
          />
          {authModalOpen && (
            <AuthEntryScreen
              mode="modal"
              initialTab={authModalTab}
              initialToken={authModalToken}
              contextMessage={authModalMessage}
              guestBagCount={guestCart.reduce((s, it) => s + it.quantity, 0)}
              countryCode={countryCode}
              languageCode={language}
              googleOAuthConfigured={googleOAuthConfigured}
              onCountryChange={(code) => handleCountryChange(code, true)}
              onAuthenticated={handleAuthenticated}
              onContinueAsGuest={() => {
                setAuthModalOpen(false);
                setAuthModalToken(null);
                enterAsGuest();
              }}
              onClose={() => {
                setAuthModalOpen(false);
                setAuthModalToken(null);
                setPendingAction(null);
              }}
            />
          )}
        </MotionConfig>
      );
    }

    return (
      <MotionConfig reducedMotion="user">
        <VintoraOpeningExperience />
        <AuthEntryScreen
          mode="entry"
          initialTab="welcome"
          guestBagCount={guestCart.reduce((s, it) => s + it.quantity, 0)}
          countryCode={countryCode}
          languageCode={language}
          googleOAuthConfigured={googleOAuthConfigured}
          products={products}
          onCountryChange={(code) => handleCountryChange(code, true)}
          onLanguageChange={handleLanguageChange}
          onAuthenticated={handleAuthenticated}
          onContinueAsGuest={enterAsGuest}
          onExploreSlide={handleExploreFromWelcome}
        />
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <VintoraOpeningExperience />
      <div className="min-h-screen flex flex-col bg-[#16120F] text-[#1D1713] pb-16 md:pb-0">
        {gmpQuotaExceeded && (
          <div className="sticky top-0 z-50 bg-amber-50 border-b border-amber-300 text-amber-950 px-4 py-2 text-xs flex items-center justify-between gap-3">
            <span>
              Interactive Google Maps quota reached for this preview key. You can continue entering delivery addresses manually or review{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-medium"
              >
                quota troubleshooting
              </a>
              .
            </span>
            <button
              type="button"
              onClick={() => setGmpQuotaExceeded(false)}
              aria-label="Dismiss map quota notice"
              className="p-1 text-amber-900 hover:bg-amber-100 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <ScrollProgressBar />
        {/* Rich Espresso Top Navigation */}
        <header className="sticky top-0 z-40 h-[66px] bg-[#16120F]/94 backdrop-blur-md border-b border-[#C9A46B]/25">
          <div className="vintora-container h-full flex items-center justify-between gap-3 sm:gap-5 lg:gap-6">
            {/* Zone 1: Connected Cursive Brand Wordmark */}
            <button
              type="button"
              onClick={() => navigate('home')}
              className="flex items-center whitespace-nowrap shrink-0 focus:outline-none overflow-visible"
              aria-label="Vintora Home"
            >
              <VintoraLogo tone="gold" size="md" alignLeft />
            </button>

            {/* Zone 2: Clean single-line navigation links */}
            <nav
              className="hidden lg:flex items-center gap-5 xl:gap-6 text-sm font-medium text-[#D6CBB9]"
              aria-label="Primary"
            >
              {[
                { id: 'marketplace' as const, label: ui.marketplace },
                { id: 'fresh' as const, label: ui.fresh },
                { id: 'food' as const, label: ui.food },
                { id: 'stories' as const, label: ui.stories },
                { id: 'showroom' as const, label: ui.showroom },
                { id: 'sell' as const, label: ui.sell },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`relative whitespace-nowrap shrink-0 py-1.5 transition-colors ${
                    view === item.id ? 'text-[#DFC08A]' : 'hover:text-[#F7F3EC]'
                  }`}
                >
                  {item.label}
                  {view === item.id && (
                    <motion.span
                      layoutId="activeNavUnderline"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute left-0 right-0 -bottom-[2px] h-[1.5px] bg-gradient-to-r from-[#C9A46B] via-[#EBD1A0] to-[#C9A46B]"
                    />
                  )}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAiOpen(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 py-1.5 border-b border-transparent hover:text-[#DFC08A] transition-colors"
              >
                <Compass className="w-3.5 h-3.5 text-[#C9A46B]" />
                {ui.concierge}
              </button>
            </nav>

            {/* Zone 3: Country Pill + Bag + Settings/Profile Dropdown + Mobile Menu */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden xl:block">
                <CountryCurrencySelector
                  countryCode={countryCode}
                  currency={currency}
                  onCountryChange={(code) => handleCountryChange(code, true)}
                  onCurrencyChange={(code) => handleCurrencyChange(code)}
                  onSuggestLanguage={(lang) => handleLanguageChange(lang)}
                  mode="both"
                  variant="header-dark"
                />
              </div>

              <button
                type="button"
                onClick={() => navigate('settings')}
                className={`hidden lg:inline-flex items-center justify-center p-2 rounded-[4px] border transition-colors ${
                  view === 'settings'
                    ? 'border-[#DFC08A] bg-[#2B211B] text-[#DFC08A]'
                    : 'border-[#3D3027] bg-[#211A15] text-[#D6CBB9] hover:text-[#DFC08A] hover:border-[#C9A46B]/60'
                }`}
                aria-label="Open Settings"
                title={ui.settings}
              >
                <Settings className="w-4 h-4 stroke-[1.7]" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setCheckoutImmediately(false);
                  setCartOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-sm font-medium text-[#F7F3EC] hover:text-[#DFC08A] rounded-[4px] border border-[#3D3027] bg-[#211A15] hover:border-[#C9A46B]/60 whitespace-nowrap shrink-0 transition-colors active:scale-95"
                aria-label="Open shopping bag"
              >
                <ShoppingBag className="w-4 h-4 text-[#DFC08A] stroke-[1.7]" />
                <motion.span
                  key={bagCount}
                  initial={{ scale: 0.72, opacity: 0.6 }}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                  className="tabular-nums text-xs font-semibold inline-block"
                >
                  {bagCount}
                </motion.span>
              </button>

              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-1.5 vintora-btn-gold py-2 px-3.5 text-xs"
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                >
                  <span>{isSignedIn ? (profile?.displayName?.split(' ')[0] || 'Account') : 'Menu & Sign In'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 ${
                      profileMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence>
                {profileMenuOpen && (
                  <>
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.16 }}
                      className="fixed inset-0 z-40"
                      onClick={() => setProfileMenuOpen(false)}
                    />
                    <motion.div
                      role="menu"
                      initial={{ opacity: 0, y: -6, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -4, scale: 0.97 }}
                      transition={{ duration: 0.18, ease: VINTORA_EASE }}
                      className="origin-top-right absolute right-0 mt-2 w-64 z-50 rounded-[6px] bg-[#1D1713] border border-[#C9A46B]/40 shadow-2xl p-2 text-xs text-[#F7F3EC] space-y-1"
                    >
                      <div className="px-2.5 py-2 border-b border-[#3D3027] space-y-2">
                        <p className="text-[11px] text-[#A89A8A]">
                          {isSignedIn ? (profile?.email || fbUser?.email) : 'Guest browsing mode'}
                        </p>
                        <div className="grid grid-cols-2 gap-1.5">
                          <CountryCurrencySelector
                            countryCode={countryCode}
                            currency={currency}
                            onCountryChange={(code) => handleCountryChange(code, true)}
                            onCurrencyChange={(code) => handleCurrencyChange(code)}
                            onSuggestLanguage={(lang) => handleLanguageChange(lang)}
                            mode="country"
                            variant="compact-dark"
                          />
                          <CountryCurrencySelector
                            countryCode={countryCode}
                            currency={currency}
                            onCountryChange={(code) => handleCountryChange(code, true)}
                            onCurrencyChange={(code) => handleCurrencyChange(code)}
                            mode="currency"
                            variant="compact-dark"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => navigate('settings')}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[4px] hover:bg-[#2B211B] text-[#DFC08A] font-medium text-left"
                      >
                        <Settings className="w-3.5 h-3.5" />
                        Settings
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('cart')}
                        className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[4px] hover:bg-[#2B211B] text-left"
                      >
                        <ShoppingCart className="w-3.5 h-3.5" />
                        Shopping Cart ({bagCount})
                      </button>
                      {isSignedIn ? (
                        <>
                          <button
                            type="button"
                            onClick={() => navigate('account')}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[4px] hover:bg-[#2B211B] text-left"
                          >
                            <UserIcon className="w-3.5 h-3.5" />
                            Orders & Support
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('sell')}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[4px] hover:bg-[#2B211B] text-left"
                          >
                            <Globe className="w-3.5 h-3.5" />
                            Seller Studio
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              handleSignOut();
                            }}
                            className="w-full flex items-center gap-2 px-2.5 py-2 rounded-[4px] hover:bg-[#4A1F24] text-[#F0C8C2] text-left border-t border-[#3D3027] mt-1 pt-2"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            Sign Out
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setProfileMenuOpen(false);
                              openAuthPrompt(
                                'Sign in or create an account to save wishlists, track orders, and sell globally.',
                                'welcome',
                                { type: 'account' },
                              );
                            }}
                            className="w-full vintora-btn-gold py-2 mt-1 text-xs"
                          >
                            Sign In / Create Account
                          </button>
                          <button
                            type="button"
                            onClick={openWelcomeScreen}
                            className="w-full px-2.5 py-1.5 rounded-[4px] hover:bg-[#2B211B] text-[#B5A796] text-center"
                          >
                            Switch Account / Welcome
                          </button>
                        </>
                      )}
                    </motion.div>
                  </>
                )}
                </AnimatePresence>
              </div>

              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-2 text-[#F7F3EC] hover:bg-[#2B211B] rounded-[4px]"
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>
          </div>

          {/* Mobile & Tablet Drawer Menu */}
          <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.24, ease: VINTORA_EASE }}
              className="lg:hidden absolute top-[66px] inset-x-0 bg-[#1B1511]/98 backdrop-blur-md border-b border-[#C9A46B]/30 shadow-2xl px-5 py-5 space-y-1.5 z-40"
            >
              {[
                { id: 'home' as const, label: 'Home' },
                { id: 'marketplace' as const, label: ui.marketplace },
                { id: 'fresh' as const, label: ui.fresh },
                { id: 'food' as const, label: ui.food },
                { id: 'cart' as const, label: `${ui.cart} (${bagCount})` },
                { id: 'stories' as const, label: ui.stories },
                { id: 'showroom' as const, label: ui.showroom },
                { id: 'sell' as const, label: ui.sell },
                { id: 'settings' as const, label: ui.settings },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.id)}
                  className={`block w-full text-left px-3.5 py-2.5 text-sm font-medium rounded-[4px] ${
                    view === item.id
                      ? 'bg-[#2B211B] text-[#DFC08A]'
                      : 'text-[#E9DFD0] hover:bg-[#241C17]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
              <div className="px-3.5 py-2 grid grid-cols-2 gap-2">
                <CountryCurrencySelector
                  countryCode={countryCode}
                  currency={currency}
                  onCountryChange={(code) => handleCountryChange(code, true)}
                  onCurrencyChange={(code) => handleCurrencyChange(code)}
                  onSuggestLanguage={(lang) => handleLanguageChange(lang)}
                  mode="country"
                  variant="compact-dark"
                />
                <CountryCurrencySelector
                  countryCode={countryCode}
                  currency={currency}
                  onCountryChange={(code) => handleCountryChange(code, true)}
                  onCurrencyChange={(code) => handleCurrencyChange(code)}
                  mode="currency"
                  variant="compact-dark"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setAiOpen(true);
                }}
                className="block w-full text-left px-3.5 py-2.5 text-sm font-medium text-[#E9DFD0] hover:bg-[#241C17] rounded-[4px]"
              >
                AI Shopping Concierge
              </button>

              <div className="pt-3 mt-2 border-t border-[#3D3027]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (isSignedIn) {
                      navigate('account');
                    } else {
                      openAuthPrompt(
                        'Sign in or create an account to save wishlists and place orders.',
                        'welcome',
                        { type: 'account' },
                      );
                    }
                  }}
                  className="vintora-btn-gold w-full py-2.5"
                >
                  {isSignedIn ? 'My Account & Orders' : 'Sign In / Create Account'}
                </button>
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </header>

        {/* Opt-in Country Suggestion Banner (never silently overrides user choice) */}
        <AnimatePresence>
        {suggestedCountry && suggestedCountry !== countryCode && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: VINTORA_EASE }}
            className="bg-[#2B211B] border-b border-[#C9A46B]/30 text-[#F7F3EC] px-4 py-2 text-xs"
          >
            <div className="vintora-container flex flex-wrap items-center justify-between gap-2">
              <span>
                Detected region: <strong>{getCountryConfig(suggestedCountry).name}</strong>. Switch shopping market to {getCountryConfig(suggestedCountry).defaultCurrency}?
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCountryChange(suggestedCountry, true)}
                  className="px-3 py-1 rounded-[3px] bg-[#C9A46B] text-[#16120F] font-semibold"
                >
                  Switch to {suggestedCountry}
                </button>
                <button
                  type="button"
                  onClick={() => setSuggestedCountry(null)}
                  className="px-2 py-1 text-[#CBBFAE] hover:text-white"
                >
                  Keep {countryCode}
                </button>
              </div>
            </div>
          </motion.div>
        )}
        </AnimatePresence>

        {/* Main Content */}
        <main className="flex-1">
          <AnimatePresence mode="wait">
            <PageTransition pageKey={view === 'product' ? `product-${activeProductSlug}` : view}>
          {view === 'home' && (
            <LandingPageView
              categories={categories}
              products={products}
              brands={brands}
              loadingBrands={loadingBrands}
              videos={videos}
              loadingCatalog={loadingCatalog}
              catalogError={catalogError}
              countryCode={countryCode}
              currency={currency}
              fxRates={fxRates}
              wishlistIds={wishlistIds}
              isSignedIn={isSignedIn}
              searchQuery={searchQuery}
              onSearchChange={setSearchQuery}
              onSearchSubmit={() => navigate('marketplace')}
              onCountryChange={(code) => handleCountryChange(code, true)}
              onExploreMarketplace={(opts) => {
                if (opts?.category !== undefined) setSelectedCategory(opts.category);
                if (opts?.tier !== undefined) setSelectedTier(opts.tier);
                if (opts?.query !== undefined) setSearchQuery(opts.query);
                if (opts?.scope !== undefined) setOriginScope(opts.scope);
                navigate('marketplace');
              }}
              onOpenProduct={openProduct}
              onOpenProductBySlug={(slug) => {
                setActiveProductSlug(slug);
                setView('product');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onQuickAdd={(prod) => handleAddToCart(prod)}
              onToggleWishlist={handleToggleWishlist}
              onOpenFresh={() => navigate('fresh')}
              onOpenFood={() => navigate('food')}
              onOpenStories={() => navigate('stories')}
              onOpenShowroom={() => navigate('showroom')}
              onOpenSeller={() => navigate('sell')}
              onOpenConcierge={(starter) => {
                setAiInitialPrompt(starter ?? null);
                setAiOpen(true);
              }}
              onOpenAuth={(tab) =>
                openAuthPrompt(
                  tab === 'signup'
                    ? 'Create your VINTORA account to save wishlists and track orders.'
                    : 'Sign in to access your bag, saved items, and order history.',
                  tab,
                )
              }
            />
          )}

          {view === 'marketplace' && (
            <div className="bg-[#EFE9DF] min-h-[75vh]">
              {/* Rich Espresso Marketplace Banner */}
              <div className="vintora-ambient-espresso border-b border-[#C9A46B]/30">
                <div className="vintora-container py-10 lg:py-14 flex flex-col md:flex-row md:items-end justify-between gap-6">
                  <div className="space-y-2">
                    <p className="vintora-kicker-gold tabular-nums">
                      Showing {filteredProducts.length} of {products.length} curated listings
                    </p>
                    <h1 className="font-display text-4xl lg:text-5xl text-[#F7F3EC]">
                      Marketplace
                    </h1>
                    <p className="text-sm text-[#CBBFAE] max-w-xl">
                      Authentic manufactured goods from independent global ateliers. Filter by department, origin, budget, or live stock availability.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <CountryCurrencySelector
                      countryCode={countryCode}
                      currency={currency}
                      onCountryChange={(code) => handleCountryChange(code, true)}
                      onCurrencyChange={(code) => handleCurrencyChange(code)}
                      mode="both"
                      variant="footer-dark"
                    />
                    <button type="button" onClick={() => setAiOpen(true)} className="vintora-btn-gold py-2.5 text-xs">
                      <Compass className="w-3.5 h-3.5" />
                      Ask Concierge
                    </button>
                  </div>
                </div>
              </div>

              <section className="vintora-container py-8 lg:py-10 space-y-8">
                {/* Elevated Search & Filter Control Panel */}
                <div className="vintora-surface p-4 sm:p-5 flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[210px]">
                    <Search className="w-4 h-4 text-[#8A653A] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search title, brand, origin, atelier..."
                      className="vintora-input pl-10 py-2.5 text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={() => setMobileFilterOpen(true)}
                    className="lg:hidden inline-flex items-center gap-2 vintora-btn-secondary py-2.5 text-xs"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                  </button>

                  <div className="hidden lg:flex flex-wrap items-center gap-1 bg-[#EFE9DF] p-1 border border-[#DCD2C2] rounded-[4px]">
                    <button
                      type="button"
                      onClick={() => setSelectedCategory('all')}
                      className={`px-3 py-1.5 text-xs font-medium rounded-[3px] whitespace-nowrap transition-colors ${
                        selectedCategory === 'all'
                          ? 'bg-[#16120F] text-[#DFC08A]'
                          : 'text-[#4E433A] hover:text-[#16120F]'
                      }`}
                    >
                      All
                    </button>
                    {categories.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => setSelectedCategory(c.slug)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-[3px] whitespace-nowrap transition-colors ${
                          selectedCategory === c.slug
                            ? 'bg-[#16120F] text-[#DFC08A]'
                            : 'text-[#4E433A] hover:text-[#16120F]'
                        }`}
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>

                  <label className="hidden lg:inline-flex items-center gap-1.5 text-xs text-[#4E433A]">
                    <input
                      type="number"
                      placeholder="Max USD"
                      value={maxPrice}
                      onChange={(e) => setMaxPrice(e.target.value)}
                      className="vintora-input w-24 py-2 text-xs tabular-nums"
                    />
                  </label>

                  <label className="hidden lg:inline-flex items-center gap-1.5 text-xs text-[#4E433A] whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={onlyInStock}
                      onChange={(e) => setOnlyInStock(e.target.checked)}
                      className="accent-[#4A1F24]"
                    />
                    In stock
                  </label>

                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className="vintora-input w-auto py-2 text-xs"
                    aria-label="Sort listings"
                  >
                    <option value="featured">Sort: Featured</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                  </select>

                  {activeFilterCount > 0 && (
                    <button
                      type="button"
                      onClick={clearFilters}
                      className="text-xs font-semibold text-[#4A1F24] hover:underline underline-offset-4 px-1"
                    >
                      Clear ({activeFilterCount})
                    </button>
                  )}

                  {/* Tier & Origin Scope Row */}
                  <div className="w-full pt-3 mt-1 border-t border-[#E6DDD0] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-[11px] uppercase tracking-[0.14em] text-[#706256] mr-1">
                        Tier:
                      </span>
                      {(
                        [
                          { id: 'all', label: 'All Tiers' },
                          { id: 'affordable', label: 'Affordable & Local' },
                          { id: 'premium', label: 'Premium' },
                          { id: 'elite', label: 'VINTORA ELITE' },
                        ] as const
                      ).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => setSelectedTier(t.id)}
                          className={`px-2.5 py-1 rounded-[3px] border transition-colors ${
                            selectedTier === t.id
                              ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F]'
                              : 'bg-[#FCFBF8] text-[#4E433A] border-[#DCD2C2]'
                          }`}
                        >
                          {renderVintoraText(t.label)}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      {(
                        [
                          { id: 'all', label: 'All Origins' },
                          { id: 'local', label: `Local (${countryCode})` },
                          { id: 'international', label: 'Cross-Border' },
                        ] as const
                      ).map((sc) => (
                        <button
                          key={sc.id}
                          type="button"
                          onClick={() => setOriginScope(sc.id)}
                          className={`px-2.5 py-1 rounded-[3px] border transition-colors ${
                            originScope === sc.id
                              ? 'bg-[#3F5340] text-[#F7F3EC] border-[#3F5340]'
                              : 'bg-[#FCFBF8] text-[#4E433A] border-[#DCD2C2]'
                          }`}
                        >
                          {sc.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-[6px] border border-[#D8CCB8] bg-[#FBF8F2] px-4 py-3 text-xs text-[#5C4C40] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    <strong>{activeCountryCfg.name} Shipping & Customs:</strong>{' '}
                    {activeCountryCfg.crossBorderDutyNote}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('fresh')}
                    className="font-semibold text-[#3A4F3B] hover:underline whitespace-nowrap"
                  >
                    Explore Fresh Groceries →
                  </button>
                </div>

                {/* Mobile Filter Drawer */}
                {mobileFilterOpen && (
                  <div className="fixed inset-0 z-50 flex justify-end lg:hidden" role="dialog" aria-modal="true">
                    <div className="fixed inset-0 bg-[#100D0B]/60" onClick={() => setMobileFilterOpen(false)} />
                    <div className="relative z-10 w-full max-w-xs bg-[#F7F3EC] h-full flex flex-col border-l border-[#3D3027]">
                      <div className="flex items-center justify-between px-5 py-4 bg-[#16120F] text-[#F7F3EC]">
                        <span className="font-display text-lg">Filter Catalog</span>
                        <button type="button" onClick={() => setMobileFilterOpen(false)}>
                          <X className="w-5 h-5" />
                        </button>
                      </div>
                      <div className="flex-1 overflow-y-auto p-5 space-y-6">
                        <div className="space-y-2">
                          <p className="vintora-label">Category</p>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedCategory('all')}
                              className={`px-3 py-1.5 text-xs rounded-[3px] border ${
                                selectedCategory === 'all'
                                  ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F]'
                                  : 'bg-white text-[#4E433A] border-[#DCD2C2]'
                              }`}
                            >
                              All
                            </button>
                            {categories.map((c) => (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => setSelectedCategory(c.slug)}
                                className={`px-3 py-1.5 text-xs rounded-[3px] border ${
                                  selectedCategory === c.slug
                                    ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F]'
                                    : 'bg-white text-[#4E433A] border-[#DCD2C2]'
                                }`}
                              >
                                {c.name}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="vintora-label">Maximum Price (USD)</label>
                          <input
                            type="number"
                            value={maxPrice}
                            onChange={(e) => setMaxPrice(e.target.value)}
                            placeholder="e.g. 1200"
                            className="vintora-input tabular-nums"
                          />
                        </div>

                        <label className="inline-flex items-center gap-2 text-sm text-[#1D1713]">
                          <input
                            type="checkbox"
                            checked={onlyInStock}
                            onChange={(e) => setOnlyInStock(e.target.checked)}
                            className="accent-[#4A1F24]"
                          />
                          Show in-stock pieces only
                        </label>
                      </div>
                      <div className="p-4 border-t border-[#DCD2C2] flex gap-2 bg-[#FCFBF8]">
                        <button type="button" onClick={clearFilters} className="vintora-btn-secondary flex-1">
                          Reset
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileFilterOpen(false)}
                          className="vintora-btn-gold flex-1"
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {filteredProducts.length === 0 ? (
                  <div className="vintora-surface py-20 px-6 text-center">
                    <p className="font-display text-2xl text-[#16120F]">No matching items</p>
                    <p className="text-xs text-[#706256] mt-2">
                      Try clearing your search or broadening the category filter.
                    </p>
                    <button type="button" onClick={clearFilters} className="vintora-btn-primary mt-5">
                      Reset Filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7 lg:gap-8">
                    {filteredProducts.map((p) => (
                      <ProductCard
                        key={p.id}
                        product={p}
                        currency={currency}
                        isSaved={wishlistIds.includes(p.id)}
                        onSelect={openProduct}
                        onQuickAdd={(prod) => handleAddToCart(prod)}
                        onToggleWishlist={handleToggleWishlist}
                      />
                    ))}
                  </div>
                )}

                <div className="pt-8 border-t border-[#D8CCB8]">
                  <BrandTiersSection
                    countryCode={countryCode}
                    brands={brands}
                    loading={loadingBrands}
                    activeTier={selectedTier}
                    onSelectTier={(tier) => setSelectedTier(tier)}
                    onSelectBrand={(brandName) => setSearchQuery(brandName)}
                  />
                </div>
              </section>
            </div>
          )}

          {view === 'fresh' && (
            <div className="bg-[#EFE9DF] dark:bg-[#14110E] min-h-[75vh]">
              <FreshView
                countryCode={countryCode}
                currency={currency}
                rateFromUsd={fxRates[currency] ?? 1}
                isSignedIn={isSignedIn}
                onRequireAuth={(msg) => openAuthPrompt(msg, 'welcome')}
                onBack={() => navigate('marketplace')}
                onOpenSettings={() => navigate('settings')}
              />
            </div>
          )}

          {view === 'food' && (
            <div className="bg-[#EFE9DF] dark:bg-[#14110E] min-h-[75vh]">
              <FoodView
                countryCode={countryCode}
                currency={currency}
                rateFromUsd={fxRates[currency] ?? 1}
                isSignedIn={isSignedIn}
                onRequireAuth={(msg) => openAuthPrompt(msg, 'welcome')}
                onBack={() => navigate('marketplace')}
                onOpenSettings={() => navigate('settings')}
              />
            </div>
          )}

          {view === 'product' && activeProductSlug && (
            <ProductDetailView
              slug={activeProductSlug}
              allProducts={products}
              currency={currency}
              isSignedIn={isSignedIn}
              wishlistIds={wishlistIds}
              onBack={() => navigate('marketplace')}
              onGoHome={() => navigate('home')}
              onSelectProduct={openProduct}
              onAddToCart={handleAddToCart}
              onToggleWishlist={handleToggleWishlist}
              onSubmitReview={handleSubmitReview}
              onRequireAuth={(msg) => openAuthPrompt(msg, 'welcome')}
            />
          )}

          {view === 'showroom' && (
            <ShowroomView
              products={products}
              currency={currency}
              onSelectProduct={openProduct}
              onQuickAdd={(prod) => handleAddToCart(prod)}
            />
          )}

          {view === 'stories' && (
            <StoriesView
              videos={videos}
              products={products}
              currency={currency}
              onLike={handleLikeVideo}
              onSelectProduct={openProduct}
              onQuickAdd={(prod) => handleAddToCart(prod)}
            />
          )}

          {view === 'sell' && (
            <SellerStudioView
              isSignedIn={isSignedIn}
              categories={categories}
              currency={currency}
              onRequireAuth={(msg) => openAuthPrompt(msg, 'welcome')}
              onCatalogChanged={fetchCatalog}
            />
          )}

          {view === 'account' && (
            <AccountAdminView
              user={profile}
              orders={orders}
              currency={currency}
              fxRates={fxRates}
              onCurrencyChange={handleCurrencyChange}
              onOpenSettings={() => navigate('settings')}
              onOrdersChanged={() => {
                if (isSignedIn) mergeGuestCartAndSync();
              }}
              onRequireAuth={(msg) => openAuthPrompt(msg, 'welcome', { type: 'account' })}
              onSignOut={handleSignOut}
            />
          )}

          {view === 'settings' && (
            <SettingsView
              user={profile}
              categories={categories}
              orders={orders}
              countryCode={countryCode}
              currency={currency}
              language={language}
              fxRates={fxRates}
              themeMode={themeMode}
              onCountryChange={handleCountryChange}
              onCurrencyChange={handleCurrencyChange}
              onLanguageChange={handleLanguageChange}
              onThemeChange={handleThemeChange}
              onProfileUpdated={(next) => setProfile(next)}
              onRequireAuth={(msg) => openAuthPrompt(msg, 'welcome', { type: 'settings' })}
              onBackToMarketplace={() => navigate('marketplace')}
            />
          )}

          {view === 'cart' && (
            <CartPageView
              items={activeCart}
              currency={currency}
              countryCode={countryCode}
              fxRates={fxRates}
              isSignedIn={isSignedIn}
              appliedPromo={appliedPromo}
              onApplyPromo={setAppliedPromo}
              onUpdateQty={handleUpdateCartQty}
              onRemove={handleRemoveCartItem}
              onCartSynced={setCart}
              onContinueShopping={() => navigate('marketplace')}
              onProceedToCheckout={() => {
                if (!isSignedIn) {
                  openAuthPrompt(
                    'Sign in or create an account to complete checkout. Your guest bag will be preserved.',
                    'signin',
                    { type: 'checkout' },
                  );
                } else {
                  navigate('checkout');
                }
              }}
              onRequireAuth={(msg) => openAuthPrompt(msg, 'signin', { type: 'checkout' })}
            />
          )}

          {view === 'checkout' && (
            <CheckoutView
              user={profile}
              items={activeCart}
              currency={currency}
              countryCode={countryCode}
              fxRates={fxRates}
              appliedPromo={appliedPromo}
              onCountryChange={handleCountryChange}
              onOrderCompleted={async () => {
                setCart([]);
                setAppliedPromo(null);
                await Promise.all([mergeGuestCartAndSync(), fetchCatalog()]);
              }}
              onBackToCart={() => navigate('cart')}
              onViewOrders={() => navigate('account')}
              onRequireAuth={(msg) => openAuthPrompt(msg, 'signin', { type: 'checkout' })}
            />
          )}
            </PageTransition>
          </AnimatePresence>
        </main>

        {/* Newsletter & Multi-Column Brand Footer */}
        <NewsletterFooter
          ui={ui}
          countryCode={countryCode}
          isSignedIn={isSignedIn}
          onCountryChange={(code) => handleCountryChange(code, true)}
          onNavigate={navigate}
          onOpenConcierge={() => {
            setAiInitialPrompt(null);
            setAiOpen(true);
          }}
          onOpenAuth={(tab) =>
            openAuthPrompt(
              tab === 'signup'
                ? 'Create your VINTORA account to save wishlists and track orders.'
                : 'Sign in to access your bag, saved items, and order history.',
              tab,
            )
          }
          onOpenWelcome={openWelcomeScreen}
        />

        {/* Dedicated Mobile Bottom Thumb Navigation (<= 60px) */}
        <nav
          aria-label="Mobile quick navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 h-[58px] bg-[#16120F]/97 backdrop-blur-md border-t border-[#C9A46B]/30 grid grid-cols-5"
        >
          {[
            { id: 'home' as const, label: 'Home', icon: Home },
            { id: 'marketplace' as const, label: 'Shop', icon: LayoutGrid },
            { id: 'stories' as const, label: 'Stories', icon: Play },
          ].map((item) => {
            const Icon = item.icon;
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
                  active ? 'text-[#DFC08A]' : 'text-[#B5A796]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mobileNavIndicator"
                    transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                    className="absolute top-0 inset-x-3 h-[2px] rounded-b-full bg-gradient-to-r from-[#B8904C] via-[#F0D9AA] to-[#B8904C]"
                  />
                )}
                <Icon className="w-4 h-4 stroke-[1.8]" />
                <span>{item.label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => {
              setCheckoutImmediately(false);
              setCartOpen(true);
            }}
            className="relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-[#B5A796] active:scale-95 transition-transform"
          >
            <div className="relative">
              <ShoppingBag className="w-4 h-4 stroke-[1.8]" />
              {bagCount > 0 && (
                <motion.span
                  key={bagCount}
                  initial={{ scale: 0.65 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                  className="absolute -top-1.5 -right-2 min-w-[15px] h-[15px] px-0.5 rounded-full bg-[#C9A46B] text-[#16120F] text-[9px] font-bold flex items-center justify-center tabular-nums"
                >
                  {bagCount}
                </motion.span>
              )}
            </div>
            <span>Bag</span>
          </button>

          <button
            type="button"
            onClick={() =>
              isSignedIn
                ? navigate('account')
                : openAuthPrompt('Sign in or create an account to manage orders and wishlists.', 'welcome', {
                    type: 'account',
                  })
            }
            className={`relative flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors ${
              view === 'account' ? 'text-[#DFC08A]' : 'text-[#B5A796]'
            }`}
          >
            {view === 'account' && (
              <motion.span
                layoutId="mobileNavIndicator"
                transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                className="absolute top-0 inset-x-3 h-[2px] rounded-b-full bg-gradient-to-r from-[#B8904C] via-[#F0D9AA] to-[#B8904C]"
              />
            )}
            {isSignedIn ? <Heart className="w-4 h-4 stroke-[1.8]" /> : <UserIcon className="w-4 h-4 stroke-[1.8]" />}
            <span>{isSignedIn ? 'Account' : 'Sign In'}</span>
          </button>
        </nav>

        {/* Drawers & Modals */}
        <CartDrawer
          open={cartOpen}
          startInCheckout={checkoutImmediately}
          items={activeCart}
          currency={currency}
          fxRates={fxRates}
          isSignedIn={isSignedIn}
          onClose={() => {
            setCartOpen(false);
            setCheckoutImmediately(false);
          }}
          onRequireAuth={(msg) => openAuthPrompt(msg, 'signin', { type: 'checkout' })}
          onUpdateQty={handleUpdateCartQty}
          onRemove={handleRemoveCartItem}
          onPlaceOrder={handlePlaceOrder}
          onViewOrders={() => navigate('account')}
          onViewFullCart={() => navigate('cart')}
          onGoToCheckout={() => navigate('checkout')}
        />

        <AiConciergeDrawer
          open={aiOpen}
          initialPrompt={aiInitialPrompt}
          currency={currency}
          countryCode={countryCode}
          language={language}
          fxRates={fxRates}
          cartItems={activeCart}
          isSignedIn={isSignedIn}
          onClose={() => {
            setAiOpen(false);
            setAiInitialPrompt(null);
          }}
          onSelectProduct={openProduct}
          onQuickAdd={(prod) => handleAddToCart(prod)}
        />

        {authModalOpen && (
          <AuthEntryScreen
            mode="modal"
            initialTab={authModalTab}
            initialToken={authModalToken}
            contextMessage={authModalMessage}
            guestBagCount={guestCart.reduce((s, it) => s + it.quantity, 0)}
            countryCode={countryCode}
            languageCode={language}
            googleOAuthConfigured={googleOAuthConfigured}
            onCountryChange={(code) => handleCountryChange(code, true)}
            onAuthenticated={handleAuthenticated}
            onContinueAsGuest={() => {
              setAuthModalOpen(false);
              setAuthModalToken(null);
              setPendingAction(null);
            }}
            onClose={() => {
              setAuthModalOpen(false);
              setAuthModalToken(null);
              setPendingAction(null);
            }}
          />
        )}

        <AnimatePresence>
        {toast && (
          <motion.div
            key={toast}
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.28, ease: VINTORA_EASE }}
            className="fixed bottom-16 md:bottom-5 right-5 z-50 px-4 py-2.5 bg-[#16120F]/96 backdrop-blur-md text-[#F7F3EC] text-xs rounded-[6px] border border-[#C9A46B]/55 shadow-[0_14px_34px_rgba(0,0,0,0.42)] flex items-center gap-2"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-[#DFC08A] shrink-0" aria-hidden="true" />
            <span>{renderVintoraText(toast)}</span>
          </motion.div>
        )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
