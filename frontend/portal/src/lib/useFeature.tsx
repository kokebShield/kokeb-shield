import type { LicenceFeatureState, StaffProfile } from '@safe-path/shared';
import { Card } from '@safe-path/ui';
import { useEffect, useState } from 'react';
import { licensingApi } from './licensingApi.js';

export function hasFeature(features: readonly LicenceFeatureState[], featureKey: string): boolean {
  const found = features.find((f) => f.key === featureKey);
  return Boolean(found?.enabled);
}

export function useOrgFeatureGate(staff: StaffProfile, featureKey: string) {
  const [allowed, setAllowed] = useState(true);
  const [loading, setLoading] = useState(Boolean(staff.organizationId));

  useEffect(() => {
    if (!staff.organizationId || staff.role === 'admin' || staff.id.startsWith('demo-')) {
      setAllowed(true);
      setLoading(false);
      return;
    }
    let mounted = true;
    licensingApi
      .getOrgLicence()
      .then((detail) => {
        if (mounted) {
          setAllowed(hasFeature(detail.features, featureKey));
        }
      })
      .catch(() => {
        if (mounted) setAllowed(false);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [featureKey, staff.id, staff.organizationId, staff.role]);

  return { allowed, loading };
}

export function FeatureLockedBanner({ featureLabel }: { featureLabel: string }) {
  return (
    <Card>
      <div className="space-y-2" role="status">
        <span className="inline-block rounded bg-[#9a6b12] px-2 py-0.5 text-xs font-semibold text-white">
          Feature Locked
        </span>
        <h2 className="text-lg font-bold">{featureLabel}</h2>
        <p className="text-sm opacity-85">
          Activate with your licence. Your organization&apos;s existing case data remains readable,
          but this feature requires an active Partner Licence entitlement.
        </p>
      </div>
    </Card>
  );
}
