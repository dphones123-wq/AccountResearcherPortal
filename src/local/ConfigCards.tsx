import { useContext, useEffect, useId, useMemo, useState } from 'react';
import type { ProfileValue, ResearchConfig, ResearchIssue, ReviewGroup, VendorProfile } from './api';
import { Diff, groupLabels } from './GuidedReview';
import { Field, Fields, Panel } from './ProfileFields';
import ProfileSummary from './ProfileSummary';
import { ValidationIssues, array, listRows, mapping, profileName as words, title } from './profile-values';

// The live configuration as review-style cards: tabs per group, edit in place, then propose for review.
type State = 'live' | 'edited' | 'added' | 'removed';
type Form = 'product' | 'record' | 'field' | 'text' | 'prompt';
const contextSections = { problems: 'Problems', urgency_drivers: 'Urgency drivers' } as const;
type ContextSection = keyof typeof contextSections;
interface EditCard {
  key: string; group: ReviewGroup; title: string; chips: string[]; state: State;
  value: ProfileValue; live?: ProfileValue; path: string; form: Form; name?: string; promptId?: string; defaultText?: string;
  set?: (value: ProfileValue) => void; remove?: () => void; restore?: () => void; template?: VendorProfile;
  section?: ContextSection;
}
const ladder = { feature: '', team_change: '', operational_outcome: '', business_outcome: [], executive_objective: '' };
const product = { name: '', id: '', solves: [], buyers: [], value_ladder: ladder, evidence: [], not_when: '' };
const proof = { id: '', customer: '', capabilities: [], industry: '', quote: '', metric: '', source: '' };
const persona = { id: '', titles: [], tier: '', cares_about: [] };
const handled = new Set(['vendor', 'platform', 'capabilities', 'proof_library', 'personas', 'persona_exclusions', 'hard_rules', 'icp', 'executive_outcomes', ...Object.keys(contextSections)]);
const stateLabels: Record<State, string> = { live: 'Live', edited: 'Edited', added: 'New', removed: 'Will be removed' };
const same = (a: ProfileValue | undefined, b: ProfileValue | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const stateOf = (live: ProfileValue | undefined, value: ProfileValue): State => live === undefined ? 'added' : same(live, value) ? 'live' : 'edited';
const str = (value: ProfileValue | undefined) => value == null ? '' : String(value);
const lines = (value: ProfileValue | undefined) => ([] as ProfileValue[]).concat(value ?? []).map(String).filter(Boolean);
const covers = (card: EditCard, issue: ResearchIssue) => card.promptId ? issue.id === card.promptId
  : issue.id === 'profile' && !!issue.path && (issue.path === card.path || issue.path.startsWith(`${card.path}.`) || card.path.startsWith(`${issue.path}.`));
type Adds = Partial<Record<ReviewGroup | ContextSection, { label: string; add: () => string }>>;
// Keep origins out of the saved profile; a row's original live slot travels with it as the draft changes.
export type EntryOrigins = WeakMap<ProfileValue[], { live: ProfileValue[]; indices: number[] }>;

function buildCards(base: ResearchConfig, draft: ResearchConfig, setProfile: (profile: VendorProfile) => void, setPrompt: (id: string, text: string) => void, origins: EntryOrigins) {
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
    single('vendor', 'products', `${str(vendor.name) || draft.vendorName}: who it sells to`, 'record');
    single('platform', 'products', 'Platform story', 'record');
    const proofs = array(p.proof_library).map(mapping);
    const names = new Map(array(p.capabilities).map(mapping).map(row => [str(row.id), str(row.name) || str(row.id)]));
    names.set('platform', str(mapping(p.platform).name) || 'Platform');
    const collection = (kind: string, group: ReviewGroup, seed: VendorProfile, label: string, describe: (row: VendorProfile) => Partial<EditCard>, section?: ContextSection) => {
      const rows = array(p[kind]);
      const live = array(lp[kind]);
      const idOf = (row: ProfileValue) => str(mapping(row)[section === 'urgency_drivers' ? 'type' : 'id']);
      const tracked = origins.get(rows);
      const prior = tracked && (tracked.live === live || same(tracked.live, live)) ? tracked.indices : undefined;
      const used = new Set<number>();
      const matched = rows.map(() => -1);
      rows.forEach((row, i) => {
        const id = idOf(row);
        const li = id ? live.findIndex((old, j) => !used.has(j) && idOf(old) === id) : -1;
        if (li >= 0) { used.add(li); matched[i] = li; }
      });
      rows.forEach((row, i) => {
        if (idOf(row)) return;
        const li = prior ? prior[i] : live.findIndex((old, j) => !used.has(j) && same(old, row));
        if (li >= 0 && !used.has(li) && !idOf(live[li])) { used.add(li); matched[i] = li; }
      });
      const saveRows = (next: ProfileValue[], indices: number[]) => {
        origins.set(next, { live, indices });
        put(kind, next);
      };
      rows.forEach((row, i) => {
        const li = matched[i];
        const before = li >= 0 ? live[li] : undefined;
        cards.push({ key: `${kind}#${i}`, group, section, title: '', chips: [], state: stateOf(before, row), value: row, live: before, path: `${kind}.${i}`, form: kind === 'capabilities' ? 'product' : 'record', template: seed,
          set: value => saveRows(rows.map((old, j) => j === i ? value : old), matched),
          remove: () => saveRows(rows.filter((_, j) => j !== i), matched.filter((_, j) => j !== i)), ...describe(mapping(row)) });
      });
      live.forEach((row, li) => {
        if (used.has(li)) return;
        cards.push({ key: `${kind}-removed#${li}`, group, section, title: '', chips: [], state: 'removed', value: row, live: row, path: `${kind}-removed.${li}`, form: 'record',
          restore: () => { const at = restoreAt(matched, li); saveRows([...rows.slice(0, at), row, ...rows.slice(at)], [...matched.slice(0, at), li, ...matched.slice(at)]); }, ...describe(mapping(row)) });
      });
      adds[section ?? group] = { label, add: () => { saveRows([...rows, structuredClone(seed)], [...matched, -1]); return `${kind}#${rows.length}`; } };
    };
    collection('capabilities', 'products', product, '+ Add product', row => {
      const linked = proofs.filter(item => [...lines(item.capabilities), ...lines(item.capability)].includes(str(row.id))).length;
      return { title: str(row.name) || words(str(row.id)) || 'New product', chips: [`${linked} proof`] };
    });
    collection('proof_library', 'proof', proof, '+ Add proof point', row => ({
      title: str(row.customer) || words(str(row.id)) || 'New proof point', chips: [...new Set([...lines(row.capabilities), ...lines(row.capability)].map(id => names.get(id) ?? words(id)))],
    }));
    collection('personas', 'personas', persona, '+ Add persona', row => ({ title: words(str(row.id)) || 'New persona' }));
    single('persona_exclusions', 'personas', 'Never target', 'field');
    single('executive_outcomes', 'rules', 'Executive outcomes', 'field');
    collection('problems', 'rules', listRows.problems, '+ Add problem', row => ({
      title: str(row.name) || words(str(row.id)) || 'New problem',
    }), 'problems');
    collection('urgency_drivers', 'rules', listRows.urgency_drivers, '+ Add urgency driver', row => ({
      title: words(str(row.type)) || 'New urgency driver',
    }), 'urgency_drivers');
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
      cards.push({ key: `hard_rules#${i}`, group: 'rules', title: 'Hard rule', chips: [], state: stateOf(before, rule), value: rule, live: before, path: `hard_rules.${i}`, form: 'text',
        set: value => put('hard_rules', rules.map((old, j) => j === i ? String(value) : old)), remove: () => put('hard_rules', rules.filter((_, j) => j !== i)) });
    });
    liveRules.forEach((rule, li) => {
      if (used.has(li)) return;
      cards.push({ key: `hard_rules-removed#${li}`, group: 'rules', title: 'Hard rule', chips: [], state: 'removed', value: rule, live: rule, path: `hard_rules-removed.${li}`, form: 'text',
        restore: () => { const at = restoreAt(match, li); put('hard_rules', [...rules.slice(0, at), rule, ...rules.slice(at)]); } });
    });
    adds.rules = { label: '+ Add rule', add: () => { put('hard_rules', [...rules, '']); return `hard_rules#${rules.length}`; } };
    for (const key of Object.keys({ ...lp, ...p })) if (!handled.has(key)) single(key, 'rules', title(key), mapping(p[key]) === p[key] ? 'record' : 'field');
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
  const prev = matched.reduce((nearest, m) => m >= 0 && m < li ? Math.max(nearest, m) : nearest, -1);
  const next = matched.reduce((nearest, m) => m > li ? Math.min(nearest, m) : nearest, Infinity);
  return prev >= 0 ? matched.indexOf(prev) + 1 : next < Infinity ? matched.indexOf(next) : matched.length;
};

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
const outcomes = ['growth', 'velocity', 'quality', 'cost', 'risk', 'talent'];
const steps: [string, string][] = [['executive_objective', '★'], ['business_outcome', '4'], ['operational_outcome', '3'], ['team_change', '2'], ['feature', '1']];

function useMessages(path: string) {
  return useContext(ValidationIssues).filter(issue => issue.id === 'profile' && issue.path === path).map(issue => issue.message);
}

function Problems({ id, messages }: { id: string; messages: string[] }) {
  return messages.length ? <div id={id} className="re-field-error">{messages.join(' ')}</div> : null;
}

function ChipList({ label, add, path, values, change, display = String }: { label: string; add: string; path: string; values: string[]; change: (values: string[]) => void; display?: (value: string) => string }) {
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
      {values.map((value, i) => <span key={i} className="cc-chip cc-on">{display(value)}<button type="button" aria-label={`Remove ${display(value)}`} onClick={() => change(values.filter((_, j) => j !== i))}>×</button></span>)}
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

function Identifier({ label, path, value, change, create = false }: {
  label: string; path: string; value: string; change: (id: string) => void; create?: boolean;
}) {
  const id = useId();
  const messages = useMessages(path);
  const [correcting, setCorrecting] = useState(messages.length > 0);
  const [text, setText] = useState<string | null>(null);
  useEffect(() => { if (messages.length) setCorrecting(true); }, [messages.length]);
  return <label>{label}<input aria-label={label} value={text ?? words(value)} readOnly={!create && !correcting}
    onChange={event => { setText(event.target.value); change(slug(event.target.value)); }}
    {...messages.length ? { 'aria-invalid': true, 'aria-describedby': id } : {}} />
    <Problems id={id} messages={messages} />
  </label>;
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
  const derived = card.state === 'added';
  const rename = (name: string) => change({ ...value, name, ...derived && (!str(value.id) || str(value.id) === slug(str(value.name))) ? { id: slug(name) } : {} });
  const problems = array(profile.problems).map(row => str(mapping(row).id)).filter(Boolean).map(id => [id, words(id)] as [string, string]);
  const known = array(profile.executive_outcomes).map(String);
  return <div className="cc-product">
    <label className="cc-name">Product name<input value={str(value.name)} onChange={event => rename(event.target.value)} {...nameMessages.length ? { 'aria-invalid': true } : {}} /></label>
    <Problems id={`${path}-name`} messages={nameMessages} />
    <Identifier label="ID" path={`${path}.id`} value={str(value.id)} change={id => change({ ...value, id })} />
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

function RecordForm({ card, fields, profile, change }: {
  card: EditCard; fields: VendorProfile; profile: VendorProfile; change: (value: VendorProfile) => void;
}) {
  const driver = card.section === 'urgency_drivers';
  const identifier = driver ? 'type' : 'id';
  const { [identifier]: identity, ...rest } = fields;
  const { raises, ...driverFields } = rest;
  const proof = card.group === 'proof';
  const create = card.state === 'added';
  return <>
    {identifier in fields && <Identifier label={driver ? 'Type' : create && !proof ? 'Name' : 'ID'}
      path={`${card.path}.${identifier}`} value={str(identity)} create={create && !proof}
      change={next => change({ ...fields, [identifier]: next })} />}
    <Fields path={card.path} item={driver ? driverFields : rest} change={next => {
      const derive = proof && create && (!identity || identity === slug(str(fields.customer)));
      change({ ...fields, ...next, ...(derive ? { id: slug(str(next.customer)) } : {}) });
    }} />
    {driver && <Toggles label="Raises" path={`${card.path}.raises`} options={array(profile.problems).flatMap(row => {
      const { id, name } = mapping(row);
      return id ? [[str(id), str(name) || words(str(id))]] : [];
    })} selected={lines(raises)} change={next => change({ ...fields, raises: next })} />}
  </>;
}

function Card({ card, profile, names, open, start, done, cancel, issues, disabled }: {
  card: EditCard; profile: VendorProfile; names: ReadonlyMap<string, string>; open: boolean; start: () => void; done: () => void; cancel: () => void; issues: ResearchIssue[]; disabled: boolean;
}) {
  const messages = issues.filter(issue => covers(card, issue)).map(issue => issue.message);
  const change = (value: ProfileValue) => card.set?.(value);
  const item = card.section === 'urgency_drivers' && typeof card.value === 'string'
    ? { qualifies: card.value } : mapping(card.value);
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
    </div> : null}
    {card.form === 'text' && !open && <p className="cc-text">{str(card.value) || <em>Empty rule</em>}</p>}
    {!open && card.state === 'edited' && <Diff label={`${card.title} edits`} before={card.live} after={card.value} />}
    {!open && card.form === 'prompt' && <details className="gr-details"><summary>Show prompt</summary>
      <pre className="re-code">{str(card.value)}</pre></details>}
    {!open && card.form !== 'prompt' && card.form !== 'text' && <div className="cc-read">
      <ProfileSummary name={card.name} value={card.value} names={names} omit={card.group === 'proof'
        ? ['customer', 'quote', 'quote_by', 'metric', 'source', 'capabilities', 'capability']
        : card.section === 'urgency_drivers' ? ['type'] : card.section === 'problems' || card.form === 'product' ? ['name'] : []} />
    </div>}
    {open && card.set && <div className="gr-edit">
      {card.form === 'product' ? <ProductForm card={card} value={item} profile={profile} change={change} />
        : card.form === 'record' ? <RecordForm card={card} fields={fields} profile={profile} change={changeFields} />
          : card.name === 'executive_outcomes' ? <ChipList label="Executive outcomes" add="Add an outcome" path={card.path} values={lines(card.value)} display={words} change={change} />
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

export default function ConfigCards({ base, draft, setProfile, setPrompt, issues, focus, disabled, loaded, origins }: {
  base: ResearchConfig; draft: ResearchConfig; setProfile: (profile: VendorProfile) => void; setPrompt: (id: string, text: string) => void;
  issues: ResearchIssue[]; focus: Focus | null; disabled: boolean; loaded: number; origins: EntryOrigins;
}) {
  const { cards, adds } = useMemo(() => buildCards(base, draft, setProfile, setPrompt, origins), [base, draft, setProfile, setPrompt, origins]);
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
  const snapshot = () => ({ profile: draft.profile, prompts: new Map(draft.prompts.map(prompt => [prompt.id, prompt.text])) });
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
  const addCard = ({ add }: NonNullable<Adds[ReviewGroup | ContextSection]>) => {
    const saved = snapshot();
    setChangedOnly(false);
    setOpen(add(), saved);
  };
  const profile = draft.profile ?? {};
  const names = new Map(array(profile.problems).map(mapping).filter(row => row.id && row.name)
    .map(row => [str(row.id), str(row.name)]));
  const renderCard = (card: EditCard) => <Card key={card.key} card={card} profile={profile} names={names} open={open === card.key}
    start={() => setOpen(card.key)} done={() => setOpen(null)} cancel={() => cancel(card)} issues={issues} disabled={disabled || (open !== null && open !== card.key)} />;
  return <div className="cc">
    <div className="gr-tabs" role="tablist" aria-label="Configuration sections">{groups.map(group => {
      const changed = cards.filter(card => card.group === group && card.state !== 'live').length;
      return <button type="button" role="tab" key={group} aria-selected={group === active} onClick={() => { setTab(group); setOpen(null); }}>{groupLabels[group]}{changed ? <span className="gr-count" aria-label={`${changed} changed`}>{changed}</span> : null}</button>;
    })}</div>
    <div className="re-row gr-toolbar">
      <label className="gr-check"><input type="checkbox" checked={changedOnly} onChange={event => setChangedOnly(event.target.checked)} /> Changed only</label>
      {add && <button type="button" className="re-primary" disabled={disabled || open !== null} onClick={() => addCard(add)}>{add.label}</button>}
    </div>
    <div className="gr-cards">
      {shown.filter(card => !card.section).map(renderCard)}
      {active === 'rules' && (Object.entries(contextSections) as [ContextSection, string][]).map(([section, label]) => {
        const entries = shown.filter(card => card.section === section);
        const action = adds[section];
        return (entries.length > 0 || (action && !changedOnly)) && <section className="cc-section gr-cards" key={section} aria-label={label}>
          <div className="re-row cc-section-head"><h3>{label}</h3>
            {action && <button type="button" disabled={disabled || open !== null} onClick={() => addCard(action)}>{action.label}</button>}
          </div>
          {entries.map(renderCard)}
          {!entries.length && <p className="gr-empty">Nothing in this section yet.</p>}
        </section>;
      })}
      {!shown.length && <p className="gr-empty">{changedOnly ? 'Nothing in this section has changed.' : 'Nothing in this section yet.'}</p>}
    </div>
  </div>;
}
