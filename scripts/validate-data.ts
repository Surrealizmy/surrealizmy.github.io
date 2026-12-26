#!/usr/bin/env tsx
/**
 * Валидация целостности данных портала «Сюрреализмы».
 * Проверяет архив, разбор всех публикаций, энциклопедию, утверждения, связи,
 * события, гипотезы, хронологию, атлас, 3D-каталог и медиафайлы.
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateFormatting } from '../src/lib/formatting.ts';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  counts: Record<string, number>;
}

const EVIDENCE = new Set(['direct', 'statement', 'visual', 'interpretation', 'unknown', 'reconstruction']);
const STATUSES = new Set(['unresolved', 'source_grounded', 'conflicting', 'reconstruction']);
const CONFIDENCE = new Set(['confirmed', 'assumed']);
const HYP_STATUS = new Set(['author_framing', 'source_grounded', 'unresolved', 'conflicting']);
const RELATION_TYPES = new Set(['associated_with','part_of','contains','controls','uses','produces','located_in','leads_to','candidate_for','opposes','records','member_of','leads','exchange','quest_for','mentions','related_uncertain']);

function readJson<T = any>(rel: string): T {
  return JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8')) as T;
}
function sha256File(file: string): string {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

export function validateAll(options: { checkMedia?: boolean } = {}): ValidationResult {
  const checkMedia = options.checkMedia ?? true;
  const errors: string[] = [];
  const push = (msg: string) => errors.push(msg);
  const archive = readJson('src/data/archive/zombie-farm.json');
  const manifest = readJson('src/data/archive/manifest.json');
  const importMeta = readJson('src/data/archive/import-meta.json');
  const formattingFile = readJson('src/data/editorial/post-formatting.json');
  const postSourcesFile = readJson('src/data/editorial/post-sources.json');
  const postEditsFile = readJson('src/data/editorial/post-edits.json');
  const analysesFile = readJson('src/data/analysis/post-analyses.json');
  const registry = readJson('src/data/analysis/processing-registry.json');
  const categories = readJson('src/data/encyclopedia/categories.json');
  const entities = readJson('src/data/encyclopedia/entities.json');
  const claims = readJson('src/data/encyclopedia/claims.json');
  const events = readJson('src/data/encyclopedia/events.json');
  const relations = readJson('src/data/encyclopedia/relations.json');
  const extras = readJson('src/data/encyclopedia/sources-extra.json');
  const hypotheses = readJson('src/data/hypotheses/hypotheses.json');
  const contradictions = readJson('src/data/hypotheses/contradictions.json');
  const project = readJson('src/data/timeline/project-chronology.json');
  const atlas = readJson('src/data/atlas/spaces.json');
  const scenes = readJson('src/data/three-d/scenes.json').scenes;

  // ---------- Архив ----------
  const posts = archive.posts as any[];
  const postByUid = new Map<string, any>();
  if (archive.schema !== 'zombie-farm-export/1') push('archive: неожиданная схема');
  if (archive.count !== posts.length) push(`archive: count=${archive.count} ≠ posts=${posts.length}`);
  if (manifest.count !== posts.length) push(`archive: manifest.count=${manifest.count} ≠ posts=${posts.length}`);
  if (manifest.uids.length !== posts.length) push('archive: длина manifest.uids не совпадает');
  for (const p of posts) {
    if (!p.uid) { push('archive: публикация без uid'); continue; }
    if (postByUid.has(p.uid)) push(`archive: дублирующийся uid ${p.uid}`);
    postByUid.set(p.uid, p);
    if (!p.title || typeof p.text !== 'string' || !p.html || !p.date || !p.original_url) push(`archive ${p.uid}: неполные обязательные поля`);
    if (Number.isNaN(Date.parse(p.date))) push(`archive ${p.uid}: некорректная дата ${p.date}`);
    if (!Array.isArray(p.media) || p.media.length === 0) push(`archive ${p.uid}: нет медиа`);
    if (!Array.isArray(p.rubrics) || !p.rubrics.includes('сюрреализм')) push(`archive ${p.uid}: нет рубрики сюрреализм`);
    for (const m of p.media ?? []) {
      if (!manifest.files[m.path]) push(`archive ${p.uid}: медиа ${m.path} отсутствует в манифесте`);
      if (m.thumb && !manifest.files[m.thumb.path]) push(`archive ${p.uid}: превью ${m.thumb.path} отсутствует в манифесте`);
    }
    for (const v of p.videos ?? []) if (v.poster && !manifest.files[v.poster]) push(`archive ${p.uid}: постер ${v.poster} отсутствует в манифесте`);
  }
  for (const uid of manifest.uids) if (!postByUid.has(uid)) push(`archive: uid ${uid} из манифеста отсутствует в публикациях`);
  const bySource: Record<string, number> = {};
  for (const p of posts) bySource[p.source] = (bySource[p.source] ?? 0) + 1;
  for (const [src, count] of Object.entries(archive.count_by_source ?? {})) if (bySource[src] !== count) push(`archive: count_by_source.${src}=${count}, фактически ${bySource[src]}`);
  if (manifest.missing?.length) push(`archive: manifest.missing не пуст (${manifest.missing.length})`);
  if (importMeta?.rawSha256?.['zombie-farm.json'] && sha256File(path.join(ROOT, 'src/data/archive/zombie-farm.json')) !== importMeta.rawSha256['zombie-farm.json']) {
    push('archive: сырой zombie-farm.json изменён относительно import-meta.json rawSha256');
  }
  if (checkMedia) {
    for (const [key, meta] of Object.entries<any>(manifest.files)) {
      const file = path.join(ROOT, 'public', key);
      if (!existsSync(file)) { push(`media: отсутствует public/${key}`); continue; }
      if (statSync(file).size !== meta.bytes) push(`media ${key}: размер не совпадает`);
      if (sha256File(file) !== meta.sha256) push(`media ${key}: sha256 не совпадает`);
    }
  }

  // ---------- Редакционный слой: форматирование, первоисточники, редакторские версии ----------
  if (formattingFile.schema !== 'surrealizmy-post-formatting/1') push('formatting: неожиданная схема');
  const formattingByUid = new Map<string, any>();
  let semanticBreakCount = 0;
  let formattedParagraphCount = 0;
  for (const entry of formattingFile.posts ?? []) {
    if (!entry?.uid) { push('formatting: запись без uid'); continue; }
    if (formattingByUid.has(entry.uid)) push(`formatting: дублирующийся uid ${entry.uid}`);
    formattingByUid.set(entry.uid, entry);
    const post = postByUid.get(entry.uid);
    if (!post) { push(`formatting: неизвестный uid ${entry.uid}`); continue; }
    const res = validateFormatting(post, entry.paragraphs ?? []);
    for (const e of res.errors) push(`formatting: ${e}`);
    semanticBreakCount += res.newBreakCount;
    formattedParagraphCount += entry.paragraphs?.length ?? 0;
  }
  for (const uid of postByUid.keys()) if (!formattingByUid.has(uid)) push(`formatting: отсутствует запись для ${uid}`);
  if (formattingFile.posts?.length !== posts.length) push(`formatting: записей ${formattingFile.posts?.length ?? 0}, публикаций ${posts.length}`);

  if (postSourcesFile.schema !== 'surrealizmy-post-sources/1') push('sources: неожиданная схема');
  const sourceByUid = new Map<string, any>();
  const sourceUrls = new Set<string>();
  let verifiedVk = 0;
  let correctTg = 0;
  for (const entry of postSourcesFile.posts ?? []) {
    if (!entry?.uid) { push('sources: запись без uid'); continue; }
    if (sourceByUid.has(entry.uid)) push(`sources: дублирующийся uid ${entry.uid}`);
    sourceByUid.set(entry.uid, entry);
    const post = postByUid.get(entry.uid);
    if (!post) { push(`sources: неизвестный uid ${entry.uid}`); continue; }
    if (entry.source !== post.source) push(`sources ${entry.uid}: source=${entry.source}, в архиве ${post.source}`);
    if (!entry.sourceUrl || !/^https:\/\//.test(entry.sourceUrl)) push(`sources ${entry.uid}: некорректный sourceUrl`);
    if (sourceUrls.has(entry.sourceUrl)) push(`sources ${entry.uid}: повторяющийся sourceUrl ${entry.sourceUrl}`);
    sourceUrls.add(entry.sourceUrl);
    if (post.source === 'vk') {
      const m = /^https:\/\/vk\.com\/wall-196461758_(\d+)$/.exec(entry.sourceUrl ?? '');
      if (!m) push(`sources ${entry.uid}: sourceUrl не является прямой ссылкой на запись ВКонтакте`);
      else if (Number(m[1]) !== entry.vkPostId) push(`sources ${entry.uid}: vkPostId=${entry.vkPostId} не совпадает с URL`);
      if (entry.vkPostId == null || !Number.isInteger(entry.vkPostId)) push(`sources ${entry.uid}: нет vkPostId`);
      const numTag = (post.hashtags ?? []).find((h: string) => /^#\d+$/.test(h));
      if (numTag && entry.authorNumber !== Number(numTag.slice(1))) push(`sources ${entry.uid}: authorNumber=${entry.authorNumber}, в хэштеге ${numTag}`);
      if (!numTag && entry.authorNumber != null) push(`sources ${entry.uid}: authorNumber без хэштега в оригинале`);
      if (entry.status !== 'verified') push(`sources ${entry.uid}: статус ${entry.status}, ожидался verified`);
      if (entry.sourceUrl === 'https://vk.com/criticssteam') push(`sources ${entry.uid}: sourceUrl ведёт на сообщество вместо публикации`);
      verifiedVk++;
    } else {
      const m = /^https:\/\/t\.me\/criticssteam\/(\d+)$/.exec(entry.sourceUrl ?? '');
      if (!m) push(`sources ${entry.uid}: sourceUrl не является прямой ссылкой Telegram`);
      else if (Number(m[1]) !== post.original_id) push(`sources ${entry.uid}: номер Telegram не совпадает с original_id`);
      if (entry.sourceUrl !== post.original_url) push(`sources ${entry.uid}: корректная ссылка Telegram изменена`);
      if (entry.authorNumber != null) push(`sources ${entry.uid}: у Telegram не должно быть авторского номера #N`);
      if (entry.status !== 'already-correct') push(`sources ${entry.uid}: статус ${entry.status}, ожидался already-correct`);
      correctTg++;
    }
  }
  for (const uid of postByUid.keys()) if (!sourceByUid.has(uid)) push(`sources: отсутствует запись для ${uid}`);
  if (postSourcesFile.posts?.length !== posts.length) push(`sources: записей ${postSourcesFile.posts?.length ?? 0}, публикаций ${posts.length}`);
  if (!postSourcesFile.communityUrl || postSourcesFile.communityUrl !== 'https://vk.com/criticssteam') push('sources: некорректный communityUrl');

  if (postEditsFile.schema !== 'surrealizmy-post-edits/1') push('edits: неожиданная схема');
  const editUids = new Set<string>();
  for (const entry of postEditsFile.posts ?? []) {
    if (!entry?.uid) { push('edits: запись без uid'); continue; }
    if (editUids.has(entry.uid)) push(`edits: дублирующийся uid ${entry.uid}`);
    editUids.add(entry.uid);
    if (!postByUid.has(entry.uid)) push(`edits: неизвестный uid ${entry.uid}`);
    if (typeof entry.editorialText !== 'string' || !entry.editorialText.trim()) push(`edits ${entry.uid}: пустой editorialText`);
  }

  // ---------- Анализ публикаций ----------
  const analyses = analysesFile.posts as any[];
  const analysisByUid = new Map<string, any>();
  if (analyses.length !== posts.length) push(`analysis: записей ${analyses.length}, публикаций ${posts.length}`);
  for (const a of analyses) {
    if (analysisByUid.has(a.uid)) push(`analysis: дублирующийся uid ${a.uid}`);
    analysisByUid.set(a.uid, a);
    if (!postByUid.has(a.uid)) push(`analysis: неизвестный uid ${a.uid}`);
    if (!a.analyzed) push(`analysis ${a.uid}: analyzed=false`);
    if (!a.summary || !a.visualObservation) push(`analysis ${a.uid}: пустое резюме или визуальное наблюдение`);
    const post = postByUid.get(a.uid);
    if (post) {
      const expectedType = post.videos?.length ? 'video-interpretation' : 'chat-collage';
      if (a.materialType !== expectedType) push(`analysis ${a.uid}: materialType=${a.materialType}, ожидался ${expectedType}`);
      if (a.title !== post.title) push(`analysis ${a.uid}: заголовок не совпадает с архивом`);
    }
  }
  for (const uid of postByUid.keys()) if (!analysisByUid.has(uid)) push(`analysis: отсутствует разбор для ${uid}`);
  if (registry.total !== posts.length || registry.analyzed !== posts.length) push('registry: неполное покрытие');
  if (registry.missing?.length) push(`registry: missing=${registry.missing.join(', ')}`);
  const regUids = new Set((registry.records ?? []).map((r: any) => r.uid));
  for (const uid of postByUid.keys()) if (!regUids.has(uid)) push(`registry: нет записи для ${uid}`);

  // ---------- Энциклопедия ----------
  const entityById = new Map<string, any>();
  const catIds = new Set(categories.map((c: any) => c.id));
  for (const e of entities) {
    if (entityById.has(e.id)) push(`entity: дублирующийся id ${e.id}`);
    entityById.set(e.id, e);
    if (e.id !== e.slug) push(`entity ${e.id}: slug отличается от id (пока поддерживается равенство)`);
    if (!catIds.has(e.category)) push(`entity ${e.id}: неизвестная категория ${e.category}`);
    if (!e.title || !e.summary) push(`entity ${e.id}: пустое название или описание`);
    if (!STATUSES.has(e.studyStatus)) push(`entity ${e.id}: неизвестный studyStatus ${e.studyStatus}`);
    if (!Array.isArray(e.unknowns)) push(`entity ${e.id}: unknowns не массив`);
    if (e.heroImage && !existsSync(path.join(ROOT, 'public', e.heroImage))) push(`entity ${e.id}: heroImage не найден (${e.heroImage})`);
  }
  const eventById = new Map<string, any>();
  for (const ev of events) {
    if (eventById.has(ev.id)) push(`event: дублирующийся id ${ev.id}`);
    eventById.set(ev.id, ev);
    if (ev.id !== ev.slug) push(`event ${ev.id}: slug отличается от id`);
    for (const eid of ev.relatedEntityIds ?? []) if (!entityById.has(eid)) push(`event ${ev.id}: неизвестная сущность ${eid}`);
    for (const hid of ev.hypothesisIds ?? []) if (!hypotheses.some((h: any) => h.id === hid)) push(`event ${ev.id}: неизвестная гипотеза ${hid}`);
  }
  const extraIds = new Set(extras.map((s: any) => s.id));
  const subjectIds = new Set([...entityById.keys(), ...eventById.keys()]);
  const claimById = new Map<string, any>();
  for (const c of claims) {
    if (claimById.has(c.id)) push(`claim: дублирующийся id ${c.id}`);
    claimById.set(c.id, c);
    if (!c.text) push(`claim ${c.id}: пустой текст`);
    if (!EVIDENCE.has(c.evidence)) push(`claim ${c.id}: неизвестный тип сведения ${c.evidence}`);
    if (!Array.isArray(c.subjectIds) || c.subjectIds.length === 0) push(`claim ${c.id}: нет субъекта`);
    for (const sid of c.subjectIds ?? []) if (!subjectIds.has(sid)) push(`claim ${c.id}: неизвестный субъект ${sid}`);
    if (!Array.isArray(c.sources) || c.sources.length === 0) { push(`claim ${c.id}: нет источников`); continue; }
    for (const s of c.sources) {
      const locus = s.locus ?? 'text';
      if (!s.quote || typeof s.quote !== 'string') push(`claim ${c.id}: пустая цитата/описание источника`);
      if (postByUid.has(s.sourceId)) {
        if (locus === 'text' && !postByUid.get(s.sourceId).text.includes(s.quote)) push(`claim ${c.id}: цитата не найдена в тексте ${s.sourceId} (${s.quote.slice(0, 50)}…)`);
      } else if (!extraIds.has(s.sourceId)) push(`claim ${c.id}: неизвестный источник ${s.sourceId}`);
    }
  }
  for (const e of entities) {
    if (!Array.isArray(e.claimIds) || e.claimIds.length === 0) push(`entity ${e.id}: нет утверждений`);
    if (new Set(e.claimIds).size !== e.claimIds.length) push(`entity ${e.id}: повторяющиеся claimIds`);
    for (const cid of e.claimIds) {
      const c = claimById.get(cid);
      if (!c) push(`entity ${e.id}: неизвестное утверждение ${cid}`);
      else if (!c.subjectIds.includes(e.id)) push(`entity ${e.id}: утверждение ${cid} не привязано к субъекту`);
    }
  }
  for (const ev of events) {
    if (!Array.isArray(ev.claimIds) || ev.claimIds.length === 0) push(`event ${ev.id}: нет утверждений`);
    for (const cid of ev.claimIds) {
      const c = claimById.get(cid);
      if (!c) push(`event ${ev.id}: неизвестное утверждение ${cid}`);
      else if (!c.subjectIds.includes(ev.id)) push(`event ${ev.id}: утверждение ${cid} не привязано к событию`);
    }
    for (const sid of ev.sourceIds ?? []) if (!postByUid.has(sid) && !extraIds.has(sid)) push(`event ${ev.id}: неизвестный источник ${sid}`);
  }
  // все утверждения должны использоваться хотя бы одним субъектом
  const usedClaims = new Set<string>();
  for (const e of entities) for (const c of e.claimIds) usedClaims.add(c);
  for (const e of events) for (const c of e.claimIds) usedClaims.add(c);
  for (const c of claims) if (!usedClaims.has(c.id)) push(`claim ${c.id}: не используется ни одной статьёй/событием`);

  // ---------- Связи ----------
  const relIds = new Set<string>();
  const relKeys = new Set<string>();
  for (const r of relations) {
    if (relIds.has(r.id)) push(`relation: дублирующийся id ${r.id}`);
    relIds.add(r.id);
    if (!entityById.has(r.from)) push(`relation ${r.id}: неизвестный from ${r.from}`);
    if (!entityById.has(r.to)) push(`relation ${r.id}: неизвестный to ${r.to}`);
    if (r.from === r.to) push(`relation ${r.id}: связь сущности с собой`);
    if (!RELATION_TYPES.has(r.type)) push(`relation ${r.id}: неизвестный тип ${r.type}`);
    if (!CONFIDENCE.has(r.confidence)) push(`relation ${r.id}: неизвестный статус ${r.confidence}`);
    const key = `${r.from}|${r.to}|${r.type}`;
    if (relKeys.has(key)) push(`relation ${r.id}: дубликат связи ${key}`);
    relKeys.add(key);
    if (!Array.isArray(r.sources) || r.sources.length === 0) { push(`relation ${r.id}: нет источников`); continue; }
    for (const s of r.sources) {
      const locus = s.locus ?? 'text';
      if (!s.quote) push(`relation ${r.id}: пустая цитата`);
      if (postByUid.has(s.sourceId)) {
        if (locus === 'text' && !postByUid.get(s.sourceId).text.includes(s.quote)) push(`relation ${r.id}: цитата не найдена в тексте ${s.sourceId}`);
      } else if (!extraIds.has(s.sourceId)) push(`relation ${r.id}: неизвестный источник ${s.sourceId}`);
    }
  }
  for (const e of entities) {
    const hasRelation = relations.some((r: any) => r.from === e.id || r.to === e.id);
    if (!hasRelation) push(`entity ${e.id}: нет ни одной смысловой связи (сирота)`);
  }

  // ---------- Гипотезы и противоречия ----------
  const hypIds = new Set<string>();
  const hypSlugs = new Set<string>();
  const refOk = (ref: string) => postByUid.has(ref) || extraIds.has(ref) || entityById.has(ref);
  for (const h of hypotheses) {
    if (hypIds.has(h.id)) push(`hypothesis: дублирующийся id ${h.id}`);
    if (hypSlugs.has(h.slug)) push(`hypothesis: дублирующийся slug ${h.slug}`);
    hypIds.add(h.id); hypSlugs.add(h.slug);
    if (!HYP_STATUS.has(h.status)) push(`hypothesis ${h.id}: неизвестный статус ${h.status}`);
    if (!h.title || !h.question || !h.summary || !h.whatIsKnown) push(`hypothesis ${h.id}: неполные текстовые поля`);
    if (!h.basis?.length) push(`hypothesis ${h.id}: нет оснований`);
    for (const b of h.basis ?? []) if (!refOk(b.sourceRef)) push(`hypothesis ${h.id}: неизвестное основание ${b.sourceRef}`);
    if (!h.versions?.length) push(`hypothesis ${h.id}: нет версий`);
    for (const v of h.versions ?? []) for (const ref of v.sourceRefs ?? []) if (!refOk(ref)) push(`hypothesis ${h.id}: неизвестная ссылка версии ${ref}`);
    for (const eid of h.relatedEntityIds ?? []) if (!entityById.has(eid)) push(`hypothesis ${h.id}: неизвестная сущность ${eid}`);
    for (const ev of h.relatedEventIds ?? []) if (!eventById.has(ev)) push(`hypothesis ${h.id}: неизвестное событие ${ev}`);
    for (const sid of h.sourceIds ?? []) if (!postByUid.has(sid) && !extraIds.has(sid)) push(`hypothesis ${h.id}: неизвестный источник ${sid}`);
    if (!h.whatWouldClarify?.length) push(`hypothesis ${h.id}: не указано, что помогло бы прояснить`);
  }
  const contraIds = new Set<string>();
  for (const c of contradictions) {
    if (contraIds.has(c.id)) push(`contradiction: дублирующийся id ${c.id}`);
    contraIds.add(c.id);
    for (const v of c.versions ?? []) for (const sid of v.sourceIds ?? []) if (!postByUid.has(sid) && !extraIds.has(sid)) push(`contradiction ${c.id}: неизвестный источник ${sid}`);
    for (const hid of c.relatedHypothesisIds ?? []) if (!hypIds.has(hid)) push(`contradiction ${c.id}: неизвестная гипотеза ${hid}`);
  }
  // ссылки hypothesisIds в событиях
  for (const ev of events) for (const hid of ev.hypothesisIds ?? []) if (!hypIds.has(hid)) push(`event ${ev.id}: неизвестная гипотеза ${hid}`);
  // события, на которые ссылаются гипотезы, существуют (проверено выше); базовые источники гипотез

  // ---------- Проектная хронология ----------
  if (project.note === undefined) push('project chronology: нет примечания');
  const msIds = new Set<string>();
  for (const m of project.milestones ?? []) {
    if (msIds.has(m.id)) push(`project milestone: дублирующийся id ${m.id}`);
    msIds.add(m.id);
    for (const sid of m.sourceIds ?? []) if (!postByUid.has(sid) && !extraIds.has(sid)) push(`project milestone ${m.id}: неизвестный источник ${sid}`);
  }
  const totalByYear = (project.stats?.byYear ?? []).reduce((s: number, y: any) => s + y.count, 0);
  if (totalByYear !== posts.length) push(`project stats: сумма по годам ${totalByYear} ≠ ${posts.length}`);
  for (const y of project.stats?.byYear ?? []) {
    const actual = posts.filter((p) => p.date.slice(0, 4) === y.year).length;
    if (actual !== y.count) push(`project stats: ${y.year} — ${y.count}, фактически ${actual}`);
  }

  // ---------- Атлас ----------
  const layerIds = new Set(atlas.layers.map((l: any) => l.id));
  const atlasIds = new Set<string>();
  for (const o of atlas.objects) {
    if (atlasIds.has(o.id)) push(`atlas: дублирующийся id ${o.id}`);
    atlasIds.add(o.id);
    if (!entityById.has(o.entityId)) push(`atlas ${o.id}: неизвестная сущность ${o.entityId}`);
    if (!layerIds.has(o.layer)) push(`atlas ${o.id}: неизвестный слой ${o.layer}`);
    if (o.locationStatus !== 'not_established') push(`atlas ${o.id}: статус местоположения должен быть not_established`);
    if (typeof o.schematic?.x !== 'number' || typeof o.schematic?.y !== 'number') push(`atlas ${o.id}: нет условных координат схемы`);
    if (!o.summary) push(`atlas ${o.id}: нет описания`);
    const ent = entityById.get(o.entityId);
    if (ent && !['locations', 'states', 'spaces'].includes(ent.category)) push(`atlas ${o.id}: сущность категории ${ent.category} не является пространственной`);
  }
  for (const conn of atlas.connections ?? []) {
    if (!atlasIds.has(conn.from)) push(`atlas connection ${conn.id}: неизвестный from ${conn.from}`);
    if (!atlasIds.has(conn.to)) push(`atlas connection ${conn.id}: неизвестный to ${conn.to}`);
    if (!CONFIDENCE.has(conn.confidence)) push(`atlas connection ${conn.id}: неизвестный статус ${conn.confidence}`);
    for (const sid of conn.sourceIds ?? []) if (!postByUid.has(sid) && !extraIds.has(sid)) push(`atlas connection ${conn.id}: неизвестный источник ${sid}`);
  }
  // все пространственные сущности должны быть в атласе
  for (const e of entities) if (['locations', 'states', 'spaces'].includes(e.category) && !atlasIds.has(e.id)) push(`atlas: пространственная сущность ${e.id} отсутствует в атласе`);

  // ---------- 3D-каталог ----------
  const sceneSlugs = new Set<string>();
  for (const s of scenes) {
    if (sceneSlugs.has(s.slug)) push(`scene: дублирующийся slug ${s.slug}`);
    sceneSlugs.add(s.slug);
    if (!entityById.has(s.entityId)) push(`scene ${s.slug}: неизвестная сущность ${s.entityId}`);
    for (const sid of s.relatedSourceIds ?? []) if (!postByUid.has(sid)) push(`scene ${s.slug}: неизвестный источник ${sid}`);
    for (const hid of s.hypothesisIds ?? []) if (!hypIds.has(hid)) push(`scene ${s.slug}: неизвестная гипотеза ${hid}`);
    const prev = s.preview?.replace(/^\//, '');
    if (!prev || !existsSync(path.join(ROOT, 'public', prev))) push(`scene ${s.slug}: превью не найдено (${s.preview})`);
    if (!s.disclaimer) push(`scene ${s.slug}: нет дисклеймера`);
  }

  const counts = {
    posts: posts.length, vk: bySource.vk ?? 0, tg: bySource.tg ?? 0,
    analyses: analyses.length, mediaFiles: Object.keys(manifest.files).length,
    formattedParagraphs: formattedParagraphCount, semanticParagraphBreaks: semanticBreakCount,
    sourceUrlsVerifiedVk: verifiedVk, sourceUrlsAlreadyCorrectTg: correctTg,
    editorialVersions: postEditsFile.posts?.length ?? 0,
    entities: entities.length, claims: claims.length, events: events.length, relations: relations.length,
    postMentions: analyses.reduce((s, a) => s + (a.entityIds?.length ?? 0), 0),
    eventLinks: events.reduce((s: number, e: any) => s + (e.relatedEntityIds?.length ?? 0), 0),
    hypotheses: hypotheses.length, contradictions: contradictions.length,
    atlasObjects: atlas.objects.length, atlasConnections: atlas.connections.length, scenes: scenes.length,
  };
  return { ok: errors.length === 0, errors, counts };
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  const result = validateAll();
  if (result.ok) {
    console.log('OK: данные портала валидны.');
    console.log(JSON.stringify(result.counts, null, 2));
  } else {
    console.error(`ОШИБКИ ВАЛИДАЦИИ (${result.errors.length}):`);
    for (const e of result.errors) console.error(' - ' + e);
    process.exitCode = 1;
  }
}
