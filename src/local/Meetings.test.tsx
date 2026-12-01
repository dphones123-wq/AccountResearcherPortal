import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Meetings from './Meetings';
beforeEach(() => sessionStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const input = { company: 'Example Company', website: 'https://example.com', executive: 'Alex Example', meeting_at: '2099-01-01T12:00:00Z', objective: 'Product strategy' };
const record = { id: 'test-meeting', input, status: 'complete', created_at: '2030-01-01T00:00:00Z', brief: {
  meeting: input, vendor: 'Figma', generated_at: '2030-01-01T00:00:00Z',
  sections: [{ title: 'Meeting angles', items: [{ text: 'Test this need in discovery.', kind: 'inference', source_ids: [1] }] }], quotes: [], gaps: ['Identity is not confirmed.'], sources: [{ id: 1, title: 'Company evidence', url: 'https://example.com/news', date: null }],
} };
function mount(path = '/meetings', ready = true) {
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/meetings" element={<Meetings ready={ready} />} /><Route path="/meetings/:id" element={<Meetings ready={ready} />} /></Routes></MemoryRouter>);
}
test('requires configured keys and shows the first-use empty state', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ meetings: [] }) })));
  mount('/meetings', false);
  expect(await screen.findByText('No meeting briefs yet')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Generate meeting brief' })).toHaveProperty('disabled', true);
  expect(screen.getByRole('link', { name: 'Setup' })).toBeTruthy();
});
test('sends a timezone-qualified time and retains form input on failure', async () => {
  const fetcher = vi.fn(async (_url: string, init?: RequestInit) => ({ ok: init?.method !== 'POST', json: async () => init?.method === 'POST' ? { error: 'Wait for the current account brief to finish' } : { meetings: [] } }));
  vi.stubGlobal('fetch', fetcher); mount(); await screen.findByText('No meeting briefs yet');
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Example Company' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'example.com' } });
  fireEvent.change(screen.getByLabelText('Executive'), { target: { value: 'Alex Example' } });
  fireEvent.change(screen.getByLabelText(/Meeting date and time/), { target: { value: '2099-01-01T12:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate meeting brief' }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Wait for the current account brief to finish');
  const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST')!;
  expect(JSON.parse(String(post[1]?.body)).meeting_at).toMatch(/Z$/);
  expect(screen.getByLabelText('Executive')).toHaveProperty('value', 'Alex Example');
});
test('renders evidence gaps, labeled hypotheses, citations and a download', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => url === '/api/meetings' ? { meetings: [record] } : record })));
  mount('/meetings/test-meeting');
  expect(await screen.findByText('Identity is not confirmed.')).toBeTruthy();
  expect(screen.getByText('Hypothesis')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Source 1' }).getAttribute('href')).toBe('#meeting-source-1');
  expect(screen.getByRole('link', { name: 'Company evidence' }).getAttribute('href')).toBe('https://example.com/news');
  expect(screen.getByRole('link', { name: 'Download brief' }).getAttribute('href')).toBe('/api/meetings/test-meeting/brief.md');
});
test('renders v2 preparation order, numbered questions, seller proof and distinct speaker evidence', async () => {
  const item = { text: 'Which bounded next step would be useful?', kind: 'question', source_ids: [] };
  const completed = { ...record, brief: { ...record.brief, schema_version: 2, sections: [
    { title: 'Goal for the call', items: [item] }, { title: 'Who they are', items: [{ ...item, text: 'Public career background.' }] },
    { title: 'Questions to ask, ranked', items: Array.from({ length: 5 }, (_, i) => ({ ...item, text: `Ranked question ${i + 1}?` })) },
    { title: 'Two angles', items: [{ ...item, kind: 'inference', text: 'Test design-to-development fit.' }] },
    { title: 'Proof to bring', items: [{ ...item, kind: 'fact', text: 'A vendor-reported result.', source_ids: [1], proof: { customer: 'Approved Figma customer', attribution: 'Vendor-pack claim; not independently verified.', source_urls: ['https://figma.com/customers/example', 'javascript:alert(1)'] } }] },
    { title: 'Executive talks and podcasts', items: [{ ...item, text: 'Executive keynote and a practical question.', source_ids: [1], appearance: { speakers: ['Alex Example'], relation: 'executive', basis: 'chapters', timestamp: '18:22' } }] },
    { title: 'Other company talks', items: [{ ...item, text: 'An unconfirmed company clip, not attributed to the executive.', appearance: { speakers: [], relation: 'uncertain', basis: 'metadata', timestamp: null } }] },
    { title: 'Recent company signals', items: [{ ...item, kind: 'gap', text: 'No supported recent signal.' }] },
  ] } };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => url === '/api/meetings' ? { meetings: [completed] } : completed })));
  mount('/meetings/test-meeting');
  await screen.findByRole('heading', { name: 'Goal for the call' });
  const questions = screen.getByRole('heading', { name: 'Questions to ask, ranked' });
  expect(questions.nextElementSibling?.tagName).toBe('OL');
  expect(questions.nextElementSibling?.children).toHaveLength(5);
  expect(screen.getByRole('heading', { name: 'Proof to bring (Figma)' })).toBeTruthy();
  expect(screen.getByRole('table').textContent).toContain('Approved Figma customer');
  expect(screen.getByRole('link', { name: 'Case study' }).getAttribute('href')).toBe('https://figma.com/customers/example');
  expect(screen.getAllByRole('link').some(a => a.getAttribute('href')?.startsWith('javascript:'))).toBe(false);
  expect(screen.getByText('Alex Example · chapters · 18:22')).toBeTruthy();
  expect(screen.getByText('Speaker unconfirmed · metadata')).toBeTruthy();
  expect(screen.getByText('Evidence gap')).toBeTruthy();
  const headings = screen.getAllByRole('heading', { level: 2 }).map(h => h.textContent);
  expect(headings.indexOf('Recent company signals')).toBeLessThan(headings.indexOf('Evidence gaps'));
  expect(screen.getByText(/invite, attendees and seller-side participants are not verified/)).toBeTruthy();
});
test('starts a blank new meeting after a successful submission', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, json: async () => url === '/api/meetings' && init?.method !== 'POST' ? { meetings: [record] } : record })));
  mount(); await screen.findByRole('button', { name: 'Generate meeting brief' });
  for (const [label, value] of [[/^Company$/, 'Monzo'], [/Company website/, 'monzo.com'], [/^Executive$/, 'Matej Pfajfar'], [/Meeting date and time/, '2099-01-01T12:00'], [/What do you want to learn/, 'Understand priorities']] as const) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate meeting brief' }));
  await screen.findByRole('link', { name: 'Download brief' });
  fireEvent.click(screen.getByRole('link', { name: 'New meeting' }));
  await waitFor(() => expect(screen.queryByText('Loading meetings…')).toBeNull());
  for (const label of [/^Company$/, /Company website/, /^Executive$/, /Meeting date and time/, /What do you want to learn/]) expect(screen.getByLabelText(label)).toHaveProperty('value', '');
});

const executives = { executives: [{ name: 'Matej Pfajfar', title: 'Group Chief Technology Officer' }, { name: 'Andy Smart', title: 'Group Chief Product Officer' }], brief: { id: 'saved-monzo', company: 'Monzo', website: 'https://monzo.com', finished_at: '2030-01-01' } };
test('searches saved executives by role, supports keyboard selection and submits the selected person', async () => {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, json: async () => url.startsWith('/api/meeting-executives?') ? executives : init?.method === 'POST' || url !== '/api/meetings' ? record : { meetings: [] } }));
  vi.stubGlobal('fetch', fetcher); mount(); await screen.findByText('No meeting briefs yet');
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Monzo' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'monzo.com' } });
  await screen.findByText(/Choose from your saved brief/);
  const executive = screen.getByRole('combobox', { name: 'Executive' });
  fireEvent.click(screen.getByRole('button', { name: 'Show executives from saved brief' }));
  expect(screen.getAllByRole('option')).toHaveLength(2);
  fireEvent.keyDown(executive, { key: 'Tab' }); expect(screen.queryByRole('listbox')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Show executives from saved brief' }));
  fireEvent.keyDown(executive, { key: 'Escape' }); expect(screen.queryByRole('listbox')).toBeNull();
  fireEvent.change(screen.getByLabelText(/Meeting date and time/), { target: { value: '2099-01-01T12:00' } });
  fireEvent.change(executive, { target: { value: 'Technology' } });
  expect(screen.getAllByRole('option')).toHaveLength(1);
  expect(fireEvent.keyDown(executive, { key: 'Enter' })).toBe(false);
  expect(executive).toHaveProperty('value', 'Technology');
  expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(false);
  fireEvent.keyDown(executive, { key: 'ArrowDown' }); fireEvent.keyDown(executive, { key: 'Enter' });
  expect(executive).toHaveProperty('value', 'Matej Pfajfar, Group Chief Technology Officer');
  expect(screen.queryByRole('listbox')).toBeNull();
  expect(screen.getByRole('link', { name: 'View account brief' }).getAttribute('href')).toBe('/api/jobs/saved-monzo/brief.pdf');
  fireEvent.change(screen.getByLabelText(/Meeting date and time/), { target: { value: '2099-01-01T12:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate meeting brief' }));
  await screen.findByRole('link', { name: 'Download brief' });
  expect(JSON.parse(String(fetcher.mock.calls.find(([, init]) => init?.method === 'POST')![1]?.body)).executive).toBe('Matej Pfajfar, Group Chief Technology Officer');
});

test('keeps manual entry available if saved executives cannot be loaded', async () => {
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => ({ ok: url === '/api/meetings' && init?.method !== 'POST', json: async () => init?.method === 'POST' ? { error: 'Fixture submit stopped' } : { meetings: [] } }));
  vi.stubGlobal('fetch', fetcher); mount(); await screen.findByText('No meeting briefs yet');
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Monzo' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'monzo.com' } });
  await screen.findByText(/Could not load saved executives/);
  fireEvent.change(screen.getByRole('combobox', { name: 'Executive' }), { target: { value: 'Someone not in the brief' } });
  fireEvent.change(screen.getByLabelText(/Meeting date and time/), { target: { value: '2099-01-01T12:00' } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate meeting brief' }));
  await screen.findByRole('alert');
  expect(JSON.parse(String(fetcher.mock.calls.find(([, init]) => init?.method === 'POST')![1]?.body)).executive).toBe('Someone not in the brief');
});

test('scrolls the keyboard-highlighted executive into view in a long roster', async () => {
  const roster = { ...executives, executives: Array.from({ length: 20 }, (_, index) => ({ name: `Executive ${index}`, title: 'Chief Technology Officer' })) };
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => url.startsWith('/api/meeting-executives?') ? roster : { meetings: [] } })));
  mount(); await screen.findByText('No meeting briefs yet');
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Monzo' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'monzo.com' } });
  await screen.findByText(/Choose from your saved brief/);
  fireEvent.click(screen.getByRole('button', { name: 'Show executives from saved brief' }));
  const target = screen.getAllByRole('option')[15]; target.scrollIntoView = vi.fn();
  for (let index = 0; index < 16; index++) fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
  expect(target.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  expect(screen.getByRole('combobox').getAttribute('aria-activedescendant')).toBe(target.id);
});

test('never replaces a selected or manually typed executive on Enter without an explicit highlight', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => url.startsWith('/api/meeting-executives?') ? executives : { meetings: [] } })));
  mount(); await screen.findByText('No meeting briefs yet');
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Monzo' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'monzo.com' } });
  await screen.findByText(/Choose from your saved brief/);
  const executive = screen.getByRole('combobox');
  fireEvent.click(screen.getByRole('button', { name: 'Show executives from saved brief' }));
  fireEvent.click(screen.getByRole('option', { name: /Andy Smart/ }));
  fireEvent.blur(executive); fireEvent.focus(executive);
  expect(fireEvent.keyDown(executive, { key: 'Enter' })).toBe(false);
  expect(executive).toHaveProperty('value', 'Andy Smart, Group Chief Product Officer');
  fireEvent.change(executive, { target: { value: 'Matej' } });
  expect(fireEvent.keyDown(executive, { key: 'Enter' })).toBe(false);
  expect(executive).toHaveProperty('value', 'Matej');
  expect(fireEvent.keyDown(executive, { key: 'Enter' })).toBe(false);
});

test('does not intercept IME confirmation or select an executive while composing a name', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => url.startsWith('/api/meeting-executives?') ? executives : { meetings: [] } })));
  mount(); await screen.findByText('No meeting briefs yet');
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Monzo' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'monzo.com' } });
  await screen.findByText(/Choose from your saved brief/);
  const executive = screen.getByRole('combobox');
  for (const composing of [{ isComposing: true }, { keyCode: 229 }]) {
    fireEvent.change(executive, { target: { value: 'Mate' } });
    fireEvent.keyDown(executive, { key: 'ArrowDown' });
    expect(fireEvent.keyDown(executive, { key: 'Enter', ...composing })).toBe(true);
    expect(executive).toHaveProperty('value', 'Mate');
    expect(screen.getByRole('listbox')).toBeTruthy();
  }
});


test('clears the executive on company changes and ignores stale lookups', async () => {
  let finishOld: (value: unknown) => void = () => {};
  let oldRequested = false;
  vi.stubGlobal('fetch', vi.fn(async (url: string) => ({ ok: true, json: async () => {
    if (!url.startsWith('/api/meeting-executives?')) return { meetings: [] };
    if (new URL(url, 'http://localhost').searchParams.get('company') === 'Monzo') { oldRequested = true; return new Promise(resolve => { finishOld = resolve; }); }
    return { executives: [{ name: 'Other Executive', title: 'CTO' }], brief: { ...executives.brief, company: 'Other Company' } };
  } })));
  mount(); await screen.findByText('No meeting briefs yet');
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Monzo' } });
  fireEvent.change(screen.getByLabelText(/Company website/), { target: { value: 'monzo.com' } });
  await waitFor(() => expect(oldRequested).toBe(true));
  fireEvent.change(screen.getByLabelText('Executive'), { target: { value: 'Previous Executive' } });
  fireEvent.change(screen.getByLabelText('Company'), { target: { value: 'Other Company' } });
  expect(screen.getByLabelText('Executive')).toHaveProperty('value', '');
  await screen.findByText(/Choose from your saved brief/);
  finishOld(executives);
  fireEvent.click(screen.getByRole('button', { name: 'Show executives from saved brief' }));
  expect(screen.getByRole('option', { name: /Other Executive/ })).toBeTruthy();
  expect(screen.queryByRole('option', { name: /Matej/ })).toBeNull();
});

test('restores all draft fields after source-brief navigation and clears them after successful submission', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, json: async () => url.startsWith('/api/meeting-executives?') ? executives : init?.method === 'POST' || url !== '/api/meetings' ? record : { meetings: [] } })));
  mount(); await screen.findByText('No meeting briefs yet');
  const fields = [[/^Company$/, 'Monzo'], [/^Company website/, 'monzo.com'], [/^Executive$/, 'Matej Pfajfar, Group Chief Technology Officer'], [/^Meeting date and time/, '2099-01-01T12:00'], [/What do you want to learn/, 'Understand technology priorities']] as const;
  for (const [label, value] of fields) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  await screen.findByRole('link', { name: 'View account brief' });
  // Model a full document navigation, rather than keeping React state mounted.
  cleanup(); mount(); await screen.findByText('No meeting briefs yet');
  for (const [label, value] of fields) expect(screen.getByLabelText(label)).toHaveProperty('value', value);
  fireEvent.click(screen.getByRole('button', { name: 'Generate meeting brief' }));
  await screen.findByRole('link', { name: 'Download brief' });
  cleanup(); mount(); await screen.findByText('No meeting briefs yet');
  for (const [label] of fields) expect(screen.getByLabelText(label)).toHaveProperty('value', '');
});
