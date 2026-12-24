import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { postsNewestFirst } from '../lib/data';
import { SITE } from '../lib/labels';

export function GET(context: APIContext) {
  return rss({
    title: 'Сюрреализмы | Surrealizmy — новые публикации',
    description: 'RSS-лента новых материалов архива «Сюрреализмы»: оригинальные публикации с редакционным разбором. Даты публикаций — реальные даты архива.',
    site: context.site ?? SITE.url,
    items: postsNewestFirst.map((post) => ({
      title: `${post.title} · ${post.uid}`,
      pubDate: new Date(post.date),
      description: `${post.analysis.summary} (Источник: ${post.source_name}, UID ${post.uid}. Оригинальный текст и медиа не изменялись.)`,
      link: `/archive/${post.uid}/`,
      categories: ['Сюрреализм', post.source_name, ...post.analysis.entityIds.slice(0, 5)],
      author: 'Сюрреализмы | Surrealizmy',
      customData: `<source>${post.original_url}</source><uid>${post.uid}</uid>`,
    })),
    customData: `<language>ru</language><copyright>© 2020–2026 Сюрреализмы. Творческие материалы не входят в лицензию кода.</copyright>`,
  });
}
