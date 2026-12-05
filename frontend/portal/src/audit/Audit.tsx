import type { AuditLogItem, StaffProfile } from '@safe-path/shared';
import { Eyebrow } from '@safe-path/ui';
import { useEffect, useState } from 'react';
import { PortalApiError, portalApi } from '../lib/portalApi.js';

const DEMO_AUDIT_ITEMS: AuditLogItem[] = [
  {
    id: 'b0000001-0000-4000-8000-000000000001',
    actorStaffId: null,
    action: 'passport.issued',
    objectType: 'passport',
    objectId: 'KP72M4',
    at: '2026-12-04T09:15:00.000Z',
  },
  {
    id: 'b0000001-0000-4000-8000-000000000002',
    actorStaffId: 'c0000001-0000-4000-8000-000000000002',
    action: 'referral.created',
    objectType: 'referral',
    objectId: 'ref-gandhi-awsad',
    at: '2026-12-04T09:30:00.000Z',
  },
  {
    id: 'b0000001-0000-4000-8000-000000000003',
    actorStaffId: 'c0000001-0000-4000-8000-000000000001',
    action: 'capacity.updated',
    objectType: 'service',
    objectId: 'gandhi-osc',
    at: '2026-12-04T10:05:00.000Z',
  },
];

export function Audit({ staff }: { staff?: StaffProfile }) {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const isDemoMode = Boolean(staff?.id.startsWith('demo-'));

  useEffect(() => {
    setError('');
    if (isDemoMode) {
      setItems(DEMO_AUDIT_ITEMS);
      setTotal(DEMO_AUDIT_ITEMS.length);
      return;
    }
    portalApi
      .getAudit(page, 25)
      .then((res) => {
        setItems(res.items);
        setTotal(res.total);
      })
      .catch((err) => {
        if (staff) {
          setError(err instanceof PortalApiError ? err.message : 'Unable to load audit log');
        } else {
          setItems(DEMO_AUDIT_ITEMS);
          setTotal(DEMO_AUDIT_ITEMS.length);
        }
      });
  }, [isDemoMode, page, staff]);

  return (
    <div className="grid gap-4">
      <header>
        <Eyebrow>Audit</Eyebrow>
        <h1 className="font-display text-2xl">Events, not people</h1>
        <p className="mt-2 text-muted">
          Event metadata only (zero payloads, auto-purged after 7 days). Total rows: {total}.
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
              <th>Actor</th>
              <th>Action</th>
              <th>Object</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={4}>No audit entries on this page.</td>
              </tr>
            ) : (
              items.map((row) => (
                <tr key={row.id}>
                  <td data-label="Time">{new Date(row.at).toLocaleString()}</td>
                  <td data-label="Actor" className="font-mono text-xs">
                    {row.actorStaffId ?? 'anonymous'}
                  </td>
                  <td data-label="Action">{row.action}</td>
                  <td data-label="Object">
                    {row.objectType}: {row.objectId}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex gap-2">
        <button
          type="button"
          disabled={page <= 1}
          className="min-h-tap border border-border px-3"
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page * 25 >= total}
          className="min-h-tap border border-border px-3"
          onClick={() => setPage((p) => p + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
