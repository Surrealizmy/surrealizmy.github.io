import archiveJson from '../data/archive/zombie-farm.json';
import manifestJson from '../data/archive/manifest.json';
import importMetaJson from '../data/archive/import-meta.json';
import formattingJson from '../data/editorial/post-formatting.json';
import postSourcesJson from '../data/editorial/post-sources.json';
import postEditsJson from '../data/editorial/post-edits.json';
import analysesJson from '../data/analysis/post-analyses.json';
import registryJson from '../data/analysis/processing-registry.json';
import categoriesJson from '../data/encyclopedia/categories.json';
import entitiesJson from '../data/encyclopedia/entities.json';
import claimsJson from '../data/encyclopedia/claims.json';
import eventsJson from '../data/encyclopedia/events.json';
import relationsJson from '../data/encyclopedia/relations.json';
import sourcesExtraJson from '../data/encyclopedia/sources-extra.json';
import hypothesesJson from '../data/hypotheses/hypotheses.json';
import contradictionsJson from '../data/hypotheses/contradictions.json';
import projectChronologyJson from '../data/timeline/project-chronology.json';
import spacesJson from '../data/atlas/spaces.json';
import scenesJson from '../data/three-d/scenes.json';
import { CATEGORY_ORDER, CATEGORY_TITLES, MATERIAL_TYPE_LABELS, STUDY_STATUS_LABELS } from './labels';
import { buildFormattedHtml } from './formatting';
import type {
  AnalysisRecord, ArchiveFile, AtlasData, Category, Claim, Contradiction, Entity, ExtraSource,
  Hypothesis, Post, PostEditsFile, PostFormattingFile, PostSourcesFile, PostWithAnalysis, ProjectChronology, Relation, ThreeDScene, UniverseEvent,
} from './types';

export const archive = archiveJson as unknown as ArchiveFile;
export const manifest = manifestJson as unknown as { count: number; uids: string[]; files: Record<string, { bytes: number; sha256: string }> };
export const importMeta = importMetaJson as unknown as Record<string, unknown>;
export const formattingLayer = formattingJson as unknown as PostFormattingFile;
export const postSourcesLayer = postSourcesJson as unknown as PostSourcesFile;
export const postEditsLayer = postEditsJson as unknown as PostEditsFile;

export const formattingByUid = new Map(formattingLayer.posts.map((p) => [p.uid, p]));
export const sourceByUid = new Map(postSourcesLayer.posts.map((p) => [p.uid, p]));
export const editByUid = new Map(postEditsLayer.posts.map((p) => [p.uid, p]));
export const analyses = analysesJson as unknown as {
  schema: string; version: string; analyzedAt: string; method: string;
  coverage: { total: number; analyzed: number; missing: string[] };
  posts: AnalysisRecord[];
};
export const registry = registryJson as unknown as { total: number; analyzed: number; missing: string[]; records: { uid: string; analyzed: boolean }[] };
export const categories = categoriesJson as unknown as Category[];
export const entities = entitiesJson as unknown as Entity[];
export const claims = claimsJson as unknown as Claim[];
export const events = eventsJson as unknown as UniverseEvent[];
export const relations = relationsJson as unknown as Relation[];
export const extraSources = sourcesExtraJson as unknown as ExtraSource[];
export const hypotheses = hypothesesJson as unknown as Hypothesis[];
export const contradictions = contradictionsJson as unknown as Contradiction[];
export const projectChronology = projectChronologyJson as unknown as ProjectChronology;
export const atlas = spacesJson as unknown as AtlasData;
export const scenes = (scenesJson as unknown as { scenes: ThreeDScene[] }).scenes;

export const claimsById = new Map(claims.map((c) => [c.id, c]));
export const entitiesById = new Map(entities.map((e) => [e.id, e]));
export const eventsById = new Map(events.map((e) => [e.id, e]));
export const hypothesesById = new Map(hypotheses.map((h) => [h.id, h]));
export const analysesByUid = new Map(analyses.posts.map((a) => [a.uid, a]));
export const extraSourcesById = new Map(extraSources.map((s) => [s.id, s]));

export const posts: PostWithAnalysis[] = archive.posts.map((post) => {
  const analysis = analysesByUid.get(post.uid);
  if (!analysis) throw new Error(`Нет анализа для публикации ${post.uid}`);
  const formatting = formattingByUid.get(post.uid);
  if (!formatting) throw new Error(`Нет редакционного форматирования для публикации ${post.uid}`);
  const source = sourceByUid.get(post.uid);
  if (!source) throw new Error(`Нет записи о первоисточнике для публикации ${post.uid}`);
  const edit = editByUid.get(post.uid);
  const formattedHtml = buildFormattedHtml(post.html, formatting.paragraphs);
  // Сырой архивный объект archive.posts не мутирует; эффективные поля применяются только в представлении.
  const effectiveSourceUrl = source.sourceUrl || post.original_url;
  const effectiveOriginalId = source.vkPostId ?? post.original_id;
  const communityUrl = source.source === 'tg' ? postSourcesLayer.telegramUrl : postSourcesLayer.communityUrl;
  return {
    ...post,
    original_url: effectiveSourceUrl,
    original_id: effectiveOriginalId,
    analysis,
    materialType: analysis.materialType,
    sourceUrl: effectiveSourceUrl,
    sourceStatus: source.status,
    authorNumber: source.authorNumber,
    authorNumberNote: source.authorNumberNote ?? null,
    vkPostId: source.vkPostId,
    communityUrl,
    formattedHtml,
    paragraphs: formatting.paragraphs,
    editorialVersion: edit?.editorialText ?? null,
  };
});
export const postsByUid = new Map(posts.map((p) => [p.uid, p]));
export const postsNewestFirst = [...posts].sort((a, b) => b.date.localeCompare(a.date));
export const postsOldestFirst = [...posts].sort((a, b) => a.date.localeCompare(b.date));

export function mediaUrl(path: string): string {
  if (!path) return '';
  if (/^https?:\/\//.test(path) || path.startsWith('/')) return path;
  return '/' + path.replace(/^\/+/, '');
}

export function categoryTitle(id: string): string {
  return CATEGORY_TITLES[id] ?? id;
}

export function sortedCategories(): Category[] {
  const order = new Map(CATEGORY_ORDER.map((id, i) => [id, i]));
  return [...categories].sort((a, b) => (order.get(a.id) ?? 99) - (order.get(b.id) ?? 99));
}

export function categoryCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const e of entities) counts[e.category] = (counts[e.category] ?? 0) + 1;
  counts.events = events.length;
  return counts;
}

export interface ResolvedSource {
  sourceId: string;
  kind: 'post' | 'extra';
  title: string;
  /** Внутренняя страница публикации в архиве портала / ссылка внешнего источника. */
  url: string | null;
  /** Прямая ссылка на оригинальную публикацию (ВКонтакте или Telegram). */
  sourceUrl: string | null;
  /** Страница исторического архива «Критиков Steam». */
  siteUrl: string | null;
  /** Главная страница сообщества-источника (не ссылка на публикацию). */
  communityUrl: string | null;
  authorNumber?: number | null;
  dateHuman?: string;
  date?: string;
  subtitle?: string;
  quote: string;
  locus: string;
  quoteKind: 'text' | 'visual' | 'reconstruction' | 'reference' | 'author_brief';
}

export function resolveSource(sourceId: string, quote = '', locus = 'text'): ResolvedSource {
  const post = postsByUid.get(sourceId);
  if (post) {
    return {
      sourceId,
      kind: 'post',
      title: post.title,
      url: `/archive/${post.uid}/`,
      sourceUrl: post.sourceUrl ?? post.original_url,
      siteUrl: post.site_url ?? null,
      communityUrl: post.communityUrl ?? null,
      authorNumber: post.authorNumber ?? null,
      dateHuman: post.date_human,
      date: post.date,
      subtitle: `${post.source_name} · ${post.date_human} · ${post.uid}`,
      quote,
      locus,
      quoteKind: ['text'].includes(locus) ? 'text' : 'visual',
    };
  }
  const extra = extraSourcesById.get(sourceId);
  if (extra) {
    return {
      sourceId,
      kind: 'extra',
      title: extra.title,
      url: extra.url ?? null,
      sourceUrl: null,
      siteUrl: null,
      communityUrl: null,
      subtitle: extra.description,
      quote,
      locus,
      quoteKind: extra.kind === 'reconstruction' ? 'reconstruction' : extra.kind === 'reference_visual' ? 'reference' : extra.kind === 'author_brief' ? 'author_brief' : 'reference',
    };
  }
  throw new Error(`Неизвестный источник: ${sourceId}`);
}

export interface ResolvedClaim extends Claim {
  resolvedSources: ResolvedSource[];
}

export function resolveClaim(claim: Claim): ResolvedClaim {
  return { ...claim, resolvedSources: claim.sources.map((s) => resolveSource(s.sourceId, s.quote, s.locus ?? 'text')) };
}

export function claimsForEntity(entity: Entity): ResolvedClaim[] {
  return entity.claimIds.map((id) => {
    const c = claimsById.get(id);
    if (!c) throw new Error(`Неизвестное утверждение ${id} у ${entity.id}`);
    return resolveClaim(c);
  });
}

export function claimsForEvent(event: UniverseEvent): ResolvedClaim[] {
  return event.claimIds.map((id) => {
    const c = claimsById.get(id);
    if (!c) throw new Error(`Неизвестное утверждение ${id} у события ${event.id}`);
    return resolveClaim(c);
  }).sort((a, b) => {
    const order = { direct: 0, statement: 1, visual: 2, interpretation: 3, reconstruction: 4, unknown: 5 } as Record<string, number>;
    return (order[a.evidence] ?? 9) - (order[b.evidence] ?? 9);
  });
}

export function postsForEntity(entityId: string): PostWithAnalysis[] {
  return posts.filter((p) => p.analysis.entityIds.includes(entityId) || p.analysis.eventIds.some((ev) => eventsById.get(ev)?.relatedEntityIds.includes(entityId)));
}

export function postsForEvent(eventId: string): PostWithAnalysis[] {
  const event = eventsById.get(eventId);
  const direct = posts.filter((p) => p.analysis.eventIds.includes(eventId));
  const fromSources = event ? event.sourceIds.map((id) => postsByUid.get(id)).filter(Boolean) as PostWithAnalysis[] : [];
  const map = new Map<string, PostWithAnalysis>();
  for (const p of [...direct, ...fromSources]) map.set(p.uid, p);
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function postsForHypothesis(h: Hypothesis): PostWithAnalysis[] {
  const ids = new Set<string>([...h.sourceIds, ...h.relatedEventIds.flatMap((ev) => eventsById.get(ev)?.sourceIds ?? [])]);
  for (const b of h.basis) if (postsByUid.has(b.sourceRef)) ids.add(b.sourceRef);
  return [...ids].map((id) => postsByUid.get(id)).filter(Boolean) as PostWithAnalysis[];
}

export function relationsForEntity(entityId: string): { outgoing: Relation[]; incoming: Relation[] } {
  return {
    outgoing: relations.filter((r) => r.from === entityId),
    incoming: relations.filter((r) => r.to === entityId),
  };
}

export function eventsForEntity(entityId: string): UniverseEvent[] {
  return events.filter((e) => e.relatedEntityIds.includes(entityId));
}

export function hypothesesForEntity(entityId: string): Hypothesis[] {
  return hypotheses.filter((h) => h.relatedEntityIds.includes(entityId));
}

export function hypothesesForEvent(eventId: string): Hypothesis[] {
  return hypotheses.filter((h) => h.relatedEventIds.includes(eventId));
}

export function resolveRelationSources(relation: Relation): ResolvedSource[] {
  return relation.sources.map((s) => resolveSource(s.sourceId, s.quote, s.locus ?? 'text'));
}

export function entityRelationPartner(relation: Relation, entityId: string): { id: string; direction: 'out' | 'in' } {
  return relation.from === entityId ? { id: relation.to, direction: 'out' } : { id: relation.from, direction: 'in' };
}

export interface ArchiveFilterEntity {
  id: string;
  title: string;
  category: string;
  count: number;
}

export function archiveFilterEntities(): ArchiveFilterEntity[] {
  const counts = new Map<string, number>();
  for (const p of posts) for (const id of p.analysis.entityIds) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts.entries()]
    .map(([id, count]) => ({ id, title: entitiesById.get(id)?.title ?? id, category: entitiesById.get(id)?.category ?? 'concepts', count }))
    .sort((a, b) => a.title.localeCompare(b.title, 'ru'));
}

export function archiveStats() {
  const bySource = archive.count_by_source;
  const years = [...new Set(posts.map((p) => p.date.slice(0, 4)))].sort();
  const mediaFiles = Object.keys(manifest.files).length;
  const analysesCount = analyses.posts.filter((a) => a.analyzed).length;
  const claimCount = claims.length;
  const postMentionEdges = posts.reduce((sum, p) => sum + p.analysis.entityIds.length, 0);
  const eventEdges = events.reduce((sum, e) => sum + e.relatedEntityIds.length, 0);
  return {
    posts: archive.count,
    vk: bySource.vk ?? 0,
    tg: bySource.tg ?? 0,
    years: years.length,
    firstYear: years[0],
    lastYear: years[years.length - 1],
    firstDate: postsOldestFirst[0]?.date,
    lastDate: postsNewestFirst[0]?.date,
    mediaFiles,
    analysesCount,
    entities: entities.length,
    events: events.length,
    relations: relations.length,
    hypotheses: hypotheses.length,
    contradictions: contradictions.length,
    claims: claimCount,
    postMentionEdges,
    eventEdges,
    totalGraphEdges: relations.length + postMentionEdges + eventEdges,
    featuredEntities: entities.filter((e) => e.featured),
  };
}

export function archiveLite() {
  return posts.map((p) => ({
    uid: p.uid,
    title: p.title,
    date: p.date,
    dateHuman: p.date_human,
    source: p.source,
    sourceName: p.source_name,
    text: p.text,
    description: p.description,
    materialType: p.materialType,
    authorNumber: p.authorNumber,
    sourceUrl: p.sourceUrl,
    thumb: mediaUrl(p.media[0]?.thumb?.path ?? p.media[0]?.path ?? ''),
    thumbWidth: 640,
    thumbHeight: Math.round(640 * ((p.media[0]?.height ?? 9) / (p.media[0]?.width ?? 16))),
    hasVideo: p.videos.length > 0,
    entityIds: p.analysis.entityIds,
    entityTitles: p.analysis.entityIds.map((id) => entitiesById.get(id)?.title ?? id),
    eventIds: p.analysis.eventIds,
    figures: p.analysis.figures,
    themes: p.analysis.themes,
    summary: p.analysis.summary,
  }));
}

export function encyclopediaEntries() {
  const entityEntries = entities.map((e) => ({
    id: e.id,
    kind: 'entity' as const,
    slug: e.slug,
    title: e.title,
    aliases: e.aliases,
    category: e.category,
    summary: e.summary,
    studyStatus: e.studyStatus,
    studyStatusLabel: STUDY_STATUS_LABELS[e.studyStatus] ?? e.studyStatus,
    claimCount: e.claimIds.length,
    sourceCount: new Set(e.claimIds.flatMap((cid) => claimsById.get(cid)?.sources.map((s) => s.sourceId) ?? [])).size,
    url: `/encyclopedia/${e.slug}/`,
    letter: (e.title.trim()[0] ?? '#').toUpperCase().replace('Ё', 'Е'),
  }));
  const eventEntries = events.map((ev) => ({
    id: ev.id,
    kind: 'event' as const,
    slug: ev.slug,
    title: ev.title,
    aliases: [] as string[],
    category: 'events',
    summary: ev.summary,
    studyStatus: ev.dateType === 'unknown' ? 'unresolved' : ev.disputed ? 'conflicting' : 'source_grounded',
    studyStatusLabel: ev.dateType === 'unknown' ? 'Дата не установлена' : ev.disputed ? 'Спорная датировка' : 'Событие с датировкой',
    claimCount: ev.claimIds.length,
    sourceCount: ev.sourceIds.length,
    url: `/timeline/event/${ev.slug}/`,
    letter: (ev.title.trim()[0] ?? '#').toUpperCase().replace('Ё', 'Е'),
  }));
  return [...entityEntries, ...eventEntries];
}

export function featuredEntities(): Entity[] {
  return entities.filter((e) => e.featured);
}

export function getRelatedEntityCards(entityId: string) {
  const { outgoing, incoming } = relationsForEntity(entityId);
  const items: {
    entity: Entity; relation: Relation; direction: 'out' | 'in'; typeLabelKey: string; sources: ResolvedSource[];
  }[] = [];
  for (const relation of outgoing) {
    const e = entitiesById.get(relation.to);
    if (e) items.push({ entity: e, relation, direction: 'out', typeLabelKey: relation.type, sources: resolveRelationSources(relation) });
  }
  for (const relation of incoming) {
    const e = entitiesById.get(relation.from);
    if (e) items.push({ entity: e, relation, direction: 'in', typeLabelKey: relation.type, sources: resolveRelationSources(relation) });
  }
  return items;
}

export function getSceneBySlug(slug: string): ThreeDScene | undefined {
  return scenes.find((s) => s.slug === slug);
}

export function firstParagraph(text: string, max = 180): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > max ? clean.slice(0, max - 1).trimEnd() + '…' : clean;
}

export function materialTypeLabel(type: string): string {
  return MATERIAL_TYPE_LABELS[type] ?? type;
}

export function entityCategoryLinkClass(category: string): string {
  return `cat-${category}`;
}
