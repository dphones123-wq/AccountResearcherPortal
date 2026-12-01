import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ProfileValue, ReviewAction, ReviewGroup, ReviewItem, ReviewView, VendorProfile } from './api';
import { Field, Fields } from './ProfileFields';
import { title } from './profile-values';
import { diffLines } from './research-draft';

// Shared review screen for onboarding drafts and proposed prompt/profile changes: grouped cards with
// approve, edit, comment and remove; flagged items are never bulk-approved; sign-off is a dialog.
export const groupLabels: Record<ReviewGroup, string> = {
  products: 'Products', proof: 'Proof points', personas: 'Personas', rules: 'Rules & ICP', prompts: 'Prompts',
};
const kindLabels = { add: 'Added', change: 'Changed', delete: 'Deleted' } as const;
const REVIEWER_KEY = 'account-researcher-reviewer';
export const textOf = (value: ProfileValue | undefined) => value == null ? '' : typeof value === 'string' ? value : JSON.stringify(value, null, 2);
const isRecord = (value: ProfileValue | undefined): value is VendorProfile => !!value && typeof value === 'object' && !Array.isArray(value);
const isLines = (value: ProfileValue | undefined) => Array.isArray(value) && value.every(item => typeof item === 'string');
const fieldKey = (item: ReviewItem) => item.id.startsWith('section:') ? item.id.slice(8) : item.id;
const savedReviewer = () => { try { return localStorage.getItem(REVIEWER_KEY) ?? ''; } catch { return ''; } };

// A list entry holding a newline (or starting with a quote) shows JSON-quoted, one entry per line, so merging or
// splitting entries is always a visible change.
const entry = (line: string) => /\n|^"/.test(line) ? JSON.stringify(line) : line;
const plain = (value: ProfileValue | undefined) => isLines(value) ? (value as string[]).map(entry).join('\n') : textOf(value);
const fieldsOf = (value: ProfileValue | undefined, prefix = ''): [string, string][] => isRecord(value)
  ? Object.entries(value).flatMap(([key, item]) => fieldsOf(item, prefix ? `${prefix} › ${title(key)}` : title(key)))
  : [[prefix, plain(value)]];
const Lines = ({ before, after, label }: { before: string; after: string; label?: string }) =>
  <pre className="re-diff re-code gr-diff" aria-label={label}>{diffLines(before, after)
    .filter(line => line.text || line.kind === 'same' || (line.kind === 'removed' ? before : after) !== '').map((line, i) =>
    <span key={i} className={line.kind === 'added' ? 're-added' : line.kind === 'removed' ? 're-removed' : undefined}>{line.kind === 'added' ? '+ ' : line.kind === 'removed' ? '− ' : '  '}{line.text}{'\n'}</span>)}</pre>;

// Records (products, proof, personas) show only the fields that changed, by name, instead of a JSON diff.
export function Diff({ before, after, label }: { before: ProfileValue | undefined; after: ProfileValue | undefined; label: string }) {
  if (!isRecord(before) && !isRecord(after)) return <Lines label={label} before={plain(before)} after={plain(after)} />;
  const old = new Map(fieldsOf(before)), now = new Map(fieldsOf(after));
  const changed = [...new Set([...old.keys(), ...now.keys()])].filter(key => (old.get(key) ?? '') !== (now.get(key) ?? ''));
  return <div className="gr-diff gr-field-diff" role="group" aria-label={label}>{changed.map(key => <div key={key}>
    <div className="gr-field-name">{key}</div><Lines before={old.get(key) ?? ''} after={now.get(key) ?? ''} /></div>)}</div>;
}

function Editor({ item, value, change }: { item: ReviewItem; value: ProfileValue; change: (value: ProfileValue) => void }) {
  if (typeof value === 'string') {
    return <label>{item.group === 'prompts' ? 'Prompt text' : 'Text'}<textarea className={item.group === 'prompts' ? 're-code re-raw' : undefined} rows={item.group === 'prompts' ? 14 : 3} value={value} onChange={event => change(event.target.value)} /></label>;
  }
  // One per line would split a rule that itself spans lines, so such lists get one box per entry.
  if (isLines(value) && [item.current, item.before, value].some(list => isLines(list) && (list as string[]).some(line => line.includes('\n')))) {
    const entries = value as string[];
    return <div className="re-fields">{entries.map((entry, i) => <label key={i}>{`Entry ${i + 1}`}<textarea rows={3} value={entry}
      onChange={event => change(entries.map((old, j) => j === i ? event.target.value : old))} /></label>)}
      <button type="button" onClick={() => change([...entries, ''])}>Add entry</button><small>Clear an entry to remove it.</small></div>;
  }
  if (isLines(value)) {
    return <label>{item.id === 'field_rules' ? 'Rules to add (one per line)' : 'One per line'}<textarea rows={Math.min(8, Math.max(3, (value as string[]).length + 1))} value={(value as string[]).join('\n')} onChange={event => change(event.target.value.split('\n'))} /></label>;
  }
  if (isRecord(value)) return <Fields item={value} change={change} />;
  return <Field name={fieldKey(item)} value={value} change={change} />;
}

function Card({ item, busy, act, reviewer, mark }: { item: ReviewItem; busy: boolean; act: (action: ReviewAction) => Promise<boolean>; reviewer: string; mark: (id: string, unfinished: boolean) => void }) {
  const [editing, setEditing] = useState<ProfileValue | undefined>(undefined);
  const [comment, setComment] = useState<string | null>(null);
  const unfinished = (editing !== undefined && JSON.stringify(editing) !== JSON.stringify(item.current ?? item.before ?? '')) || !!comment?.trim();
  useEffect(() => { mark(item.id, unfinished); return () => mark(item.id, false); }, [item.id, unfinished, mark]);
  const { status, comments, changed } = item.review;
  const edited = item.review.edited !== undefined;
  const flagged = item.flags.length > 0;
  const statusText = status === 'removed' ? (item.kind ? 'Change removed' : 'Removed') : status === 'approved' ? (edited ? 'Edited · approved' : 'Approved') : edited ? 'Edited · pending' : 'Pending';
  const run = async (action: ReviewAction, done?: () => void) => { if (await act(action)) done?.(); };
  const cleaned = (value: ProfileValue): ProfileValue => isLines(value) ? (value as string[]).filter(line => line.trim()) : value;
  const proof = item.group === 'proof' && isRecord(item.current) ? item.current : null;
  return <article className={`gr-card${flagged && status === 'pending' ? ' gr-flagged' : ''}${status === 'removed' ? ' gr-removed' : ''}`} aria-label={item.title}>
    <div className="re-row gr-card-head">
      <div className="gr-title"><strong>{item.title}</strong>
        {item.kind && <span className="gr-chip">{kindLabels[item.kind]}</span>}
        {item.chips.map(chip => <span key={chip} className="gr-chip">{chip}</span>)}
      </div>
      <span className={`gr-chip gr-status-${status}`}>{statusText}</span>
    </div>
    {changed && <p className="gr-flag">Changed since your review: check it again.</p>}
    {item.flags.map(flag => <p key={flag} className="gr-flag">{flag}</p>)}
    {proof ? <div className="gr-proof">
      {proof.quote && <blockquote>“{String(proof.quote)}”{proof.quote_by ? <small> · {String(proof.quote_by)}</small> : null}</blockquote>}
      {proof.metric && <p><strong>Metric:</strong> {String(proof.metric)}</p>}
      {proof.source && <p className="gr-link"><a href={/^https?:/.test(String(proof.source)) ? String(proof.source) : `https://${String(proof.source)}`} target="_blank" rel="noreferrer">{String(proof.source)}</a></p>}
    </div> : item.subtitle && item.group !== 'prompts' && <p className="gr-subtitle">{item.subtitle}</p>}
    {editing === undefined && (item.kind || item.group === 'prompts'
      ? item.kind === 'delete' ? <Diff label={`${item.title} change`} before={item.before} after={undefined} />
        : <Diff label={`${item.title} change`} before={item.before} after={item.current} />
      : edited && <Diff label={`${item.title} edits`} before={item.value} after={item.current} />)}
    {editing === undefined && !item.kind && item.group !== 'prompts' && <details className="gr-details"><summary>All fields</summary><pre className="re-code">{textOf(item.current)}</pre></details>}
    {editing !== undefined && <div className="gr-edit">
      <Editor item={item} value={editing} change={setEditing} />
      <div className="re-actions">
        <button type="button" className="re-primary" disabled={busy} onClick={() => void run({ id: item.id, action: 'edit_approve', value: cleaned(editing) }, () => setEditing(undefined))}>Save &amp; approve</button>
        <button type="button" disabled={busy} onClick={() => void run({ id: item.id, action: 'edit', value: cleaned(editing) }, () => setEditing(undefined))}>Save</button>
        <button type="button" onClick={() => setEditing(undefined)}>Cancel</button>
      </div>
    </div>}
    {comments.length > 0 && <ul className="gr-comments">{comments.map(c => <li key={c.id}>
      <span><strong>{c.by || 'Reviewer'}</strong> <small>{new Date(c.at).toLocaleString()}</small><br />{c.text}</span>
      <button type="button" disabled={busy} aria-label={`Delete comment by ${c.by || 'reviewer'}`} onClick={() => void run({ id: item.id, action: 'delete_comment', text: c.id })}>Delete</button>
    </li>)}</ul>}
    {comment !== null && <div className="gr-edit">
      <label>Comment<textarea rows={2} value={comment} autoFocus onChange={event => setComment(event.target.value)} /></label>
      <div className="re-actions">
        <button type="button" className="re-primary" disabled={busy || !comment.trim()} onClick={() => void run({ id: item.id, action: 'comment', text: comment, by: reviewer }, () => setComment(null))}>Add comment</button>
        <button type="button" onClick={() => setComment(null)}>Cancel</button>
      </div>
    </div>}
    {editing === undefined && comment === null && <div className="re-actions gr-card-actions">
      {status === 'pending' && <button type="button" className="re-primary" disabled={busy} onClick={() => void run({ id: item.id, action: 'approve' })}>Approve</button>}
      {status === 'approved' && <button type="button" disabled={busy} onClick={() => void run({ id: item.id, action: 'pending' })}>Undo approval</button>}
      {status !== 'removed' && item.editable !== false && <button type="button" disabled={busy} onClick={() => setEditing(structuredClone(item.current ?? item.before ?? ''))}>Edit</button>}
      {edited && status !== 'removed' && <button type="button" disabled={busy} onClick={() => void run({ id: item.id, action: 'revert' })}>Undo edits</button>}
      <button type="button" disabled={busy} onClick={() => setComment('')}>Comment</button>
      {status === 'removed'
        ? <button type="button" disabled={busy} onClick={() => void run({ id: item.id, action: 'restore' })}>Restore</button>
        : item.removable && <button type="button" className="re-danger" disabled={busy} onClick={() => void run({ id: item.id, action: 'remove' })}>{item.kind ? 'Remove change' : 'Remove'}</button>}
    </div>}
  </article>;
}

export default function GuidedReview({ view, busy, act, approveAll, signOff, signOffLabel, confirmLabel, signOffNote, children, onUnfinished }: {
  view: ReviewView; busy: boolean;
  act: (action: ReviewAction) => Promise<boolean>;
  approveAll: (group?: ReviewGroup) => Promise<boolean>;
  signOff: (by: string, confirm: boolean) => Promise<boolean>;
  signOffLabel: string; confirmLabel: string; signOffNote: ReactNode; children?: ReactNode;
  onUnfinished?: (unfinished: boolean) => void;
}) {
  // Cards report typed-but-unsaved edits and comments so the page can warn before they are lost.
  const unfinished = useRef(new Set<string>());
  const mark = useCallback((id: string, on: boolean) => {
    const set = unfinished.current;
    const had = set.size > 0;
    if (on) set.add(id); else set.delete(id);
    if (had !== set.size > 0) onUnfinished?.(set.size > 0);
  }, [onUnfinished]);
  const groups = useMemo(() => (Object.keys(groupLabels) as ReviewGroup[]).filter(group => view.items.some(item => item.group === group)), [view.items]);
  const [tab, setTab] = useState<ReviewGroup | undefined>(undefined);
  const active = tab && groups.includes(tab) ? tab : groups[0];
  const [attention, setAttention] = useState(false);
  const [signing, setSigning] = useState(false);
  const [reviewer, setReviewer] = useState(savedReviewer);
  const [confirmed, setConfirmed] = useState(false);
  const { summary } = view;
  const needsAttention = (item: ReviewItem) => item.review.status === 'pending' && (item.flags.length > 0 || !!item.review.changed) || item.review.comments.length > 0;
  const shown = view.items.filter(item => item.group === active && (!attention || needsAttention(item)));
  const remember = (name: string) => { setReviewer(name); try { localStorage.setItem(REVIEWER_KEY, name); } catch { /* private mode */ } };
  const canSign = summary.ready && !!reviewer.trim() && confirmed;
  return <div className="gr">
    <div className="gr-summary" role="status">
      <span><strong>{summary.pending}</strong> pending</span><span><strong>{summary.flagged}</strong> flagged</span>
      <span><strong>{summary.edited}</strong> edited</span><span><strong>{summary.removed}</strong> removed</span>
      <span><strong>{summary.comments}</strong> comments</span>
      <span className={summary.issues.length ? 'gr-bad' : 'gr-good'}>{summary.issues.length ? `${summary.issues.length} validation problem${summary.issues.length === 1 ? '' : 's'}` : 'Validator passes'}</span>
      {view.signoff && <span className="gr-good">Signed off by {view.signoff.by}</span>}
    </div>
    {summary.issues.length > 0 && <div className="re-errors"><strong>Fix before sign-off</strong><ul>{summary.issues.map((issue, i) => <li key={i}>{issue.message}</li>)}</ul></div>}
    <div className="gr-tabs" role="tablist" aria-label="Review sections">{groups.map(group => {
      const pending = summary.groups[group]?.pending ?? 0;
      return <button type="button" role="tab" key={group} aria-selected={group === active} onClick={() => setTab(group)}>{groupLabels[group]}{pending ? <span className="gr-count">{pending}</span> : null}</button>;
    })}</div>
    <div className="re-row gr-toolbar">
      <label className="gr-check"><input type="checkbox" checked={attention} onChange={event => setAttention(event.target.checked)} /> Needs attention only</label>
      <div className="re-actions">
        <button type="button" disabled={busy || !summary.pending} onClick={() => void approveAll()}>Approve all unflagged</button>
        <button type="button" disabled={busy || !summary.groups[active]?.pending} onClick={() => void approveAll(active)}>Approve section</button>
        <button type="button" className="re-primary" disabled={busy} onClick={() => { setConfirmed(false); setSigning(true); }}>{signOffLabel}…</button>
      </div>
    </div>
    <div className="gr-cards">
      {/* Hidden rather than unmounted, so unfinished edits and comments survive switching tabs or filters. */}
      {view.items.map(item => <div key={`${item.id}:${item.hash}`} hidden={!shown.includes(item)}><Card item={item} busy={busy} act={act} reviewer={reviewer} mark={mark} /></div>)}
      {!shown.length && <p className="gr-empty">{attention ? 'Nothing in this section needs attention.' : 'Nothing to review in this section.'}</p>}
    </div>
    {children}
    {signing && <dialog ref={node => { if (node && !node.open) node.showModal(); }} onClose={() => setSigning(false)} className="re-history gr-signoff" aria-labelledby="gr-signoff-title">
      <h2 id="gr-signoff-title">{signOffLabel}</h2>
      <div className="gr-checklist">
        <p className={summary.pending ? 'gr-bad' : 'gr-good'}>{summary.pending ? `${summary.pending} item${summary.pending === 1 ? '' : 's'} still pending` : 'Every item approved, edited or removed'}</p>
        <p className={summary.issues.length ? 'gr-bad' : 'gr-good'}>{summary.issues.length ? `${summary.issues.length} validation problem${summary.issues.length === 1 ? '' : 's'}` : 'Validator passes'}</p>
        <p>{summary.total - summary.removed} kept · {summary.edited} edited · {summary.removed} removed · {summary.flagged} flagged · {summary.comments} comments</p>
      </div>
      <p>{signOffNote}</p>
      <label>Your name<input value={reviewer} onChange={event => remember(event.target.value)} autoComplete="name" /></label>
      <label className="gr-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> {confirmLabel}</label>
      <div className="re-actions gr-dialog-actions">
        <button type="button" onClick={() => setSigning(false)}>Cancel</button>
        <button type="button" className="re-primary" disabled={busy || !canSign} onClick={() => void signOff(reviewer.trim(), confirmed).then(ok => { if (ok) setSigning(false); })}>{signOffLabel}</button>
      </div>
    </dialog>}
  </div>;
}
