import { useEffect, useMemo, useState } from 'react';
import { normalizeRu, tokenizeQuery } from '../lib/search';
import { CATEGORY_TITLES } from '../lib/labels';

export interface EncyclopediaEntryLite {
  id: string; kind: 'entity' | 'event'; slug: string; title: string; aliases: string[]; category: string;
  summary: string; studyStatus: string; studyStatusLabel: string; claimCount: number; sourceCount: number; url: string; letter: string;
}
export interface CategoryLite { id: string; title: string; count: number; }

const LETTER_ORDER = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЭЮЯABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');

export default function EncyclopediaExplorer({ entries, categories }: { entries: EncyclopediaEntryLite[]; categories: CategoryLite[] }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [letter, setLetter] = useState('all');

  const indexed = useMemo(() => entries.map((e) => ({
    ...e,
    haystack: normalizeRu(`${e.title} ${e.aliases.join(' ')} ${e.summary} ${CATEGORY_TITLES[e.category] ?? ''}`),
  })), [entries]);
  const tokens = tokenizeQuery(query);

  const base = useMemo(() => indexed.filter((e) => {
    if (category !== 'all' && e.category !== category) return false;
    if (tokens.length && !tokens.every((t) => e.haystack.includes(t))) return false;
    return true;
  }).sort((a, b) => a.title.localeCompare(b.title, 'ru')), [indexed, category, tokens]);

  const letters = useMemo(() => {
    const present = new Set(base.map((e) => e.letter));
    return LETTER_ORDER.filter((l) => present.has(l));
  }, [base]);

  useEffect(() => {
    if (letter !== 'all' && !letters.includes(letter)) setLetter('all');
  }, [letters, letter]);

  const filtered = useMemo(() => (letter === 'all' ? base : base.filter((e) => e.letter === letter)), [base, letter]);
  const grouped = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const e of filtered) {
      const arr = map.get(e.letter) ?? [];
      arr.push(e);
      map.set(e.letter, arr);
    }
    return [...map.entries()].sort((a, b) => LETTER_ORDER.indexOf(a[0]) - LETTER_ORDER.indexOf(b[0]));
  }, [filtered]);

  const total = entries.length;
  const reset = () => { setQuery(''); setCategory('all'); setLetter('all'); };

  return (
    <div className="encyclopedia-explorer">
      <div className="explorer-toolbar" style={{ position: 'static', background: 'transparent', paddingTop: 0 }}>
        <div className="toolbar-row">
          <label className="search-field">
            <span className="sr-only">Поиск по энциклопедии</span>
            <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" stroke="currentColor" strokeWidth="1.6"/><path d="m13 13 4.2 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по названиям, синонимам и описаниям…" autoComplete="off" spellCheck={false} />
          </label>
          {query.trim() && <button type="button" className="btn btn-small btn-ghost" onClick={() => setQuery('')}>Очистить поиск</button>}
        </div>
        <div className="category-chips" role="group" aria-label="Категории энциклопедии">
          <button type="button" className={`cat-chip${category === 'all' ? ' is-active' : ''}`} onClick={() => setCategory('all')} aria-pressed={category === 'all'}>Все категории <span className="count">{total}</span></button>
          {categories.map((c) => (
            <button key={c.id} type="button" className={`cat-chip${category === c.id ? ' is-active' : ''}`} onClick={() => setCategory(c.id)} aria-pressed={category === c.id}>
              {c.title} <span className="count">{c.count}</span>
            </button>
          ))}
        </div>
        <div className="alpha-bar" role="group" aria-label="Алфавитный указатель">
          <button type="button" className={`alpha-btn${letter === 'all' ? ' is-active' : ''}`} onClick={() => setLetter('all')} aria-pressed={letter === 'all'}>Все</button>
          {letters.map((l) => <button key={l} type="button" className={`alpha-btn${letter === l ? ' is-active' : ''}`} onClick={() => setLetter(l)} aria-pressed={letter === l}>{l}</button>)}
        </div>
      </div>

      <div className="results-bar">
        <div className="results-count">Показано <strong>{filtered.length}</strong> из {total} записей · {category === 'all' ? 'все категории' : categories.find((c) => c.id === category)?.title}{letter !== 'all' ? ` · буква «${letter}»` : ''}</div>
        {(query.trim() || category !== 'all' || letter !== 'all') && <button type="button" className="btn btn-ghost btn-small" onClick={reset}>Сбросить всё</button>}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <h3>Записей не найдено</h3>
          <p>В выбранной категории и на выбранную букву ничего нет. Попробуйте сбросить букву или изменить запрос.</p>
          <button type="button" className="btn btn-small mt-2" onClick={reset}>Сбросить фильтры</button>
        </div>
      ) : (
        <div className="entries-list">
          {grouped.map(([l, items]) => (
            <section key={l} aria-label={`Раздел «${l}»`}>
              <div className="letter-heading"><span>{l}</span></div>
              {items.map((e) => (
                <a className="entry-row" key={`${e.kind}-${e.id}`} href={e.url}>
                  <span className="entry-row-cat cat-${e.category}">{CATEGORY_TITLES[e.category] ?? e.category}</span>
                  <span className="entry-row-main">
                    <h3>{e.title}</h3>
                    <p>{e.summary}</p>
                  </span>
                  <span className="entry-row-side">
                    <span className="badge">{e.studyStatusLabel}</span>
                    <span className="meta">{e.claimCount} утвержд. · {e.sourceCount} ист.</span>
                  </span>
                </a>
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
