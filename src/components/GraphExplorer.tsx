import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Core } from 'cytoscape';

export interface GraphNode {
  id: string; kind: 'entity' | 'event' | 'post'; label: string; category: string; categoryLabel: string;
  url: string; summary: string; meta: string; searchText: string;
}
export interface GraphEdgeSource {
  label: string;
  url: string | null;
  sourceUrl?: string | null;
  siteUrl?: string | null;
  kind?: 'post' | 'extra';
}
export interface GraphEdge {
  id: string; source: string; target: string; type: string; label: string; confidence: 'confirmed' | 'assumed' | string;
  note: string; sources: GraphEdgeSource[];
}

function EdgeSourceLinks({ sources }: { sources: GraphEdgeSource[] }) {
  return (
    <div className="edge-src">
      {sources.map((s, i) => (
        <span key={i} className="edge-src-item">
          {s.url ? <a href={s.url}>{s.label}</a> : <span>{s.label}</span>}
          {s.sourceUrl && <> · <a href={s.sourceUrl} target="_blank" rel="noopener noreferrer">Оригинальная публикация ↗</a></>}
          {s.siteUrl && <> · <a href={s.siteUrl} target="_blank" rel="noopener noreferrer">Страница в архиве «Критиков Steam» ↗</a></>}
        </span>
      ))}
    </div>
  );
}
export interface GraphCategory { id: string; label: string; color: string; count: number; isPosts?: boolean; }

interface Props { nodes: GraphNode[]; edges: GraphEdge[]; categories: GraphCategory[]; }

const NODE_COLOR = (id: string, categories: GraphCategory[]) => categories.find((c) => c.id === id)?.color ?? '#b3a796';
const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function normalize(v: string) { return v.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim(); }

/** Детерминированная раскладка: концентрические кольца вокруг фокуса либо кластеры категорий. */
function computePositions(visibleNodes: GraphNode[], visibleEdges: GraphEdge[], focusId: string | null, depthLimit: number | 'all', categories: GraphCategory[]): Record<string, { x: number; y: number }> {
  const positions: Record<string, { x: number; y: number }> = {};
  const byId = new Map(visibleNodes.map((n) => [n.id, n]));
  const order = new Map(categories.map((c, i) => [c.id, i]));
  if (focusId && byId.has(focusId)) {
    const adj = new Map<string, Set<string>>();
    for (const n of visibleNodes) adj.set(n.id, new Set());
    for (const e of visibleEdges) { adj.get(e.source)?.add(e.target); adj.get(e.target)?.add(e.source); }
    const level = new Map<string, number>([[focusId, 0]]);
    const queue = [focusId];
    while (queue.length) {
      const cur = queue.shift()!;
      const d = level.get(cur)!;
      if (depthLimit !== 'all' && d >= depthLimit) continue;
      for (const next of adj.get(cur) ?? []) {
        if (!level.has(next)) { level.set(next, d + 1); queue.push(next); }
      }
    }
    const rings = new Map<number, GraphNode[]>();
    for (const n of visibleNodes) {
      const d = level.get(n.id);
      if (d === undefined) continue;
      const arr = rings.get(d) ?? [];
      arr.push(n);
      rings.set(d, arr);
    }
    positions[focusId] = { x: 0, y: 0 };
    for (const [d, arr] of rings) {
      if (d === 0) continue;
      arr.sort((a, b) => (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99) || a.label.localeCompare(b.label, 'ru'));
      const radius = d === 1 ? clamp(arr.length * 20, 175, 310) : d === 2 ? clamp(340 + arr.length * 4, 380, 480) : 480 + (d - 2) * 150;
      arr.forEach((n, i) => {
        const angle = (i / arr.length) * Math.PI * 2 - Math.PI / 2 + (d % 2 ? 0.16 : 0);
        positions[n.id] = { x: Math.cos(angle) * radius, y: Math.sin(angle) * radius * 0.74 };
      });
    }
    return positions;
  }
  // Без фокуса: кластеры по категориям.
  const groups = new Map<string, GraphNode[]>();
  for (const n of visibleNodes) {
    const arr = groups.get(n.category) ?? [];
    arr.push(n);
    groups.set(n.category, arr);
  }
  const cats = [...groups.keys()].sort((a, b) => (order.get(a) ?? 99) - (order.get(b) ?? 99));
  const cols = cats.length <= 4 ? Math.max(2, cats.length) : 4;
  const cellW = 600; const cellH = 450;
  cats.forEach((cat, ci) => {
    const arr = (groups.get(cat) ?? []).sort((a, b) => a.label.localeCompare(b.label, 'ru'));
    const cx = (ci % cols) * cellW;
    const cy = Math.floor(ci / cols) * cellH;
    if (arr.length === 1) { positions[arr[0].id] = { x: cx, y: cy }; return; }
    if (cat === 'posts') {
      // Публикации — компактная решётка, чтобы не раздувать кластер.
      const side = Math.ceil(Math.sqrt(arr.length));
      arr.forEach((n, i) => { positions[n.id] = { x: cx + ((i % side) - (side - 1) / 2) * 28, y: cy + (Math.floor(i / side) - (side - 1) / 2) * 28 }; });
      return;
    }
    const radius = Math.max(90, Math.min(220, arr.length * 25));
    arr.forEach((n, i) => {
      const angle = (i / arr.length) * Math.PI * 2 - Math.PI / 2 + (ci % 2 ? 0.2 : 0);
      const r = arr.length > 8 ? radius * (0.68 + 0.32 * ((i % 2))) : radius;
      positions[n.id] = { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r * 0.82 };
    });
  });
  return positions;
}

export default function GraphExplorer({ nodes, edges, categories }: Props) {
  const [mode, setMode] = useState<'graph' | 'list'>('graph');
  const [activeCats, setActiveCats] = useState<Set<string>>(() => new Set(categories.filter((c) => !c.isPosts).map((c) => c.id)));
  const [focusId, setFocusId] = useState<string | null>(null);
  const [noDefaultFocus, setNoDefaultFocus] = useState(false);
  const [depthLimit, setDepthLimit] = useState<number | 'all'>(2);
  const [searchText, setSearchText] = useState('');
  const [searchError, setSearchError] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [cyReady, setCyReady] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const nodesById = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const edgesById = useMemo(() => new Map(edges.map((e) => [e.id, e])), [edges]);
  const focusableNodes = useMemo(() => nodes.filter((n) => n.kind !== 'post').sort((a, b) => a.label.localeCompare(b.label, 'ru')), [nodes]);

  const applyFocus = useCallback((id: string, withPosts = false) => {
    const node = nodesById.get(id);
    if (!node) return;
    setFocusId(node.id);
    setNoDefaultFocus(false);
    setActiveCats((prev) => {
      const next = new Set([...prev, node.category]);
      if (withPosts) next.add('posts');
      return next;
    });
    setSelectedNodeId(node.id);
  }, [nodesById]);

  // Начальное состояние из URL и мобильного режима: по умолчанию фокус на «Зомби Ферме» без публикаций.
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const f = p.get('focus');
    const nofocus = p.get('nofocus') === '1';
    if (nofocus) setNoDefaultFocus(true);
    if (f && [...nodesById.values()].some((n) => n.kind !== 'post' && (n.id === f || normalize(n.label) === normalize(f)))) {
      const node = nodesById.get(f) ?? [...nodesById.values()].find((n) => n.kind !== 'post' && (n.id === f || normalize(n.label) === normalize(f)))!;
      applyFocus(node.id, p.get('posts') === '1');
    } else if (!nofocus && nodesById.has('zombi-ferma')) {
      applyFocus('zombi-ferma', p.get('posts') === '1');
    }
    const d = p.get('depth');
    if (d === 'all') setDepthLimit('all');
    else if (d && ['1', '2', '3'].includes(d)) setDepthLimit(Number(d));
    if (window.innerWidth < 760) setMode('list');
    setHydrated(true);
  }, [nodesById, applyFocus]);

  useEffect(() => {
    if (!hydrated) return;
    const p = new URLSearchParams();
    if (focusId) { p.set('focus', focusId); p.set('depth', String(depthLimit)); }
    else if (noDefaultFocus) p.set('nofocus', '1');
    if (activeCats.has('posts')) p.set('posts', '1');
    window.history.replaceState(null, '', `${window.location.pathname}${p.toString() ? `?${p.toString()}` : ''}`);
  }, [hydrated, focusId, depthLimit, activeCats, noDefaultFocus]);

  const visible = useMemo(() => {
    const visibleNodes = nodes.filter((n) => activeCats.has(n.category));
    const idSet = new Set(visibleNodes.map((n) => n.id));
    let visibleEdges = edges.filter((e) => idSet.has(e.source) && idSet.has(e.target));
    let included = idSet;
    if (focusId && idSet.has(focusId)) {
      const adj = new Map<string, Set<string>>();
      for (const id of idSet) adj.set(id, new Set());
      for (const e of visibleEdges) { adj.get(e.source)?.add(e.target); adj.get(e.target)?.add(e.source); }
      const level = new Map<string, number>([[focusId, 0]]);
      const queue = [focusId];
      while (queue.length) {
        const cur = queue.shift()!;
        const d = level.get(cur)!;
        if (depthLimit !== 'all' && d >= depthLimit) continue;
        for (const next of adj.get(cur) ?? []) {
          if (!level.has(next)) { level.set(next, d + 1); queue.push(next); }
        }
      }
      included = new Set(level.keys());
      visibleEdges = visibleEdges.filter((e) => included.has(e.source) && included.has(e.target));
    }
    const includedNodes = visibleNodes.filter((n) => included.has(n.id));
    const positions = computePositions(includedNodes, visibleEdges, focusId && included.has(focusId) ? focusId : null, depthLimit, categories);
    return { nodes: includedNodes, edges: visibleEdges, positions };
  }, [nodes, edges, activeCats, focusId, depthLimit, categories]);

  const visibleNodeIds = useMemo(() => new Set(visible.nodes.map((n) => n.id)), [visible.nodes]);
  // Сброс выбора, если выбранный узел/связь исчезли из видимой выборки.
  useEffect(() => {
    if (selectedNodeId && !visibleNodeIds.has(selectedNodeId)) setSelectedNodeId(null);
    if (selectedEdgeId && !visible.edges.some((e) => e.id === selectedEdgeId)) setSelectedEdgeId(null);
  }, [visible, selectedNodeId, selectedEdgeId, visibleNodeIds]);

  // Инициализация Cytoscape (ленивая, только когда открыт режим графа).
  useEffect(() => {
    if (mode !== 'graph') return;
    let cancelled = false;
    setCyReady(false);
    const container = containerRef.current;
    if (!container) return;
    import('cytoscape').then((mod) => {
      if (cancelled || !containerRef.current) return;
      const cy = mod.default({
        container,
        elements: [],
        minZoom: 0.16,
        maxZoom: 3.5,
        wheelSensitivity: 0.3,
        boxSelectionEnabled: false,
        selectionType: 'single',
        style: [
          { selector: 'node', style: { 'background-color': 'data(color)', 'border-width': 1.6, 'border-color': 'rgba(12,11,9,.85)', 'label': 'data(displayLabel)', 'font-family': 'Manrope, system-ui, sans-serif', 'font-size': 11, 'font-weight': 600, 'color': '#ece4d8', 'text-valign': 'bottom', 'text-halign': 'center', 'text-margin-y': 5, 'text-wrap': 'wrap', 'text-max-width': 130, 'text-outline-width': 3, 'text-outline-color': '#100f0d', 'text-outline-opacity': 0.9, 'min-zoomed-font-size': 7, 'transition-property': 'opacity, border-color, border-width', 'transition-duration': '0.18s' } as never },
          { selector: 'node[kind = "event"]', style: { 'shape': 'diamond', 'background-color': 'data(color)' } as never },
          { selector: 'node[kind = "post"]', style: { 'shape': 'round-rectangle', 'label': '', 'width': 13, 'height': 13, 'border-width': 1, 'background-color': 'data(color)', 'background-opacity': 0.82 } as never },
          { selector: 'node.focus', style: { 'border-width': 3, 'border-color': '#fff1df', 'font-size': 13 } as never },
          { selector: 'node:selected', style: { 'border-width': 3, 'border-color': '#fff1df' } as never },
          { selector: 'edge', style: { 'width': 1.1, 'line-color': '#9aa685', 'curve-style': 'bezier', 'opacity': 0.52, 'line-style': 'solid', 'target-arrow-shape': 'none' } as never },
          { selector: 'edge[confidence = "assumed"]', style: { 'line-color': '#c8ad76', 'line-style': 'dashed', 'opacity': 0.6 } as never },
          { selector: 'edge.related', style: { 'width': 2.3, 'opacity': 1, 'line-color': '#f2c7a4', 'z-index': 20 } as never },
          { selector: '.faded', style: { 'opacity': 0.1 } as never },
          { selector: 'node.neighbor', style: { 'border-width': 2.4, 'border-color': 'rgba(255,241,223,.75)' } as never },
        ],
        layout: { name: 'preset' },
      });
      cyRef.current = cy;
      cy.on('tap', 'node', (evt) => {
        const id = evt.target.id();
        setSelectedEdgeId(null);
        setSelectedNodeId(id);
      });
      cy.on('tap', 'edge', (evt) => {
        const id = evt.target.id();
        setSelectedNodeId(null);
        setSelectedEdgeId(id);
      });
      cy.on('tap', (evt) => {
        if (evt.target === cy) { setSelectedNodeId(null); setSelectedEdgeId(null); }
      });
      setCyReady(true);
    }).catch(() => { setSearchError('Не удалось загрузить движок графа. Доступен список связей.'); setMode('list'); });
    return () => { cancelled = true; if (cyRef.current) { cyRef.current.destroy(); cyRef.current = null; } setCyReady(false); };
  }, [mode]);

  // Обновление элементов и раскладки.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !cyReady) return;
    cy.batch(() => {
      cy.elements().remove();
      for (const n of visible.nodes) {
        const color = NODE_COLOR(n.category, categories);
        const isEvent = n.kind === 'event';
        const deg = visible.edges.reduce((acc, e) => acc + (e.source === n.id || e.target === n.id ? 1 : 0), 0);
        const size = n.kind === 'post' ? 13 : (isEvent ? 26 : 28) + Math.min(14, deg) * 1.5;
        cy.add({ group: 'nodes', data: { id: n.id, label: n.label, displayLabel: n.kind === 'post' ? '' : (n.label.length > 26 ? n.label.slice(0, 25) + '…' : n.label), color, kind: n.kind, size }, position: visible.positions[n.id] ?? { x: 0, y: 0 } });
        const added = cy.getElementById(n.id);
        added.style({ width: size, height: size });
      }
      for (const e of visible.edges) {
        cy.add({ group: 'edges', data: { id: e.id, source: e.source, target: e.target, confidence: e.confidence, type: e.type } });
      }
    });
    cy.fit(undefined, 46);
    const z = cy.zoom();
    if (z > 1.35) { cy.zoom(1.35); cy.center(); }
    if (z < 0.2) { cy.zoom(0.2); cy.center(); }
  }, [cyReady, visible, categories]);

  // Подсветка выбранного узла/связи.
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy || !cyReady) return;
    cy.batch(() => {
      cy.elements().removeClass('faded related neighbor focus');
      if (!selectedNodeId && !selectedEdgeId) return;
      if (selectedNodeId) {
        const node = cy.getElementById(selectedNodeId);
        if (!node.length) return;
        node.addClass('focus');
        const relatedEdges = node.connectedEdges();
        const neighbors = relatedEdges.connectedNodes().filter((n) => n.id() !== selectedNodeId);
        cy.elements().not(node).not(relatedEdges).not(neighbors).addClass('faded');
        relatedEdges.addClass('related');
        neighbors.addClass('neighbor');
      } else if (selectedEdgeId) {
        const edge = cy.getElementById(selectedEdgeId);
        if (!edge.length) return;
        const ends = edge.connectedNodes();
        cy.elements().not(edge).not(ends).addClass('faded');
        edge.addClass('related');
        ends.addClass('neighbor');
      }
    });
  }, [cyReady, selectedNodeId, selectedEdgeId, visible]);

  const toggleCat = (id: string) => {
    setActiveCats((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      if (next.size === 0) return prev;
      return next;
    });
  };

  const applyFocusSearch = () => {
    const q = normalize(searchText);
    if (!q) { setSearchError('Введите название сущности или события.'); return; }
    const found = focusableNodes.find((n) => normalize(n.label) === q) ?? focusableNodes.find((n) => normalize(n.label).includes(q) || normalize(n.id) === q);
    if (!found) { setSearchError('Сущность не найдена. Попробуйте часть названия, например «Мозговниц» или «Зомби Ферма».'); return; }
    setSearchError('');
    applyFocus(found.id, activeCats.has('posts'));
    setSelectedEdgeId(null);
    setSearchText(found.label);
  };

  const clearFocus = () => { setFocusId(null); setNoDefaultFocus(true); setSelectedNodeId(null); setSelectedEdgeId(null); setSearchText(''); setSearchError(''); };
  const selectAndCenter = (id: string, kind: 'node' | 'edge' = 'node') => {
    if (kind === 'node') { setSelectedEdgeId(null); setSelectedNodeId(id); }
    else { setSelectedNodeId(null); setSelectedEdgeId(id); }
  };

  const zoomGraph = (factor: number) => {
    const cy = cyRef.current;
    if (!cy) return;
    const z = clamp(cy.zoom() * factor, cy.minZoom(), cy.maxZoom());
    cy.zoom({ level: z, renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 } });
  };
  const fitGraph = () => { const cy = cyRef.current; if (cy) { cy.fit(undefined, 46); if (cy.zoom() > 1.35) { cy.zoom(1.35); cy.center(); } } };

  const selectedNode = selectedNodeId ? nodesById.get(selectedNodeId) ?? null : null;
  const selectedEdge = selectedEdgeId ? edgesById.get(selectedEdgeId) ?? null : null;
  const selectedNodeEdges = useMemo(() => selectedNodeId ? visible.edges.filter((e) => e.source === selectedNodeId || e.target === selectedNodeId) : [], [selectedNodeId, visible.edges]);

  const listEdges = useMemo(() => {
    const arr = [...visible.edges];
    if (focusId) {
      arr.sort((a, b) => {
        const ai = a.source === focusId || a.target === focusId ? 0 : 1;
        const bi = b.source === focusId || b.target === focusId ? 0 : 1;
        return ai - bi || (a.confidence === b.confidence ? 0 : a.confidence === 'confirmed' ? -1 : 1) || a.label.localeCompare(b.label, 'ru');
      });
    } else {
      arr.sort((a, b) => (a.confidence === b.confidence ? 0 : a.confidence === 'confirmed' ? -1 : 1) || a.label.localeCompare(b.label, 'ru'));
    }
    return arr;
  }, [visible.edges, focusId]);
  const shownListEdges = listEdges.slice(0, 320);

  return (
    <div className="graph-shell">
      <div className="graph-stage">
        <div className="graph-toolbar">
          <div className="graph-toolbar-row" style={{ flex: '1 1 100%' }}>
            <label className="search-field">
              <span className="sr-only">Найти сущность для фокуса графа</span>
              <svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.6" stroke="currentColor" strokeWidth="1.6"/><path d="m13 13 4.2 4.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"/></svg>
              <input
                list="graph-focus-options"
                type="text"
                value={searchText}
                onChange={(e) => { setSearchText(e.target.value); setSearchError(''); }}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyFocusSearch(); } }}
                placeholder="Найти сущность: Зомби Ферма, Мозговница…"
                aria-label="Поиск сущности для фокуса графа"
                autoComplete="off"
                spellCheck={false}
              />
              <datalist id="graph-focus-options">
                {focusableNodes.map((n) => <option key={n.id} value={n.label}>{n.categoryLabel}</option>)}
              </datalist>
            </label>
            <button type="button" className="btn btn-small btn-primary" onClick={applyFocusSearch}>Сфокусировать</button>
            {focusId && <button type="button" className="btn btn-small" onClick={clearFocus}>Сбросить фокус</button>}
            <label className="flex center gap-1 small muted" style={{ whiteSpace: 'nowrap' }}>
              Глубина
              <select className="select select-compact" value={String(depthLimit)} onChange={(e) => setDepthLimit(e.target.value === 'all' ? 'all' : Number(e.target.value))} disabled={!focusId} aria-label="Ограничить глубину отображения">
                <option value="1">1 шаг</option>
                <option value="2">2 шага</option>
                <option value="3">3 шага</option>
                <option value="all">Без ограничения</option>
              </select>
            </label>
            <div className="graph-mode-switch" role="group" aria-label="Представление графа">
              <button type="button" className={mode === 'graph' ? 'is-active' : ''} onClick={() => setMode('graph')} aria-pressed={mode === 'graph'}>Граф</button>
              <button type="button" className={mode === 'list' ? 'is-active' : ''} onClick={() => setMode('list')} aria-pressed={mode === 'list'}>Список связей</button>
            </div>
          </div>
          {searchError && <div className="small" style={{ color: 'var(--danger)', flex: '1 1 100%' }} role="alert">{searchError}</div>}
          {focusId && (
            <div className="small muted" style={{ flex: '1 1 100%', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span className="badge accent">Фокус: {nodesById.get(focusId)?.label ?? focusId}</span>
              <span>Показаны узлы в пределах {depthLimit === 'all' ? 'всей доступной сети' : `${depthLimit} ${depthLimit === 1 ? 'шага' : 'шагов'}`} от фокуса среди включённых категорий.</span>
            </div>
          )}
        </div>

        <div className="graph-filters" aria-label="Фильтр категорий">
          <div className="graph-filter-row">
            <span className="graph-filter-label">Категории</span>
            {categories.map((c) => (
              <button key={c.id} type="button" className={`graph-toggle${activeCats.has(c.id) ? ' is-active' : ' is-off'}`} onClick={() => toggleCat(c.id)} aria-pressed={activeCats.has(c.id)} title={`${c.label}: ${c.count}`}>
                <i style={{ background: c.color }} />{c.label} <span style={{ color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', fontSize: '.62rem' }}>{c.count}</span>
              </button>
            ))}
          </div>
        </div>

        {mode === 'graph' ? (
          <div className="graph-body">
            <div className="graph-canvas-inner">
              <div ref={containerRef} className="graph-canvas" aria-label={`Интерактивный граф: ${visible.nodes.length} узлов, ${visible.edges.length} связей. Доступная альтернатива — список связей.`} />
              {visible.nodes.length === 0 && <div className="graph-empty">В выбранных категориях нет узлов. Включите хотя бы одну категорию.</div>}
              {!cyReady && visible.nodes.length > 0 && <div className="graph-empty" style={{ position: 'absolute', inset: 0 }}>Подготовка графа…</div>}
              <div className="graph-hint">колесо — масштаб · перетаскивание фона — панорама · клик по узлу или связи — подробности</div>
              <div className="atlas-zoom" style={{ position: 'absolute', right: 12, top: 12, marginLeft: 0, zIndex: 3 }}>
                <button type="button" onClick={() => zoomGraph(1.25)} aria-label="Приблизить граф">+</button>
                <button type="button" onClick={() => zoomGraph(0.8)} aria-label="Отдалить граф">−</button>
                <button type="button" onClick={fitGraph} aria-label="Показать весь граф" style={{ width: 'auto', padding: '0 10px', fontSize: '.72rem' }}>Вся сеть</button>
              </div>
              <div className="graph-legend" aria-hidden="true">
                <span><i style={{ borderTopColor: '#9aa685' }} />подтверждено</span>
                <span><i className="dashed" style={{ borderTopColor: '#c8ad76' }} />предположительно</span>
                <span><i className="dot" />сущность / событие / публикация</span>
                <span>Публикации: {activeCats.has('posts') ? 'включены' : 'выключены'} · показано {visible.nodes.length} узлов, {visible.edges.length} связей</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="graph-list-view">
            <p className="graph-list-note">
              Компактный список связей для мобильных устройств и доступная альтернатива графу. Показано связей: {shownListEdges.length} из {listEdges.length}{listEdges.length > shownListEdges.length ? ' (первые 320; сузьте категории или включите фокус)' : ''}. Узлов в выборке: {visible.nodes.length}.
            </p>
            {shownListEdges.length === 0 ? <div className="graph-empty">В выборке нет связей. Включите категории или снимите ограничение глубины.</div> : shownListEdges.map((e) => {
              const a = nodesById.get(e.source); const b = nodesById.get(e.target);
              if (!a || !b) return null;
              return (
                <div className="graph-list-edge" key={e.id}>
                  <div className="ge-main">
                    <div className="ge-title">
                      {a.url ? <a href={a.url}>{a.label}</a> : a.label} <span style={{ color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', fontSize: '.68rem' }}>{a.kind === 'post' ? 'публикация' : a.kind === 'event' ? 'событие' : 'сущность'}</span>
                      <span style={{ color: 'var(--text-mute)', margin: '0 6px' }}>—</span>
                      {e.label}
                      <span style={{ color: 'var(--text-mute)', margin: '0 6px' }}>→</span>
                      {b.url ? <a href={b.url}>{b.label}</a> : b.label} <span style={{ color: 'var(--text-mute)', fontFamily: 'var(--font-mono)', fontSize: '.68rem' }}>{b.kind === 'post' ? 'публикация' : b.kind === 'event' ? 'событие' : 'сущность'}</span>
                    </div>
                    <div className="ge-rel">
                      <span className={`badge ${e.confidence === 'assumed' ? 'gold' : 'green'}`}>{e.confidence === 'assumed' ? 'предположительно' : 'подтверждено'}</span>{' '}
                      {e.note && <span>{e.note}</span>}
                    </div>
                    {e.sources.length > 0 && (
                      <div className="ge-src">
                        <EdgeSourceLinks sources={e.sources} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <aside className="graph-details" aria-live="polite" aria-label="Подробности выбранного элемента графа">
        {selectedNode ? (
          <>
            <div className="a-badges" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span className="badge accent">{selectedNode.kind === 'post' ? 'Публикация' : selectedNode.kind === 'event' ? 'Событие' : selectedNode.categoryLabel}</span>
              {selectedNode.kind !== 'post' && <span className="badge">{selectedNode.meta}</span>}
            </div>
            <h2>{selectedNode.label}</h2>
            {selectedNode.kind === 'post' && <p className="mono" style={{ color: 'var(--text-mute)', marginTop: -6 }}>{selectedNode.id.replace('post-', '')} · {selectedNode.meta}</p>}
            <p>{selectedNode.summary}</p>
            <div className="link-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <a className="btn btn-small btn-primary" href={selectedNode.url}>{selectedNode.kind === 'post' ? 'Открыть публикацию →' : selectedNode.kind === 'event' ? 'Открыть событие →' : 'Открыть статью →'}</a>
              {selectedNode.kind !== 'post' && <button type="button" className="btn btn-small" onClick={() => applyFocus(selectedNode.id, activeCats.has('posts'))}>Сфокусировать граф</button>}
            </div>
            <h3>Связи в выборке ({selectedNodeEdges.length})</h3>
            {selectedNodeEdges.length === 0 ? <p>У этого узла нет связей среди включённых категорий и глубины. Включите «Публикации» или снимите фокус.</p> : (
              <div className="edge-list">
                {selectedNodeEdges.slice(0, 24).map((e) => {
                  const otherId = e.source === selectedNode.id ? e.target : e.source;
                  const other = nodesById.get(otherId);
                  const node = nodesById.get(selectedNode.id);
                  const direction = e.type === 'publication_mentions' ? (node?.kind === 'post' ? 'упоминает' : 'упоминается в') : e.type === 'event_related' ? 'связано с событием' : e.label;
                  return (
                    <div className="graph-edge-item" key={e.id}>
                      <div className="edge-head">
                        <button type="button" className="chip-link" onClick={() => selectAndCenter(otherId, 'node')}>{other?.label ?? otherId}</button>
                        <span>{direction}</span>
                        <span className={`badge ${e.confidence === 'assumed' ? 'gold' : 'green'}`}>{e.confidence === 'assumed' ? 'предположительно' : 'подтверждено'}</span>
                      </div>
                      {e.note && <div className="edge-note">{e.note}</div>}
                      {e.sources.length > 0 && <EdgeSourceLinks sources={e.sources} />}
                      <button type="button" className="link-arrow" style={{ background: 'transparent', border: 0, padding: 0, marginTop: 6, fontSize: '.76rem' }} onClick={() => selectAndCenter(e.id, 'edge')}>Показать связь отдельно →</button>
                    </div>
                  );
                })}
                {selectedNodeEdges.length > 24 && <p className="small muted">Показаны первые 24 связи. Остальные доступны в режиме «Список связей».</p>}
              </div>
            )}
          </>
        ) : selectedEdge ? (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <span className="badge accent">Связь</span>
              <span className={`badge ${selectedEdge.confidence === 'assumed' ? 'gold' : 'green'} badge-dot`}>{selectedEdge.confidence === 'assumed' ? 'Предполагаемая / не подтверждённая' : 'Подтверждена источником'}</span>
            </div>
            <h2 style={{ fontSize: '1.55rem' }}>{selectedEdge.label}</h2>
            <div className="edge-list">
              <div className="graph-edge-item">
                <div className="edge-head">
                  <button type="button" className="chip-link" onClick={() => selectAndCenter(selectedEdge.source, 'node')}>{nodesById.get(selectedEdge.source)?.label ?? selectedEdge.source}</button>
                  <span>→</span>
                  <button type="button" className="chip-link" onClick={() => selectAndCenter(selectedEdge.target, 'node')}>{nodesById.get(selectedEdge.target)?.label ?? selectedEdge.target}</button>
                </div>
                {selectedEdge.note && <div className="edge-note">{selectedEdge.note}</div>}
                <EdgeSourceLinks sources={selectedEdge.sources} />
              </div>
            </div>
            <p className="small muted">Тип связи: {selectedEdge.type}. «Подтверждена источником» означает, что связь прямо названа в публикации или наблюдается на изображении; это не независимая проверка факта. Пунктирные связи — предположения или версии рассказчиков.</p>
            <button type="button" className="btn btn-small" onClick={() => { setSelectedEdgeId(null); }}>Назад к обзору</button>
          </>
        ) : (
          <>
            <div className="kicker" style={{ marginBottom: 0 }}>Граф взаимосвязей</div>
            <h2>Как читать граф</h2>
            <p>Узлы — сущности энциклопедии, события и публикации; рёбра — типизированные связи. Это не атлас: здесь нет пространственных координат, только смысловые и источниковые отношения.</p>
            <div className="graph-edge-item">
              <div className="edge-head"><span style={{ color: '#c2cda9' }}>Сплошная линия</span><span className="badge green">Подтверждена источником</span></div>
              <div className="edge-note">Связь прямо указана в тексте публикации или наблюдается на изображении.</div>
            </div>
            <div className="graph-edge-item">
              <div className="edge-head"><span style={{ color: '#e0c996' }}>Пунктирная линия</span><span className="badge gold">Предполагаемая</span></div>
              <div className="edge-note">Версия рассказчика, следствие сходства названий или редакционная гипотеза; не подтверждена.</div>
            </div>
            <h3>Что показано сейчас</h3>
            <p>Узлов: {visible.nodes.length} из {nodes.length}. Связей: {visible.edges.length} из {edges.length}.</p>
            <p className="small muted">Публикации ({categories.find((c) => c.isPosts)?.count ?? 0}) скрыты по умолчанию, чтобы обзор сущностей оставался читаемым. Включите категорию «Публикации» в панели фильтров, чтобы увидеть, какие первоисточники упоминают выбранные сущности. На узком экране по умолчанию открыт компактный список связей.</p>
            <h3>Подсказки</h3>
            <ul className="unknowns" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              <li>Введите сущность в поиск и нажмите «Сфокусировать»: граф покажет её окружение в пределах выбранной глубины.</li>
              <li>Клик по узлу или ребру открывает сведения и источники связи.</li>
              <li>Клик по фону снимает выделение; колесо мыши и кнопки «+ / −» управляют масштабом.</li>
              <li>Кнопка «Список связей» даёт линейную доступную версию графа.</li>
            </ul>
            <a className="link-arrow" href="/docs/#graph">Документация по графу →</a>
          </>
        )}
      </aside>
    </div>
  );
}
