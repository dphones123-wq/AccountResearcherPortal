import { useEffect, useMemo, useState } from 'react';
import type { ProfileValue, ResearchConfig, ResearchIssue, ReviewGroup, VendorProfile } from './api';
import { Diff, groupLabels } from './GuidedReview';
import { Field, Fields, Panel } from './ProfileFields';
import { array, mapping, title } from './profile-values';

// The live configuration as review-style cards: tabs per group, edit in place, then propose for review.
type State = 'live' | 'edited' | 'added' | 'removed';
type Form = 'product' | 'record' | 'field' | 'text' | 'prompt';
interface EditCard {
  key: string; group: ReviewGroup; title: string; subtitle?: string; chips: string[]; state: State;
  value: ProfileValue; live?: ProfileValue; path: string; form: Form; name?: string; promptId?: string; defaultText?: string;
  set?: (value: ProfileValue) => void; remove?: () => void; restore?: () => void; template?: VendorProfile;
}
const ladder = { feature: '', team_change: '', operational_outcome: '', business_outcome: [], executive_objective: '' };
const product = { name: '', id: '', solves: [], buyers: [], value_ladder: ladder, evidence: [], not_when: '' };
const proof = { id: '', customer: '', capabilities: [], industry: '', quote: '', metric: '', source: '' };
const persona = { id: '', titles: [], tier: '', cares_about: [] };
const contextTitles: Record<string, string> = { problems: 'Problems', urgency_drivers: 'Urgency drivers', research_focus: 'Research focus', executive_outcomes: 'Executive outcomes' };
const handled = new Set(['vendor', 'platform', 'capabilities', 'proof_library', 'personas', 'persona_exclusions', 'hard_rules', 'icp']);
const stateLabels: Record<State, string> = { live: 'Live', edited: 'Edited', added: 'New', removed: 'Will be removed' };
const same = (a: ProfileValue | undefined, b: ProfileValue | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const stateOf = (live: ProfileValue | undefined, value: ProfileValue): State => live === undefined ? 'added' : same(live, value) ? 'live' : 'edited';
const str = (value: ProfileValue | undefined) => value == null ? '' : String(value);
const lines = (value: ProfileValue | undefined) => ([] as ProfileValue[]).concat(value ?? []).map(String).filter(Boolean);
const covers = (card: EditCard, issue: ResearchIssue) => card.promptId ? issue.id === card.promptId
  : issue.id === 'profile' && !!issue.path && (issue.path === card.path || issue.path.startsWith(`${card.path}.`) || card.path.startsWith(`${issue.path}.`));
type Adds = Partial<Record<ReviewGroup, { label: string; add: () => string }>>;

function buildCards(base: ResearchConfig, draft: ResearchConfig, setProfile: (profile: VendorProfile) => void, setPrompt: (id: string, text: string) => void) {
  const cards: EditCard[] = [];
  const adds: Adds = {};
  const p = draft.profile;
  const lp = base.profile ?? {};
  if (p) {
    const put = (key: string, value: ProfileValue) => setProfile({ ...p, [key]: value });
    const single = (key: string, group: ReviewGroup, cardTitle: string, form: Form, extra: Partial<EditCard> = {}) => {
      if (p[key] === undefined && lp[key] === undefined) return;
      cards.push({ key, group, title: cardTitle, chips: [], state: stateOf(lp[key], p[key] ?? null), value: p[key] ?? null, live: lp[key], path: key, form, name: key, set: value => put(key, value), ...extra });
    };
    const vendor = mapping(p.vendor);
    single('vendor', 'products', `${str(vendor.name) || draft.vendorName}: who it sells to`, 'record', { subtitle: str(vendor.one_liner) });
    single('platform', 'products', 'Platform story', 'record', { subtitle: str(mapping(p.platform).why_connected_beats_separate) });
    const proofs = array(p.proof_library).map(mapping);
    const names = new Map(array(p.capabilities).map(mapping).map(row => [str(row.id), str(row.name) || str(row.id)]));
    const collection = (kind: string, group: ReviewGroup, seed: VendorProfile, label: string, describe: (row: VendorProfile) => Partial<EditCard>) => {
      const rows = array(p[kind]);
      const live = array(lp[kind]);
      const idOf = (row: ProfileValue) => str(mapping(row).id);
      const used = new Set<number>();
      rows.forEach((row, i) => {
        const id = idOf(row);
        let li = id ? live.findIndex((old, j) => !used.has(j) && idOf(old) === id) : -1;
        if (li < 0 && !id && live[i] !== undefined && !idOf(live[i]) && !used.has(i)) li = i;
        if (li >= 0) used.add(li);
        const before = li >= 0 ? live[li] : undefined;
        cards.push({ key: `${kind}#${i}`, group, title: '', chips: [], state: stateOf(before, row), value: row, live: before, path: `${kind}.${i}`, form: kind === 'capabilities' ? 'product' : 'record', template: seed,
          set: value => put(kind, rows.map((old, j) => j === i ? value : old)), remove: () => put(kind, rows.filter((_, j) => j !== i)), ...describe(mapping(row)) });
      });
      live.forEach((row, li) => {
        if (used.has(li)) return;
        cards.push({ key: `${kind}-removed#${li}`, group, title: '', chips: [], state: 'removed', value: row, live: row, path: `${kind}-removed.${li}`, form: 'record',
          restore: () => put(kind, [...rows.slice(0, li), row, ...rows.slice(li)]), ...describe(mapping(row)) });
      });
      adds[group] = { label, add: () => { put(kind, [...rows, structuredClone(seed)]); return `${kind}#${rows.length}`; } };
    };
    collection('capabilities', 'products', product, '+ Add product', row => {
      const linked = proofs.filter(item => lines(item.capabilities ?? item.capability).includes(str(row.id))).length;
      return { title: str(row.name) || str(row.id) || 'New product', subtitle: str(mapping(row.value_ladder).executive_objective), chips: [`${linked} proof`] };
    });
    collection('proof_library', 'proof', proof, '+ Add proof point', row => ({
      title: str(row.customer) || str(row.id) || 'New proof point', chips: lines(row.capabilities ?? row.capability).map(id => names.get(id) ?? id),
    }));
    collection('personas', 'personas', persona, '+ Add persona', row => ({ title: lines(row.titles).join(' / ') || str(row.id) || 'New persona', subtitle: str(row.tier) }));
    single('persona_exclusions', 'personas', 'Never target', 'field');
    single('icp', 'rules', 'ICP signals', 'record', { value: { strong_signals: [], weak_when: [], ...mapping(p.icp) } });
    const rules = array(p.hard_rules).map(String);
    const liveRules = array(lp.hard_rules).map(String);
    const match = rules.map(() => -1);
    const used = new Set<number>();
    rules.forEach((rule, i) => { const li = liveRules.findIndex((old, j) => !used.has(j) && old === rule); if (li >= 0) { used.add(li); match[i] = li; } });
    rules.forEach((_, i) => { if (match[i] < 0 && i < liveRules.length && !used.has(i)) { used.add(i); match[i] = i; } });
    rules.forEach((rule, i) => {
      const before = match[i] >= 0 ? liveRules[match[i]] : undefined;
      cards.push({ key: `hard_rules#${i}`, group: 'rules', title: 'Hard rule', subtitle: rule, chips: [], state: stateOf(before, rule), value: rule, live: before, path: `hard_rules.${i}`, form: 'text',
        set: value => put('hard_rules', rules.map((old, j) => j === i ? String(value) : old)), remove: () => put('hard_rules', rules.filter((_, j) => j !== i)) });
    });
    liveRules.forEach((rule, li) => {
      if (used.has(li)) return;
      cards.push({ key: `hard_rules-removed#${li}`, group: 'rules', title: 'Hard rule', subtitle: rule, chips: [], state: 'removed', value: rule, live: rule, path: `hard_rules-removed.${li}`, form: 'text',
        restore: () => put('hard_rules', [...rules.slice(0, li), rule, ...rules.slice(li)]) });
    });
    adds.rules = { label: '+ Add rule', add: () => { put('hard_rules', [...rules, '']); return `hard_rules#${rules.length}`; } };
    for (const key of Object.keys({ ...lp, ...p })) if (!handled.has(key)) single(key, 'rules', contextTitles[key] ?? title(key), mapping(p[key]) === p[key] ? 'record' : 'field');
  }
  const livePrompts = new Map(base.prompts.map(prompt => [prompt.id, prompt.text]));
  for (const prompt of draft.prompts) {
    const before = livePrompts.get(prompt.id);
    cards.push({ key: `prompt:${prompt.id}`, group: 'prompts', title: prompt.name, chips: [prompt.group, prompt.text === prompt.defaultText ? 'Bundled default' : 'Custom'],
      state: stateOf(before, prompt.text), value: prompt.text, live: before, path: `prompt:${prompt.id}`, form: 'prompt', promptId: prompt.id, defaultText: prompt.defaultText,
      set: value => setPrompt(prompt.id, String(value)) });
  }
  return { cards, adds };
}

function ProductForm({ card, value, profile, change }: { card: EditCard; value: VendorProfile; profile: VendorProfile; change: (value: VendorProfile) => void }) {
  const path = card.path;
  return <>
    <Panel heading="Product details"><div className="re-fields">
      {['name', 'id', 'solves', 'buyers'].map(name => <Field key={name} name={name === 'name' ? 'product_name' : name} path={`${path}.${name}`} value={value[name] ?? (name === 'solves' || name === 'buyers' ? [] : '')} change={next => change({ ...value, [name]: next })}
        choices={name === 'solves' ? array(profile.problems).map(row => [str(mapping(row).id), str(mapping(row).id).replaceAll('_', ' ')]) : undefined} />)}
    </div></Panel>
    <Panel heading="Value ladder"><div className="re-fields">
      {Object.entries({ ...ladder, ...mapping(value.value_ladder) }).map(([name, item]) =>
        <Field key={name} name={name} path={`${path}.value_ladder.${name}`} value={item} change={next => change({ ...value, value_ladder: { ...mapping(value.value_ladder), [name]: next } })}
          choices={name === 'business_outcome' ? array(profile.executive_outcomes).map(outcome => [String(outcome), String(outcome)]) : undefined} />)}
    </div></Panel>
    <Panel heading="Recommendation criteria"><div className="re-fields">
      <Field name="evidence" path={`${path}.evidence`} value={value.evidence ?? []} change={evidence => change({ ...value, evidence })} />
      <Field name="not_when" path={`${path}.not_when`} value={value.not_when ?? ''} change={not_when => change({ ...value, not_when })} />
    </div></Panel>
    {Object.keys(value).some(key => !(key in product)) && <Panel heading="Additional product details"><Fields path={path}
      item={Object.fromEntries(Object.entries(value).filter(([key]) => !(key in product)))} change={other => change({ ...value, ...other })} /></Panel>}
  </>;
}

function Summary({ value }: { value: ProfileValue }) {
  const record = mapping(value);
  const text = (item: ProfileValue): string => Array.isArray(item) ? item.map(text).join(', ')
    : item && typeof item === 'object' ? Object.entries(item).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${title(k)}: ${text(v)}`).join('; ') : str(item);
  if (record !== value) return <p className="cc-text">{text(value)}</p>;
  return <dl className="cc-summary">{Object.entries(record).filter(([, item]) => text(item)).map(([key, item]) =>
    <div key={key}><dt>{title(key)}</dt><dd>{text(item)}</dd></div>)}</dl>;
}

function Card({ card, profile, open, start, done, cancel, issues, disabled }: {
  card: EditCard; profile: VendorProfile; open: boolean; start: () => void; done: () => void; cancel: () => void; issues: ResearchIssue[]; disabled: boolean;
}) {
  const messages = issues.filter(issue => covers(card, issue)).map(issue => issue.message);
  const change = (value: ProfileValue) => card.set?.(value);
  const item = mapping(card.value);
  // Blank template fields are offered for editing, but only kept once filled in.
  const template = card.template;
  const fields = template ? { ...template, ...item } : item;
  const changeFields = (next: ProfileValue) => change(template ? Object.fromEntries(Object.entries(mapping(next))
    .filter(([key, value]) => key in item || !(key in template) || !same(value, template[key]))) : next);
  return <article className={`gr-card cc-card cc-${card.state}${messages.length ? ' gr-flagged' : ''}`} aria-label={card.title}>
    <div className="re-row gr-card-head">
      <div className="gr-title"><strong>{card.title}</strong>{card.chips.map(chip => <span key={chip} className="gr-chip">{chip}</span>)}</div>
      <span className={`gr-chip cc-state-${card.state}`}>{stateLabels[card.state]}</span>
    </div>
    {messages.map(message => <p key={message} className="gr-flag">{message}</p>)}
    {card.group === 'proof' ? <div className="gr-proof">
      {item.quote && <blockquote>“{str(item.quote)}”{item.quote_by ? <small> · {str(item.quote_by)}</small> : null}</blockquote>}
      {item.metric && <p><strong>Metric:</strong> {str(item.metric)}</p>}
      {item.source && <p className="gr-link"><a href={/^https?:/.test(str(item.source)) ? str(item.source) : `https://${str(item.source)}`} target="_blank" rel="noreferrer">{str(item.source)}</a></p>}
    </div> : card.subtitle && card.form !== 'text' && <p className="gr-subtitle">{card.subtitle}</p>}
    {card.form === 'text' && !open && <p className="cc-text">{str(card.value) || <em>Empty rule</em>}</p>}
    {!open && card.state === 'edited' && <Diff label={`${card.title} edits`} before={card.live} after={card.value} />}
    {!open && card.form !== 'text' && card.group !== 'proof' && <details className="gr-details"><summary>{card.form === 'prompt' ? 'Show prompt' : 'Details'}</summary>
      {card.form === 'prompt' ? <pre className="re-code">{str(card.value)}</pre> : <Summary value={card.value} />}</details>}
    {open && card.set && <div className="gr-edit">
      {card.form === 'product' ? <ProductForm card={card} value={item} profile={profile} change={change} />
        : card.form === 'record' ? <Fields path={card.path} item={fields} change={changeFields} />
          : card.form === 'field' ? <Field name={card.name ?? card.key} path={card.path} value={card.value} change={change} />
            : <label>{card.form === 'prompt' ? 'Prompt text' : 'Rule'}<textarea className={card.form === 'prompt' ? 're-code re-raw' : undefined} rows={card.form === 'prompt' ? 16 : 3}
              spellCheck={card.form !== 'prompt'} value={str(card.value)} onChange={event => change(event.target.value)} /></label>}
      {card.form === 'prompt' && <p className="re-note">This is the full source template. The app fills placeholders with account data at run time.</p>}
      <div className="re-actions">
        <button type="button" className="re-primary" onClick={done}>Done</button>
        <button type="button" onClick={cancel}>Cancel</button>
      </div>
    </div>}
    {!open && <div className="re-actions gr-card-actions">
      {card.state !== 'removed' && card.set && <button type="button" disabled={disabled} onClick={start}>Edit</button>}
      {card.state === 'edited' && <button type="button" disabled={disabled} onClick={() => change(card.live ?? null)}>Undo edits</button>}
      {card.form === 'prompt' && card.value !== card.defaultText && <button type="button" disabled={disabled} onClick={() => change(card.defaultText ?? '')}>Reset to default</button>}
      {card.remove && <button type="button" className="re-danger" disabled={disabled} onClick={card.remove}>Remove</button>}
      {card.restore && <button type="button" disabled={disabled} onClick={card.restore}>Restore</button>}
    </div>}
  </article>;
}

export interface Focus { issue: ResearchIssue; seq: number }

export default function ConfigCards({ base, draft, setProfile, setPrompt, issues, focus, disabled }: {
  base: ResearchConfig; draft: ResearchConfig; setProfile: (profile: VendorProfile) => void; setPrompt: (id: string, text: string) => void;
  issues: ResearchIssue[]; focus: Focus | null; disabled: boolean;
}) {
  const { cards, adds } = useMemo(() => buildCards(base, draft, setProfile, setPrompt), [base, draft, setProfile, setPrompt]);
  const groups = (Object.keys(groupLabels) as ReviewGroup[]).filter(group => cards.some(card => card.group === group) || adds[group]);
  const [tab, setTab] = useState<ReviewGroup | undefined>(undefined);
  const active = tab && groups.includes(tab) ? tab : groups[0];
  const [changedOnly, setChangedOnly] = useState(false);
  // The draft as it was when editing began: Cancel puts it back, so it also undoes an Add. While a card is
  // open the other cards are locked, because removing or restoring one would shift the open card's index.
  const [editing, setEditing] = useState<{ key: string; profile: VendorProfile | null; prompts: Map<string, string> } | null>(null);
  const open = editing?.key ?? null;
  const snapshot = () => ({ profile: structuredClone(draft.profile), prompts: new Map(draft.prompts.map(prompt => [prompt.id, prompt.text])) });
  const setOpen = (key: string | null, saved = snapshot()) => setEditing(key ? { key, ...saved } : null);
  const cancel = (card: EditCard) => {
    if (editing && card.promptId) setPrompt(card.promptId, editing.prompts.get(card.promptId) ?? '');
    else if (editing?.profile) setProfile(editing.profile);
    setOpen(null);
  };
  useEffect(() => {
    const card = focus && cards.find(entry => covers(entry, focus.issue));
    if (card) { setTab(card.group); setChangedOnly(false); setOpen(card.key); }
    // Only a new focus request moves the view; later edits must not.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus]);
  const shown = cards.filter(card => card.group === active && (!changedOnly || card.state !== 'live' || card.key === open));
  const add = active ? adds[active] : undefined;
  return <div className="cc">
    <div className="gr-tabs" role="tablist" aria-label="Configuration sections">{groups.map(group => {
      const changed = cards.filter(card => card.group === group && card.state !== 'live').length;
      return <button type="button" role="tab" key={group} aria-selected={group === active} onClick={() => { setTab(group); setOpen(null); }}>{groupLabels[group]}{changed ? <span className="gr-count" aria-label={`${changed} changed`}>{changed}</span> : null}</button>;
    })}</div>
    <div className="re-row gr-toolbar">
      <label className="gr-check"><input type="checkbox" checked={changedOnly} onChange={event => setChangedOnly(event.target.checked)} /> Changed only</label>
      {add && <button type="button" className="re-primary" disabled={disabled} onClick={() => { const saved = snapshot(); setChangedOnly(false); setOpen(add.add(), saved); }}>{add.label}</button>}
    </div>
    <div className="gr-cards">
      {shown.map(card => <Card key={card.key} card={card} profile={draft.profile ?? {}} open={open === card.key} start={() => setOpen(card.key)} done={() => setOpen(null)}
        cancel={() => cancel(card)} issues={issues} disabled={disabled || (open !== null && open !== card.key)} />)}
      {!shown.length && <p className="gr-empty">{changedOnly ? 'Nothing in this section has changed.' : 'Nothing in this section yet.'}</p>}
    </div>
  </div>;
}
