import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  MapPin,
  Plus,
  ShieldAlert,
  Trash2,
  Truck,
} from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { COUNTRY_LIST } from '../lib/commerceConfig.ts';

interface SellerCodSettingsState {
  id: number;
  storeName: string;
  country: string;
  countryCode: string;
  regionState: string;
  city: string;
  postalCode: string;
  codEnabled: boolean;
  codCrossBorderEnabled: boolean;
  codShippingProvider: string;
}

interface CoverageRule {
  id: number;
  sellerId: number;
  countryCode: string;
  regionState: string;
  city: string;
  postalPrefixes: string[];
  shippingProvider: string;
  isActive: boolean;
  notes: string;
  createdAt: string;
}

interface ShippingProviderOption {
  id: string;
  label: string;
  description: string;
  supportedCodCountries: string[];
  supportsCrossBorderCod: boolean;
  requiresEnvKey: string | null;
  liveApiConfigured: boolean;
  note: string;
}

interface TestResult {
  eligible: boolean;
  reasonCode: string;
  message: string;
  providerLabel: string;
  providerLiveVerified: boolean;
  isCrossBorder: boolean;
}

export function SellerCodSettingsPanel() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [settings, setSettings] = useState<SellerCodSettingsState | null>(null);
  const [coverage, setCoverage] = useState<CoverageRule[]>([]);
  const [providers, setProviders] = useState<ShippingProviderOption[]>([]);

  // New coverage rule form
  const [ruleCountry, setRuleCountry] = useState('PK');
  const [ruleRegion, setRuleRegion] = useState('');
  const [ruleCity, setRuleCity] = useState('');
  const [rulePostalRaw, setRulePostalRaw] = useState('');
  const [ruleProvider, setRuleProvider] = useState('local_courier');
  const [ruleNotes, setRuleNotes] = useState('');
  const [addingRule, setAddingRule] = useState(false);

  // Self-test address checker
  const [testCountry, setTestCountry] = useState('PK');
  const [testRegion, setTestRegion] = useState('');
  const [testCity, setTestCity] = useState('');
  const [testPostal, setTestPostal] = useState('');
  const [testMethod, setTestMethod] = useState<'standard' | 'express'>('standard');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await authFetch('/api/seller/cod-settings');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load COD settings.');
      setSettings(data.seller);
      setCoverage(data.coverage ?? []);
      setProviders(data.shippingProviders ?? []);
      if (data.seller?.countryCode) {
        setRuleCountry(data.seller.countryCode);
        setTestCountry(data.seller.countryCode);
      }
      if (data.seller?.codShippingProvider) {
        setRuleProvider(data.seller.codShippingProvider);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load COD settings.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const matchedCountry = COUNTRY_LIST.find((c) => c.code === settings.countryCode);
      const res = await authFetch('/api/seller/cod-settings', {
        method: 'PUT',
        body: JSON.stringify({
          countryCode: settings.countryCode,
          country: matchedCountry?.name ?? settings.country,
          regionState: settings.regionState,
          city: settings.city,
          postalCode: settings.postalCode,
          codEnabled: settings.codEnabled,
          codCrossBorderEnabled: settings.codCrossBorderEnabled,
          codShippingProvider: settings.codShippingProvider,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to save COD settings.');
      setSettings(data.seller);
      setNotice('Seller origin and Cash on Delivery policy saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save COD settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddRule = async (e: FormEvent) => {
    e.preventDefault();
    setAddingRule(true);
    setError(null);
    setNotice(null);
    try {
      const postalPrefixes = rulePostalRaw
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await authFetch('/api/seller/cod-coverage', {
        method: 'POST',
        body: JSON.stringify({
          countryCode: ruleCountry,
          regionState: ruleRegion.trim(),
          city: ruleCity.trim(),
          postalPrefixes,
          shippingProvider: ruleProvider,
          isActive: true,
          notes: ruleNotes.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to add coverage rule.');
      setCoverage((prev) => [data.coverage, ...prev]);
      setRuleRegion('');
      setRuleCity('');
      setRulePostalRaw('');
      setRuleNotes('');
      setNotice('New COD delivery coverage rule added.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add coverage rule.');
    } finally {
      setAddingRule(false);
    }
  };

  const handleToggleRule = async (rule: CoverageRule) => {
    setError(null);
    try {
      const res = await authFetch(`/api/seller/cod-coverage/${rule.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !rule.isActive }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update rule.');
      setCoverage((prev) => prev.map((r) => (r.id === rule.id ? data.coverage : r)));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to toggle coverage rule.');
    }
  };

  const handleDeleteRule = async (id: number) => {
    setError(null);
    try {
      const res = await authFetch(`/api/seller/cod-coverage/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not delete rule.');
      setCoverage((prev) => prev.filter((r) => r.id !== id));
      setNotice('COD coverage rule removed.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete coverage rule.');
    }
  };

  const handleRunTest = async (e: FormEvent) => {
    e.preventDefault();
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const res = await authFetch('/api/seller/cod-test', {
        method: 'POST',
        body: JSON.stringify({
          countryCode: testCountry,
          regionState: testRegion.trim(),
          city: testCity.trim(),
          postalCode: testPostal.trim(),
          shippingMethod: testMethod,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Unable to run address test.');
      setTestResult(data.result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to test address.');
    } finally {
      setTesting(false);
    }
  };

  if (loading) {
    return (
      <div className="vintora-surface p-8 text-sm text-[#706256]">
        Loading seller origin &amp; Cash on Delivery rules…
      </div>
    );
  }

  if (!settings) {
    return (
      <div className="vintora-surface p-8 text-sm text-[#8E2D24]">
        {error || 'Unable to load COD settings.'}
      </div>
    );
  }

  const activeProvider = providers.find((p) => p.id === settings.codShippingProvider);
  const activeCoverageCount = coverage.filter((r) => r.isActive).length;

  return (
    <div className="space-y-6">
      {error && (
        <div className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#8E2D24]/35 bg-[#F9EFEE] text-xs text-[#8E2D24]">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 p-3.5 rounded-[4px] border border-[#2C5E3B]/35 bg-[#EEF6F0] text-xs text-[#1F4A2C]">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {/* Origin & Master COD Policy */}
      <form onSubmit={handleSaveSettings} className="vintora-surface p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E6DDD0] pb-4">
          <div>
            <p className="vintora-kicker">Location-Based Payment Enforcement</p>
            <h2 className="mt-1 font-display text-2xl text-[#16120F]">
              Origin &amp; Cash on Delivery Policy
            </h2>
            <p className="text-xs text-[#64574B] mt-1 max-w-2xl leading-relaxed">
              Cash on Delivery defaults to <strong>OFF</strong> and never expands automatically to your entire country. Buyers only see COD when your storefront enables it, an explicit active coverage rule matches their delivery city/postal code, and your courier supports COD.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-[4px] text-xs font-semibold border ${
              settings.codEnabled && activeCoverageCount > 0
                ? 'bg-[#EEF6F0] text-[#1F4A2C] border-[#2C5E3B]/35'
                : 'bg-[#F4EFE6] text-[#64574B] border-[#DCD2C2]'
            }`}
          >
            {settings.codEnabled
              ? activeCoverageCount > 0
                ? `COD Active (${activeCoverageCount} rule${activeCoverageCount === 1 ? '' : 's'})`
                : 'COD Enabled · No Coverage Rules'
              : 'COD Disabled (Pre-Paid Only)'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="vintora-label">Origin Country</label>
            <select
              value={settings.countryCode}
              onChange={(e) => setSettings({ ...settings, countryCode: e.target.value })}
              className="vintora-input"
            >
              {COUNTRY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="vintora-label">State / Province / Region</label>
            <input
              value={settings.regionState}
              onChange={(e) => setSettings({ ...settings, regionState: e.target.value })}
              className="vintora-input"
              placeholder="e.g., Sindh"
            />
          </div>
          <div>
            <label className="vintora-label">Dispatch City</label>
            <input
              required
              value={settings.city}
              onChange={(e) => setSettings({ ...settings, city: e.target.value })}
              className="vintora-input"
              placeholder="e.g., Karachi"
            />
          </div>
          <div>
            <label className="vintora-label">Origin Postal Code</label>
            <input
              value={settings.postalCode}
              onChange={(e) => setSettings({ ...settings, postalCode: e.target.value })}
              className="vintora-input"
              placeholder="e.g., 75500"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <label className="flex items-start gap-3 p-4 rounded-[6px] border border-[#DCD2C2] bg-[#FAF6F0] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.codEnabled}
              onChange={(e) => setSettings({ ...settings, codEnabled: e.target.checked })}
              className="mt-1 accent-[#4A1F24]"
            />
            <div>
              <p className="text-sm font-semibold text-[#16120F]">Enable Cash on Delivery (COD)</p>
              <p className="text-xs text-[#64574B] mt-0.5 leading-relaxed">
                Allows checkout COD only for addresses matching at least one active rule below.
              </p>
            </div>
          </label>

          <label className="flex items-start gap-3 p-4 rounded-[6px] border border-[#DCD2C2] bg-[#FAF6F0] cursor-pointer">
            <input
              type="checkbox"
              checked={settings.codCrossBorderEnabled}
              onChange={(e) =>
                setSettings({ ...settings, codCrossBorderEnabled: e.target.checked })
              }
              className="mt-1 accent-[#4A1F24]"
            />
            <div>
              <p className="text-sm font-semibold text-[#16120F] flex items-center gap-1.5">
                Allow Cross-Border COD
                <ShieldAlert className="w-3.5 h-3.5 text-[#8A653A]" />
              </p>
              <p className="text-xs text-[#64574B] mt-0.5 leading-relaxed">
                Default OFF. Even when enabled, built-in carriers do not support international COD collection and will block cross-border COD orders.
              </p>
            </div>
          </label>
        </div>

        <div className="space-y-2">
          <label className="vintora-label">Default COD Shipping Provider</label>
          <select
            value={settings.codShippingProvider}
            onChange={(e) =>
              setSettings({ ...settings, codShippingProvider: e.target.value })
            }
            className="vintora-input max-w-xl"
          >
            {providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          {activeProvider && (
            <div className="p-3 rounded-[4px] bg-[#EFE9DF] border border-[#DCD2C2] text-xs text-[#4E433A] flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <Truck className="w-3.5 h-3.5 text-[#8A653A]" />
                {activeProvider.supportedCodCountries.length === 0
                  ? 'COD not supported by this carrier'
                  : activeProvider.supportedCodCountries.includes('ALL_DOMESTIC')
                    ? `Domestic COD only (${settings.countryCode})`
                    : `Domestic COD: ${activeProvider.supportedCodCountries.join(', ')}`}
              </span>
              <span className="text-[#706256]">
                {activeProvider.requiresEnvKey
                  ? activeProvider.liveApiConfigured
                    ? `Live API key configured (${activeProvider.requiresEnvKey})`
                    : `Live API inactive — ${activeProvider.requiresEnvKey} not configured`
                  : activeProvider.note}
              </span>
            </div>
          )}
        </div>

        <button type="submit" disabled={saving} className="vintora-btn-primary px-6 py-2.5">
          {saving ? 'Saving Policy…' : 'Save Origin & COD Policy'}
        </button>
      </form>

      {/* Coverage Rules */}
      <div className="vintora-surface p-6 sm:p-8 space-y-5">
        <div>
          <p className="vintora-kicker">Explicit Delivery Zones</p>
          <h3 className="mt-1 font-display text-xl text-[#16120F]">
            COD Coverage Areas ({coverage.length})
          </h3>
          <p className="text-xs text-[#64574B] mt-1">
            Add each city or postal zone where your courier collects cash. Leave postal codes blank to cover the entire city. Formats supported: exact (<code className="font-mono">75500</code>), prefix wildcard (<code className="font-mono">75*</code>), or range (<code className="font-mono">74000-75999</code>).
          </p>
        </div>

        <form
          onSubmit={handleAddRule}
          className="p-4 rounded-[6px] border border-[#DCD2C2] bg-[#FAF6F0] space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="vintora-label">Country</label>
              <select
                value={ruleCountry}
                onChange={(e) => setRuleCountry(e.target.value)}
                className="vintora-input"
              >
                {COUNTRY_LIST.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name} ({c.code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="vintora-label">State / Region (Opt.)</label>
              <input
                value={ruleRegion}
                onChange={(e) => setRuleRegion(e.target.value)}
                className="vintora-input"
                placeholder="e.g., Sindh"
              />
            </div>
            <div>
              <label className="vintora-label">City</label>
              <input
                value={ruleCity}
                onChange={(e) => setRuleCity(e.target.value)}
                className="vintora-input"
                placeholder="e.g., Karachi"
              />
            </div>
            <div>
              <label className="vintora-label">Postal Patterns (Opt.)</label>
              <input
                value={rulePostalRaw}
                onChange={(e) => setRulePostalRaw(e.target.value)}
                className="vintora-input"
                placeholder="75*, 74000-75999"
              />
            </div>
            <div>
              <label className="vintora-label">Shipping Provider</label>
              <select
                value={ruleProvider}
                onChange={(e) => setRuleProvider(e.target.value)}
                className="vintora-input"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="vintora-label">Internal Note (Optional)</label>
              <input
                value={ruleNotes}
                onChange={(e) => setRuleNotes(e.target.value)}
                className="vintora-input"
                placeholder="e.g., Same-day rider zone, max order value policy"
              />
            </div>
            <button type="submit" disabled={addingRule} className="vintora-btn-gold px-5 py-2.5 shrink-0">
              <Plus className="w-4 h-4" />
              {addingRule ? 'Adding…' : 'Add Coverage Area'}
            </button>
          </div>
        </form>

        {coverage.length === 0 ? (
          <div className="p-6 text-center rounded-[6px] border border-dashed border-[#C9B9A2] text-xs text-[#706256]">
            No COD coverage rules configured. Cash on Delivery is strictly unavailable for all buyer addresses until you add at least one active zone.
          </div>
        ) : (
          <div className="overflow-x-auto border border-[#DCD2C2] rounded-[6px]">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EFE9DF] text-[#5B4F44] uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3">Postal Scope</th>
                  <th className="py-2.5 px-3">Carrier</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6DDD0] bg-[#FCFBF8]">
                {coverage.map((rule) => {
                  const provLabel =
                    providers.find((p) => p.id === rule.shippingProvider)?.label ??
                    rule.shippingProvider;
                  return (
                    <tr key={rule.id}>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-[#16120F]">
                          {rule.city || 'Postal-only zone'}, {rule.countryCode}
                        </div>
                        {rule.regionState && (
                          <div className="text-[11px] text-[#706256]">{rule.regionState}</div>
                        )}
                        {rule.notes && (
                          <div className="text-[11px] text-[#8A7866] mt-0.5">{rule.notes}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-[#4E433A]">
                        {rule.postalPrefixes.length > 0
                          ? rule.postalPrefixes.join(', ')
                          : 'All postal codes in city'}
                      </td>
                      <td className="py-3 px-3 text-[#4E433A]">{provLabel}</td>
                      <td className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleToggleRule(rule)}
                          className={`px-2.5 py-1 rounded-[4px] font-semibold border transition-colors ${
                            rule.isActive
                              ? 'bg-[#EEF6F0] text-[#1F4A2C] border-[#2C5E3B]/35'
                              : 'bg-[#F4EFE6] text-[#706256] border-[#DCD2C2]'
                          }`}
                        >
                          {rule.isActive ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="py-3 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteRule(rule.id)}
                          className="inline-flex items-center gap-1 text-[#8E2D24] hover:underline font-medium"
                          aria-label={`Delete coverage rule ${rule.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Address Self-Test */}
      <form onSubmit={handleRunTest} className="vintora-surface p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-2.5">
          <MapPin className="w-5 h-5 text-[#8A653A] shrink-0 mt-0.5" />
          <div>
            <h3 className="font-display text-xl text-[#16120F]">Test Buyer Address Eligibility</h3>
            <p className="text-xs text-[#64574B] mt-0.5">
              Runs the exact server-side checkout rules against your saved settings and coverage rows.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="vintora-label">Country</label>
            <select
              value={testCountry}
              onChange={(e) => setTestCountry(e.target.value)}
              className="vintora-input"
            >
              {COUNTRY_LIST.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="vintora-label">Region / State</label>
            <input
              value={testRegion}
              onChange={(e) => setTestRegion(e.target.value)}
              className="vintora-input"
              placeholder="Optional"
            />
          </div>
          <div>
            <label className="vintora-label">City</label>
            <input
              required
              value={testCity}
              onChange={(e) => setTestCity(e.target.value)}
              className="vintora-input"
              placeholder="e.g., Karachi"
            />
          </div>
          <div>
            <label className="vintora-label">Postal Code</label>
            <input
              value={testPostal}
              onChange={(e) => setTestPostal(e.target.value)}
              className="vintora-input"
              placeholder="e.g., 75500"
            />
          </div>
          <div>
            <label className="vintora-label">Shipping Method</label>
            <select
              value={testMethod}
              onChange={(e) => setTestMethod(e.target.value as 'standard' | 'express')}
              className="vintora-input"
            >
              <option value="standard">Standard</option>
              <option value="express">Express</option>
            </select>
          </div>
        </div>

        <button type="submit" disabled={testing} className="vintora-btn-secondary px-5 py-2">
          {testing ? 'Checking…' : 'Check COD Eligibility'}
        </button>

        {testResult && (
          <div
            className={`p-4 rounded-[6px] border text-xs flex items-start gap-2.5 ${
              testResult.eligible
                ? 'border-[#2C5E3B]/35 bg-[#EEF6F0] text-[#1F4A2C]'
                : 'border-[#8E2D24]/35 bg-[#F9EFEE] text-[#8E2D24]'
            }`}
          >
            {testResult.eligible ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div>
              <p className="font-semibold">
                {testResult.eligible ? 'COD Eligible' : 'COD Unavailable'} ({testResult.reasonCode})
              </p>
              <p className="mt-0.5 leading-relaxed">{testResult.message}</p>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
