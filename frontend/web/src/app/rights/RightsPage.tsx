import { formatLawCitation, pickRightsText, WOMEN_RIGHTS_PACK } from '@safe-path/content';
import type { Language } from '@safe-path/shared';
import { useMemo, useState } from 'react';
import frictionCards from '../../../../../packages/content/friction-cards.json';
import rightsCards from '../../../../../packages/content/rights-cards.json';
import techAbuseCards from '../../../../../packages/content/tech-abuse.json';

type SectionTab = 'situations' | 'myths' | 'gaps' | 'digital';

export function RightsPage({
  language = 'en',
  onOpenSupport,
}: {
  language?: Language;
  onOpenSupport?: () => void;
}) {
  const [selectedLang, setSelectedLang] = useState<Language>(language);
  const [selectedSituationId, setSelectedSituationId] = useState<string>('S1');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState<SectionTab>('situations');

  const pack = WOMEN_RIGHTS_PACK;
  const ui = pack.ui;
  const labels = ui.labels;

  const activeSituation = useMemo(
    () => pack.situations.find((s) => s.id === selectedSituationId) ?? pack.situations[0]!,
    [pack.situations, selectedSituationId],
  );

  const reviewMeta = pack.meta.review_status[selectedLang];
  const isDraftLanguage = reviewMeta?.status !== 'compiled_from_cited_sources';

  const visibleRights = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      return pack.rights.filter((r) => {
        const title = pickRightsText(r.t, selectedLang).toLowerCase();
        const desc = pickRightsText(r.d, selectedLang).toLowerCase();
        const enTitle = r.t.en.toLowerCase();
        return (
          title.includes(q) ||
          desc.includes(q) ||
          enTitle.includes(q) ||
          r.id.toLowerCase().includes(q)
        );
      });
    }
    const idSet = new Set(activeSituation.rights);
    return activeSituation.rights
      .map((id) => pack.rights.find((r) => r.id === id))
      .filter((r): r is NonNullable<typeof r> => Boolean(r && idSet.has(r.id)));
  }, [activeSituation.rights, pack.rights, searchQuery, selectedLang]);

  const situationGaps = useMemo(() => {
    const gapSet = new Set(activeSituation.limits);
    return pack.known_gaps.filter((g) => gapSet.has(g.id));
  }, [activeSituation.limits, pack.known_gaps]);

  const situationSteps = useMemo(() => {
    return activeSituation.steps
      .map((id) => ({ id, step: pack.next_steps[id] }))
      .filter((item): item is { id: string; step: NonNullable<typeof item.step> } =>
        Boolean(item.step),
      );
  }, [activeSituation.steps, pack.next_steps]);

  const digitalGuides = [
    ...rightsCards.map((c) => ({ ...c, group: 'General' })),
    ...techAbuseCards.map((c) => ({ ...c, group: 'Phone & Digital Safety' })),
    ...frictionCards.map((c) => ({ ...c, group: 'Barriers & Practical Tips' })),
  ];

  return (
    <section aria-label="Rights of Women in Ethiopia">
      <div
        className="banner-row"
        style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}
      >
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="badge">{pack.meta.rule}</span>
          {isDraftLanguage && (
            <span className="badge warn">
              DRAFT TRANSLATION · {pack.meta.language_names[selectedLang]}
            </span>
          )}
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <label htmlFor="rights-lang-select" style={{ fontSize: '0.84rem', fontWeight: 600 }}>
            Language:
          </label>
          <select
            id="rights-lang-select"
            className="lang-select"
            value={selectedLang}
            onChange={(e) => setSelectedLang(e.target.value as Language)}
          >
            {pack.meta.languages.map((code) => (
              <option key={code} value={code}>
                {pack.meta.language_names[code]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <h1>{pickRightsText(ui.app_title, selectedLang)}</h1>

      <div className="sp-report-card" role="note" style={{ marginBottom: '12px' }}>
        <p style={{ margin: '0 0 6px' }}>{pickRightsText(ui.disclaimer, selectedLang)}</p>
        <div className="sp-msg-actions" style={{ marginTop: '6px' }}>
          <span style={{ fontWeight: 600 }}>{pickRightsText(ui.help_line, selectedLang)}</span>
          <a
            className="sp-aside-call"
            href="tel:7711"
            style={{ padding: '6px 12px', fontSize: '0.85rem' }}
          >
            7711 ({pickRightsText(labels.free, selectedLang)})
          </a>
          <a className="sp-outline-pill" href="tel:991">
            991 Police
          </a>
          {onOpenSupport && (
            <button type="button" className="sp-outline-pill" onClick={onOpenSupport}>
              One-Stop Centers
            </button>
          )}
        </div>
      </div>

      <div
        className="sp-msg-actions"
        role="tablist"
        aria-label="Rights sections"
        style={{ marginBottom: '12px' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'situations'}
          className={activeTab === 'situations' ? 'sp-chat-send' : 'sp-outline-pill'}
          onClick={() => setActiveTab('situations')}
        >
          By Situation (S1–S8)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'myths'}
          className={activeTab === 'myths' ? 'sp-chat-send' : 'sp-outline-pill'}
          onClick={() => setActiveTab('myths')}
        >
          {pickRightsText(labels.myth, selectedLang)} vs {pickRightsText(labels.fact, selectedLang)}{' '}
          ({pack.myths.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'gaps'}
          className={activeTab === 'gaps' ? 'sp-chat-send' : 'sp-outline-pill'}
          onClick={() => setActiveTab('gaps')}
        >
          {pickRightsText(labels.limits, selectedLang)} ({pack.known_gaps.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'digital'}
          className={activeTab === 'digital' ? 'sp-chat-send' : 'sp-outline-pill'}
          onClick={() => setActiveTab('digital')}
        >
          Phone Safety &amp; Practical Cards
        </button>
      </div>

      {activeTab === 'situations' && (
        <>
          <div className="panel" style={{ marginBottom: '12px' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '10px',
                flexWrap: 'wrap',
                marginBottom: '10px',
              }}
            >
              <strong>Choose what feels closest to your situation:</strong>
              <input
                type="search"
                aria-label="Search Ethiopian women's rights"
                placeholder="Search any right, law, or keyword…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ minWidth: '240px', maxWidth: '340px' }}
              />
            </div>

            <div className="sp-msg-actions" style={{ gap: '8px', flexWrap: 'wrap' }}>
              {pack.situations.map((sit) => (
                <button
                  key={sit.id}
                  type="button"
                  className={
                    !searchQuery.trim() && selectedSituationId === sit.id
                      ? 'sp-chat-send'
                      : 'sp-outline-pill'
                  }
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedSituationId(sit.id);
                  }}
                >
                  {sit.id}: {pickRightsText(sit.t, selectedLang)}
                </button>
              ))}
            </div>
          </div>

          <h2 style={{ marginBottom: '10px' }}>
            {searchQuery.trim()
              ? `Search results (${visibleRights.length} of ${pack.rights.length} rights)`
              : `${activeSituation.id}: ${pickRightsText(activeSituation.t, selectedLang)} (${visibleRights.length})`}
          </h2>

          <div
            className="sp-rights-grid"
            style={{
              display: 'grid',
              gap: '12px',
              gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            }}
          >
            {visibleRights.map((right) => (
              <article key={right.id} className="panel">
                <div
                  className="banner-row"
                  style={{ justifyContent: 'space-between', marginBottom: '6px' }}
                >
                  <span className="badge">
                    {pickRightsText(labels.right, selectedLang)} · {right.id}
                  </span>
                  {right.origin === 'new_draft' && <span className="badge warn">Draft</span>}
                </div>
                <h3 style={{ margin: '0 0 8px' }}>{pickRightsText(right.t, selectedLang)}</h3>
                <p style={{ margin: '0 0 8px' }}>
                  <strong>{pickRightsText(labels.what_it_means, selectedLang)}:</strong>{' '}
                  {pickRightsText(right.d, selectedLang)}
                </p>
                <p className="hint" style={{ margin: 0 }}>
                  <strong>{pickRightsText(labels.source, selectedLang)}:</strong>{' '}
                  {right.src.map((pair) => formatLawCitation(pair, selectedLang)).join(' · ')}
                </p>
              </article>
            ))}
          </div>

          {!searchQuery.trim() && situationGaps.length > 0 && (
            <article className="panel" style={{ marginTop: '14px' }}>
              <span className="card-kicker">{pickRightsText(labels.limits, selectedLang)}</span>
              <ul className="sp-report-list">
                {situationGaps.map((gap) => (
                  <li key={gap.id}>
                    <strong>{pickRightsText(gap.t, selectedLang)}:</strong>{' '}
                    {pickRightsText(gap.d, selectedLang)}{' '}
                    <em>
                      ({gap.src.map((pair) => formatLawCitation(pair, selectedLang)).join(' · ')})
                    </em>
                  </li>
                ))}
              </ul>
            </article>
          )}

          {!searchQuery.trim() && situationSteps.length > 0 && (
            <article className="panel" style={{ marginTop: '12px' }}>
              <span className="card-kicker">{pickRightsText(labels.next_step, selectedLang)}</span>
              <ul className="sp-report-list">
                {situationSteps.map(({ id, step }) => (
                  <li key={id}>
                    {pickRightsText(step.t, selectedLang)}
                    {step.kind === 'call' && step.number && (
                      <>
                        {' '}
                        <a href={`tel:${step.number}`}>Call {step.number}</a>
                      </>
                    )}
                    {step.kind === 'place' && onOpenSupport && (
                      <>
                        {' '}
                        <button type="button" className="sp-outline-pill" onClick={onOpenSupport}>
                          View Support Centers
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </article>
          )}

          {!searchQuery.trim() && activeSituation.safety && (
            <article className="panel" style={{ marginTop: '12px' }}>
              <span className="card-kicker">
                SAFETY TIPS ({pack.safety_tips.origin.toUpperCase()})
              </span>
              <p className="hint" style={{ marginTop: '4px' }}>
                {pack.safety_tips.note}
              </p>
              <ul className="sp-report-list">
                {pack.safety_tips.items.map((tip) => (
                  <li key={tip.id}>
                    <strong>{tip.id}:</strong> {pickRightsText(tip.t, selectedLang)}
                  </li>
                ))}
              </ul>
            </article>
          )}
        </>
      )}

      {activeTab === 'myths' && (
        <div style={{ display: 'grid', gap: '12px' }}>
          {pack.myths.map((item) => (
            <article key={item.id} className="panel">
              <div className="banner-row" style={{ marginBottom: '6px' }}>
                <span className="badge">{item.id}</span>
                <span className="badge warn">
                  {pickRightsText(labels.source, selectedLang)}:{' '}
                  {item.src.map((pair) => formatLawCitation(pair, selectedLang)).join(' · ')}
                </span>
              </div>
              <p style={{ margin: '0 0 8px' }}>
                <strong>{pickRightsText(labels.myth, selectedLang)}:</strong>{' '}
                {pickRightsText(item.myth, selectedLang)}
              </p>
              <p style={{ margin: 0 }}>
                <strong>{pickRightsText(labels.fact, selectedLang)}:</strong>{' '}
                {pickRightsText(item.fact, selectedLang)}
              </p>
            </article>
          ))}
        </div>
      )}

      {activeTab === 'gaps' && (
        <div style={{ display: 'grid', gap: '12px' }}>
          {pack.known_gaps.map((gap) => (
            <article key={gap.id} className="panel">
              <span className="badge warn">{gap.id}</span>
              <h2 style={{ marginTop: '6px' }}>{pickRightsText(gap.t, selectedLang)}</h2>
              <p>{pickRightsText(gap.d, selectedLang)}</p>
              <p className="hint" style={{ margin: 0 }}>
                <strong>{pickRightsText(labels.source, selectedLang)}:</strong>{' '}
                {gap.src.map((pair) => formatLawCitation(pair, selectedLang)).join(' · ')}
              </p>
            </article>
          ))}
          <article className="panel">
            <h3>Primary legal &amp; research sources</h3>
            <ul className="sp-report-list">
              {pack.sources.map((src) => (
                <li key={src}>{src}</li>
              ))}
            </ul>
          </article>
        </div>
      )}

      {activeTab === 'digital' && (
        <div
          style={{
            display: 'grid',
            gap: '12px',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          }}
        >
          {digitalGuides.map((card) => (
            <article className="panel" key={card.id}>
              <span className="badge">
                {card.group} · {card.status}
              </span>
              <h2>{card.title}</h2>
              <p>{card.body}</p>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
