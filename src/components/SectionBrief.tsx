import { Fragment, useEffect, useState } from 'react';

function displaySourceExcerpt(quote = '') {
  return quote.replace(/[ \t]*(?:\[\d{1,3}\][ \t]*)+/gu, (references, offset: number) => {
    const before = quote[offset - 1] ?? '';
    const after = quote[offset + references.length] ?? '';
    return /\S/u.test(before) && /\S/u.test(after) && !/[.,;:!?)]/u.test(after)
      && (/[ \t]/u.test(references) || /[\p{L}\p{N}]{2}/u.test(before + after)) ? ' ' : '';
  });
}

type HierarchyRow = { id: string; name: string; parent_id: string | null; evidence?: string; strategy_focus?: string; slide_title?: string };
type SlideItem = { row: HierarchyRow; number: string; topic: string; parent?: SlideItem };
type Citation = { claim_id: string; sources: { url: string; title: string; summary?: string;
  excerpts: { evidence_id: string; page?: number; quote?: string }[] }[] };
type Section = {
  version: 2;
  brief: {
    about: { who_they_are?: string; what_they_do?: string; how_they_make_money?: string };
    business_performance: string[];
    business_structure: string[];
    why_anything: { corporate_strategy?: string; strategic_objectives: HierarchyRow[]; programmes: HierarchyRow[]; initiatives: HierarchyRow[] };
    macro_forces: string[];
    why_now: Record<string, { level_id: string; trigger: string; why_it_matters: string }[]>;
    why_figma: { work_id: string; evidence: string; relevance: string; hypothesis: string }[];
    research_gaps?: string[];
  };
  value_pyramid: { objective_topics: { objective_id: string; topic: string; supporting_work: string; product_scale: string }[] };
  source_trail: Citation[];
};

export function readSectionBrief(value: unknown): Section | null {
  const packet = value as Section | null;
  const brief = packet?.brief;
  const hierarchy = brief?.why_anything;
  return packet?.version === 2 && brief?.about && brief.why_now && hierarchy &&
    [brief.business_performance, brief.business_structure, brief.macro_forces, brief.why_figma,
      hierarchy.strategic_objectives, hierarchy.programmes, hierarchy.initiatives,
      packet.value_pyramid?.objective_topics, packet.source_trail].every(Array.isArray) ? packet : null;
}

function sourceHref(url: string) {
  try {
    const parsed = new URL(url);
    return ['https:', 'http:'].includes(parsed.protocol) ? parsed.href : undefined;
  } catch {
    return undefined;
  }
}

export function SectionBrief({ packet, labels, sellerRecommendations, citationsSuspended = false,
  legacySources = [], legacyResearchGaps, legacySnippet }: {
  packet: Section;
  labels: { about: string; organisation: string; anything: string; now: string; seller: string; pyramid: string; macro: string };
  sellerRecommendations?: (render: (text: string) => React.ReactNode) => React.ReactNode[];
  citationsSuspended?: boolean;
  legacySources?: (string | { citation_number?: number; url?: string; title?: string; source?: string;
    snippet?: string; description?: string; what_it_provided?: string })[];
  legacyResearchGaps?: string | string[];
  legacySnippet?: (url: string) => string | null;
}) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    if (citationsSuspended) setActive(null);
  }, [citationsSuspended]);
  const { brief, value_pyramid, source_trail } = packet;
  const citations = new Map(source_trail.map((citation, index) => [citation.claim_id, { citation, number: index + 1 }]));
  const renderLegacy = (text: string) => text.split(/((?:\[\d+\]\s*(?=\[\d+\]))*\[\d+\])/g).map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    const numbers = [...new Set([...part.matchAll(/\[(\d+)\]/g)].map(match => Number(match[1])))];
    const id = `legacy:${numbers.join(',')}`;
    const sources = numbers.flatMap(number => {
      const source = legacySources.find(row => typeof row !== 'string' && row.citation_number === number)
        ?? legacySources[number - 1];
      if (!source) return [];
      const url = typeof source === 'string' ? source : source.url ?? source.source ?? '';
      const title = typeof source === 'string' ? source : source.title ?? source.source ?? url;
      const summary = legacySnippet?.(url) || (typeof source === 'string' ? undefined
        : source.snippet || source.description || source.what_it_provided);
      return [{ url, title, summary, excerpts: [] }];
    });
    if (!sources.length) return null;
    citations.set(id, { number: numbers[0], citation: { claim_id: id, sources } });
    return <button key={i} type="button" aria-expanded={active === id} aria-label={String(numbers[0])}
      aria-controls="section-brief-citation" className="section-brief-ref"
      onClick={() => setActive(active === id ? null : id)}>[{numbers[0]}]</button>;
  });
  const recommendations = sellerRecommendations?.(renderLegacy) ?? [];
  const plain = (value: string) => value.replace(/\s*\[C\d+\]/g, '');
  const render = (text?: string) => text?.split(/\[(C\d+)\]/).map((value, i) => {
    const claim = i % 2 === 1 ? citations.get(value) : null;
    return claim ? <button key={i} type="button" aria-expanded={active === value}
      aria-label={`Source ${claim.number}`} aria-controls="section-brief-citation"
      className="section-brief-ref" onClick={() => setActive(active === value ? null : value)}>[{claim.number}]</button>
      : <Fragment key={i}>{i % 2 === 0 ? value : ''}</Fragment>;
  });
  const fallbackGaps = Array.isArray(legacyResearchGaps) ? legacyResearchGaps : legacyResearchGaps ? [legacyResearchGaps] : [];
  const gaps = brief.research_gaps?.length ? brief.research_gaps : fallbackGaps;
  const renderedGaps = gaps.map((gap, i) => <li key={i}>{brief.research_gaps?.length ? render(gap) : renderLegacy(gap)}</li>);
  const { corporate_strategy, strategic_objectives, programmes, initiatives } = brief.why_anything;
  const hierarchy = new Map([...strategic_objectives, ...programmes, ...initiatives].map(row => [row.id, plain(row.name)]));
  if (corporate_strategy) hierarchy.set('S', plain(corporate_strategy));
  const topics = new Map(value_pyramid.objective_topics.map(row => [row.objective_id, row]));
  const objectives: SlideItem[] = strategic_objectives.slice(0, 5).map((row, index) => ({
    row, number: String(index + 1), topic: topics.get(row.id)?.topic || row.name,
  }));
  const slideProgrammes: SlideItem[] = objectives.flatMap(parent => programmes.filter(row => row.parent_id === parent.row.id)
    .slice(0, 2).map((row, index) => ({ row, parent, number: parent.number + '.' + (index + 1), topic: row.name })));
  const slideInitiatives: SlideItem[] = slideProgrammes.flatMap(parent => {
    const row = initiatives.find(row => row.parent_id === parent.row.id);
    return row ? [{ row, parent, number: parent.number + '.1', topic: row.name }] : [];
  });
  const tier = (title: string, kind: string, items: SlideItem[]) => !!items.length && (
    <div className={`section-brief-tier section-brief-tier-${kind}`}>
      <h3>{title}</h3>
      <ul>{items.map(({ row, number, topic, parent }) => {
        const refs = [...topic.matchAll(/\[C\d+\]/gu)].map(match => match[0]).join(' ');
        return <li key={row.id}>
          <strong>{number}</strong>
          <div><a data-pyramid-item className="section-brief-ref" href={`#section-work-${row.id}`}>{plain(row.slide_title || topic).trim()}</a>
            {refs && <> {render(refs)}</>}
            {parent && <a data-pyramid-parent className="section-brief-tier-parent" href={`#section-work-${parent.row.id}`}
              title={`Supports ${plain(parent.row.slide_title || parent.topic).trim()}`}>↳ Supports {parent.number}</a>}
          </div>
        </li>;
      })}</ul>
    </div>
  );
  const citation = active && !citationsSuspended ? citations.get(active) : null;
  const bullets = (values: string[]) => !!values.length && <ul>{values.map((item, i) => <li key={i}>{render(item)}</li>)}</ul>;
  const hierarchyList = (title: string, rows: HierarchyRow[]) => !!rows.length && <>
    <h3>{title}</h3><ul>{rows.map(row => <li key={row.id}>
      <strong id={`section-work-${row.id}`}>{render(row.name)}</strong>
      {row.parent_id === 'S' ? row.id.startsWith('O') && (row.strategy_focus || corporate_strategy) && <small>Supports: {row.strategy_focus
        ? plain(row.strategy_focus) : <a href="#section-corporate-strategy">Corporate strategy</a>}</small>
        : row.parent_id && hierarchy.has(row.parent_id) && <small>Supports: {hierarchy.get(row.parent_id)}</small>}
      {row.evidence && <p>{render(row.evidence)}</p>}
    </li>)}</ul>
  </>;
  return <div className="section-brief" data-section-brief-version="2">
    <section><h2>{labels.about}</h2>
      {Object.values(brief.about).filter(Boolean).map((value, i) => <p key={i}>{render(value)}</p>)}
      {!!brief.business_performance.length && <><h3>Business performance</h3>{bullets(brief.business_performance)}</>}
      {!!brief.business_structure.length && <><h3>{labels.organisation}</h3>{bullets(brief.business_structure)}</>}
    </section>
    <section><h2>{labels.anything}</h2>
      {corporate_strategy && <p id="section-corporate-strategy">{render(corporate_strategy)}</p>}
      {hierarchyList('Objectives', strategic_objectives)}
      {hierarchyList('Programmes', programmes)}
      {hierarchyList('Initiatives', initiatives)}
      {!!brief.macro_forces.length && <><h3>{labels.macro}</h3>{bullets(brief.macro_forces)}</>}
    </section>
    {Object.values(brief.why_now).some(rows => rows.length) && <section><h2>{labels.now}</h2>
      {Object.entries(brief.why_now).filter(([, rows]) => rows.length).map(([group, rows]) => <Fragment key={group}>
        <h3>{group}</h3><ul>{rows.map((row, i) => <li key={i}><strong>{render(row.trigger)}</strong>
          {hierarchy.has(row.level_id) && <small>Work: {hierarchy.get(row.level_id)}</small>}
          <p>{render(row.why_it_matters)}</p></li>)}</ul>
      </Fragment>)}
    </section>}
    {!!(brief.why_figma.length || recommendations.length) && <section><h2>{labels.seller}</h2>
      <ul>{brief.why_figma.map((row, i) => <li key={i}>
        {hierarchy.has(row.work_id) && <strong>{hierarchy.get(row.work_id)}</strong>}
        <p>{render(row.evidence)}</p><p>{render(row.relevance)}</p>
        {row.hypothesis && <p>Hypothesis: {render(row.hypothesis)}</p>}
      </li>)}</ul>
      {recommendations}
    </section>}
    <section className="section-brief-pyramid"><h2>{labels.pyramid}</h2>
      {objectives.length ? <>
        {tier('Objectives', 'objectives', objectives)}
        {tier('Programmes', 'programmes', slideProgrammes)}
        {tier('Initiatives', 'initiatives', slideInitiatives)}
      </> : <p>No verified forward objectives.</p>}
    </section>
    {!!gaps.length && <section><h2>Research gaps</h2><ul>{renderedGaps}</ul></section>}
    {citation && <aside id="section-brief-citation" className="section-brief-citation" aria-label={`Source ${citation.number}`}>
      <div><strong>Source {citation.number}</strong><button type="button" onClick={() => setActive(null)}>Close</button></div>
      {citation.citation.sources.map((source, i) => <div key={i}>
        <a href={sourceHref(source.url)} target="_blank" rel="noreferrer">{source.title}</a>
        {source.summary && <p><small>Summary: </small>{source.summary}</p>}
        {source.excerpts.map(excerpt => <blockquote key={excerpt.evidence_id}>
          {excerpt.page && <small>PDF page {excerpt.page}</small>}{displaySourceExcerpt(excerpt.quote)}
        </blockquote>)}
      </div>)}
    </aside>}
  </div>;
}
