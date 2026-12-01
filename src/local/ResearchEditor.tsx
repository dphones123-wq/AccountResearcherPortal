import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useBlocker } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle';
import {
  approveAllChanges, changeReviewAction, discardChanges, getChangeReview, getResearchConfig, getResearchHistory, getResearchVersion,
  proposeChanges, signOffChanges, LocalApiError,
  type ChangeReview, type ResearchConfig, type ResearchIssue, type ResearchVersion, type ReviewAction, type ReviewGroup, type VendorProfile,
} from './api';
import GuidedReview from './GuidedReview';
import ConfigCards, { type Focus } from './ConfigCards';
import { cleanProfile, promptEdits, rebaseDraft, keepDraft } from './research-draft';
import { ValidationIssues, mapping } from './profile-values';
import './research-editor.css';

const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

export default function ResearchEditor() {
  usePageTitle('Prompts & rules');
  const [base, setBase] = useState<ResearchConfig | null>(null);
  const [draft, setDraft] = useState<ResearchConfig | null>(null);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [versions, setVersions] = useState<ResearchVersion[] | null>(null);
  const [issues, setIssues] = useState<ResearchIssue[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [review, setReview] = useState<ChangeReview | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewCheck, setReviewCheck] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [replaceReview, setReplaceReview] = useState(false);
  const [proposed, setProposed] = useState('');
  useEffect(() => {
    getChangeReview().then(r => { setReview(r.review ?? null); setReviewCheck('ready'); })
      .catch(() => setReviewCheck('failed'));
  }, []);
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
  // Counts drafts replaced wholesale (a loaded version), so an open card drops its stale Cancel snapshot.
  const [loaded, setLoaded] = useState(0);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => (unproposed || reviewInput) && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  function clearIssue() { setIssues([]); setError(''); setNotice(''); }
  const updateProfile = useCallback((profile: VendorProfile) => { setDraft(value => value && ({ ...value, profile })); clearIssue(); }, []);
  const updatePrompt = useCallback((id: string, text: string) => {
    setDraft(value => value && ({ ...value, prompts: value.prompts.map(prompt => prompt.id === id ? { ...prompt, text } : prompt) }));
    clearIssue();
  }, []);
  const showIssue = (issue: ResearchIssue) => setFocus(value => ({ issue, seq: (value?.seq ?? 0) + 1 }));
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
        const first = err.issues.find(issue => issue.id !== 'profile' || issue.path);
        if (first) showIssue(first);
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
    try { const next = await getResearchVersion(revision); setDraft(next); setLoaded(n => n + 1); setRestored(true); setVersions(null); setNotice('Version loaded into the draft. Review the changes to make it active.'); }
    catch (err) { setError(messageOf(err)); setVersions(null); }
    finally { setBusy(false); }
  }
  return <div className="re">
    <div className="re-crumb"><Link to="/setup">Setup</Link><span aria-hidden="true">›</span><span>Prompts &amp; rules</span></div>
    <header className="re-header"><div>
      <div className="re-eyebrow">Research configuration</div><h1>Prompts &amp; rules</h1>
      <p>Update what Account Researcher knows about your products and how it writes briefs.</p>
      <p className="re-proposal-note">Edits here are proposals: nothing changes until you review and sign them off.</p>
    </div>{draft && <div className="re-actions re-header-actions"><span className="re-badge">{draft.vendorName} · On this computer</span>
      {base && !reviewing && <><button type="button" onClick={() => void history()} disabled={busy}>Version history</button>
        <button type="button" className="re-primary" onClick={() => review && !proposed ? setReplaceReview(true) : void propose()}
          disabled={!dirty || busy || reviewCheck !== 'ready' || issues.length > 0}>{busy ? 'Working…' : 'Review changes'}</button></>}</div>}</header>
    {reviewCheck === 'failed' && <p role="alert">Could not check for a saved proposal. Reload the editor before proposing changes.</p>}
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
    {base && draft && !reviewing && <>
      <div className="gr-summary" role="status">{notice || (dirty ? `Unsaved changes · Review changes to make them active` : base.revision ? `Version ${base.revision} · No unsaved changes` : 'Bundled defaults · No unsaved changes')}</div>
      {error && <div className="re-errors" role="alert"><strong>{error}</strong>{issues.length > 0 && <ul>{issues.map((issue, i) =>
        <li key={i}>{issue.id === 'profile' && !issue.path ? issue.message : <button type="button" className="re-error-link" onClick={() => showIssue(issue)}>
          {issue.id === 'profile' ? issue.message : `${draft.prompts.find(prompt => prompt.id === issue.id)?.name ?? issue.id}: ${issue.message}`}</button>}</li>)}</ul>}</div>}
      {!draft.profile && <p className="re-note">No vendor profile is configured for this brain.</p>}
      <ValidationIssues.Provider value={issues}>
        <ConfigCards base={base} draft={draft} setProfile={updateProfile} setPrompt={updatePrompt} issues={issues} focus={focus} disabled={busy} loaded={loaded} />
      </ValidationIssues.Provider>
    </>}
    {replaceReview && <dialog ref={node => { if (node && !node.open) node.showModal(); }}
      onCancel={event => { event.preventDefault(); setReplaceReview(false); }} className="re-history"
      aria-labelledby="research-replace-title" aria-describedby="research-replace-description">
      <h2 id="research-replace-title">Replace the saved proposal?</h2>
      <p id="research-replace-description">This draft started from the active configuration, not the saved proposal. Replacing it will remove any earlier proposed changes and review notes that are not in this draft.</p>
      <div className="re-actions">
        <button type="button" autoFocus onClick={() => setReplaceReview(false)}>Keep editing</button>
        <button type="button" className="re-danger" onClick={() => { setReplaceReview(false); void propose(); }}>Replace proposal</button>
      </div>
    </dialog>}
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
