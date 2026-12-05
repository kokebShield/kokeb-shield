import { useMemo, useState, type FormEvent } from 'react';

interface DiaryEntry {
  id: string;
  date: string;
  savedAt?: string;
  title: string;
  mood: string;
  body: string;
  tags?: string[];
  favorite?: boolean;
  updatedAt?: string;
}

const DIARY_KEY = 'cycle_diary_entries_v1';

const MOOD_OPTIONS = ['Peaceful', 'Happy', 'Reflective', 'Grateful', 'Busy', 'Tired'] as const;

const WRITING_PROMPTS = [
  'What brought a small calm moment today?',
  'Three things I am grateful for this week',
  'Plans I want to remember for tomorrow',
] as const;

const DEFAULT_ENTRIES: DiaryEntry[] = [
  {
    id: 'diary-1',
    date: '2026-12-04',
    savedAt: '2026-12-04T08:30:00.000Z',
    title: 'Morning coffee & rain outside',
    mood: 'Peaceful',
    tags: ['morning', 'routine'],
    favorite: true,
    updatedAt: '2026-12-04T08:30:00.000Z',
    body: 'Made buna early before starting work. The air felt crisp after the light morning shower, and finishing my chapter before noon made the whole day feel unhurried.',
  },
  {
    id: 'diary-2',
    date: '2026-12-02',
    savedAt: '2026-12-02T19:15:00.000Z',
    title: 'Weekend reading list & market notes',
    mood: 'Reflective',
    tags: ['books', 'home'],
    favorite: false,
    updatedAt: '2026-12-02T19:15:00.000Z',
    body: 'Picked up fresh shiro, avocados, and mint tea on the way back. Want to finish two chapters this weekend and organize my desk notebooks.',
  },
];

function formatSavedAt(entry: DiaryEntry): string {
  const value = entry.savedAt ?? entry.updatedAt ?? `${entry.date}T12:00:00`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return entry.date;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
    date,
  );
}

function loadEntries(): DiaryEntry[] {
  try {
    const raw = localStorage.getItem(DIARY_KEY);
    if (!raw) return DEFAULT_ENTRIES;
    const parsed = JSON.parse(raw) as DiaryEntry[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_ENTRIES;
  } catch {
    return DEFAULT_ENTRIES;
  }
}

function saveEntriesToStorage(entries: DiaryEntry[]): void {
  try {
    localStorage.setItem(DIARY_KEY, JSON.stringify(entries));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

function getInitialTheme(): 'light' | 'night' {
  try {
    return localStorage.getItem('cycle_theme') === 'night' ? 'night' : 'light';
  } catch {
    return 'light';
  }
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

export function DiaryDecoy({ onBack }: { onBack: () => void }) {
  const [theme, setTheme] = useState<'light' | 'night'>(getInitialTheme);
  const [entries, setEntries] = useState<DiaryEntry[]>(loadEntries);
  const [activeTab, setActiveTab] = useState<'write' | 'entries' | 'read'>('write');
  const [searchQuery, setSearchQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<string>('ALL');

  const [selectedId, setSelectedId] = useState<string | null>(() => loadEntries()[0]?.id ?? null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [entryDate, setEntryDate] = useState(todayIso);
  const [title, setTitle] = useState('');
  const [mood, setMood] = useState<string>('Peaceful');
  const [tagsInput, setTagsInput] = useState('');
  const [body, setBody] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  const toggleTheme = () => {
    const next = theme === 'night' ? 'light' : 'night';
    setTheme(next);
    try {
      localStorage.setItem('cycle_theme', next);
    } catch {
      // Ignore storage access errors cleanly.
    }
  };

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...entries]
      .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id))
      .filter((entry) => {
        if (moodFilter !== 'ALL' && entry.mood !== moodFilter) return false;
        if (!q) return true;
        return (
          entry.title.toLowerCase().includes(q) ||
          entry.body.toLowerCase().includes(q) ||
          entry.date.includes(q) ||
          (entry.tags ?? []).some((t) => t.toLowerCase().includes(q))
        );
      });
  }, [entries, searchQuery, moodFilter]);

  const selectedEntry = useMemo(
    () => entries.find((entry) => entry.id === selectedId) ?? null,
    [entries, selectedId],
  );

  const startNewEntry = () => {
    setEditingId(null);
    setEntryDate(todayIso);
    setTitle('');
    setMood('Peaceful');
    setTagsInput('');
    setBody('');
    setStatusNotice('');
    setActiveTab('write');
  };

  const startEditEntry = (entry: DiaryEntry) => {
    setEditingId(entry.id);
    setEntryDate(entry.date);
    setTitle(entry.title);
    setMood(entry.mood);
    setTagsInput((entry.tags ?? []).join(', '));
    setBody(entry.body);
    setStatusNotice('');
    setActiveTab('write');
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const cleanBody = body.trim();
    if (!cleanBody) return;
    const cleanTitle = title.trim() || 'Daily reflection';
    const parsedTags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 5);
    const nowIso = new Date().toISOString();
    const formattedNow = new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(nowIso));

    let nextEntries: DiaryEntry[];
    let nextSelectedId: string;

    if (editingId) {
      nextSelectedId = editingId;
      nextEntries = entries.map((entry) =>
        entry.id === editingId
          ? {
              ...entry,
              date: entryDate || todayIso,
              savedAt: nowIso,
              title: cleanTitle,
              mood,
              tags: parsedTags,
              body: cleanBody,
              updatedAt: nowIso,
            }
          : entry,
      );
      setStatusNotice(`Entry saved · ${formattedNow}`);
    } else {
      nextSelectedId = `diary-${Date.now()}`;
      const newEntry: DiaryEntry = {
        id: nextSelectedId,
        date: entryDate || todayIso,
        savedAt: nowIso,
        title: cleanTitle,
        mood,
        tags: parsedTags,
        favorite: false,
        updatedAt: nowIso,
        body: cleanBody,
      };
      nextEntries = [newEntry, ...entries];
      setStatusNotice(`Entry saved to your personal diary · ${formattedNow}`);
    }

    setEntries(nextEntries);
    saveEntriesToStorage(nextEntries);
    setSelectedId(nextSelectedId);
    setEditingId(null);
    setTitle('');
    setTagsInput('');
    setBody('');
  };

  const toggleFavorite = (id: string) => {
    const next = entries.map((entry) =>
      entry.id === id ? { ...entry, favorite: !entry.favorite } : entry,
    );
    setEntries(next);
    saveEntriesToStorage(next);
  };

  const deleteEntry = (id: string) => {
    const next = entries.filter((entry) => entry.id !== id);
    setEntries(next);
    saveEntriesToStorage(next);
    if (selectedId === id) {
      setSelectedId(next[0]?.id ?? null);
      if (activeTab === 'read') setActiveTab('entries');
    }
    setStatusNotice('Entry removed.');
  };

  return (
    <main className="diary-shell cycle-shell" data-theme={theme} aria-label="Personal diary">
      <div className="cycle-layout">
        <aside className="cycle-sidebar">
          <div className="cycle-sidebar-top">
            <div className="cycle-brand">
              <span className="cycle-brand-mark" aria-hidden="true" />
              <span className="cycle-brand-name">My Diary</span>
            </div>

            <nav className="cycle-nav" aria-label="Diary navigation">
              <button
                type="button"
                className={`cycle-nav-item${activeTab === 'write' ? ' active' : ''}`}
                aria-current={activeTab === 'write' ? 'page' : undefined}
                onClick={startNewEntry}
              >
                Writing dashboard
              </button>
              <button
                type="button"
                className={`cycle-nav-item${activeTab !== 'write' ? ' active' : ''}`}
                aria-current={activeTab !== 'write' ? 'page' : undefined}
                onClick={() => setActiveTab('entries')}
              >
                Saved entries ({entries.length})
              </button>
              <button
                type="button"
                className="cycle-nav-item"
                aria-label={theme === 'night' ? 'Switch to light mode' : 'Switch to dark mode'}
                onClick={toggleTheme}
              >
                {theme === 'night' ? 'Light mode' : 'Night mode'}
              </button>
              <button type="button" className="cycle-nav-item" onClick={onBack}>
                Back to calendar
              </button>
            </nav>
          </div>
          <span className="cycle-sidebar-foot">Private on this device</span>
        </aside>

        <div className="cycle-main">
          <div className="diary-container" style={{ maxWidth: '820px', margin: 0 }}>
            <header className="diary-header">
              <div>
                <p className="cycle-eyebrow" style={{ marginBottom: '2px' }}>
                  PERSONAL NOTEBOOK
                </p>
                <h1 style={{ margin: 0, fontSize: '1.6rem' }}>My Diary</h1>
              </div>
              <span className="cycle-eth-sub" style={{ margin: 0 }}>
                {activeTab === 'write'
                  ? editingId
                    ? 'Editing entry'
                    : 'Writing dashboard'
                  : `Saved notes (${entries.length})`}
              </span>
            </header>

            {statusNotice && (
              <p className="cycle-save-note" role="status" style={{ margin: 0 }}>
                {statusNotice}
              </p>
            )}

            {activeTab === 'write' && (
              <>
                <section className="diary-guide-box" aria-label="Simple writing guide">
                  <p>
                    <strong>Simple writing guide:</strong> Take two quiet minutes to capture how
                    today went. Saved locally with date and time.
                  </p>
                  <div className="diary-guide-steps">
                    <div className="diary-guide-step">
                      <strong>1. Pick date &amp; mood</strong>
                      Choose the date and how you feel right now.
                    </div>
                    <div className="diary-guide-step">
                      <strong>2. Use an idea or write</strong>
                      Tap any prompt pill below or add your own title.
                    </div>
                    <div className="diary-guide-step">
                      <strong>3. Save your note</strong>
                      Press Save entry to record the exact date and time.
                    </div>
                  </div>
                </section>

                <form className="cycle-card diary-editor-card" onSubmit={handleSubmit}>
                  <div className="diary-prompt-bar">
                    <span>Need an idea? Tap one:</span>
                    {WRITING_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        className="diary-pill"
                        onClick={() => {
                          if (!title.trim()) setTitle(prompt);
                        }}
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>

                  <div className="diary-meta-row">
                    <div className="diary-field">
                      <label htmlFor="diary-date">Date</label>
                      <input
                        id="diary-date"
                        type="date"
                        value={entryDate}
                        onChange={(e) => setEntryDate(e.target.value)}
                      />
                    </div>
                    <div className="diary-field">
                      <label htmlFor="diary-title">Title</label>
                      <input
                        id="diary-title"
                        type="text"
                        placeholder="Give today a short title…"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="diary-field" style={{ marginTop: '14px' }}>
                    <label>How are you feeling?</label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {MOOD_OPTIONS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={mood === m ? 'diary-pill active' : 'diary-pill'}
                          onClick={() => setMood(m)}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="diary-field" style={{ marginTop: '14px' }}>
                    <label htmlFor="diary-tags">Tags (optional, comma separated)</label>
                    <input
                      id="diary-tags"
                      type="text"
                      placeholder="coffee, reading, family"
                      value={tagsInput}
                      onChange={(e) => setTagsInput(e.target.value)}
                    />
                  </div>

                  <div className="diary-field" style={{ marginTop: '14px' }}>
                    <label htmlFor="diary-body">Your diary note</label>
                    <textarea
                      id="diary-body"
                      rows={8}
                      placeholder="Write freely about your day, thoughts, or simple plans…"
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                    />
                  </div>

                  <div className="diary-editor-footer">
                    <span className="cycle-eth-sub" style={{ margin: 0 }}>
                      {countWords(body)} {countWords(body) === 1 ? 'word' : 'words'} · {body.length}{' '}
                      characters
                    </span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      {editingId && (
                        <button
                          type="button"
                          className="cycle-btn-outline"
                          onClick={() => {
                            setEditingId(null);
                            setActiveTab('entries');
                          }}
                        >
                          Cancel
                        </button>
                      )}
                      <button type="submit" className="cycle-btn-primary" disabled={!body.trim()}>
                        {editingId ? 'Update entry' : 'Save entry'}
                      </button>
                    </div>
                  </div>
                </form>

                {entries.length > 0 && (
                  <section
                    aria-label="Recently saved notes"
                    style={{ display: 'grid', gap: '10px' }}
                  >
                    <p className="cycle-eyebrow" style={{ margin: '4px 0 0' }}>
                      Recently saved
                    </p>
                    {entries.slice(0, 3).map((entry) => (
                      <article key={entry.id} className="diary-entry-item">
                        <div className="diary-entry-item-head">
                          <div>
                            <span className="cycle-eyebrow">Saved {formatSavedAt(entry)}</span>
                            <h2 style={{ margin: '2px 0 0', fontSize: '1.05rem' }}>
                              {entry.title}
                            </h2>
                          </div>
                          <span className="cycle-tag">{entry.mood}</span>
                        </div>
                        <p className="cycle-eth-sub" style={{ margin: 0, lineHeight: 1.5 }}>
                          {entry.body.slice(0, 140)}
                          {entry.body.length > 140 ? '…' : ''}
                        </p>
                      </article>
                    ))}
                  </section>
                )}
              </>
            )}

            {activeTab === 'entries' && (
              <section style={{ display: 'grid', gap: '14px' }} aria-label="Saved diary entries">
                <div className="diary-filter-bar">
                  <input
                    type="search"
                    aria-label="Search diary entries"
                    placeholder="Search saved notes by title, text, or date…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    <button
                      type="button"
                      className={moodFilter === 'ALL' ? 'diary-pill active' : 'diary-pill'}
                      onClick={() => setMoodFilter('ALL')}
                    >
                      All moods
                    </button>
                    {MOOD_OPTIONS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        className={moodFilter === m ? 'diary-pill active' : 'diary-pill'}
                        onClick={() => setMoodFilter((prev) => (prev === m ? 'ALL' : m))}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredEntries.length === 0 ? (
                  <div className="cycle-card" style={{ padding: '20px' }}>
                    <p className="cycle-eth-sub" style={{ margin: '0 0 10px' }}>
                      No diary entries match your search yet.
                    </p>
                    <button type="button" className="cycle-btn-primary" onClick={startNewEntry}>
                      Write a new note
                    </button>
                  </div>
                ) : (
                  <div className="diary-entries-stack">
                    {filteredEntries.map((entry) => (
                      <article key={entry.id} className="diary-entry-item">
                        <div className="diary-entry-item-head">
                          <div>
                            <span className="cycle-eyebrow">Saved {formatSavedAt(entry)}</span>
                            <h2 style={{ margin: '2px 0 4px', fontSize: '1.15rem' }}>
                              {entry.title}
                            </h2>
                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                              <span className="cycle-tag">{entry.mood}</span>
                              {(entry.tags ?? []).map((tag) => (
                                <span key={tag} className="diary-tag-chip">
                                  #{tag}
                                </span>
                              ))}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              onClick={() => {
                                setSelectedId(entry.id);
                                setActiveTab('read');
                              }}
                            >
                              Read
                            </button>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              onClick={() => startEditEntry(entry)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              onClick={() => toggleFavorite(entry.id)}
                            >
                              {entry.favorite ? '★' : '☆'}
                            </button>
                            <button
                              type="button"
                              className="cycle-btn-outline"
                              onClick={() => deleteEntry(entry.id)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                        <p className="cycle-eth-sub" style={{ margin: 0, lineHeight: 1.5 }}>
                          {entry.body.slice(0, 180)}
                          {entry.body.length > 180 ? '…' : ''}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeTab === 'read' && selectedEntry && (
              <article className="cycle-card diary-reader-card">
                <div className="diary-header" style={{ marginBottom: '14px' }}>
                  <div>
                    <span className="cycle-eyebrow">Saved {formatSavedAt(selectedEntry)}</span>
                    <h2 style={{ margin: '4px 0 6px', fontSize: '1.45rem' }}>
                      {selectedEntry.title}
                    </h2>
                    <div
                      style={{
                        display: 'flex',
                        gap: '6px',
                        flexWrap: 'wrap',
                        alignItems: 'center',
                      }}
                    >
                      <span className="cycle-tag">{selectedEntry.mood}</span>
                      {(selectedEntry.tags ?? []).map((tag) => (
                        <span key={tag} className="diary-tag-chip">
                          #{tag}
                        </span>
                      ))}
                      <span className="cycle-eth-sub" style={{ margin: 0 }}>
                        · {countWords(selectedEntry.body)} words
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="cycle-btn-outline"
                      onClick={() => setActiveTab('entries')}
                    >
                      All entries
                    </button>
                    <button
                      type="button"
                      className="cycle-btn-outline"
                      onClick={() => startEditEntry(selectedEntry)}
                    >
                      Edit
                    </button>
                  </div>
                </div>
                <div className="diary-reader-body">
                  {selectedEntry.body.split('\n').map((paragraph, idx) => (
                    <p key={`${selectedEntry.id}-p-${idx}`}>{paragraph}</p>
                  ))}
                </div>
              </article>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
