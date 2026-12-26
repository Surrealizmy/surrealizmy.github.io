/**
 * Абзацное форматирование публикаций архива на уровне представления.
 *
 * Оригинальные text/html в src/data/archive/zombie-farm.json не изменяются.
 * Редакционный слой src/data/editorial/post-formatting.json хранит абзацы —
 * дословные фрагменты оригинала. Валидатор и тесты проверяют, что после
 * нормализации пробельных символов текст до и после форматирования совпадает.
 */

import type { Post } from './types';

/** Нормализация пробельных символов для проверки неизменности текста. */
export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0',
};

/** Декодирует HTML-сущности в один символ (для подсчёта значимых символов). */
function decodeEntity(entity: string): string {
  const body = entity.slice(1, -1);
  if (body.startsWith('#x') || body.startsWith('#X')) {
    const code = Number.parseInt(body.slice(2), 16);
    return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
  }
  if (body.startsWith('#')) {
    const code = Number.parseInt(body.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : entity;
  }
  return NAMED_ENTITIES[body.toLowerCase()] ?? entity;
}

export interface RawToken {
  raw: string;
  char: string;
}

/**
 * Разбивает текстовый фрагмент HTML на символы: HTML-сущность считается
 * одним символом, обычный символ — самим собой. Исходные байты не теряются.
 */
export function rawTextTokens(text: string): RawToken[] {
  const tokens: RawToken[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === '&') {
      const m = /^&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/.exec(text.slice(i));
      if (m) {
        tokens.push({ raw: m[0], char: decodeEntity(m[0]) });
        i += m[0].length;
        continue;
      }
    }
    tokens.push({ raw: text[i], char: text[i] });
    i++;
  }
  return tokens;
}

export function countNonWhitespace(text: string): number {
  let n = 0;
  for (const token of rawTextTokens(text)) {
    if (token.char.trim() !== '') n++;
  }
  return n;
}

/** Простой текст из HTML без тегов (для проверок и отладки). */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g, (ent) => decodeEntity(ent));
}

const VOID_TAGS = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr']);
const INLINE_REOPEN_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 's', 'a', 'code', 'span']);

function isBrTag(tag: string): boolean {
  return /^<br\s*\/?>$/i.test(tag.trim());
}

function tagInfo(tag: string): { name: string; closing: boolean; selfClosing: boolean } | null {
  const m = /^<\s*(\/?)\s*([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*?(\/?)\s*>$/.exec(tag.trim());
  if (!m) return null;
  const name = m[2].toLowerCase();
  return { name, closing: m[1] === '/', selfClosing: m[3] === '/' || VOID_TAGS.has(name) };
}

/**
 * Собирает HTML абзацев, используя границы из редакционного слоя.
 *
 * Границы абзацев определяются по количеству значимых (не пробельных)
 * символов в paragraphs; это устойчиво к различиям пробелов между plain text
 * и HTML экспорта. Теги <br> исходного HTML удаляются: все авторские
 * переносы уже учтены как границы абзацев в редакционном слое.
 */
export function buildFormattedHtml(originalHtml: string, paragraphs: string[]): string {
  if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
    throw new Error('Нет абзацев для форматирования');
  }
  const starts: number[] = [];
  let acc = 0;
  for (const paragraph of paragraphs) {
    starts.push(acc);
    acc += countNonWhitespace(paragraph);
  }
  const total = acc;

  const out: string[] = [];
  let paragraphIndex = 0;
  let nonWsSeen = 0;
  let current = '';
  let currentHasContent = false;
  const openStack: { name: string; raw: string }[] = [];

  const reopenPrefix = () => openStack.filter((t) => INLINE_REOPEN_TAGS.has(t.name)).map((t) => t.raw).join('');
  const closeSuffix = () => openStack.filter((t) => INLINE_REOPEN_TAGS.has(t.name)).map((t) => `</${t.name}>`).reverse().join('');

  function flush() {
    const inner = current.trim();
    if (inner && currentHasContent) {
      const trimmed = inner;
      if (/^<blockquote\b[^>]*>[\s\S]*<\/blockquote>$/i.test(trimmed)) {
        out.push(trimmed);
      } else {
        out.push(`<p>${trimmed}</p>`);
      }
    }
    current = reopenPrefix();
    currentHasContent = false;
  }

  function startNextParagraph() {
    flush();
    paragraphIndex++;
  }

  function appendTag(tag: string) {
    current += tag;
    if (isBrTag(tag)) return;
    const info = tagInfo(tag);
    if (!info) return;
    if (info.closing) {
      for (let i = openStack.length - 1; i >= 0; i--) {
        if (openStack[i].name === info.name) {
          openStack.splice(i, 1);
          break;
        }
      }
    } else if (!info.selfClosing) {
      openStack.push({ name: info.name, raw: tag });
    }
  }

  function appendTextSegment(segment: string) {
    for (const token of rawTextTokens(segment)) {
      const isBlank = token.char.trim() === '';
      if (!isBlank && paragraphIndex + 1 < starts.length && nonWsSeen >= starts[paragraphIndex + 1]) {
        startNextParagraph();
      }
      current += token.raw;
      if (!isBlank) {
        nonWsSeen++;
        currentHasContent = true;
      }
    }
  }

  // Разбираем HTML на теги и текстовые фрагменты, сохраняя исходные байты.
  const html = originalHtml;
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      appendTextSegment(html.slice(i));
      break;
    }
    if (lt > i) appendTextSegment(html.slice(i, lt));
    const gt = html.indexOf('>', lt + 1);
    if (gt === -1) {
      appendTextSegment(html.slice(lt));
      break;
    }
    const tag = html.slice(lt, gt + 1);
    if (isBrTag(tag)) {
      // <br> в исходном HTML соответствует границе абзаца; саму границу
      // применяем по non-ws смещению перед следующим значимым символом.
      // Если следующий значимый символ так и не встретится (пустой хвост),
      // завершаем абзац здесь.
      if (paragraphIndex + 1 < starts.length && nonWsSeen === starts[paragraphIndex + 1]) {
        startNextParagraph();
      } else if (nonWsSeen === total || paragraphIndex + 1 >= starts.length) {
        flush();
      }
    } else {
      const info = tagInfo(tag);
      // Открывающий тег, оказавшийся прямо на границе абзацев (например, <s>poll</s>),
      // должен относиться к новому абзацу, а не к предыдущему.
      if (info && !info.closing && !info.selfClosing && currentHasContent
        && paragraphIndex + 1 < starts.length && nonWsSeen >= starts[paragraphIndex + 1]) {
        startNextParagraph();
      }
      appendTag(tag);
    }
    i = gt + 1;
  }

  // Завершаем последний абзац; если границы ещё не все достигнуты — ошибка.
  const inner = current.trim();
  if (inner && currentHasContent) out.push(/^<blockquote\b[^>]*>[\s\S]*<\/blockquote>$/i.test(inner) ? inner : `<p>${inner}</p>`);

  if (out.length !== paragraphs.length) {
    throw new Error(`Не удалось собрать абзацы: получено ${out.length}, ожидалось ${paragraphs.length} (значимых символов ${nonWsSeen}/${total})`);
  }
  return out.join('\n');
}

/** Безопасное представление редакторской версии (не оригинала). */
export function renderEditorialText(text: string): string {
  const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return text
    .replace(/\r\n/g, '\n')
    .split(/\n\s*\n+/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escape(p).replace(/\n/g, '<br>')}</p>`)
    .join('\n');
}

export interface FormattingValidationResult {
  errors: string[];
  normalizedEqual: boolean;
  authorBreaksPreserved: boolean;
  hashtagSeparated: boolean;
  newBreakCount: number;
}

/** Извлекает границы авторских абзацев из исходных text и html (в значимых символах). */
export function authorBoundaries(post: Pick<Post, 'source' | 'text' | 'html'>): number[] {
  const text = post.text;
  const textBounds = new Set<number>();
  if (text.trim() !== '') textBounds.add(0);
  const blankRe = /\n[ \t]*\n+/g;
  let m: RegExpExecArray | null;
  while ((m = blankRe.exec(text)) !== null) {
    let start = m.index + m[0].length;
    while (start < text.length && /\s/.test(text[start])) start++;
    if (start < text.length) textBounds.add(countNonWhitespace(text.slice(0, start)));
  }
  const html = post.html;
  const htmlBounds = new Set<number>();
  const parts = html.split(/(?:<br\s*\/?>\s*)+/i);
  let cum = 0;
  for (const part of parts) {
    const n = countNonWhitespace(htmlToPlainText(part));
    if (n > 0) {
      htmlBounds.add(cum);
      cum += n;
    }
  }
  const result = new Set<number>(htmlBounds);
  if (post.source !== 'tg') for (const b of textBounds) result.add(b);
  return [...result].sort((a, b) => a - b);
}

export function validateFormatting(post: Pick<Post, 'uid' | 'source' | 'text' | 'html'>, paragraphs: string[]): FormattingValidationResult {
  const errors: string[] = [];
  if (!Array.isArray(paragraphs) || paragraphs.length === 0) {
    return { errors: [`${post.uid}: нет абзацев`], normalizedEqual: false, authorBreaksPreserved: false, hashtagSeparated: false, newBreakCount: 0 };
  }
  for (const [i, p] of paragraphs.entries()) {
    if (typeof p !== 'string' || p.trim() === '') errors.push(`${post.uid}: пустой абзац ${i + 1}`);
  }
  const formatted = paragraphs.join('\n\n');
  const normalizedEqual = normalizeWhitespace(formatted) === normalizeWhitespace(post.text);
  if (!normalizedEqual) errors.push(`${post.uid}: текст после форматирования не совпадает с оригиналом после нормализации пробельных символов`);

  const author = authorBoundaries(post);
  const starts: number[] = [];
  let acc = 0;
  for (const p of paragraphs) {
    starts.push(acc);
    acc += countNonWhitespace(p);
  }
  const total = countNonWhitespace(post.text);
  if (acc !== total) errors.push(`${post.uid}: сумма значимых символов абзацев ${acc} ≠ ${total}`);

  const startSet = new Set(starts);
  const authorBreaksPreserved = author.every((b) => startSet.has(b));
  if (!authorBreaksPreserved) errors.push(`${post.uid}: потеряна авторская граница абзаца`);

  const hashtagIdx = paragraphs.findIndex((p) => /^\s*#Сюрреализм/i.test(p.trim()));
  const hashtagSeparated = hashtagIdx >= 0 && paragraphs[hashtagIdx].trim().split(/\n/).every((line) => !line.trim() || /^\s*#/i.test(line.trim()) || /^\s*$/.test(line.trim()));
  if (!hashtagSeparated) errors.push(`${post.uid}: строка с хэштегом рубрики не отделена в самостоятельный абзац`);

  const nonWsText = post.text.replace(/\s+/g, '');
  const nonWsPositions: number[] = [];
  for (let i = 0; i < post.text.length; i++) if (!/\s/.test(post.text[i])) nonWsPositions.push(i);
  let newBreakCount = 0;
  for (const b of starts.slice(1)) {
    if (author.includes(b)) continue;
    newBreakCount++;
    const prevText = paragraphs[starts.indexOf(b) - 1] ?? '';
    const prevChar = prevText.trimEnd().slice(-1);
    if (!/[.!?…»"”)]/.test(prevChar)) errors.push(`${post.uid}: новая граница абзаца не после завершённого предложения (позиция ${b})`);
    const charPos = nonWsPositions[b];
    const before = post.text.slice(0, charPos);
    if ((before.match(/\[/g)?.length ?? 0) > (before.match(/\]/g)?.length ?? 0)) {
      errors.push(`${post.uid}: граница абзаца внутри разметки ссылки/упоминания (позиция ${b})`);
    }
  }
  void nonWsText;
  return { errors, normalizedEqual, authorBreaksPreserved, hashtagSeparated, newBreakCount };
}
