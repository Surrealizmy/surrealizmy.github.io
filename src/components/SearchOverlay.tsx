import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent } from 'react';
import type { SearchDoc, SearchType } from '../lib/types';
import { highlightParts, searchDocs, tokenizeQuery } from '../lib/search';
import { SEARCH_TYPE_LABELS, SEARCH_TYPE_ORDER } from '../lib/labels';

const FILTERS: { id: 'all' | SearchType; label: string }[] = [
  { id: 'all', label: 'Всё' },
  { id: 'post', label: 'Публикации' },
  { id: 'entity', label: 'Энциклопедия' },
  { id: 'event', label: 'События' },
  { id: 'hypothesis', label: 'Гипотезы' },
];

const SUGGESTIONS = ['Зомби Ферма', 'Мозговница', 'грибы', 'Пушкин', 'Неидентифицированная территория', 'клондайк'];

function Highlighted({ text, query }: { text: string; query: string }) {
  const parts = highlightParts(text, query);
  return (
    <>
      {parts.map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}
    </>
  );
}

export default function SearchOverlay() {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState<SearchDoc[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | SearchType>('all');
  const [selected, setSelected] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const loadingRef = useRef(false);

  const loadIndex = useCallback(() => {
    if (index || loadingRef.current) return;
    loadingRef.current = true;
    setLoadError(false);
    fetch('/search-index.json')
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((data: { docs: SearchDoc[] }) => setIndex(data.docs))
      .catch(() => setLoadError(true))
      .finally(() => { loadingRef.current = false; });
  }, [index]);

  const close = useCallback(() => {
    setOpen(false);
    document.body.classList.remove('no-scroll');
  }, []);

  const openModal = useCallback(() => {
    setOpen(true);
    setSelected(0);
    document.body.classList.add('no-scroll');
    loadIndex();
  }, [loadIndex]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const trigger = target?.closest?.('[data-search-open]');
      if (trigger) {
        event.preventDefault();
        openModal();
      }
    };
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing = !!target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        if (open) close(); else openModal();
      } else if (event.key === 'Escape' && open) {
        close();
      } else if (event.key === '/' && !typing && !open) {
        event.preventDefault();
        openModal();
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, openModal, close]);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 30);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  useEffect(() => {
    return () => { document.body.classList.remove('no-scroll'); };
  }, []);

  const types = filter === 'all' ? null : [filter];
  const hits = useMemo(() => (index ? searchDocs(index, query, { types, limit: 24 }) : []), [index, query, types]);
  const totalHits = useMemo(() => (index && query.trim() ? searchDocs(index, query, { types, limit: 500 }).length : 0), [index, query, types]);
  const hasQuery = tokenizeQuery(query).length > 0;

  useEffect(() => { setSelected(0); }, [query, filter]);

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape') { close(); return; }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (hits.length) setSelected((s) => (s + 1) % hits.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (hits.length) setSelected((s) => (s - 1 + hits.length) % hits.length);
    } else if (event.key === 'Enter') {
      const hit = hits[selected];
      if (hit) {
        event.preventDefault();
        window.location.assign(hit.doc.url);
      }
    }
  };

  if (!open) return null;

  return (
    <div className="search-modal-root" role="dialog" aria-modal="true" aria-label="Поиск по сайту">
      <div className="search-backdrop" onClick={close} />
      <div className="search-panel">
        <div className="search-panel-head">
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" stroke="currentColor" strokeWidth="1.6" /><path d="m13 13 4.2 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          <input
            ref={inputRef}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Публикации, статьи, события, гипотезы, термины…"
            aria-label="Поисковый запрос"
            autoComplete="off"
            spellCheck={false}
          />
          <button className="search-close" type="button" onClick={close} aria-label="Закрыть поиск">Esc</button>
        </div>
        <div className="search-filters" role="group" aria-label="Тип результатов">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`search-filter-btn${filter === f.id ? ' is-active' : ''}`}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="search-results" role="listbox" aria-label="Результаты поиска">
          {loadError && (
            <div className="search-hint">Не удалось загрузить индекс поиска. Попробуйте <a href="/search/">страницу поиска</a> или обновите страницу.</div>
          )}
          {!loadError && !index && <div className="search-hint">Загрузка указателя…</div>}
          {index && !hasQuery && (
            <div className="search-hint">
              <p>Начните вводить запрос. Поиск работает по русским словам, опечаткам в названиях не исправляет, «ё» и «е» различает как одну букву.</p>
              <p style={{ marginTop: 10 }}>
                Например: {SUGGESTIONS.map((s, i) => (
                  <span key={s}>
                    <button type="button" className="search-filter-btn" onClick={() => setQuery(s)}>{s}</button>
                    {i < SUGGESTIONS.length - 1 ? ' ' : ''}
                  </span>
                ))}
              </p>
            </div>
          )}
          {index && hasQuery && hits.length === 0 && (
            <div className="search-hint">
              По запросу «{query.trim()}» ничего не найдено{filter !== 'all' ? ' среди выбранного типа' : ''}. Попробуйте изменить формулировку или <button type="button" className="search-filter-btn" onClick={() => { setFilter('all'); }}>искать во всех разделах</button>.
            </div>
          )}
          {hits.map((hit, i) => (
            <a
              key={`${hit.doc.type}-${hit.doc.id}`}
              className={`search-result${i === selected ? ' is-selected' : ''}`}
              href={hit.doc.url}
              role="option"
              aria-selected={i === selected}
              onMouseEnter={() => setSelected(i)}
              onClick={close}
            >
              <div className="search-result-top">
                <span className={`search-result-type type-${hit.doc.type}`}>{SEARCH_TYPE_LABELS[hit.doc.type]}</span>
                {hit.doc.category && <span className="search-result-cat">{hit.doc.category}</span>}
                {hit.doc.subtitle && hit.doc.type === 'post' && <span className="search-result-cat">{hit.doc.subtitle}</span>}
              </div>
              <h3><Highlighted text={hit.doc.title} query={query} /></h3>
              <p><Highlighted text={hit.snippet} query={query} /></p>
            </a>
          ))}
        </div>
        <div className="search-panel-foot">
          <span>↑↓ — выбрать · Enter — открыть · Esc — закрыть</span>
          {hasQuery && (
            <a href={`/search/?q=${encodeURIComponent(query.trim())}${filter !== 'all' ? `&type=${filter}` : ''}`} onClick={close}>
              Все результаты{totalHits > 0 ? ` (${totalHits})` : ''} →
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
