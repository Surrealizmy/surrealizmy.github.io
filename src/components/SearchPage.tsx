import { useEffect, useMemo, useState } from 'react';
import type { SearchDoc, SearchType } from '../lib/types';
import { highlightParts, searchDocs, tokenizeQuery } from '../lib/search';
import { SEARCH_TYPE_LABELS } from '../lib/labels';

const FILTERS: { id: 'all' | SearchType; label: string }[] = [
  { id: 'all', label: 'Все типы' },
  { id: 'post', label: 'Публикации' },
  { id: 'entity', label: 'Энциклопедия' },
  { id: 'event', label: 'События' },
  { id: 'hypothesis', label: 'Гипотезы' },
];
const SUGGESTIONS = ['Зомби Ферма', 'Мозговница', 'грибы', 'Пушкин', 'Неидентифицированная территория', 'клондайк', 'пиво', 'временная петля'];

function Highlighted({ text, query }: { text: string; query: string }) {
  const parts = highlightParts(text, query);
  return <>{parts.map((p, i) => (p.match ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>))}</>;
}

export default function SearchPage() {
  const [index, setIndex] = useState<SearchDoc[] | null>(null);
  const [error, setError] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | SearchType>('all');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') ?? '';
    const type = params.get('type');
    setQuery(q);
    if (type && ['post', 'entity', 'event', 'hypothesis'].includes(type)) setFilter(type as SearchType);
    fetch('/search-index.json')
      .then((res) => { if (!res.ok) throw new Error(String(res.status)); return res.json(); })
      .then((data: { docs: SearchDoc[] }) => setIndex(data.docs))
      .catch(() => setError(true));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set('q', query.trim());
    if (filter !== 'all') params.set('type', filter);
    const next = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
    window.history.replaceState(null, '', next);
  }, [query, filter]);

  const hits = useMemo(() => {
    if (!index) return [];
    return searchDocs(index, query, { types: filter === 'all' ? null : [filter], limit: 200 });
  }, [index, query, filter]);

  const hasQuery = tokenizeQuery(query).length > 0;

  return (
    <div className="search-page">
      <div className="search-page-bar">
        <div className="search-field" style={{ flex: '1 1 380px' }}>
          <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" stroke="currentColor" strokeWidth="1.6" /><path d="m13 13 4.2 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Найти публикацию, статью, событие, гипотезу, термин…" aria-label="Поисковый запрос" autoComplete="off" spellCheck={false} />
        </div>
        <div className="category-chips" style={{ marginTop: 0 }} role="group" aria-label="Фильтр по типу">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={`cat-chip${filter === f.id ? ' is-active' : ''}`} onClick={() => setFilter(f.id)} aria-pressed={filter === f.id}>{f.label}</button>
          ))}
        </div>
      </div>

      {error && <div className="empty-state" style={{ marginTop: 24 }}><h3>Поиск временно недоступен</h3><p>Не удалось загрузить указатель. Обновите страницу или воспользуйтесь <a href="/encyclopedia/">энциклопедией</a> и <a href="/archive/">архивом</a>.</p></div>}

      {!error && !index && <div className="search-hint" style={{ marginTop: 24 }}>Загрузка указателя…</div>}

      {index && !hasQuery && (
        <div className="empty-state" style={{ marginTop: 26, textAlign: 'left' }}>
          <h3 style={{ fontSize: '2rem' }}>Глобальный поиск</h3>
          <p className="muted" style={{ maxWidth: '68ch', margin: '8px auto 0' }}>Ищет по заголовкам и полным текстам {index.filter((d) => d.type === 'post').length} публикаций, статьям энциклопедии, событиям, гипотезам, альтернативным названиям и терминам. Регистр и различие «ё»/«е» не важны; формы слов ищутся по основе.</p>
          <div style={{ marginTop: 18 }}>
            <div className="mono muted" style={{ marginBottom: 8 }}>Попробуйте:</div>
            <div className="tag-row">
              {SUGGESTIONS.map((s) => <button key={s} type="button" className="chip-link" onClick={() => setQuery(s)}>{s}</button>)}
            </div>
          </div>
        </div>
      )}

      {index && hasQuery && (
        <>
          <div className="results-bar">
            <div className="results-count">Найдено: <strong>{hits.length}</strong> по запросу «{query.trim()}»{filter !== 'all' ? ` · ${FILTERS.find((f) => f.id === filter)?.label}` : ''}</div>
            {filter !== 'all' && <button type="button" className="btn btn-ghost btn-small" onClick={() => setFilter('all')}>Сбросить тип</button>}
          </div>
          {hits.length === 0 ? (
            <div className="empty-state"><h3>Ничего не найдено</h3><p>Попробуйте изменить формулировку или выбрать другой тип результатов. Например, поиск по основе «мозговниц» находит все связанные упоминания.</p></div>
          ) : (
            <div className="search-page-results">
              {hits.map(({ doc, snippet }) => (
                <article className="search-page-result" key={`${doc.type}-${doc.id}`}>
                  <div className="sr-side">
                    <span className={`type type-${doc.type}`}>{SEARCH_TYPE_LABELS[doc.type]}</span>
                    {doc.category && <span>{doc.category}</span>}
                    {doc.subtitle && doc.type !== 'entity' && <span style={{ display: 'block', marginTop: 4 }}>{doc.subtitle}</span>}
                  </div>
                  <div>
                    <h2><a href={doc.url}><Highlighted text={doc.title} query={query} /></a></h2>
                    <p><Highlighted text={snippet} query={query} /></p>
                    <div className="tag-row" style={{ marginTop: 10 }}>
                      <a className="chip-link" href={doc.url}>Открыть <span aria-hidden="true">→</span></a>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
