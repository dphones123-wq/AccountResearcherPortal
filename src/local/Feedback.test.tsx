import { afterEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Feedback from './Feedback';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const status = { configured: true, app_version: '1.0.3', macos_version: '26.1' };
function mockApi(submit: (input: Record<string, unknown>) => unknown = () => ({ sent: true }), config = status) {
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
  render(<Feedback />); await fill();
  expect(screen.getByText('26.1')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  expect(await screen.findByRole('status')).toHaveProperty('textContent', expect.stringContaining('your feedback was sent'));
  const post = fetcher.mock.calls.find(([, init]) => init?.method === 'POST')!;
  expect(post[0]).toBe('/api/feedback');
  expect(JSON.parse(String(post[1]?.body))).toEqual({ type: 'bug', message: 'The app stopped responding.' });
  expect(post[1]?.headers).not.toHaveProperty('Authorization');
});

test('switches to feature requests and requires a message', async () => {
  const fetcher = mockApi(); render(<Feedback />);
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
  vi.stubGlobal('fetch', fetcher); render(<Feedback />); await fill();
  fireEvent.click(screen.getByRole('button', { name: 'Send feedback' }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Please sign in again.');
  expect(screen.getByRole('textbox', { name: 'What happened?' })).toHaveProperty('value', 'The app stopped responding.');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveProperty('disabled', false);
});

test('optional attachment is opt-in, removable, size/type limited and included only when chosen', async () => {
  const fetcher = mockApi(); render(<Feedback />); await fill();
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

test('an unconfigured endpoint never pretends feedback was sent', async () => {
  mockApi(undefined, { ...status, configured: false }); render(<Feedback />); await fill();
  expect(screen.getByRole('status').textContent).toContain('not connected yet');
  expect(screen.getByRole('button', { name: 'Send feedback' })).toHaveProperty('disabled', true);
});
