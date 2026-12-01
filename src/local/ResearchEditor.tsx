import { useEffect, useMemo, useState } from 'react';
import { Link, useBlocker } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle';
import {
  approveAllChanges, changeReviewAction, discardChanges, getChangeReview, getResearchConfig, getResearchHistory, getResearchVersion,
  proposeChanges, signOffChanges, LocalApiError,
  type ChangeReview, type ResearchConfig, type ResearchIssue, type ResearchVersion, type ReviewAction, type ReviewGroup, type VendorProfile,
} from './api';
import GuidedReview from './GuidedReview';
import { cleanProfile, diffLines, promptEdits, rebaseDraft, keepDraft } from './research-draft';
import { Field, Fields, Panel } from './ProfileFields';
import { ValidationIssues, array, mapping, rowTitle } from './profile-values';
import './research-editor.css';

const sections = [
  ['capabilities', 'Products & capabilities'], ['proof_library', 'Proof library'], ['icp', 'ICP signals'],
  ['personas', 'Personas'], ['hard_rules', 'Hard rules'], ['context', 'Other profile settings'],
] as const;
type Section = typeof sections[number][0] | 'prompts';
type CollectionKind = 'capabilities' | 'proof_library' | 'personas';
const ladder = { feature: '', team_change: '', operational_outcome: '', business_outcome: [], executive_objective: '' };
const product = { name: '', id: '', solves: [], buyers: [], value_ladder: ladder, evidence: [], not_when: '' };
const proof = { id: '', customer: '', capabilities: [], industry: '', quote: '', metric: '', source: '' };
const persona = { id: '', titles: [], tier: '', cares_about: [] };
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

function Collection({ kind, profile, change, disabled, selected, select }: {
  kind: CollectionKind; profile: VendorProfile; change: (value: VendorProfile) => void; disabled: boolean;
  selected: number; select: (index: number) => void;
}) {
  const items = array(profile[kind]);
  const index = Math.min(selected, items.length - 1);
  const item = mapping(items[index]);
  const path = `${kind}.${index}`;
  const fields = kind === 'proof_library' ? { ...proof, ...item } : item;
  if (kind === 'proof_library' && 'capability' in item && !('capabilities' in item)) delete fields.capabilities;
  const sectionName = kind === 'capabilities' ? 'Product' : kind === 'proof_library' ? 'Proof point' : 'Persona';
  const rowSeed = kind === 'capabilities' ? product : kind === 'proof_library' ? proof : persona;
  const setItem = (next: VendorProfile) => change({ ...profile, [kind]: items.map((row, i) => i === index ? next : row) });

  return <>
    <div className="re-row">
      <label className="re-grow">{sectionName}
        <select disabled={!items.length} value={index} onChange={event => select(Number(event.target.value))}>
          {!items.length && <option value={-1}>No entries</option>}
          {items.map((row, i) => <option value={i} key={i}>{rowTitle(row, i)}</option>)}
        </select>
      </label>
      <button type="button" className="re-primary" disabled={disabled} onClick={() => {
        change({ ...profile, [kind]: [...items, structuredClone(rowSeed)] }); select(items.length);
      }}>+ Add {sectionName.toLowerCase()}</button>
    </div>
    {index >= 0 && (kind === 'capabilities' ? <>
      <Panel heading="Product details"><div className="re-fields">
        {['name', 'id', 'solves', 'buyers'].map(name => <Field key={name} name={name === 'name' ? 'product_name' : name} path={`${path}.${name}`} value={item[name] ?? (name === 'solves' || name === 'buyers' ? [] : '')} change={value => setItem({ ...item, [name]: value })}
          choices={name === 'solves' ? array(profile.problems).map(row => {
            const problem = mapping(row);
            return [String(problem.id), String(problem.id).replaceAll('_', ' ')];
          }) : undefined} />)}
      </div></Panel>
      <Panel heading="Value ladder"><div className="re-fields">
        {Object.entries({ ...ladder, ...mapping(item.value_ladder) }).map(([name, value]) =>
          <Field key={name} name={name} path={`${path}.value_ladder.${name}`} value={value} change={next => setItem({ ...item, value_ladder: { ...mapping(item.value_ladder), [name]: next } })}
            choices={name === 'business_outcome' ? array(profile.executive_outcomes).map(outcome => [String(outcome), String(outcome)]) : undefined} />)}
      </div></Panel>
      <Panel heading="Recommendation criteria"><div className="re-fields">
        <Field name="evidence" path={`${path}.evidence`} value={item.evidence ?? []} change={evidence => setItem({ ...item, evidence })} />
        <Field name="not_when" path={`${path}.not_when`} value={item.not_when ?? ''} change={not_when => setItem({ ...item, not_when })} />
      </div></Panel>
      {Object.keys(item).some(key => !(key in product)) && <Panel heading="Additional product details"><Fields
        item={Object.fromEntries(Object.entries(item).filter(([key]) => !(key in product)))}
        change={other => setItem({ ...item, ...other })} /></Panel>}
    </> : <Panel heading={`${sectionName} details`}><Fields path={path} item={fields} change={setItem} /></Panel>)}
    {index >= 0 && <button type="button" className="re-remove" disabled={disabled} onClick={() => change({ ...profile, [kind]: items.filter((_, i) => i !== index) })}>Remove {sectionName.toLowerCase()} from draft</button>}
    {kind === 'personas' && <Panel heading="Excluded roles"><Field name="persona_exclusions" value={profile.persona_exclusions ?? []} change={persona_exclusions => change({ ...profile, persona_exclusions })} /></Panel>}
  </>;
}

function ProfileSection({ section, profile, change, disabled, selected, select }: {
  section: Exclude<Section, 'prompts'>; profile: VendorProfile; change: (value: VendorProfile) => void; disabled: boolean;
  selected: number; select: (index: number) => void;
}) {
  if (section === 'capabilities' || section === 'proof_library' || section === 'personas') {
    return <Collection key={section} kind={section} profile={profile} change={change} disabled={disabled} selected={selected} select={select} />;
  }
  if (section === 'hard_rules') return <Panel heading="Brief rules">
    <p>These instructions are included in the vendor profile. Use no more than 12 rules.</p>
    <Field name="hard_rules" value={profile.hard_rules ?? []} change={hard_rules => change({ ...profile, hard_rules })} />
  </Panel>;
  if (section === 'icp') return <Panel heading="Account fit"><Fields path="icp" item={{ strong_signals: [], weak_when: [], ...mapping(profile.icp) }} change={icp => change({ ...profile, icp })} /></Panel>;
  const context = Object.fromEntries(Object.entries(profile).filter(([key]) => !sections.some(([sectionKey]) => sectionKey === key) && key !== 'persona_exclusions'));
  return <Fields item={context} change={fields => change({ ...profile, ...fields })} />;
}

function PromptEditor({ config, change, disabled }: { config: ResearchConfig; change: (id: string, text: string) => void; disabled: boolean }) {
  const [id, choose] = useState(config.prompts[0]?.id);
  const [diff, setDiff] = useState(false);
  const prompt = config.prompts.find(entry => entry.id === id) ?? config.prompts[0];
  const difference = useMemo(() => diff && prompt ? diffLines(prompt.defaultText, prompt.text) : [], [diff, prompt]);
  if (!prompt) return <p>No prompt files are available for this vendor.</p>;
  const groups = [...new Set(config.prompts.map(entry => entry.group))];
  return <>
    <div className="re-row">
      <label className="re-grow">Prompt file<select value={prompt.id} onChange={event => choose(event.target.value)}>
        {groups.map(group => <optgroup key={group} label={group}>{config.prompts.filter(entry => entry.group === group).map(entry =>
          <option key={entry.id} value={entry.id}>{entry.name}{entry.text !== entry.defaultText ? ' (custom)' : ''}</option>)}</optgroup>)}
      </select></label>
      <button type="button" disabled={disabled || prompt.text === prompt.defaultText} onClick={() => { change(prompt.id, prompt.defaultText); setDiff(false); }}>Reset to default</button>
    </div>
    <small className="re-path">{prompt.id} · {config.prompts.length} files</small>
    <div className="re-tabs" aria-label="Prompt view">
      <button type="button" aria-pressed={!diff} onClick={() => setDiff(false)}>Editor</button>
      <button type="button" aria-pressed={diff} onClick={() => setDiff(true)}>Diff vs. default</button>
    </div>
    {diff ? difference.length ? <pre className="re-code re-diff" aria-label="Prompt diff">{difference.map(({ kind, text }, i) =>
      <span className={`re-${kind}`} key={i}>{kind === 'added' ? '+ ' : kind === 'removed' ? '− ' : '  '}{text}{'\n'}</span>
    )}</pre> : <p className="re-path">No differences from the bundled default.</p>
      : <textarea aria-label="Prompt text" className="re-code re-raw" rows={20} spellCheck={false} value={prompt.text} onChange={event => change(prompt.id, event.target.value)} disabled={disabled} />}
    <p className="re-note">This is the full source template. The app fills placeholders with account data at run time. Reset changes the draft; it does not replace your saved version until you save.</p>
  </>;
}

export default function ResearchEditor() {
  usePageTitle('Prompts & rules');
  const [base, setBase] = useState<ResearchConfig | null>(null);
  const [draft, setDraft] = useState<ResearchConfig | null>(null);
  const [section, setSection] = useState<Section>('capabilities');
  const [selected, setSelected] = useState(0);
  const [versions, setVersions] = useState<ResearchVersion[] | null>(null);
  const [issues, setIssues] = useState<ResearchIssue[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState<ChangeReview | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [proposed, setProposed] = useState('');
  useEffect(() => { getChangeReview().then(r => setReview(r.review ?? null)).catch(() => undefined); }, []);
  useEffect(() => {
    let mounted = true;
    getResearchConfig().then(config => { if (mounted) { setBase(config); setDraft(config); } })
      .catch(err => { if (mounted) setError(messageOf(err)); });
    return () => { mounted = false; };
  }, []);
  const edits = useMemo(() => base && draft ? promptEdits(base, draft) : {}, [base, draft]);
  const profileChanged = base?.profile !== draft?.profile && JSON.stringify(base?.profile) !== JSON.stringify(draft?.profile);
  const dirty = profileChanged || Object.keys(edits).length > 0;
  // Edits already in the stored proposal are safe to leave; anything typed since is not.
  const snapshot = JSON.stringify([profileChanged && draft?.profile, edits]);
  const unproposed = dirty && snapshot !== proposed;
  // After proposing, any difference from the proposal (even restoring the live version) is a later edit.
  const later = proposed ? snapshot !== proposed : dirty;
  const [reviewInput, setReviewInput] = useState(false);
  // Set when Version history loads a version into the draft; that draft is kept as loaded at sign-off.
  const [restored, setRestored] = useState(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (unproposed || reviewInput) && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function clearIssue() { setIssues([]); setError(''); setNotice(''); }
  function openSection(section: Section, index = 0) { setSection(section); setSelected(index); }
  function showIssue(path: string) {
    const [group, index] = path.split('.');
    openSection(sections.find(([key]) => key === group)?.[0] ?? 'context', /^\d+$/.test(index ?? '') ? Number(index) : 0);
  }
  function updateProfile(profile: VendorProfile) { setDraft(value => value && ({ ...value, profile })); clearIssue(); }
  function updatePrompt(id: string, text: string) {
    setDraft(value => value && ({ ...value, prompts: value.prompts.map(prompt => prompt.id === id ? { ...prompt, text } : prompt) }));
    clearIssue();
  }
  // Edits are proposals: they replace the live configuration only after the guided review is signed off.
  async function propose() {
    if (!base || !draft) return;
    setBusy(true); clearIssue();
    try {
      const next = await proposeChanges({ revision: base.revision,
        ...(profileChanged && draft.profile ? { profile: mapping(cleanProfile(draft.profile)) } : {}), prompts: edits });
      setReview(next.review); setReviewing(true); setRestored(false); setProposed(JSON.stringify([profileChanged && draft.profile, edits]));
    } catch (err) {
      if (err instanceof LocalApiError) {
        setIssues(err.issues);
        const first = err.issues.find(issue => issue.id === 'profile' && issue.path);
        if (first?.path) showIssue(first.path);
      }
      setError(messageOf(err));
    } finally { setBusy(false); }
  }
  async function reviewStep<T>(step: () => Promise<T>, apply: (result: T) => void) {
    setBusy(true); setError('');
    try { apply(await step()); return true; }
    catch (err) { setError(messageOf(err)); return false; }
    finally { setBusy(false); }
  }
  const act = (action: ReviewAction) => reviewStep(() => changeReviewAction(action), r => setReview(r.review));
  const approveAll = (group?: ReviewGroup) => reviewStep(() => approveAllChanges(group), r => setReview(r.review));
  const signOff = (by: string, confirm: boolean) => reviewStep(() => signOffChanges({ by, confirm }), ({ config }) => {
    setBase(config); setReview(null); setReviewing(false); setProposed('');
    setDraft(restored && draft ? keepDraft(draft, config) : later && base && draft ? rebaseDraft(base, proposed, draft, config) : config);
    setRestored(false);
    setNotice(`Signed off by ${by}. Version ${config.revision} is now active on this computer.${later || restored ? ' Edits you made after proposing are still in your draft; review them to activate them.' : ''}`);
  });
  const discard = () => reviewStep(() => discardChanges(), () => { setReview(null); setReviewing(false); setProposed(''); setNotice('Proposed changes discarded. Your draft edits are still here.'); });
  async function history() {
    setBusy(true); setError('');
    try { const result = await getResearchHistory(); setVersions(result.versions); }
    catch (err) { setError(messageOf(err)); }
    finally { setBusy(false); }
  }
  async function restore(revision: number) {
    setBusy(true); clearIssue();
    try { const next = await getResearchVersion(revision); setDraft(next); setRestored(true); setVersions(null); setNotice('Version loaded into the draft. Review the changes to make it active.'); }
    catch (err) { setError(messageOf(err)); setVersions(null); }
    finally { setBusy(false); }
  }
  const active = draft?.profile ? section : 'prompts';
  return <div className="re">
    <div className="re-crumb"><Link to="/setup">Setup</Link><span aria-hidden="true">›</span><span>Prompts &amp; rules</span></div>
    <header className="re-header"><div>
      <div className="re-eyebrow">Research configuration</div><h1>Prompts &amp; rules</h1>
      <p>Update what Account Researcher knows about your products and how it writes briefs.</p>
    </div>{draft && <span className="re-badge">{draft.vendorName} · On this computer</span>}</header>
    {!draft && <p role={error ? 'alert' : 'status'}>{error || 'Loading research configuration…'}</p>}
    {review && !reviewing && <div className="gr-banner" role="status"><span>{review.summary.total} proposed change{review.summary.total === 1 ? '' : 's'} waiting for review{review.stale ? ' (the saved version changed since; discard and propose again)' : ''}.</span>
      <div className="re-actions"><button type="button" className="re-primary" onClick={() => setReviewing(true)}>Open review</button><button type="button" disabled={busy} onClick={() => void discard()}>Discard</button></div></div>}
    {/* Stays mounted while editing so unfinished card edits and comments survive Back to editing. */}
    {review && <div hidden={!reviewing}>
      <div className="re-row gr-toolbar"><h2>Review changes</h2><div className="re-actions">
        <button type="button" onClick={() => setReviewing(false)}>Back to editing</button>
        <button type="button" className="re-danger" disabled={busy} onClick={() => void discard()}>Discard proposal</button></div></div>
      <p>Each change is shown against the live version. Approve, edit, comment on or remove each one, then sign off to make it active.{dirty ? ' Editing again and choosing Review changes replaces this proposal; decisions on unchanged items are kept.' : ''}</p>
      {error && <div className="re-errors" role="alert"><strong>{error}</strong></div>}
      <GuidedReview view={review} busy={busy} act={act} approveAll={approveAll} signOff={signOff} onUnfinished={setReviewInput}
        signOffLabel="Sign off and activate" confirmLabel="I reviewed every change, flag and comment"
        signOffNote="Signing off saves these changes as a new version used by future briefs on this computer. Earlier versions stay in Version history." />
    </div>}
    {base && draft && !reviewing && <div className="re-workspace">
      <nav aria-label="Editor sections" className="re-nav">
        {draft.profile ? <><div className="re-eyebrow">Vendor profile</div>{sections.map(([key, label]) =>
          <button type="button" key={key} aria-current={active === key ? 'page' : undefined} onClick={() => { if (active !== key) openSection(key); }}>{label}</button>)}</>
          : <p>No vendor profile is configured for this brain.</p>}
        <div className="re-eyebrow">Advanced</div>
        <button type="button" aria-current={active === 'prompts' ? 'page' : undefined} onClick={() => setSection('prompts')}>Prompts &amp; fragments</button>
        <p className="re-note">Changes apply to future briefs on this computer after you review and sign them off.</p>
      </nav>
      <div className="re-stage">
        <h2>{active === 'prompts' ? 'Prompts & fragments' : sections.find(([key]) => key === active)?.[1]}</h2>
        {active === 'capabilities' && <p>Choose what the app can recommend and what evidence each product needs.</p>}
        <fieldset className="re-stage-fields" disabled={busy}>
          {active === 'prompts'
            ? <PromptEditor config={draft} change={updatePrompt} disabled={busy} />
            : draft.profile && <ValidationIssues.Provider value={issues}><ProfileSection section={active} profile={draft.profile} change={updateProfile} disabled={busy} selected={selected} select={setSelected} /></ValidationIssues.Provider>}
        </fieldset>
        {error && <div className="re-errors" role="alert"><strong>{error}</strong>{issues.length > 0 && <ul>{issues.map(({ id, message, path }, i) =>
          <li key={i}>{id === 'profile' ? path ? <button type="button" className="re-error-link" onClick={() => showIssue(path)}>{message}</button> : message
            : `${draft.prompts.find(prompt => prompt.id === id)?.name ?? id}: ${message}`}</li>)}</ul>}</div>}
        <footer className="re-row re-footer"><small role="status">{notice || (dirty ? 'Unsaved changes' : base.revision ? `Version ${base.revision} · No unsaved changes` : 'Bundled defaults · No unsaved changes')}</small>
          <div className="re-actions"><button type="button" onClick={() => void history()} disabled={busy}>Version history</button>
            <button type="button" className="re-primary" onClick={() => void propose()} disabled={!dirty || busy || issues.length > 0}>{busy ? 'Working…' : 'Review changes'}</button></div>
        </footer>
      </div>
    </div>}
    {versions && <dialog ref={node => { if (node && !node.open) node.showModal(); }} onClose={() => setVersions(null)} className="re-history" aria-labelledby="research-history-title">
      <div className="re-row"><h2 id="research-history-title">Version history</h2><button type="button" onClick={() => setVersions(null)}>Close</button></div>
      <p>Restore a version as a draft, then review and sign it off as a new version.{dirty && ' Restoring will replace your unsaved changes.'}</p>
      {versions.map(version => <div className="re-row re-version" key={version.revision}>
        <div><strong>{version.revision ? `Version ${version.revision}` : 'Bundled defaults'}</strong><br />
          <small>{version.savedAt ? new Date(version.savedAt).toLocaleString() : 'Defaults shipped with this app'}{version.reviewedBy ? ` · Signed off by ${version.reviewedBy}` : ''}{version.revision === base?.revision ? ' · Current' : ''}</small></div>
        <button type="button" disabled={busy || version.revision === base?.revision && !dirty} onClick={() => void restore(version.revision)}>Restore as draft</button>
      </div>)}
    </dialog>}
    {blocker.state === 'blocked' && <dialog ref={node => { if (node && !node.open) node.showModal(); }} onCancel={event => { event.preventDefault(); blocker.reset(); }} className="re-history" aria-labelledby="research-discard-title" aria-describedby="research-discard-description">
      <h2 id="research-discard-title">Discard unsaved changes?</h2>
      <p id="research-discard-description">Leaving the editor will discard your unsaved edits.</p>
      <div className="re-actions">
        <button type="button" autoFocus onClick={blocker.reset}>Keep editing</button>
        <button type="button" className="re-danger" onClick={blocker.proceed}>Discard and leave</button>
      </div>
    </dialog>}
  </div>;
}
