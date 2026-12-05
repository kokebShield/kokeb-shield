import type { CapacityStatus, Service, StaffProfile } from '@safe-path/shared';
import { Badge, Card, Eyebrow } from '@safe-path/ui';
import { useEffect, useState } from 'react';
import { toServiceFallbackList } from '../lib/demoAccounts.js';
import { PortalApiError, portalApi } from '../lib/portalApi.js';
import { FeatureLockedBanner, useOrgFeatureGate } from '../lib/useFeature.js';
import { ROLE_DESK_CONFIG } from '../roleConfig.js';

const CAPACITY_OPTIONS: readonly CapacityStatus[] = ['available', 'limited', 'full', 'paused'];

function getCapacityOptionMeta(
  options: (typeof ROLE_DESK_CONFIG)[StaffProfile['role']]['capacity']['options'],
  status: CapacityStatus,
): { label: string; hint: string } {
  switch (status) {
    case 'available':
      return options.available;
    case 'limited':
      return options.limited;
    case 'full':
      return options.full;
    case 'paused':
      return options.paused;
  }
}

export function Capacity({ staff }: { staff: StaffProfile }) {
  const { allowed } = useOrgFeatureGate(staff, 'live_capacity');
  const [service, setService] = useState<Service | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const roleConfig = ROLE_DESK_CONFIG[staff.role];

  useEffect(() => {
    if (staff.id.startsWith('demo-')) {
      const localSvc =
        toServiceFallbackList().find((s) => s.id === staff.serviceId) ??
        toServiceFallbackList()[0] ??
        null;
      setService(localSvc);
      return;
    }
    portalApi
      .getServiceById(staff.serviceId)
      .then((res) => setService(res.service))
      .catch((err) =>
        setError(err instanceof PortalApiError ? err.message : 'Unable to load service status'),
      );
  }, [staff.id, staff.serviceId]);

  async function changeCapacity(status: CapacityStatus) {
    setError('');
    setMessage('');
    if (staff.id.startsWith('demo-')) {
      setService((prev) => (prev ? { ...prev, capacity_status: status } : prev));
      setMessage(`Updated availability to "${roleConfig.capacity.options[status].label}".`);
      return;
    }
    setSaving(true);
    try {
      const updated = await portalApi.updateCapacity(status);
      setService((prev) => (prev ? { ...prev, capacity_status: updated.capacity_status } : prev));
      setMessage(
        `Updated capacity to "${roleConfig.capacity.options[updated.capacity_status].label}".`,
      );
    } catch (err) {
      setError(err instanceof PortalApiError ? err.message : 'Unable to update capacity');
    } finally {
      setSaving(false);
    }
  }

  if (!allowed) {
    return <FeatureLockedBanner featureLabel="Live Capacity Updates" />;
  }

  return (
    <div className="grid gap-4">
      <header>
        <Eyebrow>{roleConfig.navLabels.capacity}</Eyebrow>
        <h1 className="font-display text-2xl">
          {roleConfig.capacity.heading} — {service?.names.en ?? staff.serviceId}
        </h1>
        <p className="mt-2 text-muted">{roleConfig.capacity.subtitle}</p>
      </header>

      {error ? (
        <p role="alert" className="text-[#c0392b]">
          {error}
        </p>
      ) : null}
      {message ? <p role="status">{message}</p> : null}

      <Card className="grid max-w-2xl gap-4 bg-white">
        <div className="flex items-center gap-2">
          <span>Current published status:</span>
          <Badge tone={service?.capacity_status === 'available' ? 'info' : 'warning'}>
            {service?.capacity_status
              ? getCapacityOptionMeta(roleConfig.capacity.options, service.capacity_status).label
              : 'loading…'}
          </Badge>
        </div>
        <div className="grid gap-2">
          {CAPACITY_OPTIONS.map((option) => {
            const meta = getCapacityOptionMeta(roleConfig.capacity.options, option);
            const active = service?.capacity_status === option;
            return (
              <button
                key={option}
                type="button"
                disabled={saving}
                className={`grid gap-0.5 border p-3 text-left ${
                  active ? 'border-border bg-sage text-on-sage' : 'border-border bg-surface'
                }`}
                onClick={() => void changeCapacity(option)}
              >
                <span className="font-semibold">
                  {meta.label} <span className="text-xs opacity-75">({option})</span>
                </span>
                {meta.hint ? <span className="text-xs opacity-85">{meta.hint}</span> : null}
              </button>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
