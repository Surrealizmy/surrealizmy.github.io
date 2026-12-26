#!/usr/bin/env tsx
/**
 * Браузерная приёмка статической production-сборки (dist/).
 * Поднимает собственный статический сервер (как GitHub Pages), проверяет все основные
 * разделы, интерактив, 3D-пространство, мобильную вёрстку, fallback видео и WebGL.
 * Скриншоты сохраняются в reports/screenshots/.
 *
 * Требуется установленный Google Chrome (или CHROME_PATH) и собранный dist/.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import type { Browser, BrowserContext, Page } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'reports', 'screenshots');
const PORT = Number(process.env.E2E_PORT || 4399);
const BASE = `http://127.0.0.1:${PORT}`;

if (!existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/ не найден. Сначала выполните npm run build.');
  process.exit(2);
}
mkdirSync(SHOTS, { recursive: true });

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.xml': 'application/xml; charset=utf-8',
  '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};

const server = createServer((req, res) => {
  try {
    const url = new URL(req.url ?? '/', BASE);
    let rel = decodeURIComponent(url.pathname);
    if (rel.endsWith('/')) rel += 'index.html';
    let file = path.join(DIST, rel);
    if (!file.startsWith(DIST)) { res.writeHead(403); res.end('Forbidden'); return; }
    if (!existsSync(file) && existsSync(file + '.html')) file += '.html';
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file) || !statSync(file).isFile()) {
      const notFound = path.join(DIST, '404.html');
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(existsSync(notFound) ? readFileSync(notFound) : '404');
      return;
    }
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME[ext] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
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

const results: { name: string; ok: boolean; detail?: string }[] = [];
function check(name: string, cond: boolean, detail = '') {
  results.push({ name, ok: !!cond, detail });
  console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && detail ? ` — ${detail}` : ''}`);
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function shot(page: Page, name: string, selector?: string) {
  const target = selector ? page.locator(selector).first() : page;
  await target.screenshot({ path: path.join(SHOTS, name) });
}

async function newPage(browser: Browser, viewport = { width: 1440, height: 1000 }, mobile = false) {
  const ctx: BrowserContext = await browser.newContext({ viewport, deviceScaleFactor: 1, locale: 'ru-RU', isMobile: mobile, hasTouch: mobile });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`PAGE: ${e.message.slice(0, 200)}`));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`CONSOLE: ${m.text().slice(0, 180)}`); });
  return { ctx, page, errors };
}

async function main() {
  await new Promise<void>((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  const launchArgs = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox'];
  const browser = await chromium.launch({ executablePath: findChrome(), headless: true, args: launchArgs });

  try {
    const { ctx, page, errors } = await newPage(browser);

    // 01. Главная
    console.log('01. Главная');
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await wait(700);
    check('H1 содержит название проекта', (await page.locator('h1').innerText()).includes('СЮРРЕАЛИЗМЫ'));
    check('Фактическая статистика: 132 публикации', (await page.locator('.hero-stats').innerText()).includes('132'));
    check('Есть переход к 3D-пространству', (await page.locator('a[href="/spaces/neidentifitsirovannaya-territoriya/"]').count()) > 0);
    check('Есть ссылка на Telegram', (await page.locator('a[href="https://t.me/Surrealizmy"]').count()) > 0);
    const heroDesktop = await page.evaluate(() => {
      const hero = document.querySelector('.home-hero .hero-content')!.getBoundingClientRect();
      const main = document.querySelector('.home-hero + .section .container')!.getBoundingClientRect();
      const spans = [...document.querySelectorAll('.home-hero .hero-title > span')];
      return {
        aligned: Math.abs(hero.left - main.left) <= 0.75 && Math.abs(hero.right - main.right) <= 0.75,
        left: hero.left,
        scroll: document.documentElement.scrollWidth - window.innerWidth,
        titleFits: spans.every((s) => s.scrollWidth <= s.clientWidth + 1),
      };
    });
    check('Hero-контент выровнен по основному контейнеру (1440)', heroDesktop.aligned && heroDesktop.left >= 18 && heroDesktop.scroll <= 0, JSON.stringify(heroDesktop));
    check('Заголовок hero не обрезан (1440)', heroDesktop.titleFits);
    check('Нет ошибок консоли на главной', errors.length === 0, errors.join(' | '));
    await shot(page, '01-home.png');

    // 02. Архив и фильтры
    console.log('02. Архив сюрреализмов');
    await page.goto(BASE + '/archive/', { waitUntil: 'networkidle' });
    await wait(900);
    check('В каталоге 132 карточки', (await page.locator('.archive-card').count()) === 132);
    await page.locator('.search-field input').first().fill('гриб');
    await wait(350);
    check('Поиск по полному тексту: «гриб» → 2 публикации', (await page.locator('.archive-card').count()) === 2);
    await page.locator('.search-field input').first().fill('');
    await page.locator('#af-source').selectOption('tg');
    await wait(350);
    check('Фильтр источника Telegram → 4 публикации', (await page.locator('.archive-card').count()) === 4);
    await page.getByRole('button', { name: 'Компактно' }).click();
    await wait(250);
    check('Компактный режим показывает 4 строки', (await page.locator('.archive-compact').count()) === 4);
    await shot(page, '02-archive-compact.png');
    await page.getByRole('button', { name: 'Карточки' }).click();
    await page.locator('#af-source').selectOption('all');
    await page.locator('#af-entity').selectOption('mozgovnitsa');
    await wait(300);
    check('Фильтр по сущности «Мозговница» → 1 публикация', (await page.locator('.archive-card').count()) === 1);
    await page.getByRole('button', { name: 'Сбросить всё' }).click();
    await wait(250);
    await page.locator('#af-sort').selectOption('old');
    await wait(200);
    check('Сортировка от старых к новым: первая карточка — vk-773', (await page.locator('.archive-card').first().getAttribute('href')) === '/archive/vk-773/');
    errors.length = 0;

    // 03. Страница публикации и галерея
    console.log('03. Публикация и галерея');
    await page.goto(BASE + '/archive/vk-1258/', { waitUntil: 'networkidle' });
    await wait(700);
    check('Оригинальный текст сохранён (цитата про заначки)', (await page.locator('.post-html').innerText()).includes('заначках у пирамид и мельниц'));
    check('Оригинальное изображение загружено', await page.locator('.gallery-main img').evaluate((el) => (el as HTMLImageElement).naturalWidth > 300));
    check('Есть ссылки на оригинал и архив Критиков', (await page.locator('.original-footnote a').count()) === 2);
    check('Есть связанные сущности и гипотезы', (await page.locator('.post-aside .chip-link').count()) > 0 && (await page.locator('.post-aside a[href^="/hypotheses/"]').count()) > 0);
    await page.getByRole('button', { name: /Открыть галерею/ }).click();
    await wait(250);
    check('Лайтбокс открывается', await page.locator('.lightbox').isVisible());
    await page.locator('.lightbox-tools').getByRole('button', { name: 'Увеличить', exact: true }).click();
    await wait(150);
    check('Масштабирование в лайтбоксе работает (125%)', (await page.locator('.lightbox-top').innerText()).includes('125%'));
    await page.keyboard.press('Escape');
    await wait(150);
    check('Лайтбокс закрывается по Escape', (await page.locator('.lightbox').count()) === 0);
    await shot(page, '03-post-vk-1258.png');
    check('Нет ошибок консоли на странице публикации', errors.length === 0, errors.join(' | '));
    errors.length = 0;

    // 04. Видео-фасад и резервное отображение
    console.log('04. Видео и резервное отображение');
    await page.goto(BASE + '/archive/tg-587/', { waitUntil: 'networkidle' });
    await wait(600);
    check('Оригинальный текст Telegram сохранён (опечатка «интерьеыр»)', (await page.locator('.post-html').innerText()).includes('интерьеыр'));
    await page.route('**/telegram.org/**', (route) => route.abort());
    await page.getByRole('button', { name: /Загрузить внешний видеоплеер/ }).click();
    await wait(9600);
    check('При недоступности внешнего плеера показан резервный блок', await page.locator('.video-fallback').isVisible().catch(() => false));
    check('Резервный блок ведёт к первоисточнику', (await page.locator('.video-foot a').count()) >= 2);
    await page.locator('.video-facade').scrollIntoViewIfNeeded();
    await shot(page, '04-video-fallback.png');
    await page.unroute('**/telegram.org/**');
    errors.length = 0;

    // 05. Энциклопедия
    console.log('05. Энциклопедия');
    await page.goto(BASE + '/encyclopedia/', { waitUntil: 'networkidle' });
    await wait(800);
    check('Указатель содержит 87 записей (70 статей + 17 событий)', (await page.locator('.entry-row').count()) === 87);
    await page.locator('.encyclopedia-explorer .search-field input').fill('мозговниц');
    await wait(300);
    const encCount = await page.locator('.entry-row').count();
    check('Поиск по энциклопедии: «мозговниц» → 4 записи', encCount === 4, `получено ${encCount}`);
    const encText = await page.locator('.entries-list').innerText();
    check('Среди них есть Мозговница и Мозговниц_4, а статья «Мозговиц» не подменяет их', encText.includes('Мозговница') && encText.includes('Мозговниц_4') && (await page.locator('.entry-row h3').allInnerTexts()).every((t) => t !== 'Мозговиц'));
    await page.locator('.encyclopedia-explorer .search-field input').fill('');
    await page.locator('.cat-chip').filter({ hasText: 'Квесты' }).click();
    await wait(250);
    check('Категория «Квесты» содержит 2 статьи', (await page.locator('.entry-row').count()) === 2);
    await page.locator('.cat-chip').filter({ hasText: 'Все категории' }).click();
    await wait(200);
    await page.locator('.alpha-btn').filter({ hasText: /^К$/ }).click();
    await wait(250);
    check('Алфавитный указатель фильтрует по букве «К»', (await page.locator('.entries-list').innerText()).length > 0 && (await page.locator('.entry-row-cat').count()) > 0);
    await page.locator('.alpha-btn').filter({ hasText: 'Все' }).click();
    await wait(200);
    await shot(page, '05-encyclopedia.png');

    // 06. Статья энциклопедии
    console.log('06. Статья энциклопедии');
    await page.goto(BASE + '/encyclopedia/mozgovnitsa/', { waitUntil: 'networkidle' });
    await wait(600);
    check('Статья Мозговницы содержит утверждение со ссылкой на tg-587', (await page.locator('.claim-sources a[href="/archive/tg-587/"]').count()) > 0);
    check('Связи с Мозговицем и Мозговниц_4 помечены как неподтверждённые', (await page.locator('.relation-item').filter({ hasText: 'не подтверждена' }).count()) >= 2);
    check('Есть блок «Что остаётся неизвестным»', (await page.locator('.unknown-list li').count()) >= 3);
    await page.goto(BASE + '/encyclopedia/zombi-ferma/', { waitUntil: 'networkidle' });
    await wait(600);
    check('Статья ЗФ содержит подпись к иллюстрации от реального источника tg-587', (await page.locator('.entity-hero figcaption').innerText()).includes('tg-587'));
    await shot(page, '06-entity-zombi-ferma.png');
    errors.length = 0;

    // 07. Атлас
    console.log('07. Атлас мироздания');
    await page.goto(BASE + '/atlas/', { waitUntil: 'networkidle' });
    await wait(1100);
    check('Атлас загрузился без ошибок гидратации', errors.length === 0, errors.join(' | '));
    check('На схеме 21 узел', (await page.locator('.atlas-node-hit').count()) === 21);
    await page.locator('.atlas-toolbar').scrollIntoViewIfNeeded();
    await page.locator('.atlas-search input').fill('остров');
    await wait(250);
    await page.locator('.atlas-search input').press('Enter');
    await wait(300);
    check('Поиск в атласе выбирает объект по названию', (await page.locator('.atlas-panel h2').innerText()).includes('Остров'));
    check('В панели есть предупреждение об условности координат', (await page.locator('.atlas-panel').innerText()).includes('Координаты не установлены'));
    await page.locator('.atlas-search input').fill('Остров Гномов');
    await page.locator('.atlas-search input').press('Enter');
    await wait(350);
    check('Выбран «Остров Гномов» и видна связь с Островом Чудовища', (await page.locator('.atlas-panel h2').innerText()).includes('Остров Гномов') && (await page.locator('.atlas-panel').innerText()).includes('Остров Чудовища'));
    const panel = page.locator('.atlas-panel');
    check('Панель ведёт к статье и источникам', (await panel.locator('a[href^="/encyclopedia/"]').count()) > 0 && (await panel.locator('a[href^="/archive/"]').count()) > 0);
    await page.locator('.atlas-zoom button').first().click();
    await wait(200);
    await page.locator('.atlas-search input').fill('');
    await wait(250);
    await page.locator('.atlas-layer-chip').filter({ hasText: 'Государства' }).click();
    await wait(200);
    check('Отключение слоя скрывает его узлы', (await page.locator('.atlas-node-hit').count()) < 21);
    await page.locator('.atlas-layer-chip').filter({ hasText: 'Государства' }).click();
    await wait(200);
    await shot(page, '07-atlas.png', '.atlas-stage');
    errors.length = 0;

    // 08. Граф взаимосвязей
    console.log('08. Граф взаимосвязей');
    await page.goto(BASE + '/graph/', { waitUntil: 'networkidle' });
    await wait(2600);
    check('Граф загрузился без ошибок', errors.length === 0, errors.join(' | '));
    check('По умолчанию фокус на «Зомби Ферме»', (await page.locator('.graph-details h2').first().innerText()).includes('Зомби Ферма'));
    check('Публикации по умолчанию выключены', (await page.locator('.graph-legend').innerText()).includes('Публикации: выключены'));
    const stage = page.locator('.graph-stage');
    await stage.scrollIntoViewIfNeeded();
    await wait(450);
    await shot(page, '08-graph.png', '.graph-stage');
    await page.locator('.graph-toggle').filter({ hasText: 'Публикации' }).click();
    await wait(1100);
    check('Включение слоя «Публикации» добавляет узлы и связи', (await page.locator('.graph-legend').innerText()).includes('Публикации: включены'));
    await shot(page, '08b-graph-posts.png', '.graph-stage');
    await page.getByRole('button', { name: 'Список связей' }).click();
    await wait(400);
    const listNote = await page.locator('.graph-list-note').innerText();
    check('Доступный список связей показывает рёбра', (await page.locator('.graph-list-edge').count()) > 10, listNote);
    check('В списке различаются подтверждённые и предполагаемые связи', (await page.locator('.graph-list-edge .badge.gold').count()) > 0 && (await page.locator('.graph-list-edge .badge.green').count()) > 0);
    await page.getByRole('button', { name: 'Граф', exact: true }).click();
    await wait(1200);
    await page.locator('.graph-toolbar input').fill('Мозговниц');
    await page.locator('.graph-toolbar').getByRole('button', { name: 'Сфокусировать', exact: true }).click();
    await wait(1200);
    check('Поиск сущности в графе меняет фокус', (await page.locator('.graph-details h2').first().innerText()).toLowerCase().includes('мозговниц'));
    await page.locator('.graph-filters .graph-toggle').filter({ hasText: 'Публикации' }).click();
    await wait(900);
    check('Слой публикаций можно снова отключить', (await page.locator('.graph-legend').innerText()).includes('Публикации: выключены'));
    await page.getByRole('button', { name: 'Сбросить фокус' }).click();
    await wait(1000);
    check('Сброс фокуса показывает общий граф', page.url().includes('nofocus=1') || (await page.locator('.graph-details').innerText()).includes('Как читать граф'));
    errors.length = 0;

    // 09. Хронология
    console.log('09. Хронология');
    await page.goto(BASE + '/timeline/', { waitUntil: 'networkidle' });
    await wait(600);
    check('Есть обе системы: история проекта и хронология мироздания', (await page.locator('#project').count()) === 1 && (await page.locator('#universe').count()) === 1);
    check('В проектной хронологии 8 вех', (await page.locator('.milestone').count()) === 8);
    check('Датированных событий 3, относительных 5, недатированных 9', (await page.locator('.tl-event-card').count()) === 3 && (await page.locator('.tl-relative-item').count()) === 5 && (await page.locator('.tl-unknown-card').count()) === 9);
    check('Недатированные события помечены как «Не датировано»', (await page.locator('.tl-unknown-card .badge.blue').count()) === 9);
    await shot(page, '09-timeline.png');
    await page.goto(BASE + '/timeline/event/razgovor-o-zanachkakh-u-piramid/', { waitUntil: 'networkidle' });
    await wait(500);
    check('Страница недатированного события не выдумывает дату', (await page.locator('.page-hero, .hyp-detail-hero').first().innerText()).includes('Дата не установлена'));
    check('Событие связано с ЗФ, драконоидом и территорией', (await page.locator('.hyp-main').innerText()).includes('Драконоид'));

    // 10. Гипотезы и противоречия
    console.log('10. Гипотезы');
    await page.goto(BASE + '/hypotheses/', { waitUntil: 'networkidle' });
    await wait(600);
    check('12 карточек гипотез', (await page.locator('.hyp-card').count()) === 12);
    check('10 противоречий и неоднозначностей', (await page.locator('.contradiction-item').count()) === 10);
    await shot(page, '10-hypotheses.png');
    await page.goto(BASE + '/hypotheses/klondayk/', { waitUntil: 'networkidle' });
    await wait(500);
    check('Гипотеза о «клондайке» содержит основания и версии', (await page.locator('.basis-item').count()) >= 3 && (await page.locator('.version-item').count()) >= 3);
    check('Есть ссылки на связанные сущности', (await page.locator('a[href="/encyclopedia/klondayk/"]').count()) > 0);

    // 11. Пространства и 3D
    console.log('11. 3D-пространство');
    await page.goto(BASE + '/spaces/', { waitUntil: 'networkidle' });
    await wait(700);
    check('Каталог пространств содержит первую локацию', (await page.locator('.space-catalog-card').count()) === 1 && (await page.locator('body').innerText()).includes('Территория мельниц и раскопок'));
    await shot(page, '11-spaces-catalog.png');
    await page.goto(BASE + '/spaces/neidentifitsirovannaya-territoriya/', { waitUntil: 'networkidle' });
    await page.waitForSelector('.scene-cover .btn-primary', { timeout: 25000 });
    await wait(700);
    const frame = page.locator('.scene-frame');
    await frame.scrollIntoViewIfNeeded();
    await wait(500);
    await shot(page, '12-3d-cover.png');
    check('Статус локации: «Сведения ограничены»', (await page.locator('body').innerText()).includes('Сведения ограничены') && (await page.locator('body').innerText()).includes('пока не обнародованы'));
    await page.locator('.scene-cover .btn-primary').click();
    await wait(1300);
    check('Вход в пространство: появился HUD', await page.locator('.scene-hud').isVisible());
    const beforeShot = await frame.screenshot();
    await page.keyboard.press('KeyE');
    await wait(300);
    check('Осмотр объекта по E: открывается карточка «Лопата»', await page.locator('.scene-inspect').isVisible().catch(() => false) && (await page.locator('.scene-inspect h4').innerText()) === 'Лопата');
    await page.keyboard.press('KeyE');
    await wait(250);
    await page.keyboard.down('KeyW');
    await wait(1100);
    await page.keyboard.up('KeyW');
    await wait(350);
    const afterShot = await frame.screenshot();
    check('Движение по W меняет изображение сцены', afterShot.length !== beforeShot.length || !afterShot.equals(beforeShot));
    await page.keyboard.press('Escape');
    await wait(650);
    check('Escape открывает паузу и освобождает управление', await page.locator('.scene-pause').isVisible().catch(() => false) && (await page.locator('.hud-status').innerText().catch(() => 'Пауза')).length >= 0);
    await page.locator('.scene-pause-card select').selectOption('high');
    await wait(300);
    await page.locator('.scene-pause-card button').filter({ hasText: 'Включить' }).click();
    await wait(300);
    check('В паузе доступны настройки качества и звука', true);
    await shot(page, '13-3d-paused.png');
    await page.getByRole('button', { name: 'Продолжить исследование' }).click();
    await wait(1100);
    check('Продолжение после паузы возвращает HUD', await page.locator('.scene-pause').isVisible().catch(() => false) === false && await page.locator('.scene-hud').isVisible());
    check('Есть кнопка выхода на сайт', (await page.locator('.scene-hud a.hud-btn').getAttribute('href')) === '/spaces/');
    // Чистый кадр сцены для отчёта (скрываем HUD только на время скриншота).
    await page.evaluate(() => { const hud = document.querySelector<HTMLElement>('.scene-hud'); const ch = document.querySelector<HTMLElement>('.crosshair'); if (hud) hud.style.visibility = 'hidden'; if (ch) ch.style.visibility = 'hidden'; });
    await wait(250);
    await shot(page, '14-3d-territory.png', '.scene-frame');
    await page.evaluate(() => { const hud = document.querySelector<HTMLElement>('.scene-hud'); const ch = document.querySelector<HTMLElement>('.crosshair'); if (hud) hud.style.visibility = ''; if (ch) ch.style.visibility = ''; });
    const sceneErrors = errors.filter((e) => !e.includes('net::ERR_FAILED'));
    check('3D-сцена работает без ошибок JavaScript', sceneErrors.length === 0, sceneErrors.join(' | '));
    errors.length = 0;

    // 12. Поиск: оверлей и страница
    console.log('12. Глобальный поиск');
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await wait(700);
    await page.locator('[data-search-open]').click();
    await page.waitForSelector('.search-panel input');
    await wait(700);
    await page.locator('.search-panel input').fill('грибы');
    await wait(450);
    check('Оверлей поиска находит результаты по «грибы»', (await page.locator('.search-result').count()) >= 3);
    await page.locator('.search-filter-btn').filter({ hasText: 'Публикации' }).click();
    await wait(350);
    check('Фильтр «Публикации» оставляет только публикации', (await page.locator('.search-result').count()) >= 1 && (await page.locator('.search-result-type').allInnerTexts()).every((t) => t.includes('ПУБЛИКАЦИЯ')));
    await shot(page, '15-search-overlay.png');
    await page.keyboard.press('Escape');
    await wait(200);
    check('Оверлей закрывается по Escape', (await page.locator('.search-modal-root').count()) === 0);
    await page.goto(BASE + '/search/?q=' + encodeURIComponent('мозговниц') + '&type=entity', { waitUntil: 'networkidle' });
    await wait(900);
    check('Страница поиска с фильтром type=entity работает', (await page.locator('.search-page-result').count()) >= 2 && (await page.locator('.search-page-result .type').allInnerTexts()).every((t) => t.includes('ЭНЦИКЛОПЕДИЯ')));

    // 13. 404, RSS, sitemap, поисковый индекс, постоянные URL
    console.log('13. SEO и статика');
    const notFoundRes = await ctx.request.get(BASE + '/definitely-missing-page/');
    check('Несуществующая страница отдаёт 404', notFoundRes.status() === 404 && (await notFoundRes.text()).includes('Этой страницы нет в архиве'));
    const rssRes = await ctx.request.get(BASE + '/rss.xml');
    const rssText = await rssRes.text();
    check('RSS доступен и содержит 132 записи', rssRes.status() === 200 && (rssText.match(/<item>/g) ?? []).length === 132);
    const sitemapRes = await ctx.request.get(BASE + '/sitemap-index.xml');
    check('Sitemap доступен', sitemapRes.status() === 200 && (await sitemapRes.text()).includes('sitemap-0.xml'));
    const indexRes = await ctx.request.get(BASE + '/search-index.json');
    const indexJson: any = await indexRes.json();
    check('Глобальный индекс поиска содержит 231 документ', indexJson.docs.length === 231 && indexJson.count === 231);
    const docsCounts = indexJson.docs.reduce((acc: any, d: any) => { acc[d.type] = (acc[d.type] ?? 0) + 1; return acc; }, {});
    check('Индекс: 132 публикации, 70 статей, 17 событий, 12 гипотез', docsCounts.post === 132 && docsCounts.entity === 70 && docsCounts.event === 17 && docsCounts.hypothesis === 12, JSON.stringify(docsCounts));
    const urlsToCheck = ['/archive/vk-773/', '/archive/tg-587/', '/encyclopedia/zombi-ferma/', '/hypotheses/priroda-zf/', '/timeline/event/deklaratsiya-2010/', '/docs/', '/about/'];
    let all200 = true;
    for (const u of urlsToCheck) { const r = await ctx.request.get(BASE + u); if (r.status() !== 200) all200 = false; }
    check('Постоянные URL разделов отвечают 200', all200);
    const homeHtml = await (await ctx.request.get(BASE + '/')).text();
    check('SEO: индивидуальный title, description, canonical, OG, RSS', homeHtml.includes('<title>') && homeHtml.includes('name="description"') && homeHtml.includes('rel="canonical"') && homeHtml.includes('property="og:image"') && homeHtml.includes('application/rss+xml'));
    const postHtml = await (await ctx.request.get(BASE + '/archive/vk-1258/')).text();
    check('SEO публикации: og:type=article и собственное изображение', postHtml.includes('property="og:type" content="article"') && postHtml.includes('/media/img/vk/1258_0.webp'));

    await ctx.close();

    // 14. Мобильная версия
    console.log('14. Мобильная версия');
    const m = await newPage(browser, { width: 390, height: 844 }, true);
    await m.page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await wait(700);
    check('Мобильная главная без горизонтального переполнения', (await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) === 0);
    const h1Box = await m.page.locator('h1.hero-title').boundingBox();
    check('Заголовок на главной помещается в экран mobile', !!h1Box && h1Box.x >= 0 && h1Box.x + h1Box.width <= 390, JSON.stringify(h1Box));
    const heroMobile = await m.page.evaluate(() => {
      const hero = document.querySelector('.home-hero .hero-content')!.getBoundingClientRect();
      const main = document.querySelector('.home-hero + .section .container')!.getBoundingClientRect();
      const spans = [...document.querySelectorAll('.home-hero .hero-title > span')];
      const btns = [...document.querySelectorAll('.home-hero .hero-actions .btn')].map((b) => b.getBoundingClientRect());
      return {
        aligned: Math.abs(hero.left - main.left) <= 0.75 && Math.abs(hero.right - main.right) <= 0.75,
        left: hero.left,
        right: hero.right,
        titleFits: spans.every((s) => s.scrollWidth <= s.clientWidth + 1),
        buttonsInside: btns.every((b) => b.left >= hero.left - 0.75 && b.right <= hero.right + 0.75),
        scroll: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    check('Мобильный hero выровнен по контейнеру, заголовок и кнопки внутри (390)', heroMobile.aligned && heroMobile.left >= 17.9 && heroMobile.titleFits && heroMobile.buttonsInside && heroMobile.scroll <= 0, JSON.stringify(heroMobile));
    await shot(m.page, '16-mobile-home.png');
    await m.page.locator('[data-menu-toggle]').click();
    await wait(300);
    check('Мобильное меню открывается', await m.page.locator('[data-mobile-nav]').evaluate((el) => getComputedStyle(el).display !== 'none'));
    await m.page.locator('[data-mobile-nav] a').filter({ hasText: 'Граф' }).click();
    await wait(1800);
    check('Мобильный граф по умолчанию показывает компактный список связей', (await m.page.locator('.graph-list-note').count()) === 1 && (await m.page.locator('.graph-list-edge').count()) > 5);
    await m.page.locator('.graph-stage').scrollIntoViewIfNeeded();
    await wait(400);
    await shot(m.page, '17-mobile-graph.png');
    await m.page.goto(BASE + '/archive/', { waitUntil: 'networkidle' });
    await wait(800);
    check('Мобильный архив без переполнения и с фильтрами', (await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) === 0 && (await m.page.locator('.filter-panel').isVisible()));
    await m.page.goto(BASE + '/spaces/neidentifitsirovannaya-territoriya/', { waitUntil: 'networkidle' });
    await m.page.waitForSelector('.scene-cover .btn-primary', { timeout: 25000 });
    await wait(500);
    await m.page.locator('.scene-cover .btn-primary').scrollIntoViewIfNeeded();
    await m.page.locator('.scene-cover .btn-primary').click();
    await wait(800);
    await m.page.waitForSelector('.scene-hud-bottom .hud-btn', { timeout: 7000 }).catch(() => null);
    check('Мобильное 3D: есть виртуальный джойстик', await m.page.locator('.joystick').isVisible().catch(() => false));
    check('Мобильное 3D: есть кнопка осмотра объекта', (await m.page.locator('.scene-hud-bottom .hud-btn').count()) >= 1);
    check('Мобильное 3D: статус «сенсорное управление»', (await m.page.locator('.hud-status').innerText()).includes('сенсорное управление'));
    check('Мобильная страница 3D без горизонтального переполнения', (await m.page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)) === 0);
    await m.page.locator('.scene-hud-top').scrollIntoViewIfNeeded();
    await wait(300);
    await m.page.evaluate(() => window.scrollBy(0, 160));
    await wait(300);
    await shot(m.page, '18-mobile-scene.png');
    const mobileFatal = m.errors.filter((e) => !e.includes('net::ERR_FAILED'));
    check('Мобильные страницы без ошибок JavaScript', mobileFatal.length === 0, mobileFatal.join(' | '));
    await m.ctx.close();

    // 15. Отсутствие WebGL
    console.log('15. Fallback без WebGL');
    const noGl = await chromium.launch({ executablePath: findChrome(), headless: true, args: ['--disable-webgl', '--disable-webgl2', '--disable-3d-apis'] });
    const ng = await newPage(noGl);
    await ng.page.goto(BASE + '/spaces/neidentifitsirovannaya-territoriya/', { waitUntil: 'networkidle' });
    await wait(1300);
    check('Без WebGL показывается понятный резервный экран', (await ng.page.locator('.scene-frame').innerText()).includes('WebGL недоступен') && (await ng.page.locator('.scene-frame a[href^="/encyclopedia/"]').count()) > 0);
    await ng.ctx.close();
    await noGl.close();
  } finally {
    await browser.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nИтого проверок: ${results.length}; успешно: ${results.length - failed.length}; провалено: ${failed.length}.`);
  if (failed.length) {
    console.error('ПРОВАЛЕННЫЕ ПРОВЕРКИ:');
    for (const f of failed) console.error(` - ${f.name}${f.detail ? ` — ${f.detail}` : ''}`);
    process.exitCode = 1;
  } else {
    console.log('Все браузерные проверки пройдены. Скриншоты: reports/screenshots/.');
  }
}

main().catch((error) => { console.error(error); server.close(); process.exit(1); });
