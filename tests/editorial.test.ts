import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, validateAll } from '../scripts/validate-data.ts';
import {
  buildFormattedHtml, htmlToPlainText, normalizeWhitespace, validateFormatting, countNonWhitespace,
} from '../src/lib/formatting.ts';
import { posts, postsByUid, resolveSource } from '../src/lib/data.ts';

function read<T = any>(rel: string): T {
  return JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8')) as T;
}
const sha256 = (rel: string) => createHash('sha256').update(readFileSync(path.join(ROOT, rel))).digest('hex');

const archive = read('src/data/archive/zombie-farm.json');
const formatting = read('src/data/editorial/post-formatting.json');
const sources = read('src/data/editorial/post-sources.json');
const edits = read('src/data/editorial/post-edits.json');
const importMeta = read('src/data/archive/import-meta.json');
const archivePosts = archive.posts as any[];
const formattingByUid = new Map<string, any>(formatting.posts.map((p: any) => [p.uid, p]));
const sourceByUid = new Map<string, any>(sources.posts.map((p: any) => [p.uid, p]));

test('сырой архив не изменён: тексты, HTML и исходные URL остались как в импорте', () => {
  assert.equal(sha256('src/data/archive/zombie-farm.json'), importMeta.rawSha256['zombie-farm.json']);
  assert.equal(sha256('src/data/archive/manifest.json'), importMeta.rawSha256['manifest.json']);
  const byUid = new Map(archivePosts.map((p) => [p.uid, p]));
  assert.equal(byUid.get('vk-773').original_url, 'https://vk.com/criticssteam');
  assert.equal(byUid.get('vk-773').original_id, null);
  assert.equal(byUid.get('vk-998').original_url, 'https://vk.com/wall-196461758_3208');
  assert.equal(byUid.get('vk-1855').original_url, 'https://vk.com/criticssteam');
  const generic = archivePosts.filter((p) => p.source === 'vk' && p.original_url === 'https://vk.com/criticssteam');
  assert.equal(generic.length, 117);
});

test('форматирование покрывает все 132 публикации; после нормализации пробелов текст совпадает дословно', () => {
  assert.equal(formatting.schema, 'surrealizmy-post-formatting/1');
  assert.equal(formatting.posts.length, 132);
  let paragraphs = 0;
  let semanticBreaks = 0;
  for (const post of archivePosts) {
    const entry = formattingByUid.get(post.uid);
    assert.ok(entry, `${post.uid}: нет записи форматирования`);
    assert.ok(Array.isArray(entry.paragraphs) && entry.paragraphs.length >= 2, `${post.uid}: должно быть минимум 2 абзаца (текст + служебные строки)`);
    const res = validateFormatting(post, entry.paragraphs);
    assert.deepEqual(res.errors, [], `${post.uid}: ошибки форматирования`);
    assert.equal(res.normalizedEqual, true, `${post.uid}: нормализованный текст изменился`);
    assert.equal(res.authorBreaksPreserved, true, `${post.uid}: потеряно авторское деление на абзацы`);
    assert.equal(res.hashtagSeparated, true, `${post.uid}: хэштег не отделён в самостоятельный абзац`);
    // Каждый абзац — дословный фрагмент оригинального текста.
    for (const para of entry.paragraphs) {
      assert.ok(post.text.includes(para), `${post.uid}: абзац не является дословным фрагментом оригинала`);
    }
    paragraphs += entry.paragraphs.length;
    semanticBreaks += res.newBreakCount;
  }
  assert.equal(paragraphs, 420);
  assert.equal(semanticBreaks, 41);
  const improved = formatting.posts.filter((p: any) => {
    const post = archivePosts.find((x) => x.uid === p.uid);
    return validateFormatting(post, p.paragraphs).newBreakCount > 0;
  });
  assert.equal(improved.length, 30);
});

test('HTML с абзацами сохраняет разметку и текст оригинала', () => {
  for (const post of archivePosts) {
    const entry = formattingByUid.get(post.uid);
    const html = buildFormattedHtml(post.html, entry.paragraphs);
    assert.equal(normalizeWhitespace(htmlToPlainText(html)), normalizeWhitespace(post.text), `${post.uid}: текст HTML разошёлся с оригиналом`);
    assert.equal(countNonWhitespace(htmlToPlainText(html)), countNonWhitespace(post.text));
  }
  const vk1855 = archivePosts.find((p) => p.uid === 'vk-1855');
  const html1855 = buildFormattedHtml(vk1855.html, formattingByUid.get('vk-1855').paragraphs);
  assert.equal((html1855.match(/<p>/g) ?? []).length, formattingByUid.get('vk-1855').paragraphs.length);
  assert.ok(html1855.includes('<s>poll</s>') || formattingByUid.get('vk-1150').paragraphs.some((p: string) => p.includes('poll')));
  assert.ok(vk1855.text.includes('P. S.'));
  const tg587 = archivePosts.find((p) => p.uid === 'tg-587');
  const html587 = buildFormattedHtml(tg587.html, formattingByUid.get('tg-587').paragraphs);
  assert.ok(html587.includes('<blockquote>'), 'цитата Telegram должна сохраниться');
  assert.ok(html587.includes('<b>'), 'жирный текст Telegram должен сохраниться');
  assert.ok(html587.includes('- Мозговиц:'), 'авторский список Telegram должен сохраниться');
});

test('редакционный слой поддерживает необязательную редакторскую версию без изменения оригинала', () => {
  assert.equal(edits.schema, 'surrealizmy-post-edits/1');
  assert.ok(Array.isArray(edits.posts));
  assert.equal(edits.posts.length, 0);
  for (const post of posts) assert.equal(post.editorialVersion, null);
});

test('прямые ссылки ВКонтакте восстановлены и проверены для всех 128 публикаций', () => {
  assert.equal(sources.schema, 'surrealizmy-post-sources/1');
  assert.equal(sources.posts.length, 132);
  assert.equal(sources.communityUrl, 'https://vk.com/criticssteam');
  assert.equal(sources.verification.vk.total, 128);
  assert.equal(sources.verification.vk.verified, 128);
  assert.equal(sources.verification.vk.alreadyCorrect, 0);
  assert.equal(sources.verification.vk.previousCommunityFallback, 117);
  assert.equal(sources.verification.vk.previousIncorrectDirect, 11);
  assert.equal(sources.verification.telegram.total, 4);
  assert.equal(sources.verification.telegram.alreadyCorrect, 4);

  const vkEntries = sources.posts.filter((p: any) => p.source === 'vk');
  assert.equal(vkEntries.length, 128);
  assert.equal(new Set(vkEntries.map((p: any) => p.sourceUrl)).size, 128);
  const oldUrls = new Set<string>();
  for (const entry of vkEntries) {
    assert.match(entry.sourceUrl, /^https:\/\/vk\.com\/wall-196461758_\d+$/);
    assert.equal(entry.status, 'verified');
    assert.equal(entry.sourceUrl, `https://vk.com/wall-196461758_${entry.vkPostId}`);
    assert.notEqual(entry.sourceUrl, 'https://vk.com/criticssteam');
    if (entry.previousUrl !== 'https://vk.com/criticssteam') assert.notEqual(entry.sourceUrl, entry.previousUrl, `${entry.uid}: старая ошибочная ссылка не исправлена`);
    oldUrls.add(entry.previousUrl);
  }
  // Точечные контрольные пары UID → прямая ссылка ВКонтакте.
  const expected: Record<string, number> = {
    'vk-773': 2521, 'vk-998': 3223, 'vk-1150': 3566, 'vk-1168': 3614,
    'vk-1174': 3623, 'vk-1191': 3664, 'vk-1209': 3701, 'vk-1218': 3724,
    'vk-1223': 3735, 'vk-1244': 3791, 'vk-1313': 3968, 'vk-1726': 4902,
    'vk-1770': 4996, 'vk-1792': 5038, 'vk-1855': 5193,
  };
  for (const [uid, postId] of Object.entries(expected)) {
    assert.equal(sourceByUid.get(uid).sourceUrl, `https://vk.com/wall-196461758_${postId}`, `${uid}: неверная прямая ссылка`);
  }
  // Дубликат авторского номера #106 сохранён как в оригинале, но ссылки разные.
  assert.equal(sourceByUid.get('vk-1174').authorNumber, 106);
  assert.equal(sourceByUid.get('vk-1191').authorNumber, 106);
  assert.notEqual(sourceByUid.get('vk-1174').sourceUrl, sourceByUid.get('vk-1191').sourceUrl);
  assert.equal(sourceByUid.get('vk-1174').vkPostId, 3623);
  assert.equal(sourceByUid.get('vk-1191').vkPostId, 3664);
});

test('Telegram-ссылки не заменены ссылками ВКонтакте и остались прямыми', () => {
  for (const uid of ['tg-574', 'tg-579', 'tg-582', 'tg-587']) {
    const raw = archivePosts.find((p) => p.uid === uid);
    const entry = sourceByUid.get(uid);
    assert.equal(entry.status, 'already-correct');
    assert.equal(entry.sourceUrl, raw.original_url);
    assert.equal(entry.sourceUrl, `https://t.me/criticssteam/${raw.original_id}`);
    assert.equal(entry.authorNumber, null);
    assert.equal(entry.vkPostId, null);
  }
});

test('в представлении разделены три типа ссылок: оригинал, архив «Критиков Steam», сообщество', () => {
  const p = postsByUid.get('vk-1258')!;
  assert.equal(p.sourceUrl, 'https://vk.com/wall-196461758_3835');
  assert.equal(p.original_url, p.sourceUrl);
  assert.equal(p.original_id, 3835);
  assert.equal(p.site_url, 'https://criticssteam.github.io/post/vk-1258.html');
  assert.equal(p.communityUrl, 'https://vk.com/criticssteam');
  assert.equal(p.authorNumber, 113);
  assert.equal(p.paragraphs.length, 5);
  assert.ok(p.formattedHtml.includes('<p>'));
  const s = resolveSource('vk-1258');
  assert.equal(s.url, '/archive/vk-1258/');
  assert.equal(s.sourceUrl, 'https://vk.com/wall-196461758_3835');
  assert.equal(s.siteUrl, 'https://criticssteam.github.io/post/vk-1258.html');
  assert.equal(s.communityUrl, 'https://vk.com/criticssteam');
  assert.equal(new Set([s.url, s.sourceUrl, s.siteUrl, s.communityUrl]).size, 4);
});

test('валидатор данных подтверждает покрытие и целостность редакционных слоёв', () => {
  const res = validateAll({ checkMedia: false });
  assert.equal(res.ok, true, res.errors.join('\n'));
  assert.equal(res.counts.formattedParagraphs, 420);
  assert.equal(res.counts.semanticParagraphBreaks, 41);
  assert.equal(res.counts.sourceUrlsVerifiedVk, 128);
  assert.equal(res.counts.sourceUrlsAlreadyCorrectTg, 4);
  assert.equal(res.counts.editorialVersions, 0);
});
