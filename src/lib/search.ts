import type { SearchDoc, SearchType } from './types';

/** Нормализация для русскоязычного поиска: регистр, ё→е, пунктуация, пробелы. */
export function normalizeRu(value: string): string {
  return value
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[«»""„“”`]/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeQuery(query: string): string[] {
  const normalized = normalizeRu(query);
  if (!normalized) return [];
  return Array.from(new Set(normalized.split(' ').filter((t) => t.length > 0)));
}

export interface SearchOptions {
  types?: SearchType[] | null;
  limit?: number;
}

export interface SearchHit {
  doc: SearchDoc;
  score: number;
  snippet: string;
}

const TYPE_WEIGHT: Record<SearchType, number> = {
  entity: 8,
  event: 7,
  post: 6,
  hypothesis: 5,
};

/**
 * Варианты основы для русской морфологии: полное слово и форма без последней буквы.
 * «ёлки» → «ёлк» находит «ёлках», «грибы» → «гриб» находит «грибами»,
 * «мозговиц» → «мозгови» не путается с «мозговница».
 * Для коротких слов (≤3 букв) используются только точные вхождения.
 */
export function tokenVariants(token: string): string[] {
  const out = [token];
  if (token.length >= 4) out.push(token.slice(0, -1));
  return Array.from(new Set(out));
}

function fieldMatches(field: string, variants: string[]): boolean {
  return variants.some((v) => field.includes(v));
}

/** Собирает документ в единый нормализованный текст для поиска. */
export function buildHaystack(doc: SearchDoc): string {
  return normalizeRu(
    [doc.title, doc.aliases?.join(' ') ?? '', doc.subtitle ?? '', doc.category ?? '', doc.meta ?? '', doc.text].join(' '),
  );
}

/**
 * Поиск по документам: все токены запроса должны встречаться в документе
 * (AND). Русская морфология покрывается подстрочным совпадением основ:
 * «гриб» находит «грибы», «грибами», «грибная».
 */
export function searchDocs(docs: SearchDoc[], query: string, options: SearchOptions = {}): SearchHit[] {
  const tokens = tokenizeQuery(query);
  if (tokens.length === 0) return [];
  const types = options.types && options.types.length ? new Set(options.types) : null;
  const hits: SearchHit[] = [];

  for (const doc of docs) {
    if (types && !types.has(doc.type)) continue;
    const title = normalizeRu(doc.title);
    const aliases = normalizeRu(doc.aliases?.join(' ') ?? '');
    const subtitle = normalizeRu(doc.subtitle ?? '');
    const body = normalizeRu(doc.text);
    const haystack = `${title} ${aliases} ${subtitle} ${body} ${normalizeRu(doc.category ?? '')} ${normalizeRu(doc.meta ?? '')}`;
    let score = 0;
    let allMatched = true;
    for (const token of tokens) {
      const variants = tokenVariants(token);
      const exact = (field: string) => field.includes(token);
      const any = (field: string) => fieldMatches(field, variants);
      const meta = normalizeRu(doc.meta ?? '');
      const inTitle = any(title);
      const inAliases = any(aliases);
      const inSubtitle = any(subtitle);
      const inBody = any(body) || any(meta);
      if (!inTitle && !inAliases && !inSubtitle && !inBody) {
        allMatched = false;
        break;
      }
      score += inTitle ? (exact(title) ? 12 : 9) : 0;
      score += inAliases ? (exact(aliases) ? 9 : 7) : 0;
      score += inSubtitle ? 4 : 0;
      score += inBody ? (exact(body) || exact(meta) ? 2 : 1) : 0;
      if (title.startsWith(token)) score += 6;
    }
    if (!allMatched) continue;
    score += TYPE_WEIGHT[doc.type] ?? 0;
    hits.push({ doc, score, snippet: makeSnippet(doc, tokens) });
  }

  hits.sort((a, b) => b.score - a.score || a.doc.title.localeCompare(b.doc.title, 'ru'));
  return typeof options.limit === 'number' ? hits.slice(0, options.limit) : hits;
}

function makeSnippet(doc: SearchDoc, tokens: string[]): string {
  const source = doc.type === 'post' ? doc.text : doc.text || doc.subtitle;
  const clean = source.replace(/\s+/g, ' ').trim();
  if (clean.length <= 190) return clean;
  const lower = normalizeRu(clean);
  let index = -1;
  for (const token of tokens) {
    for (const variant of tokenVariants(token)) {
      const i = lower.indexOf(variant);
      if (i >= 0 && (index === -1 || i < index)) index = i;
    }
  }
  if (index < 0) return clean.slice(0, 187).trimEnd() + '…';
  // normalizeRu может менять длину строки (ё→е не меняет, но пунктуация -> пробел может); ищем по словам.
  const approx = Math.max(0, Math.min(clean.length - 170, index - 50));
  const start = Math.max(0, approx);
  const snippet = clean.slice(start, start + 190).trim();
  return (start > 0 ? '…' : '') + snippet + (start + 190 < clean.length ? '…' : '');
}

/** Разбивает текст на подсвечиваемые и обычные фрагменты (без dangerouslySetInnerHTML). */
export function highlightParts(text: string, query: string): { text: string; match: boolean }[] {
  const tokens = tokenizeQuery(query).filter((t) => t.length >= 2);
  if (!tokens.length) return [{ text, match: false }];
  const variantSets = tokens.map((t) => tokenVariants(t).filter((v) => v.length >= 2));
  const normalized = normalizeRu(text);
  // Ищем вхождения токенов в нормализованном тексте; для подсветки используем слова исходного текста.
  const parts: { text: string; match: boolean }[] = [];
  const wordRegex = /[\p{L}\p{N}]+/gu;
  let lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = wordRegex.exec(text)) !== null) {
    const wordNorm = normalizeRu(m[0]);
    const matched = variantSets.some((variants) => variants.some((v) => wordNorm.includes(v)));
    if (m.index > lastIndex) parts.push({ text: text.slice(lastIndex, m.index), match: false });
    parts.push({ text: m[0], match: matched });
    lastIndex = m.index + m[0].length;
  }
  if (lastIndex < text.length) parts.push({ text: text.slice(lastIndex), match: false });
  if (!parts.length) return [{ text, match: false }];
  void normalized;
  return parts;
}
