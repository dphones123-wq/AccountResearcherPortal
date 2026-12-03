import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Link, RouterProvider } from 'react-router-dom';
import Feedback from './Feedback';
vi.mock('./FeedbackRequests', () => ({ default: () => null }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const status = { configured: true, app_version: '1.0.3', macos_version: '26.1' };
const receipt = { sent: true, feedback_id: 'b71a62d8-b4a0-4f57-91c9-39de38bf7413', status: 'received' };
function renderFeedback() {
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const router = createMemoryRouter([
    { path: '/', element: <><Link to="/briefs">Briefs</Link><Feedback /></> },
    { path: '/briefs', element: <h1>Brief list</h1> },
  ]);
  return render(<RouterProvider router={router} />);
}
function mockApi(submit: (input: Record<string, unknown>) => unknown = () => receipt, config = status) {
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: true, json: async () => init?.method === 'POST' ? submit(JSON.parse(String(init.body))) : config,
  }));
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}
async function fill() {
  await screen.findByText('1.0.3');
  fireEvent.change(screen.getByRole('textbox', { name: 'What happened?' }), { target: { value: 'The app stopped responding.' } });
}

test('sends only explicit user input; versions come from server, not browser guesses', async () => {
  const fetcher = mockApi();
  renderFeedback(); await fill();
  expect(screen.getByText('26.1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  expect(await screen.findByRole('status')).toHaveProperty('textContent', expect.stringContaining('your feedback was sent'));
  const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST')!;
  expect(post[0]).toBe('/api/feedback');
  expect(JSON.parse(String(post[1]?.body))).toEqual({ type: 'bug', message: 'The app stopped responding.' });
  expect(post[1]?.headers).not.toHaveProperty('Authorization');
  expect(new Headers(post[1]?.headers).get('Idempotency-Key')).toMatch(/^[a-f0-9-]{36}$/);
  expect(screen.getByText(receipt.feedback_id)).toBeTruthy();
});

test('switches to feature requests and requires a message', async () => {
  const fetcher = mockApi(); renderFeedback();
  await screen.findByText('1.0.3');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByLabelText('Request a feature'));
  fireEvent.change(screen.getByRole('textbox', { name: 'What would you like to do?' }), { target: { value: 'Export my contacts.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  await screen.findByRole('status');
  expect(JSON.parse(String(fetcher.mock.calls.find(([, init]) => init?.method === 'POST')![1]?.body)).type).toBe('feature');
});

test('retains the draft on server failure and allows a successful retry', async () => {
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: init?.method !== 'POST', json: async () => init?.method === 'POST' ? { error: 'Please sign in again.' } : status,
  }));
  vi.stubGlobal('fetch', fetcher); renderFeedback(); await fill();
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Please sign in again.');
  expect(screen.getByRole('textbox', { name: 'What happened?' })).toHaveProperty('value', 'The app stopped responding.');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveProperty('disabled', false);
});

test('acknowledges legacy local-server delivery without inventing a reference or inviting a duplicate', async () => {
  mockApi(() => ({ sent: true })); renderFeedback(); await fill();
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  expect(await screen.findByText('Thanks — your feedback was sent.')).toBeTruthy();
  expect(screen.getByText('Your message was delivered. Update Account Researcher to track future requests here.')).toBeTruthy();
  expect(screen.queryByText('Reference:', { exact: false })).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('retries an unchanged draft with the same idempotency key and starts a new key after edits', async () => {
  const fetcher = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: init?.method !== 'POST', json: async () => init?.method === 'POST' ? { error: 'Temporary failure.' } : status,
  }));
  vi.stubGlobal('fetch', fetcher); renderFeedback(); await fill();
  for (let attempt = 0; attempt < 2; attempt++) {
    fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
    await screen.findByRole('alert');
  }
  const keys = () => fetcher.mock.calls.filter(([, init]) => init?.method === 'POST').map(([, init]) => new Headers(init?.headers).get('Idempotency-Key'));
  expect(keys()).toHaveLength(2); expect(keys()[0]).toBe(keys()[1]);
  fireEvent.change(screen.getByRole('textbox', { name: 'What happened?' }), { target: { value: 'A different report.' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' })); await screen.findByRole('alert');
  expect(keys()[2]).not.toBe(keys()[0]);
});

test('optional attachment is opt-in, removable, size/type limited and included only when chosen', async () => {
  const fetcher = mockApi(); renderFeedback(); await fill();
  const input = screen.getByLabelText(/Attachment/);
  fireEvent.change(input, { target: { files: [new File(['bad'], 'program.exe', { type: 'application/octet-stream' })] } });
  expect(screen.getByRole('alert')).toHaveProperty('textContent', 'Choose a PNG, JPG, WebP or PDF up to 5 MB.');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveProperty('disabled', true);
  fireEvent.change(input, { target: { files: [new File([new Uint8Array(5_000_001)], 'large.pdf', { type: 'application/pdf' })] } });
  expect(screen.getByRole('alert')).toHaveProperty('textContent', 'Choose a PNG, JPG, WebP or PDF up to 5 MB.');
  fireEvent.click(screen.getByRole('button', { name: 'Remove attachment' }));
  expect(screen.queryByRole('alert')).toBeNull();
  expect(input).toHaveProperty('value', '');
  expect(screen.getByRole('textbox', { name: 'What happened?' })).toHaveProperty('value', 'The app stopped responding.');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveProperty('disabled', false);
  const pdf = new File(['%PDF-test'], 'screenshot.pdf', { type: 'application/pdf' });
  fireEvent.change(input, { target: { files: [pdf] } });
  fireEvent.click(screen.getByRole('button', { name: 'Remove attachment' }));
  expect(screen.queryByRole('button', { name: 'Remove attachment' })).toBeNull();
  fireEvent.change(input, { target: { files: [pdf] } });
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  await waitFor(() => expect(fetcher.mock.calls.some(([, init]) => init?.method === 'POST')).toBe(true));
  const body = JSON.parse(String(fetcher.mock.calls.find(([, init]) => init?.method === 'POST')![1]?.body));
  expect(body.attachment).toEqual({ filename: 'screenshot.pdf', content_type: 'application/pdf', content_base64: btoa('%PDF-test') });
});

test('a local server without the feedback endpoint shows an unavailable notice instead of a broken form', async () => {
  const fetcher = vi.fn(async () => ({ ok: false, status: 404, json: async () => ({ error: 'Not found' }) }));
  vi.stubGlobal('fetch', fetcher);
  renderFeedback();
  expect((await screen.findByRole('status')).textContent).toContain('does not support sending feedback in the app');
  expect(screen.queryByRole('button', { name: 'Send feedback' })).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(fetcher).toHaveBeenCalledTimes(1);
});

test('an unconfigured endpoint never pretends feedback was sent', async () => {
  mockApi(undefined, { ...status, configured: false }); renderFeedback(); await fill();
  expect(screen.getByRole('status').textContent).toContain('not connected yet');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveProperty('disabled', true);
});

test('warns before leaving an unsent draft and keeps its message and attachment when cancelled', async () => {
  mockApi(); renderFeedback(); await fill();
  fireEvent.change(screen.getByLabelText(/Attachment/), { target: { files: [new File(['%PDF-test'], 'report.pdf', { type: 'application/pdf' })] } });
  fireEvent.click(screen.getByRole('link', { name: 'Briefs' }));
  expect(await screen.findByRole('dialog', { name: 'Discard unsent feedback?' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(screen.getByRole('textbox', { name: 'What happened?' })).toHaveProperty('value', 'The app stopped responding.');
  expect(screen.getByText('report.pdf · 0 KB')).toBeTruthy();
  fireEvent.click(screen.getByRole('link', { name: 'Briefs' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Discard and leave' }));
  expect(await screen.findByRole('heading', { name: 'Brief list' })).toBeTruthy();
});

test('warns on reload with an unsent draft but not after confirmed delivery', async () => {
  mockApi(); renderFeedback(); await fill();
  const unsent = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unsent); expect(unsent.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  await screen.findByRole('status');
  const delivered = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(delivered); expect(delivered.defaultPrevented).toBe(false);
  fireEvent.click(screen.getByRole('link', { name: 'Briefs' }));
  expect(await screen.findByRole('heading', { name: 'Brief list' })).toBeTruthy();
});
