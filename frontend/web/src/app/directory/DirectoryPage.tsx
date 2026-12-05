import type { Language, Service } from '@safe-path/shared';
import { useEffect, useMemo, useState } from 'react';
import { createApiClient } from '../../lib/api.js';
import {
  detectTimezoneLocation,
  ETHIOPIA_SUPPORT_RESOURCES,
  findNearestSupportResource,
  type GeoCoords,
  type SupportCategory,
} from '../data/ethiopiaSupport.js';

type FilterTab = 'all' | SupportCategory;

export function DirectoryPage({
  language = 'en',
  onRouteToOrg,
}: {
  language?: Language;
  onRouteToOrg?: (serviceId: string) => void;
}) {
  const isAm = language === 'am';
  const [category, setCategory] = useState<FilterTab>('all');
  const [region, setRegion] = useState('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [coords, setCoords] = useState<GeoCoords | null>(null);
  const [apiServices, setApiServices] = useState<Service[]>([]);
  const [apiFallback, setApiFallback] = useState(false);

  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => undefined,
      { timeout: 4000, maximumAge: 600000 },
    );
  }, []);

  const nearestMatch = findNearestSupportResource({
    coords,
    locationText: detectTimezoneLocation(),
    category: 'one_stop_center',
  });

  useEffect(() => {
    let mounted = true;
    const client = createApiClient({
      onFallback: () => {
        if (mounted) setApiFallback(true);
      },
    });
    client
      .listServices({ limit: 50 })
      .then((res) => {
        if (mounted) setApiServices(res.items);
      })
      .catch(() => {
        if (mounted) setApiFallback(true);
      });
    return () => {
      mounted = false;
    };
  }, []);

  const liveById = useMemo(() => {
    const map = new Map<string, Service>();
    for (const svc of apiServices) {
      map.set(svc.id, svc);
    }
    return map;
  }, [apiServices]);

  const knownIds = useMemo(() => new Set(ETHIOPIA_SUPPORT_RESOURCES.map((item) => item.id)), []);

  const extraRegisteredServices = useMemo(
    () =>
      apiServices.filter(
        (svc) =>
          !knownIds.has(svc.id) &&
          !svc.id.startsWith('svc-synth-') &&
          !svc.id.startsWith('svc-synthetic-'),
      ),
    [apiServices, knownIds],
  );

  const regions = ['all', ...Array.from(new Set(ETHIOPIA_SUPPORT_RESOURCES.map((r) => r.region)))];
  const filtered = ETHIOPIA_SUPPORT_RESOURCES.filter(
    (r) =>
      (category === 'all' || r.category === category) && (region === 'all' || r.region === region),
  );
  const visible = [...filtered].sort((a, b) => {
    if (a.id === nearestMatch.resource.id) return -1;
    if (b.id === nearestMatch.resource.id) return 1;
    return 0;
  });

  const tabs: Array<[FilterTab, string]> = isAm
    ? [
        ['all', 'ሁሉም በኢትዮጵያ'],
        ['one_stop_center', 'One-Stop ማዕከላት'],
        ['girls_women_org', 'የሴቶች እና ልጃገረዶች ድጋፍ'],
        ['helpline', 'ነጻ የእርዳታ መስመሮች'],
      ]
    : [
        ['all', 'All in Ethiopia'],
        ['one_stop_center', 'One-Stop Centers'],
        ['girls_women_org', 'Girls & Women Support'],
        ['helpline', 'Toll-Free & Helplines'],
      ];

  return (
    <section aria-label="Ethiopia support directory">
      <div className="sp-support-head">
        <div className="banner-row">
          <h1>{isAm ? 'የኢትዮጵያ የድጋፍ እና One-Stop ማዕከላት' : 'Ethiopia Support & One-Stop Centers'}</h1>
          <span className="badge warn">SYNTHETIC DEMO DATA</span>
          {apiServices.length > 0 && (
            <span className="badge">
              {apiFallback ? 'OFFLINE FALLBACK' : 'LIVE CAPACITY SYNCED'}
            </span>
          )}
        </div>
        <p className="notice">
          {isAm
            ? 'በመላው ኢትዮጵያ የሚገኙ ሚስጥራዊ One-Stop ማዕከላት፣ የደህንነት መጠለያዎች እና የሴቶችና ልጃገረዶች የድጋፍ ድርጅቶች።'
            : 'Confidential One-Stop Centers, safe houses, and women & girls support organizations registered in the Safe Path network.'}
        </p>
      </div>

      <div className="sp-filter-row">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={`sp-filter-pill${category === key ? ' active' : ''}`}
            onClick={() => setCategory(key)}
          >
            {label}
          </button>
        ))}

        <select
          aria-label="Filter by region"
          className="lang-select"
          value={region}
          onChange={(e) => setRegion(e.target.value)}
        >
          {regions.map((reg) => (
            <option key={reg} value={reg}>
              {reg === 'all' ? (isAm ? 'ሁሉም ክልሎች' : 'All regions') : reg}
            </option>
          ))}
        </select>
      </div>

      <div className="sp-support-list">
        {visible.map((item) => {
          const isExpanded = expandedId === item.id;
          const live = liveById.get(item.id);
          const normalizedPhone = (item.phone ?? '').replace(/\s+/g, '');
          const isVerifiedPublicHelpline =
            normalizedPhone === '7711' ||
            normalizedPhone === '991' ||
            normalizedPhone === '+251115508394';
          return (
            <article key={item.id} className="sp-support-row">
              <div className="sp-support-main">
                <div className="banner-row" style={{ gap: '6px', flexWrap: 'wrap' }}>
                  <span className="sp-support-eyebrow">
                    {item.category === 'one_stop_center'
                      ? isAm
                        ? 'ONE-STOP ማዕከል'
                        : 'ONE-STOP CENTER'
                      : item.category === 'helpline'
                        ? isAm
                          ? 'የኢትዮጵያ እርዳታ መስመር'
                          : 'ETHIOPIA HELPLINE'
                        : isAm
                          ? 'የሴቶች እና ልጃገረዶች ድጋፍ'
                          : 'GIRLS & WOMEN SUPPORT'}
                    {' · '}
                    {item.region.toUpperCase()}
                    {live ? ` · ${live.capacity_status.toUpperCase()}` : ''}
                    {live?.verified_by ? ' · VERIFIED' : ''}
                  </span>
                  {isVerifiedPublicHelpline ? (
                    <span className="badge">PUBLIC VERIFIED HELPLINE</span>
                  ) : (
                    <span className="badge warn">SYNTHETIC DEMO DATA</span>
                  )}
                </div>
                {item.id === nearestMatch.resource.id && (
                  <span className="sp-nearest-pill">Nearest to {nearestMatch.cityLabel}</span>
                )}
                <h2>{isAm ? item.nameAm : item.name}</h2>
                <p>{isAm ? item.servicesAm : item.services}</p>
                {isExpanded && (
                  <p className="hint">
                    <strong>{isAm ? 'English:' : 'Amharic:'}</strong>{' '}
                    {isAm
                      ? `${item.name} — ${item.services}`
                      : `${item.nameAm} — ${item.servicesAm}`}
                  </p>
                )}
              </div>

              <div className="sp-support-meta">
                <span>
                  <strong>{isAm ? 'አድራሻ፦' : 'Location:'}</strong> {item.city}
                </span>
                <span>
                  <strong>{isAm ? 'ቋንቋዎች፦' : 'Languages:'}</strong> {item.languages}
                </span>
              </div>

              <div className="sp-support-actions">
                {onRouteToOrg && (
                  <button
                    type="button"
                    className="sp-call-pill"
                    onClick={() => onRouteToOrg(item.id)}
                  >
                    Send encrypted report →
                  </button>
                )}
                {item.phone && (
                  <a className="sp-outline-pill" href={`tel:${item.phone.replace(/\s+/g, '')}`}>
                    {isAm ? `ደውል ${item.phone}` : `Call ${item.phone}`}
                  </a>
                )}
                {item.website && (
                  <a
                    className="sp-outline-pill"
                    href={item.website}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {isAm ? 'ድረ-ገጽ ክፈት' : 'Visit website'}
                  </a>
                )}
                {!item.phone && !item.website && (
                  <button
                    type="button"
                    className="sp-outline-pill"
                    onClick={() => setExpandedId(isExpanded ? null : item.id)}
                  >
                    {isAm
                      ? isExpanded
                        ? 'ዝርዝር ደብቅ'
                        : 'ዝርዝር ይመልከቱ'
                      : isExpanded
                        ? 'Hide details'
                        : 'View details'}
                  </button>
                )}
              </div>
            </article>
          );
        })}

        {category === 'all' &&
          extraRegisteredServices.map((svc) => (
            <article key={svc.id} className="sp-support-row">
              <div className="sp-support-main">
                <div className="banner-row" style={{ gap: '6px', flexWrap: 'wrap' }}>
                  <span className="sp-support-eyebrow">
                    {svc.type.toUpperCase()} · {svc.region.toUpperCase()} · CAPACITY:{' '}
                    {svc.capacity_status.toUpperCase()}
                    {svc.verified_by ? ` · VERIFIED (${svc.verified_by})` : ' · PENDING REVIEW'}
                  </span>
                  <span className="badge warn">SYNTHETIC DEMO DATA</span>
                </div>
                <h2>{svc.names.en}</h2>
                <p>
                  {svc.zone} / {svc.woreda} · {svc.hours}
                </p>
              </div>

              <div className="sp-support-meta">
                <span>
                  <strong>Region:</strong> {svc.region}
                </span>
                <span>
                  <strong>Tel:</strong> {svc.phone_public}
                </span>
              </div>

              <div className="sp-support-actions">
                {onRouteToOrg && (
                  <button
                    type="button"
                    className="sp-call-pill"
                    onClick={() => onRouteToOrg(svc.id)}
                  >
                    Send encrypted report →
                  </button>
                )}
              </div>
            </article>
          ))}
      </div>
    </section>
  );
}
