// Клиентобезопасные подписи и перечисления (без импорта JSON-данных).

export const SITE = {
  name: 'Сюрреализмы | Surrealizmy',
  shortName: 'Сюрреализмы',
  subtitle: 'Архив феномена ЗФ',
  motto: 'Изучаем дальше вопросы присутствия сюрреализма в этом бытии',
  url: 'https://surrealizmy.github.io',
  telegram: 'https://t.me/Surrealizmy',
  archiveRepo: 'https://github.com/CriticsSteam/CriticsSteam.github.io',
  newRepo: 'https://github.com/Surrealizmy/surrealizmy.github.io',
  version: '0.2.0',
  versionName: 'Читаемость и первоисточники',
  releaseDate: '2026-12-24',
  updateDate: '2026-12-26',
} as const;

export const EVIDENCE_LABELS: Record<string, { label: string; hint: string }> = {
  direct: { label: 'Прямое сведение', hint: 'Непосредственно зафиксировано в тексте или составе публикации.' },
  statement: { label: 'Утверждение рассказчика / персонажа', hint: 'Так утверждает рассказчик публикации или персонаж переписки; не проверено независимо.' },
  visual: { label: 'Наблюдение по изображению', hint: 'Извлечено из коллажа, постера или реплик на изображении.' },
  interpretation: { label: 'Предположение / интерпретация', hint: 'Аналитический вывод или версия, а не установленный факт.' },
  unknown: { label: 'Не установлено', hint: 'Сведений недостаточно для идентификации.' },
  reconstruction: { label: 'Художественная реконструкция', hint: 'Создано для портала как визуальная интерпретация; не является первоисточником.' },
};

export const LOCUS_LABELS: Record<string, string> = {
  text: 'текст публикации',
  image: 'фрагмент изображения',
  video_poster: 'постер видео',
  reconstruction: '3D-реконструкция',
  reference: 'визуальный референс',
  author_brief: 'авторские вводные',
};

export const STUDY_STATUS_LABELS: Record<string, string> = {
  unresolved: 'Природа не установлена',
  source_grounded: 'Есть сведения в источниках',
  conflicting: 'Противоречивые сведения',
  reconstruction: 'Художественная реконструкция',
};

export const RELATION_TYPE_LABELS: Record<string, string> = {
  associated_with: 'связано с',
  part_of: 'входит в состав',
  contains: 'включает',
  controls: 'контролирует',
  uses: 'использует',
  produces: 'создаёт / включает',
  located_in: 'находится в / на',
  leads_to: 'ведёт к',
  candidate_for: 'рассматривается как',
  opposes: 'противостоит',
  records: 'фиксирует',
  member_of: 'входит в состав',
  leads: 'возглавляет',
  exchange: 'обменивается на',
  quest_for: 'связано с квестом',
  mentions: 'упоминает',
  related_uncertain: 'возможная связь (не подтверждена)',
  co_mention: 'совместное упоминание',
  publication_mentions: 'упоминается в публикации',
  event_related: 'связано с событием',
  event_involves: 'участвует в событии',
};

export const CONFIDENCE_LABELS: Record<string, string> = {
  confirmed: 'Подтверждена источником',
  assumed: 'Предполагаемая / не подтверждённая',
};

export const HYPOTHESIS_STATUS_LABELS: Record<string, string> = {
  author_framing: 'Постановка вопроса автором',
  source_grounded: 'Основано на источниках',
  unresolved: 'Открытый вопрос',
  conflicting: 'Конфликт версий',
};

export const DATE_TYPE_LABELS: Record<string, string> = {
  exact: 'Точная календарная дата',
  claimed_date: 'Заявленная дата (оспаривается)',
  period: 'Период',
  approximate: 'Приблизительная датировка',
  relative: 'Относительная / привязанная к публикации',
  unknown: 'Дата не установлена',
};

export const SCOPE_LABELS: Record<string, string> = {
  universe: 'Событие мироздания / нарратива',
  narrative: 'Событие самого архива и повествования',
  calendar_bound: 'Календарная привязка публикации',
};

export const MATERIAL_TYPE_LABELS: Record<string, string> = {
  'chat-collage': 'Коллаж-переписка',
  'video-interpretation': 'Видео-интерпретация',
};

export const SOURCE_LABELS: Record<string, string> = {
  vk: 'ВКонтакте',
  tg: 'Telegram',
};

export const ATLAS_LAYER_LABELS: Record<string, string> = {
  earthly: 'Территории и места',
  states: 'Государства и островные структуры',
  spaces: 'Пространственные структуры и реальности',
};

export const ATLAS_KIND_LABELS: Record<string, string> = {
  territory: 'Территория',
  island: 'Остров',
  place: 'Место',
  state: 'Государство',
  structure: 'Структура',
  reality: 'Реальность',
  coordinate: 'Координатная конструкция',
};

export const CATEGORY_ORDER = [
  'phenomena',
  'characters',
  'creatures',
  'organizations',
  'locations',
  'states',
  'spaces',
  'artifacts',
  'resources',
  'technologies',
  'professions',
  'quests',
  'collections',
  'events',
  'concepts',
];

export const CATEGORY_TITLES: Record<string, string> = {
  phenomena: 'Феномены и явления',
  characters: 'Персонажи',
  creatures: 'Существа',
  organizations: 'Организации',
  locations: 'Локации и территории',
  states: 'Государства',
  spaces: 'Пространственные структуры',
  artifacts: 'Артефакты и объекты',
  resources: 'Ресурсы',
  technologies: 'Технологии и механизмы',
  professions: 'Профессии',
  quests: 'Квесты',
  collections: 'Коллекции',
  events: 'События',
  concepts: 'Другие понятия',
};

export const SEARCH_TYPE_LABELS: Record<string, string> = {
  post: 'Публикация',
  entity: 'Энциклопедия',
  event: 'Событие',
  hypothesis: 'Гипотеза',
};

export const SEARCH_TYPE_ORDER = ['post', 'entity', 'event', 'hypothesis'] as const;
export type SearchType = (typeof SEARCH_TYPE_ORDER)[number];
