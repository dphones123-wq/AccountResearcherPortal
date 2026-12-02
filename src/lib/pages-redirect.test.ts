import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, test, vi } from 'vitest';
import { pagesRedirectTarget } from './pages-redirect';

const oldOrigin = 'https://dbarrett-art.github.io';
const newOrigin = 'https://dphones123-wq.github.io';
const base = '/AccountResearcherPortal';

function followPage(file: string, source: string): URL {
  const html = readFileSync(file, 'utf-8');
  const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
  if (!script) throw new Error(`Missing redirect script in ${file}`);
  const { pathname, search, hash } = new URL(source);
  const replace = vi.fn();
  runInNewContext(script, { window: { location: { pathname, search, hash, replace } } });
  expect(replace).toHaveBeenCalledTimes(1);
  return new URL(replace.mock.calls[0][0], source);
}

test.each([
  [base + '/', base + '/'],
  [
    base + '?code=a%2Bb&path=%2FAccountResearcherPortal%2Fother#access_token=fake',
    base + '/?code=a%2Bb&path=%2FAccountResearcherPortal%2Fother#access_token=fake',
  ],
])('forwards the old landing page %s without losing auth callback values', (source, target) => {
  const forwarded = followPage('redirect-old-address/index.html', oldOrigin + source);
  expect(forwarded.href).toBe(newOrigin + target);
  expect(pagesRedirectTarget(forwarded)).toBeNull();
});

test('keeps the deep path, escaped query and fragment through both Pages hops', () => {
  const path = base + '/briefs/demo%252Fid?ref=team%26view&code=a%2Bb#section';
  const forwarded = followPage('redirect-old-address/404.html', oldOrigin + path);
  expect(forwarded.href).toBe(newOrigin + path);
  const entry = followPage('public/404.html', forwarded.href);
  expect(entry.pathname).toBe(base + '/');
  expect(pagesRedirectTarget(entry)).toBe(path);
});

test('does not restore a path outside the portal', () => {
  expect(pagesRedirectTarget({
    search: '?path=%2F%2Fexample.com&__pages_redirect=1',
    hash: '#access_token=fake',
  })).toBeNull();
});
