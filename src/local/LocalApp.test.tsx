import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import LocalApp from './LocalApp';
import type { SetupStatus } from './api';

afterEach(() => vi.unstubAllGlobals());

const candidate = {
  account_id: '0013u00001GP1HQAA1', name: 'Northstar Design Systems', website: 'https://northstar.no',
  domains: ['design.northstar.no', 'northstar.no'], match: 'name_exact', rank_tier: 1,
};

test('submits a local snapshot account only after its ranked domain is confirmed', async () => {
  const fetcher = vi.fn(async (path: string, _init?: RequestInit) => ({
    ok: true, json: async () => path.startsWith('/api/account-search')
      ? { candidates: [candidate], count: 1, no_match: false, interpreted_as: { kind: 'name', apex: null } }
      : path === '/api/domain-check' ? { verdict: 'passes', description: 'Design software company' }
      : path === '/api/jobs' ? { id: 'demo-job', company: candidate.name }
        : { ready: true, domain_check: true, domain_check_signed_in: true, whitespace_snapshot: { state: 'ok', row_count: 1, exported_at: '2026-12-03T00:00:00Z' } },
  }));
  vi.stubGlobal('fetch', fetcher);
  render(<MemoryRouter initialEntries={['/submit']}><LocalApp /></MemoryRouter>);
  fireEvent.change(await screen.findByRole('combobox', { name: 'Company' }), { target: { value: 'Northstar' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Northstar Design Systems/ }));
  const submit = screen.getByRole('button', { name: 'Run Research' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  expect(screen.queryByRole('button', { name: 'Use Norwegian' })).toBeNull();
  await waitFor(() => expect(fetcher.mock.calls.some(([path]) => path === '/api/domain-check')).toBe(true));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm northstar.no' }));
  expect(submit.disabled).toBe(false);
  expect((screen.getByLabelText('Language') as HTMLSelectElement).value).toBe('en');
  fireEvent.click(await screen.findByRole('button', { name: 'Use Norwegian' }));
  fireEvent.click(submit);
  await waitFor(() => expect(fetcher.mock.calls.some(([path, init]) => path === '/api/jobs' && init?.method === 'POST')).toBe(true));
  const posted = fetcher.mock.calls.find(([path, init]) => path === '/api/jobs' && init?.method === 'POST');
  expect(JSON.parse(String(posted?.[1]?.body))).toEqual({
    company: candidate.name, url: 'https://northstar.no', language: 'norwegian',
    account_id: candidate.account_id, domain_confirmed: true, domain_source: 'whitespace',
  });
  expect(await screen.findByText(`Research request submitted for ${candidate.name}.`)).toBeTruthy();
});

test('warns and requires fresh confirmation for an off-list website while keeping the Salesforce lock', async () => {
  const fetcher = vi.fn(async (...[path]: [string, RequestInit?]) => ({
    ok: true, json: async () => path.startsWith('/api/account-search')
      ? { candidates: [candidate], count: 1, no_match: false, interpreted_as: { kind: 'name', apex: null } }
      : path === '/api/domain-check' ? { verdict: 'looks_right' }
        : path === '/api/jobs' ? { id: 'override-job', company: candidate.name }
          : { ready: true, domain_check: true, domain_check_signed_in: true, whitespace_snapshot: { state: 'ok' } },
  }));
  vi.stubGlobal('fetch', fetcher);
  render(<MemoryRouter initialEntries={['/submit']}><LocalApp /></MemoryRouter>);
  fireEvent.change(await screen.findByRole('combobox', { name: 'Company' }), { target: { value: 'Northstar' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Northstar Design Systems/ }));
  const custom = screen.getByRole('radio', { name: 'Use a different website' }) as HTMLInputElement;
  const saved = screen.getByRole('radio', { name: /^northstar\.no/ }) as HTMLInputElement;
  expect(saved.checked).toBe(true);
  fireEvent.click(custom);
  expect(custom.checked).toBe(true);
  expect(saved.checked).toBe(false);
  const input = screen.getByRole('textbox', { name: 'Research website' }) as HTMLInputElement;
  const checkbox = screen.getByRole('checkbox', { name: /I understand/ }) as HTMLInputElement;
  const run = screen.getByRole('button', { name: 'Run Research' }) as HTMLButtonElement;
  const confirm = (host: string) => screen.getByRole('button', { name: `Confirm ${host}` }) as HTMLButtonElement;
  expect(screen.getByText(/won’t be checked automatically/).textContent).toContain(candidate.name);
  expect(screen.getByText(/Salesforce won’t be updated/)).toBeTruthy();
  expect(confirm('website').disabled).toBe(true);
  fireEvent.change(input, { target: { value: 'not a hostname' } });
  fireEvent.blur(input);
  expect(screen.getByRole('alert').textContent).toContain('Enter a valid website hostname');
  expect(run.disabled).toBe(true);
  fireEvent.change(input, { target: { value: 'https://WWW.Different.example/about' } });
  expect(confirm('different.example').disabled).toBe(true);
  fireEvent.click(checkbox);
  expect(confirm('different.example').disabled).toBe(false);
  fireEvent.change(input, { target: { value: 'www.Renamed.example/' } });
  expect(checkbox.checked).toBe(false);
  expect(confirm('renamed.example').disabled).toBe(true);
  fireEvent.click(checkbox);
  fireEvent.click(confirm('renamed.example'));
  expect(screen.getByText('Entered by hand · not checked')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Change website' }));
  expect((screen.getByRole('textbox', { name: 'Research website' }) as HTMLInputElement).value).toBe('renamed.example');
  expect(confirm('renamed.example').disabled).toBe(true);
  expect(run.disabled).toBe(true);
  fireEvent.click(screen.getByRole('checkbox', { name: /I understand/ }));
  fireEvent.click(confirm('renamed.example'));
  fireEvent.click(run);
  const post = () => fetcher.mock.calls.find(([path, init]) => path === '/api/jobs' && init?.method === 'POST');
  await waitFor(() => expect(post()).toBeTruthy());
  expect(JSON.parse(String(post()?.[1]?.body))).toMatchObject({
    company: candidate.name, url: 'https://renamed.example', account_id: candidate.account_id,
    domain_confirmed: true, domain_source: 'user_entered',
  });
  expect(fetcher.mock.calls.filter(([path]) => path === '/api/domain-check')
    .every(([, init]) => candidate.domains.includes(JSON.parse(String(init?.body)).domain))).toBe(true);
});

test('offers one sign-in hint and starts domain advisories only after portal sign-in', async () => {
  const fetcher = vi.fn(async (path: string) => ({
    ok: true, json: async () => path.startsWith('/api/account-search')
      ? { candidates: [candidate], count: 1, no_match: false, interpreted_as: { kind: 'name', apex: null } }
      : path === '/api/domain-check' ? { verdict: 'passes', description: 'Design software company' }
        : { ready: true, domain_check: true, domain_check_signed_in: false, whitespace_snapshot: { state: 'ok', row_count: 1, exported_at: '2026-12-03T00:00:00Z' } },
  }));
  vi.stubGlobal('fetch', fetcher);
  render(<MemoryRouter initialEntries={['/submit']}><LocalApp /></MemoryRouter>);
  fireEvent.change(await screen.findByRole('combobox', { name: 'Company' }), { target: { value: 'Northstar' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Northstar Design Systems/ }));
  const hint = 'Sign in to check domains. You can still start a brief.';
  const checks = () => fetcher.mock.calls.filter(([path]) => path === '/api/domain-check');
  expect(screen.getAllByText(hint)).toHaveLength(1);
  expect(checks()).toHaveLength(0);
  expect((screen.getByRole('button', { name: 'Confirm northstar.no' }) as HTMLButtonElement).disabled).toBe(false);
  fireEvent(window, new CustomEvent('account-researcher-auth', { detail: { signedIn: true } }));
  await waitFor(() => expect(checks()).toHaveLength(2));
  expect(screen.queryByText(hint)).toBeNull();
  fireEvent(window, new CustomEvent('account-researcher-auth', { detail: { signedIn: false } }));
  expect(screen.getAllByText(hint)).toHaveLength(1);
  expect(checks()).toHaveLength(2);
});

test.each([
  { state: 'ok', row_count: 12, exported_at: '2026-12-03T00:00:00Z' },
  { state: 'missing', reason: 'The snapshot file is missing.' },
  { state: 'unreadable', reason: 'The snapshot contains no accounts.' },
] as const)('Setup reports a snapshot in the $state state', async whitespace_snapshot => {
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true, json: async () => ({ ready: true, backend: 'file', keys: {}, whitespace_snapshot }),
  })));
  render(<MemoryRouter initialEntries={['/setup']}><LocalApp /></MemoryRouter>);
  if (whitespace_snapshot.state === 'ok') {
    expect(await screen.findByText('Whitespace data installed · 12 accounts · 2026-12-03')).toBeTruthy();
    expect(screen.queryByText(/Reinstall Account Researcher/)).toBeNull();
  } else {
    expect(await screen.findByText(new RegExp(whitespace_snapshot.reason))).toBeTruthy();
    expect(screen.getByText(/Reinstall Account Researcher/)).toBeTruthy();
  }
});

test('a missing snapshot warns on New brief and blocks a picked account even if search returns it', async () => {
  const fetcher = vi.fn(async (...[path]: [string, RequestInit?]) => ({
    ok: true, json: async () => path.startsWith('/api/account-search')
      ? { candidates: [candidate], count: 1, no_match: false, interpreted_as: { kind: 'name', apex: null } }
      : { ready: true, whitespace_snapshot: { state: 'missing', reason: 'The snapshot file is missing.' } },
  }));
  vi.stubGlobal('fetch', fetcher);
  render(<MemoryRouter initialEntries={['/submit']}><LocalApp /></MemoryRouter>);
  expect(await screen.findByText(/Reinstall Account Researcher/)).toBeTruthy();
  fireEvent.change(screen.getByRole('combobox', { name: 'Company' }), { target: { value: 'Northstar' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Northstar Design Systems/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm northstar.no' }));
  const submit = screen.getByRole('button', { name: 'Run Research' }) as HTMLButtonElement;
  expect(submit.disabled).toBe(true);
  fireEvent.submit(submit.form!);
  expect(fetcher.mock.calls.some(([path, init]) => path === '/api/jobs' && init?.method === 'POST')).toBe(false);
});

test.each([
  { state: 'ok', row_count: 1, exported_at: '2026-12-03T00:00:00Z' },
  { state: 'missing', reason: 'Missing snapshot.' },
  { state: 'unreadable', reason: 'Invalid snapshot.' },
  { state: 'unreported' },
] as const)('New brief handles new-prospect submissions with snapshot status $state', async snapshot => {
  const setup = { ready: true, ...(snapshot.state !== 'unreported' && { whitespace_snapshot: snapshot }) };
  const fetcher = vi.fn(async (...[path]: [string, RequestInit?]) => ({
    ok: true, json: async () => path.startsWith('/api/account-search')
      ? { query: 'New Company', candidates: [], count: 0, no_match: true, interpreted_as: { kind: 'name', apex: null } }
      : path === '/api/jobs' ? { id: 'demo-job', company: 'New Company' }
        : setup,
  }));
  vi.stubGlobal('fetch', fetcher);
  render(<MemoryRouter initialEntries={['/submit']}><LocalApp /></MemoryRouter>);
  fireEvent.change(await screen.findByRole('combobox', { name: 'Company' }), { target: { value: 'New Company' } });
  fireEvent.click(await screen.findByRole('button', { name: /This is a new prospect/ }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Company domain' }), { target: { value: 'new.example' } });
  fireEvent.click(screen.getByRole('button', { name: 'Use this domain' }));
  const submit = screen.getByRole('button', { name: 'Run Research' }) as HTMLButtonElement;
  if (snapshot.state === 'missing' || snapshot.state === 'unreadable') {
    expect(screen.getByText(/Reinstall Account Researcher/)).toBeTruthy();
    expect(submit.disabled).toBe(true);
    fireEvent.submit(submit.form!);
    expect(fetcher.mock.calls.some(([path, init]) => path === '/api/jobs' && init?.method === 'POST')).toBe(false);
    return;
  }
  expect(screen.queryByText(/Reinstall Account Researcher/)).toBeNull();
  expect(submit.disabled).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Run Research' }));
  expect(await screen.findByText('Research request submitted for New Company.')).toBeTruthy();
  const posted = fetcher.mock.calls.find(([path, init]) => path === '/api/jobs' && init?.method === 'POST');
  expect(JSON.parse(String(posted?.[1]?.body))).toEqual({ company: 'New Company', url: 'https://new.example', language: 'english' });
});

test('first-run Setup shows the free brief allowance alongside the API key fields', async () => {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: false,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: false },
      EXA_API_KEY: { label: 'Exa', required: true, set: false },
      PARALLEL_API_KEY: { label: 'Parallel', required: true, set: false },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => setup })));

  render(<MemoryRouter initialEntries={['/']}><LocalApp /></MemoryRouter>);

  const allowance = await screen.findByRole('region', { name: 'Free tiers cover about 23 briefs a month' });
  const keyForm = screen.getByLabelText(/OpenAI/).closest('form');
  expect(keyForm?.contains(allowance)).toBe(true);
  expect(within(allowance).getByText(/requires a card on file/)).toBeTruthy();
  expect(within(allowance).getByText(/\$10\/month covers about 43 briefs/)).toBeTruthy();
  expect(within(allowance).getByText(/check your account for any signup credit/i)).toBeTruthy();
  expect(within(allowance).getByText(/6–12 briefs with work email enrichment/)).toBeTruthy();
  expect(within(allowance).getByText(/Figma provides your key/)).toBeTruthy();
  expect(within(allowance).getByText(/send alerts but don’t stop charges/)).toBeTruthy();
});

test('Setup links OpenAI to Figma’s Opal and Parallel to its API Keys tab', async () => {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: false,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: false },
      EXA_API_KEY: { label: 'Exa', required: true, set: false },
      PARALLEL_API_KEY: { label: 'Parallel', required: true, set: false },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => setup })));

  render(<MemoryRouter initialEntries={['/setup']}><LocalApp /></MemoryRouter>);

  const links = await screen.findAllByRole('link', { name: 'Get a key' });
  expect(links[0].getAttribute('href')).toBe('https://app.opal.dev/search');
  expect(links[0].parentElement?.textContent).toContain('In Opal, request “Access to OpenAI API Platform”, then create a key.');
  const parallel = links.find(link => link.getAttribute('href')?.startsWith('https://platform.parallel.ai'));
  expect(parallel?.getAttribute('href')).toBe('https://platform.parallel.ai/settings?tab=api-keys');
});

test.each(['/setup/onboarding', '/setup/onboarding/figma'])('removed draft route %s falls back to Setup when keys are missing', async (path) => {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: false,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: false },
      EXA_API_KEY: { label: 'Exa', required: true, set: false },
      PARALLEL_API_KEY: { label: 'Parallel', required: true, set: false },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  const fetchSetup = vi.fn(async (_path: string) => ({ ok: true, json: async () => setup }));
  vi.stubGlobal('fetch', fetchSetup);

  render(<MemoryRouter initialEntries={[path]}><LocalApp /></MemoryRouter>);

  await screen.findByRole('heading', { name: 'Setup' });
  expect(screen.getByRole('button', { name: 'Open editor' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Onboarding drafts' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Review drafts' })).toBeNull();
  expect(fetchSetup.mock.calls.some(([url]) => url.startsWith('/api/onboarding'))).toBe(false);
});

test('removing a key discards its draft without discarding other pending keys', async () => {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: false,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: false },
      EXA_API_KEY: { label: 'Exa', required: true, set: false },
      PARALLEL_API_KEY: { label: 'Parallel', required: false, set: true },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  const removed = {
    ...setup,
    keys: { ...setup.keys, PARALLEL_API_KEY: { ...setup.keys.PARALLEL_API_KEY, set: false } },
  };
  const fetchSetup = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: true,
    json: async () => init?.method === 'PUT' ? removed : setup,
  }));
  vi.stubGlobal('fetch', fetchSetup);

  render(<MemoryRouter initialEntries={['/setup']}><LocalApp /></MemoryRouter>);
  const parallel = await screen.findByLabelText(/^Parallel/);
  fireEvent.change(parallel, { target: { value: 'parallel-replacement' } });
  fireEvent.change(screen.getByLabelText(/^Apollo/), { target: { value: 'apollo-draft' } });
  fireEvent.click(screen.getByRole('button', { name: 'Remove' }));
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull());
  expect(parallel).toHaveProperty('value', '');

  fireEvent.click(screen.getByRole('button', { name: 'Save keys' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save keys' })).toHaveProperty('disabled', true));
  expect(fetchSetup.mock.calls.filter(([, init]) => init?.method === 'PUT').map(([, init]) => JSON.parse(String(init?.body))))
    .toEqual([{ PARALLEL_API_KEY: null }, { APOLLO_API_KEY: 'apollo-draft' }]);
});

test('each key explains whether you need it in a popover', async () => {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: false,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: false },
      EXA_API_KEY: { label: 'Exa', required: true, set: false },
      PARALLEL_API_KEY: { label: 'Parallel', required: true, set: false },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => setup })));

  render(<MemoryRouter initialEntries={['/setup']}><LocalApp /></MemoryRouter>);

  expect(await screen.findAllByRole('button', { name: /Do I need this\?/ })).toHaveLength(2);
  expect(screen.queryByRole('tooltip')).toBeNull();

  const [openai, exa] = screen.getAllByRole('button', { name: 'What is this for?' });
  fireEvent.pointerOver(openai, { pointerType: 'mouse' });
  expect(screen.getByRole('tooltip').textContent).toContain('Cost: Figma provides your key');
  fireEvent.pointerOut(openai, { pointerType: 'mouse' });
  fireEvent.pointerOver(exa, { pointerType: 'mouse' });
  expect(screen.getByRole('tooltip').textContent).toContain('Cost: The free $10/month covers about 43 briefs');
  fireEvent.pointerOut(exa, { pointerType: 'mouse' });

  fireEvent.click(screen.getByRole('button', { name: /Why is this required\?/ }));
  expect(screen.getByRole('tooltip').textContent).toContain('Major factual errors fell from 4 to 1');
  expect(screen.getByRole('tooltip').textContent).toContain('Cost: The free $5/month credit requires a card on file and covers about 23 briefs');
  fireEvent.keyDown(document.body, { key: 'Escape' });
  expect(screen.queryByRole('tooltip')).toBeNull();

  const apollo = screen.getAllByRole('button', { name: /Do I need this\?/ })[1];
  fireEvent.pointerOver(apollo, { pointerType: 'mouse' });
  expect(screen.getByRole('tooltip').textContent).toContain('Verified work emails');
  expect(screen.getByRole('tooltip').textContent).toContain('Cost: 75 free credits/month cover about 6–12 briefs');
  fireEvent.click(apollo);
  expect(screen.getByRole('tooltip')).toBeTruthy();
  fireEvent.click(apollo);
  expect(screen.queryByRole('tooltip')).toBeNull();
});

async function parallelHelpTrigger() {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: false,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: false },
      EXA_API_KEY: { label: 'Exa', required: true, set: false },
      PARALLEL_API_KEY: { label: 'Parallel', required: true, set: false },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => setup })));
  render(<MemoryRouter initialEntries={['/setup']}><LocalApp /></MemoryRouter>);
  return screen.findByRole('button', { name: 'Why is this required?' });
}

test('clicking a pinned help trigger closes the popover while still hovered', async () => {
  const trigger = await parallelHelpTrigger();
  fireEvent.pointerOver(trigger, { pointerType: 'mouse' });
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('Escape dismisses hovered help with focus outside the popover', async () => {
  const trigger = await parallelHelpTrigger();
  const input = screen.getByLabelText(/^Parallel/);
  input.focus();
  fireEvent.pointerOver(trigger, { pointerType: 'mouse' });
  expect(screen.getByRole('tooltip')).toBeTruthy();
  expect(document.activeElement).toBe(input);
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('hover help stays open across the bridge until the pointer leaves the panel', async () => {
  const trigger = await parallelHelpTrigger();
  fireEvent.pointerOver(trigger, { pointerType: 'mouse' });
  const panel = screen.getByRole('tooltip');
  const bridge = panel.parentElement!;
  expect(bridge.parentElement).toBe(trigger.parentElement);
  expect(bridge.style.top).toBe('100%');

  fireEvent.pointerOut(trigger, { pointerType: 'mouse', relatedTarget: bridge });
  fireEvent.pointerOver(bridge, { pointerType: 'mouse', relatedTarget: trigger });
  expect(screen.getByRole('tooltip')).toBe(panel);
  fireEvent.pointerOut(bridge, { pointerType: 'mouse', relatedTarget: panel });
  fireEvent.pointerOver(panel, { pointerType: 'mouse', relatedTarget: bridge });
  expect(screen.getByRole('tooltip')).toBe(panel);

  fireEvent.pointerOut(panel, { pointerType: 'mouse' });
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('an outside press dismisses pinned help without moving focus', async () => {
  const trigger = await parallelHelpTrigger();
  const input = screen.getByLabelText(/^Parallel/);
  input.focus();
  fireEvent.click(trigger);
  const panel = screen.getByRole('tooltip');

  fireEvent.pointerDown(panel, { pointerType: 'mouse' });
  expect(screen.getByRole('tooltip')).toBe(panel);
  fireEvent.pointerDown(input, { pointerType: 'mouse' });
  expect(document.activeElement).toBe(input);
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test.each(['touch', 'pen'])('%s presses toggle help without opening it on hover', async pointerType => {
  const trigger = await parallelHelpTrigger();
  fireEvent.pointerOver(trigger, { pointerType });
  fireEvent.mouseOver(trigger);
  expect(screen.queryByRole('tooltip')).toBeNull();

  fireEvent.pointerDown(trigger, { pointerType });
  fireEvent.click(trigger);
  expect(screen.getByRole('tooltip')).toBeTruthy();

  fireEvent.pointerOut(trigger, { pointerType });
  fireEvent.pointerOver(trigger, { pointerType });
  fireEvent.pointerDown(trigger, { pointerType });
  fireEvent.click(trigger);
  expect(screen.queryByRole('tooltip')).toBeNull();
});

test('Setup points new users to the narrated tutorial, which plays in the app', async () => {
  const setup: SetupStatus = {
    backend: 'macos',
    ready: true,
    keys: {
      OPENAI_API_KEY: { label: 'OpenAI', required: true, set: true },
      EXA_API_KEY: { label: 'Exa', required: true, set: true },
      PARALLEL_API_KEY: { label: 'Parallel', required: true, set: true },
      THEIRSTACK_API_KEY: { label: 'TheirStack', required: false, set: false },
      APOLLO_API_KEY: { label: 'Apollo', required: false, set: false },
    },
  };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => setup })));

  const { container } = render(<MemoryRouter initialEntries={['/setup']}><LocalApp /></MemoryRouter>);

  fireEvent.click(await screen.findByRole('button', { name: 'Watch tutorial' }));
  await waitFor(() => expect(container.querySelector('video')?.getAttribute('src')).toMatch(/tutorial\/guided-review\.mp4$/));
  expect(screen.getByRole('heading', { name: 'Setup' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Tutorial' }));
  await screen.findByRole('heading', { name: /^Tutorial/ });
  await waitFor(() => expect(container.querySelector('video')?.getAttribute('src')).toMatch(/tutorial\/guided-review\.mp4$/));
});

test('shows provider out-of-credits warning with pause and continue-with-fallback choices on Parallel 402', async () => {
  const fetcher = vi.fn(async (path: string, init?: RequestInit) => {
    if (path.startsWith('/api/account-search')) {
      return { ok: true, status: 200, json: async () => ({ candidates: [candidate], count: 1, no_match: false, interpreted_as: { kind: 'name', apex: null } }) };
    }
    if (path === '/api/domain-check') {
      return { ok: true, status: 200, json: async () => ({ verdict: 'passes', description: 'Design software company' }) };
    }
    if (path === '/api/jobs' && init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      if (!body.allow_fallback) {
        return {
          ok: false,
          status: 402,
          json: async () => ({
            error: 'Parallel is out of credits.',
            code: 'PROVIDER_OUT_OF_CREDITS',
            out_of_credits: [{
              id: 'parallel',
              name: 'Parallel',
              key: 'PARALLEL_API_KEY',
              status: 'out_of_credits',
              http_status: 402,
              message: 'Insufficient credit in account.',
              billing_url: 'https://platform.parallel.ai/settings?tab=billing',
              fallback: 'Exa and OpenAI web search',
              quality_warning: 'Deep page reading and multi-year news coverage may be shallower.',
            }],
          }),
        };
      }
      return { ok: true, status: 201, json: async () => ({ id: 'fallback-job', company: candidate.name }) };
    }
    return {
      ok: true,
      status: 200,
      json: async () => ({ ready: true, domain_check: true, whitespace_snapshot: { state: 'ok', row_count: 1, exported_at: '2026-12-03T00:00:00Z' } }),
    };
  });
  vi.stubGlobal('fetch', fetcher);

  render(<MemoryRouter initialEntries={['/submit']}><LocalApp /></MemoryRouter>);
  fireEvent.change(await screen.findByRole('combobox', { name: 'Company' }), { target: { value: 'Northstar' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Northstar Design Systems/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirm northstar.no' }));

  // First attempt triggers Parallel 402 warning
  fireEvent.click(screen.getByRole('button', { name: 'Run Research' }));
  expect(await screen.findByText('Parallel is out of credits')).toBeTruthy();
  expect(screen.getByText(/output quality may be lower/i)).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Add Parallel credits' }).getAttribute('href')).toBe('https://platform.parallel.ai/settings?tab=billing');

  // Choosing Pause keeps the rep on the form without submitting a fallback run
  fireEvent.click(screen.getByRole('button', { name: 'Pause to add credits' }));
  expect(screen.queryByText('Parallel is out of credits')).toBeNull();
  expect(screen.queryByText(`Research request submitted for ${candidate.name}.`)).toBeNull();

  // Retrying and choosing Continue with fallback sends allow_fallback: true and starts the brief
  fireEvent.click(screen.getByRole('button', { name: 'Run Research' }));
  expect(await screen.findByText('Parallel is out of credits')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Continue with fallback' }));

  expect(await screen.findByText(`Research request submitted for ${candidate.name}.`)).toBeTruthy();
  const jobPosts = fetcher.mock.calls.filter(([path, init]) => path === '/api/jobs' && init?.method === 'POST');
  expect(jobPosts.length).toBe(3);
  expect(JSON.parse(String(jobPosts[0][1]?.body)).allow_fallback).toBeUndefined();
  expect(JSON.parse(String(jobPosts[2][1]?.body)).allow_fallback).toBe(true);
});
