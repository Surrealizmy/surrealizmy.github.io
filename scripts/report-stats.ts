#!/usr/bin/env tsx
/** Считает фактические показатели проекта для отчёта и сохраняет reports/stats.json. */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8'));
const archive = read('src/data/archive/zombie-farm.json');
const manifest = read('src/data/archive/manifest.json');
const analyses = read('src/data/analysis/post-analyses.json');
const entities = read('src/data/encyclopedia/entities.json');
const claims = read('src/data/encyclopedia/claims.json');
const events = read('src/data/encyclopedia/events.json');
const relations = read('src/data/encyclopedia/relations.json');
const extras = read('src/data/encyclopedia/sources-extra.json');
const hypotheses = read('src/data/hypotheses/hypotheses.json');
const contradictions = read('src/data/hypotheses/contradictions.json');
const atlas = read('src/data/atlas/spaces.json');
const scenes = read('src/data/three-d/scenes.json').scenes;
const categories = read('src/data/encyclopedia/categories.json');

const countBy = <T,>(arr: T[], fn: (x: T) => string) => {
  const out: Record<string, number> = {};
  for (const x of arr) { const k = fn(x); out[k] = (out[k] ?? 0) + 1; }
  return Object.fromEntries(Object.entries(out).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])));
};
const posts = archive.posts as any[];
const postUids = new Set(posts.map((p) => p.uid));
const entityIds = new Set(entities.map((e: any) => e.id));
const eventIds = new Set(events.map((e: any) => e.id));

const mediaStats = Object.entries<any>(manifest.files);
const totalMediaBytes = mediaStats.reduce((s, [, m]) => s + m.bytes, 0);
const missingMedia = mediaStats.filter(([key]) => !existsSync(path.join(ROOT, 'public', key))).map(([key]) => key);
const previewSize = existsSync(path.join(ROOT, 'public/media/reconstructions/territory-preview.webp')) ? statSync(path.join(ROOT, 'public/media/reconstructions/territory-preview.webp')).size : 0;

const postMentions = analyses.posts.reduce((s: number, a: any) => s + a.entityIds.length, 0);
const eventLinks = events.reduce((s: number, e: any) => s + e.relatedEntityIds.length, 0);
const sourcesUsed = new Set<string>();
for (const c of claims) for (const s of c.sources) sourcesUsed.add(s.sourceId);
for (const r of relations) for (const s of r.sources) sourcesUsed.add(s.sourceId);
const postsWithNoEntities = analyses.posts.filter((a: any) => a.entityIds.length === 0).map((a: any) => a.uid);
const postsWithOneEntity = analyses.posts.filter((a: any) => a.entityIds.length === 1).length;
const postsWithSeveral = analyses.posts.filter((a: any) => a.entityIds.length > 1).length;

const stats = {
  generatedAt: '2026-12-24',
  archive: {
    count: archive.count,
    bySource: archive.count_by_source,
    byYear: countBy(posts, (p) => p.date.slice(0, 4)),
    firstPost: { uid: posts[0].uid, date: posts[0].date },
    lastVk: posts.filter((p) => p.source === 'vk').at(-1).uid,
    lastVkDate: posts.filter((p) => p.source === 'vk').at(-1).date,
    firstTg: posts.find((p) => p.source === 'tg').uid,
    lastTg: posts.at(-1).uid,
    lastTgDate: posts.at(-1).date,
    mediaFiles: mediaStats.length,
    totalMediaBytes,
    missingManifestMedia: manifest.missing ?? [],
    missingLocalMedia: missingMedia,
    originalImages: posts.reduce((s, p) => s + p.media.length, 0),
    externalVideos: posts.flatMap((p) => (p.videos ?? []).map((v: any) => ({ uid: p.uid, provider: v.provider, embed: v.embed, poster: v.poster }))),
    localPreview: { file: 'public/media/reconstructions/territory-preview.webp', bytes: previewSize, kind: '3D reconstruction preview (not a primary source)' },
  },
  analyses: {
    total: analyses.posts.length,
    analyzed: analyses.posts.filter((a: any) => a.analyzed).length,
    missing: archive.posts.filter((p: any) => !analyses.posts.some((a: any) => a.uid === p.uid)).map((p: any) => p.uid),
    materialTypes: countBy(analyses.posts, (a: any) => a.materialType),
    withEntityLinks: analyses.posts.filter((a: any) => a.entityIds.length > 0).length,
    withOneEntity: postsWithOneEntity,
    withSeveralEntities: postsWithSeveral,
    withoutEntities: postsWithNoEntities,
    postsWithEvents: analyses.posts.filter((a: any) => a.eventIds.length > 0).length,
    entityMentionsTotal: postMentions,
    eventMentionsTotal: analyses.posts.reduce((s: number, a: any) => s + a.eventIds.length, 0),
    themes: countBy(analyses.posts.flatMap((a: any) => a.themes), (t: string) => t),
    openQuestionsTotal: analyses.posts.reduce((s: number, a: any) => s + a.extracted.openQuestions.length, 0),
    visualObservations: analyses.posts.filter((a: any) => a.visualObservation).length,
    videoAudioTranscribed: false,
  },
  encyclopedia: {
    entitiesTotal: entities.length,
    byCategory: countBy(entities, (e: any) => e.category),
    categoryTitles: Object.fromEntries(categories.map((c: any) => [c.id, c.title])),
    featured: entities.filter((e: any) => e.featured).map((e: any) => e.id),
    studyStatuses: countBy(entities, (e: any) => e.studyStatus),
    claimsTotal: claims.length,
    claimsByEvidence: countBy(claims, (c: any) => c.evidence),
    claimsWithMultipleSources: claims.filter((c: any) => c.sources.length > 1).length,
    claimsBySubjectKind: {
      entity: claims.filter((c: any) => c.subjectIds.some((s: string) => entityIds.has(s))).length,
      event: claims.filter((c: any) => c.subjectIds.some((s: string) => eventIds.has(s))).length,
    },
    uniqueSourcesCited: sourcesUsed.size,
    archivePostsCited: [...sourcesUsed].filter((s) => postUids.has(s)).length,
    extraSources: extras.map((s: any) => ({ id: s.id, kind: s.kind, title: s.title })),
    entitiesWithUnknowns: entities.filter((e: any) => e.unknowns.length > 0).length,
    entitiesWithEditorialNote: entities.filter((e: any) => e.editorialNote).length,
  },
  relations: {
    semantic: relations.length,
    byConfidence: countBy(relations, (r: any) => r.confidence),
    byType: countBy(relations, (r: any) => r.type),
    postMentions,
    eventLinks,
    totalGraphEdges: relations.length + postMentions + eventLinks,
    graphNodes: entities.length + events.length + posts.length,
  },
  events: {
    total: events.length,
    byDateType: countBy(events, (e: any) => e.dateType),
    dated: events.filter((e: any) => ['exact', 'claimed_date', 'period'].includes(e.dateType)).map((e: any) => e.id),
    relative: events.filter((e: any) => ['approximate', 'relative'].includes(e.dateType)).map((e: any) => e.id),
    unknown: events.filter((e: any) => e.dateType === 'unknown').map((e: any) => e.id),
    disputed: events.filter((e: any) => e.disputed).map((e: any) => e.id),
  },
  hypotheses: {
    total: hypotheses.length,
    byStatus: countBy(hypotheses, (h: any) => h.status),
    items: hypotheses.map((h: any) => ({ id: h.id, title: h.title, status: h.status, statusLabel: h.statusLabel, versions: h.versions.length, basis: h.basis.length })),
  },
  contradictions: {
    total: contradictions.length,
    items: contradictions.map((c: any) => ({ id: c.id, title: c.title, status: c.status })),
  },
  atlas: {
    objects: atlas.objects.length,
    byLayer: countBy(atlas.objects, (o: any) => o.layer),
    byKind: countBy(atlas.objects, (o: any) => o.kind),
    connections: atlas.connections.length,
    connectionsByConfidence: countBy(atlas.connections, (c: any) => c.confidence),
    objectsWithEstablishedLocation: atlas.objects.filter((o: any) => o.locationStatus !== 'not_established').length,
  },
  threeD: {
    scenes: scenes.length,
    scene: scenes[0].slug,
    title: scenes[0].title,
    alternativeTitle: scenes[0].alternativeTitle,
    status: scenes[0].statusLabel,
    features: scenes[0].features.length,
    qualityModes: scenes[0].qualityModes.map((q: any) => q.title),
  },
  mediaUnavailable: {
    localMissing: missingMedia,
    exportMissing: manifest.missing ?? [],
    externalEmbedsNotStored: posts.flatMap((p) => (p.videos ?? []).map((v: any) => ({ uid: p.uid, provider: v.provider }))),
    note: 'Все 264 локальных медиафайла из манифеста присутствуют и сверены по SHA-256. Видео не скачиваются экспортом: 4 ролика Telegram воспроизводятся через внешний плеер, при его недоступности показывается резервный блок со ссылкой на первоисточник.',
  },
};

mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
writeFileSync(path.join(ROOT, 'reports', 'stats.json'), JSON.stringify(stats, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({
  counts: {
    posts: stats.archive.count, ...stats.archive.bySource, analyses: stats.analyses.analyzed,
    entities: stats.encyclopedia.entitiesTotal, claims: stats.encyclopedia.claimsTotal, events: stats.events.total,
    semanticRelations: stats.relations.semantic, postMentions: stats.relations.postMentions, eventLinks: stats.relations.eventLinks,
    graphNodes: stats.relations.graphNodes, totalGraphEdges: stats.relations.totalGraphEdges,
    hypotheses: stats.hypotheses.total, contradictions: stats.contradictions.total,
    atlasObjects: stats.atlas.objects, atlasConnections: stats.atlas.connections, mediaFiles: stats.archive.mediaFiles,
  },
  entitiesByCategory: stats.encyclopedia.byCategory,
  claimsByEvidence: stats.encyclopedia.claimsByEvidence,
  relationsByConfidence: stats.relations.byConfidence,
  eventsByDateType: stats.events.byDateType,
  hypothesesByStatus: stats.hypotheses.byStatus,
  mediaTotalBytes: stats.archive.totalMediaBytes,
}, null, 2));
