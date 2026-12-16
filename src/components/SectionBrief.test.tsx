import { fireEvent, render, screen } from '@testing-library/react';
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
    excerpts: [{ evidence_id: 'E1', page: 7, quote: 'Original report text' }] }] }],
};

test('renders the versioned sections and opens a page-specific citation', () => {
  render(<BriefContent pov={{ section_brief }} personas={null} />);
  expect(screen.getByText('Versioned overview')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Source 1' }));
  expect(screen.getByRole('link', { name: 'Issuer report' }).getAttribute('href')).toBe('https://issuer.example/report');
  expect(screen.getByText('PDF page 7')).toBeTruthy();
  expect(screen.getByText('Original report text')).toBeTruthy();
});

test('uses the legacy view for absent and unsupported packet versions', () => {
  const about = { who_they_are: 'Legacy company description' };
  const { container, rerender } = render(<BriefContent pov={{ about }} personas={null} />);
  const legacy = container.innerHTML;
  rerender(<BriefContent pov={{ about, section_brief: { ...section_brief, version: 3 } }} personas={null} />);
  expect(container.innerHTML).toBe(legacy);
  expect(container.querySelector('[data-section-brief-version]')).toBeNull();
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

test('opens the cited source for a recommendation alongside the versioned sections', () => {
  render(<BriefContent pov={{ section_brief, why_figma: { primary_products: [
    { product: 'Figma Make', relevance: 'Prototype with product managers [7]' },
  ] }, sources_used: [{ citation_number: 7, url: 'https://issuer.example/source', title: 'Product evidence' }] }} personas={null} />);
  fireEvent.click(screen.getByRole('button', { name: '7' }));
  expect(screen.getByRole('link', { name: /view source/i }).getAttribute('href')).toBe('https://issuer.example/source');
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
        strategic_objectives: [{ id: 'O1', name: cited, parent_id: 'S', strategy_focus: 'Digital self-service' }],
        programmes: [{ id: 'P1', name: 'Platform rollout', parent_id: 'S' }] },
      why_now: { 'Internal commitments': [{ level_id: 'O1', trigger: cited, why_it_matters: cited }] },
      why_figma: [{ work_id: 'O1', evidence: cited, relevance: cited, hypothesis: cited }],
      research_gaps: [cited] },
    value_pyramid: { objective_topics: [{ objective_id: 'O1', topic: cited, supporting_work: cited, product_scale: cited }] },
  } }} personas={null} />);
  expect(screen.getByText('Supports: Digital self-service')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Corporate strategy' }).getAttribute('href')).toBe('#section-corporate-strategy');
  expect(screen.getByText('Prototype with product managers')).toBeTruthy();
  expect(screen.getByText('Help standardise a design system')).toBeTruthy();
  expect(screen.getAllByText('Full strategy text')).toHaveLength(1);
  const sections = [...container.querySelectorAll('[data-section-brief-version] section')];
  expect(sections).toHaveLength(6);
  for (const section of sections) expect(section.textContent).not.toMatch(/\[\d+\]\s*\[\d+\]/);
});
