#!/usr/bin/env node
/**
 * Воспроизводимый и идемпотентный импорт экспорта «Зомби Ферма»
 * из репозитория CriticsSteam/CriticsSteam.github.io (только чтение).
 *
 * Использование:
 *   node scripts/import-archive.mjs                       # скачать актуальный экспорт с GitHub (raw, main)
 *   node scripts/import-archive.mjs --source-dir <path>   # взять из локальной копии исходного репозитория
 *   node scripts/import-archive.mjs --check               # только проверить уже импортированные данные
 *
 * Ничего не отправляет в исходный репозиторий и не изменяет его.
 */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARCHIVE_DIR = path.join(ROOT, 'src', 'data', 'archive');
const MEDIA_DIR = path.join(ROOT, 'public');
const REMOTE_BASE = 'https://raw.githubusercontent.com/CriticsSteam/CriticsSteam.github.io/main/';
const SOURCE_REPO = 'https://github.com/CriticsSteam/CriticsSteam.github.io';
const args = process.argv.slice(2);
const CHECK_ONLY = args.includes('--check');
const sourceDirArg = args.indexOf('--source-dir');
const SOURCE_DIR = sourceDirArg >= 0 ? path.resolve(args[sourceDirArg + 1] ?? '') : null;
if (sourceDirArg >= 0 && !SOURCE_DIR) {
  console.error('Не указан путь после --source-dir');
  process.exit(2);
}

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const posix = (p) => p.split(path.sep).join('/');

async function fetchBuffer(relPath, { attempts = 4 } = {}) {
  if (SOURCE_DIR) {
    return readFile(path.join(SOURCE_DIR, relPath));
  }
  const url = REMOTE_BASE + relPath;
  let lastError;
  for (let i = 1; i <= attempts; i++) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'surrealizmy-archive-importer/0.1' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} для ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (error) {
      lastError = error;
      if (i < attempts) await new Promise((r) => setTimeout(r, 350 * i));
    }
  }
  throw lastError;
}

async function writeIfChanged(filePath, buf) {
  await mkdir(path.dirname(filePath), { recursive: true });
  if (existsSync(filePath)) {
    const existing = await readFile(filePath);
    if (existing.equals(buf)) return false;
  }
  const tmp = `${filePath}.tmp-${process.pid}`;
  await writeFile(tmp, buf);
  await rename(tmp, filePath);
  return true;
}

async function pool(items, concurrency, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function run() {
    while (next < items.length) {
      const index = next++;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, run));
  return results;
}

function validateArchive(archive, manifest) {
  const errors = [];
  if (archive.schema !== 'zombie-farm-export/1') errors.push(`Неожиданная схема архива: ${archive.schema}`);
  if (manifest.schema !== 'zombie-farm-export/1') errors.push(`Неожиданная схема манифеста: ${manifest.schema}`);
  const posts = archive.posts ?? [];
  const uids = posts.map((p) => p.uid);
  const unique = new Set(uids);
  if (unique.size !== uids.length) errors.push('В архиве есть повторяющиеся uid');
  if (archive.count !== posts.length) errors.push(`count=${archive.count} не совпадает с числом публикаций ${posts.length}`);
  if (manifest.count !== posts.length) errors.push(`manifest.count=${manifest.count} не совпадает с числом публикаций ${posts.length}`);
  if (manifest.uids.length !== posts.length) errors.push('Список uid в манифесте не совпадает по длине');
  for (const uid of uids) {
    if (!manifest.uids.includes(uid)) errors.push(`uid ${uid} отсутствует в манифесте`);
  }
  for (const uid of manifest.uids) {
    if (!unique.has(uid)) errors.push(`uid ${uid} из манифеста отсутствует в архиве`);
  }
  const bySource = {};
  for (const p of posts) {
    bySource[p.source] = (bySource[p.source] ?? 0) + 1;
    if (!p.text && !(p.media?.length || p.videos?.length)) errors.push(`${p.uid}: нет ни текста, ни медиа`);
    if (!p.rubrics?.includes('сюрреализм')) errors.push(`${p.uid}: нет рубрики «сюрреализм»`);
    for (const m of p.media ?? []) {
      if (!manifest.files[m.path]) errors.push(`${p.uid}: медиа ${m.path} отсутствует в манифесте`);
      if (m.thumb && !manifest.files[m.thumb.path]) errors.push(`${p.uid}: превью ${m.thumb.path} отсутствует в манифесте`);
    }
    for (const v of p.videos ?? []) {
      if (v.poster && !manifest.files[v.poster]) errors.push(`${p.uid}: постер видео ${v.poster} отсутствует в манифесте`);
    }
  }
  for (const [k, v] of Object.entries(archive.count_by_source ?? {})) {
    if (bySource[k] !== v) errors.push(`count_by_source.${k}=${v}, фактически ${bySource[k] ?? 0}`);
  }
  for (const key of Object.keys(manifest.files ?? {})) {
    if (!key.startsWith('media/')) errors.push(`Неожиданный путь в манифесте: ${key}`);
  }
  return { errors, uids, bySource, files: Object.keys(manifest.files ?? {}) };
}

async function readdirSafe(dir) {
  if (!existsSync(dir)) return [];
  return readdir(dir, { withFileTypes: true });
}

async function main() {
  if (!CHECK_ONLY) await mkdir(ARCHIVE_DIR, { recursive: true });

  const [archiveBuf, manifestBuf, guideBuf] = CHECK_ONLY
    ? await Promise.all([
        readFile(path.join(ARCHIVE_DIR, 'zombie-farm.json')),
        readFile(path.join(ARCHIVE_DIR, 'manifest.json')),
        readFile(path.join(ARCHIVE_DIR, 'ZOMBIE_FARM_EXPORT_GUIDE.md')),
      ])
    : await Promise.all([
        fetchBuffer('exports/zombie-farm/zombie-farm.json'),
        fetchBuffer('exports/zombie-farm/manifest.json'),
        fetchBuffer('ZOMBIE_FARM_EXPORT_GUIDE.md'),
      ]);

  const archive = JSON.parse(archiveBuf.toString('utf8'));
  const manifest = JSON.parse(manifestBuf.toString('utf8'));
  const { errors, uids, bySource, files } = validateArchive(archive, manifest);

  const fileEntries = Object.entries(manifest.files);
  let copied = 0;
  let skipped = 0;
  const mediaIssues = [];

  await pool(fileEntries, 6, async ([manifestPath, meta]) => {
    const target = path.join(MEDIA_DIR, manifestPath);
    const sourceRel = manifestPath.replace(/^media\//, '');
    let existingOk = false;
    if (existsSync(target)) {
      const buf = await readFile(target);
      if (buf.length === meta.bytes && sha256(buf) === meta.sha256) existingOk = true;
    }
    if (existingOk) {
      skipped++;
      return;
    }
    if (CHECK_ONLY) {
      mediaIssues.push(`${manifestPath}: файл отсутствует или не совпадает с манифестом`);
      return;
    }
    try {
      const buf = await fetchBuffer(sourceRel);
      if (buf.length !== meta.bytes) mediaIssues.push(`${manifestPath}: размер ${buf.length} ≠ ${meta.bytes}`);
      const digest = sha256(buf);
      if (digest !== meta.sha256) mediaIssues.push(`${manifestPath}: sha256 не совпадает с манифестом`);
      if (buf.length === meta.bytes && digest === meta.sha256) {
        await writeIfChanged(target, buf);
        copied++;
      }
    } catch (error) {
      mediaIssues.push(`${manifestPath}: ошибка получения (${error.message})`);
    }
  });

  for (const issue of mediaIssues) errors.push(issue);

  const expected = new Set(fileEntries.map(([p]) => p));
  const extraFiles = [];
  async function walk(dir) {
    for (const entry of await readdirSafe(dir)) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full);
      else {
        const key = posix(path.relative(MEDIA_DIR, full));
        if (!expected.has(key)) extraFiles.push(key);
      }
    }
  }
  // Каталог public/media/img полностью управляется манифестом; public/media/reconstructions — материалы портала.
  await walk(path.join(MEDIA_DIR, 'media', 'img'));

  let rawChanged = false;
  if (!CHECK_ONLY) {
    rawChanged = (await writeIfChanged(path.join(ARCHIVE_DIR, 'zombie-farm.json'), archiveBuf)) || rawChanged;
    rawChanged = (await writeIfChanged(path.join(ARCHIVE_DIR, 'manifest.json'), manifestBuf)) || rawChanged;
    rawChanged = (await writeIfChanged(path.join(ARCHIVE_DIR, 'ZOMBIE_FARM_EXPORT_GUIDE.md'), guideBuf)) || rawChanged;
  }

  const contentDigest = sha256(Buffer.concat([archiveBuf, manifestBuf]));
  const metaPath = path.join(ARCHIVE_DIR, 'import-meta.json');
  let previousMeta = null;
  if (existsSync(metaPath)) {
    try {
      previousMeta = JSON.parse(await readFile(metaPath, 'utf8'));
    } catch {
      previousMeta = null;
    }
  }
  const meta = {
    schema: 'surrealizmy-archive-import/1',
    importedAt: previousMeta?.importedAt ?? new Date().toISOString(),
    contentDigest,
    archiveLastPostDate: archive.archive_last_post_date,
    dateRange: { first: archive.posts[0]?.date ?? null, last: archive.posts.at(-1)?.date ?? null },
    count: archive.count,
    countBySource: bySource,
    manifestFiles: files.length,
    uniqueUids: new Set(uids).size,
    sourceRepository: SOURCE_REPO,
    sourceSite: archive.source_site,
    exportGuide: 'ZOMBIE_FARM_EXPORT_GUIDE.md',
    rawSha256: {
      'zombie-farm.json': sha256(archiveBuf),
      'manifest.json': sha256(manifestBuf),
      'ZOMBIE_FARM_EXPORT_GUIDE.md': sha256(guideBuf),
    },
    notes: [
      'Оригинальные тексты, uid, даты, ссылки, порядок медиа и видео сохранены без изменений.',
      'Файлы media/ сохранены по путям из экспорта: public/media/img/...',
      'Медиа получены из исходного репозитория (img/...) и сверены по bytes и sha256 с manifest.json.',
    ],
  };
  if (!CHECK_ONLY) {
    const contentChanged = !previousMeta || previousMeta.contentDigest !== contentDigest || previousMeta.count !== meta.count;
    if (contentChanged) {
      meta.updatedAt = new Date().toISOString();
      await writeIfChanged(metaPath, Buffer.from(JSON.stringify(meta, null, 2) + '\n', 'utf8'));
    } else if (rawChanged || copied > 0) {
      const next = Buffer.from(JSON.stringify(meta, null, 2) + '\n', 'utf8');
      await writeIfChanged(metaPath, next);
    }
  }

  const summary = {
    mode: CHECK_ONLY ? 'check' : SOURCE_DIR ? 'import-from-local-source' : 'import-from-github',
    ok: errors.length === 0,
    count: archive.count,
    uniqueUids: new Set(uids).size,
    bySource,
    mediaFilesInManifest: files.length,
    mediaCopied: copied,
    mediaSkipped: skipped,
    extraFilesInPublicMedia: extraFiles,
    rawChanged,
    contentDigest,
    errors,
  };
  if (extraFiles.length) summary.warnings = [`В public/media найдены файлы вне манифеста: ${extraFiles.length}`];

  if (!CHECK_ONLY) {
    console.log('Импорт архива «Зомби Ферма» завершён.');
    console.log(`Публикаций: ${archive.count} (ВКонтакте: ${bySource.vk ?? 0}, Telegram: ${bySource.tg ?? 0}); UID уникальны: ${summary.uniqueUids}.`);
    console.log(`Медиа: скопировано ${copied}, уже на месте ${skipped}, всего в манифесте ${files.length}.`);
    console.log(`Последняя публикация: ${archive.archive_last_post_date}; digest: ${contentDigest.slice(0, 16)}…`);
  } else {
    console.log('Проверка локального импорта архива.');
  }
  if (extraFiles.length) console.log(`Предупреждение: файлов вне манифеста — ${extraFiles.length}.`);
  if (errors.length) {
    console.error(`ОШИБКИ (${errors.length}):`);
    for (const e of errors) console.error(' - ' + e);
    process.exitCode = 1;
  } else {
    console.log(CHECK_ONLY ? 'OK: архив и медиа целостны.' : 'OK: ошибок целостности не обнаружено.');
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
