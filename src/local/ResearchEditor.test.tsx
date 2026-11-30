import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import LocalApp from './LocalApp';
import ResearchEditor from './ResearchEditor';
import type { ResearchConfig } from './api';
import { diffLines } from './research-draft';

afterEach(() => vi.unstubAllGlobals());

const base: ResearchConfig = {
  brainId: 'test', vendorName: 'Example', revision: 1, savedAt: null,
  profile: { capabilities: [], problems: [], executive_outcomes: ['risk'] },
  prompts: [{ id: 'prompt', name: 'Sample prompt', group: 'Prompts', defaultText: 'Bundled text', text: 'Saved text' }],
};

function renderEditor(element = <ResearchEditor />) {
  const router = createMemoryRouter([{ path: '*', element }], { initialEntries: ['/setup/research'] });
  return render(<RouterProvider router={router} />);
}

test('shows full prompts, compares them to the bundled text and saves reset as an edit', async () => {
  const request = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: true,
    json: async () => init?.method === 'PUT' ? { ...base, revision: 2, prompts: [{ ...base.prompts[0], text: 'Bundled text' }] } : base,
  }));
  vi.stubGlobal('fetch', request);
  renderEditor();
  fireEvent.click(await screen.findByRole('button', { name: 'Prompts & fragments' }));
  expect(screen.getByRole('textbox', { name: 'Prompt text' })).toHaveProperty('value', 'Saved text');
  fireEvent.click(screen.getByRole('button', { name: 'Diff vs. default' }));
  expect(screen.getByLabelText('Prompt diff').textContent).toBe('− Bundled text\n+ Saved text\n');
  fireEvent.click(screen.getByRole('button', { name: 'Reset to default' }));
  expect(request).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('textbox', { name: 'Prompt text' })).toHaveProperty('value', 'Bundled text');
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  await screen.findByText('Saved on this computer.');
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({ revision: 1, prompts: { prompt: 'Bundled text' } });
});

test('adds a product in a draft and surfaces server-side validation without saving', async () => {
  const config = { ...base, profile: { ...base.profile, capabilities: [{ name: 'Existing product' }] } };
  const request = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: !init?.method,
    json: async () => init?.method ? { error: 'Fix validation issues before saving.', issues: [{ id: 'profile', path: 'capabilities.1.evidence', message: 'Product has no evidence list.' }] } : config,
  }));
  vi.stubGlobal('fetch', request);
  renderEditor();
  fireEvent.click(await screen.findByRole('button', { name: '+ Add product' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Product name' }), { target: { value: 'New product' } });
  fireEvent.click(screen.getByRole('button', { name: 'Prompts & fragments' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Product has no evidence list.');
  expect(screen.getByRole('button', { name: 'Products & capabilities' }).getAttribute('aria-current')).toBe('page');
  expect(screen.getByRole('textbox', { name: 'Product name' })).toHaveProperty('value', 'New product');
  const evidence = screen.getByRole('textbox', { name: /Evidence required/ });
  expect(evidence.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(evidence.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Product has no evidence list.');
  expect(screen.getByRole('button', { name: 'Save changes' })).toHaveProperty('disabled', true);
  expect(JSON.parse(String(request.mock.calls[1][1]?.body)).profile.capabilities[1].name).toBe('New product');
  fireEvent.change(evidence, { target: { value: 'Cited account fact' } });
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save changes' })).toHaveProperty('disabled', false));
});

test('line diff preserves repeated and unchanged lines in order', () => {
  expect(diffLines('first\nrepeat\nthen\nrepeat', 'first\nthen\nrepeat\nadded')).toEqual([
    { kind: 'same', text: 'first' }, { kind: 'removed', text: 'repeat' },
    { kind: 'same', text: 'then' }, { kind: 'same', text: 'repeat' }, { kind: 'added', text: 'added' },
  ]);
});

test('keeps an unsaved draft when main navigation is cancelled and leaves only after confirmation', async () => {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  }
  vi.stubGlobal('fetch', vi.fn(async (path: string) => ({
    ok: true,
    json: async () => path === '/api/research-config' ? base : { ready: false, keys: {} },
  })));
  renderEditor(<LocalApp />);
  fireEvent.click(await screen.findByRole('button', { name: 'Prompts & fragments' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt text' }), { target: { value: 'Unsaved prompt' } });
  for (const name of ['New brief', 'Briefs', 'Setup']) {
    fireEvent.click(screen.getByRole('button', { name }));
    await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(screen.getByRole('textbox', { name: 'Prompt text' })).toHaveProperty('value', 'Unsaved prompt');
  }
  fireEvent.click(screen.getByRole('link', { name: 'Setup' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Discard and leave' }));
  await screen.findByRole('button', { name: 'Open editor' });
});
