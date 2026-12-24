import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHaystack, highlightParts, normalizeRu, searchDocs, tokenizeQuery } from '../src/lib/search.ts';
import type { SearchDoc } from '../src/lib/types.ts';

const docs: SearchDoc[] = [
  { id: 'entity-mozgovnitsa', type: 'entity', title: 'Мозговница', aliases: ['Мозговницей'], subtitle: 'Феномены и явления', text: 'Весь рынок грибов контролируется Мозговницей.', url: '/encyclopedia/mozgovnitsa/', category: 'Феномены и явления' },
  { id: 'entity-mozgovits', type: 'entity', title: 'Мозговиц', aliases: [], subtitle: 'Персонажи', text: 'Оператор большинства внутренних процессов.', url: '/encyclopedia/mozgovits/', category: 'Персонажи' },
  { id: 'entity-mozgovnits-4', type: 'entity', title: 'Мозговниц_4', aliases: ['квест с мозговниц 4 шт'], subtitle: 'Квесты', text: 'Знаменитый квест от повествователя.', url: '/encyclopedia/mozgovnits-4/', category: 'Квесты' },
  { id: 'post-tg-587', type: 'post', title: 'Немного о грибах в рамках ЗФ', aliases: ['tg-587', 'Мозговниц_4', 'Мозговиц'], subtitle: '26 октября 2026 · Telegram', text: 'Грибы разных сортов и категорий играют значимую роль. Мозговница контролирует рынок.', url: '/archive/tg-587/', category: 'Telegram · Видео-интерпретация', meta: 'tg-587' },
  { id: 'post-vk-1150', type: 'post', title: 'О сюрреализме и ёлках', aliases: ['Александр Сергеевич Пушкин'], subtitle: '20 февраля 2021 · ВКонтакте', text: 'О каких ёлках говорил Толстой? Кто кроется под общим бро?', url: '/archive/vk-1150/', category: 'ВКонтакте' },
  { id: 'event-dialog', type: 'event', title: 'Диалог Льва Толстого и Уильяма Шекспира', aliases: [], subtitle: 'Дата не установлена', text: 'Вымышленный диалог, названный временной фреской.', url: '/timeline/event/dialog-tolstogo-i-shekspira/', category: 'Дата не установлена' },
  { id: 'hyp-klondayk', type: 'hypothesis', title: '«Клондайк»: второе имя Фермы, философский камень или оговорка?', aliases: [], subtitle: 'Открытый вопрос', text: 'Слово, произнесённое новым героем. Юрий Иванов.', url: '/hypotheses/klondayk/', category: 'Гипотезы и неизвестное' },
];

test('нормализация русскоязычных запросов: регистр, ё→е, пунктуация', () => {
  assert.equal(normalizeRu('  ЁЛКИ, «Клондайк»!  '), 'елки клондайк');
  assert.equal(normalizeRu('Зомби Ферма (ЗФ)'), 'зомби ферма зф');
  assert.deepEqual(tokenizeQuery('  Мозговниц_4  '), ['мозговниц', '4']);
  assert.deepEqual(tokenizeQuery('!!!'), []);
  assert.equal(buildHaystack(docs[0]).includes('мозговница'), true);
});

test('поиск по основе находит Мозговницу, Мозговниц_4 и публикацию, не смешивая их с Мозговицем', () => {
  const hits = searchDocs(docs, 'мозговниц');
  const ids = hits.map((h) => h.doc.id).sort();
  assert.deepEqual(ids, ['entity-mozgovnits-4', 'entity-mozgovnitsa', 'post-tg-587'].sort());
  // «Мозговиц» и «Мозговница» — разные написания; запрос по общей основе не обязан их смешивать.
  assert.ok(!ids.includes('entity-mozgovits'));
  // Запрос с цифрой 4 различает квест и публикацию о нём, но не статьи Мозговица/Мозговницы.
  const questHits = searchDocs(docs, 'мозговниц_4');
  const questIds = questHits.map((h) => h.doc.id);
  assert.ok(questIds.includes('entity-mozgovnits-4'));
  assert.ok(questIds.includes('post-tg-587'));
  assert.ok(!questIds.includes('entity-mozgovits') && !questIds.includes('entity-mozgovnitsa'));
  const aliasHits = searchDocs(docs, 'мозговниц 4 шт');
  assert.ok(aliasHits.some((h) => h.doc.id === 'entity-mozgovnits-4'));
  // Отдельный запрос по точному имени находит «Мозговица».
  assert.deepEqual(searchDocs(docs, 'мозговиц', { types: ['entity'] }).map((h) => h.doc.id), ['entity-mozgovits']);
});

test('несколько слов ищутся по логике И, а фильтр типов ограничивает результаты', () => {
  const both = searchDocs(docs, 'грибы мозговница');
  const bothIds = both.map((h) => h.doc.id);
  assert.ok(bothIds.includes('post-tg-587'));
  assert.ok(bothIds.includes('entity-mozgovnitsa'), 'статья Мозговницы тоже содержит оба слова');
  assert.ok(both.every((h) => h.doc.id === 'post-tg-587' || h.doc.id === 'entity-mozgovnitsa'));
  const onlyEntity = searchDocs(docs, 'мозговниц', { types: ['entity'] });
  assert.ok(onlyEntity.length === 2 && onlyEntity.every((h) => h.doc.type === 'entity'));
  const onlyEvents = searchDocs(docs, 'мозговниц', { types: ['event'] });
  assert.equal(onlyEvents.length, 0);
});

test('поиск работает с «ё» и «е» одинаково, а также по альтернативным названиям', () => {
  const e1 = searchDocs(docs, 'елки').map((h) => h.doc.id);
  const e2 = searchDocs(docs, 'ёлки').map((h) => h.doc.id);
  assert.deepEqual(e1, ['post-vk-1150']);
  assert.deepEqual(e2, ['post-vk-1150']);
  const pushkin = searchDocs(docs, 'пушкин').map((h) => h.doc.id);
  assert.ok(pushkin.includes('post-vk-1150'));
  const klond = searchDocs(docs, 'клондайк').map((h) => h.doc.id);
  assert.ok(klond.includes('hyp-klondayk'));
  const tolstoy = searchDocs(docs, 'толстой шекспир').map((h) => h.doc.id);
  assert.ok(tolstoy.includes('event-dialog'));
});

test('пустой и бессмысленный запросы не дают ложных совпадений', () => {
  assert.deepEqual(searchDocs(docs, ''), []);
  assert.deepEqual(searchDocs(docs, '   '), []);
  assert.deepEqual(searchDocs(docs, 'ыыыыы'), []);
  assert.equal(searchDocs(docs, 'грибы', { limit: 1 }).length, 1);
});

test('подсветка разбивает текст на совпавшие и обычные фрагменты', () => {
  const parts = highlightParts('Грибы и грибная коллекция', 'гриб');
  assert.ok(parts.some((p) => p.match && /гриб/i.test(p.text)));
  const plain = highlightParts('Обычный текст', '');
  assert.deepEqual(plain, [{ text: 'Обычный текст', match: false }]);
});
