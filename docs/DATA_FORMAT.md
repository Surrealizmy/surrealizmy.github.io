# Формат данных портала «Сюрреализмы»

Все файлы данных находятся в `src/data/` и записаны в UTF-8 в формате JSON. Канонические данные — именно JSON-файлы; `scripts/validate-data.ts` проверяет их согласованность.

## 1. Сырой архив — `src/data/archive/`

| Файл | Назначение |
|---|---|
| `zombie-farm.json` | Неизменённый экспорт рубрики: `schema: "zombie-farm-export/1"`, `count`, `count_by_source`, `posts[]`. Поля публикации: `uid`, `source`, `source_name`, `original_id`, `vk_wall_number`, `original_url`, `site_url`, `title`, `date`, `date_human`, `text`, `html`, `description`, `hashtags`, `rubrics`, `rubric_names` (объект), `primary_rubric`, `media[]`, `videos[]`, `links`, `reposts`, `views`, `reply_to`, `text_corrected_from_original`. |
| `manifest.json` | `count`, `uids[]`, `files{ "media/img/...": { bytes, sha256 } }`, `missing[]`. |
| `ZOMBIE_FARM_EXPORT_GUIDE.md` | Инструкция исходного экспорта (копия). |
| `import-meta.json` | Метаданные импорта: `contentDigest`, `importedAt`, `archiveLastPostDate`, `count`, `countBySource`, `rawSha256`. |

Медиафайлы лежат в `public/media/img/{vk,tg}/...` по путям из экспорта. В HTML сайта путь строится как `'/' + media.path` (например, `media/img/vk/773_0.webp` → `/media/img/vk/773_0.webp`).

**Нельзя изменять** `uid`, `text`, `html`, `date`, `original_url`, `site_url`, порядок `media[]` и сами медиафайлы. Для исправлений и примечаний используется только редакционный слой.

## 1а. Редакционные слои — `src/data/editorial/`

Сырой экспорт остаётся байт-в-байт неизменным (это проверяет `import-meta.json` → `rawSha256` и `npm run check:archive`). Все улучшения читаемости и первоисточников хранятся отдельно и применяются в `src/lib/data.ts` на уровне представления.

### `post-formatting.json`

```jsonc
{
  "schema": "surrealizmy-post-formatting/1",
  "version": "1.0.0",
  "updatedAt": "2026-12-26",
  "policy": "…",
  "posts": [{
    "uid": "vk-1258",
    "paragraphs": ["🌅 Сюрреалистическая…", "…", "» Доброе утро, дорогие.", "#Сюрреализм@criticssteam #113"]
  }]
}
```

- Запись обязательна для каждого UID архива.
- `paragraphs` — абзацы для отображения. Каждый абзац — дословный фрагмент `post.text`; авторские абзацы и элементы форматирования (`blockquote`, `b`, `s`, списки, ссылки) сохраняются.
- Новые границы абзацев допускаются только после завершённых предложений и вне разметки ссылок; строка с хэштегом рубрики выделяется в отдельный абзац.
- Автоматическая проверка (`validateFormatting` в `src/lib/formatting.ts`, `npm run validate:data`, `tests/editorial.test.ts`): `normalizeWhitespace(paragraphs.join('\n\n')) === normalizeWhitespace(post.text)`. Если автор вручную переносит границу абзаца, текст менять нельзя — валидатор укажет расхождение.
- `src/lib/formatting.ts` собирает HTML абзацев из исходного `post.html` по значимым символам, поэтому текст и безопасная разметка оригинала не теряются; CSS задаёт отступы между абзацами.

### `post-sources.json`

```jsonc
{
  "schema": "surrealizmy-post-sources/1",
  "version": "1.0.0",
  "updatedAt": "2026-12-26",
  "communityUrl": "https://vk.com/criticssteam",
  "telegramUrl": "https://t.me/criticssteam",
  "verification": { "vk": { "total": 128, "verified": 128, "alreadyCorrect": 0, "restored": 128 }, "telegram": { "total": 4, "alreadyCorrect": 4 } },
  "posts": [{
    "uid": "vk-1258",
    "source": "vk",
    "authorNumber": 113,
    "vkPostId": 3835,
    "sourceUrl": "https://vk.com/wall-196461758_3835",
    "status": "verified",
    "verifiedAt": "2026-12-26",
    "verificationMethod": "author-number+text+date+media",
    "previousUrl": "https://vk.com/criticssteam",
    "previousStatus": "community-fallback"
  }]
}
```

- `sourceUrl` — только прямая ссылка на конкретную оригинальную публикацию (запись ВКонтакте `wall-196461758_<id>` или сообщение Telegram `t.me/criticssteam/<id>`). В `data.ts` она становится эффективным `post.original_url` и `post.sourceUrl`; сырой `archive.posts[].original_url` не меняется.
- `authorNumber` — оригинальный авторский номер сюрреализма из хэштега `#N` (для Telegram — `null`). Дубликат №106 сохранён как у автора и сопровождается `authorNumberNote`.
- `site_url` в архиве — отдельная ссылка «Страница в архиве „Критиков Steam“»; `communityUrl` — главная сообщества, она не подменяет оригинальную публикацию.
- Валидатор проверяет покрытие всех 132 UID, уникальность и формат прямых ссылок, совпадение `vkPostId` с URL, соответствие `authorNumber` хэштегу, неизменность Telegram-ссылок и отсутствие ссылок на сообщество в качестве оригинала.

### `post-edits.json`

```jsonc
{
  "schema": "surrealizmy-post-edits/1",
  "version": "1.0.0",
  "updatedAt": "2026-12-26",
  "posts": [{ "uid": "vk-…", "editorialText": "…", "note": "…", "updatedAt": "…" }]
}
```

Необязательный слой авторской редакторской версии. Если для UID есть `editorialText`, на странице публикации после неизменного оригинала появляется отдельный блок «Редакторская версия (не оригинал)». Исторический оригинал при этом остаётся доступен без изменений. Сейчас `posts: []`.

## 2. Анализ публикаций — `src/data/analysis/`

### `post-analyses.json`

```jsonc
{
  "schema": "surrealizmy-post-analyses/1",
  "version": "0.1.0",
  "coverage": { "total": 132, "analyzed": 132, "missing": [] },
  "posts": [{
    "uid": "tg-587", "index": 132, "analyzed": true, "analysisVersion": "0.1.0", "analyzedAt": "2026-12-24",
    "source": "tg", "date": "2026-10-26T10:37:01+00:00", "title": "…",
    "materialType": "chat-collage | video-interpretation",
    "method": "Ручной разбор полного текста и изображения…",
    "summary": "…",                         // редакционное резюме (не цитата)
    "visualObservation": "…",              // наблюдение по изображению/постеру
    "entityIds": ["griby", "…"],           // ссылки на статьи энциклопедии
    "eventIds": ["…"],                     // ссылки на события
    "figures": ["Игорь Богданов", "…"],    // публичные фигуры/персонажи переписок
    "themes": ["mushrooms-beer", "…"],
    "extracted": {
      "characters": [], "creatures": [], "organizations": [], "locations": [],
      "statesAndStructures": [], "objectsAndArtifacts": [], "resourcesAndCollections": [],
      "technologies": [], "events": [], "professions": [], "quests": [], "termsAndConcepts": [],
      "statementsAndEvidence": [{ "type": "narrator_text | visual_observation", "locus": "text | image | video_poster", "text": "…" }],
      "possibleRelations": [{ "relationId": "rel-001 | null", "from": "…", "to": "…", "type": "…", "confidence": "confirmed | assumed", "note": "…" }],
      "temporalMarkers": ["…"], "spatialMarkers": ["…"],
      "contradictions": ["…"], "openQuestions": ["…"]
    },
    "editorialNote": "…", "videoNote": "…"
  }]
}
```

`extracted.*` — извлечённые сущности по категориям (названия статей и фигур). Для публикации без именованных сущностей (`vk-773`, `vk-776`) массивы пусты, `possibleRelations` пуст — это допустимо и зафиксировано тестом. Для публикаций с одной сущностью без найденных связей добавляется запись `type: "none_identified"` с пояснением.

### `processing-registry.json`

```jsonc
{ "schema": "surrealizmy-processing-registry/1", "total": 132, "analyzed": 132, "missing": [],
  "records": [{ "uid": "vk-773", "index": 1, "analyzed": true, "materialType": "chat-collage",
                "entityLinks": 0, "eventLinks": 0, "extractedStatements": 2, "openQuestions": 1, "summary": "…" }] }
```

## 3. Энциклопедия — `src/data/encyclopedia/`

### `categories.json`
`[{ "id": "phenomena", "title": "Феномены и явления" }, …]`. Полный список ID: `phenomena`, `characters`, `creatures`, `organizations`, `locations`, `states`, `spaces`, `artifacts`, `resources`, `technologies`, `professions`, `quests`, `collections`, `events`, `concepts`. Категория `events` наполняется из `events.json`, а не из `entities.json`.

### `entities.json`
```jsonc
{
  "id": "zombi-ferma", "slug": "zombi-ferma", "title": "Зомби Ферма (ЗФ)",
  "aliases": ["ЗФ", "Ферма", "…"],
  "category": "phenomena",
  "summary": "…",                      // 1–3 предложения для указателя
  "claimIds": ["cl-001", "…"],         // известные сведения
  "unknowns": ["…"],                   // что остаётся неизвестным
  "studyStatus": "unresolved | source_grounded | conflicting | reconstruction",
  "featured": true,
  "heroImage": "/media/img/tg/587_0.webp",   // необязательно; путь от public/
  "editorialNote": "…"                  // необязательно; редакционное примечание
}
```
`id === slug`. Новые статьи получают постоянный URL `/encyclopedia/<slug>/`.

### `claims.json`
```jsonc
{
  "id": "cl-001",
  "subjectIds": ["zombi-ferma"],       // ID статьи или события (ровно один субъект)
  "text": "В публикациях ЗФ называют…", // формулировка с указанием авторства сведения
  "evidence": "direct | statement | visual | interpretation | unknown | reconstruction",
  "sources": [{
    "sourceId": "vk-1046",             // UID публикации или ID из sources-extra.json
    "quote": "структура Зомби Фермы",  // для locus=text — точная подстрока текста публикации
    "locus": "text | image | video_poster | reconstruction | reference | author_brief"
  }],
  "note": "…"                          // необязательно
}
```

Типы сведений:
- `direct` — прямое сведение состава публикации (упоминание, название, факт наличия);
- `statement` — утверждение рассказчика или персонажа (не независимое подтверждение);
- `visual` — наблюдение по изображению/постеру (цитата — описание фрагмента, а не текст поста);
- `interpretation` — предположение/интерпретация исследователя или рассказчика;
- `unknown` — неустановленное сведение (используется редко, обычно через `unknowns`);
- `reconstruction` — художественная реконструкция (источники — `recon-…`, `visual-refs-…`).

Для `locus: "text"` валидатор требует, чтобы `quote` буквально встречалась в `text` соответствующей публикации. Это защищает от неточных цитат. Для визуальных и реконструктивных источников `quote` — осмысленное описание наблюдения.

### `events.json` (хронология мироздания)
```jsonc
{
  "id": "bruce-willis-66", "slug": "bruce-willis-66", "title": "…", "summary": "…",
  "dateType": "exact | claimed_date | period | approximate | relative | unknown",
  "dateLabel": "19 марта 2021 года (дата публикации, в тексте — «сегодня»)",
  "relativeOrder": null,               // число только для relative/approximate; null для unknown
  "dateStart": "2021-03-19", "dateEnd": null,
  "disputed": false,
  "scope": "universe | narrative | calendar_bound",
  "claimIds": ["…"], "sourceIds": ["vk-1244"], "relatedEntityIds": ["brus-uillis", "…"],
  "hypothesisIds": ["…"]
}
```
Правило: `dateType: "unknown"` обязан иметь `dateLabel`, начинающуюся со слов «Дата не установлена», `relativeOrder: null` и не иметь `dateStart`. Публикация не считается датой события; для привязки к публикации используется `scope: "calendar_bound"` или `"narrative"` и явная подпись.

### `relations.json`
```jsonc
{
  "id": "rel-001", "from": "zombi-ferma", "to": "zombifikatsiya",
  "type": "associated_with | part_of | contains | controls | uses | produces | located_in | leads_to | candidate_for | opposes | records | member_of | leads | exchange | quest_for | mentions | related_uncertain",
  "confidence": "confirmed | assumed",
  "sources": [{ "sourceId": "tg-587", "quote": "…", "locus": "text" }],
  "note": "…"
}
```
`confirmed` означает «прямо следует из источника» (а не независимую проверку факта); `assumed` — предположение, версия рассказчика, сходство названий или редакционный вывод. Каждая статья должна иметь хотя бы одну смысловую связь; дубликаты `from|to|type` запрещены.

### `sources-extra.json`
Неархивные источники утверждений: `recon-neidentifitsirovannaya-territoriya` (3D-реконструкция), `visual-refs-territory` (визуальные референсы задания), `brief-author-2026` (авторские вводные), `portal-release-0-1-0`, `manifest-zombie-farm`.

## 4. Гипотезы — `src/data/hypotheses/`

### `hypotheses.json`
```jsonc
{
  "id": "priroda-zf", "slug": "priroda-zf", "title": "…", "featured": true,
  "question": "…",
  "status": "author_framing | source_grounded | unresolved | conflicting",
  "statusLabel": "Постановка вопроса автором",
  "summary": "…",
  "basis": [{ "label": "vk-1046 · утверждение рассказчика", "sourceRef": "vk-1046", "quote": "…" }],
  "versions": [{ "title": "…", "text": "…", "sourceRefs": ["vk-1046"] }],
  "whatIsKnown": "…",
  "whatWouldClarify": ["…"],
  "relatedEntityIds": ["…"], "relatedEventIds": ["…"], "sourceIds": ["…"]
}
```
`sourceRef` может быть UID публикации, ID статьи или ID внешнего источника. Проценты достоверности не используются.

### `contradictions.json`
```jsonc
{ "id": "contradiction-01", "title": "…", "description": "…",
  "versions": [{ "label": "…", "sourceIds": ["vk-1038"] }],
  "status": "open | editorial", "relatedHypothesisIds": ["zakrytie-ili-manevr"] }
```

## 5. Хронология проекта — `src/data/timeline/project-chronology.json`

`milestones[]`: `id`, `date`, `dateLabel`, `period`, `title`, `description`, `type` (`archive-start`, `season`, `pause`, `story-cycle`, `publication`, `telegram-stage`, `portal-release`), `sourceIds[]`, `count`. `stats`: `byYear`, `bySource`, `vk`, `tg`, `total`. Сумма `byYear` обязана совпадать с числом публикаций; проверяется валидатором.

## 6. Атлас — `src/data/atlas/spaces.json`

```jsonc
{
  "schema": "surrealizmy-atlas/1", "disclaimer": "…",
  "layers": [{ "id": "earthly", "title": "…", "subtitle": "Условный слой", "color": "#c98a5d", "description": "…" }],
  "objects": [{
    "id": "ostrov-gnomov", "entityId": "ostrov-gnomov", "title": "Остров Гномов", "aliases": [],
    "layer": "earthly", "kind": "territory | island | place | state | structure | reality | coordinate",
    "category": "locations", "schematic": { "x": 236, "y": 262 },
    "locationStatus": "not_established", "schematicLabel": "Положение на схеме условно…",
    "summary": "…", "unknowns": ["…"], "detailRoute": null
  }],
  "connections": [{
    "id": "ac-01", "from": "ostrov-gnomov", "to": "ostrov-chudovishcha",
    "label": "пристань открывает путь", "type": "route", "confidence": "confirmed",
    "sourceIds": ["vk-1065"], "note": "…"
  }]
}
```
`schematic.x/y` — координаты в системе viewBox 1000×700, только для раскладки. `locationStatus` обязан быть `not_established`. Все сущности категорий `locations`, `states`, `spaces` должны присутствовать в атласе.

## 7. Каталог 3D-сцен — `src/data/three-d/scenes.json`

```jsonc
{ "schema": "surrealizmy-three-scenes/1", "scenes": [{
  "id": "…", "slug": "…", "title": "…", "alternativeTitle": "…",
  "status": "reconstruction", "statusLabel": "Сведения ограничены", "statusDetail": "Не идентифицировано",
  "summary": "…", "disclaimer": "…", "entityId": "…",
  "relatedSourceIds": ["vk-1258"], "hypothesisIds": ["melnitsy-piramidy"],
  "preview": "/media/reconstructions/territory-preview.webp", "previewAlt": "…", "accent": "#d18b5c",
  "module": "SurrealTerritory", "features": ["…"],
  "controls": { "desktop": ["…"], "mobile": ["…"] },
  "qualityModes": [{ "id": "low", "title": "Низкое", "note": "…" }],
  "isExplorable": true
}] }
```

## 8. Согласованность

`npm run validate:data` проверяет, в частности:
- 132 UID архива = 132 записи анализа = 132 записи реестра = 264 файла манифеста;
- редакционный слой форматирования покрывает все 132 UID: после нормализации пробельных символов текст совпадает с оригиналом, авторские границы сохранены, хэштег отделён; слой первоисточников содержит прямые ссылки и авторские номера, совпадающие с хэштегами;
- каждый `entityId`/`eventId`/`sourceId` существует;
- каждая цитата `locus: "text"` буквально присутствует в тексте публикации;
- нет дубликатов ID, slug и связей, нет статей-сирот и неиспользуемых утверждений;
- `heroImage`, превью сцен и медиафайлы существуют на диске;
- у недатированных событий нет дат и порядковых номеров;
- атлас не содержит установленных координат;
- сумма публикаций по годам совпадает с 132.

После любого редактирования запускайте `npm run validate:data && npm test && npm run build`.
