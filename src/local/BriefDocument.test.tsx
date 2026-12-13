import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BriefDocument from './BriefDocument';
import LocalApp from './LocalApp';

afterEach(() => vi.unstubAllGlobals());

const data = {
  pov_json: {
    company: 'Acme', about: { who_they_are: 'Acme builds design tools for teams.' },
    why_anything: { strategic_objectives: [{ objective: 'Expand design velocity', detail: 'Launch shared product systems.' }] },
    sources_used: [{ url: 'https://acme.example/report', title: 'Annual report' }],
  },
  personas_json: { matrix: { engineering: { eb: [{ name: 'Ada Lovelace', title: 'CTO' }] } } },
  hooks_json: null, value_pyramid: null, schema_version: 2, market: 'en',
};

test('renders the shared brief sections and expands contacts using the local API only', async () => {
  const fetcher = vi.fn(async () => ({ ok: true, json: async () => ({ brief: data }) }));
  vi.stubGlobal('fetch', fetcher);
  render(<BriefDocument id="job-123" />);
  const about = await screen.findByRole('button', { name: 'About' });
  expect(about.getAttribute('type')).toBe('button');
  expect(about.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(about);
  expect(about.getAttribute('aria-expanded')).toBe('true');
  expect(await screen.findByText('Acme builds design tools for teams.')).toBeTruthy();
  fireEvent.click(screen.getByText('Who to contact', { exact: false }));
  expect(screen.getByText('Ada Lovelace')).toBeTruthy();
  const contact = screen.getByRole('button', { name: /Ada Lovelace/ });
  fireEvent.keyDown(contact, { key: ' ' });
  expect(contact.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(contact, { key: 'Enter' });
  expect(contact.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(screen.getByText('Sources'));
  expect(screen.getByRole('link', { name: /Annual report/ }).getAttribute('href')).toBe('https://acme.example/report');
  fireEvent.click(screen.getByRole('button', { name: /Why Anything/ }));
  const objective = screen.getByRole('button', { name: 'Expand design velocity' });
  fireEvent.click(objective);
  expect(screen.getByText('Launch shared product systems.')).toBeTruthy();
  fireEvent.click(screen.getByText('Expand design velocity'));
  expect(objective.getAttribute('aria-expanded')).toBe('false');
  fireEvent.keyDown(objective, { key: 'Enter' });
  expect(objective.getAttribute('aria-expanded')).toBe('true');
  fireEvent.keyDown(objective, { key: ' ' });
  expect(objective.getAttribute('aria-expanded')).toBe('false');
  expect(fetcher.mock.calls).toEqual([['/api/jobs/job-123/brief.json', { headers: undefined }]]);
});

test('keeps PDF-only history and failed brief loads readable rather than showing an empty page', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: null }) })));
  const view = render(<BriefDocument id="old-job" />);
  expect(await screen.findByText(/older brief was saved as a PDF/)).toBeTruthy();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, json: async () => ({ error: 'Cannot read saved brief data. The PDF is still available.' }) })));
  view.rerender(<BriefDocument id="bad-job" />);
  expect(await screen.findByText(/Cannot read saved brief data/)).toBeTruthy();
});

test.each([['€4.969B', '€4.969B'], [null, null], [undefined, '€4.487B']])(
  'uses the PDF revenue headline %s in both desktop tiles, with legacy fallback only when omitted',
  async (revenue_headline, expected) => {
    const pov_json = {
      ...data.pov_json,
      company: 'Spotify',
      about: {
        how_they_make_money: 'Spotify posted revenue of €4.487B in the prior period. In the latest quarter it reported total revenue of €4.969B.',
      },
    };
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json, revenue_headline } }) })));
    render(<BriefDocument id="job-123" />);
    fireEvent.click(await screen.findByRole('button', { name: 'About' }));
    expect(screen.queryAllByText(/^revenue$/i)).toHaveLength(expected ? 2 : 0);
    if (expected) expect(screen.getAllByText(expected)).toHaveLength(2);
    if (revenue_headline !== undefined) expect(screen.queryAllByText('€4.487B')).toHaveLength(0);
  },
);

test.each([
  ['€2.5B', '≈ US$2.8B'],
  ['5.6B kr', undefined],
  ['USD 3.4B', undefined],
])('shows the optional USD equivalent only under the first revenue card for %s', async (revenue_headline, revenue_usd_subtext) => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, json: async () => ({ brief: { ...data, revenue_headline, revenue_usd_subtext } }),
  })));
  render(<BriefDocument id="job-123" />);
  const revenueCard = (await screen.findByText(revenue_headline)).parentElement!;
  if (revenue_usd_subtext) expect(revenueCard.textContent).toContain(revenue_usd_subtext);
  fireEvent.click(await screen.findByRole('button', { name: 'About' }));
  expect(screen.queryAllByText(/≈ US\$/)).toHaveLength(revenue_usd_subtext ? 1 : 0);
});

test('shows the installed snapshot date and measured ARR in the desktop whitespace section', async () => {
  const pov_json = {
    ...data.pov_json,
    _meta: { whitespace_data_state: 'enriched', whitespace_data_as_of: '2026-12-02T10:30:12Z' },
    whitespace_section: { current_arr: 432000, key_gaps: { governance_plus: { value: 129600 } } },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  render(<BriefDocument id="job-123" />);
  fireEvent.click(await screen.findByRole('button', { name: /Whitespace & Opportunity/ }));
  expect(screen.getByText('Data as of 2026-12-02')).toBeTruthy();
  expect(screen.getAllByText('$432,000').length).toBeGreaterThan(0);
});

test.each([[null, '—'], [0, '$0']])('renders current ARR %s as %s even without a snapshot date', async (current_arr, expected) => {
  const pov_json = {
    ...data.pov_json,
    _meta: { whitespace_data_state: 'enriched' },
    whitespace_section: { current_arr, key_gaps: { governance_plus: { value: 129600 } } },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  render(<BriefDocument id="job-123" />);
  fireEvent.click(await screen.findByRole('button', { name: /Whitespace & Opportunity/ }));
  expect(screen.getByText('CURRENT ARR').nextElementSibling?.textContent).toBe(expected);
});

test.each([true, false])('shows the Governance+ Priority badge only when prioritized (%s)', async (priority) => {
  const pov_json = {
    ...data.pov_json,
    _meta: { whitespace_data_state: 'enriched' },
    whitespace_section: { key_gaps: { governance_plus: { value: 129600, priority } } },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  render(<BriefDocument id="job-123" />);
  fireEvent.click(await screen.findByRole('button', { name: /Whitespace & Opportunity/ }));
  expect(screen.getByText('Governance+ add-on')).toBeTruthy();
  expect(Boolean(screen.queryByText('Priority'))).toBe(priority);
  expect(screen.queryByText('priority: true')).toBeNull();
});

test('completed local jobs open the in-app brief and expose an attachment download, not a PDF iframe', async () => {
  const job = { id: 'job-123', company: 'Acme', url: 'https://acme.example', status: 'complete', created_at: new Date().toISOString(), language: 'english' };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => ({ ok: true, json: async () => path.endsWith('brief.json') ? { brief: data } : job })));
  const view = render(<MemoryRouter initialEntries={['/briefs/job-123']}><LocalApp /></MemoryRouter>);
  fireEvent.click(await screen.findByText('About'));
  expect(await screen.findByText('Acme builds design tools for teams.')).toBeTruthy();
  expect(screen.getByRole('link', { name: /Download PDF/ }).getAttribute('href')).toBe('/api/jobs/job-123/brief.pdf?download=1');
  expect(view.container.querySelector('iframe')).toBeNull();
  expect(screen.getByRole('button', { name: 'Back to briefs' })).toBeTruthy();
});

test.each([
  { status: 404, configured: false, available: false },
  { status: 200, configured: false, available: true },
  { status: 200, configured: true, available: true },
  { status: 503, configured: false, available: true },
  { status: 0, configured: false, available: true },
])('Feedback navigation gates only an absent endpoint ($status, configured:$configured)', async ({ status, configured, available }) => {
  vi.stubGlobal('fetch', vi.fn(async (path: string) => ({
    ok: path !== '/api/feedback' || status === 200,
    status: path === '/api/feedback' ? status : 200,
    json: async () => path === '/api/feedback' ? (available ? { configured } : { error: 'Not found' })
      : path === '/api/jobs' ? { jobs: [], active: null } : { ready: true },
  })));
  render(<MemoryRouter initialEntries={[available ? '/briefs' : '/feedback']}><LocalApp /></MemoryRouter>);
  // An unsupported direct link safely lands on the list, without mounting the form.
  await screen.findByRole('heading', { name: 'Briefs' });
  await waitFor(() => expect(!!screen.queryByRole('button', { name: 'Feedback' })).toBe(available));
  expect(screen.queryByText(/Could not load feedback/)).toBeNull();
});

test('renders Research Deep Dive markdown links, SOURCE tags, and [n] citations as numbered badges with tooltips', async () => {
  const pov_json = {
    company: 'Monzo',
    about: { who_they_are: 'Monzo is a UK digital bank [1].' },
    sources_used: [
      {
        citation_number: 1,
        source: 'Monzo FY2026 Annual Report',
        url: 'https://monzo.com/annual-report-2026/',
        published_date: '2026-06-02',
      },
      {
        citation_number: 2,
        source: 'TechCrunch: Monzo raises £500M',
        url: 'https://techcrunch.com/2026/05/14/monzo-expansion/',
        published_date: '2026-05-14',
      },
    ],
    intel_sources: [
      {
        url: 'https://www.finextra.com/newsarticle/45102/monzo-ai-insights',
        title: 'Finextra: Monzo AI assistant',
        published_date: '2026-07-08',
      },
    ],
    distilled_intel: [
      '## 1. COMPANY SNAPSHOT',
      '- **Revenue:** Grew 48% to £1.2B ([Monzo FY2026](https://www.monzo.com/annual-report-2026?utm_source=openai)).',
      '- **Funding:** Raised £500M ([Monzo FY2026](https://monzo.com/annual-report-2026/#financials), [TechCrunch](https://techcrunch.com/2026/05/14/monzo-expansion/)).',
      '- **Risks:** Noted regulatory focus ([Monzo FY2026 Risks](https://monzo.com/annual-report-2026/#risks)).',
      '- **AI:** Launched assistant ([Finextra](https://www.finextra.com/newsarticle/45102/monzo-ai-insights)).',
      '- **Background:** Regulated UK bank [Wikipedia](https://en.wikipedia.org/wiki/Monzo_(bank)).',
      '- **Legacy:** Inline source tag [SOURCE: https://techcrunch.com/2026/05/14/monzo-expansion/] and marker [1].',
    ].join('\n'),
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  const view = render(<BriefDocument id="job-monzo" />);
  fireEvent.click(await screen.findByRole('button', { name: /Research Deep Dive/ }));

  // No raw markdown links or URLs remain visible in the rendered Deep Dive prose
  expect(view.container.textContent).not.toContain('](https://');
  expect(view.container.textContent).not.toContain('utm_source=openai');
  expect(view.container.textContent).not.toContain('[SOURCE:');

  // Numbered badges match sources_used (1, 2) and assign deterministic sequential numbers (3, 4) to extra URLs
  const badges = [...view.container.querySelectorAll('sup [role="button"]')];
  expect(badges.map(b => b.textContent)).toEqual(['1', '1', '2', '1', '3', '4', '2', '1']);

  // Clicking badge 1 (no fragment) opens the CitationTooltip for Monzo FY2026 Annual Report
  fireEvent.click(badges[0]);
  expect(screen.getByText('Monzo FY2026 Annual Report')).toBeTruthy();
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://monzo.com/annual-report-2026/');

  // Distinct #fragments on the same cited page keep the same citation number but open their own section
  fireEvent.click(badges[1]);
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://monzo.com/annual-report-2026/#financials');
  fireEvent.click(badges[3]);
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://monzo.com/annual-report-2026/#risks');

  // Clicking badge 3 opens the CitationTooltip populated from intel_sources metadata
  fireEvent.click(badges[4]);
  expect(screen.getByText('Finextra: Monzo AI assistant')).toBeTruthy();
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://www.finextra.com/newsarticle/45102/monzo-ai-insights');

  // Clicking badge 4 (balanced-paren Wikipedia URL) preserves the full URL
  fireEvent.click(badges[5]);
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://en.wikipedia.org/wiki/Monzo_(bank)');
});

test('extractSnippet does not leak unrelated text when a markdown link follows an earlier SOURCE tag', async () => {
  const pov_json = {
    company: 'Monzo',
    sources_used: [
      { citation_number: 1, source: 'Other Source', url: 'https://other.example.com/news' },
    ],
    distilled_intel: [
      '## 1. SNAPSHOT',
      '[SOURCE: https://other.example.com/news] Unrelated sentence from other source.',
      '- **AI:** Launched assistant ([Finextra](https://www.finextra.com/newsarticle/45102/monzo-ai-insights)).',
      '- **Later:** Completely unrelated paragraph [1] about something else entirely.',
    ].join('\n'),
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  const view = render(<BriefDocument id="job-snippet" />);
  fireEvent.click(await screen.findByRole('button', { name: /Research Deep Dive/ }));

  const badges = [...view.container.querySelectorAll('sup [role="button"]')];
  // badges: [1 (SOURCE), 2 (Finextra), 1 ([1])]
  fireEvent.click(badges[1]);
  const link = screen.getByRole('link', { name: /View source/ });
  expect(link.getAttribute('href')).toBe('https://www.finextra.com/newsarticle/45102/monzo-ai-insights');
  // The tooltip container should not include the unrelated later paragraph
  expect(link.closest('div')?.textContent).not.toContain('about something else entirely');
});

test('unresolved [n] markers in Deep Dive do not bind to generated URL citation numbers', async () => {
  const pov_json = {
    company: 'Monzo',
    sources_used: [
      { citation_number: 1, source: 'Monzo Report', url: 'https://monzo.com/report' },
    ],
    distilled_intel: [
      '## 1. SNAPSHOT',
      '- **AI:** Launched assistant ([Finextra](https://www.finextra.com/newsarticle/45102/monzo-ai-insights)).',
      '- **Claim:** Unresolved numeric marker [2] should stay unlinked.',
    ].join('\n'),
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  const view = render(<BriefDocument id="job-unresolved-num" />);
  fireEvent.click(await screen.findByRole('button', { name: /Research Deep Dive/ }));

  // Only the Finextra markdown link becomes a clickable badge; the raw [2] stays a plain <sup>[2]</sup>
  const clickableBadges = [...view.container.querySelectorAll('sup [role="button"]')];
  expect(clickableBadges.map(b => b.textContent)).toEqual(['2']);
  expect(view.container.textContent).toContain('[2]');
});

test('grouped Deep Dive citations preserve distinct fragment destinations on the same page', async () => {
  const pov_json = {
    company: 'Monzo',
    sources_used: [
      { citation_number: 1, source: 'Monzo FY2026 Annual Report', url: 'https://monzo.com/annual-report-2026/' },
    ],
    distilled_intel: [
      '## 1. SNAPSHOT',
      '- **Summary:** Strong growth ([Financials](https://monzo.com/annual-report-2026/#financials), [Risks](https://monzo.com/annual-report-2026/#risks), [Financials dup](https://www.monzo.com/annual-report-2026?utm_source=openai#financials)).',
    ].join('\n'),
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  const view = render(<BriefDocument id="job-grouped-fragments" />);
  fireEvent.click(await screen.findByRole('button', { name: /Research Deep Dive/ }));

  const badges = [...view.container.querySelectorAll('sup [role="button"]')];
  expect(badges.map(b => b.textContent)).toEqual(['1', '1']);

  fireEvent.click(badges[0]);
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://monzo.com/annual-report-2026/#financials');
  fireEvent.click(badges[1]);
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://monzo.com/annual-report-2026/#risks');
});

test('renders Research Deep Dive markdown tables with inline citations, fragments, escaped pipes, and keeps plain pipes as prose', async () => {
  const pov_json = {
    company: 'Northstar',
    sources_used: [
      {
        citation_number: 1,
        source: 'Northstar Product Guide',
        url: 'https://northstar.example/products/',
      },
    ],
    distilled_intel: [
      '## 1. DIGITAL PRODUCT PORTFOLIO',
      '### Core Surfaces',
      '| Product | Platform | Notes |',
      '| :--- | :---: | ---: |',
      '| **Northstar Mobile** | iOS \\| Android | Consumer app ([Mobile](https://northstar.example/products/#mobile)) |',
      '| Northstar Studio | Web | Creator portal [SOURCE: https://northstar.example/studio] [1] |',
      '- Follow-up note | A | B | C | D (immediately after table, not a row)',
      '',
      'Platforms supported: Web | Mobile | Desktop (plain prose, not a table).',
    ].join('\n'),
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ brief: { ...data, pov_json } }) })));
  const view = render(<BriefDocument id="job-deep-dive-table" />);
  fireEvent.click(await screen.findByRole('button', { name: /Research Deep Dive/ }));

  // Table renders as HTML <table> with headers and body rows, not raw pipes/dashes
  const table = view.container.querySelector('table');
  expect(table).not.toBeNull();
  expect(view.container.textContent).not.toContain('| :--- |');
  expect(view.container.textContent).not.toContain('| Product |');
  expect(view.container.textContent).not.toContain('[SOURCE:');

  const headers = [...table!.querySelectorAll<HTMLTableCellElement>('thead th')];
  expect(headers.map(h => h.textContent)).toEqual(['Product', 'Platform', 'Notes']);
  expect(headers[1].style.textAlign).toBe('center');
  expect(headers[2].style.textAlign).toBe('right');

  const rows = [...table!.querySelectorAll('tbody tr')];
  expect(rows).toHaveLength(2);
  const firstRowCells = [...rows[0].querySelectorAll('td')];
  expect(firstRowCells[0].querySelector('strong')?.textContent).toBe('Northstar Mobile');
  expect(firstRowCells[1].textContent).toBe('iOS | Android');

  // Inline citations inside table cells still resolve to clickable numbered badges with preserved fragments
  const badges = [...table!.querySelectorAll('sup [role="button"]')];
  expect(badges.map(b => b.textContent)).toEqual(['1', '2', '1']);
  fireEvent.click(badges[0]);
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://northstar.example/products/#mobile');
  fireEvent.click(badges[1]);
  expect(screen.getByRole('link', { name: /View source/ }).getAttribute('href')).toBe('https://northstar.example/studio');

  // Immediate bullet with pipes after the table is not swallowed or truncated
  expect(view.container.textContent).toContain('Follow-up note | A | B | C | D (immediately after table, not a row)');
  expect(table!.textContent).not.toContain('Follow-up note');

  // Plain prose with pipes outside a table is preserved as prose
  expect(view.container.textContent).toContain('Platforms supported: Web | Mobile | Desktop (plain prose, not a table).');
});
