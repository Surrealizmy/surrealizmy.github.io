import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { validateAll, ROOT } from '../scripts/validate-data.ts';

function read<T = any>(rel: string): T {
  return JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8')) as T;
}

test('полная валидация данных портала проходит без ошибок', () => {
  const result = validateAll({ checkMedia: true });
  assert.equal(result.ok, true, result.errors.join('\n'));
  assert.equal(result.counts.posts, 132);
  assert.equal(result.counts.vk, 128);
  assert.equal(result.counts.tg, 4);
  assert.equal(result.counts.analyses, 132);
  assert.equal(result.counts.mediaFiles, 264);
  assert.equal(result.counts.entities, 70);
  assert.equal(result.counts.claims, 217);
  assert.equal(result.counts.events, 17);
  assert.equal(result.counts.relations, 85);
  assert.equal(result.counts.postMentions, 286);
  assert.equal(result.counts.eventLinks, 53);
  assert.equal(result.counts.hypotheses, 12);
  assert.equal(result.counts.contradictions, 10);
  assert.equal(result.counts.atlasObjects, 21);
  assert.equal(result.counts.atlasConnections, 12);
  assert.equal(result.counts.scenes, 1);
});

test('реестр обработки покрывает каждую публикацию и не содержит пропусков', () => {
  const archive = read('src/data/archive/zombie-farm.json');
  const registry = read('src/data/analysis/processing-registry.json');
  const analyses = read('src/data/analysis/post-analyses.json');
  const archiveUids = archive.posts.map((p: any) => p.uid);
  assert.deepEqual(registry.missing, []);
  assert.equal(registry.total, archiveUids.length);
  assert.equal(registry.analyzed, archiveUids.length);
  assert.deepEqual(registry.records.map((r: any) => r.uid), archiveUids);
  assert.deepEqual(analyses.posts.map((r: any) => r.uid), archiveUids);
  assert.equal(new Set(registry.records.map((r: any) => r.uid)).size, 132);
  for (const rec of analyses.posts) {
    assert.equal(rec.analyzed, true);
    assert.ok(rec.summary.length > 20, `${rec.uid}: слишком короткое резюме`);
    assert.ok(rec.visualObservation.length > 15, `${rec.uid}: нет визуального наблюдения`);
    assert.ok(rec.extracted.statementsAndEvidence.length >= 2, `${rec.uid}: нет свидетельств`);
    assert.ok(Array.isArray(rec.extracted.temporalMarkers) && rec.extracted.temporalMarkers.length > 0, `${rec.uid}: нет временных указателей`);
    assert.ok(Array.isArray(rec.extracted.spatialMarkers) && rec.extracted.spatialMarkers.length > 0, `${rec.uid}: нет пространственных указателей`);
    if (rec.entityIds.length > 0) {
      assert.ok(rec.extracted.possibleRelations.length > 0, `${rec.uid}: нет возможных связей`);
    } else {
      // Две самые ранние публикации — игровые коллажи без именованных сущностей мироздания;
      // для них отсутствие возможных связей зафиксировано явно.
      assert.ok(['vk-773', 'vk-776'].includes(rec.uid), `${rec.uid}: неожиданная публикация без сущностей`);
      assert.equal(rec.extracted.possibleRelations.length, 0);
    }
  }
});

test('все содержательные утверждения имеют источник, а типы сведений различаются', () => {
  const claims = read('src/data/encyclopedia/claims.json');
  const types = new Set(claims.map((c: any) => c.evidence));
  for (const expected of ['direct', 'statement', 'visual', 'interpretation', 'reconstruction']) {
    assert.ok(types.has(expected), `нет типа сведений ${expected}`);
  }
  for (const c of claims) {
    assert.ok(c.sources.length > 0, `${c.id}: нет источника`);
    assert.ok(c.text.length > 15, `${c.id}: слишком короткий текст`);
  }
  // Ни одно утверждение не осталось без привязки к статье или событию.
  const entities = read('src/data/encyclopedia/entities.json');
  const events = read('src/data/encyclopedia/events.json');
  const used = new Set<string>();
  for (const e of entities) for (const cid of e.claimIds) used.add(cid);
  for (const e of events) for (const cid of e.claimIds) used.add(cid);
  assert.equal(used.size, claims.length);
});

test('Мозговница, Мозговиц и Мозговниц_4 ведутся раздельно, а связь между ними не подтверждена', () => {
  const entities = read('src/data/encyclopedia/entities.json');
  const relations = read('src/data/encyclopedia/relations.json');
  const ids = ['mozgovnitsa', 'mozgovits', 'mozgovnits-4'];
  const titles = ids.map((id) => entities.find((e: any) => e.id === id)?.title);
  assert.deepEqual(titles, ['Мозговница', 'Мозговиц', 'Мозговниц_4']);
  const links = relations.filter((r: any) => ids.includes(r.from) && ids.includes(r.to));
  assert.equal(links.length, 3);
  for (const r of links) {
    assert.equal(r.confidence, 'assumed');
    assert.equal(r.type, 'related_uncertain');
  }
});

test('хронология мироздания не выдаёт недатированные события за датированные', () => {
  const events = read('src/data/encyclopedia/events.json');
  const unknown = events.filter((e: any) => e.dateType === 'unknown');
  assert.equal(unknown.length, 9);
  for (const ev of unknown) {
    assert.equal(ev.relativeOrder, null, `${ev.id}: у недатированного события не должно быть порядкового номера`);
    assert.equal(ev.dateStart ?? null, null, `${ev.id}: у недатированного события не должно быть даты начала`);
    assert.match(ev.dateLabel, /не установлен/i);
  }
  const bWillis = events.find((e: any) => e.id === 'bruce-willis-66');
  assert.equal(bWillis.dateStart, '2021-03-19');
  assert.equal(bWillis.scope, 'calendar_bound');
  const pivo = events.find((e: any) => e.id === 'period-piva-2026-2027');
  assert.equal(pivo.dateType, 'period');
});

test('атлас не назначает объектам установленных координат', () => {
  const atlas = read('src/data/atlas/spaces.json');
  assert.equal(atlas.objects.length, 21);
  for (const o of atlas.objects) {
    assert.equal(o.locationStatus, 'not_established');
    assert.match(o.schematicLabel, /условн/i);
  }
  assert.match(atlas.disclaimer, /не является/i);
  for (const conn of atlas.connections) assert.ok(['confirmed', 'assumed'].includes(conn.confidence));
  assert.ok(atlas.connections.some((c: any) => c.confidence === 'assumed'), 'должны быть предполагаемые связи');
  assert.ok(atlas.connections.some((c: any) => c.confidence === 'confirmed'), 'должны быть подтверждённые связи');
});

test('реестр гипотез и противоречий согласован', () => {
  const hypotheses = read('src/data/hypotheses/hypotheses.json');
  const contradictions = read('src/data/hypotheses/contradictions.json');
  assert.equal(hypotheses.length, 12);
  assert.equal(contradictions.length, 10);
  const ids = new Set(hypotheses.map((h: any) => h.id));
  for (const h of hypotheses) {
    assert.ok(['author_framing', 'source_grounded', 'unresolved', 'conflicting'].includes(h.status));
    assert.ok(h.basis.length > 0, `${h.id}: нет оснований`);
    assert.ok(h.versions.length >= 2, `${h.id}: меньше двух версий/трактовок`);
    assert.ok(!/достоверност[ьи]\s*[:\-]?\s*\d+\s*%/i.test(JSON.stringify(h)), `${h.id}: не должно быть процентов достоверности`);
  }
  for (const c of contradictions) for (const hid of c.relatedHypothesisIds) assert.ok(ids.has(hid), `${c.id}: неизвестная гипотеза ${hid}`);
});

test('каталог 3D-сцен содержит первую локацию со статусом ограниченных сведений', () => {
  const scenes = read('src/data/three-d/scenes.json').scenes;
  assert.equal(scenes.length, 1);
  const s = scenes[0];
  assert.equal(s.slug, 'neidentifitsirovannaya-territoriya');
  assert.equal(s.alternativeTitle, 'Территория мельниц и раскопок');
  assert.equal(s.statusLabel, 'Сведения ограничены');
  assert.match(s.disclaimer, /пока не обнародованы/i);
  assert.match(s.disclaimer, /визуальной реконструкции/i);
});
