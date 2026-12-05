import type { GapsResponse, StaffProfile } from '@safe-path/shared';
import { Badge, Button, Eyebrow } from '@safe-path/ui';
import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { PortalApiError, portalApi } from '../lib/portalApi.js';

const DEMO_GAPS: GapsResponse = {
  kMin: 5,
  generatedAt: '2026-12-04T10:00:00.000Z',
  cells: [
    { region: 'Addis Ababa', serviceType: 'one_stop_centre', count: 14, suppressed: false },
    { region: 'Addis Ababa', serviceType: 'shelter', count: 8, suppressed: false },
    { region: 'Addis Ababa', serviceType: 'free_legal_aid', count: 6, suppressed: false },
    { region: 'Oromia / Adama', serviceType: 'one_stop_centre', count: 5, suppressed: false },
    { region: 'Sidama / Hawassa', serviceType: 'shelter', count: 3, suppressed: true },
    { region: 'Amhara / Bahir Dar', serviceType: 'psychosocial', count: 2, suppressed: true },
  ],
};

export function Gaps({ staff }: { staff?: StaffProfile }) {
  const [region, setRegion] = useState('');
  const [report, setReport] = useState<GapsResponse | null>(null);
  const [error, setError] = useState('');
  const isDemoMode = Boolean(staff?.id.startsWith('demo-'));

  const loadGaps = useCallback(
    async (regionFilter?: string) => {
      setError('');
      if (isDemoMode) {
        const q = (regionFilter ?? '').trim().toLowerCase();
        const filteredCells = q
          ? DEMO_GAPS.cells.filter((c) => c.region.toLowerCase().includes(q))
          : DEMO_GAPS.cells;
        setReport({ ...DEMO_GAPS, cells: filteredCells });
        return;
      }
      try {
        const res = await portalApi.getGaps(regionFilter);
        setReport(res);
      } catch (err) {
        if (staff) {
          setError(err instanceof PortalApiError ? err.message : 'Unable to load gap report');
        } else {
          setReport(DEMO_GAPS);
        }
      }
    },
    [isDemoMode, staff],
  );

  useEffect(() => {
    void loadGaps();
  }, [loadGaps]);

  function handleFilter(event: FormEvent) {
    event.preventDefault();
    void loadGaps(region);
  }

  return (
    <div className="grid gap-4">
      <header>
        <Eyebrow>Gaps</Eyebrow>
        <h1 className="font-display text-2xl">
          Service demand &amp; k-anonymized gaps (kMin = {report?.kMin ?? 5})
        </h1>
        <p className="mt-2 text-muted">
          Coarse region counts only. Any cell below {report?.kMin ?? 5} is suppressed cleanly.
        </p>
      </header>

      <form className="flex flex-wrap gap-2" onSubmit={handleFilter}>
        <input
          type="text"
          className="min-h-tap border border-border bg-surface px-3"
          placeholder="Optional region filter"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
        />
        <Button type="submit">Filter</Button>
      </form>

      {error ? (
        <p role="alert" className="text-[#c0392b]">
          {error}
        </p>
      ) : null}

      <div className="portal-table-wrap">
        <table className="portal-table">
          <thead>
            <tr>
              <th>Region</th>
              <th>Service Type</th>
              <th>Count</th>
              <th>Privacy</th>
            </tr>
          </thead>
          <tbody>
            {!report || report.cells.length === 0 ? (
              <tr>
                <td colSpan={4}>No gap cells recorded for the selected filter.</td>
              </tr>
            ) : (
              report.cells.map((cell) => (
                <tr key={`${cell.region}-${cell.serviceType}`}>
                  <td data-label="Region">{cell.region}</td>
                  <td data-label="Service Type">{cell.serviceType}</td>
                  <td data-label="Count">
                    {cell.suppressed ? `< ${report.kMin} (suppressed)` : String(cell.count)}
                  </td>
                  <td data-label="Privacy">
                    <Badge tone={cell.suppressed ? 'warning' : 'info'}>
                      {cell.suppressed ? 'Suppressed' : 'Aggregate'}
                    </Badge>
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
