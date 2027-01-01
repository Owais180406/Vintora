import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  LogOut,
  Package,
  Shield,
  CheckCircle2,
  Ban,
  Settings,
  LifeBuoy,
  Building2,
  AlertCircle,
  Plus,
  Trash2,
  ShoppingBasket,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { apiFetch } from '../lib/apiClient.ts';
import { CountryCurrencySelector } from './CountryCurrencySelector.tsx';
import { BankLogo } from './BankLogo.tsx';
import { VintoraLogo } from './VintoraLogo.tsx';
import {
  formatMoney,
  formatOrderStatus,
  formatPaymentStatus,
} from '../lib/currency.ts';
import type {
  BankTransferRecordView,
  CurrencyCode,
  MarketBrandItem,
  MarketRecord,
  OrderView,
  SupportTicketView,
  UserProfile,
} from '../types.ts';

interface AccountAdminViewProps {
  user: UserProfile | null;
  orders: OrderView[];
  currency: CurrencyCode;
  fxRates: Record<string, number>;
  onCurrencyChange: (next: CurrencyCode) => void;
  onOpenSettings: () => void;
  onOrdersChanged: () => void;
  onRequireAuth: (message: string) => void;
  onSignOut: () => void;
}

export function AccountAdminView({
  user,
  orders,
  currency,
  fxRates,
  onCurrencyChange,
  onOpenSettings,
  onOrdersChanged,
  onRequireAuth,
  onSignOut,
}: AccountAdminViewProps) {
  const [adminTab, setAdminTab] = useState<
    'markets' | 'grocery' | 'transfers' | 'sellers' | 'products' | 'tickets' | 'logs'
  >('markets');
  const [adminData, setAdminData] = useState<{
    stats: {
      sellersCount: number;
      pendingSellers: number;
      productsCount: number;
      ordersCount: number;
      pendingTransfers?: number;
      gmvCents: number;
    };
    sellers: Array<{ id: number; storeName: string; country: string; status: string }>;
    products: Array<{ id: number; title: string; brand: string; stock: number; status: string }>;
    bankTransfers?: BankTransferRecordView[];
    supportTickets?: SupportTicketView[];
    markets?: MarketRecord[];
    marketBrands?: MarketBrandItem[];
    auditLogs: Array<{
      id: number;
      action: string;
      entityType: string;
      entityId: string;
      details: string;
      createdAt: string;
    }>;
  } | null>(null);
  const [adminError, setAdminError] = useState<string | null>(null);

  // Bank proof submission per order
  const [activeProofOrder, setActiveProofOrder] = useState<string | null>(null);
  const [proofRef, setProofRef] = useState('');
  const [proofNote, setProofNote] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Customer Support Tickets
  const [tickets, setTickets] = useState<SupportTicketView[]>([]);
  const [ticketCategory, setTicketCategory] = useState<'general' | 'return' | 'refund' | 'payment'>(
    'general',
  );
  const [ticketOrderNum, setTicketOrderNum] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitting, setTicketSubmitting] = useState(false);

  // Grocery Brands & Listings Admin state
  const [groceryCountry, setGroceryCountry] = useState<string>('PK');
  const [groceryItems, setGroceryItems] = useState<
    Array<{
      id: number;
      name: string;
      brand: string;
      category: string;
      department: string;
      fulfillmentType: string;
      unitType: string;
      unitLabel: string;
      priceUsdCents: number;
      stockQty: number;
      inStock: boolean;
      isDemoData?: boolean;
    }>
  >([]);
  const [groceryStoresCount, setGroceryStoresCount] = useState<number>(0);
  const [groceryLoading, setGroceryLoading] = useState<boolean>(false);
  const [grocerySaving, setGrocerySaving] = useState<boolean>(false);
  const [groceryForm, setGroceryForm] = useState({
    name: '',
    brand: '',
    category: 'Spices & Seasoning',
    department: 'pantry',
    fulfillmentType: 'packaged_pantry' as
      | 'fresh_grocery'
      | 'packaged_pantry'
      | 'appliance'
      | 'household'
      | 'furniture',
    unitType: 'unit' as 'weight' | 'volume' | 'count' | 'unit',
    unitLabel: '1 pack',
    priceUsd: '4.50',
    stockQty: '40',
    freshnessNote: '',
    isOrganic: false,
    brandAuthorizedConfirmed: false,
  });

  const rate = fxRates[currency];

  const loadGroceryAdmin = (countryCode = groceryCountry) => {
    setGroceryLoading(true);
    setAdminError(null);
    apiFetch(`/api/fresh?country=${encodeURIComponent(countryCode)}&limit=100`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not load grocery listings.');
        setGroceryItems(Array.isArray(data.items) ? data.items : []);
        setGroceryStoresCount(Array.isArray(data.stores) ? data.stores.length : 0);
      })
      .catch((err) => {
        setAdminError(err instanceof Error ? err.message : 'Unable to load grocery listings.');
        setGroceryItems([]);
        setGroceryStoresCount(0);
      })
      .finally(() => setGroceryLoading(false));
  };

  const loadAdmin = () => {
    authFetch('/api/admin/overview')
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Access restricted.');
        setAdminData(data);
      })
      .catch((err) =>
        setAdminError(err instanceof Error ? err.message : 'Unable to load admin overview.'),
      );
  };

  const loadTickets = () => {
    if (!user) return;
    authFetch('/api/support/tickets')
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        setTickets(data.tickets ?? []);
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (user) {
      loadTickets();
      if (user.role === 'admin') loadAdmin();
    }
  }, [user]);

  useEffect(() => {
    if (user?.role === 'admin' && adminTab === 'grocery') {
      loadGroceryAdmin(groceryCountry);
    }
  }, [user, adminTab, groceryCountry]);

  if (!user) {
    return (
      <div className="vintora-ambient-espresso text-[#F7F3EC] py-28 px-6">
        <section className="max-w-[600px] mx-auto text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full border border-[#C9A46B]/40 bg-[#211A15] flex items-center justify-center">
            <Package className="w-7 h-7 text-[#DFC08A] stroke-[1.5]" />
          </div>
          <div className="flex justify-center">
            <VintoraLogo tone="gold" size="md" />
          </div>
          <h1 className="font-display text-4xl text-[#F7F3EC]">Your Account</h1>
          <p className="text-sm text-[#CBBFAE] leading-relaxed">
            Sign in or create an account to view order history, manage settings, submit return requests, and sell globally.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onRequireAuth('Sign in or create an account to access your profile and orders.')}
              className="vintora-btn-gold px-7 py-3"
            >
              Sign In or Create Account
            </button>
          </div>
        </section>
      </div>
    );
  }

  const updateSellerStatus = async (sellerId: number, status: 'verified' | 'suspended') => {
    const res = await authFetch(`/api/admin/sellers/${sellerId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) loadAdmin();
  };

  const updateProductStatus = async (productId: number, status: 'active' | 'flagged') => {
    const res = await authFetch(`/api/admin/products/${productId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    if (res.ok) loadAdmin();
  };

  const reconcileTransfer = async (
    transferId: number,
    status: 'verified' | 'rejected' | 'refunded',
  ) => {
    const res = await authFetch(`/api/admin/bank-transfers/${transferId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        status,
        adminNote: `Reconciled as ${status} via Admin Console.`,
      }),
    });
    if (res.ok) {
      loadAdmin();
      onOrdersChanged();
    }
  };

  const updateMarket = async (
    countryCode: string,
    payload: { active?: boolean; codAvailable?: boolean; taxRatePercent?: number },
  ) => {
    setAdminError(null);
    const res = await authFetch(`/api/admin/markets/${encodeURIComponent(countryCode)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      setAdminError(data.error || 'Could not update market.');
      return;
    }
    setFeedback(`Updated market settings for ${countryCode}.`);
    loadAdmin();
  };

  const toggleBrandVerification = async (
    brandId: number,
    nextStatus: 'verified' | 'illustrative_onboarding',
  ) => {
    const res = await authFetch(`/api/admin/brands/${brandId}`, {
      method: 'PATCH',
      body: JSON.stringify({ verificationStatus: nextStatus }),
    });
    if (res.ok) loadAdmin();
  };

  const handleCreateGroceryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    setFeedback(null);
    if (!groceryForm.brandAuthorizedConfirmed) {
      setAdminError('Confirm brand authorization before publishing a grocery listing.');
      return;
    }
    const priceUsdCents = Math.round(Number(groceryForm.priceUsd) * 100);
    const stockQty = Math.max(0, Math.floor(Number(groceryForm.stockQty)));
    if (!Number.isFinite(priceUsdCents) || priceUsdCents < 10) {
      setAdminError('Enter a valid USD price of at least $0.10.');
      return;
    }
    setGrocerySaving(true);
    try {
      const res = await authFetch('/api/fresh/admin/items', {
        method: 'POST',
        body: JSON.stringify({
          countryCode: groceryCountry,
          name: groceryForm.name.trim(),
          brand: groceryForm.brand.trim(),
          brandAuthorizedConfirmed: true,
          category: groceryForm.category.trim(),
          department: groceryForm.department,
          fulfillmentType: groceryForm.fulfillmentType,
          unitType: groceryForm.unitType,
          unitLabel: groceryForm.unitLabel.trim(),
          priceUsdCents,
          stockQty: Number.isFinite(stockQty) ? stockQty : 25,
          freshnessNote: groceryForm.freshnessNote.trim(),
          isOrganic: groceryForm.isOrganic,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not create grocery listing.');
      setFeedback(`Published authorized listing: ${groceryForm.brand.trim()} — ${groceryForm.name.trim()} (${groceryCountry}).`);
      setGroceryForm((prev) => ({
        ...prev,
        name: '',
        brand: '',
        freshnessNote: '',
        brandAuthorizedConfirmed: false,
      }));
      loadGroceryAdmin(groceryCountry);
    } catch (err) {
      setAdminError(err instanceof Error ? err.message : 'Unable to publish grocery listing.');
    } finally {
      setGrocerySaving(false);
    }
  };

  const handleToggleGroceryStock = async (item: { id: number; inStock: boolean; stockQty: number }) => {
    setAdminError(null);
    const nextInStock = !item.inStock;
    const res = await authFetch(`/api/fresh/admin/items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        inStock: nextInStock,
        stockQty: nextInStock && item.stockQty === 0 ? 20 : item.stockQty,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setAdminError(data.error || 'Could not update availability.');
      return;
    }
    loadGroceryAdmin(groceryCountry);
  };

  const handleDeleteGroceryItem = async (id: number, name: string) => {
    setAdminError(null);
    const res = await authFetch(`/api/fresh/admin/items/${id}`, {
      method: 'DELETE',
    });
    const data = await res.json();
    if (!res.ok) {
      setAdminError(data.error || 'Could not delete grocery listing.');
      return;
    }
    setFeedback(`Removed listing: ${name}.`);
    loadGroceryAdmin(groceryCountry);
  };

  const handleSubmitProof = async (e: React.FormEvent, orderNumber: string) => {
    e.preventDefault();
    setFeedback(null);
    setFormError(null);
    try {
      const res = await authFetch(`/api/orders/${encodeURIComponent(orderNumber)}/bank-proof`, {
        method: 'POST',
        body: JSON.stringify({
          transactionReference: proofRef.trim(),
          customerNote: proofNote.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not record reference.');
      setFeedback(`Transfer reference recorded for ${orderNumber}. Status remains Pending Manual Verification.`);
      setActiveProofOrder(null);
      setProofRef('');
      setProofNote('');
      onOrdersChanged();
      if (user.role === 'admin') loadAdmin();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save transfer reference.');
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setFormError(null);
    setTicketSubmitting(true);
    try {
      const res = await authFetch('/api/support/tickets', {
        method: 'POST',
        body: JSON.stringify({
          category: ticketCategory,
          orderNumber: ticketOrderNum.trim() || undefined,
          subject: ticketSubject.trim(),
          message: ticketMessage.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit request.');
      setTicketSubject('');
      setTicketMessage('');
      setTicketOrderNum('');
      setFeedback('Support request submitted. It is now logged in your history.');
      loadTickets();
      if (user.role === 'admin') loadAdmin();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to submit support request.');
    } finally {
      setTicketSubmitting(false);
    }
  };

  return (
    <div className="bg-[#EFE9DF] dark:bg-[#14110E] min-h-[75vh] transition-colors">
      <div className="vintora-ambient-espresso border-b border-[#C9A46B]/25">
        <div className="vintora-container py-10 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <VintoraLogo tone="gold" size="sm" alignLeft />
              <p className="vintora-kicker-gold capitalize">Account · {user.role}</p>
            </div>
            <h1 className="mt-1.5 font-display text-3xl sm:text-4xl text-[#F7F3EC]">
              {user.displayName || user.email}
            </h1>
            <p className="text-xs text-[#B5A796] mt-1">{user.email}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <CountryCurrencySelector
              countryCode={user.preferredCountry || 'US'}
              currency={currency}
              onCountryChange={() => {}}
              onCurrencyChange={(code) => onCurrencyChange(code)}
              mode="currency"
              variant="header-dark"
            />

            <button
              type="button"
              onClick={onOpenSettings}
              className="vintora-btn-gold py-2 px-4 text-xs"
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>

            <button type="button" onClick={onSignOut} className="vintora-btn-outline-light py-2 text-xs">
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </div>

      <section className="vintora-container py-10 lg:py-12 space-y-12">
        {feedback && (
          <div className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#2C5E44]/40 bg-[#EDF5F0] dark:bg-[#1A2A21] text-xs text-[#2C5E44] dark:text-[#8FD1AE]">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{feedback}</span>
          </div>
        )}
        {formError && (
          <div className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#8E2D24]/40 bg-[#F9EFEE] dark:bg-[#2E1917] text-xs text-[#8E2D24] dark:text-[#F09A91]">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        )}

        {/* Order History */}
        <div className="space-y-4">
          <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">Order History</h2>
          {orders.length === 0 ? (
            <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-8 text-sm text-[#706256] dark:text-[#A89A8A]">
              No orders placed yet. Items you purchase will appear here with live status updates.
            </div>
          ) : (
            <div className="space-y-4">
              {orders.map((ord) => (
                <div
                  key={ord.id}
                  className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-6 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DCD2C2] dark:border-[#3D3027] pb-3 text-xs">
                    <div className="text-[#706256] dark:text-[#A89A8A]">
                      <span className="font-mono-tabular font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                        {ord.orderNumber}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{new Date(ord.createdAt).toLocaleDateString()}</span>
                    </div>
                    <div className="text-[#4E433A] dark:text-[#D6CBB9]">
                      <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                        {formatOrderStatus(ord.status)}
                      </span>
                      <span aria-hidden="true"> · </span>
                      <span>{formatPaymentStatus(ord.paymentStatus)}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    {ord.items.map((it) => (
                      <div key={it.id} className="flex justify-between gap-4 text-sm">
                        <span className="text-[#16120F] dark:text-[#F7F3EC]">
                          {it.productTitle}{' '}
                          <span className="text-[#706256] dark:text-[#A89A8A]">
                            ({it.variantLabel}) × {it.quantity}
                          </span>
                        </span>
                        <span className="tabular-nums text-[#16120F] dark:text-[#F7F3EC] shrink-0">
                          {formatMoney(it.unitPriceCents * it.quantity, currency, rate)}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[#DCD2C2] dark:border-[#3D3027] flex flex-wrap justify-between gap-2 text-xs text-[#706256] dark:text-[#A89A8A]">
                    <span className="inline-flex flex-wrap items-center gap-1.5">
                      <span>{ord.shippingName}, {ord.shippingCity}, {ord.shippingCountry}</span>
                      {ord.selectedBankName ? (
                        <span className="inline-flex items-center gap-1.5">
                          ·
                          <BankLogo
                            countryCode={ord.shippingCountry}
                            code={ord.selectedBankCode ?? undefined}
                            labelFallback={ord.selectedBankName}
                            size="xs"
                          />
                          <span>{ord.selectedBankName}</span>
                        </span>
                      ) : null}
                      {ord.paymentReference ? ` · Ref: ${ord.paymentReference}` : ''}
                    </span>
                    <span className="font-semibold text-[#16120F] dark:text-[#DFC08A] tabular-nums">
                      Total: {formatMoney(ord.totalCents, currency, rate)} (USD base: ${(ord.totalCents / 100).toFixed(2)})
                    </span>
                  </div>

                  {ord.paymentMethod === 'bank_transfer' && ord.paymentStatus !== 'paid' && (
                    <div className="pt-2">
                      {activeProofOrder === ord.orderNumber ? (
                        <form
                          onSubmit={(e) => handleSubmitProof(e, ord.orderNumber)}
                          className="p-4 rounded-[4px] bg-[#EFE9DF] dark:bg-[#14110E] border border-[#C9A46B]/40 space-y-2.5 text-xs"
                        >
                          <p className="text-[#4E433A] dark:text-[#D6CBB9]">
                            Submit your transfer reference for manual verification (never auto-marked paid).
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <input
                              required
                              minLength={4}
                              value={proofRef}
                              onChange={(e) => setProofRef(e.target.value)}
                              placeholder="Transaction Reference ID"
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                            <input
                              value={proofNote}
                              onChange={(e) => setProofNote(e.target.value)}
                              placeholder="Optional note"
                              className="vintora-input dark:bg-[#1E1915] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                          <div className="flex gap-2">
                            <button type="submit" className="vintora-btn-primary py-1.5 text-xs">
                              Submit Reference
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveProofOrder(null)}
                              className="vintora-btn-secondary py-1.5 text-xs"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveProofOrder(ord.orderNumber);
                            setProofRef(ord.paymentReference || '');
                          }}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8A653A] dark:text-[#DFC08A] hover:underline"
                        >
                          <Building2 className="w-3.5 h-3.5" />
                          {ord.paymentReference
                            ? 'Update Bank Transfer Reference'
                            : 'Submit Bank Transfer Reference'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Customer Support & Return Requests */}
        <div className="pt-8 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-5">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-[#8A653A] dark:text-[#DFC08A]" />
            <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
              Support & Return Requests
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form
              onSubmit={handleCreateTicket}
              className="lg:col-span-5 vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-5 space-y-3.5"
            >
              <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                Open a Request
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="vintora-label dark:text-[#D6CBB9]">Category</label>
                  <select
                    value={ticketCategory}
                    onChange={(e) => setTicketCategory(e.target.value as typeof ticketCategory)}
                    className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                  >
                    <option value="general">General Help</option>
                    <option value="return">Return Request</option>
                    <option value="refund">Refund Inquiry</option>
                    <option value="payment">Payment / Bank</option>
                  </select>
                </div>
                <div>
                  <label className="vintora-label dark:text-[#D6CBB9]">Order # (Optional)</label>
                  <input
                    value={ticketOrderNum}
                    onChange={(e) => setTicketOrderNum(e.target.value)}
                    placeholder="VNT-..."
                    className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                  />
                </div>
              </div>
              <div>
                <label className="vintora-label dark:text-[#D6CBB9]">Subject</label>
                <input
                  required
                  minLength={4}
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                />
              </div>
              <div>
                <label className="vintora-label dark:text-[#D6CBB9]">Message</label>
                <textarea
                  required
                  minLength={10}
                  rows={3}
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                />
              </div>
              <button type="submit" disabled={ticketSubmitting} className="vintora-btn-primary py-2 text-xs">
                {ticketSubmitting ? 'Submitting...' : 'Submit Support Request'}
              </button>
            </form>

            <div className="lg:col-span-7 vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-5 space-y-3">
              <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                Your Requests ({tickets.length})
              </h3>
              {tickets.length === 0 ? (
                <p className="text-xs text-[#706256] dark:text-[#A89A8A] py-4">
                  No support or return tickets opened yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                  {tickets.map((t) => (
                    <div key={t.id} className="py-3 text-xs space-y-1">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                          {t.subject}
                        </span>
                        <span className="capitalize text-[#8A653A] dark:text-[#DFC08A]">
                          {t.status}
                        </span>
                      </div>
                      <p className="text-[#706256] dark:text-[#A89A8A]">
                        {t.category}
                        {t.orderNumber ? ` · ${t.orderNumber}` : ''} ·{' '}
                        {new Date(t.createdAt).toLocaleDateString()}
                      </p>
                      <p className="text-[#4E433A] dark:text-[#D6CBB9]">{t.message}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Admin Console */}
        {user.role === 'admin' && (
          <div className="pt-10 border-t border-[#DCD2C2] dark:border-[#3D3027] space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-[#8A653A] dark:text-[#DFC08A]" />
                <h2 className="font-display text-2xl text-[#16120F] dark:text-[#F7F3EC]">
                  Platform Administration
                </h2>
              </div>

              <div className="inline-flex flex-wrap border border-[#DCD2C2] dark:border-[#3D3027] bg-[#FCFBF8] dark:bg-[#1E1915] p-1 gap-1 rounded-[4px]">
                {[
                  { id: 'markets' as const, label: 'Global Markets' },
                  { id: 'grocery' as const, label: 'Grocery Brands' },
                  { id: 'transfers' as const, label: 'Bank Transfers' },
                  { id: 'sellers' as const, label: 'Sellers' },
                  { id: 'products' as const, label: 'Products' },
                  { id: 'tickets' as const, label: 'Support Tickets' },
                  { id: 'logs' as const, label: 'Audit Logs' },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setAdminTab(t.id)}
                    className={`relative px-3 py-1.5 text-xs font-semibold rounded-[3px] transition-colors ${
                      adminTab === t.id
                        ? 'text-[#DFC08A] dark:text-[#16120F]'
                        : 'text-[#706256] dark:text-[#CBBFAE] hover:text-[#16120F] dark:hover:text-[#F7F3EC]'
                    }`}
                  >
                    {adminTab === t.id && (
                      <motion.span
                        layoutId="adminTabActiveBg"
                        transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                        className="absolute inset-0 rounded-[3px] bg-[#16120F] dark:bg-[#C9A46B]"
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {adminError && <p className="text-xs text-[#8E2D24]">{adminError}</p>}

            {adminData && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[
                    {
                      label: 'Pending Transfers',
                      value: String(adminData.stats.pendingTransfers ?? 0),
                    },
                    { label: 'Pending Sellers', value: String(adminData.stats.pendingSellers) },
                    { label: 'Catalog Products', value: String(adminData.stats.productsCount) },
                    {
                      label: 'Gross Volume',
                      value: formatMoney(adminData.stats.gmvCents, currency, rate),
                    },
                  ].map((k) => (
                    <div
                      key={k.label}
                      className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-5"
                    >
                      <p className="text-xs text-[#706256] dark:text-[#A89A8A]">{k.label}</p>
                      <p className="mt-1.5 font-display text-2xl tabular-nums text-[#16120F] dark:text-[#F7F3EC]">
                        {k.value}
                      </p>
                    </div>
                  ))}
                </div>

                {adminTab === 'markets' && (
                  <div className="space-y-6">
                    <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#EDE4D4] dark:bg-[#261E18] text-[#4E433A] dark:text-[#D6CBB9] border-b border-[#DCD2C2] dark:border-[#3D3027]">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Country</th>
                            <th className="py-3 px-4 font-semibold">Currency</th>
                            <th className="py-3 px-4 font-semibold">Tax %</th>
                            <th className="py-3 px-4 font-semibold">Directory Counts</th>
                            <th className="py-3 px-4 font-semibold">Orders</th>
                            <th className="py-3 px-4 font-semibold text-right">Controls</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                          {(adminData.markets ?? []).map((m) => (
                            <tr key={m.countryCode}>
                              <td className="py-3 px-4">
                                <span className="font-semibold text-[#16120F] dark:text-[#F7F3EC]">
                                  {m.name}
                                </span>{' '}
                                <span className="text-[#706256] dark:text-[#A89A8A]">
                                  ({m.countryCode})
                                </span>
                              </td>
                              <td className="py-3 px-4 tabular-nums">{m.defaultCurrency}</td>
                              <td className="py-3 px-4 tabular-nums">{m.taxRatePercent}%</td>
                              <td className="py-3 px-4 text-[#5C4C40] dark:text-[#CBBFAE]">
                                {m.brandCount ?? 0} brands · {m.paymentCount ?? 0} pay ·{' '}
                                {m.freshStoreCount ?? 0} fresh · {m.restaurantCount ?? 0} food
                              </td>
                              <td className="py-3 px-4 tabular-nums">{m.ordersCount ?? 0}</td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => updateMarket(m.countryCode, { active: !m.active })}
                                  className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium ${
                                    m.active
                                      ? 'bg-[#2C5E44] text-white'
                                      : 'border border-[#DCD2C2] dark:border-[#3D3027] text-[#706256]'
                                  }`}
                                >
                                  {m.active ? 'Active' : 'Paused'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateMarket(m.countryCode, { codAvailable: !m.codAvailable })
                                  }
                                  className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium ${
                                    m.codAvailable
                                      ? 'bg-[#16120F] text-[#DFC08A]'
                                      : 'border border-[#DCD2C2] dark:border-[#3D3027] text-[#706256]'
                                  }`}
                                >
                                  {m.codAvailable ? 'COD On' : 'COD Off'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {(adminData.marketBrands ?? []).length > 0 && (
                      <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-5 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                            Brand Verification Directory
                          </h3>
                          <span className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                            Keep unsigned entries as Onboarding Preview
                          </span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto">
                          {(adminData.marketBrands ?? []).map((b) => {
                            const isVerified = b.verificationStatus === 'verified';
                            return (
                              <div
                                key={b.id}
                                className="flex items-center justify-between gap-2 p-2.5 rounded-[4px] border border-[#E2D6C3] dark:border-[#342A23] text-xs"
                              >
                                <div className="min-w-0">
                                  <p className="font-medium truncate text-[#16120F] dark:text-[#F7F3EC]">
                                    {b.name}
                                  </p>
                                  <p className="text-[10px] text-[#706256] dark:text-[#A89A8A] truncate">
                                    {b.countryCode} · {b.tier}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    toggleBrandVerification(
                                      b.id,
                                      isVerified ? 'illustrative_onboarding' : 'verified',
                                    )
                                  }
                                  className={`shrink-0 px-2 py-1 rounded-[3px] text-[10px] font-medium ${
                                    isVerified
                                      ? 'bg-[#2C5E44] text-white'
                                      : 'border border-[#C9A46B]/60 text-[#8A653A] dark:text-[#DFC08A]'
                                  }`}
                                >
                                  {isVerified ? 'Verified' : 'Onboarding'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {adminTab === 'transfers' && (
                  <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#EDE4D4] dark:bg-[#261E18] text-[#4E433A] dark:text-[#D6CBB9] border-b border-[#DCD2C2] dark:border-[#3D3027]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Order</th>
                          <th className="py-3 px-4 font-semibold">Bank & Country</th>
                          <th className="py-3 px-4 font-semibold">Reference</th>
                          <th className="py-3 px-4 font-semibold">Amount</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Reconcile</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                        {(adminData.bankTransfers ?? []).length === 0 ? (
                          <tr>
                            <td colSpan={6} className="py-8 text-center text-[#706256]">
                              No bank transfer records yet.
                            </td>
                          </tr>
                        ) : (
                          (adminData.bankTransfers ?? []).map((tr) => (
                            <tr key={tr.id}>
                              <td className="py-3 px-4 font-mono-tabular font-semibold">
                                {tr.orderNumber}
                              </td>
                              <td className="py-3 px-4">
                                <span className="inline-flex items-center gap-2">
                                  <BankLogo
                                    countryCode={tr.countryCode}
                                    code={tr.bankCode}
                                    labelFallback={tr.bankName}
                                    size="xs"
                                  />
                                  <span>
                                    {tr.bankName} ({tr.countryCode})
                                  </span>
                                </span>
                              </td>
                              <td className="py-3 px-4 font-mono-tabular">
                                {tr.transactionReference || '—'}
                              </td>
                              <td className="py-3 px-4 tabular-nums">
                                ${(tr.amountUsdCents / 100).toFixed(2)} USD
                              </td>
                              <td className="py-3 px-4 capitalize">
                                {tr.status.replace('_', ' ')}
                              </td>
                              <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => reconcileTransfer(tr.id, 'verified')}
                                  className="px-2.5 py-1 rounded-[3px] bg-[#2C5E44] text-white hover:opacity-90"
                                >
                                  Verify Paid
                                </button>
                                <button
                                  type="button"
                                  onClick={() => reconcileTransfer(tr.id, 'rejected')}
                                  className="px-2.5 py-1 rounded-[3px] border border-[#8E2D24]/50 text-[#8E2D24] dark:text-[#F09A91]"
                                >
                                  Reject
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {adminTab === 'sellers' && (
                  <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#EDE4D4] dark:bg-[#261E18] text-[#4E433A] dark:text-[#D6CBB9] border-b border-[#DCD2C2] dark:border-[#3D3027]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Store Name</th>
                          <th className="py-3 px-4 font-semibold">Country</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                        {adminData.sellers.map((s) => (
                          <tr key={s.id}>
                            <td className="py-3 px-4 font-medium">{s.storeName}</td>
                            <td className="py-3 px-4">{s.country}</td>
                            <td className="py-3 px-4 capitalize">{s.status}</td>
                            <td className="py-3 px-4 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => updateSellerStatus(s.id, 'verified')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] bg-[#16120F] text-[#DFC08A] border border-[#C9A46B]/45 dark:bg-[#C9A46B] dark:text-[#16120F] hover:bg-[#4A1F24] hover:text-white dark:hover:bg-[#DFC08A] transition-colors"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => updateSellerStatus(s.id, 'suspended')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-[3px] border border-[#C5B69F] dark:border-[#5C4A3B] text-[#4E433A] dark:text-[#E7DCCA] hover:bg-[#EDE4D4] dark:hover:bg-[#2B211B] transition-colors"
                              >
                                <Ban className="w-3 h-3" />
                                Suspend
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {adminTab === 'products' && (
                  <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#EDE4D4] dark:bg-[#261E18] text-[#4E433A] dark:text-[#D6CBB9] border-b border-[#DCD2C2] dark:border-[#3D3027]">
                        <tr>
                          <th className="py-3 px-4 font-semibold">Product</th>
                          <th className="py-3 px-4 font-semibold">Brand</th>
                          <th className="py-3 px-4 font-semibold">Stock</th>
                          <th className="py-3 px-4 font-semibold">Status</th>
                          <th className="py-3 px-4 font-semibold text-right">Moderation</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                        {adminData.products.map((p) => (
                          <tr key={p.id}>
                            <td className="py-3 px-4 font-medium">{p.title}</td>
                            <td className="py-3 px-4">{p.brand}</td>
                            <td className="py-3 px-4 tabular-nums">{p.stock}</td>
                            <td className="py-3 px-4 capitalize">{p.status}</td>
                            <td className="py-3 px-4 text-right space-x-2">
                              <button
                                type="button"
                                onClick={() => updateProductStatus(p.id, 'active')}
                                className="px-2.5 py-1 rounded-[3px] bg-[#16120F] text-[#DFC08A] border border-[#C9A46B]/45 dark:bg-[#C9A46B] dark:text-[#16120F] hover:bg-[#4A1F24] hover:text-white dark:hover:bg-[#DFC08A] transition-colors"
                              >
                                Activate
                              </button>
                              <button
                                type="button"
                                onClick={() => updateProductStatus(p.id, 'flagged')}
                                className="px-2.5 py-1 rounded-[3px] border border-[#C5B69F] dark:border-[#5C4A3B] text-[#4E433A] dark:text-[#E7DCCA] hover:bg-[#EDE4D4] dark:hover:bg-[#2B211B] transition-colors"
                              >
                                Flag
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {adminTab === 'tickets' && (
                  <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] divide-y divide-[#E6DDD0] dark:divide-[#2C241E] max-h-96 overflow-y-auto">
                    {(adminData.supportTickets ?? []).length === 0 ? (
                      <p className="p-8 text-center text-xs text-[#5F5247] dark:text-[#B5A796]">No support tickets yet.</p>
                    ) : (
                      (adminData.supportTickets ?? []).map((t) => (
                        <div key={t.id} className="p-4 text-xs space-y-1">
                          <div className="flex justify-between gap-2">
                            <span className="font-semibold">{t.subject}</span>
                            <span className="capitalize text-[#8A653A] dark:text-[#DFC08A]">
                              {t.category} · {t.status}
                            </span>
                          </div>
                          <p className="text-[#4E433A] dark:text-[#D6CBB9]">{t.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                )}

                {adminTab === 'grocery' && (
                  <div className="space-y-6">
                    <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-2.5">
                        <ShoppingBasket className="w-5 h-5 text-[#8A653A] dark:text-[#DFC08A] shrink-0 mt-0.5" />
                        <div>
                          <h3 className="font-display text-lg text-[#16120F] dark:text-[#F7F3EC]">
                            Regional Grocery Brands & Listings
                          </h3>
                          <p className="text-xs text-[#706256] dark:text-[#A89A8A]">
                            Publish authorized seller inventory per hub country. Seeded entries remain labeled Preview / Onboarding until verified.
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {(['PK', 'IN', 'US', 'GB', 'AE'] as const).map((code) => (
                          <button
                            key={code}
                            type="button"
                            onClick={() => setGroceryCountry(code)}
                            className={`px-2.5 py-1.5 rounded-[3px] text-xs font-semibold border transition-colors ${
                              groceryCountry === code
                                ? 'bg-[#16120F] text-[#DFC08A] border-[#16120F] dark:bg-[#C9A46B] dark:text-[#16120F] dark:border-[#C9A46B]'
                                : 'border-[#DCD2C2] dark:border-[#3D3027] text-[#4E433A] dark:text-[#D6CBB9]'
                            }`}
                          >
                            {code}
                          </button>
                        ))}
                        <CountryCurrencySelector
                          countryCode={groceryCountry}
                          currency={currency}
                          onCountryChange={(code) => setGroceryCountry(code)}
                          onCurrencyChange={onCurrencyChange}
                          mode="country"
                          variant="surface"
                        />
                      </div>
                    </div>

                    <form
                      onSubmit={handleCreateGroceryItem}
                      className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] p-5 space-y-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h4 className="font-display text-base text-[#16120F] dark:text-[#F7F3EC] inline-flex items-center gap-1.5">
                          <Plus className="w-4 h-4 text-[#8A653A] dark:text-[#DFC08A]" />
                          Add Authorized Listing ({groceryCountry})
                        </h4>
                        <span className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                          {groceryStoresCount > 0
                            ? `${groceryStoresCount} active hub${groceryStoresCount === 1 ? '' : 's'} configured`
                            : `No active grocery hub configured for ${groceryCountry} yet`}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                        <div>
                          <label className="vintora-label dark:text-[#D6CBB9]">Brand Name</label>
                          <input
                            required
                            minLength={2}
                            value={groceryForm.brand}
                            onChange={(e) => setGroceryForm((p) => ({ ...p, brand: e.target.value }))}
                            placeholder="e.g. Tapal Tea"
                            className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="vintora-label dark:text-[#D6CBB9]">Product Name</label>
                          <input
                            required
                            minLength={3}
                            value={groceryForm.name}
                            onChange={(e) => setGroceryForm((p) => ({ ...p, name: e.target.value }))}
                            placeholder="e.g. Danedar Loose Black Tea (900 g)"
                            className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          />
                        </div>
                        <div>
                          <label className="vintora-label dark:text-[#D6CBB9]">Department</label>
                          <select
                            value={groceryForm.department}
                            onChange={(e) =>
                              setGroceryForm((p) => ({ ...p, department: e.target.value }))
                            }
                            className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          >
                            <option value="produce">Fresh Produce</option>
                            <option value="meat_seafood">Meat, Seafood & Poultry</option>
                            <option value="dairy_bakery">Dairy, Bakery & Breakfast</option>
                            <option value="pantry">Food & Pantry Staples</option>
                            <option value="beverages">Beverages, Tea & Coffee</option>
                            <option value="baby_personal">Baby & Personal Care</option>
                            <option value="cleaning">Household & Cleaning</option>
                            <option value="appliances_major">Major Appliances</option>
                            <option value="appliances_small">Small Appliances</option>
                            <option value="cookware">Cookware & Tableware</option>
                          </select>
                        </div>

                        <div>
                          <label className="vintora-label dark:text-[#D6CBB9]">Category Label</label>
                          <input
                            required
                            minLength={2}
                            value={groceryForm.category}
                            onChange={(e) =>
                              setGroceryForm((p) => ({ ...p, category: e.target.value }))
                            }
                            className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          />
                        </div>
                        <div>
                          <label className="vintora-label dark:text-[#D6CBB9]">Fulfillment</label>
                          <select
                            value={groceryForm.fulfillmentType}
                            onChange={(e) =>
                              setGroceryForm((p) => ({
                                ...p,
                                fulfillmentType: e.target.value as typeof p.fulfillmentType,
                              }))
                            }
                            className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                          >
                            <option value="fresh_grocery">Fresh Grocery</option>
                            <option value="packaged_pantry">Packaged Pantry</option>
                            <option value="household">Household</option>
                            <option value="appliance">Appliance</option>
                            <option value="furniture">Furniture</option>
                          </select>
                        </div>
                        <div>
                          <label className="vintora-label dark:text-[#D6CBB9]">Unit Type & Label</label>
                          <div className="grid grid-cols-2 gap-1.5">
                            <select
                              value={groceryForm.unitType}
                              onChange={(e) =>
                                setGroceryForm((p) => ({
                                  ...p,
                                  unitType: e.target.value as typeof p.unitType,
                                }))
                              }
                              className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            >
                              <option value="unit">Unit</option>
                              <option value="weight">Weight</option>
                              <option value="volume">Volume</option>
                              <option value="count">Count</option>
                            </select>
                            <input
                              required
                              value={groceryForm.unitLabel}
                              onChange={(e) =>
                                setGroceryForm((p) => ({ ...p, unitLabel: e.target.value }))
                              }
                              placeholder="500 g"
                              className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">Price (USD)</label>
                            <input
                              type="number"
                              step="0.01"
                              min="0.10"
                              required
                              value={groceryForm.priceUsd}
                              onChange={(e) =>
                                setGroceryForm((p) => ({ ...p, priceUsd: e.target.value }))
                              }
                              className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                          <div>
                            <label className="vintora-label dark:text-[#D6CBB9]">Stock Qty</label>
                            <input
                              type="number"
                              min="0"
                              required
                              value={groceryForm.stockQty}
                              onChange={(e) =>
                                setGroceryForm((p) => ({ ...p, stockQty: e.target.value }))
                              }
                              className="vintora-input dark:bg-[#14110E] dark:border-[#3D3027] dark:text-[#F7F3EC]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                        <div className="space-y-2">
                          <label className="flex items-start gap-2 text-xs text-[#4E433A] dark:text-[#D6CBB9] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={groceryForm.brandAuthorizedConfirmed}
                              onChange={(e) =>
                                setGroceryForm((p) => ({
                                  ...p,
                                  brandAuthorizedConfirmed: e.target.checked,
                                }))
                              }
                              className="mt-0.5 accent-[#8A653A]"
                            />
                            <span>
                              I confirm we hold authorization to list this brand and product in {groceryCountry} (required before publishing).
                            </span>
                          </label>
                          <label className="flex items-center gap-2 text-xs text-[#706256] dark:text-[#A89A8A] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={groceryForm.isOrganic}
                              onChange={(e) =>
                                setGroceryForm((p) => ({ ...p, isOrganic: e.target.checked }))
                              }
                              className="accent-[#2C5E44]"
                            />
                            <span>Verified organic product</span>
                          </label>
                        </div>

                        <button
                          type="submit"
                          disabled={grocerySaving || !groceryForm.brandAuthorizedConfirmed || groceryStoresCount === 0}
                          className="vintora-btn-primary py-2 px-4 text-xs disabled:opacity-50"
                        >
                          {grocerySaving ? 'Publishing...' : 'Publish Listing'}
                        </button>
                      </div>
                    </form>

                    <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-[#EDE4D4] dark:bg-[#261E18] text-[#4E433A] dark:text-[#D6CBB9] border-b border-[#DCD2C2] dark:border-[#3D3027]">
                          <tr>
                            <th className="py-3 px-4 font-semibold">Brand</th>
                            <th className="py-3 px-4 font-semibold">Product</th>
                            <th className="py-3 px-4 font-semibold">Dept</th>
                            <th className="py-3 px-4 font-semibold">Price (USD)</th>
                            <th className="py-3 px-4 font-semibold">Stock</th>
                            <th className="py-3 px-4 font-semibold">Origin</th>
                            <th className="py-3 px-4 font-semibold text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E6DDD0] dark:divide-[#2C241E]">
                          {groceryLoading ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-[#706256] dark:text-[#A89A8A]">
                                Loading {groceryCountry} grocery listings...
                              </td>
                            </tr>
                          ) : groceryItems.length === 0 ? (
                            <tr>
                              <td colSpan={7} className="py-8 text-center text-[#706256] dark:text-[#A89A8A]">
                                No local grocery listings configured for {groceryCountry}.
                              </td>
                            </tr>
                          ) : (
                            groceryItems.map((item) => (
                              <tr key={item.id}>
                                <td className="py-3 px-4 font-medium text-[#16120F] dark:text-[#F7F3EC] whitespace-nowrap">
                                  {item.brand}
                                </td>
                                <td className="py-3 px-4">
                                  <div className="font-medium text-[#16120F] dark:text-[#F7F3EC]">
                                    {item.name}
                                  </div>
                                  <div className="text-[11px] text-[#706256] dark:text-[#A89A8A]">
                                    {item.category} · {item.unitLabel}
                                  </div>
                                </td>
                                <td className="py-3 px-4 capitalize text-[#5C4C40] dark:text-[#CBBFAE]">
                                  {item.department.replace(/_/g, ' ')}
                                </td>
                                <td className="py-3 px-4 tabular-nums">
                                  ${(item.priceUsdCents / 100).toFixed(2)}
                                </td>
                                <td className="py-3 px-4 tabular-nums">
                                  {item.stockQty}
                                </td>
                                <td className="py-3 px-4 whitespace-nowrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium ${
                                      item.isDemoData
                                        ? 'border border-[#C9A46B]/50 text-[#8A653A] dark:text-[#DFC08A]'
                                        : 'bg-[#2C5E44] text-white'
                                    }`}
                                  >
                                    {item.isDemoData ? 'Preview' : 'Authorized'}
                                  </span>
                                </td>
                                <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    onClick={() => handleToggleGroceryStock(item)}
                                    className={`px-2.5 py-1 rounded-[3px] text-[11px] font-medium ${
                                      item.inStock
                                        ? 'bg-[#2C5E44] text-white'
                                        : 'border border-[#DCD2C2] dark:border-[#3D3027] text-[#706256] dark:text-[#CBBFAE]'
                                    }`}
                                  >
                                    {item.inStock ? 'In Stock' : 'Paused'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteGroceryItem(item.id, item.name)}
                                    aria-label={`Delete ${item.name}`}
                                    className="inline-flex items-center px-2 py-1 rounded-[3px] border border-[#8E2D24]/40 text-[#8E2D24] dark:text-[#F09A91] hover:bg-[#8E2D24]/10"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {adminTab === 'logs' && (
                  <div className="vintora-surface dark:bg-[#1E1915] dark:border-[#3D3027] divide-y divide-[#E6DDD0] dark:divide-[#2C241E] max-h-96 overflow-y-auto">
                    {adminData.auditLogs.map((l) => (
                      <div
                        key={l.id}
                        className="px-5 py-3.5 text-xs flex flex-wrap justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono-tabular font-medium">{l.action}</span>
                          <span className="text-[#706256] dark:text-[#A89A8A]"> · {l.details}</span>
                        </div>
                        <span className="text-[#706256] dark:text-[#A89A8A] tabular-nums">
                          {new Date(l.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
