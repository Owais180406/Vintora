import { useEffect, useState } from 'react';
import {
  Store,
  Camera,
  Plus,
  AlertCircle,
  LayoutDashboard,
  Package,
  ShoppingCart,
  Search,
  Sparkles,
  Truck,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { formatMoney, formatOrderStatus } from '../lib/currency.ts';
import { VintoraLogo, VintoraWordmark } from './VintoraLogo.tsx';
import { SellerCodSettingsPanel } from './SellerCodSettingsPanel.tsx';
import type { CategoryView, CurrencyCode, SellerProfile } from '../types.ts';

interface SellerStudioViewProps {
  isSignedIn: boolean;
  categories: CategoryView[];
  currency: CurrencyCode;
  onRequireAuth: (message: string) => void;
  onCatalogChanged: () => void;
}

interface SellerProductRow {
  id: number;
  title: string;
  brand: string;
  priceCents: number;
  stock: number;
  status: string;
  modelType: string;
  model3dEnabled: boolean;
}

interface SellerOrderItemRow {
  id: number;
  orderNumber: string;
  orderStatus: string;
  productTitle: string;
  variantLabel: string;
  unitPriceCents: number;
  quantity: number;
  shippingCountry: string;
  createdAt: string;
}

export function SellerStudioView({
  isSignedIn,
  categories,
  currency,
  onRequireAuth,
  onCatalogChanged,
}: SellerStudioViewProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seller, setSeller] = useState<SellerProfile | null>(null);
  const [products, setProducts] = useState<SellerProductRow[]>([]);
  const [orders, setOrders] = useState<SellerOrderItemRow[]>([]);
  const [stats, setStats] = useState({
    revenueCents: 0,
    orderCount: 0,
    activeListings: 0,
    lowStockCount: 0,
  });

  const [storeName, setStoreName] = useState('');
  const [storeDesc, setStoreDesc] = useState('');
  const [country, setCountry] = useState('Pakistan');
  const [city, setCity] = useState('');

  const [tab, setTab] = useState<'overview' | 'inventory' | 'orders' | 'cod' | 'publish' | 'studio'>('overview');
  const [invSearch, setInvSearch] = useState('');

  const [title, setTitle] = useState('');
  const [brand, setBrand] = useState('');
  const [categoryId, setCategoryId] = useState<number>(categories[0]?.id ?? 1);
  const [description, setDescription] = useState('');
  const [priceUsd, setPriceUsd] = useState('450');
  const [stock, setStock] = useState('12');
  const [originCountry, setOriginCountry] = useState('Pakistan');
  const [modelType, setModelType] = useState<
    'chronograph' | 'headphones' | 'chair' | 'espresso' | 'weekender' | 'none'
  >('none');
  const [model3dEnabled, setModel3dEnabled] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [aiBrief, setAiBrief] = useState('');
  const [aiDraft, setAiDraft] = useState<{
    suggestedTitle?: string;
    suggestedDescription?: string;
    seoKeywords?: string[];
  } | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadDashboard = async () => {
    if (!isSignedIn) return;
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/seller/dashboard');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load seller dashboard.');
      setSeller(data.seller);
      setProducts(data.products ?? []);
      setOrders(data.orderItems ?? []);
      setStats(
        data.stats ?? { revenueCents: 0, orderCount: 0, activeListings: 0, lowStockCount: 0 },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load seller studio.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [isSignedIn]);

  if (!isSignedIn) {
    return (
      <div className="vintora-ambient-olive text-[#F7F3EC] py-24 px-6">
        <section className="max-w-[680px] mx-auto text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-full border border-[#C9A46B]/45 bg-[#16120F]/45 flex items-center justify-center">
            <Store className="w-7 h-7 text-[#DFC08A] stroke-[1.5]" />
          </div>
          <div className="flex justify-center">
            <VintoraLogo tone="gold" size="md" />
          </div>
          <p className="vintora-kicker-gold">Independent Atelier Portal</p>
          <h1 className="font-display text-4xl sm:text-5xl text-[#F7F3EC] flex flex-wrap items-baseline justify-center gap-x-2">
            <span>Sell on</span>
            <VintoraLogo tone="gold" size="lg" className="translate-y-[0.06em]" />
          </h1>
          <p className="text-sm text-[#D6D4C8] leading-relaxed max-w-lg mx-auto">
            Launch your independent storefront, manage live inventory and customer orders, and showcase authentic craftsmanship to buyers worldwide.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() =>
                onRequireAuth('Sign in or create an account to open your Vintora seller storefront.')
              }
              className="vintora-btn-gold px-7 py-3"
            >
              Sign In to Open Storefront
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (loading && !seller) {
    return (
      <div className="bg-[#EFE9DF] py-16">
        <div className="vintora-container space-y-5">
          <div className="h-12 w-64 rounded-[6px] vintora-skeleton" />
          <div className="h-72 rounded-[8px] vintora-skeleton" />
        </div>
      </div>
    );
  }

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await authFetch('/api/seller/register', {
        method: 'POST',
        body: JSON.stringify({ storeName, description: storeDesc, country, city }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed.');
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register store.');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage(null);
    setError(null);
    try {
      const res = await authFetch('/api/seller/products', {
        method: 'POST',
        body: JSON.stringify({
          title,
          brand,
          categoryId: Number(categoryId),
          description,
          priceUsd: Number(priceUsd),
          stock: Number(stock),
          originCountry,
          modelType,
          model3dEnabled: model3dEnabled && modelType !== 'none',
          shipsInternationally: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to publish listing.');
      setTitle('');
      setBrand('');
      setDescription('');
      setMessage('Product published to the live marketplace catalog.');
      await loadDashboard();
      onCatalogChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to publish listing.');
    }
  };

  const handleStockBump = async (prod: SellerProductRow, delta: number) => {
    const nextStock = Math.max(0, prod.stock + delta);
    const res = await authFetch(`/api/seller/products/${prod.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ stock: nextStock }),
    });
    if (res.ok) {
      await loadDashboard();
      onCatalogChanged();
    }
  };

  const handleSellerAiDraft = async () => {
    if (aiBrief.trim().length < 4) {
      setError('Enter a short factual brief (4+ characters) for the Seller AI Assistant.');
      return;
    }
    setError(null);
    setAiLoading(true);
    try {
      const catName = categories.find((c) => c.id === categoryId)?.name ?? 'General';
      const res = await authFetch('/api/ai/seller-assist', {
        method: 'POST',
        body: JSON.stringify({
          mode: 'listing_copy',
          brief: aiBrief.trim(),
          category: catName,
          originCountry,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not generate suggestions.');
      setAiDraft(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Seller AI unavailable right now.');
    } finally {
      setAiLoading(false);
    }
  };

  if (!seller) {
    return (
      <div className="bg-[#EFE9DF] py-14 px-5">
        <section className="max-w-[680px] mx-auto">
          <p className="vintora-kicker">Seller Onboarding</p>
          <h1 className="mt-1.5 font-display text-3xl text-[#16120F]">Register Your Storefront</h1>
          <p className="mt-2 text-sm text-[#4E433A]">
            Submit your workshop details to access inventory, order fulfillment, and analytics.
          </p>

          {error && (
            <div className="mt-5 flex items-start gap-2 p-3 border border-[#8E2D24]/35 bg-[#F9EFEE] rounded-[4px] text-xs text-[#8E2D24]">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleRegister} className="mt-6 vintora-surface p-6 sm:p-8 space-y-4">
            <div>
              <label className="vintora-label">Store / Atelier Name</label>
              <input
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                className="vintora-input"
                placeholder="e.g., Atelier Lahore"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="vintora-label">Country</label>
                <input
                  required
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  className="vintora-input"
                />
              </div>
              <div>
                <label className="vintora-label">City</label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="vintora-input"
                />
              </div>
            </div>
            <div>
              <label className="vintora-label">Brand Story & Craftsmanship</label>
              <textarea
                required
                minLength={10}
                rows={4}
                value={storeDesc}
                onChange={(e) => setStoreDesc(e.target.value)}
                className="vintora-input"
                placeholder="Describe what you make, sourcing standards, and lead times..."
              />
            </div>
            <button type="submit" className="vintora-btn-primary w-full py-3">
              Submit Storefront Application
            </button>
          </form>
        </section>
      </div>
    );
  }

  const navItems = [
    { id: 'overview' as const, label: 'Overview', icon: LayoutDashboard },
    { id: 'inventory' as const, label: 'Inventory', icon: Package },
    { id: 'orders' as const, label: 'Orders', icon: ShoppingCart },
    { id: 'cod' as const, label: 'COD & Delivery', icon: Truck },
    { id: 'publish' as const, label: 'Publish Product', icon: Plus },
    { id: 'studio' as const, label: 'Photography Standards', icon: Camera },
  ];

  const filteredInv = products.filter((p) =>
    invSearch.trim() ? p.title.toLowerCase().includes(invSearch.toLowerCase()) : true,
  );
  const maxStock = Math.max(10, ...products.map((p) => p.stock));

  return (
    <div className="bg-[#EFE9DF] min-h-[75vh]">
      <div className="vintora-ambient-olive border-b border-[#C9A46B]/25">
        <div className="vintora-container py-10 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="vintora-kicker-gold capitalize">
              Seller Workspace · {seller.country} · {seller.status}
            </p>
            <h1 className="mt-1.5 font-display text-3xl sm:text-4xl text-[#F7F3EC]">
              {seller.storeName}
            </h1>
          </div>
          <button
            type="button"
            onClick={() => setTab('publish')}
            className="vintora-btn-gold self-start md:self-auto"
          >
            <Plus className="w-4 h-4" />
            New Listing
          </button>
        </div>
      </div>

      <section className="vintora-container py-10 lg:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <aside className="lg:col-span-3 flex lg:flex-col gap-1.5 overflow-x-auto pb-2 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2.5 px-4 py-2.5 text-sm font-medium rounded-[4px] whitespace-nowrap shrink-0 transition-colors text-left ${
                    active
                      ? 'bg-[#16120F] text-[#DFC08A] shadow-sm'
                      : 'text-[#4E433A] bg-[#FCFBF8]/60 hover:bg-[#FCFBF8] hover:text-[#16120F] border border-transparent hover:border-[#DCD2C2]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </aside>

          <div className="lg:col-span-9 space-y-6">
            {error && (
              <div className="p-3.5 border border-[#8E2D24]/35 bg-[#F9EFEE] rounded-[4px] text-xs text-[#8E2D24]">
                {error}
              </div>
            )}
            {message && (
              <div className="p-3.5 border border-[#2C5E44]/35 bg-[#EDF5F0] rounded-[4px] text-xs text-[#2C5E44]">
                {message}
              </div>
            )}

            {tab === 'overview' && (
              <div className="space-y-8">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  {[
                    { label: 'Gross Revenue', value: formatMoney(stats.revenueCents, currency) },
                    { label: 'Order Items', value: String(stats.orderCount) },
                    { label: 'Active Listings', value: String(stats.activeListings) },
                    { label: 'Low Stock Alerts', value: String(stats.lowStockCount) },
                  ].map((kpi) => (
                    <div key={kpi.label} className="vintora-surface p-5">
                      <p className="text-xs text-[#706256]">{kpi.label}</p>
                      <p className="mt-2 font-display text-2xl text-[#16120F] tabular-nums">
                        {kpi.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="vintora-surface p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-xl text-[#16120F]">Stock Health</h2>
                    <span className="text-xs text-[#706256]">Live inventory units</span>
                  </div>
                  {products.length === 0 ? (
                    <p className="text-sm text-[#706256] py-6">
                      Publish your first product to monitor stock distribution.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {products.slice(0, 6).map((p) => (
                        <div key={p.id} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-[#16120F] truncate pr-4">
                              {p.title}
                            </span>
                            <span
                              className={`tabular-nums shrink-0 ${
                                p.stock <= 5 ? 'text-[#8E2D24] font-semibold' : 'text-[#706256]'
                              }`}
                            >
                              {p.stock} units
                            </span>
                          </div>
                          <div className="h-2 w-full bg-[#EDE4D4] rounded-full overflow-hidden">
                            <div
                              className={`h-full transition-all ${
                                p.stock <= 5 ? 'bg-[#8E2D24]' : 'bg-[#8A653A]'
                              }`}
                              style={{ width: `${Math.max(3, (p.stock / maxStock) * 100)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'inventory' && (
              <div className="vintora-surface overflow-hidden">
                <div className="p-4 border-b border-[#DCD2C2] flex flex-wrap items-center justify-between gap-3">
                  <h2 className="font-display text-xl text-[#16120F]">Inventory Management</h2>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-[#706256] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      value={invSearch}
                      onChange={(e) => setInvSearch(e.target.value)}
                      placeholder="Filter listings..."
                      className="vintora-input pl-8 py-1.5 text-xs"
                    />
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EDE4D4] text-[#4E433A] border-b border-[#DCD2C2]">
                      <tr>
                        <th className="py-3 px-4 font-semibold">Product</th>
                        <th className="py-3 px-4 font-semibold">Price (USD)</th>
                        <th className="py-3 px-4 font-semibold">Stock</th>
                        <th className="py-3 px-4 font-semibold">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6DDD0]">
                      {filteredInv.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-10 text-center text-[#706256]">
                            No listings match your filter.
                          </td>
                        </tr>
                      ) : (
                        filteredInv.map((p) => (
                          <tr key={p.id} className="hover:bg-[#F7F3EC]">
                            <td className="py-3.5 px-4 font-medium text-[#16120F]">{p.title}</td>
                            <td className="py-3.5 px-4 tabular-nums">
                              ${(p.priceCents / 100).toFixed(2)}
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="inline-flex items-center gap-2 tabular-nums">
                                <button
                                  type="button"
                                  onClick={() => handleStockBump(p, -1)}
                                  className="w-6 h-6 border border-[#DCD2C2] rounded-[2px] hover:bg-[#EDE4D4]"
                                  aria-label="Decrease stock"
                                >
                                  −
                                </button>
                                <span className="min-w-[24px] text-center">{p.stock}</span>
                                <button
                                  type="button"
                                  onClick={() => handleStockBump(p, 1)}
                                  className="w-6 h-6 border border-[#DCD2C2] rounded-[2px] hover:bg-[#EDE4D4]"
                                  aria-label="Increase stock"
                                >
                                  +
                                </button>
                              </div>
                            </td>
                            <td className="py-3.5 px-4 capitalize text-[#4E433A]">{p.status}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {tab === 'orders' && (
              <div className="vintora-surface overflow-hidden">
                <div className="p-4 border-b border-[#DCD2C2]">
                  <h2 className="font-display text-xl text-[#16120F]">Order Fulfillment</h2>
                </div>
                {orders.length === 0 ? (
                  <p className="p-10 text-center text-sm text-[#706256]">
                    No customer orders received yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[#E6DDD0]">
                    {orders.map((ord) => (
                      <div
                        key={ord.id}
                        className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-1">
                          <p className="font-mono-tabular font-semibold text-[#16120F]">
                            {ord.orderNumber}
                          </p>
                          <p className="text-[#4E433A]">
                            {ord.productTitle} ({ord.variantLabel}) × {ord.quantity} ·{' '}
                            {ord.shippingCountry}
                          </p>
                        </div>
                        <div className="sm:text-right space-y-1">
                          <p className="font-semibold text-[#16120F] tabular-nums">
                            ${((ord.unitPriceCents * ord.quantity) / 100).toFixed(2)} USD
                          </p>
                          <p className="text-[#8A653A] font-semibold">
                            {formatOrderStatus(ord.orderStatus)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'publish' && (
              <div className="space-y-6">
                <div className="vintora-surface p-6 space-y-4 bg-[#232B24] text-[#F7F3EC] border-[#C9A46B]/35">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#DFC08A]" />
                    <h3 className="font-display text-lg text-[#F7F3EC]">AI Seller Assistant</h3>
                  </div>
                  <p className="text-xs text-[#C7C9BE]">
                    Provide factual material, craft, and dimension notes. The assistant drafts accurate listing copy and SEO terms for you to review before applying.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <input
                      value={aiBrief}
                      onChange={(e) => setAiBrief(e.target.value)}
                      placeholder="e.g., Hand-stitched full-grain saddle leather tote, solid brass clasps, Lahore workshop..."
                      className="vintora-input-dark flex-1 text-xs"
                    />
                    <button
                      type="button"
                      disabled={aiLoading}
                      onClick={handleSellerAiDraft}
                      className="vintora-btn-gold py-2 px-4 text-xs"
                    >
                      {aiLoading ? 'Drafting...' : 'Draft Copy'}
                    </button>
                  </div>
                  {aiDraft && (
                    <div className="p-4 rounded-[4px] bg-[#16120F]/70 border border-[#C9A46B]/30 space-y-2 text-xs">
                      <p className="font-semibold text-[#DFC08A]">{aiDraft.suggestedTitle}</p>
                      <p className="text-[#E9DFD0] leading-relaxed">{aiDraft.suggestedDescription}</p>
                      {aiDraft.seoKeywords && aiDraft.seoKeywords.length > 0 && (
                        <p className="text-[#A89A8A]">
                          Keywords: {aiDraft.seoKeywords.join(', ')}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          if (aiDraft.suggestedTitle) setTitle(aiDraft.suggestedTitle);
                          if (aiDraft.suggestedDescription) setDescription(aiDraft.suggestedDescription);
                          setMessage('Draft applied — review all facts before publishing.');
                        }}
                        className="mt-1 px-3 py-1.5 rounded-[3px] border border-[#C9A46B]/55 text-[#DFC08A] hover:bg-[#C9A46B]/15"
                      >
                        Apply to Draft Form
                      </button>
                    </div>
                  )}
                </div>

                <form onSubmit={handleCreateProduct} className="vintora-surface p-6 sm:p-8 space-y-5">
                  <h2 className="font-display text-2xl text-[#16120F]">Publish New Listing</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="vintora-label">Product Title</label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className="vintora-input"
                    />
                  </div>
                  <div>
                    <label className="vintora-label">Brand</label>
                    <input
                      required
                      value={brand}
                      onChange={(e) => setBrand(e.target.value)}
                      className="vintora-input"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="vintora-label">Category</label>
                    <select
                      value={categoryId}
                      onChange={(e) => setCategoryId(Number(e.target.value))}
                      className="vintora-input"
                    >
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="vintora-label">Price (USD)</label>
                    <input
                      required
                      type="number"
                      step="0.01"
                      min="1"
                      value={priceUsd}
                      onChange={(e) => setPriceUsd(e.target.value)}
                      className="vintora-input tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="vintora-label">Stock Quantity</label>
                    <input
                      required
                      type="number"
                      min="0"
                      value={stock}
                      onChange={(e) => setStock(e.target.value)}
                      className="vintora-input tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="vintora-label">Origin Country</label>
                  <input
                    required
                    value={originCountry}
                    onChange={(e) => setOriginCountry(e.target.value)}
                    className="vintora-input"
                  />
                </div>

                <div>
                  <label className="vintora-label">Product Description</label>
                  <textarea
                    required
                    minLength={10}
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="vintora-input"
                    placeholder="Provide factual material details, dimensions, and care guidance..."
                  />
                </div>

                  <button type="submit" className="vintora-btn-primary px-6 py-3">
                    <Plus className="w-4 h-4" />
                    Publish to Catalog
                  </button>
                </form>
              </div>
            )}

            {tab === 'cod' && <SellerCodSettingsPanel />}

            {tab === 'studio' && (
              <div className="vintora-surface p-6 sm:p-8 space-y-6">
                <div>
                  <p className="vintora-kicker">Merchant Listing Standards</p>
                  <h2 className="mt-1 font-display text-2xl text-[#16120F]">
                    Verified Photography Studio
                  </h2>
                  <p className="text-sm text-[#5B4F44] mt-1.5 max-w-2xl leading-relaxed">
                    <VintoraWordmark /> showcases real product photography first so customers can judge exact color, grain, stitching, and finish before purchasing.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5 border-t border-[#E6DDD0] pt-5">
                  <div className="space-y-1.5">
                    <p className="font-display text-lg text-[#16120F]">Natural Daylight</p>
                    <p className="text-xs text-[#64574B] leading-relaxed">
                      Capture primary images in diffused daylight against neutral espresso, champagne, or travertine surfaces at 4:3 framing.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-display text-lg text-[#16120F]">True Texture</p>
                    <p className="text-xs text-[#64574B] leading-relaxed">
                      Provide high-resolution originals (1600px+ wide) so buyers can inspect leather grain, weave, and metalwork via the gallery loupe.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-display text-lg text-[#16120F]">Honest Representation</p>
                    <p className="text-xs text-[#64574B] leading-relaxed">
                      Do not submit synthetic 3D renders or altered colors in place of the physical item shipped from your workshop.
                    </p>
                  </div>
                </div>

                <div className="p-4 rounded-[4px] bg-[#EFE9DF] border border-[#DCD2C2] flex flex-wrap items-center justify-between gap-3 text-xs text-[#4E433A]">
                  <span>
                    All new listings publish in <strong>Photography-Only</strong> mode automatically.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setModelType('none');
                      setModel3dEnabled(false);
                      setTab('publish');
                    }}
                    className="vintora-btn-primary py-2 text-xs"
                  >
                    Create New Listing
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
