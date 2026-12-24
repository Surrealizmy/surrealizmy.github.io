import type { APIRoute } from 'astro';
import { entities, events, hypotheses, posts, claimsById, categoryTitle, firstParagraph } from '../lib/data';
import type { SearchDoc } from '../lib/types';
import { CATEGORY_TITLES, HYPOTHESIS_STATUS_LABELS, MATERIAL_TYPE_LABELS, STUDY_STATUS_LABELS, DATE_TYPE_LABELS } from '../lib/labels';

export const GET: APIRoute = () => {
  const docs: SearchDoc[] = [];

  for (const post of posts) {
    docs.push({
      id: `post-${post.uid}`,
      type: 'post',
      title: post.title,
      subtitle: `${post.date_human} · ${post.source_name}`,
      text: `${post.analysis.summary} ${post.analysis.visualObservation} ${post.text}`,
      aliases: [...post.analysis.figures, ...post.analysis.entityIds.map((id) => entities.find((e) => e.id === id)?.title ?? ''), post.uid],
      url: `/archive/${post.uid}/`,
      category: `${post.source_name} · ${MATERIAL_TYPE_LABELS[post.materialType] ?? post.materialType}`,
      date: post.date,
      meta: post.uid,
    });
  }

  for (const e of entities) {
    const claimText = e.claimIds.map((id) => claimsById.get(id)?.text ?? '').join(' ');
    docs.push({
      id: `entity-${e.id}`,
      type: 'entity',
      title: e.title,
      subtitle: categoryTitle(e.category),
      text: `${e.summary} ${claimText} ${e.unknowns.join(' ')}`,
      aliases: e.aliases,
      url: `/encyclopedia/${e.slug}/`,
      category: CATEGORY_TITLES[e.category] ?? e.category,
      meta: STUDY_STATUS_LABELS[e.studyStatus] ?? e.studyStatus,
    });
  }

  for (const ev of events) {
    const claimText = ev.claimIds.map((id) => claimsById.get(id)?.text ?? '').join(' ');
    docs.push({
      id: `event-${ev.id}`,
      type: 'event',
      title: ev.title,
      subtitle: ev.dateLabel,
      text: `${ev.summary} ${claimText}`,
      aliases: [],
      url: `/timeline/event/${ev.slug}/`,
      category: DATE_TYPE_LABELS[ev.dateType] ?? ev.dateType,
      date: ev.dateStart ?? undefined,
      meta: ev.dateLabel,
    });
  }

  for (const h of hypotheses) {
    docs.push({
      id: `hypothesis-${h.id}`,
      type: 'hypothesis',
      title: h.title,
      subtitle: HYPOTHESIS_STATUS_LABELS[h.status] ?? h.statusLabel,
      text: `${h.question} ${h.summary} ${h.whatIsKnown} ${h.versions.map((v) => `${v.title} ${v.text}`).join(' ')} ${h.basis.map((b) => b.quote).join(' ')}`,
      aliases: [],
      url: `/hypotheses/${h.slug}/`,
      category: 'Гипотезы и неизвестное',
      meta: h.statusLabel,
    });
  }

  return new Response(JSON.stringify({ generatedAt: '2026-12-24', count: docs.length, docs }), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
