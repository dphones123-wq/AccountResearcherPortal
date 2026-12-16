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
