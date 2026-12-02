import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, test, vi } from 'vitest';
import useWindowWidth from '../hooks/useWindowWidth';
import MyBriefs from './MyBriefs';

const reason = 'The research service timed out';
const staleReason = 'An earlier attempt timed out';
const profile = { id: 'test-user', role: 'ae' };

vi.mock('../hooks/useWindowWidth');
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ userProfile: profile }) }));
vi.mock('../lib/supabase', () => {
  const query = {
    select: () => query,
    order: () => query,
    or: async () => ({
      data: [
        { id: 'failed-run', company: 'Failed company', status: 'failed', error_message: reason, created_at: '2026-11-20' },
        { id: 'complete-run', company: 'Complete company', status: 'complete', error_message: staleReason, created_at: '2026-11-21' },
      ],
    }),
  };
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    supabase: { from: () => query, channel: () => channel, removeChannel: vi.fn() },
    workerFetch: vi.fn(),
  };
});

afterEach(() => vi.unstubAllGlobals());

test.each([1280, 390])('shows a saved failure reason without a retry action at %ipx', async (width) => {
  vi.mocked(useWindowWidth).mockReturnValue(width);
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response()));

  render(<MemoryRouter><MyBriefs /></MemoryRouter>);

  const failure = await screen.findByText(reason);
  expect(within(failure.parentElement!).getByText('Failed')).toBeTruthy();
  expect(screen.queryByText(staleReason)).toBeNull();
  expect(screen.queryByRole('button', { name: /retry/i })).toBeNull();
});
