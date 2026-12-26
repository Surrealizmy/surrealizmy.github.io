#!/usr/bin/env tsx
/**
 * Браузерная регрессионная проверка hero-секции главной страницы (v0.1.1).
 * Проверяет на 8 разрешениях: 2560, 1920, 1440, 1280, 1024, 768, 390 и 320 px:
 *  - левая и правая границы hero-контента совпадают с основным .container сайта;
 *  - контент центрирован и имеет боковые отступы;
 *  - заголовок и его строки не выходят за пределы контейнера и не обрезаются;
 *  - кнопки и блок статистики находятся внутри контейнера, текст не переполняет элементы;
 *  - фон (мельницы, пирамиды, виньетка) остаётся полноэкранным;
 *  - нет горизонтальной прокрутки.
 *
 * После сборки: npm run test:hero
 * Скриншоты «после» сохраняются в reports/hero-fix/after-<width>.png.
 */
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import type { Browser, Page } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'reports', 'hero-fix');
const PORT = Number(process.env.HERO_E2E_PORT || 4398);
const BASE = `http://127.0.0.1:${PORT}`;

const SIZES: { width: number; height: number }[] = [
  { width: 2560, height: 1440 },
  { width: 1920, height: 1080 },
  { width: 1440, height: 1000 },
  { width: 1280, height: 900 },
  { width: 1024, height: 900 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 320, height: 720 },
];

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

interface Measurements {
  viewport: { width: number; height: number };
  overflow: { doc: number; body: number };
  hero: { left: number; right: number; width: number };
  main: { left: number; right: number; width: number };
  homeHero: { left: number; right: number; width: number; top: number; height: number };
  art: { left: number; right: number; width: number; top: number; height: number };
  vignette: { left: number; right: number; width: number; top: number; height: number };
  titleFont: string;
  titleLines: { text: string; scrollWidth: number; clientWidth: number; textLeft: number; textRight: number }[];
  contentBlocks: { selector: string; left: number; right: number }[];
  buttons: { text: string; left: number; right: number; scrollWidth: number; clientWidth: number; textLeft: number; textRight: number; textTop: number; textBottom: number; top: number; bottom: number }[];
  stats: { left: number; right: number; top: number; bottom: number; items: { left: number; right: number; top: number; bottom: number }[]; texts: { cls: string; text: string; scrollWidth: number; clientWidth: number }[] };
}

async function measure(page: Page): Promise<Measurements> {
  return page.evaluate(() => {
    const q = (sel: string) => document.querySelector(sel) as HTMLElement;
    const r = (sel: string) => { const b = q(sel).getBoundingClientRect(); return { left: b.left, right: b.right, width: b.width, top: b.top, bottom: b.bottom, height: b.height }; };
    const textRect = (el: Element) => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const b = range.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    };
    const hero = r('.home-hero .hero-content');
    const main = r('.home-hero + .section .container');
    const homeHero = r('.home-hero');
    const art = r('.home-hero .hero-art');
    const vignette = r('.home-hero .hero-vignette');
    const title = q('.home-hero .hero-title');
    const titleLines = [...title.querySelectorAll(':scope > span')].map((span) => {
      const tr = textRect(span);
      return { text: span.textContent ?? '', scrollWidth: span.scrollWidth, clientWidth: span.clientWidth, textLeft: tr.left, textRight: tr.right };
    });
    const contentSelectors = ['.home-hero .hero-eyebrow', '.home-hero .hero-subtitle', '.home-hero .hero-motto', '.home-hero .hero-intro', '.home-hero .hero-actions'];
    const contentBlocks = contentSelectors.map((selector) => { const b = r(selector); return { selector, left: b.left, right: b.right }; });
    const buttons = [...document.querySelectorAll('.home-hero .hero-actions .btn')].map((btn) => {
      const b = btn.getBoundingClientRect(); const tr = textRect(btn);
      return { text: btn.textContent?.trim() ?? '', left: b.left, right: b.right, top: b.top, bottom: b.bottom, scrollWidth: btn.scrollWidth, clientWidth: btn.clientWidth, textLeft: tr.left, textRight: tr.right, textTop: tr.top, textBottom: tr.bottom };
    });
    const statsEl = q('.home-hero .hero-stats');
    const sb = statsEl.getBoundingClientRect();
    const items = [...statsEl.querySelectorAll('.hero-stat')].map((el) => { const b = el.getBoundingClientRect(); return { left: b.left, right: b.right, top: b.top, bottom: b.bottom }; });
    const texts = [...statsEl.querySelectorAll('.hero-stat-value, .hero-stat-label')].map((el) => ({ cls: el.className, text: el.textContent?.trim() ?? '', scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      overflow: { doc: document.documentElement.scrollWidth - window.innerWidth, body: document.body.scrollWidth - window.innerWidth },
      hero: { left: hero.left, right: hero.right, width: hero.width },
      main: { left: main.left, right: main.right, width: main.width },
      homeHero: { left: homeHero.left, right: homeHero.right, width: homeHero.width, top: homeHero.top, height: homeHero.height },
      art: { left: art.left, right: art.right, width: art.width, top: art.top, height: art.height },
      vignette: { left: vignette.left, right: vignette.right, width: vignette.width, top: vignette.top, height: vignette.height },
      titleFont: getComputedStyle(title).fontSize,
      titleLines,
      contentBlocks,
      buttons,
      stats: { left: sb.left, right: sb.right, top: sb.top, bottom: sb.bottom, items, texts },
    };
  });
}

const failures: string[] = [];
let totalChecks = 0;
function check(width: number, name: string, cond: boolean, detail = '') {
  totalChecks++;
  if (!cond) failures.push(`[${width}px] ${name}${detail ? ` — ${detail}` : ''}`);
}

async function main() {
  await new Promise<void>((resolve) => server.listen(PORT, '127.0.0.1', resolve));
  const browser: Browser = await chromium.launch({ executablePath: findChrome(), headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  try {
    for (const size of SIZES) {
      const ctx = await browser.newContext({ viewport: size, deviceScaleFactor: 1, locale: 'ru-RU' });
      const page = await ctx.newPage();
      // tsx/esbuild добавляет хелпер __name в именованные функции внутри evaluate; определяем его в странице.
      await page.addInitScript('window.__name = window.__name || ((fn) => fn);');
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await page.goto(BASE + '/', { waitUntil: 'networkidle' });
      await page.evaluate(() => document.fonts?.ready);
      await page.waitForTimeout(300);
      const m = await measure(page);
      const w = size.width;
      const near = (a: number, b: number, tol = 0.75) => Math.abs(a - b) <= tol;

      // 1. Выравнивание по основному контейнеру и симметричные боковые отступы.
      check(w, 'hero выровнен по левой границе основного контейнера', near(m.hero.left, m.main.left), `hero=${m.hero.left.toFixed(2)}, main=${m.main.left.toFixed(2)}`);
      check(w, 'hero выровнен по правой границе основного контейнера', near(m.hero.right, m.main.right), `hero=${m.hero.right.toFixed(2)}, main=${m.main.right.toFixed(2)}`);
      check(w, 'боковые отступы hero симметричны и не меньше 18px', m.hero.left >= 17.9 && near(m.hero.left, w - m.hero.right, 1), `left=${m.hero.left.toFixed(2)}, rightGap=${(w - m.hero.right).toFixed(2)}`);
      check(w, 'ширина hero-контента не превышает 1260px', m.hero.width <= 1260.5, `width=${m.hero.width.toFixed(2)}`);

      // 2. Нет горизонтальной прокрутки.
      check(w, 'нет горизонтальной прокрутки', m.overflow.doc <= 0 && m.overflow.body <= 0, JSON.stringify(m.overflow));

      // 3. Полноэкранный фон и виньетка сохранены.
      check(w, 'фон hero остаётся полноэкранным', near(m.homeHero.left, 0) && near(m.homeHero.width, w) && near(m.art.left, 0) && near(m.art.width, w) && near(m.art.height, m.homeHero.height, 1), JSON.stringify({ homeHero: m.homeHero, art: m.art }));
      check(w, 'виньетка покрывает всю hero-секцию', near(m.vignette.left, 0) && near(m.vignette.width, w) && near(m.vignette.height, m.homeHero.height, 1));

      // 4. Заголовок не обрезан и не выходит за контейнер.
      for (const [i, line] of m.titleLines.entries()) {
        check(w, `строка заголовка ${i + 1} («${line.text}») помещается в контейнер`, line.textLeft >= m.hero.left - 1.5 && line.textRight <= m.hero.right + 1.5, `text=[${line.textLeft.toFixed(1)}, ${line.textRight.toFixed(1)}], container=[${m.hero.left.toFixed(1)}, ${m.hero.right.toFixed(1)}]`);
        check(w, `строка заголовка ${i + 1} не переполняет свой блок`, line.scrollWidth <= line.clientWidth + 1, `scroll=${line.scrollWidth}, client=${line.clientWidth}`);
      }

      // 5. Блоки контента внутри контейнера.
      for (const b of m.contentBlocks) {
        check(w, `${b.selector.replace('.home-hero ', '')} внутри контейнера`, b.left >= m.hero.left - 0.75 && b.right <= m.hero.right + 0.75, `[${b.left.toFixed(1)}, ${b.right.toFixed(1)}]`);
      }

      // 6. Кнопки: внутри контейнера, текст не переполняет кнопку.
      check(w, 'в hero две кнопки', m.buttons.length === 2, `найдено ${m.buttons.length}`);
      for (const b of m.buttons) {
        check(w, `кнопка «${b.text}» внутри контейнера`, b.left >= m.hero.left - 0.75 && b.right <= m.hero.right + 0.75, `[${b.left.toFixed(1)}, ${b.right.toFixed(1)}]`);
        check(w, `текст кнопки «${b.text}» не переполняет кнопку`, b.scrollWidth <= b.clientWidth + 1 && b.textLeft >= b.left - 0.75 && b.textRight <= b.right + 0.75);
        check(w, `текст кнопки «${b.text}» не обрезан по вертикали`, b.textTop >= b.top - 0.75 && b.textBottom <= b.bottom + 0.75, `text=[${b.textTop.toFixed(1)}, ${b.textBottom.toFixed(1)}], box=[${b.top.toFixed(1)}, ${b.bottom.toFixed(1)}]`);
      }
      const noOverlap = m.buttons.length === 2 && (
        m.buttons[0].right <= m.buttons[1].left + 0.75 || m.buttons[1].right <= m.buttons[0].left + 0.75 ||
        m.buttons[0].bottom <= m.buttons[1].top + 0.75 || m.buttons[1].bottom <= m.buttons[0].top + 0.75
      );
      check(w, 'кнопки не перекрывают друг друга', noOverlap);

      // 7. Статистика: внутри контейнера, колонки и тексты не переполняются.
      check(w, 'блок статистики внутри контейнера', m.stats.left >= m.hero.left - 0.75 && m.stats.right <= m.hero.right + 0.75, `[${m.stats.left.toFixed(1)}, ${m.stats.right.toFixed(1)}]`);
      check(w, 'в статистике четыре показателя', m.stats.items.length === 4);
      for (const [i, it] of m.stats.items.entries()) {
        check(w, `показатель ${i + 1} внутри блока статистики`, it.left >= m.stats.left - 0.75 && it.right <= m.stats.right + 0.75, `[${it.left.toFixed(1)}, ${it.right.toFixed(1)}]`);
      }
      for (const t of m.stats.texts) {
        check(w, `текст статистики «${t.text}» не переполняет колонку`, t.scrollWidth <= t.clientWidth + 1, `scroll=${t.scrollWidth}, client=${t.clientWidth}`);
      }

      // 8. Нет ошибок JS.
      check(w, 'нет ошибок JavaScript на главной', errors.length === 0, errors.join(' | '));

      await page.screenshot({ path: path.join(SHOTS, `after-${w}.png`) });
      console.log(`${w}×${size.height}: hero.x=${m.hero.left.toFixed(1)} main.x=${m.main.left.toFixed(1)} width=${m.hero.width.toFixed(1)} title=${m.titleFont} buttons=${m.buttons.length} — OK`);
      await ctx.close();
    }
  } finally {
    await browser.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  if (failures.length) {
    console.error(`\nПРОВАЛЕНО проверок: ${failures.length} из ${totalChecks}`);
    for (const f of failures) console.error(' - ' + f);
    process.exitCode = 1;
  } else {
    console.log(`\nOK: все ${totalChecks} проверок hero-секции пройдены на 8 разрешениях. Скриншоты: reports/hero-fix/after-<width>.png.`);
  }
}

main().catch((error) => { console.error(error); server.close(); process.exit(1); });
