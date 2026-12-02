import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import { supabase } from '../lib/supabase';
import Login from './Login';

vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ session: null, loading: false }) }));
vi.mock('../lib/supabase', () => ({
  supabase: { auth: { signInWithOtp: vi.fn().mockResolvedValue({ error: null }) } },
}));

test('requests magic links that return directly to the new portal', async () => {
  render(<MemoryRouter><Login /></MemoryRouter>);
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'rep@figma.com' } });
  fireEvent.click(screen.getByRole('button', { name: 'Send magic link' }));
  await screen.findByText('Check your email — magic link sent to rep@figma.com');
  expect(supabase.auth.signInWithOtp).toHaveBeenCalledWith({
    email: 'rep@figma.com',
    options: { emailRedirectTo: 'https://dphones123-wq.github.io/AccountResearcherPortal/' },
  });
});
