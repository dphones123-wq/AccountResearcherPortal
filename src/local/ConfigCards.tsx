import { useContext, useEffect, useId, useMemo, useState } from 'react';
import type { ProfileValue, ResearchConfig, ResearchIssue, ReviewGroup, VendorProfile } from './api';
import { Diff, groupLabels } from './GuidedReview';
import { Field, Fields, Panel } from './ProfileFields';
import { ValidationIssues, array, mapping, title } from './profile-values';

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
      const matched = rows.map(() => -1);
      rows.forEach((row, i) => {
        const id = idOf(row);
        let li = id ? live.findIndex((old, j) => !used.has(j) && idOf(old) === id) : -1;
        if (li < 0 && !id && live[i] !== undefined && !idOf(live[i]) && !used.has(i)) li = i;
        if (li >= 0) { used.add(li); matched[i] = li; }
        const before = li >= 0 ? live[li] : undefined;
        cards.push({ key: `${kind}#${i}`, group, title: '', chips: [], state: stateOf(before, row), value: row, live: before, path: `${kind}.${i}`, form: kind === 'capabilities' ? 'product' : 'record', template: seed,
          set: value => put(kind, rows.map((old, j) => j === i ? value : old)), remove: () => put(kind, rows.filter((_, j) => j !== i)), ...describe(mapping(row)) });
      });
      live.forEach((row, li) => {
        if (used.has(li)) return;
        cards.push({ key: `${kind}-removed#${li}`, group, title: '', chips: [], state: 'removed', value: row, live: row, path: `${kind}-removed.${li}`, form: 'record',
          restore: () => { const at = restoreAt(matched, li); put(kind, [...rows.slice(0, at), row, ...rows.slice(at)]); }, ...describe(mapping(row)) });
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
    // An edited rule pairs with an unmatched live rule between the same matched neighbours: in order when the
    // counts agree, else by shared words. Pairing by index would tie it to a deleted neighbour, so Undo restored that.
    const terms = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9]+/g) ?? []);
    let from = 0, gap: number[] = [];
    const pair = (to: number) => {
      const lives = liveRules.map((_, j) => j).filter(j => j >= from && j < to && !used.has(j));
      if (gap.length === lives.length) gap.forEach((i, k) => { match[i] = lives[k]; used.add(lives[k]); });
      else for (const i of gap) {
        const own = terms(rules[i]);
        let best = -1, score = 0;
        for (const j of lives) {
          const shared = used.has(j) ? 0 : [...terms(liveRules[j])].filter(word => own.has(word)).length;
          if (shared > score) { best = j; score = shared; }
        }
        if (best >= 0) { match[i] = best; used.add(best); }
      }
      gap = [];
    };
    rules.forEach((_, i) => { if (match[i] < 0) gap.push(i); else { pair(match[i]); from = Math.max(from, match[i] + 1); } });
    pair(liveRules.length);
    rules.forEach((rule, i) => {
      const before = match[i] >= 0 ? liveRules[match[i]] : undefined;
      cards.push({ key: `hard_rules#${i}`, group: 'rules', title: 'Hard rule', subtitle: rule, chips: [], state: stateOf(before, rule), value: rule, live: before, path: `hard_rules.${i}`, form: 'text',
        set: value => put('hard_rules', rules.map((old, j) => j === i ? String(value) : old)), remove: () => put('hard_rules', rules.filter((_, j) => j !== i)) });
    });
    liveRules.forEach((rule, li) => {
      if (used.has(li)) return;
      cards.push({ key: `hard_rules-removed#${li}`, group: 'rules', title: 'Hard rule', subtitle: rule, chips: [], state: 'removed', value: rule, live: rule, path: `hard_rules-removed.${li}`, form: 'text',
        restore: () => { const at = restoreAt(match, li); put('hard_rules', [...rules.slice(0, at), rule, ...rules.slice(at)]); } });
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

// A restored row goes back after the draft row holding its nearest kept live predecessor, else before the one holding
// its nearest kept successor, else at the end. Its live index alone is off by one for every earlier row still removed.
const restoreAt = (matched: number[], li: number) => {
  const after = matched.reduce((at, m, i) => m >= 0 && m < li ? i + 1 : at, -1);
  const before = matched.findIndex(m => m > li);
  return after >= 0 ? after : before >= 0 ? before : matched.length;
};

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const words = (id: string) => id.split('_').map(word => word === 'ai' ? 'AI' : word).join(' ').replace(/^[a-z]/, char => char.toUpperCase());
const outcomes = ['growth', 'velocity', 'quality', 'cost', 'risk', 'talent'];
const steps: [string, string][] = [['executive_objective', '★'], ['business_outcome', '4'], ['operational_outcome', '3'], ['team_change', '2'], ['feature', '1']];

function useMessages(path: string) {
  return useContext(ValidationIssues).filter(issue => issue.id === 'profile' && issue.path === path).map(issue => issue.message);
}

function Problems({ id, messages }: { id: string; messages: string[] }) {
  return messages.length ? <div id={id} className="re-field-error">{messages.join(' ')}</div> : null;
}

function ChipList({ label, add, path, values, change }: { label: string; add: string; path: string; values: string[]; change: (values: string[]) => void }) {
  const id = useId();
  const messages = useMessages(path);
  const [text, setText] = useState('');
  const commit = (entries = [text]) => {
    const added = entries.map(item => item.trim()).filter(Boolean);
    if (added.length) change([...values, ...added]);
    setText('');
  };
  return <div className="cc-group" role="group" aria-labelledby={`${id}l`}>
    <div id={`${id}l`} className="cc-label">{label}</div>
    <div className="cc-chips">
      {values.map((value, i) => <span key={i} className="cc-chip cc-on">{value}<button type="button" aria-label={`Remove ${value}`} onClick={() => change(values.filter((_, j) => j !== i))}>×</button></span>)}
      <input className="cc-add" aria-label={add} placeholder={`${add}…`} value={text} onChange={event => setText(event.target.value)}
        onKeyDown={event => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { event.preventDefault(); commit(); } }} onBlur={() => commit()}
        onPaste={event => {
          const pasted = event.clipboardData.getData('text');
          if (!/[\r\n]/.test(pasted)) return;
          event.preventDefault();
          const { selectionStart: from, selectionEnd: to } = event.currentTarget;
          commit((text.slice(0, from ?? text.length) + pasted + text.slice(to ?? text.length)).split(/\r?\n/));
        }}
        {...messages.length ? { 'aria-invalid': true, 'aria-describedby': `${id}e` } : {}} />
    </div>
    <Problems id={`${id}e`} messages={messages} />
  </div>;
}

function Toggles({ label, path, options, selected, change }: { label: string; path: string; options: [string, string][]; selected: string[]; change: (values: string[]) => void }) {
  const id = useId();
  const messages = useMessages(path);
  const all = [...options, ...selected.filter(item => !options.some(([key]) => key === item)).map(item => [item, words(item)] as [string, string])];
  return <div className="cc-group" role="group" aria-labelledby={`${id}l`}>
    <div id={`${id}l`} className="cc-label">{label}</div>
    <div className="cc-chips">{all.map(([key, name]) => <button type="button" key={key} className={`cc-chip${selected.includes(key) ? ' cc-on' : ''}`} aria-pressed={selected.includes(key)}
      onClick={() => change(selected.includes(key) ? selected.filter(item => item !== key) : [...selected, key])}>{name}</button>)}</div>
    <Problems id={`${id}e`} messages={messages} />
  </div>;
}

function Text({ label, path, value, change, className }: { label: string; path: string; value: string; change: (value: string) => void; className?: string }) {
  const id = useId();
  const messages = useMessages(path);
  return <label className={className}>{label}<textarea rows={Math.max(1, Math.ceil(value.length / 90))} value={value} onChange={event => change(event.target.value)}
    {...messages.length ? { 'aria-invalid': true, 'aria-describedby': id } : {}} /><Problems id={id} messages={messages} /></label>;
}

// One column that reads like the pitch: who buys it and why, the value ladder from objective down to feature,
// then the recommendation criteria folded away. The ID is fixed once the product exists.
function ProductForm({ card, value, profile, change }: { card: EditCard; value: VendorProfile; profile: VendorProfile; change: (value: VendorProfile) => void }) {
  const path = card.path;
  const issues = useContext(ValidationIssues).filter(issue => issue.id === 'profile' && issue.path?.startsWith(`${path}.`));
  const ladderValue: VendorProfile = { ...ladder, ...mapping(value.value_ladder) };
  const setLadder = (name: string, next: ProfileValue) => change({ ...value, value_ladder: { ...ladderValue, [name]: next } });
  const evidence = lines(value.evidence);
  const extra = Object.fromEntries(Object.entries(value).filter(([key]) => !(key in product)));
  const later = issues.some(issue => /\.(evidence|not_when)$/.test(issue.path ?? '') || !issue.path?.slice(path.length + 1).split('.')[0].match(/^(name|id|solves|buyers|value_ladder)$/));
  const [more, setMore] = useState(later);
  useEffect(() => { if (later) setMore(true); }, [later]);
  const nameMessages = useMessages(`${path}.name`);
  const idMessages = useMessages(`${path}.id`);
  // Once validation flags the ID, keep its input until the card closes: the first keystroke clears the issue.
  const [fixId, setFixId] = useState(idMessages.length > 0);
  useEffect(() => { if (idMessages.length) setFixId(true); }, [idMessages.length]);
  const derived = card.state === 'added';
  const rename = (name: string) => change({ ...value, name, ...derived && (!str(value.id) || str(value.id) === slug(str(value.name))) ? { id: slug(name) } : {} });
  const problems = array(profile.problems).map(row => str(mapping(row).id)).filter(Boolean).map(id => [id, words(id)] as [string, string]);
  const known = array(profile.executive_outcomes).map(String);
  return <div className="cc-product">
    <label className="cc-name">Product name<input value={str(value.name)} onChange={event => rename(event.target.value)} {...nameMessages.length ? { 'aria-invalid': true } : {}} /></label>
    <Problems id={`${path}-name`} messages={nameMessages} />
    {fixId
      ? <Field name="id" path={`${path}.id`} value={str(value.id)} change={id => change({ ...value, id })} />
      : <p className="cc-id">{derived ? `ID set from the name${str(value.id) ? `: ${str(value.id)}` : ''}` : `ID: ${str(value.id)}`}</p>}
    <ChipList label="Who buys it" add="Add a buyer" path={`${path}.buyers`} values={lines(value.buyers)} change={buyers => change({ ...value, buyers })} />
    <Toggles label="Problems it solves" path={`${path}.solves`} options={problems} selected={lines(value.solves)} change={solves => change({ ...value, solves })} />
    <div className="cc-label">How it creates value</div>
    <ol className="cc-ladder">{steps.map(([name, mark]) => <li key={name} className={name === 'executive_objective' ? 'cc-top' : undefined} data-mark={mark}>
      {name === 'business_outcome'
        ? <Toggles label="Business outcome" path={`${path}.value_ladder.${name}`} options={(known.length ? known : outcomes).map(item => [item, words(item)])}
          selected={lines(ladderValue.business_outcome)} change={next => setLadder(name, next)} />
        : <Text label={title(name)} path={`${path}.value_ladder.${name}`} value={str(ladderValue[name])} change={next => setLadder(name, next)} />}
    </li>)}</ol>
    <details className="cc-more" open={more} onToggle={event => setMore(event.currentTarget.open)}>
      <summary>When to recommend it <span>· {evidence.length} {evidence.length === 1 ? 'signal' : 'signals'} · {str(value.not_when) ? '1 exclusion' : 'no exclusion'}</span></summary>
      <div className="cc-more-body"><ChipList label="Recommend when the account shows" add="Add a signal" path={`${path}.evidence`} values={evidence} change={next => change({ ...value, evidence: next })} />
      <Text label="Don't recommend when" path={`${path}.not_when`} value={str(value.not_when)} change={not_when => change({ ...value, not_when })} />
      {Object.keys(extra).length > 0 && <Panel heading="Other details"><Fields path={path} item={extra} change={other => change({ ...value, ...other })} /></Panel>}</div>
    </details>
  </div>;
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
    </div> : card.subtitle && card.form !== 'text' && !(open && card.form === 'product') && <p className="gr-subtitle">{card.subtitle}</p>}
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

export default function ConfigCards({ base, draft, setProfile, setPrompt, issues, focus, disabled, loaded }: {
  base: ResearchConfig; draft: ResearchConfig; setProfile: (profile: VendorProfile) => void; setPrompt: (id: string, text: string) => void;
  issues: ResearchIssue[]; focus: Focus | null; disabled: boolean; loaded: number;
}) {
  const { cards, adds } = useMemo(() => buildCards(base, draft, setProfile, setPrompt), [base, draft, setProfile, setPrompt]);
  const groups = (Object.keys(groupLabels) as ReviewGroup[]).filter(group => cards.some(card => card.group === group) || adds[group]);
  const [tab, setTab] = useState<ReviewGroup | undefined>(undefined);
  const active = tab && groups.includes(tab) ? tab : groups[0];
  const [changedOnly, setChangedOnly] = useState(false);
  // The draft as it was when editing began: Cancel puts it back, so it also undoes an Add. While a card is
  // open the other cards are locked, because removing or restoring one would shift the open card's index.
  // A version loaded into the draft (`loaded` changes) closes the open card: its snapshot is of the replaced draft.
  const [opened, setEditing] = useState<{ key: string; loaded: number; profile: VendorProfile | null; prompts: Map<string, string> } | null>(null);
  const editing = opened?.loaded === loaded ? opened : null;
  const open = editing?.key ?? null;
  const snapshot = () => ({ profile: structuredClone(draft.profile), prompts: new Map(draft.prompts.map(prompt => [prompt.id, prompt.text])) });
  const setOpen = (key: string | null, saved = snapshot()) => setEditing(key ? { key, loaded, ...saved } : null);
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
