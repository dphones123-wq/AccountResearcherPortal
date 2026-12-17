import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, test } from 'vitest';
import { BriefContent } from './BriefContent';

const brief = {
  about: { who_they_are: 'Versioned overview [C1]' },
  business_performance: [], business_structure: [], macro_forces: [], why_figma: [],
  why_anything: { strategic_objectives: [], programmes: [], initiatives: [] },
  why_now: {},
};
const section_brief = {
  version: 2, brief, value_pyramid: { objective_topics: [] },
  source_trail: [{ claim_id: 'C1', sources: [{ url: 'https://issuer.example/report', title: 'Issuer report',
    excerpts: [{ evidence_id: 'E1', page: 7, quote: 'Original report[10] [1]text' },
      { evidence_id: 'E2', quote: 'Evidence [10] [1] cites [2025] UKSC 1.' },
      { evidence_id: 'E3', quote: 'Profit rose.[1] FY 2025 guidance is unchanged.' }] }] }],
};

test('renders the versioned sections and opens a page-specific citation', () => {
  render(<BriefContent pov={{ section_brief }} personas={null} />);
  expect(screen.getByText('Versioned overview')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Source 1' }));
  expect(screen.getByRole('link', { name: 'Issuer report' }).getAttribute('href')).toBe('https://issuer.example/report');
  expect(screen.getByText('PDF page 7')).toBeTruthy();
  expect(screen.getByText('Original report text')).toBeTruthy();
  expect(screen.getByText('Evidence cites [2025] UKSC 1.')).toBeTruthy();
  expect(screen.getByText('Profit rose. FY 2025 guidance is unchanged.')).toBeTruthy();
});

test('uses the legacy view for absent and unsupported packet versions', () => {
  const about = { who_they_are: 'Legacy company description' };
  const { container, rerender } = render(<BriefContent pov={{ about }} personas={null} />);
  const legacy = container.innerHTML;
  rerender(<BriefContent pov={{ about, section_brief: { ...section_brief, version: 3 } }} personas={null} />);
  expect(container.innerHTML).toBe(legacy);
  expect(container.querySelector('[data-section-brief-version]')).toBeNull();
});

test('keeps organisational details and displays only verified objectives in the pyramid', () => {
  const pov = {
    section_brief,
    org_structure: { structure_type: 'divisional', divisions: [{ name: 'Unit A' }, { name: 'Unit B' }] },
    digital_products: [{ product: 'Account app' }],
    executives: [{ name: 'Named executive' }],
    technology_partnerships: [{ partner: 'Named partner' }],
  };
  render(<BriefContent pov={pov} personas={null}
    valuePyramid={{ corporate_objectives: [{ objective: 'Unchecked legacy objective' }] }} />);
  expect(screen.getAllByText('Organisational Structure').length).toBeGreaterThan(0);
  for (const title of [/Digital Products/, /Key Executives/, /Technology Partnerships/]) {
    fireEvent.click(screen.getByRole('button', { name: title }));
  }
  expect(screen.getByText('Account app')).toBeTruthy();
  expect(screen.getByText('Named executive')).toBeTruthy();
  expect(screen.getByText('Named partner')).toBeTruthy();
  expect(screen.getByText('No verified forward objectives.')).toBeTruthy();
  expect(screen.queryByText('Unchecked legacy objective')).toBeNull();
});

test('clears an open citation when the mobile actions sheet opens', () => {
  const pov = { section_brief };
  const { rerender } = render(<BriefContent pov={pov} personas={null} />);
  fireEvent.click(screen.getByRole('button', { name: 'Source 1' }));
  expect(screen.getByRole('complementary', { name: 'Source 1' })).toBeTruthy();
  rerender(<BriefContent pov={pov} personas={null} citationsSuspended />);
  expect(screen.queryByRole('complementary', { name: 'Source 1' })).toBeNull();
  rerender(<BriefContent pov={pov} personas={null} />);
  expect(screen.queryByRole('complementary', { name: 'Source 1' })).toBeNull();
});

test('opens all cited sources from one recommendation marker', () => {
  const { container } = render(<BriefContent pov={{ section_brief,
    distilled_intel: '[SOURCE: https://issuer.example/source] The product teams use prototypes to align on new workflows.\n- A neighbouring claim does not belong to this source.',
    why_figma: { primary_products: [
    { product: 'Figma Make', relevance: 'Prototype with product managers [7] [8][7]' },
  ] }, sources_used: [{ citation_number: 7, url: 'https://issuer.example/source', title: 'Product evidence' },
    { citation_number: 8, url: 'https://issuer.example/second', title: 'Other evidence',
      description: 'The design team tested these workflows with customers.' }] }} personas={null} />);
  expect(container.querySelectorAll('section button[aria-controls="section-brief-citation"]')).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: '7' }));
  expect(screen.getByRole('link', { name: 'Product evidence' }).getAttribute('href')).toBe('https://issuer.example/source');
  expect(screen.getByRole('link', { name: 'Other evidence' }).getAttribute('href')).toBe('https://issuer.example/second');
  expect(screen.getByText('The product teams use prototypes to align on new workflows.')).toBeTruthy();
  expect(screen.getByText('The design team tested these workflows with customers.')).toBeTruthy();
  expect(screen.queryByText(/neighbouring claim/)).toBeNull();
  expect(screen.getAllByText('Summary:')).toHaveLength(2);
  expect(container.querySelector('#section-brief-citation blockquote')).toBeNull();
});

test('shows stored gaps as a fallback and strategy focus without a strategy summary', () => {
  const packet = { ...section_brief, brief: { ...brief, research_gaps: [], why_anything: {
    ...brief.why_anything, strategic_objectives: [{ id: 'O1', name: 'Objective', parent_id: 'S', strategy_focus: 'Self-service' }],
  } } };
  const pov = { section_brief: packet, research_gaps: ['Stored gap'] };
  const { rerender } = render(<BriefContent pov={pov} personas={null} />);
  expect(screen.getByText('Stored gap')).toBeTruthy();
  expect(screen.getByText('Supports: Self-service')).toBeTruthy();
  rerender(<BriefContent pov={{ ...pov, section_brief: { ...packet, brief: { ...packet.brief, research_gaps: ['Packet gap'] } } }} personas={null} />);
  expect(screen.queryByText('Stored gap')).toBeNull();
  expect(screen.getByText('Packet gap')).toBeTruthy();
});

test('renders the strategy focus and one reference per claim across the versioned sections', () => {
  const cited = 'A distinct claim [C1]';
  const { container } = render(<BriefContent pov={{ why_figma: { primary_products: [
    { product: 'Figma Make', relevance: 'Prototype with product managers' },
    { product: 'Figma Advisory Services', relevance: 'Help standardise a design system' },
  ] }, section_brief: {
    ...section_brief,
    brief: { ...brief, business_performance: [cited], business_structure: [cited], macro_forces: [cited],
      why_anything: { ...brief.why_anything, corporate_strategy: 'Full strategy text',
        strategic_objectives: [{ id: 'O1', name: cited, parent_id: 'S', strategy_focus: 'Digital self-service' },
          { id: 'O2', name: 'Second objective', parent_id: 'S' }],
        programmes: [{ id: 'P1', name: 'Platform rollout', parent_id: 'S' },
          { id: 'P2', name: 'Linked rollout of the full customer platform across multiple regions and products',
            slide_title: 'Linked rollout', parent_id: 'O2' }],
        initiatives: [{ id: 'I1', name: 'Pilot rollout to the first market with manual review and reporting', parent_id: 'P2' }] },
      why_now: { 'Internal commitments': [{ level_id: 'O1', trigger: cited, why_it_matters: cited }] },
      why_figma: [{ work_id: 'O1', evidence: cited, relevance: cited, hypothesis: cited }],
      research_gaps: [cited] },
    value_pyramid: { objective_topics: [{ objective_id: 'O1', topic: 'Short slide topic [C2]', supporting_work: cited, product_scale: cited }] },
    source_trail: [...section_brief.source_trail, { claim_id: 'C2', sources: [{
      title: 'Slide source', url: 'https://example.com/slide', excerpts: [],
    }] }],
  } }} personas={null} />);
  expect(screen.getByText('Supports: Digital self-service')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Corporate strategy' }).getAttribute('href')).toBe('#section-corporate-strategy');
  const whyAnything = screen.getByRole('heading', { name: 'Why Anything' }).closest('section')!;
  expect(within(whyAnything).getByText('Platform rollout').closest('li')?.textContent).not.toContain('Supports:');
  expect(screen.getByText('Supports: Second objective')).toBeTruthy();
  const pyramid = screen.getByRole('heading', { name: 'Value Pyramid' }).closest('section')!;
  const headings = within(pyramid).getAllByRole('heading').map(heading => heading.textContent);
  expect(headings).toEqual(['Value Pyramid', 'Objectives', 'Programmes', 'Initiatives']);
  expect(within(pyramid).getByRole('link', { name: 'Linked rollout' }).getAttribute('href')).toBe('#section-work-P2');
  expect(within(pyramid).getByRole('link', { name: '↳ Supports 2' }).getAttribute('href')).toBe('#section-work-O2');
  expect(within(pyramid).getByRole('link', { name: '↳ Supports 2.1' }).getAttribute('href')).toBe('#section-work-P2');
  expect(within(pyramid).getByRole('link', { name: 'Pilot rollout to the first market with manual review and reporting' })).toBeTruthy();
  expect(within(pyramid).getByRole('link', { name: 'Second objective' })).toBeTruthy();
  expect(within(pyramid).getByRole('link', { name: 'Short slide topic' }).getAttribute('href')).toBe('#section-work-O1');
  expect(within(pyramid).queryByText('Platform rollout')).toBeNull();
  expect(within(pyramid).queryByText('A distinct claim')).toBeNull();
  fireEvent.click(within(pyramid).getByRole('button', { name: 'Source 2' }));
  expect(screen.getByRole('link', { name: 'Slide source' })).toBeTruthy();
  expect(screen.getByText('Prototype with product managers')).toBeTruthy();
  expect(screen.getByText('Help standardise a design system')).toBeTruthy();
  expect(screen.getAllByText('Full strategy text')).toHaveLength(1);
  const sections = [...container.querySelectorAll('[data-section-brief-version] section')];
  expect(sections).toHaveLength(6);
  for (const section of sections) expect(section.textContent).not.toMatch(/\[\d+\]\s*\[\d+\]/);
});
