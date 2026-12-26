export interface MediaThumb {
  path: string;
  url?: string;
  bytes?: number;
  sha256?: string;
}

export interface MediaItem {
  type: string;
  mime: string;
  path: string;
  site_path?: string;
  url?: string;
  bytes?: number;
  sha256?: string;
  exists?: boolean;
  width: number;
  height: number;
  thumb?: MediaThumb;
  original_remote_url?: string;
}

export interface VideoItem {
  type: 'video';
  provider: 'youtube' | 'vk' | 'telegram' | string;
  embed: string;
  poster?: string;
  telegram_widget_post?: string;
}

export interface Post {
  uid: string;
  source: 'vk' | 'tg';
  source_name: string;
  original_id: number | null;
  vk_wall_number: number | null;
  original_url: string;
  site_url: string;
  title: string;
  date: string;
  date_human: string;
  text: string;
  html: string;
  description: string;
  hashtags: string[];
  rubrics: string[];
  rubric_names: Record<string, string>;
  primary_rubric: string;
  media: MediaItem[];
  videos: VideoItem[];
  links: unknown[];
  reposts: unknown[];
  views: string | null;
  reply_to: number | null;
  text_corrected_from_original?: boolean;
}

export interface ArchiveFile {
  schema: string;
  collection: string;
  rubric: string;
  rubric_key: string;
  rule: string;
  source_site: string;
  archive_last_post_date: string;
  count: number;
  count_by_source: Record<string, number>;
  posts: Post[];
}

export interface AnalysisExtracted {
  characters: string[];
  creatures: string[];
  organizations: string[];
  locations: string[];
  statesAndStructures: string[];
  objectsAndArtifacts: string[];
  resourcesAndCollections: string[];
  technologies: string[];
  events: string[];
  professions: string[];
  quests: string[];
  termsAndConcepts: string[];
  statementsAndEvidence: { type: string; locus: string; text: string }[];
  possibleRelations: {
    relationId: string | null;
    from: string;
    to: string;
    type: string;
    confidence: string;
    note: string;
  }[];
  temporalMarkers: string[];
  spatialMarkers: string[];
  contradictions: string[];
  openQuestions: string[];
}

export interface AnalysisRecord {
  uid: string;
  index: number;
  analyzed: boolean;
  analysisVersion: string;
  analyzedAt: string;
  source: string;
  sourceName: string;
  date: string;
  title: string;
  materialType: 'chat-collage' | 'video-interpretation';
  method: string;
  summary: string;
  visualObservation: string;
  entityIds: string[];
  eventIds: string[];
  figures: string[];
  themes: string[];
  extracted: AnalysisExtracted;
  editorialNote?: string | null;
  videoNote?: string | null;
}

export interface PostFormattingEntry {
  uid: string;
  paragraphs: string[];
}

export interface PostFormattingFile {
  schema: string;
  version: string;
  updatedAt: string;
  policy?: string;
  posts: PostFormattingEntry[];
}

export interface PostSourceEntry {
  uid: string;
  source: 'vk' | 'tg';
  authorNumber: number | null;
  authorNumberNote?: string;
  vkPostId: number | null;
  sourceUrl: string;
  status: string;
  verifiedAt?: string;
  verificationMethod?: string;
  previousUrl?: string;
  previousStatus?: string;
}

export interface PostSourcesFile {
  schema: string;
  version: string;
  updatedAt: string;
  policy?: string;
  communityUrl: string;
  telegramUrl: string;
  verification?: Record<string, unknown>;
  posts: PostSourceEntry[];
}

export interface PostEditEntry {
  uid: string;
  editorialText: string;
  note?: string;
  updatedAt?: string;
}

export interface PostEditsFile {
  schema: string;
  version: string;
  updatedAt: string;
  policy?: string;
  posts: PostEditEntry[];
}

export interface PostWithAnalysis extends Post {
  analysis: AnalysisRecord;
  materialType: 'chat-collage' | 'video-interpretation';
  /** Эффективная прямая ссылка на оригинальную публикацию (из редакционного слоя первоисточников). */
  sourceUrl: string;
  /** Статус проверки первоисточника: verified / already-correct. */
  sourceStatus: string;
  /** Авторский номер сюрреализма (#N из оригинала), если он есть. */
  authorNumber: number | null;
  authorNumberNote: string | null;
  /** ID записи стены ВКонтакте (wall-196461758_<id>) после проверки. */
  vkPostId: number | null;
  /** Главная страница сообщества-источника (не ссылка на конкретную публикацию). */
  communityUrl: string;
  /** HTML с редакционным абзацным форматированием (текст и разметка оригинала сохранены). */
  formattedHtml: string;
  /** Абзацы редакционного слоя (дословные фрагменты оригинала). */
  paragraphs: string[];
  /** Необязательная авторская редакторская версия; оригинал при этом остаётся доступен. */
  editorialVersion: string | null;
}

export interface Category {
  id: string;
  title: string;
}

export interface ClaimSource {
  sourceId: string;
  quote: string;
  locus?: string;
}

export interface Claim {
  id: string;
  subjectIds: string[];
  text: string;
  evidence: 'direct' | 'statement' | 'visual' | 'interpretation' | 'unknown' | 'reconstruction' | string;
  sources: ClaimSource[];
  note?: string;
}

export interface Entity {
  id: string;
  slug: string;
  title: string;
  aliases: string[];
  category: string;
  summary: string;
  claimIds: string[];
  unknowns: string[];
  studyStatus: string;
  featured: boolean;
  heroImage?: string;
  editorialNote?: string;
}

export interface Relation {
  id: string;
  from: string;
  to: string;
  type: string;
  confidence: 'confirmed' | 'assumed' | string;
  sources: ClaimSource[];
  note?: string;
}

export interface UniverseEvent {
  id: string;
  slug: string;
  title: string;
  summary: string;
  dateType: 'exact' | 'claimed_date' | 'period' | 'approximate' | 'relative' | 'unknown' | string;
  dateLabel: string;
  relativeOrder: number | null;
  dateStart?: string | null;
  dateEnd?: string | null;
  disputed: boolean;
  scope: string;
  claimIds: string[];
  sourceIds: string[];
  relatedEntityIds: string[];
  hypothesisIds: string[];
}

export interface ExtraSource {
  id: string;
  kind: string;
  title: string;
  url?: string | null;
  description: string;
}

export interface HypothesisBasis {
  label: string;
  sourceRef: string;
  quote: string;
}

export interface HypothesisVersion {
  title: string;
  text: string;
  sourceRefs: string[];
}

export interface Hypothesis {
  id: string;
  slug: string;
  title: string;
  featured: boolean;
  question: string;
  status: string;
  statusLabel: string;
  summary: string;
  basis: HypothesisBasis[];
  versions: HypothesisVersion[];
  whatIsKnown: string;
  whatWouldClarify: string[];
  relatedEntityIds: string[];
  relatedEventIds: string[];
  sourceIds: string[];
}

export interface Contradiction {
  id: string;
  title: string;
  description: string;
  versions: { label: string; sourceIds: string[] }[];
  status: string;
  relatedHypothesisIds: string[];
}

export interface ProjectMilestone {
  id: string;
  date: string;
  dateLabel: string;
  period?: string;
  title: string;
  description: string;
  type: string;
  sourceIds: string[];
  count: number | null;
}

export interface ProjectChronology {
  schema: string;
  note: string;
  milestones: ProjectMilestone[];
  stats: {
    byYear: { year: string; count: number }[];
    bySource: Record<string, number>;
    vk: { count: number; first: string; last: string };
    tg: { count: number; first: string; last: string };
    total: number;
  };
}

export interface AtlasObject {
  id: string;
  entityId: string;
  title: string;
  aliases: string[];
  layer: string;
  kind: string;
  category: string;
  schematic: { x: number; y: number };
  locationStatus: string;
  schematicLabel: string;
  summary: string;
  unknowns: string[];
  detailRoute: string | null;
}

export interface AtlasConnection {
  id: string;
  from: string;
  to: string;
  label: string;
  type: string;
  confidence: 'confirmed' | 'assumed' | string;
  sourceIds: string[];
  note: string;
}

export interface AtlasData {
  schema: string;
  title: string;
  disclaimer: string;
  layers: { id: string; title: string; subtitle: string; color: string; description: string }[];
  objects: AtlasObject[];
  connections: AtlasConnection[];
}

export interface SceneQualityMode {
  id: 'low' | 'medium' | 'high';
  title: string;
  note: string;
}

export interface ThreeDScene {
  id: string;
  slug: string;
  title: string;
  alternativeTitle: string;
  status: string;
  statusLabel: string;
  statusDetail: string;
  summary: string;
  disclaimer: string;
  entityId: string;
  relatedSourceIds: string[];
  hypothesisIds: string[];
  preview: string;
  previewAlt: string;
  accent: string;
  module: string;
  features: string[];
  controls: { desktop: string[]; mobile: string[] };
  qualityModes: SceneQualityMode[];
  isExplorable: boolean;
}

export interface SearchDoc {
  id: string;
  type: 'post' | 'entity' | 'event' | 'hypothesis';
  title: string;
  subtitle: string;
  text: string;
  aliases?: string[];
  url: string;
  category?: string;
  date?: string;
  meta?: string;
}

export type SearchType = 'post' | 'entity' | 'event' | 'hypothesis';
