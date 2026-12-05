import type { StaffAlertItem, StaffProfile } from '@safe-path/shared';
import { Badge, Eyebrow } from '@safe-path/ui';
import { useCallback, useEffect, useState } from 'react';
import { PortalApiError, portalApi } from '../lib/portalApi.js';

const DEMO_ALERTS: StaffAlertItem[] = [
  {
    id: 'a0000001-0000-4000-8000-000000000001',
    kind: 'checkin',
    regionCoarse: 'Addis Ababa (Bole)',
    status: 'open',
    createdAt: '2026-12-04T09:20:00.000Z',
  },
  {
    id: 'a0000001-0000-4000-8000-000000000002',
    kind: 'sos',
    regionCoarse: 'Adama',
    status: 'acknowledged',
    createdAt: '2026-12-04T08:10:00.000Z',
  },
  {
    id: 'a0000001-0000-4000-8000-000000000003',
    kind: 'duress',
    regionCoarse: 'Hawassa',
    status: 'resolved',
    createdAt: '2026-12-03T17:45:00.000Z',
  },
];

export function Alerts({ staff, refreshKey = 0 }: { staff?: StaffProfile; refreshKey?: number }) {
  const [items, setItems] = useState<StaffAlertItem[]>([]);
  const [error, setError] = useState('');
  const isDemoMode = Boolean(staff?.id.startsWith('demo-'));

  const loadAlerts = useCallback(async () => {
    setError('');
    if (isDemoMode) {
      setItems((prev) => (prev.length > 0 ? prev : DEMO_ALERTS));
      return;
    }
    try {
      const res = await portalApi.listAlerts();
      setItems(res.items);
    } catch (err) {
      if (staff) {
        setError(err instanceof PortalApiError ? err.message : 'Unable to load alerts');
      } else {
        setItems(DEMO_ALERTS);
      }
    }
  }, [isDemoMode, staff]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts, refreshKey]);

  async function updateStatus(id: string, status: 'acknowledged' | 'resolved') {
    setError('');
    if (isDemoMode) {
      setItems((prev) => prev.map((a) => (a.id === id ? { ...a, status } : a)));
      return;
    }
    try {
      await portalApi.updateAlertStatus(id, status);
      await loadAlerts();
    } catch (err) {
      setError(err instanceof PortalApiError ? err.message : 'Failed to update alert');
    }
  }

  return (
    <div className="grid gap-4">
      <header>
        <Eyebrow>Alerts</Eyebrow>
        <h1 className="font-display text-2xl">Coarse responder alerts</h1>
        <p className="mt-2 text-muted">
          Coarse region and alert kind only. No GPS coordinates, phone numbers, or automatic police
          dispatch.
        </p>
      </header>

      {error ? (
        <p role="alert" className="text-[#c0392b]">
          {error}
        </p>
      ) : null}

      <div className="portal-table-wrap">
        <table className="portal-table">
          <thead>
            <tr>
              <th>Time</th>
              <th>Kind</th>
              <th>Coarse Region</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={5}>No coarse alerts recorded.</td>
              </tr>
            ) : (
              items.map((alert) => (
                <tr key={alert.id}>
                  <td data-label="Time">{new Date(alert.createdAt).toLocaleString()}</td>
                  <td data-label="Kind">{alert.kind}</td>
                  <td data-label="Coarse Region">{alert.regionCoarse}</td>
                  <td data-label="Status">
                    <Badge tone={alert.status === 'open' ? 'danger' : 'info'}>{alert.status}</Badge>
                  </td>
                  <td data-label="Actions" className="flex flex-wrap gap-2">
                    {alert.status === 'open' && (
                      <button
                        type="button"
                        className="border border-border px-2 py-1 text-sm"
                        onClick={() => void updateStatus(alert.id, 'acknowledged')}
                      >
                        Acknowledge
                      </button>
                    )}
                    {alert.status !== 'resolved' && (
                      <button
                        type="button"
                        className="border border-border px-2 py-1 text-sm"
                        onClick={() => void updateStatus(alert.id, 'resolved')}
                      >
                        Resolve
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
