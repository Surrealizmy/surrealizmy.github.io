import { useEffect, useMemo, useState } from 'react';
import { normalizeRu, tokenizeQuery } from '../lib/search';
import { MATERIAL_TYPE_LABELS, SOURCE_LABELS } from '../lib/labels';

export interface ArchiveLitePost {
  uid: string; title: string; date: string; dateHuman: string; source: string; sourceName: string;
  text: string; description: string; materialType: string; thumb: string; thumbWidth: number; thumbHeight: number;
  authorNumber: number | null; sourceUrl: string;
  hasVideo: boolean; entityIds: string[]; entityTitles: string[]; eventIds: string[]; figures: string[]; themes: string[];
  summary: string;
}
export interface ArchiveFilterEntity { id: string; title: string; category: string; count: number; }

interface Props { posts: ArchiveLitePost[]; entities: ArchiveFilterEntity[]; }

type SortId = 'new' | 'old';
type ViewId = 'grid' | 'compact';

const MATERIAL_TYPES: { id: string; label: string }[] = [
  { id: 'chat-collage', label: 'Коллаж-переписка' },
  { id: 'video-interpretation', label: 'Видео-интерпретация' },
];

function SearchIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" stroke="currentColor" strokeWidth="1.6" /><path d="m13 13 4.2 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>;
}
function GridIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="1.5" y="1.5" width="5" height="5" stroke="currentColor" strokeWidth="1.3"/><rect x="9.5" y="1.5" width="5" height="5" stroke="currentColor" strokeWidth="1.3"/><rect x="1.5" y="9.5" width="5" height="5" stroke="currentColor" strokeWidth="1.3"/><rect x="9.5" y="9.5" width="5" height="5" stroke="currentColor" strokeWidth="1.3"/></svg>;
}
function RowsIcon() {
  return <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1.5 3.5h13M1.5 8h13M1.5 12.5h13" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/></svg>;
}

export default function ArchiveExplorer({ posts, entities }: Props) {
  const [query, setQuery] = useState('');
  const [source, setSource] = useState('all');
  const [type, setType] = useState('all');
  const [entity, setEntity] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState<SortId>('new');
  const [view, setView] = useState<ViewId>('grid');
  const [initialized, setInitialized] = useState(false);

  // Восстанавливаем состояние из URL после загрузки (чтобы не ломать статическую разметку).
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('q')) setQuery(p.get('q') ?? '');
    if (p.get('source') && ['vk', 'tg'].includes(p.get('source') ?? '')) setSource(p.get('source') ?? 'all');
    if (p.get('type') && MATERIAL_TYPES.some((t) => t.id === p.get('type'))) setType(p.get('type') ?? 'all');
    if (p.get('entity') && entities.some((e) => e.id === p.get('entity'))) setEntity(p.get('entity') ?? 'all');
    if (p.get('from') && /^\d{4}-\d{2}-\d{2}$/.test(p.get('from') ?? '')) setFrom(p.get('from') ?? '');
    if (p.get('to') && /^\d{4}-\d{2}-\d{2}$/.test(p.get('to') ?? '')) setTo(p.get('to') ?? '');
    if (p.get('sort') === 'old') setSort('old');
    if (p.get('view') === 'compact') setView('compact');
    setInitialized(true);
  }, [entities]);

  useEffect(() => {
    if (!initialized) return;
    const p = new URLSearchParams();
    if (query.trim()) p.set('q', query.trim());
    if (source !== 'all') p.set('source', source);
    if (type !== 'all') p.set('type', type);
    if (entity !== 'all') p.set('entity', entity);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    if (sort !== 'new') p.set('sort', sort);
    if (view !== 'grid') p.set('view', view);
    window.history.replaceState(null, '', `${window.location.pathname}${p.toString() ? `?${p.toString()}` : ''}`);
  }, [initialized, query, source, type, entity, from, to, sort, view]);

  const indexed = useMemo(() => posts.map((p) => ({ ...p, haystack: normalizeRu(`${p.title} ${p.text} ${p.summary} ${p.figures.join(' ')} ${p.entityTitles.join(' ')} ${p.uid}${p.authorNumber != null ? ` №${p.authorNumber} #${p.authorNumber}` : ''}`) })), [posts]);
  const tokens = tokenizeQuery(query);

  const filtered = useMemo(() => {
    let list = indexed.filter((p) => {
      if (source !== 'all' && p.source !== source) return false;
      if (type !== 'all' && p.materialType !== type) return false;
      if (entity !== 'all' && !p.entityIds.includes(entity)) return false;
      if (from && p.date.slice(0, 10) < from) return false;
      if (to && p.date.slice(0, 10) > to) return false;
      if (tokens.length && !tokens.every((t) => p.haystack.includes(t))) return false;
      return true;
    });
    list = [...list].sort((a, b) => (sort === 'new' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));
    return list;
  }, [indexed, source, type, entity, from, to, tokens, sort]);

  const hasActive = !!(query.trim() || source !== 'all' || type !== 'all' || entity !== 'all' || from || to);
  const reset = () => { setQuery(''); setSource('all'); setType('all'); setEntity('all'); setFrom(''); setTo(''); };
  const activeEntityTitle = entity !== 'all' ? entities.find((e) => e.id === entity)?.title : null;

  return (
    <div className="archive-explorer">
      <div className="explorer-toolbar">
        <div className="toolbar-row">
          <label className="search-field">
            <span className="sr-only">Поиск по заголовкам и полным текстам публикаций</span>
            <SearchIcon />
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Поиск по заголовкам и полным текстам…" autoComplete="off" spellCheck={false} />
          </label>
          <div className="view-switch" role="group" aria-label="Режим просмотра">
            <button type="button" className={view === 'grid' ? 'is-active' : ''} onClick={() => setView('grid')} aria-pressed={view === 'grid'}><GridIcon />Карточки</button>
            <button type="button" className={view === 'compact' ? 'is-active' : ''} onClick={() => setView('compact')} aria-pressed={view === 'compact'}><RowsIcon />Компактно</button>
          </div>
        </div>
        <div className="filter-panel">
          <div className="filter-field">
            <label htmlFor="af-source">Источник</label>
            <select id="af-source" className="select" value={source} onChange={(e) => setSource(e.target.value)}>
              <option value="all">Все источники</option>
              <option value="vk">ВКонтакте</option>
              <option value="tg">Telegram</option>
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="af-type">Тип материала</label>
            <select id="af-type" className="select" value={type} onChange={(e) => setType(e.target.value)}>
              <option value="all">Все типы</option>
              {MATERIAL_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="af-entity">Связанная сущность</label>
            <select id="af-entity" className="select" value={entity} onChange={(e) => setEntity(e.target.value)}>
              <option value="all">Все сущности ({entities.length})</option>
              {entities.map((e) => <option key={e.id} value={e.id}>{e.title} · {e.count}</option>)}
            </select>
          </div>
          <div className="filter-field">
            <label htmlFor="af-from">Дата с</label>
            <input id="af-from" className="date-input" type="date" value={from} min="2020-11-28" max="2026-10-26" onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="filter-field">
            <label htmlFor="af-to">Дата по</label>
            <input id="af-to" className="date-input" type="date" value={to} min="2020-11-28" max="2026-10-26" onChange={(e) => setTo(e.target.value)} />
          </div>
          <div className="filter-actions">
            <div className="filter-field">
              <label htmlFor="af-sort">Сортировка</label>
              <select id="af-sort" className="select" value={sort} onChange={(e) => setSort(e.target.value as SortId)}>
                <option value="new">Сначала новые</option>
                <option value="old">Сначала старые</option>
              </select>
            </div>
            <button type="button" className="icon-btn" onClick={reset} title="Сбросить фильтры" aria-label="Сбросить фильтры" disabled={!hasActive} style={{ alignSelf: 'end', height: 38 }}>
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
            </button>
          </div>
        </div>
      </div>

      <div className="results-bar">
        <div className="results-count">Показано <strong>{filtered.length}</strong> из {posts.length} публикаций{sort === 'new' ? ' · сначала новые' : ' · сначала старые'}</div>
        {hasActive && (
          <div className="active-filters">
            {query.trim() && <span className="filter-chip">Поиск: «{query.trim()}» <button type="button" onClick={() => setQuery('')} aria-label="Убрать поисковый запрос">×</button></span>}
            {source !== 'all' && <span className="filter-chip">{SOURCE_LABELS[source]} <button type="button" onClick={() => setSource('all')} aria-label="Убрать фильтр источника">×</button></span>}
            {type !== 'all' && <span className="filter-chip">{MATERIAL_TYPE_LABELS[type]} <button type="button" onClick={() => setType('all')} aria-label="Убрать фильтр типа">×</button></span>}
            {activeEntityTitle && <span className="filter-chip">{activeEntityTitle} <button type="button" onClick={() => setEntity('all')} aria-label="Убрать фильтр сущности">×</button></span>}
            {from && <span className="filter-chip">с {from} <button type="button" onClick={() => setFrom('')} aria-label="Убрать дату начала">×</button></span>}
            {to && <span className="filter-chip">по {to} <button type="button" onClick={() => setTo('')} aria-label="Убрать дату окончания">×</button></span>}
            <button type="button" className="btn btn-ghost btn-small" onClick={reset}>Сбросить всё</button>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <h3>Ничего не найдено</h3>
          <p>Ни одна публикация не подходит под выбранные условия. Попробуйте изменить запрос, расширить диапазон дат или сбросить фильтры.</p>
          <button type="button" className="btn btn-small mt-2" onClick={reset}>Сбросить фильтры</button>
        </div>
      ) : view === 'grid' ? (
        <div className="archive-grid">
          {filtered.map((p) => (
            <a className="archive-card" key={p.uid} href={`/archive/${p.uid}/`}>
              <span className="archive-card-media">
                <img src={p.thumb} alt={`Оригинальное изображение публикации «${p.title}»`} loading="lazy" decoding="async" width={p.thumbWidth} height={p.thumbHeight} />
                <span className="media-badges">
                  <span className="badge">{SOURCE_LABELS[p.source] ?? p.sourceName}</span>
                  {p.authorNumber != null && <span className="badge" title="Авторский номер сюрреализма">№{p.authorNumber}</span>}
                  {p.hasVideo && <span className="badge accent">Видео</span>}
                </span>
              </span>
              <span className="archive-card-body">
                <span className="post-meta"><span>{p.dateHuman}</span><span className="dot">·</span><span>{p.uid}</span>{p.authorNumber != null && <><span className="dot">·</span><span>№{p.authorNumber}</span></>}<span className="dot">·</span><span>{MATERIAL_TYPE_LABELS[p.materialType] ?? p.materialType}</span></span>
                <h3>{p.title}</h3>
                <p>{p.summary}</p>
                {(p.entityTitles.length > 0 || p.figures.length > 0) && (
                  <span className="tag-row" style={{ marginTop: 2 }}>
                    {p.entityTitles.slice(0, 2).map((t) => <span className="badge" key={t} style={{ whiteSpace: 'normal', textAlign: 'left' }}>{t}</span>)}
                    {p.entityTitles.length > 2 && <span className="badge">+{p.entityTitles.length - 2}</span>}
                    {p.entityTitles.length === 0 && p.figures.slice(0, 2).map((t) => <span className="badge" key={t}>{t}</span>)}
                  </span>
                )}
              </span>
            </a>
          ))}
        </div>
      ) : (
        <div className="archive-compact-list">
          {filtered.map((p) => (
            <a className="archive-compact" key={p.uid} href={`/archive/${p.uid}/`}>
              <span className="archive-compact-thumb"><img src={p.thumb} alt="" loading="lazy" decoding="async" width="132" height="82" /></span>
              <span className="archive-compact-main">
                <h3>{p.title}</h3>
                <p>{p.summary}</p>
              </span>
              <span className="archive-compact-side">
                <span className="meta">{p.dateHuman}</span>
                <span className="meta">{p.uid}{p.authorNumber != null ? ` · №${p.authorNumber}` : ''}</span>
                <span className="tag-row" style={{ justifyContent: 'flex-end' }}>
                  <span className="badge">{SOURCE_LABELS[p.source] ?? p.sourceName}</span>
                  {p.hasVideo ? <span className="badge accent">Видео</span> : <span className="badge">{MATERIAL_TYPE_LABELS[p.materialType] ?? p.materialType}</span>}
                </span>
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
