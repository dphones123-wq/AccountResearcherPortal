import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import App from './App';
import { workerFetch, WorkerAuthenticationError } from './lib/supabase';

vi.mock('./context/AuthContext', () => ({
  useAuth: () => ({ session: { access_token: 'mock-token' }, loading: false }),
}));
vi.mock('./components/StatusBanner', () => ({ default: () => null }));
vi.mock('./lib/supabase', async (importOriginal) => ({
  ...await importOriginal<typeof import('./lib/supabase')>(),
  workerFetch: vi.fn(),
}));

function renderFormerSubmitRoute() {
  render(<MemoryRouter initialEntries={['/submit']}><App /></MemoryRouter>);
}

afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('replaces the hosted submit route with desktop and historical brief options', () => {
  renderFormerSubmitRoute();

  expect(screen.getByRole('heading', { name: 'New research sessions' })).toBeTruthy();
  expect(screen.getByText(/being decommissioned/)).toBeTruthy();
  expect(screen.getByRole('button', { name: /download the desktop app/i })).toBeTruthy();
  expect(screen.getByRole('link', { name: /view my historical briefs/i }).getAttribute('href')).toBe('/my-briefs');
  expect(screen.getByRole('link', { name: /watch tutorials/i }).getAttribute('href')).toBe('https://go.accountresearch.workers.dev/tutorials');
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(workerFetch).not.toHaveBeenCalled();
});

it('downloads the installer for the latest stable release through authenticated Worker requests', async () => {
  const path = '/desktop-release/download/stable/1.0.4/AccountResearcher.pkg';
  vi.mocked(workerFetch)
    .mockResolvedValueOnce(Response.json({ download: path }))
    .mockResolvedValueOnce(new Response('mock installer'));
  const createObjectURL = vi.fn(() => 'blob:installer');
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL: vi.fn() }));
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    expect(this.download).toBe('AccountResearcher.pkg');
    expect(this.href).toBe('blob:installer');
  });
  renderFormerSubmitRoute();

  fireEvent.click(screen.getByRole('button', { name: /download the desktop app/i }));

  await waitFor(() => expect(click).toHaveBeenCalledOnce());
  expect(workerFetch).toHaveBeenNthCalledWith(1, '/desktop-release/latest?channel=stable', { redirect: 'error' });
  expect(workerFetch).toHaveBeenNthCalledWith(2, path, { redirect: 'error' });
  expect(createObjectURL).toHaveBeenCalledOnce();
});

it('reports an unavailable release without trying to fetch an installer', async () => {
  vi.mocked(workerFetch).mockResolvedValueOnce(new Response(null, { status: 404 }));
  renderFormerSubmitRoute();

  fireEvent.click(screen.getByRole('button', { name: /download the desktop app/i }));

  expect((await screen.findByRole('alert')).textContent).toBe('The desktop release isn’t available yet. Please try again later.');
  expect(workerFetch).toHaveBeenCalledOnce();
});

it('reports an unavailable installer without asking a signed-in user to sign in', async () => {
  vi.mocked(workerFetch)
    .mockResolvedValueOnce(Response.json({ download: '/desktop-release/download/stable/1.0.4/AccountResearcher.pkg' }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  renderFormerSubmitRoute();

  fireEvent.click(screen.getByRole('button', { name: /download the desktop app/i }));

  expect((await screen.findByRole('alert')).textContent).toBe('The desktop release isn’t available yet. Please try again later.');
  expect(workerFetch).toHaveBeenCalledTimes(2);
});

it.each([401, 403])('asks the user to sign in when the release request returns %i', async (status) => {
  vi.mocked(workerFetch).mockResolvedValueOnce(new Response(null, { status }));
  renderFormerSubmitRoute();

  fireEvent.click(screen.getByRole('button', { name: /download the desktop app/i }));

  expect((await screen.findByRole('alert')).textContent).toBe('Sign in with your Figma account to download the desktop app.');
  expect(workerFetch).toHaveBeenCalledOnce();
});

it('asks the user to sign in when their session is no longer available', async () => {
  vi.mocked(workerFetch).mockRejectedValueOnce(new WorkerAuthenticationError());
  renderFormerSubmitRoute();

  fireEvent.click(screen.getByRole('button', { name: /download the desktop app/i }));

  expect((await screen.findByRole('alert')).textContent).toBe('Sign in with your Figma account to download the desktop app.');
  expect(workerFetch).toHaveBeenCalledOnce();
});
