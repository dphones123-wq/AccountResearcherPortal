import { describe, expect, it } from 'vitest';
import type { ResearchConfig } from './api';
import { keepDraft, rebaseDraft } from './research-draft';

const config = (revision: number, prompt: string, profile: Record<string, unknown>): ResearchConfig => ({
  revision, brainId: 'figma', vendorName: 'Figma', profile: profile as ResearchConfig['profile'],
  prompts: [{ id: 'm1', name: 'M1', group: 'Core', defaultText: 'a', text: prompt }, { id: 'm2', name: 'M2', group: 'Core', defaultText: 'b', text: 'b' }],
} as ResearchConfig);

describe('rebaseDraft', () => {
  it('keeps only edits made after proposing on top of the activated version', () => {
    const old = config(1, 'a', { vendor: { name: 'Figma' }, icp: 'old' });
    const proposed = JSON.stringify([{ vendor: { name: 'Figma' }, icp: 'proposed' }, { m1: 'proposed' }]);
    const draft = { ...config(1, 'proposed', { vendor: { name: 'Figma' }, icp: 'proposed', platform: 'later' }), prompts: [{ ...old.prompts[0], text: 'proposed' }, { ...old.prompts[1], text: 'later' }] };
    const activated = config(2, 'reviewer edit', { vendor: { name: 'Figma' }, icp: 'reviewer edit' });
    const next = rebaseDraft(old, proposed, draft, activated);
    expect(next.revision).toBe(2);
    expect(next.prompts.map(p => p.text)).toEqual(['reviewer edit', 'later']);
    expect(next.profile).toEqual({ vendor: { name: 'Figma' }, icp: 'reviewer edit', platform: 'later' });
  });

  it('treats every draft edit as later when the proposal was reopened without a snapshot', () => {
    const old = config(1, 'a', { icp: 'old' });
    const next = rebaseDraft(old, '', config(1, 'mine', { icp: 'mine' }), config(2, 'reviewed', { icp: 'reviewed' }));
    expect([next.prompts[0].text, next.profile]).toEqual(['mine', { icp: 'mine' }]);
  });

  it('merges list entries by id so a reviewer edit to another entry survives', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'a', n: 1 }, { id: 'b', n: 1 }] });
    const proposed = JSON.stringify([{ capabilities: [{ id: 'a', n: 2 }, { id: 'b', n: 1 }] }, {}]);
    const draft = config(1, 'a', { capabilities: [{ id: 'a', n: 2 }, { id: 'b', n: 3 }, { id: 'c', n: 1 }] });
    const activated = config(2, 'a', { capabilities: [{ id: 'a', n: 9 }, { id: 'b', n: 1 }] });
    expect(rebaseDraft(old, proposed, draft, activated).profile).toEqual({ capabilities: [{ id: 'a', n: 9 }, { id: 'b', n: 3 }, { id: 'c', n: 1 }] });
  });

  it('keeps every unfinished new row, even when they share a blank id', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'a' }] });
    const draft = config(1, 'a', { capabilities: [{ id: 'a' }, { id: '', n: 1 }, { id: '', n: 2 }] });
    const next = rebaseDraft(old, JSON.stringify([false, {}]), draft, config(2, 'a', { capabilities: [{ id: 'a' }] }));
    expect(next.profile).toEqual({ capabilities: [{ id: 'a' }, { id: '', n: 1 }, { id: '', n: 2 }] });
  });

  it('a re-added entry replaces the one review kept instead of duplicating it', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'a' }, { id: 'b', n: 1 }] });
    const proposed = JSON.stringify([{ capabilities: [{ id: 'a' }] }, {}]);
    const draft = config(1, 'a', { capabilities: [{ id: 'a' }, { id: 'b', n: 2 }] });
    const next = rebaseDraft(old, proposed, draft, config(2, 'a', { capabilities: [{ id: 'a' }, { id: 'b', n: 1 }] }));
    expect(next.profile).toEqual({ capabilities: [{ id: 'a' }, { id: 'b', n: 2 }] });
  });

  it('keeps both entries when a later draft entry reuses an existing id', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'a' }, { id: 'b', n: 1 }] });
    const draft = config(1, 'a', { capabilities: [{ id: 'a' }, { id: 'b', n: 1 }, { id: 'b', n: 2 }] });
    const next = rebaseDraft(old, JSON.stringify([false, {}]), draft, config(2, 'a', { capabilities: [{ id: 'a' }, { id: 'b', n: 1 }] }));
    expect(next.profile).toEqual({ capabilities: [{ id: 'a' }, { id: 'b', n: 1 }, { id: 'b', n: 2 }] });
  });
  it('keeps reviewer edits and removals for other entries when a draft id repeats', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'a', n: 1 }, { id: 'b', n: 1 }] });
    const proposed = JSON.stringify([{ capabilities: [{ id: 'a', n: 2 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }] }, {}]);
    const draft = config(1, 'a', { capabilities: [{ id: 'a', n: 2 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }, { id: 'b', n: 5 }] });
    const activated = config(2, 'a', { capabilities: [{ id: 'a', n: 9 }, { id: 'b', n: 1 }] });
    expect(rebaseDraft(old, proposed, draft, activated).profile).toEqual({ capabilities: [{ id: 'a', n: 9 }, { id: 'b', n: 1 }, { id: 'b', n: 5 }] });
  });
  it('keeps a product whose deletion review rejected in its original place', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'a', n: 1 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }] });
    const proposed = JSON.stringify([{ capabilities: [{ id: 'a', n: 1 }, { id: 'c', n: 1 }] }, {}]);
    const draft = config(1, 'a', { capabilities: [{ id: 'a', n: 1 }, { id: 'c', n: 2 }] });
    const activated = config(2, 'a', { capabilities: [{ id: 'a', n: 1 }, { id: 'b', n: 1 }, { id: 'c', n: 1 }] });
    expect(rebaseDraft(old, proposed, draft, activated).profile).toEqual({
      capabilities: [{ id: 'a', n: 1 }, { id: 'b', n: 1 }, { id: 'c', n: 2 }]
    });
  });
  it('keeps a reviewer correction to one field when the draft later changed another field', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'd', name: 'Design', evidence: ['x'] }] });
    const proposed = JSON.stringify([{ capabilities: [{ id: 'd', name: 'Design Pro', evidence: ['x'] }] }, {}]);
    const draft = config(1, 'a', { capabilities: [{ id: 'd', name: 'Design Pro', evidence: ['x', 'y'] }] });
    const activated = config(2, 'a', { capabilities: [{ id: 'd', name: 'Design Enterprise', evidence: ['x'] }] });
    expect(rebaseDraft(old, proposed, draft, activated).profile).toEqual({ capabilities: [{ id: 'd', name: 'Design Enterprise', evidence: ['x', 'y'] }] });
  });
  it('keeps a restored live version as the draft after the proposal is signed off', () => {
    const old = config(1, 'a', { icp: 'old' });
    const proposed = JSON.stringify([{ icp: 'new' }, { m1: 'p' }]);
    const next = rebaseDraft(old, proposed, config(1, 'a', { icp: 'old' }), config(2, 'p', { icp: 'new' }));
    expect([next.prompts[0].text, next.profile]).toEqual(['a', { icp: 'old' }]);
  });
  it('keeps distinct edits to steps in the same product value ladder', () => {
    const profile = (feature: string, team_change: string) => ({ capabilities: [{ id: 'design', value_ladder: { feature, team_change } }] });
    const old = config(1, 'a', profile('Old feature', 'Old team change'));
    const proposed = JSON.stringify([profile('Proposed feature', 'Old team change'), {}]);
    const draft = config(1, 'a', profile('Proposed feature', 'Draft team change'));
    const activated = config(2, 'a', profile('Reviewed feature', 'Old team change'));
    expect(rebaseDraft(old, proposed, draft, activated).profile).toEqual(profile('Reviewed feature', 'Draft team change'));
  });
  it('undoing an edit by hand keeps reviewer corrections to fields the editor never touched', () => {
    const old = config(1, 'a', { capabilities: [{ id: 'd', name: 'Design', not_when: 'x' }] });
    const proposed = JSON.stringify([{ capabilities: [{ id: 'd', name: 'Design Pro', not_when: 'x' }] }, {}]);
    const activated = config(2, 'a', { capabilities: [{ id: 'd', name: 'Design Pro', not_when: 'reviewer' }] });
    const next = rebaseDraft(old, proposed, config(1, 'a', { capabilities: [{ id: 'd', name: 'Design', not_when: 'x' }] }), activated);
    expect(next.profile).toEqual({ capabilities: [{ id: 'd', name: 'Design', not_when: 'reviewer' }] });
  });
  it('keepDraft puts a version restored from history on the new version unchanged', () => {
    const restored = config(1, 'a', { capabilities: [{ id: 'd', name: 'Design', not_when: 'x' }] });
    const next = keepDraft(restored, config(2, 'p', { capabilities: [{ id: 'd', name: 'Design Pro', not_when: 'reviewer' }] }));
    expect([next.revision, next.profile, next.prompts[0].text]).toEqual([2, restored.profile, 'a']);
  });
});
