import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { OnboardingDetail } from './OnboardingReview';
import type { OnboardingReview, ReviewItem } from './api';

afterEach(() => vi.unstubAllGlobals());
beforeAll(() => {
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true; };
});

type Status = ReviewItem['review']['status'];
const card = (id: string, group: ReviewItem['group'], title: string, status: Status, extra: Partial<ReviewItem> = {}): ReviewItem => ({
  id, group, title, value: { name: title }, current: { name: title }, hash: id, flags: [], chips: [], removable: true,
  review: { status, comments: [] }, ...extra,
});

// A small in-memory stand-in for the local server: it applies actions the way src/guided-review.mjs does.
function server({ vendorName = 'Figma', installTarget = 'Figma' } = {}) {
  const items: ReviewItem[] = [
    card('cap:design', 'products', 'Figma Design', 'pending'),
    card('cap:advisory', 'products', 'Advisory Services', 'pending', { flags: ['No public proof'] }),
    card('proof:p_acme', 'proof', 'Acme', 'pending', { current: { customer: 'Acme', quote: 'We ship faster', source: 'acme.example/blog' }, chips: ['Third-party'] }),
  ];
  let signoff: OnboardingReview['signoff'] = null;
  let installed: OnboardingReview['installed'] = null;
  const view = (): OnboardingReview => {
    const pending = items.filter(i => i.review.status === 'pending').length;
    const groups: OnboardingReview['summary']['groups'] = {};
    for (const i of items) {
      const g = groups[i.group] ??= { total: 0, pending: 0, approved: 0, removed: 0 };
      g.total++; g[i.review.status]++;
    }
    return { id: 'figma-onboarded', vendorName, installTarget, installable: vendorName === installTarget, signoff, installed, updatedAt: null, items: structuredClone(items),
      summary: { groups, pending, flagged: items.filter(i => i.flags.length).length, comments: 0, edited: items.filter(i => i.review.edited !== undefined).length,
        removed: items.filter(i => i.review.status === 'removed').length, total: items.length, issues: [], blockers: pending ? ['pending'] : [], ready: !pending } };
  };
  const fetch = vi.fn(async (path: string, init?: RequestInit) => {
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const item = items.find(i => i.id === body.id);
    signoff = path.endsWith('/install') ? signoff : init?.method ? null : signoff;
    if (path.endsWith('/action') && item) {
      if (body.action === 'approve' || body.action === 'restore') item.review.status = body.action === 'approve' ? 'approved' : 'pending';
      if (body.action === 'remove') item.review.status = 'removed';
      if (body.action === 'edit_approve') { item.review.edited = body.value; item.current = body.value; item.review.status = 'approved'; }
    }
    if (path.endsWith('/approve-all')) for (const i of items) if (!i.flags.length && i.review.status === 'pending' && (!body.group || i.group === body.group)) i.review.status = 'approved';
    if (path.endsWith('/signoff')) signoff = { by: body.by, at: '2026-12-01T00:00:00Z', approved: 3, edited: 0, removed: 0, flagged: 1, comments: 0 };
    if (path.endsWith('/install')) { installed = { revision: 4, at: '2026-12-01T00:00:00Z' }; return { ok: true, json: async () => ({ config: { revision: 4 }, review: view() }) }; }
    return { ok: true, json: async () => view() };
  });
  return { fetch, items };
}

const renderDetail = () => render(<MemoryRouter initialEntries={['/setup/onboarding/figma-onboarded']}>
  <Routes><Route path="/setup/onboarding/:id" element={<OnboardingDetail />} /></Routes></MemoryRouter>);

test('approve all skips flagged cards, edits persist, remove/restore works and install waits for sign-off', async () => {
  const { fetch, items } = server();
  vi.stubGlobal('fetch', fetch);
  renderDetail();
  await screen.findByRole('heading', { name: 'Review Figma profile draft' });
  const install = screen.getByRole('button', { name: 'Install profile' });
  expect(install).toHaveProperty('disabled', true);
  expect(screen.getByText('No public proof')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Approve all unflagged' }));
  await screen.findAllByText('Approved');
  expect(items.map(i => i.review.status)).toEqual(['approved', 'pending', 'approved']);

  const advisory = screen.getByRole('article', { name: 'Advisory Services' });
  fireEvent.click(within(advisory).getByRole('button', { name: 'Remove' }));
  await within(advisory).findByText('Removed');
  fireEvent.click(within(advisory).getByRole('button', { name: 'Restore' }));
  await within(advisory).findByText('Pending');
  fireEvent.click(within(advisory).getByRole('button', { name: 'Edit' }));
  fireEvent.change(within(advisory).getByRole('textbox', { name: /Name/ }), { target: { value: 'Figma Advisory' } });
  fireEvent.click(within(advisory).getByRole('button', { name: 'Save & approve' }));
  await within(advisory).findByText('Edited · approved');
  expect(fetch.mock.calls.map(([, init]) => init?.body && JSON.parse(String(init.body))).find(b => b?.action === 'edit_approve'))
    .toEqual({ id: 'cap:advisory', action: 'edit_approve', value: { name: 'Figma Advisory' } });

  fireEvent.click(screen.getByRole('tab', { name: /Proof points/ }));
  expect(screen.getByText('“We ship faster”')).toBeTruthy();
  expect(screen.getByText('Third-party')).toBeTruthy();

  fireEvent.click(screen.getByRole('button', { name: 'Sign off…' }));
  const dialog = await screen.findByRole('dialog', { name: 'Sign off' });
  fireEvent.change(within(dialog).getByRole('textbox', { name: 'Your name' }), { target: { value: 'Dana' } });
  fireEvent.click(within(dialog).getByRole('checkbox'));
  fireEvent.click(within(dialog).getByRole('button', { name: 'Sign off' }));
  await screen.findByText('Signed off by Dana. Install it to use it for future briefs.');
  fireEvent.click(screen.getByRole('button', { name: 'Install profile' }));
  await screen.findByText(/Installed as version 4\. Future briefs/);
  expect(screen.getByText('Installed · version 4')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Install profile' })).toHaveProperty('disabled', true);
});

test('needs-attention filter shows only flagged cards and a draft for another vendor cannot be installed', async () => {
  vi.stubGlobal('fetch', server({ vendorName: 'Acme', installTarget: 'Figma' }).fetch);
  renderDetail();
  await screen.findByRole('heading', { name: 'Review Acme profile draft' });
  fireEvent.click(screen.getByRole('checkbox', { name: 'Needs attention only' }));
  expect(screen.queryByRole('article', { name: 'Figma Design' })).toBeNull();
  expect(screen.getByRole('article', { name: 'Advisory Services' })).toBeTruthy();
  expect(screen.getByText(/This draft is for Acme; this app runs Figma/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Install profile' })).toHaveProperty('disabled', true);
});

test('unfinished edits survive switching tabs and each sign-off needs a fresh confirmation', async () => {
  vi.stubGlobal('fetch', server().fetch);
  renderDetail();
  const design = await screen.findByRole('article', { name: 'Figma Design' });
  fireEvent.click(within(design).getByRole('button', { name: 'Edit' }));
  fireEvent.change(within(design).getByRole('textbox', { name: /Name/ }), { target: { value: 'Half typed' } });
  fireEvent.click(screen.getByRole('tab', { name: /Proof points/ }));
  fireEvent.click(screen.getByRole('tab', { name: /Products/ }));
  expect(within(screen.getByRole('article', { name: 'Figma Design' })).getByRole('textbox', { name: /Name/ })).toHaveProperty('value', 'Half typed');

  fireEvent.click(screen.getByRole('button', { name: 'Sign off…' }));
  const first = await screen.findByRole('dialog', { name: 'Sign off' });
  fireEvent.click(within(first).getByRole('checkbox'));
  fireEvent.click(within(first).getByRole('button', { name: 'Cancel' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sign off…' }));
  expect(within(await screen.findByRole('dialog', { name: 'Sign off' })).getByRole('checkbox')).toHaveProperty('checked', false);
});
