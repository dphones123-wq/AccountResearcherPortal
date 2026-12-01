import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import Meetings from './Meetings';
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
test('starts a blank new meeting after a successful submission', async () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => ({ ok: true, json: async () => url === '/api/meetings' && init?.method !== 'POST' ? { meetings: [record] } : record })));
  mount(); await screen.findByRole('button', { name: 'Generate meeting brief' });
  for (const [label, value] of [[/^Company$/, 'Monzo'], [/Company website/, 'monzo.com'], [/^Executive$/, 'Matej Pfajfar'], [/Meeting date and time/, '2099-01-01T12:00'], [/What do you want to learn/, 'Understand priorities']] as const) fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fireEvent.click(screen.getByRole('button', { name: 'Generate meeting brief' }));
  await screen.findByRole('link', { name: 'Download brief' });
  fireEvent.click(screen.getByRole('link', { name: 'New meeting' }));
  for (const label of [/^Company$/, /Company website/, /^Executive$/, /Meeting date and time/, /What do you want to learn/]) expect(screen.getByLabelText(label)).toHaveProperty('value', '');
});
