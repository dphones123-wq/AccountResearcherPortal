import { useEffect, useRef, useState } from 'react';
import { useBlocker } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle';
import { getFeedbackStatus, sendFeedback, type FeedbackAttachment, type FeedbackReceipt, type FeedbackStatus } from './api';
import FeedbackRequests from './FeedbackRequests';
import './feedback.css';

const LIMIT = 5_000_000;
const FILE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];

function readAttachment(file: File): Promise<FeedbackAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ filename: file.name, content_type: file.type, content_base64: String(reader.result).split(',')[1] });
    reader.onerror = () => reject(new Error('Could not read that file. Choose it again.'));
    reader.onabort = () => reject(new Error('File selection was cancelled.'));
    reader.readAsDataURL(file);
  });
}

export default function Feedback() {
  usePageTitle('Feedback');
  const [status, setStatus] = useState<FeedbackStatus | null>();
  const [type, setType] = useState<'bug' | 'feature'>('bug');
  const [message, setMessage] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [receipt, setReceipt] = useState<FeedbackReceipt | null>(null);
  const [revision, setRevision] = useState(0);
  const submission = useRef<{ key: string; type: string; message: string; file: File | null } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const sending = useRef(false);
  const unsent = !sent && (!!message || !!file || !!fileError);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => unsent && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!unsent) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [unsent]);
  const load = () => { setError(''); getFeedbackStatus().then(setStatus).catch(() => setError('Could not load feedback. Please try again.')); };
  useEffect(() => { getFeedbackStatus().then(setStatus).catch(() => setError('Could not load feedback. Please try again.')); }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (sending.current || !status?.configured || fileError || !message.trim()) return;
    sending.current = true; setBusy(true); setError('');
    try {
      const attachment = file ? await readAttachment(file) : undefined;
      if (!submission.current || submission.current.type !== type || submission.current.message !== message.trim() || submission.current.file !== file) {
        submission.current = { key: crypto.randomUUID(), type, message: message.trim(), file };
      }
      const response = await sendFeedback({ type, message: message.trim(), ...(attachment && { attachment }) }, submission.current.key);
      // Older local servers confirm delivery without returning the new tracking reference.
      // Do not invite duplicate submissions after an already successful send.
      if (response.sent !== true) throw new Error('Feedback delivery could not be confirmed. Please try again.');
      setReceipt(response); setRevision(value => value + 1); submission.current = null;
      setSent(true); setMessage(''); setFile(null);
      if (fileInput.current) fileInput.current.value = '';
    } catch (err) { setError((err as Error).message || 'Could not send feedback. Please try again.'); }
    finally { sending.current = false; setBusy(false); }
  }

  return <section className="local-feedback" aria-labelledby="feedback-title">
    <header><h1 id="feedback-title">Feedback</h1><p>Report a problem or tell us what would make Account Researcher better.</p></header>
    {status === null ? <p className="feedback-notice" role="status">This version of Account Researcher does not support sending feedback in the app.</p>
    : sent ? <div className="feedback-success" role="status">
      <h2>Thanks — your feedback was sent.</h2>
      {receipt?.feedback_id ? <>
        <p>Your request is saved for review. Follow its progress in My requests below.</p>
        <p className="feedback-reference">Reference: <code>{receipt.feedback_id}</code></p>
        <p>Status updates appear below. Email notifications use your signed-in address.</p>
      </> : <p>Your message was delivered. Update Account Researcher to track future requests here.</p>}
      <button type="button" onClick={() => setSent(false)}>Send more feedback</button>
    </div> : <form onSubmit={event => void submit(event)}>
      {error && <div role="alert" className="feedback-error">{error}{!status && <button type="button" onClick={load}>Try again</button>}</div>}
      {status && !status.configured && <p className="feedback-notice" role="status">Feedback is not connected yet. You can write a message, but it cannot be sent until the connection is ready.</p>}
      <fieldset disabled={busy} className="feedback-fields">
        <fieldset className="feedback-types"><legend>What would you like to do?</legend>
          <label><input type="radio" name="feedback-type" checked={type === 'bug'} onChange={() => setType('bug')} />Report a bug</label>
          <label><input type="radio" name="feedback-type" checked={type === 'feature'} onChange={() => setType('feature')} />Request a feature</label>
        </fieldset>
        <label htmlFor="feedback-message">{type === 'bug' ? 'What happened?' : 'What would you like to do?'}</label>
        <textarea id="feedback-message" rows={5} required maxLength={4000} value={message} onChange={event => setMessage(event.target.value)} placeholder={type === 'bug' ? 'Tell us what happened and what you expected instead.' : 'Tell us about the feature and how it would help.'} aria-describedby="feedback-message-help" />
        <p id="feedback-message-help" className="feedback-help">A short description is enough. {message.length.toLocaleString()} / 4,000</p>
        <label htmlFor="feedback-attachment">Attachment <span>(optional)</span></label>
        <input ref={fileInput} id="feedback-attachment" type="file" accept={FILE_TYPES.join(',')} aria-describedby="feedback-file-help" onChange={event => {
          const next = event.target.files?.[0] || null;
          const invalid = next && (!FILE_TYPES.includes(next.type) || !next.size || next.size > LIMIT || next.name.length > 200);
          setFile(invalid ? null : next); setFileError(invalid ? 'Choose a PNG, JPG, WebP or PDF up to 5 MB.' : '');
        }} />
        <p id="feedback-file-help" className="feedback-help">PNG, JPG, WebP or PDF · up to 5 MB. Only a file you choose is attached.</p>
        {fileError && <p role="alert" className="feedback-error">{fileError}</p>}
        {(file || fileError) && <div className="feedback-file"><span>{file ? `${file.name} · ${(file.size / 1024).toFixed(0)} KB` : 'Attachment not added'}</span><button type="button" onClick={() => { setFile(null); setFileError(''); if (fileInput.current) fileInput.current.value = ''; }}>Remove attachment</button></div>}
      </fieldset>
      <div className="feedback-privacy"><h2>What gets sent</h2>
        <p>Your signed-in email, message, feedback type and any attachment you choose.</p>
        <p>App version: <strong>{status?.app_version || 'Loading…'}</strong> · macOS: <strong>{status ? status.macos_version === 'unknown' ? 'Not available' : status.macos_version || 'Not available' : 'Loading…'}</strong></p>
        <p>No brief content, research history, logs or API keys are included automatically.</p>
      </div>
      <button className="feedback-send" type="submit" disabled={busy || !status?.configured || !!fileError || !message.trim()}>{busy ? 'Sending…' : 'Send feedback'}</button>
      <p className="feedback-help">Sent to the feedback team. Not posted publicly.</p>
    </form>}
    {status && <FeedbackRequests revision={revision} />}
    {blocker.state === 'blocked' && <dialog ref={node => { if (node && !node.open) node.showModal(); }} onCancel={event => { event.preventDefault(); blocker.reset(); }} aria-labelledby="feedback-discard-title" aria-describedby="feedback-discard-description">
      <h2 id="feedback-discard-title">Discard unsent feedback?</h2>
      <p id="feedback-discard-description">Leaving this page will discard your message and selected attachment.</p>
      <div className="feedback-actions"><button type="button" autoFocus onClick={blocker.reset}>Keep editing</button><button type="button" onClick={blocker.proceed}>Discard and leave</button></div>
    </dialog>}
  </section>;
}
