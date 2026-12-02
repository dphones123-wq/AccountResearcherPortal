import type { ProfileValue, ResearchConfig } from './api';

export function cleanProfile(value: ProfileValue): ProfileValue {
  if (Array.isArray(value)) return value.filter(item => typeof item !== 'string' || item.trim()).map(cleanProfile);
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cleanProfile(item)]));
  return value;
}

export function promptEdits(base: ResearchConfig, draft: ResearchConfig) {
  const previous = new Map(base.prompts.map(prompt => [prompt.id, prompt.text]));
  return Object.fromEntries(draft.prompts.filter(prompt => prompt.text !== previous.get(prompt.id)).map(prompt => [prompt.id, prompt.text]));
}

export function diffLines(defaultText: string, text: string) {
  if (defaultText === text) return [];
  const before = defaultText.split('\n');
  const after = text.split('\n');
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start += 1;
  let end = 0;
  while (end < before.length - start && end < after.length - start && before[before.length - end - 1] === after[after.length - end - 1]) end += 1;
  const a = before.slice(start, before.length - end);
  const b = after.slice(start, after.length - end);
  const rows: { kind: 'same' | 'added' | 'removed'; text: string }[] = before.slice(0, start).map(text => ({ kind: 'same', text }));
  if (a.length * b.length > 1_000_000) {
    rows.push(...a.map(text => ({ kind: 'removed' as const, text })), ...b.map(text => ({ kind: 'added' as const, text })));
  } else {
    const lcs = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
    for (let i = a.length - 1; i >= 0; i -= 1) {
      for (let j = b.length - 1; j >= 0; j -= 1) {
        lcs[i][j] = a[i] === b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
      }
    }
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && a[i] === b[j]) {
        rows.push({ kind: 'same', text: a[i] }); i += 1; j += 1;
      } else if (i < a.length && (j === b.length || lcs[i + 1][j] >= lcs[i][j + 1])) {
        rows.push({ kind: 'removed', text: a[i++] });
      } else {
        rows.push({ kind: 'added', text: b[j++] });
      }
    }
  }
  if (end) rows.push(...before.slice(-end).map(text => ({ kind: 'same' as const, text })));
  return rows;
}

// Carries only the edits made after proposing onto the newly activated version, so reviewer
// edits and removals made during review do not come back as draft changes.
type Entry = { id: string };
const byId = (value: unknown): value is Entry[] => Array.isArray(value) && value.every(e => !!e && typeof e === 'object' && typeof (e as Entry).id === 'string');
// Walks the draft list in order: entries unchanged since proposing take the activated (reviewed) version,
// or stay out if review dropped them; edited, new and repeated-id entries come from the draft. Entries
// only the activated version has (e.g. a deletion review rejected) keep their place unless the draft re-adds them.
// An entry both edited after proposing and reviewed takes only the fields the draft changed.
const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value);
function mergeFields(before: Record<string, unknown>, now: Record<string, unknown>, reviewed: Record<string, unknown>): Record<string, unknown> {
  const out = { ...reviewed };
  for (const key of new Set([...Object.keys(before), ...Object.keys(now)])) {
    if (JSON.stringify(before[key]) === JSON.stringify(now[key])) continue;
    if (!(key in now)) delete out[key];
    else {
      const oldValue = before[key], draftValue = now[key], reviewedValue = reviewed[key];
      out[key] = isRecord(oldValue) && isRecord(draftValue) && isRecord(reviewedValue)
        ? mergeFields(oldValue, draftValue, reviewedValue) : draftValue;
    }
  }
  return out;
}
function mergeEntries(before: Entry[], now: Entry[], onto: Entry[]) {
  const was = new Map(before.map(e => [e.id, JSON.stringify(e)]));
  const prior = new Map(before.map(e => [e.id, e as unknown as Record<string, unknown>]));
  const reviewed = new Map(onto.map(e => [e.id, e]));
  const seen = new Set<string>();
  const out: Entry[] = [];
  for (const e of now) {
    const first = !!e.id && !seen.has(e.id);
    seen.add(e.id);
    const r = reviewed.get(e.id);
    if (first && was.get(e.id) === JSON.stringify(e)) { if (r) out.push(r); }
    else if (first && r && prior.has(e.id)) out.push({ ...mergeFields(prior.get(e.id)!, e, r), id: e.id });
    else out.push(e);
  }
  onto.forEach((e, i) => {
    if (was.has(e.id) || seen.has(e.id)) return;
    // Keep it where the activated version has it: right after its nearest earlier neighbour still in the list.
    let at = 0;
    for (let k = i - 1; k >= 0; k--) {
      const j = out.findIndex(o => o.id === onto[k].id);
      if (j >= 0) { at = j + 1; break; }
    }
    out.splice(at, 0, e);
  });
  return out;
}

// A draft loaded from Version history stays exactly as loaded (plus any edits since) on the new version, so it can be proposed as a rollback.
export function keepDraft(draft: ResearchConfig, activated: ResearchConfig): ResearchConfig {
  const text = new Map(draft.prompts.map(prompt => [prompt.id, prompt.text]));
  return { ...activated, profile: draft.profile, prompts: activated.prompts.map(prompt => text.has(prompt.id) ? { ...prompt, text: text.get(prompt.id)! } : prompt) };
}

export function rebaseDraft(old: ResearchConfig, proposed: string, draft: ResearchConfig, activated: ResearchConfig): ResearchConfig {
  // No snapshot (a proposal reopened after reload): every draft edit counts as made after proposing.
  const [proposedProfile, proposedEdits] = JSON.parse(proposed || '[false, {}]') as [ResearchConfig['profile'] | false, Record<string, string>];
  const oldText = new Map(old.prompts.map(prompt => [prompt.id, prompt.text]));
  const later = new Map(draft.prompts.filter(prompt => prompt.text !== (proposedEdits[prompt.id] ?? oldText.get(prompt.id))).map(prompt => [prompt.id, prompt.text]));
  const prompts = activated.prompts.map(prompt => later.has(prompt.id) ? { ...prompt, text: later.get(prompt.id)! } : prompt);
  const before = (proposedProfile || old.profile) as Record<string, unknown> | null;
  const now = draft.profile as Record<string, unknown> | null;
  if (!before || !now || !activated.profile) return { ...activated, prompts };
  const profile: Record<string, unknown> = { ...activated.profile };
  for (const key of new Set([...Object.keys(before), ...Object.keys(now)])) {
    if (JSON.stringify(before[key]) === JSON.stringify(now[key])) continue;
    if (!(key in now)) delete profile[key];
    else profile[key] = byId(before[key]) && byId(now[key]) && byId(profile[key]) ? mergeEntries(before[key] as Entry[], now[key] as Entry[], profile[key] as Entry[]) : now[key];
  }
  return { ...activated, prompts, profile: profile as ResearchConfig['profile'] };
}
