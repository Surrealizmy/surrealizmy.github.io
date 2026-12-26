#!/usr/bin/env tsx
/**
 * Браузерная регрессионная проверка редакционных улучшений:
 *  - абзацное форматирование публикаций и неизменность текста;
 *  - разделение ссылок «Оригинальная публикация» / «Страница в архиве „Критиков Steam“» / «Сообщество „Критики Steam“»;
 *  - отображение восстановленных прямых ссылок ВКонтакте в архиве, энциклопедии, графе,
 *    хронологии, гипотезах, атласе и RSS;
 *  - отображение авторского номера сюрреализма.
 *
 * После сборки: npm run test:editorial
 * Скриншоты «после» сохраняются в reports/archive-improvements/after/.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'reports', 'archive-improvements', 'after');
const PORT = Number(process.env.EDITORIAL_E2E_PORT || 4396);
const BASE = `http://127.0.0.1:${PORT}`;

const readJson = <T = any>(rel: string): T => JSON.parse(readFileSync(path.join(ROOT, rel), 'utf8')) as T;
const archive = readJson('src/data/archive/zombie-farm.json');
const formatting = readJson('src/data/editorial/post-formatting.json');
const sources = readJson('src/data/editorial/post-sources.json');
const archiveByUid = new Map<string, any>(archive.posts.map((p: any) => [p.uid, p]));
const formattingByUid = new Map<string, any>(formatting.posts.map((p: any) => [p.uid, p]));
const sourceByUid = new Map<string, any>(sources.posts.map((p: any) => [p.uid, p]));
const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

if (!existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/ не найден. Сначала выполните npm run build.');
  process.exit(2);
}
mkdirSync(SHOTS, { recursive: true });

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
};

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url ?? '/', BASE);
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    const file = path.join(DIST, rel);
    if (!file.startsWith(DIST) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404); res.end('Not found'); return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(readFileSync(file));
  } catch (error) {
    res.writeHead(500); res.end(String(error));
  }
});

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
  ].filter(Boolean) as string[];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error('Google Chrome не найден. Установите Chrome или задайте переменную CHROME_PATH.');
  return found;
}

const failures: string[] = [];
let totalChecks = 0;
let currentScope = '';
function check(name: string, cond: boolean, detail = '') {
  totalChecks++;
  if (!cond) failures.push(`[${currentScope}] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function goto(page: Page, url: string, wait = 500) {
  await page.goto(BASE + url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts?.ready);
  await page.waitForTimeout(wait);
}

async function capture(page: Page, name: string) {
  await page.screenshot({ path: path.join(SHOTS, name) });
}
async function captureFrame(page: Page, uid: string) {
  const frame = page.locator('.original-frame');
  if (await frame.count()) await frame.screenshot({ path: path.join(SHOTS, `${uid}-frame-1440.png`) });
}

async function main() {
  await new Promise<void>((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  const browser: Browser = await chromium.launch({
    executablePath: findChrome(), headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1, locale: 'ru-RU' });
    const page = await ctx.newPage();
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));

    // 1. Абзацное форматирование публикаций разных типов и объёмов.
    for (const uid of ['vk-1258', 'vk-1855', 'vk-998', 'vk-1038', 'vk-1150', 'tg-587', 'vk-773']) {
      currentScope = `форматирование ${uid}`;
      errors.length = 0;
      await goto(page, `/archive/${uid}/`);
      const post = archiveByUid.get(uid);
      const paragraphs = formattingByUid.get(uid).paragraphs as string[];
      const m = await page.evaluate(() => {
        const root = document.querySelector('.post-formatted')!;
        const children = [...root.children];
        const paras = children.filter((el) => el.tagName === 'P' || el.tagName === 'BLOCKQUOTE');
        const firstP = children.find((el) => el.tagName === 'P') as HTMLElement | undefined;
        const hashtagP = paras.find((el) => (el.textContent ?? '').trim().startsWith('#Сюрреализм'));
        const hashtagPrev = hashtagP?.previousElementSibling as HTMLElement | null;
        return {
          count: paras.length,
          text: (root as HTMLElement).innerText,
          marginBottom: firstP ? parseFloat(getComputedStyle(firstP).marginBottom) : 0,
          hashtagIndex: hashtagP ? paras.indexOf(hashtagP) : -1,
          hashtagPrevMargin: hashtagPrev ? parseFloat(getComputedStyle(hashtagPrev).marginBottom) : 0,
          blockquotes: root.querySelectorAll('blockquote').length,
          bold: root.querySelectorAll('b, strong').length,
          struck: root.querySelectorAll('s').length,
          listItems: paras.filter((el) => (el.textContent ?? '').trim().startsWith('- ')).length,
          overflow: document.documentElement.scrollWidth - window.innerWidth,
        };
      });
      check('количество абзацев совпадает с редакционным слоем', m.count === paragraphs.length, `DOM=${m.count}, слой=${paragraphs.length}`);
      check('текст после форматирования дословно совпадает с оригиналом', normalize(m.text) === normalize(post.text));
      check('между абзацами есть визуальный отступ', m.marginBottom >= 12, `margin-bottom=${m.marginBottom}px`);
      check('строка с хэштегом рубрики — отдельный абзац', m.hashtagIndex > 0, `index=${m.hashtagIndex}`);
      check('хэштег отделён пустой строкой/отступом от текста', m.hashtagPrevMargin >= 12, `margin=${m.hashtagPrevMargin}px`);
      check('нет горизонтальной прокрутки', m.overflow <= 0, `overflow=${m.overflow}`);
      check('нет ошибок JavaScript', errors.length === 0, errors.join(' | '));
      if (uid === 'tg-587') {
        check('Telegram: цитата blockquote сохранена', m.blockquotes === 1, `blockquote=${m.blockquotes}`);
        check('Telegram: жирный текст сохранён', m.bold >= 8, `bold=${m.bold}`);
        check('Telegram: авторский список сохранён', m.listItems >= 5, `list=${m.listItems}`);
      }
      if (uid === 'vk-1150') check('ВКонтакте: зачёркивание poll сохранено', m.struck === 1, `s=${m.struck}`);
      await capture(page, `${uid}-1440.png`);
      await captureFrame(page, uid);
    }

    // 1b. Мобильная версия.
    currentScope = 'mobile vk-1258';
    const mobileCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: 'ru-RU' });
    const mobile = await mobileCtx.newPage();
    const mobileErrors: string[] = [];
    mobile.on('pageerror', (e) => mobileErrors.push(e.message));
    await goto(mobile, '/archive/vk-1258/');
    const mm = await mobile.evaluate(() => {
      const root = document.querySelector('.post-formatted')!;
      const lk = document.querySelector('.post-aside .aside-links')!;
      return {
        count: root.querySelectorAll(':scope > p, :scope > blockquote').length,
        text: (root as HTMLElement).innerText,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        margin: parseFloat(getComputedStyle(root.querySelector('p')!).marginBottom),
        sourceLinks: [...lk.querySelectorAll('a')].slice(0, 3).map((a) => ({ text: a.textContent?.trim(), href: a.getAttribute('href') })),
      };
    });
    check('мобильный текст совпадает с оригиналом', normalize(mm.text) === normalize(archiveByUid.get('vk-1258').text));
    check('абзацы отображаются на мобильном', mm.count === formattingByUid.get('vk-1258').paragraphs.length, `count=${mm.count}`);
    check('на мобильном есть отступ между абзацами', mm.margin >= 12, `margin=${mm.margin}px`);
    check('на мобильном нет горизонтальной прокрутки', mm.overflow <= 0, `overflow=${mm.overflow}`);
    check('на мобильном нет ошибок JavaScript', mobileErrors.length === 0, mobileErrors.join(' | '));
    await capture(mobile, 'vk-1258-390.png');
    if (await mobile.locator('.original-frame').count()) await mobile.locator('.original-frame').screenshot({ path: path.join(SHOTS, 'vk-1258-frame-390.png') });
    await mobileCtx.close();

    // 2. Три типа ссылок и авторская нумерация на страницах публикаций.
    currentScope = 'ссылки vk-1258';
    await goto(page, '/archive/vk-1258/');
    const src1258 = await page.evaluate(() => {
      const aside = [...document.querySelectorAll('.post-aside .aside-link')].slice(0, 4).map((a) => ({ text: (a.textContent ?? '').replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') }));
      const foot = [...document.querySelectorAll('.original-footnote a')].map((a) => ({ text: (a.textContent ?? '').trim(), href: a.getAttribute('href') }));
      const badgeTexts = [...document.querySelectorAll('.post-header-meta .badge')].map((b) => (b.textContent ?? '').trim());
      const passport = (document.querySelector('.meta-list') as HTMLElement).innerText.replace(/\s+/g, ' ');
      const allHrefs = [...document.querySelectorAll('.original-frame a, .post-aside a')].map((a) => a.getAttribute('href'));
      return { aside, foot, badgeTexts, passport, allHrefs, overflow: document.documentElement.scrollWidth - window.innerWidth };
    });
    const href = (label: string) => src1258.aside.find((x) => x.text.includes(label))?.href ?? '';
    check('«Оригинальная публикация» ведёт на запись ВКонтакте', href('Оригинальная публикация') === 'https://vk.com/wall-196461758_3835', href('Оригинальная публикация'));
    check('«Страница в архиве „Критиков Steam“» ведёт на исторический архив', href('Страница в архиве') === 'https://criticssteam.github.io/post/vk-1258.html', href('Страница в архиве'));
    check('«Сообщество „Критики Steam“» ведёт на главную сообщества', href('Сообщество') === 'https://vk.com/criticssteam', href('Сообщество'));
    check('типы ссылок не смешиваются', new Set([href('Оригинальная публикация'), href('Страница в архиве'), href('Сообщество')]).size === 3);
    check('в сноске две ссылки с правильными подписями', src1258.foot.length === 2 && src1258.foot[0].text === 'Оригинальная публикация ↗' && src1258.foot[1].text === 'Страница в архиве «Критиков Steam» ↗', JSON.stringify(src1258.foot));
    check('в сноске нет ссылки на сообщество вместо публикации', !src1258.foot.some((x) => x.href === 'https://vk.com/criticssteam'));
    check('авторский номер №113 показан в шапке и паспорте', src1258.badgeTexts.includes('№113') && src1258.passport.includes('АВТОРСКИЙ НОМЕР № 113'), src1258.badgeTexts.join(','));
    check('паспорт показывает проверенный ID записи ВК', src1258.passport.includes('wall-196461758_3835'));
    check('старый внутренний номер выгрузки не выдаётся за номер поста стены', !src1258.passport.includes('пост стены №'));
    check('на странице публикации нет горизонтальной прокрутки', src1258.overflow <= 0);

    currentScope = 'ссылки vk-998';
    await goto(page, '/archive/vk-998/');
    const s998 = await page.evaluate(() => ({
      sources: [...document.querySelectorAll('.post-aside .aside-links a')].map((a) => a.getAttribute('href')),
      footnote: [...document.querySelectorAll('.original-footnote a')].map((a) => a.getAttribute('href')),
      author: [...document.querySelectorAll('.post-header-meta .badge')].map((b) => b.textContent?.trim()),
    }));
    check('vk-998 ведёт на исправленную запись 3223, а не на старую 3208', s998.sources.includes('https://vk.com/wall-196461758_3223') && !s998.sources.includes('https://vk.com/wall-196461758_3208') && !s998.footnote.includes('https://vk.com/wall-196461758_3208'), s998.sources.join(','));
    check('vk-998: в ссылках первоисточника нет старой ошибочной ссылки 3208', !s998.sources.includes('https://vk.com/wall-196461758_3208') && !s998.footnote.includes('https://vk.com/wall-196461758_3208'));
    check('vk-998: авторский номер №76', s998.author.includes('№76'));

    currentScope = 'ссылки vk-773';
    await goto(page, '/archive/vk-773/');
    const s773 = await page.evaluate(() => ({
      original: document.querySelector('.original-footnote a')?.getAttribute('href'),
      author: [...document.querySelectorAll('.post-header-meta .badge')].map((b) => b.textContent?.trim()),
    }));
    check('vk-773: первая публикация ведёт на wall-196461758_2521', s773.original === 'https://vk.com/wall-196461758_2521', String(s773.original));
    check('vk-773: авторский номер №2', s773.author.includes('№2'));

    currentScope = 'дубликат #106';
    await goto(page, '/archive/vk-1174/');
    const p1174 = await page.evaluate(() => ({
      original: document.querySelector('.original-footnote a')?.getAttribute('href'),
      author: [...document.querySelectorAll('.post-header-meta .badge')].map((b) => b.textContent?.trim()),
      note: (document.querySelector('.meta-list') as HTMLElement).innerText,
    }));
    await goto(page, '/archive/vk-1191/');
    const p1191 = await page.evaluate(() => ({
      original: document.querySelector('.original-footnote a')?.getAttribute('href'),
      author: [...document.querySelectorAll('.post-header-meta .badge')].map((b) => b.textContent?.trim()),
      note: (document.querySelector('.meta-list') as HTMLElement).innerText,
    }));
    check('два выпуска #106 имеют разные прямые ссылки (3623 и 3664)', p1174.original === 'https://vk.com/wall-196461758_3623' && p1191.original === 'https://vk.com/wall-196461758_3664', `${p1174.original} / ${p1191.original}`);
    check('дубликат #106 сохранён и пояснён', p1174.author.includes('№106') && p1191.author.includes('№106') && p1174.note.includes('два выпуска') && p1191.note.includes('два выпуска'));

    currentScope = 'ссылки tg-587';
    await goto(page, '/archive/tg-587/');
    const stg = await page.evaluate(() => ({
      aside: [...document.querySelectorAll('.post-aside .aside-links a')].slice(0, 4).map((a) => ({ text: (a.textContent ?? '').replace(/\s+/g, ' ').trim(), href: a.getAttribute('href') })),
      foot: [...document.querySelectorAll('.original-footnote a')].map((a) => ({ text: (a.textContent ?? '').trim(), href: a.getAttribute('href') })),
      authorBadge: [...document.querySelectorAll('.post-header-meta .badge')].some((b) => /^№\d+$/.test((b.textContent ?? '').trim())),
      videoFoot: [...document.querySelectorAll('.video-foot a')].map((a) => ({ text: (a.textContent ?? '').trim(), href: a.getAttribute('href') })),
    }));
    check('Telegram: «Оригинальная публикация» осталась прямой ссылкой t.me', stg.foot[0]?.href === 'https://t.me/criticssteam/587' && stg.foot[0]?.text === 'Оригинальная публикация ↗', JSON.stringify(stg.foot));
    check('Telegram: ссылка не заменена на ВКонтакте', Boolean(stg.foot[0]?.href?.includes('t.me')) && !stg.aside.some((x) => (x.href ?? '').includes('vk.com/wall')));
    check('Telegram: у публикации нет авторского номера #N', stg.authorBadge === false);
    check('Telegram: в видео-блоке подписи типов ссылок обновлены', stg.videoFoot.some((x) => x.text === 'Оригинальная публикация ↗' && x.href === 'https://t.me/criticssteam/587') && stg.videoFoot.some((x) => x.text === 'Страница в архиве «Критиков Steam» ↗'));

    // 3. Архивный список: авторские номера у 128 публикаций ВК.
    currentScope = 'список архива';
    await goto(page, '/archive/', 900);
    check('в архиве 132 карточки', (await page.locator('.archive-card').count()) === 132);
    check('авторский номер показан у всех 128 публикаций ВК', (await page.locator('.archive-card .badge[title="Авторский номер сюрреализма"]').count()) === 128);
    await page.locator('#af-sort').selectOption('old');
    await page.waitForTimeout(250);
    const firstCard = await page.locator('.archive-card').first().innerText();
    check('первая по порядку карточка — vk-773 с номером №2', /vk-773/i.test(firstCard) && firstCard.includes('№2'), firstCard.replace(/\s+/g, ' ').slice(0, 120));

    // 4. Энциклопедия, граф, хронология, гипотезы, атлас, RSS.
    currentScope = 'энциклопедия';
    await goto(page, '/encyclopedia/mozgovnitsa/', 700);
    const enc = await page.evaluate(() => ({
      direct: [...document.querySelectorAll('.claim-sources a')].filter((a) => a.textContent?.includes('Оригинальная публикация')).map((a) => a.getAttribute('href')),
      site: [...document.querySelectorAll('.claim-sources a')].filter((a) => a.textContent?.includes('Страница в архиве «Критиков Steam»')).map((a) => a.getAttribute('href')),
      archive: [...document.querySelectorAll('.claim-sources a')].filter((a) => a.textContent?.includes('Публикация в архиве портала')).map((a) => a.getAttribute('href')),
    }));
    check('энциклопедия: у утверждения есть прямая ссылка на Telegram-оригинал', enc.direct.includes('https://t.me/criticssteam/587'));
    check('энциклопедия: есть отдельная ссылка на архив «Критиков Steam»', enc.site.some((h) => h?.startsWith('https://criticssteam.github.io/post/tg-587')));
    check('энциклопедия: есть ссылка на страницу публикации в портале', enc.archive.includes('/archive/tg-587/'));
    await goto(page, '/encyclopedia/zombi-ferma/', 700);
    const encVk = await page.evaluate(() => ({
      direct: [...document.querySelectorAll('.claim-sources a')].filter((a) => a.textContent?.includes('Оригинальная публикация')).map((a) => a.getAttribute('href')).filter((h) => h?.startsWith('https://vk.com/wall-196461758_')),
      generic: [...document.querySelectorAll('.claim-sources a')].filter((a) => a.textContent?.includes('Оригинальная публикация') && a.getAttribute('href') === 'https://vk.com/criticssteam').length,
    }));
    check('энциклопедия: прямые ссылки ВКонтакте используются в утверждениях', encVk.direct.length > 0 && encVk.generic === 0, `direct=${encVk.direct.length}`);

    currentScope = 'граф';
    await goto(page, '/graph/', 2600);
    const graph = await page.evaluate(() => {
      const links = [...document.querySelectorAll('.graph-details a')].map((a) => ({ text: (a.textContent ?? '').trim(), href: a.getAttribute('href') }));
      return {
        directVk: links.filter((x) => x.text === 'Оригинальная публикация ↗' && /^https:\/\/vk\.com\/wall-196461758_\d+$/.test(x.href ?? '')).length,
        site: links.filter((x) => x.text === 'Страница в архиве «Критиков Steam» ↗' && x.href?.startsWith('https://criticssteam.github.io/')).length,
        genericAsOriginal: links.filter((x) => x.text === 'Оригинальная публикация ↗' && x.href === 'https://vk.com/criticssteam').length,
        errors: 0,
      };
    });
    check('граф: в источниках есть прямые ссылки ВКонтакте', graph.directVk > 0, `direct=${graph.directVk}`);
    check('граф: есть отдельные ссылки на архив «Критиков Steam»', graph.site > 0, `site=${graph.site}`);
    check('граф: сообщество не подменяет оригинальную публикацию', graph.genericAsOriginal === 0);

    currentScope = 'хронология';
    await goto(page, '/timeline/event/razgovor-o-zanachkakh-u-piramid/', 700);
    const tl = await page.evaluate(() => ({
      direct: [...document.querySelectorAll('.claim-sources a, .post-aside a, .source-post-links a')].filter((a) => /^https:\/\/vk\.com\/wall-196461758_\d+$/.test(a.getAttribute('href') ?? '')).map((a) => ({ text: (a.textContent ?? '').trim(), href: a.getAttribute('href') })),
      site: [...document.querySelectorAll('.claim-sources a, .post-aside a, .source-post-links a')].filter((a) => a.getAttribute('href') === 'https://criticssteam.github.io/post/vk-1258.html').length,
      labels: [...document.querySelectorAll('.claim-sources a, .source-post-links a')].some((a) => (a.textContent ?? '').trim() === 'Оригинальная публикация ↗'),
    }));
    check('хронология: прямая ссылка vk-1258 используется в событии', tl.direct.some((x) => x.href === 'https://vk.com/wall-196461758_3835'));
    check('хронология: есть ссылка на архив «Критиков Steam»', tl.site > 0);
    check('хронология: подпись «Оригинальная публикация» присутствует', tl.labels);

    currentScope = 'гипотезы';
    await goto(page, '/hypotheses/zakrytie-ili-manevr/', 700);
    const hyp = await page.evaluate(() => ({
      direct: [...document.querySelectorAll('.basis-item a, .source-posts a, .source-post-links a')].filter((a) => /^https:\/\/vk\.com\/wall-196461758_\d+$/.test(a.getAttribute('href') ?? '')).map((a) => a.getAttribute('href')),
      labels: [...document.querySelectorAll('.basis-item a, .source-post-links a')].some((a) => (a.textContent ?? '').trim() === 'Оригинальная публикация ↗'),
    }));
    check('гипотезы: прямые ссылки ВКонтакте используются в основаниях/первоисточниках', hyp.direct.length > 0, `direct=${hyp.direct.length}`);
    check('гипотезы: подпись «Оригинальная публикация» присутствует', hyp.labels);

    currentScope = 'атлас';
    await goto(page, '/atlas/', 1000);
    await page.locator('.atlas-search input').fill('Остров Гномов');
    await page.locator('.atlas-search input').press('Enter');
    await page.waitForTimeout(500);
    const atlas = await page.evaluate(() => {
      const panel = document.querySelector('.atlas-panel');
      const links = panel ? [...panel.querySelectorAll('a')].map((a) => ({ text: (a.textContent ?? '').trim(), href: a.getAttribute('href') })) : [];
      return {
        title: panel?.querySelector('h2')?.textContent?.trim() ?? '',
        direct: links.filter((x) => /^https:\/\/vk\.com\/wall-196461758_\d+$/.test(x.href ?? '')).map((x) => x.href),
        site: links.filter((x) => x.href?.startsWith('https://criticssteam.github.io/')).length,
        label: links.some((x) => x.text === 'Оригинальная публикация ↗'),
      };
    });
    const vk1065 = sourceByUid.get('vk-1065').sourceUrl;
    check('атлас: открыт выбранный объект', atlas.title.includes('Остров Гномов'), atlas.title);
    check('атлас: связь показывает прямую ссылку ВКонтакте', atlas.direct.includes(vk1065), `${atlas.direct.join(',')} vs ${vk1065}`);
    check('атлас: показана отдельная ссылка на архив «Критиков Steam» и подпись оригинала', atlas.site > 0 && atlas.label);

    currentScope = 'футер и RSS';
    await goto(page, '/', 500);
    const footer = await page.evaluate(() => {
      const a = [...document.querySelectorAll('.site-footer a')].find((x) => x.getAttribute('href') === 'https://vk.com/criticssteam');
      return { text: (a?.textContent ?? '').trim(), hasOriginalLabel: [...document.querySelectorAll('.site-footer a')].some((x) => (x.textContent ?? '').includes('Оригинальная публикация')) };
    });
    check('футер: ссылка на сообщество подписана явно и не выдаётся за публикацию', footer.text === 'Сообщество «Критики Steam» ↗' && !footer.hasOriginalLabel, footer.text);
    const rssText = await (await fetch(BASE + '/rss.xml')).text();
    const rssSources = [...rssText.matchAll(/<source>(.*?)<\/source>/g)].map((m) => m[1]);
    check('RSS: 132 источника', rssSources.length === 132, `count=${rssSources.length}`);
    check('RSS: все источники — прямые ссылки, без главной сообщества', rssSources.every((u) => /^https:\/\/vk\.com\/wall-196461758_\d+$/.test(u) || /^https:\/\/t\.me\/criticssteam\/\d+$/.test(u)) && !rssSources.includes('https://vk.com/criticssteam'));
    check('RSS: содержит исправленную ссылку vk-1855', rssSources.includes('https://vk.com/wall-196461758_5193'));
    check('RSS: сохраняет 4 прямые ссылки Telegram', rssSources.filter((u) => u.startsWith('https://t.me/criticssteam/')).length === 4);

    await ctx.close();
  } finally {
    await browser.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (failures.length) {
    console.error(`\nПРОВАЛЕНО проверок: ${failures.length} из ${totalChecks}`);
    for (const f of failures) console.error(' - ' + f);
    process.exitCode = 1;
  } else {
    console.log(`\nOK: все ${totalChecks} проверок редакционных улучшений пройдены.`);
    console.log('Скриншоты «после»: reports/archive-improvements/after/.');
  }
}

main().catch((error) => { console.error(error); server.close(); process.exit(1); });
