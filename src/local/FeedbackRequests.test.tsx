import { afterEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import FeedbackRequests from './FeedbackRequests';
import Changelog from './Changelog';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const id = 'b71a62d8-b4a0-4f57-91c9-39de38bf7413';
const timestamp = '2026-12-03T07:00:00.000Z';
const item = { feedback_id: id, type: 'bug', message: 'Private report about a customer.', status: 'shipped', category: 'bug',
  created_at: timestamp, updated_at: timestamp, status_changed_at: timestamp, unread: true, duplicate_of: null, changelog_id: 'feedback-retry' };
const entry = { id: 'feedback-retry', version: '1.0.9', published_at: timestamp, title: 'Better feedback retry', body: 'Retry without creating duplicate reports.' };
const response = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });

test('shows private request status/reference and a shipped link, not internal data', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => response({ requests: [{ ...item, work_reference: 'internal-work', attachment: { key: 'private-r2-key' } }], next_cursor: null })));
  render(<MemoryRouter><FeedbackRequests /></MemoryRouter>);
  expect(await screen.findByText(item.message)).toBeTruthy();
  expect(screen.getByText(id)).toBeTruthy(); expect(screen.getByText('Shipped')).toBeTruthy();
  expect(screen.getByRole('link', { name: 'See this change in What’s new' }).getAttribute('href')).toBe('/changelog#feedback-retry');
  expect(screen.getByText('New update')).toBeTruthy();
  expect(screen.queryByText('internal-work')).toBeNull(); expect(screen.queryByText('private-r2-key')).toBeNull();
});

test('seen includes the update version and reloads server truth rather than hiding concurrent updates', async () => {
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => response(init?.method === 'POST' ? { seen: true } : { requests: [item], next_cursor: null }));
  vi.stubGlobal('fetch', fetcher); render(<MemoryRouter><FeedbackRequests /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark update as read' }));
  await waitFor(() => expect(fetcher.mock.calls.length).toBe(3));
  const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST')!;
  expect(post[0]).toBe('/api/feedback/seen');
  expect(JSON.parse(String(post[1]?.body))).toEqual({ feedback_ids: [id], seen_before: { [id]: timestamp } });
  expect(screen.getByText('New update')).toBeTruthy();
});

test('transient refresh errors retain history while authentication failures clear private history', async () => {
  let code = 200;
  vi.stubGlobal('fetch', vi.fn(async () => response(code === 200 ? { requests: [item], next_cursor: null } : { error: code === 403 ? 'Sign in again.' : 'Try again.' }, code)));
  render(<MemoryRouter><FeedbackRequests /></MemoryRouter>); await screen.findByText(item.message);
  code = 503; fireEvent.click(screen.getByRole('button', { name: 'Refresh requests' }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Try again.');
  expect(screen.getByText(item.message)).toBeTruthy();
  code = 403; fireEvent.click(screen.getByRole('button', { name: 'Refresh requests' }));
  await waitFor(() => expect(screen.queryByText(item.message)).toBeNull());
  expect(screen.queryByText('No requests yet.', { exact: false })).toBeNull();
});

test('loads older private requests without duplicating records and refresh resets pagination', async () => {
  const old = { ...item, feedback_id: 'c71a62d8-b4a0-4f57-91c9-39de38bf7413', message: 'Older report' };
  const fetcher = vi.fn(async (path: string) => response(path.includes('?') ? { requests: [item, old], next_cursor: null } : { requests: [item], next_cursor: 'opaque+/=' }));
  vi.stubGlobal('fetch', fetcher); render(<MemoryRouter><FeedbackRequests /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Load older requests' }));
  await screen.findByText('Older report'); expect(screen.getAllByText(item.message)).toHaveLength(1);
  expect(fetcher.mock.calls[1][0]).toBe('/api/feedback/requests?cursor=opaque%2B%2F%3D');
  fireEvent.click(screen.getByRole('button', { name: 'Refresh requests' }));
  await waitFor(() => expect(screen.queryByText('Older report')).toBeNull());
});

test('marking an older update read retains all loaded pages and refreshes their current statuses', async () => {
  const old = { ...item, feedback_id: 'c71a62d8-b4a0-4f57-91c9-39de38bf7413', message: 'Older report' };
  let seen = false;
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    if (init?.method === 'POST') { seen = true; return response({ seen: true }); }
    return response(path.includes('?') ? { requests: [{ ...old, unread: !seen }], next_cursor: null } : { requests: [item], next_cursor: 'older' });
  }));
  render(<MemoryRouter><FeedbackRequests /></MemoryRouter>);
  fireEvent.click(await screen.findByRole('button', { name: 'Load older requests' }));
  await screen.findByText(old.message);
  fireEvent.click(screen.getAllByRole('button', { name: 'Mark update as read' })[1]);
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Mark update as read' })).toHaveLength(1));
  expect(screen.getByText(old.message)).toBeTruthy(); expect(screen.getByText(item.message)).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Load older requests' })).toBeNull();
});

test('sign-out immediately clears private reports and rejects a late response from the old account', async () => {
  let resolve!: (value: ReturnType<typeof response>) => void;
  let delayed = false;
  vi.stubGlobal('fetch', vi.fn(() => delayed ? new Promise<ReturnType<typeof response>>(done => { resolve = done; }) : Promise.resolve(response({ requests: [item], next_cursor: null }))));
  render(<MemoryRouter><FeedbackRequests /></MemoryRouter>); await screen.findByText(item.message);
  delayed = true; fireEvent.click(screen.getByRole('button', { name: 'Refresh requests' }));
  act(() => window.dispatchEvent(new CustomEvent('account-researcher-auth', { detail: { signedIn: false } })));
  expect(screen.queryByText(item.message)).toBeNull();
  await act(async () => resolve(response({ requests: [item], next_cursor: null })));
  expect(screen.queryByText(item.message)).toBeNull();
  expect(screen.getByRole('alert').textContent).toMatch(/Sign in/);
});

test('a cross-tab sign-out clears private history too', async () => {
  let channel!: { onmessage: ((event: { data: unknown }) => void) | null; close: () => void };
  vi.stubGlobal('BroadcastChannel', class { onmessage = null; close = vi.fn(); constructor() { channel = this; } });
  vi.stubGlobal('fetch', vi.fn(async () => response({ requests: [item], next_cursor: null })));
  const view = render(<MemoryRouter><FeedbackRequests /></MemoryRouter>); await screen.findByText(item.message);
  act(() => channel.onmessage?.({ data: { signedIn: false } }));
  expect(screen.queryByText(item.message)).toBeNull();
  view.unmount(); expect(channel.close).toHaveBeenCalled();
});

test('renders sanitized release text as plain text with a stable target, never as report HTML', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => response({ entries: [{ ...entry, body: '<img src=x onerror=alert(1)>', message: item.message }] })));
  render(<MemoryRouter initialEntries={['/changelog#feedback-retry']}><Changelog /></MemoryRouter>);
  await screen.findByRole('heading', { name: entry.title });
  expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeTruthy();
  expect(document.querySelector('img')).toBeNull(); expect(screen.queryByText(item.message)).toBeNull();
  expect(document.getElementById(entry.id)?.getAttribute('data-selected')).toBe('true');
});

test('changelog has honest unavailable, empty and missing-entry states', async () => {
  let code = 503;
  vi.stubGlobal('fetch', vi.fn(async () => response(code === 200 ? { entries: [] } : { error: 'Please sign in.' }, code)));
  render(<MemoryRouter initialEntries={['/changelog#not-here']}><Changelog /></MemoryRouter>);
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Please sign in.');
  expect(screen.queryByText('No release notes have been published yet.')).toBeNull();
  code = 200; fireEvent.click(screen.getByRole('button', { name: 'Refresh changes' }));
  expect(await screen.findByText('No release notes have been published yet.')).toBeTruthy();
});
