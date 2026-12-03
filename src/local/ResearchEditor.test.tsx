import { afterEach, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import LocalApp from './LocalApp';
import ResearchEditor from './ResearchEditor';
import GuidedReview, { Diff } from './GuidedReview';
import type { ChangeReview, ResearchConfig, ReviewItem } from './api';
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

const reviewOf = (text: string, review: Partial<ReviewItem['review']> = {}, signoff: ChangeReview['signoff'] = null): ChangeReview => {
  const pending = review.status && review.status !== 'pending' ? 0 : 1;
  return {
    baseRevision: 1, stale: false, createdAt: '2026-12-01T00:00:00Z', updatedAt: null, signoff,
    items: [{ id: 'prompt:prompt', group: 'prompts', title: 'Sample prompt', value: text, current: review.edited as string ?? text, before: 'Saved text',
      hash: 'h', flags: [], chips: [], removable: true, kind: 'change', review: { status: 'pending', comments: [], ...review } }],
    summary: { groups: { prompts: { total: 1, pending, approved: 1 - pending, removed: 0 } }, pending, flagged: 0, comments: review.comments?.length ?? 0,
      edited: review.edited === undefined ? 0 : 1, removed: 0, total: 1, issues: [], blockers: pending ? ['1 pending'] : [], ready: !pending },
  };
};

test('prompt edits become a reviewed proposal that activates only after sign-off', async () => {
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  let review: ChangeReview | null = null;
  const comment = { id: 'c1', by: 'Dana', at: '2026-12-01T00:00:00Z', text: 'Checked with the team' };
  const request = vi.fn(async (path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    let json: unknown = base;
    if (path === '/api/research-config/review' && init?.method === 'PUT') json = { review: review = reviewOf(body.prompts.prompt) };
    else if (path === '/api/research-config/review') json = { review };
    else if (path.endsWith('/action') && body.action === 'comment') json = { review: review = reviewOf('Bundled text', { comments: [comment] }) };
    else if (path.endsWith('/action') && body.action === 'approve') json = { review: review = reviewOf('Bundled text', { status: 'approved', comments: [comment] }) };
    else if (path.endsWith('/signoff')) json = { config: { ...base, revision: 2, prompts: [{ ...base.prompts[0], text: 'Bundled text' }] } };
    return { ok: true, json: async () => json };
  });
  vi.stubGlobal('fetch', request);
  localStorage.removeItem('account-researcher-reviewer');
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Prompts' }));
  const card = screen.getByRole('article', { name: 'Sample prompt' });
  expect(card.textContent).toContain('Custom');
  expect(card.textContent).toContain('Live');
  fireEvent.click(within(card).getByRole('button', { name: 'Reset to default' }));
  expect(within(card).getByLabelText('Sample prompt edits').textContent).toBe('− Saved text\n+ Bundled text\n');
  expect(card.textContent).toContain('Edited');
  expect(screen.getByRole('tab', { name: /Prompts/ }).textContent).toBe('Prompts1');
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  expect((await screen.findByLabelText('Sample prompt change')).textContent).toBe('− Saved text\n+ Bundled text\n');
  const put = request.mock.calls.find(([path, init]) => path === '/api/research-config/review' && init?.method === 'PUT');
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({ revision: 1, prompts: { prompt: 'Bundled text' } });
  expect(request.mock.calls.some(([path, init]) => path === '/api/research-config' && init?.method)).toBe(false);

  fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Comment' }), { target: { value: 'Checked with the team' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add comment' }));
  await screen.findByText('Checked with the team');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Sign off and activate…' })).toHaveProperty('disabled', false));
  fireEvent.click(screen.getByRole('button', { name: 'Sign off and activate…' }));
  const dialog = await screen.findByRole('dialog', { name: 'Sign off and activate' }, { timeout: 3000 });
  expect(dialog.textContent).toContain('1 item still pending');
  const confirm = within(dialog).getByRole('button', { name: 'Sign off and activate' });
  expect(confirm).toHaveProperty('disabled', true);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
  await screen.findByText('Approved');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Sign off and activate…' })).toHaveProperty('disabled', false));
  fireEvent.click(screen.getByRole('button', { name: 'Sign off and activate…' }));
  const ready = await screen.findByRole('dialog', { name: 'Sign off and activate' }, { timeout: 3000 });
  fireEvent.change(within(ready).getByRole('textbox', { name: 'Your name' }), { target: { value: 'Dana' } });
  expect(within(ready).getByRole('button', { name: 'Sign off and activate' })).toHaveProperty('disabled', true);
  fireEvent.click(within(ready).getByRole('checkbox'));
  fireEvent.click(within(ready).getByRole('button', { name: 'Sign off and activate' }));
  await screen.findByText('Signed off by Dana. Version 2 is now active on this computer.');
  const signoff = request.mock.calls.find(([path]) => path.endsWith('/signoff'));
  expect(JSON.parse(String(signoff?.[1]?.body))).toEqual({ by: 'Dana', confirm: true });
});

test('returning the only proposed prompt to its live text stays unsaved and survives sign-off', async () => {
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const approved = reviewOf('Proposed text', { status: 'approved' });
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    let json: unknown = path === '/api/research-config' ? base : { ready: false, keys: {} };
    if (path === '/api/research-config/review') json = { review: init?.method === 'PUT' ? approved : null };
    if (path.endsWith('/signoff')) json = { config: { ...base, revision: 2, prompts: [{ ...base.prompts[0], text: 'Proposed text' }] } };
    return { ok: true, json: async () => json };
  }));
  renderEditor(<LocalApp />);
  fireEvent.click(await screen.findByRole('tab', { name: 'Prompts' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt text' }), { target: { value: 'Proposed text' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Back to editing' }));
  fireEvent.click(screen.getByRole('tab', { name: /Prompts/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Undo edits' }));
  const unload = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(unload);
  expect(unload.defaultPrevented).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Briefs' }));
  const discard = await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
  fireEvent.click(within(discard).getByRole('button', { name: 'Keep editing' }));
  fireEvent.click(screen.getByRole('button', { name: 'Open review' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sign off and activate…' }));
  const confirm = await screen.findByRole('dialog', { name: 'Sign off and activate' });
  fireEvent.change(within(confirm).getByRole('textbox', { name: 'Your name' }), { target: { value: 'Dana' } });
  fireEvent.click(within(confirm).getByRole('checkbox'));
  fireEvent.click(within(confirm).getByRole('button', { name: 'Sign off and activate' }));
  await screen.findByText(/Edits you made after proposing are still in your draft/);
  fireEvent.click(screen.getByRole('tab', { name: /Prompts/ }));
  expect(screen.getByLabelText('Sample prompt edits').textContent).toBe('− Proposed text\n+ Saved text\n');
});

test('asks before replacing a proposal reopened from a different editing session', async () => {
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const request = vi.fn(async (path: string, init?: RequestInit) => ({
    ok: true, json: async () => path === '/api/research-config' ? base
      : { review: reviewOf(init?.method === 'PUT' ? 'Replacement text' : 'Earlier proposal') },
  }));
  vi.stubGlobal('fetch', request);
  renderEditor();
  await screen.findByRole('button', { name: 'Open review' });
  fireEvent.click(screen.getByRole('tab', { name: 'Prompts' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  const text = screen.getByRole('textbox', { name: 'Prompt text' });
  expect(text).toHaveProperty('value', 'Saved text');
  fireEvent.change(text, { target: { value: 'Replacement text' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  const propose = screen.getByRole('button', { name: 'Review changes' });
  const proposals = () => request.mock.calls.filter(([, init]) => init?.method === 'PUT');
  fireEvent.click(propose);
  const dialog = await screen.findByRole('dialog', { name: 'Replace the saved proposal?' });
  expect(proposals()).toHaveLength(0);
  fireEvent.click(within(dialog).getByRole('button', { name: 'Keep editing' }));
  expect(proposals()).toHaveLength(0);
  fireEvent.click(propose);
  fireEvent.click(within(screen.getByRole('dialog', { name: 'Replace the saved proposal?' })).getByRole('button', { name: 'Replace proposal' }));
  await waitFor(() => expect(screen.getByLabelText('Sample prompt change').textContent).toContain('Replacement text'));
  expect(proposals()).toHaveLength(1);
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
  fireEvent.click(screen.getByRole('tab', { name: /Prompts/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Product has no evidence list.');
  await waitFor(() => expect(screen.getByRole('tab', { name: /Products/ }).getAttribute('aria-selected')).toBe('true'));
  expect(screen.getByRole('article', { name: 'New product' }).textContent).toContain('Product has no evidence list.');
  expect(screen.getByRole('textbox', { name: 'Product name' })).toHaveProperty('value', 'New product');
  const evidence = screen.getByRole('textbox', { name: 'Add a signal' });
  expect(evidence.getAttribute('aria-invalid')).toBe('true');
  expect(document.getElementById(evidence.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Product has no evidence list.');
  expect(screen.getByRole('button', { name: 'Review changes' })).toHaveProperty('disabled', true);
  const put = request.mock.calls.find(([, init]) => init?.method === 'PUT');
  expect(put?.[0]).toBe('/api/research-config/review');
  expect(JSON.parse(String(put?.[1]?.body)).profile.capabilities[1].name).toBe('New product');
  fireEvent.change(evidence, { target: { value: 'Cited account fact' } });
  fireEvent.keyDown(evidence, { key: 'Enter' });
  expect(within(screen.getByRole('article', { name: 'New product' })).getByRole('group', { name: 'Recommend when the account shows' }).textContent).toContain('Cited account fact');
  await waitFor(() => expect(screen.getByRole('button', { name: 'Review changes' })).toHaveProperty('disabled', false));
});

test('cards show removals until restored, filter to changes, and add rules in place', async () => {
  const config = { ...base, profile: { ...base.profile, capabilities: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }], hard_rules: ['Rule one'] } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  const beta = await screen.findByRole('article', { name: 'Beta' });
  expect(screen.getByRole('button', { name: 'Review changes' })).toHaveProperty('disabled', true);
  fireEvent.click(within(beta).getByRole('button', { name: 'Remove' }));
  const removed = screen.getByRole('article', { name: 'Beta' });
  expect(removed.textContent).toContain('Will be removed');
  expect(screen.getByRole('button', { name: 'Review changes' })).toHaveProperty('disabled', false);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Changed only' }));
  expect(screen.queryByRole('article', { name: 'Alpha' })).toBeNull();
  fireEvent.click(within(removed).getByRole('button', { name: 'Restore' }));
  expect(screen.getByText('Nothing in this section has changed.')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox', { name: 'Changed only' }));
  expect(screen.getByRole('article', { name: 'Beta' }).textContent).toContain('Live');
  expect(screen.getByRole('button', { name: 'Review changes' })).toHaveProperty('disabled', true);

  fireEvent.click(screen.getByRole('tab', { name: 'Rules & ICP' }));
  fireEvent.click(screen.getByRole('button', { name: '+ Add rule' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Rule' }), { target: { value: 'Rule two' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  const rules = screen.getAllByRole('article', { name: 'Hard rule' });
  expect(rules.map(rule => rule.textContent?.includes('New'))).toEqual([false, true]);
  expect(rules[1].textContent).toContain('Rule two');
  fireEvent.click(within(rules[0]).getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Rule' }), { target: { value: 'Changed' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getAllByRole('article', { name: 'Hard rule' })[0].textContent).toContain('Rule one');
  expect(screen.getAllByRole('article', { name: 'Hard rule' })[0].textContent).toContain('Live');
});

test.each([
  ['Problems', '+ Add problem', 'Slow delivery', 'New problem', 'Name'],
  ['Urgency drivers', '+ Add urgency driver', 'Fixed deadline', 'New urgency driver', 'Type'],
])('%s keeps a replacement new and the removed entry restorable', async (section, add, original, replacement, field) => {
  const config = { ...base, profile: {
    ...base.profile, problems: [{ id: 'slow_delivery', executive_objective: 'Ship faster' }],
    urgency_drivers: [{ type: 'fixed_deadline', qualifies: 'Launch date', raises: [] }],
  } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  const cards = within(screen.getByRole('region', { name: section }));
  const originalCard = () => within(cards.getByRole('article', { name: original }));
  fireEvent.click(originalCard().getByRole('button', { name: 'Remove' }));
  fireEvent.click(cards.getByRole('button', { name: add }));
  const newCard = within(cards.getByRole('article', { name: replacement }));
  expect(newCard.getByText('New')).toBeTruthy();
  const input = newCard.getByRole('textbox', { name: field });
  expect(input).toHaveProperty('readOnly', false);
  expect(originalCard().getByRole('button', { name: 'Restore' })).toHaveProperty('disabled', true);
  fireEvent.change(input, { target: { value: 'Replacement entry' } });
  fireEvent.click(cards.getByRole('button', { name: 'Done' }));
  expect(within(cards.getByRole('article', { name: 'Replacement entry' })).getByText('New')).toBeTruthy();
  fireEvent.click(originalCard().getByRole('button', { name: 'Restore' }));
  expect(originalCard().getByText('Live')).toBeTruthy();
});

test('profile entries and references are readable without changing the IDs sent for review', async () => {
  const config = { ...base, profile: {
    ...base.profile,
    problems: [
      { id: 'slow_product_delivery', executive_objective: 'Ship faster', owners: ['CTO'], observable: ['Platform rebuild'] },
      { id: 'governance_risk', executive_objective: 'Meet obligations' },
    ],
    urgency_drivers: [{ type: 'fixed_deadline', qualifies: 'Launch date', raises: ['slow_product_delivery'] }],
    executive_outcomes: ['risk', 'revenue_growth'],
    icp: { segments: [{ band: 'Enterprise', score_on: 'Complexity' }, { band: 'SMB', score_on: 'Product maturity' }] },
  } };
  const request = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: !init?.method, json: async () => init?.method ? { error: 'Mock response' } : config,
  }));
  vi.stubGlobal('fetch', request);
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  const problems = within(screen.getByRole('region', { name: 'Problems' }));
  expect(problems.getAllByRole('article')).toHaveLength(2);
  const slow = within(problems.getByRole('article', { name: 'Slow product delivery' }));
  for (const text of ['Executive objective', 'Ship faster', 'Owners', 'CTO', 'What we look for', 'Platform rebuild']) {
    expect(slow.getByText(text)).toBeTruthy();
  }
  expect(slow.queryByText('slow_product_delivery')).toBeNull();
  fireEvent.click(slow.getByRole('button', { name: 'Edit' }));
  const problemId = slow.getByRole('textbox', { name: 'ID' });
  expect(problemId).toHaveProperty('value', 'Slow product delivery');
  expect(problemId).toHaveProperty('readOnly', true);
  fireEvent.click(slow.getByRole('button', { name: 'Done' }));
  const outcomes = within(screen.getByRole('article', { name: 'Executive outcomes' }));
  expect(outcomes.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Risk', 'Revenue growth']);
  const icp = within(screen.getByRole('article', { name: 'ICP signals' }));
  expect(icp.getAllByRole('listitem').map(item => item.textContent)).toEqual(['EnterpriseScore onComplexity', 'SMBScore onProduct maturity']);

  fireEvent.click(problems.getByRole('button', { name: '+ Add problem' }));
  expect(problems.getByRole('article', { name: 'New problem' })).toBeTruthy();
  fireEvent.click(problems.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(within(problems.getByRole('article', { name: 'Governance risk' })).getByRole('button', { name: 'Remove' }));
  fireEvent.click(within(problems.getByRole('article', { name: 'Governance risk' })).getByRole('button', { name: 'Restore' }));

  const driver = within(screen.getByRole('article', { name: 'Fixed deadline' }));
  expect(driver.getByText('Qualifies when')).toBeTruthy();
  expect(driver.getByText('Slow product delivery')).toBeTruthy();
  fireEvent.click(driver.getByRole('button', { name: 'Edit' }));
  expect(driver.getByRole('textbox', { name: 'Type' })).toHaveProperty('value', 'Fixed deadline');
  expect(driver.getByRole('textbox', { name: 'Type' })).toHaveProperty('readOnly', true);
  expect(driver.getByRole('button', { name: 'Slow product delivery' }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(driver.getByRole('button', { name: 'Governance risk' }));
  fireEvent.change(driver.getByRole('textbox', { name: 'Qualifies when' }), { target: { value: 'Confirmed launch date' } });
  fireEvent.click(driver.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: '+ Add urgency driver' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Type' }), { target: { value: 'Customer Launch' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await screen.findByRole('alert');
  const put = request.mock.calls.find(([, init]) => init?.method === 'PUT');
  expect(JSON.parse(String(put?.[1]?.body)).profile).toEqual({
    ...config.profile, urgency_drivers: [
      { type: 'fixed_deadline', qualifies: 'Confirmed launch date', raises: ['slow_product_delivery', 'governance_risk'] },
      { type: 'customer_launch', qualifies: '', raises: [] },
    ],
  });
});

test('adding a problem link to a text-only urgency driver retains its description in the proposal', async () => {
  const description = 'A dated platform migration';
  const config = { ...base, profile: { ...base.profile,
    problems: [{ id: 'slow_delivery', executive_objective: 'Ship faster' }],
    urgency_drivers: [description],
  } };
  const request = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: !init?.method, json: async () => init?.method ? { error: 'Mock response' } : config,
  }));
  vi.stubGlobal('fetch', request);
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  const drivers = within(screen.getByRole('region', { name: 'Urgency drivers' }));
  const driver = within(drivers.getByRole('article'));
  fireEvent.click(driver.getByRole('button', { name: 'Edit' }));
  expect(driver.getByRole('textbox', { name: 'Qualifies when' })).toHaveProperty('value', description);
  fireEvent.click(driver.getByRole('button', { name: 'Slow delivery' }));
  fireEvent.click(driver.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await screen.findByRole('alert');
  const put = request.mock.calls.find(([, init]) => init?.method === 'PUT');
  expect(JSON.parse(String(put?.[1]?.body)).profile.urgency_drivers).toEqual([
    { qualifies: description, raises: ['slow_delivery'] },
  ]);
});

test('editing a text-only driver after removing its predecessor retains Undo without a duplicate Restore', async () => {
  const description = 'A dated platform migration';
  const config = { ...base, profile: { ...base.profile,
    problems: [{ id: 'slow_delivery', executive_objective: 'Ship faster' }],
    urgency_drivers: ['A new regulation', 'A funding round', description,
      { type: 'fixed_deadline', qualifies: 'A launch date', raises: [] }],
  } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  const drivers = within(screen.getByRole('region', { name: 'Urgency drivers' }));
  const cardFor = (text: string) => within(drivers.getAllByRole('article').find(card => within(card).queryByText(text, { exact: true }))!);
  fireEvent.click(cardFor('A new regulation').getByRole('button', { name: 'Remove' }));
  fireEvent.click(cardFor(description).getByRole('button', { name: 'Edit' }));
  fireEvent.click(cardFor('Qualifies when').getByRole('button', { name: 'Slow delivery' }));
  fireEvent.click(drivers.getByRole('button', { name: 'Done' }));
  expect(drivers.getAllByRole('button', { name: 'Restore' })).toHaveLength(1);
  fireEvent.click(drivers.getByRole('button', { name: 'Undo edits' }));
  expect(cardFor(description).getByText('Live')).toBeTruthy();
  expect(cardFor('A funding round').getByText('Live')).toBeTruthy();
  expect(cardFor('Fixed deadline').getByText('Live')).toBeTruthy();
  fireEvent.click(drivers.getByRole('button', { name: 'Restore' }));
  expect(drivers.getAllByText('Live')).toHaveLength(4);
  expect(drivers.getAllByRole('article').map(card => card.textContent)).toEqual([
    expect.stringContaining('A new regulation'), expect.stringContaining('A funding round'),
    expect.stringContaining(description), expect.stringContaining('Fixed deadline'),
  ]);
});

test('a reordered historical draft matches mixed urgency drivers regardless of position', async () => {
  const first = 'A dated platform migration';
  const second = 'A funding round';
  const fixed = { type: 'fixed_deadline', qualifies: 'A launch date', raises: [] };
  const profile = { ...base.profile, urgency_drivers: [first, second, fixed] };
  const config = { ...base, profile };
  const older = { ...base, revision: 0, profile: { ...profile, urgency_drivers: [fixed, second, first] } };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => ({ ok: true, json: async () =>
    path === '/api/research-config/versions' ? { versions: [older] }
      : path === '/api/research-config/versions/0' ? older : config })));
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  fireEvent.click(screen.getByRole('button', { name: 'Version history' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Restore as draft' }));
  const drivers = within(screen.getByRole('region', { name: 'Urgency drivers' }));
  await within(drivers.getByRole('article', { name: 'Fixed deadline' })).findByText('Live');
  await waitFor(() => expect(drivers.getAllByRole('article').map(card => card.textContent)).toEqual([
    expect.stringContaining('Fixed deadline'), expect.stringContaining(second), expect.stringContaining(first),
  ]));
  expect(drivers.getAllByText('Live')).toHaveLength(3);
  expect(drivers.queryByRole('button', { name: 'Restore' })).toBeNull();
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
  fireEvent.click(await screen.findByRole('tab', { name: 'Prompts' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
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

test('leaving the review with a typed but unsaved card comment asks first', async () => {
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  let review: ChangeReview | null = null;
  vi.stubGlobal('fetch', vi.fn(async (path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    let json: unknown = path === '/api/research-config' ? base : { ready: false, keys: {} };
    if (path === '/api/research-config/review' && init?.method === 'PUT') json = { review: review = reviewOf(body.prompts.prompt) };
    else if (path === '/api/research-config/review') json = { review };
    return { ok: true, json: async () => json };
  }));
  renderEditor(<LocalApp />);
  fireEvent.click(await screen.findByRole('tab', { name: 'Prompts' }));
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Prompt text' }), { target: { value: 'Proposed text' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  await screen.findByLabelText('Sample prompt change');
  fireEvent.click(screen.getByRole('button', { name: 'Comment' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Comment' }), { target: { value: 'Half-written note' } });
  fireEvent.click(screen.getByRole('button', { name: 'Briefs' }));
  await screen.findByRole('dialog', { name: 'Discard unsaved changes?' });
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
  expect(screen.getByRole('textbox', { name: 'Comment' })).toHaveProperty('value', 'Half-written note');
});

test('record diffs list only the changed fields by name', () => {
  render(<Diff label="Product edits" before={{ name: 'A', value_ladder: { executive_objective: 'Old' } }} after={{ name: 'A', value_ladder: { executive_objective: 'New' } }} />);
  expect(screen.getByRole('group', { name: 'Product edits' }).textContent).toBe('Value ladder › Executive objective− Old\n+ New\n');
});

test('cancel undoes an add, other cards lock while one is open, and proof cards offer missing fields', async () => {
  const config = { ...base, profile: { ...base.profile, capabilities: [{ id: 'a', name: 'Alpha' }, { id: 'b', name: 'Beta' }],
    proof_library: [{ id: 'p1', customer: 'Acme', capabilities: ['a'], quote: 'Fast' }] } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  fireEvent.click(within(await screen.findByRole('article', { name: 'Beta' })).getByRole('button', { name: 'Edit' }));
  expect(within(screen.getByRole('article', { name: 'Alpha' })).getByRole('button', { name: 'Remove' })).toHaveProperty('disabled', true);
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  fireEvent.click(screen.getByRole('button', { name: '+ Add product' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Product name' }), { target: { value: 'Gamma' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(screen.getAllByRole('article').map(card => card.getAttribute('aria-label'))).not.toContain('Gamma');
  expect(screen.getByRole('button', { name: 'Review changes' })).toHaveProperty('disabled', true);

  fireEvent.click(screen.getByRole('tab', { name: 'Proof points' }));
  fireEvent.click(within(screen.getByRole('article', { name: 'Acme' })).getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Metric' }), { target: { value: '2x faster' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  const acme = screen.getByRole('article', { name: 'Acme' });
  expect(acme.textContent).toContain('2x faster');
  expect(within(acme).getByRole('group', { name: 'Acme edits' }).textContent).toBe('Metric+ 2x faster\n');
});

test('product editing reads as a value story: chips for buyers and problems, ID set from the name for a new product', async () => {
  const config = { ...base, profile: { ...base.profile, problems: [{ id: 'slow_delivery' }, { id: 'governance_risk' }], capabilities: [{ id: 'a', name: 'Alpha', buyers: ['CDO'], solves: ['slow_delivery'] }] } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  fireEvent.click(within(await screen.findByRole('article', { name: 'Alpha' })).getByRole('button', { name: 'Edit' }));
  expect(screen.getByRole('textbox', { name: 'ID' })).toHaveProperty('value', 'A');
  fireEvent.click(screen.getByRole('button', { name: 'Remove CDO' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Add a buyer' }), { target: { value: 'VP Design' } });
  fireEvent.keyDown(screen.getByRole('textbox', { name: 'Add a buyer' }), { key: 'Enter' });
  const governance = screen.getByRole('button', { name: 'Governance risk' });
  expect(governance.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(governance);
  const buyer = screen.getByRole('textbox', { name: 'Add a buyer' }) as HTMLInputElement;
  fireEvent.change(buyer, { target: { value: 'Head of' } });
  buyer.setSelectionRange(0, 7);
  fireEvent.paste(buyer, { clipboardData: { getData: () => 'Head of Product\nCTO\n' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  const edits = within(screen.getByRole('article', { name: 'Alpha' })).getByRole('group', { name: 'Alpha edits' }).textContent;
  expect(edits).toContain('− CDO');
  expect(edits).toContain('+ VP Design');
  expect(edits).toContain('+ governance_risk');
  expect(edits).toContain('+ Head of Product\n+ CTO');
  expect(edits).not.toContain('+ Head of\n');
  fireEvent.click(screen.getByRole('button', { name: '+ Add product' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Product name' }), { target: { value: 'Dev Mode + Code' } });
  expect(screen.getByRole('textbox', { name: 'ID' })).toHaveProperty('value', 'Dev mode code');
});

test('a product ID flagged by validation stays editable while it is retyped', async () => {
  const config = { ...base, profile: { ...base.profile, capabilities: [{ id: 'a', name: 'Alpha' }] } };
  const request = vi.fn(async (_path: string, init?: RequestInit) => ({
    ok: !init?.method,
    json: async () => init?.method ? { error: 'Fix validation issues before saving.', issues: [{ id: 'profile', path: 'capabilities.0.id', message: 'Duplicate product ID.' }] } : config,
  }));
  vi.stubGlobal('fetch', request);
  renderEditor();
  fireEvent.click(within(await screen.findByRole('article', { name: 'Alpha' })).getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Product name' }), { target: { value: 'Alpha 2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  fireEvent.click(screen.getByRole('button', { name: 'Review changes' }));
  const id = await screen.findByRole('textbox', { name: 'ID' });
  fireEvent.change(id, { target: { value: 'a' + '2' } });
  fireEvent.change(screen.getByRole('textbox', { name: 'ID' }), { target: { value: 'a2x' } });
  expect(screen.getByRole('textbox', { name: 'ID' })).toHaveProperty('value', 'a2x');
});

test('undoing an edit to the rule after a deleted one restores that rule, not the deleted one', async () => {
  const config = { ...base, profile: { ...base.profile, hard_rules: ['Never quote prices', 'Cite a source for every metric', 'Name the customer'] } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  fireEvent.click(within(screen.getAllByRole('article', { name: 'Hard rule' })[0]).getByRole('button', { name: 'Remove' }));
  const cite = screen.getAllByRole('article', { name: 'Hard rule' }).find(rule => rule.textContent?.includes('Cite a source'))!;
  fireEvent.click(within(cite).getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Rule' }), { target: { value: 'Cite a public source for every metric' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  const edited = screen.getAllByRole('article', { name: 'Hard rule' }).find(rule => rule.textContent?.includes('public source'))!;
  expect(edited.textContent).toContain('Edited');
  fireEvent.click(within(edited).getByRole('button', { name: 'Undo edits' }));
  const rules = screen.getAllByRole('article', { name: 'Hard rule' });
  expect(rules.find(rule => rule.textContent?.includes('Cite a source'))?.textContent).toContain('Live');
  expect(rules.find(rule => rule.textContent?.includes('Never quote prices'))?.textContent).toContain('Will be removed');
});

test('loading a version while a card is open closes it, so Cancel cannot overwrite the loaded version', async () => {
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  const live = { ...base, revision: 2, profile: { ...base.profile, capabilities: [{ id: 'a', name: 'Alpha' }] } };
  const older = { ...live, revision: 1, profile: { ...live.profile, capabilities: [{ id: 'a', name: 'Alpha v1' }] } };
  vi.stubGlobal('fetch', vi.fn(async (path: string) => ({ ok: true, json: async () =>
    path === '/api/research-config/versions' ? { versions: [{ revision: 2, savedAt: null }, { revision: 1, savedAt: null }] }
      : path === '/api/research-config/versions/1' ? older : live })));
  renderEditor();
  fireEvent.click(within(await screen.findByRole('article', { name: 'Alpha' })).getByRole('button', { name: 'Edit' }));
  fireEvent.click(screen.getByRole('button', { name: 'Version history' }));
  fireEvent.click((await screen.findAllByRole('button', { name: 'Restore as draft' }))[1]);
  const loaded = await screen.findByRole('article', { name: 'Alpha v1' });
  expect(screen.queryByRole('textbox', { name: 'Product name' })).toBeNull();
  expect(within(loaded).queryByRole('button', { name: 'Cancel' })).toBeNull();
  expect(within(loaded).getByRole('button', { name: 'Edit' })).toHaveProperty('disabled', false);
});

test('a review edit to one rule keeps a multi-line rule in one piece', async () => {
  const act = vi.fn(async () => true);
  const rules = ['Never quote prices.\nPoint to the pricing page instead.', 'Cite a source'];
  const view: ChangeReview = { ...reviewOf('x'), items: [{ id: 'section:hard_rules', group: 'rules', title: 'Hard rules', value: rules, current: rules, before: rules.slice(1),
    hash: 'h', flags: [], chips: [], removable: true, kind: 'change', review: { status: 'pending', comments: [] } }] };
  render(<GuidedReview view={view} busy={false} act={act} approveAll={async () => true} signOff={async () => true}
    signOffLabel="Sign off" confirmLabel="I reviewed it" signOffNote="" />);
  fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Entry 2' }), { target: { value: 'Cite a public source' } });
  fireEvent.click(screen.getByRole('button', { name: 'Add entry' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Entry 3' }), { target: { value: 'Name the customer' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save & approve' }));
  expect(act).toHaveBeenCalledWith({ id: 'section:hard_rules', action: 'edit_approve', value: [rules[0], 'Cite a public source', 'Name the customer'] });
});

test('a list diff shows two entries merged into one multi-line entry', () => {
  render(<Diff label="Rule edits" before={['Never quote prices', 'Cite a source']} after={['Never quote prices\nCite a source']} />);
  expect(screen.getByLabelText('Rule edits').textContent).toBe('− Never quote prices\n− Cite a source\n+ "Never quote prices\\nCite a source"\n');
});

test('restoring a rule while an earlier one is still removed puts it back in its own place', async () => {
  const config = { ...base, profile: { ...base.profile, hard_rules: ['Rule A', 'Rule B', 'Rule C'] } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  fireEvent.click(within(screen.getAllByRole('article', { name: 'Hard rule' })[0]).getByRole('button', { name: 'Remove' }));
  fireEvent.click(within(screen.getAllByRole('article', { name: 'Hard rule' })[0]).getByRole('button', { name: 'Remove' }));
  const b = screen.getAllByRole('article', { name: 'Hard rule' }).find(rule => rule.textContent?.includes('Rule B'))!;
  fireEvent.click(within(b).getByRole('button', { name: 'Restore' }));
  const kept = screen.getAllByRole('article', { name: 'Hard rule' }).filter(rule => rule.textContent?.includes('Live'));
  expect(kept.map(rule => rule.textContent?.includes('Rule B') ? 'B' : 'C')).toEqual(['B', 'C']);
});

test('a list diff shows a newline that replaced literal text', () => {
  render(<Diff label="Rule edits" before={['A ↵ B']} after={['A\nB']} />);
  expect(screen.getByLabelText('Rule edits').textContent).toBe('− A ↵ B\n+ "A\\nB"\n');
});

test('restoring a rule after its predecessor was rewritten puts it after the rewrite', async () => {
  const config = { ...base, profile: { ...base.profile, hard_rules: ['Never quote prices', 'Cite a source', 'Name the customer'] } };
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => config })));
  renderEditor();
  fireEvent.click(await screen.findByRole('tab', { name: 'Rules & ICP' }));
  fireEvent.click(within(screen.getAllByRole('article', { name: 'Hard rule' })[1]).getByRole('button', { name: 'Remove' }));
  fireEvent.click(within(screen.getAllByRole('article', { name: 'Hard rule' })[0]).getByRole('button', { name: 'Edit' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Rule' }), { target: { value: 'Keep pricing out' } });
  fireEvent.click(screen.getByRole('button', { name: 'Done' }));
  const cite = screen.getAllByRole('article', { name: 'Hard rule' }).find(rule => rule.textContent?.includes('Cite a source'))!;
  fireEvent.click(within(cite).getByRole('button', { name: 'Restore' }));
  const order = screen.getAllByRole('article', { name: 'Hard rule' }).filter(rule => !rule.textContent?.includes('Will be removed'))
    .map(rule => ['Keep pricing out', 'Cite a source', 'Name the customer'].find(text => rule.textContent?.includes(text)));
  expect(order).toEqual(['Keep pricing out', 'Cite a source', 'Name the customer']);
});
