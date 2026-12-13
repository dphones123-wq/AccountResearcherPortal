import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BriefContent } from './BriefContent';

const pov = {
  why_figma: {
    primary_products: [{ product: 'Dev Mode', relevance: 'Documented handoff friction' }],
    unlinked_products: [{ product: 'Figma Make', relevance: 'Explore prototyping' }],
  },
};

afterEach(cleanup);

describe('Why Figma product groups', () => {
  it('shows the linked group first and labels unlinked products on desktop', () => {
    const { container } = render(<BriefContent pov={pov} personas={null} showDiscoveryProducts />);
    fireEvent.click(screen.getByRole('button', { name: /Why Figma/ }));
    expect(container.textContent).toMatch(/Linked to a cited workflow pain.*Dev Mode.*Not yet linked to a specific pain we found.*Figma Make/);
  });

  it('keeps the original hosted presentation even if the data contains unlinked products', () => {
    const { container } = render(<BriefContent pov={pov} personas={null} />);
    fireEvent.click(screen.getByRole('button', { name: /Why Figma/ }));
    expect(container.textContent).toContain('Dev Mode');
    expect(container.textContent).not.toMatch(/Linked to a cited workflow pain|Not yet linked to a specific pain we found|Explore prototyping/);
  });
});
