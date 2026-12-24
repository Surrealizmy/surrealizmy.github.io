import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT } from '../scripts/validate-data.ts';

const read = <T = any>(rel: string): T => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8')) as T;
const sha = (file: string) => createHash('sha256').update(readFileSync(file)).digest('hex');

test('архив содержит 132 публикации: 128 ВКонтакте и 4 Telegram', () => {
  const archive = read('src/data/archive/zombie-farm.json');
  const manifest = read('src/data/archive/manifest.json');
  assert.equal(archive.count, 132);
  assert.equal(archive.posts.length, 132);
  assert.equal(archive.count_by_source.vk, 128);
  assert.equal(archive.count_by_source.tg, 4);
  assert.equal(manifest.count, 132);
  assert.equal(new Set(archive.posts.map((p: any) => p.uid)).size, 132);
  assert.deepEqual(archive.posts.map((p: any) => p.uid), manifest.uids);
  const vk = archive.posts.filter((p: any) => p.source === 'vk');
  const tg = archive.posts.filter((p: any) => p.source === 'tg');
  assert.equal(vk[0].uid, 'vk-773');
  assert.equal(vk[0].date, '2020-11-28T06:00:10+00:00');
  assert.equal(vk[vk.length - 1].uid, 'vk-1855');
  assert.equal(tg[0].uid, 'tg-574');
  assert.equal(tg[tg.length - 1].uid, 'tg-587');
  assert.equal(tg[tg.length - 1].date, '2026-10-26T10:37:01+00:00');
});

test('медиафайлы присутствуют в public/media и совпадают с манифестом по размеру и SHA-256', () => {
  const manifest = read('src/data/archive/manifest.json');
  const entries = Object.entries<any>(manifest.files);
  assert.equal(entries.length, 264);
  let checked = 0;
  for (const [key, meta] of entries) {
    const file = path.join(ROOT, 'public', key);
    assert.ok(existsSync(file), `нет файла public/${key}`);
    const buf = readFileSync(file);
    assert.equal(buf.length, meta.bytes, `${key}: размер`);
    assert.equal(createHash('sha256').update(buf).digest('hex'), meta.sha256, `${key}: sha256`);
    checked++;
  }
  assert.equal(checked, 264);
});

test('оригинальные тексты, UID, ссылки и порядок вложений сохранены без изменений', () => {
  const archive = read('src/data/archive/zombie-farm.json');
  const manifest = read('src/data/archive/manifest.json');
  const meta = read('src/data/archive/import-meta.json');
  // Контрольные точки исходных текстов: опечатки и авторские особенности не «исправлены».
  const byUid = new Map(archive.posts.map((p: any) => [p.uid, p]));
  const vk773: any = byUid.get('vk-773');
  assert.equal(vk773.text.trimEnd(), '🌅Начнём утро с иронии в мире "Киберпанк".\n\n\n#Сюрреализм@criticssteam  #2');
  assert.equal(vk773.original_url, 'https://vk.com/criticssteam');
  assert.equal(vk773.vk_wall_number, 773);
  const tg587: any = byUid.get('tg-587');
  assert.ok(tg587.text.includes('интерьеыр/экстерьеры'));
  assert.ok(tg587.text.includes('Мозговиц: по сути один из главных'));
  assert.ok(tg587.text.includes('сорок шестой степени третьего параллелепипеда'));
  assert.equal(tg587.original_url, 'https://t.me/criticssteam/587');
  assert.equal(tg587.videos.length, 1);
  assert.equal(tg587.videos[0].telegram_widget_post, 'criticssteam/587');
  assert.equal(tg587.media.length, 1);
  assert.equal(tg587.media[0].path, 'media/img/tg/587_0.webp');
  for (const p of archive.posts) {
    assert.equal(p.media.length, 1, `${p.uid}: ожидается ровно одно оригинальное изображение`);
    assert.ok(manifest.files[p.media[0].path], `${p.uid}: медиа в манифесте`);
    assert.ok(p.media[0].sha256, `${p.uid}: sha256 медиа`);
    assert.equal(typeof p.date_human, 'string');
    assert.ok(p.date_human.length > 5);
    assert.ok(p.original_url.startsWith('https://'));
  }
  // Все 4 видео — только у Telegram-публикаций, и каждое имеет постер.
  const withVideo = archive.posts.filter((p: any) => p.videos.length > 0);
  assert.deepEqual(withVideo.map((p: any) => p.uid), ['tg-574', 'tg-579', 'tg-582', 'tg-587']);
  for (const p of withVideo) {
    assert.equal(p.videos[0].provider, 'telegram');
    assert.equal(p.videos[0].poster, p.media[0].path);
    assert.ok(p.videos[0].embed.includes('t.me/criticssteam/'));
  }
  assert.equal(meta.count, 132);
  assert.equal(meta.manifestFiles, 264);
});

test('импорт идемпотентен: повторная проверка не меняет архив и медиа', async () => {
  const archiveBefore = sha(path.join(ROOT, 'src/data/archive/zombie-farm.json'));
  const manifestBefore = sha(path.join(ROOT, 'public/media/img/tg/587_0.webp'));
  const { execFileSync } = await import('node:child_process');
  execFileSync(process.execPath, [path.join(ROOT, 'scripts/import-archive.mjs'), '--check'], { cwd: ROOT, stdio: 'pipe' });
  assert.equal(sha(path.join(ROOT, 'src/data/archive/zombie-farm.json')), archiveBefore);
  assert.equal(sha(path.join(ROOT, 'public/media/img/tg/587_0.webp')), manifestBefore);
});
