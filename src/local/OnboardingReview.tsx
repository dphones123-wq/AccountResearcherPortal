import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle';
import GuidedReview from './GuidedReview';
import {
  approveAllOnboarding, getOnboarding, installOnboarding, listOnboarding, onboardingAction, signOffOnboarding,
  type OnboardingDraft, type OnboardingReview as Review, type ReviewAction, type ReviewGroup,
} from './api';
import './research-editor.css';

// Onboarding drafts written by `scripts/onboard-vendor.mjs draft`, reviewed card by card. Nothing reaches
// future briefs until a named reviewer signs off and then installs the reviewed profile.
const messageOf = (error: unknown) => error instanceof Error ? error.message : String(error);

export function OnboardingList() {
  usePageTitle('Onboarding drafts');
  const [drafts, setDrafts] = useState<OnboardingDraft[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { listOnboarding().then(r => setDrafts(r.drafts)).catch(err => setError(messageOf(err))); }, []);
  return <div className="re">
    <div className="re-crumb"><Link to="/setup">Setup</Link><span aria-hidden="true">›</span><span>Onboarding drafts</span></div>
    <header className="re-header"><div>
      <div className="re-eyebrow">Vendor onboarding</div><h1>Onboarding drafts</h1>
      <p>Profiles generated from public sources. Review each one before it can be installed.</p>
    </div></header>
    {error && <p role="alert">{error}</p>}
    {!drafts && !error && <p role="status">Loading drafts…</p>}
    {drafts && !drafts.length && <p>No drafts yet. Generate one with <code>node scripts/onboard-vendor.mjs draft --id &lt;id&gt; --name &lt;vendor&gt; --url &lt;site&gt;</code>.</p>}
    {drafts && drafts.length > 0 && <div className="gr-cards">{drafts.map(draft => <article key={draft.id} className="gr-card">
      <div className="re-row gr-card-head">
        <div className="gr-title"><strong>{draft.vendorName}</strong><span className="gr-chip">{draft.id}</span>
          <span className="gr-chip">{draft.installed ? `Installed · version ${draft.installed.revision}` : draft.signoff ? `Signed off by ${draft.signoff.by}` : 'Not installed'}</span></div>
        <Link className="gr-open" to={`/setup/onboarding/${encodeURIComponent(draft.id)}`}>Review</Link>
      </div>
      <p className="gr-subtitle">{draft.total} items · {draft.pending} pending · {draft.flagged} flagged · generated {new Date(draft.generatedAt).toLocaleString()}</p>
    </article>)}</div>}
  </div>;
}

export function OnboardingDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  usePageTitle(review ? `Review ${review.vendorName} profile draft` : 'Onboarding review');
  useEffect(() => { getOnboarding(id).then(setReview).catch(err => setError(messageOf(err))); }, [id]);
  const step = useCallback(async <T,>(run: () => Promise<T>, apply: (result: T) => void) => {
    setBusy(true); setError('');
    try { apply(await run()); return true; } catch (err) { setError(messageOf(err)); return false; } finally { setBusy(false); }
  }, []);
  const act = (action: ReviewAction) => step(() => onboardingAction(id, action), setReview);
  const approveAll = (group?: ReviewGroup) => step(() => approveAllOnboarding(id, group), setReview);
  const signOff = (by: string, confirm: boolean) => step(() => signOffOnboarding(id, { by, confirm }), r => { setReview(r); setNotice(`Signed off by ${by}. Install it to use it for future briefs.`); });
  const install = () => step(() => installOnboarding(id), ({ config, review: next }) => { setReview(next); setNotice(`Installed as version ${config.revision}. Future briefs on this computer use the reviewed profile; earlier versions stay in Prompts & rules › Version history.`); });
  return <div className="re">
    <div className="re-crumb"><Link to="/setup">Setup</Link><span aria-hidden="true">›</span><Link to="/setup/onboarding">Onboarding drafts</Link><span aria-hidden="true">›</span><span>{id}</span></div>
    <header className="re-header"><div>
      <div className="re-eyebrow">Vendor onboarding</div><h1>Review {review?.vendorName ?? ''} profile draft</h1>
      <p>Approve, edit, comment on or remove each card. Edits are saved as you go; nothing installs until you sign off.</p>
    </div>{review && <span className="re-badge">{review.installed ? `Installed · version ${review.installed.revision}` : review.signoff ? 'Signed off · not installed' : 'Not installed'}</span>}</header>
    {error && <div className="re-errors" role="alert"><strong>{error}</strong></div>}
    {notice && <p className="re-notice" role="status">{notice}</p>}
    {!review && !error && <p role="status">Loading draft…</p>}
    {review && <GuidedReview view={review} busy={busy} act={act} approveAll={approveAll} signOff={signOff}
      signOffLabel="Sign off" confirmLabel="Public proof is not vendor-approved, and I reviewed every flag and comment"
      signOffNote="Sign-off records your name with this exact reviewed profile. Any later change needs a new sign-off.">
      <div className="gr-banner">
        <span>{!review.installable
          ? `This draft is for ${review.vendorName}; this app runs ${review.installTarget ?? 'no vendor profile'}. Install it into its own deployment with scripts/onboard-vendor.mjs install.`
          : review.installed ? `Installed as version ${review.installed.revision}. Any further change needs a new sign-off before it can be installed again.`
          : review.signoff ? `Signed off by ${review.signoff.by}. Installing replaces the ${review.installTarget} profile used by future briefs on this computer.` : 'Install is available after sign-off.'}</span>
        <div className="re-actions">
          <button type="button" onClick={() => navigate('/setup/onboarding')}>Back to drafts</button>
          <button type="button" className="re-primary" disabled={busy || !review.signoff || !review.installable || !!review.installed} onClick={() => void install()}>Install profile</button>
        </div>
      </div>
    </GuidedReview>}
  </div>;
}
