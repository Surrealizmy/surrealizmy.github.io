import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';

export interface AtlasObjectDetail {
  id: string; title: string; aliases: string[]; layer: string; kind: string; categoryLabel: string;
  x: number; y: number; summary: string; unknowns: string[]; detailRoute: string | null; entityUrl: string;
  relatedEntities: { id: string; title: string; url: string; label: string; confidence: string }[];
  events: { title: string; url: string; dateLabel: string }[];
  posts: { uid: string; url: string; title: string; dateHuman: string; authorNumber?: number | null; sourceUrl?: string | null; siteUrl?: string | null; thumb: string }[];
  hypotheses: { title: string; url: string }[];
}
export interface AtlasConnectionLite { id: string; from: string; to: string; label: string; confidence: string; note: string; sources: { label: string; url: string | null; sourceUrl?: string | null; siteUrl?: string | null; kind?: 'post' | 'extra' }[]; }
export interface AtlasLayerLite { id: string; title: string; subtitle: string; color: string; description: string; }

interface Props { objects: AtlasObjectDetail[]; connections: AtlasConnectionLite[]; layers: AtlasLayerLite[]; disclaimer: string; }

const LAYER_COLORS: Record<string, string> = { earthly: '#d39a6d', states: '#d0b583', spaces: '#8aa5ab' };
const VIEW_W = 1000;
const VIEW_H = 700;
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function wrapLabel(title: string, max = 19): string[] {
  const words = title.replace(/\s*\(.*?\)\s*/g, ' ').trim().split(/\s+/);
  const lines: string[] = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur + ' ' + w).trim().length > max && cur) lines.push(w);
    else lines[lines.length - 1] = (cur + ' ' + w).trim();
  }
  return lines.slice(0, 3);
}

function SearchIcon() {
  return <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" stroke="currentColor" strokeWidth="1.6"/><path d="m13 13 4.2 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>;
}

export default function AtlasExplorer({ objects, connections, layers, disclaimer }: Props) {
  const [activeLayers, setActiveLayers] = useState<Set<string>>(new Set(layers.map((l) => l.id)));
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, k: 1 });
  const svgRef = useRef<SVGSVGElement>(null);
  const dragRef = useRef<{ pointerId: number; startX: number; startY: number; originX: number; originY: number } | null>(null);

  const visibleObjects = useMemo(() => objects.filter((o) => activeLayers.has(o.layer)), [objects, activeLayers]);
  const normalizedQuery = query.trim().toLowerCase().replace(/ё/g, 'е');
  const matches = useMemo(() => {
    if (!normalizedQuery) return new Set(visibleObjects.map((o) => o.id));
    return new Set(visibleObjects.filter((o) => `${o.title} ${o.aliases.join(' ')}`.toLowerCase().replace(/ё/g, 'е').includes(normalizedQuery)).map((o) => o.id));
  }, [visibleObjects, normalizedQuery]);
  const selected = selectedId ? objects.find((o) => o.id === selectedId) ?? null : null;
  const selectedConnections = selected ? connections.filter((c) => c.from === selected.id || c.to === selected.id) : [];
  const connectedIds = new Set(selectedConnections.flatMap((c) => [c.from, c.to]));

  const toggleLayer = (id: string) => {
    setActiveLayers((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      if (next.size === 0) return prev;
      return next;
    });
  };

  const setZoom = (factor: number, cx = VIEW_W / 2, cy = VIEW_H / 2) => {
    setView((v) => {
      const k = clamp(v.k * factor, 0.6, 3.2);
      const ox = (cx - v.x) / v.k;
      const oy = (cy - v.y) / v.k;
      return { k, x: cx - ox * k, y: cy - oy * k };
    });
  };

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = svg.getBoundingClientRect();
      const cx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
      const cy = ((e.clientY - rect.top) / rect.height) * VIEW_H;
      const factor = Math.exp(-e.deltaY * 0.0014);
      setView((v) => {
        const k = clamp(v.k * factor, 0.6, 3.2);
        const ox = (cx - v.x) / v.k;
        const oy = (cy - v.y) / v.k;
        return { k, x: cx - ox * k, y: cy - oy * k };
      });
    };
    svg.addEventListener('wheel', onWheel, { passive: false });
    return () => svg.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    dragRef.current = {
      pointerId: e.pointerId,
      startX: ((e.clientX - rect.left) / rect.width) * VIEW_W,
      startY: ((e.clientY - rect.top) / rect.height) * VIEW_H,
      originX: view.x, originY: view.y,
    };
    svg.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const d = dragRef.current;
    const svg = svgRef.current;
    if (!d || !svg || d.pointerId !== e.pointerId) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const y = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    setView((v) => ({ ...v, x: d.originX + (x - d.startX), y: d.originY + (y - d.startY) }));
  };
  const endDrag = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
      svgRef.current?.releasePointerCapture?.(e.pointerId);
    }
  };

  const onSearchKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const first = visibleObjects.find((o) => matches.has(o.id));
      if (first) setSelectedId(first.id);
    }
    if (e.key === 'Escape') setQuery('');
  };

  const layerLabel = (id: string) => layers.find((l) => l.id === id)?.title ?? id;

  return (
    <div className="atlas-shell">
      <div>
        <div className="atlas-layer-bar" role="group" aria-label="Слои схемы">
          {layers.map((l) => (
            <button key={l.id} type="button" className={`atlas-layer-chip${activeLayers.has(l.id) ? ' is-active' : ''}`} onClick={() => toggleLayer(l.id)} aria-pressed={activeLayers.has(l.id)} style={{ color: activeLayers.has(l.id) ? LAYER_COLORS[l.id] : undefined }}>
              <i style={{ background: LAYER_COLORS[l.id] }} />
              {l.title}
              <span style={{ color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', fontSize: '.62rem' }}>{objects.filter((o) => o.layer === l.id).length}</span>
            </button>
          ))}
        </div>
        <div className="atlas-stage">
          <div className="atlas-toolbar">
            <div className="atlas-search">
              <SearchIcon />
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={onSearchKey} placeholder="Найти объект на схеме…" aria-label="Поиск объекта в атласе" autoComplete="off" spellCheck={false} />
            </div>
            {normalizedQuery && <span className="badge accent" style={{ alignSelf: 'center' }}>{matches.size} совпад.</span>}
            <div className="atlas-zoom" role="group" aria-label="Масштаб схемы">
              <button type="button" onClick={() => setZoom(1.25)} aria-label="Приблизить">+</button>
              <button type="button" onClick={() => setZoom(0.8)} aria-label="Отдалить">−</button>
              <button type="button" onClick={() => setView({ x: 0, y: 0, k: 1 })} aria-label="Сбросить масштаб и положение" style={{ width: 'auto', padding: '0 10px', fontSize: '.72rem' }}>Сброс</button>
            </div>
          </div>

          <svg
            ref={svgRef}
            className="atlas-svg"
            viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
            role="application"
            aria-label="Схематическая карта пространств. Не является географической картой. Используйте мышь или касание для перемещения, кнопки масштаба и список объектов для выбора."
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
          >
            <defs>
              <pattern id="atlasGrid" width="50" height="50" patternUnits="userSpaceOnUse">
                <path d="M50 0H0V50" fill="none" stroke="rgba(236,228,214,.045)" strokeWidth="1" />
              </pattern>
              <radialGradient id="glowA" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#d39a6d" stopOpacity=".12"/><stop offset="1" stopColor="#d39a6d" stopOpacity="0"/></radialGradient>
              <radialGradient id="glowB" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#d0b583" stopOpacity=".11"/><stop offset="1" stopColor="#d0b583" stopOpacity="0"/></radialGradient>
              <radialGradient id="glowC" cx="50%" cy="50%" r="50%"><stop offset="0" stopColor="#8aa5ab" stopOpacity=".12"/><stop offset="1" stopColor="#8aa5ab" stopOpacity="0"/></radialGradient>
            </defs>
            <rect width={VIEW_W} height={VIEW_H} fill="#100f0d" />
            <rect width={VIEW_W} height={VIEW_H} fill="url(#atlasGrid)" />

            <g transform={`translate(${view.x} ${view.y}) scale(${view.k})`}>
              {/* Схематические области слоёв — не география */}
              <g opacity={0.95} pointerEvents="none">
                <ellipse cx="238" cy="360" rx="222" ry="292" fill="url(#glowA)" stroke="rgba(211,154,109,.22)" strokeDasharray="3 7" />
                <ellipse cx="524" cy="426" rx="122" ry="180" fill="url(#glowB)" stroke="rgba(208,181,131,.22)" strokeDasharray="3 7" />
                <ellipse cx="806" cy="370" rx="190" ry="300" fill="url(#glowC)" stroke="rgba(138,165,171,.22)" strokeDasharray="3 7" />
                <text x="34" y="70" fill="rgba(211,154,109,.75)" fontSize="11" fontFamily="ui-monospace, Consolas, monospace" letterSpacing="2">СЛОЙ I · ТЕРРИТОРИИ И МЕСТА</text>
                <text x="426" y="242" fill="rgba(208,181,131,.8)" fontSize="11" fontFamily="ui-monospace, Consolas, monospace" letterSpacing="2">СЛОЙ II · ГОСУДАРСТВА</text>
                <text x="648" y="58" fill="rgba(138,165,171,.85)" fontSize="11" fontFamily="ui-monospace, Consolas, monospace" letterSpacing="2">СЛОЙ III · ПРОСТРАНСТВА И РЕАЛЬНОСТИ</text>
                <text x="500" y="684" textAnchor="middle" fill="rgba(236,228,214,.36)" fontSize="10" fontFamily="ui-monospace, Consolas, monospace" letterSpacing="1.4">СХЕМА НЕ ЯВЛЯЕТСЯ КАРТОЙ · РАССТОЯНИЯ И НАПРАВЛЕНИЯ НЕ УСТАНОВЛЕНЫ</text>
              </g>

              {/* Связи */}
              <g pointerEvents="none">
                {connections.map((c) => {
                  const a = objects.find((o) => o.id === c.from);
                  const b = objects.find((o) => o.id === c.to);
                  if (!a || !b) return null;
                  const bothVisible = activeLayers.has(a.layer) && activeLayers.has(b.layer);
                  if (!bothVisible) return null;
                  const incident = selected && (c.from === selected.id || c.to === selected.id);
                  const dim = selected && !incident;
                  const dimBySearch = normalizedQuery && !(matches.has(a.id) && matches.has(b.id));
                  const stroke = LAYER_COLORS[a.layer] ?? '#cf8b5d';
                  const mx = (a.x + b.x) / 2; const my = (a.y + b.y) / 2;
                  const bend = 16;
                  const dx = b.x - a.x; const dy = b.y - a.y; const len = Math.hypot(dx, dy) || 1;
                  const cx = mx - (dy / len) * bend; const cy = my + (dx / len) * bend;
                  return (
                    <g key={c.id} opacity={dim ? 0.15 : dimBySearch ? 0.16 : incident ? 0.95 : 0.42}>
                      <path d={`M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`} fill="none" stroke={incident ? '#f2c7a4' : stroke} strokeWidth={incident ? 2 : 1.25} strokeDasharray={c.confidence === 'assumed' ? '5 5' : undefined} strokeLinecap="round" />
                      {incident && (
                        <text x={cx} y={cy - 6} textAnchor="middle" fill="#f4dfc8" fontSize="10.5" fontFamily="ui-monospace, Consolas, monospace" style={{ paintOrder: 'stroke', stroke: '#100f0d', strokeWidth: 4 }}>
                          {c.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </g>

              {/* Узлы */}
              {objects.map((o) => {
                const visible = activeLayers.has(o.layer);
                if (!visible) return null;
                const isMatch = matches.has(o.id);
                const isSelected = selectedId === o.id;
                const isConnected = selected ? connectedIds.has(o.id) : false;
                const dim = (normalizedQuery && !isMatch) || (selected && !isSelected && !isConnected);
                const color = LAYER_COLORS[o.layer] ?? '#d39a6d';
                const labelLines = wrapLabel(o.title);
                const labelLeft = o.x > 790;
                const labelX = labelLeft ? o.x - 17 : o.x + 17;
                const textAnchor = labelLeft ? 'end' : 'start';
                const labelY = o.y - (labelLines.length - 1) * 5 + 4;
                const isDiamond = o.kind === 'reality';
                const isSquare = o.kind === 'state' || o.kind === 'coordinate';
                return (
                  <g key={o.id} className="atlas-node-hit" transform={`translate(${o.x} ${o.y})`} opacity={dim ? 0.22 : 1} tabIndex={0} role="button" aria-label={`${o.title}. ${o.categoryLabel}. ${o.summary}`} aria-pressed={isSelected}
                    onClick={(e) => { e.stopPropagation(); setSelectedId(o.id); }}
                    onPointerDown={(e) => e.stopPropagation()}
                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSelectedId(o.id); } }}
                  >
                    {isSelected && <circle r="25" fill="none" stroke="#fff1df" strokeOpacity=".75" strokeWidth="1.2" strokeDasharray="2 4" />}
                    {normalizedQuery && isMatch && !isSelected && <circle r="21" fill="none" stroke={color} strokeOpacity=".6" strokeWidth="1" />}
                    {isDiamond ? (
                      <rect className="node-ring" x="-11" y="-11" width="22" height="22" transform="rotate(45)" fill="#171411" stroke={isSelected ? '#fff1df' : color} strokeWidth={isSelected ? 2.4 : 1.8} />
                    ) : isSquare ? (
                      <rect className="node-ring" x="-10" y="-10" width="20" height="20" rx="2" fill="#171411" stroke={isSelected ? '#fff1df' : color} strokeWidth={isSelected ? 2.4 : 1.8} />
                    ) : (
                      <circle className="node-ring" r="11" fill="#171411" stroke={isSelected ? '#fff1df' : color} strokeWidth={isSelected ? 2.4 : 1.8} />
                    )}
                    <circle r="3.4" fill={color} />
                    <circle r="26" fill="transparent" />
                    <text x={labelX} y={labelY} textAnchor={textAnchor} fill={isSelected ? '#fff5e8' : 'rgba(236,228,214,.88)'} fontSize="12.2" fontWeight={isSelected ? 700 : 500} fontFamily="'Manrope Variable', Manrope, system-ui, sans-serif" style={{ paintOrder: 'stroke', stroke: '#100f0d', strokeWidth: 4, strokeLinejoin: 'round' }}>
                      {labelLines.map((line, i) => <tspan key={i} x={labelX} dy={i === 0 ? 0 : 14}>{line}</tspan>)}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>

          <div className="atlas-legend" aria-hidden="true">
            <span><i className="dot" style={{ background: '#d39a6d' }} />Территории и места</span>
            <span><i className="dot" style={{ background: '#d0b583' }} />Государства</span>
            <span><i className="dot" style={{ background: '#8aa5ab' }} />Пространства</span>
            <span><i />подтверждено источником</span>
            <span><i className="dashed" />предположительно</span>
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>{disclaimer}</p>
      </div>

      <aside className="atlas-panel" aria-live="polite" aria-label="Сведения о выбранном объекте">
        {!selected ? (
          <>
            <div className="kicker" style={{ marginBottom: 0 }}>Атлас мироздания</div>
            <h2>Выберите объект на схеме</h2>
            <p>На схеме {objects.length} объектов: территории, острова, государства, пространственные структуры и координатные конструкции. Щёлкните по узлу или найдите его поиском.</p>
            <div className="warn-box">Схема не является картой. Местоположение, расстояния и направления объектов не установлены; их размещение здесь условно и служит только навигации по источникам.</div>
            <h3>Слои</h3>
            {layers.map((l) => (
              <p key={l.id}><span style={{ color: LAYER_COLORS[l.id], fontFamily: 'var(--font-mono)', fontSize: '.68rem', letterSpacing: '.05em' }}>{l.title.toUpperCase()}</span><br />{l.description}</p>
            ))}
            <p className="small muted">Отдельная детальная карта существует пока только для одной территории — <a href="/spaces/neidentifitsirovannaya-territoriya/">трёхмерной реконструкции «Неидентифицированная территория»</a>.</p>
          </>
        ) : (
          <>
            <div className="a-badges">
              <span className="badge accent">{layerLabel(selected.layer)}</span>
              <span className="badge">{selected.categoryLabel}</span>
            </div>
            <h2>{selected.title}</h2>
            {selected.aliases.length > 0 && <p className="mono" style={{ color: 'var(--text-mute)', marginTop: -6 }}>{selected.aliases.join(' · ')}</p>}
            <div className="warn-box">Координаты не установлены. {selected.detailRoute ? 'Доступна отдельная 3D-реконструкция (не канон).' : 'Положение узла на схеме условно и не является географическим.'}</div>
            <p>{selected.summary}</p>
            {selected.unknowns.length > 0 && (
              <>
                <h3>Остаётся неизвестным</h3>
                <ul className="unknowns">{selected.unknowns.map((u) => <li key={u}>{u}</li>)}</ul>
              </>
            )}
            {selectedConnections.length > 0 && (
              <>
                <h3>Связи на схеме</h3>
                <div className="edge-list">
                  {selectedConnections.map((c) => {
                    const otherId = c.from === selected.id ? c.to : c.from;
                    const other = objects.find((o) => o.id === otherId);
                    return (
                      <div className="graph-edge-item" key={c.id}>
                        <div className="edge-head">
                          <button type="button" className="chip-link" onClick={() => setSelectedId(otherId)}>{other?.title ?? otherId}</button>
                          <span className={`badge ${c.confidence === 'assumed' ? 'gold' : 'green'}`}>{c.confidence === 'assumed' ? 'предположительно' : 'подтверждено'}</span>
                        </div>
                        <div className="edge-note">{c.label}. {c.note}</div>
                        <div className="edge-src">
                          {c.sources.map((s, i) => (
                            <span key={i} className="edge-src-item">
                              {s.url ? <a href={s.url}>{s.label}</a> : <span>{s.label}</span>}
                              {s.sourceUrl && <> · <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer">Оригинальная публикация ↗</a></>}
                              {s.siteUrl && <> · <a href={s.siteUrl} target="_blank" rel="noopener noreferrer">Страница в архиве «Критиков Steam» ↗</a></>}
                            </span>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
            {selected.relatedEntities.length > 0 && (
              <>
                <h3>Связанные сущности</h3>
                <div className="tag-row">{selected.relatedEntities.map((r) => <a className="chip-link" href={r.url} key={r.id}>{r.title} <span style={{ color: 'var(--text-mute)' }}>→</span></a>)}</div>
              </>
            )}
            {selected.events.length > 0 && (
              <>
                <h3>Связанные события</h3>
                <div className="event-link-list">{selected.events.map((ev) => <a className="event-link-card" href={ev.url}><span className="meta">{ev.dateLabel}</span><span className="t">{ev.title}</span></a>)}</div>
              </>
            )}
            {selected.posts.length > 0 && (
              <>
                <h3>Первоисточники</h3>
                <div className="source-posts">
                  {selected.posts.map((p) => (
                    <div className="source-post-item" key={p.uid}>
                      <a className="source-post-row" href={p.url}>
                        <img src={p.thumb} alt="" loading="lazy" decoding="async" width="86" height="54" />
                        <span><span className="t">{p.title}</span><span className="meta" style={{ display: 'block' }}>{p.uid}{p.authorNumber != null ? ` · №${p.authorNumber}` : ''} · {p.dateHuman}</span></span>
                      </a>
                      <div className="source-post-links">
                        <a href={p.url}>Публикация в архиве портала →</a>
                        {p.sourceUrl && <a href={p.sourceUrl} target="_blank" rel="noopener noreferrer">Оригинальная публикация ↗</a>}
                        {p.siteUrl && <a href={p.siteUrl} target="_blank" rel="noopener noreferrer">Страница в архиве «Критиков Steam» ↗</a>}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
            <div className="link-row">
              <a className="btn btn-small btn-primary" href={selected.entityUrl}>Статья в энциклопедии →</a>
              {selected.detailRoute && <a className="btn btn-small" href={selected.detailRoute}>Войти в 3D-пространство →</a>}
              <button type="button" className="btn btn-small btn-ghost" onClick={() => setSelectedId(null)}>Снять выбор</button>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
