import { afterEach, expect, test, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LocalApp from './LocalApp';
import type { SetupStatus } from './api';

afterEach(() => vi.unstubAllGlobals());

test('Setup links Parallel directly to its API Keys tab', async () => {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: false,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: false },
      EXA_API_KEY: { label: 'Exa', required: true, set: false },
      PARALLEL_API_KEY: { label: 'Parallel', required: false, set: false },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => setup })));

  render(<MemoryRouter initialEntries={['/setup']}><LocalApp /></MemoryRouter>);

  const links = await screen.findAllByRole('link', { name: 'Get a key' });
  const parallel = links.find(link => link.getAttribute('href')?.startsWith('https://platform.parallel.ai'));
  expect(parallel?.getAttribute('href')).toBe('https://platform.parallel.ai/settings?tab=api-keys');
});
