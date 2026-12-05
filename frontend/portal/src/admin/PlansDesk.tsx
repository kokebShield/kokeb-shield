import type { FeatureItem, PlanItem } from '@safe-path/shared';
import { Button, Card } from '@safe-path/ui';
import { useCallback, useEffect, useState } from 'react';
import { licensingApi } from '../lib/licensingApi.js';

const DEMO_PLANS: PlanItem[] = [
  {
    id: '00000000-0000-4000-8000-000000000201',
    key: 'starter',
    name: 'Starter Partner Plan',
    yearlyPriceEtb: 45000,
    active: true,
    featureKeys: ['partner_portal', 'referral_passport', 'live_capacity'],
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    key: 'standard',
    name: 'Standard NGO Plan',
    yearlyPriceEtb: 131200,
    active: true,
    featureKeys: ['partner_portal', 'referral_passport', 'live_capacity', 'consultant_desk'],
  },
];

const DEMO_FEATURES: FeatureItem[] = [
  {
    id: '00000000-0000-4000-8000-000000000301',
    key: 'partner_portal',
    name: 'Partner Portal Access',
    description: 'Role-gated intake and capacity dashboard.',
  },
  {
    id: '00000000-0000-4000-8000-000000000302',
    key: 'referral_passport',
    name: 'Tell-Once Referral Passports',
    description: 'Zero-knowledge passport redemption & two-way encrypted thread.',
  },
];

export function PlansDesk() {
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [features, setFeatures] = useState<FeatureItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [priceEtb, setPriceEtb] = useState(131200);
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(['partner_portal']);

  const load = useCallback(async () => {
    try {
      setError(null);
      const res = await licensingApi.listPlansAdmin();
      setPlans(res.plans);
      setFeatures(res.features);
    } catch {
      setPlans((prev) => (prev.length > 0 ? prev : DEMO_PLANS));
      setFeatures((prev) => (prev.length > 0 ? prev : DEMO_FEATURES));
      setError(null);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleFeat = (fKey: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(fKey) ? prev.filter((k) => k !== fKey) : [...prev, fKey],
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setError(null);
      await licensingApi.upsertPlanAdmin({
        key: key.trim().toLowerCase(),
        name: name.trim(),
        yearlyPriceEtb: Number(priceEtb),
        active: true,
        featureKeys: selectedFeatures,
      });
      setKey('');
      setName('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save plan');
    }
  };

  return (
    <section aria-label="Plans and features management" className="space-y-4">
      <header>
        <p className="text-xs font-semibold uppercase tracking-wide opacity-75">
          ADMIN · PLANS &amp; FEATURE ENTITLEMENTS
        </p>
        <h1 className="text-2xl font-bold mt-1">Plans &amp; Configurable Features</h1>
      </header>

      {error && (
        <p className="rounded border border-[#8c3b32] bg-[#8c3b32]/15 p-3 text-sm" role="alert">
          {error}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {plans.map((p) => (
          <Card key={p.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold">{p.name}</h2>
                <p className="text-sm opacity-80">
                  Key: <code>{p.key}</code> ·{' '}
                  <strong>{p.yearlyPriceEtb.toLocaleString()} ETB / yr</strong>
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setKey(p.key);
                  setName(p.name);
                  setPriceEtb(p.yearlyPriceEtb);
                  setSelectedFeatures(p.featureKeys);
                }}
              >
                Edit
              </Button>
            </div>
            <ul className="text-sm mt-2 space-y-1">
              {p.featureKeys.map((fk) => (
                <li key={fk}>✓ {fk}</li>
              ))}
            </ul>
          </Card>
        ))}
      </div>

      <Card>
        <h2 className="text-lg font-semibold mb-3">Create or Update Plan</h2>
        <form onSubmit={(e) => void handleSave(e)} className="space-y-3">
          <div className="grid gap-3 md:grid-cols-3">
            <input
              className="org-input"
              placeholder="Plan key (e.g. standard)"
              required
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <input
              className="org-input"
              placeholder="Plan display name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input
              className="org-input"
              type="number"
              min={0}
              placeholder="Yearly price (ETB)"
              required
              value={priceEtb}
              onChange={(e) => setPriceEtb(Number(e.target.value))}
            />
          </div>
          <div className="grid gap-2 md:grid-cols-2">
            {features.map((f) => (
              <label key={f.id} className="flex items-start gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedFeatures.includes(f.key)}
                  onChange={() => toggleFeat(f.key)}
                />
                <span>
                  <strong>{f.name}</strong> ({f.key})
                </span>
              </label>
            ))}
          </div>
          <Button type="submit">Save Plan</Button>
        </form>
      </Card>
    </section>
  );
}
