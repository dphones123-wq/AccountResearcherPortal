import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFeedbackRequests, LocalApiError, markFeedbackSeen, type FeedbackRequest, type FeedbackState } from './api';

export const FEEDBACK_LABELS: Record<FeedbackState, string> = {
  received: 'Received', reviewed: 'Reviewed', planned: 'Planned', shipped: 'Shipped', not_planned: 'Not planned', duplicate: 'Linked request',
};
const descriptions: Record<FeedbackState, string> = {
  received: 'Your request is saved and awaiting review.', reviewed: 'The feedback team has reviewed this request.',
  planned: 'This work is planned. Timing may change.', shipped: 'A change addressing this request has shipped. See What’s new for the release details.',
  not_planned: 'This is not currently planned.', duplicate: 'This request is linked to related feedback and remains tracked.',
};

export default function FeedbackRequests({ revision = 0 }: { revision?: number }) {
  const [requests, setRequests] = useState<FeedbackRequest[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [marking, setMarking] = useState<string | null>(null);
  const generation = useRef(0);
  const authGeneration = useRef(0);
  const loadedPages = useRef(1);
  const mounted = useRef(true);
  const clearHistory = useCallback(() => {
    ++generation.current; ++authGeneration.current;
    loadedPages.current = 1;
    setRequests([]); setCursor(null); setMarking(null); setLoading(false);
  }, []);
  const load = useCallback(async (page?: string, preservePages = false) => {
    const current = ++generation.current;
    const count = preservePages ? loadedPages.current : 1;
    setLoading(true); setError('');
    try {
      let data = await getFeedbackRequests(page);
      const items: FeedbackRequest[] = [];
      let pages = 0;
      for (;;) {
        if (!mounted.current || current !== generation.current) return;
        if (!Array.isArray(data.requests)) throw new Error('Request tracking is not available on this version.');
        items.push(...data.requests); pages++;
        if (pages >= count || !data.next_cursor) break;
        data = await getFeedbackRequests(data.next_cursor);
      }
      setRequests(previous => [...new Map([...(page ? previous : []), ...items].map(item => [item.feedback_id, item])).values()]);
      loadedPages.current = page ? loadedPages.current + pages : pages;
      setCursor(data.next_cursor);
    } catch (err) {
      if (!mounted.current || current !== generation.current) return;
      // Never retain another signed-in user's history after an auth failure.
      if (err instanceof LocalApiError && err.status === 403) clearHistory();
      setError((err as Error).message || 'Could not load your requests. Please try again.');
    } finally { if (mounted.current && current === generation.current) setLoading(false); }
  }, [clearHistory]);
  useEffect(() => { mounted.current = true; void load(); return () => { mounted.current = false; ++generation.current; }; }, [load, revision]);
  useEffect(() => {
    const changed = (detail?: { signedIn?: boolean }) => {
      clearHistory(); setError('');
      if (detail?.signedIn === true) void load();
      else setError('Sign in using the update banner to see your requests.');
    };
    const localChange = (event: Event) => changed((event as CustomEvent).detail);
    window.addEventListener('account-researcher-auth', localChange);
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('account-researcher-auth') : null;
    if (channel) channel.onmessage = event => changed(event.data);
    return () => { window.removeEventListener('account-researcher-auth', localChange); channel?.close(); };
  }, [clearHistory, load]);

  async function markRead(request: FeedbackRequest) {
    const auth = authGeneration.current;
    setMarking(request.feedback_id); setError('');
    try {
      await markFeedbackSeen(request);
      if (!mounted.current || auth !== authGeneration.current) return;
      // Fetch again: a newer update may have arrived while acknowledging this one.
      await load(undefined, true);
    } catch (err) {
      if (mounted.current && auth === authGeneration.current) {
        if (err instanceof LocalApiError && err.status === 403) clearHistory();
        setError((err as Error).message || 'Could not mark this update as read.');
      }
    }
    finally { if (mounted.current && auth === authGeneration.current) setMarking(null); }
  }

  return <section className="feedback-history" aria-labelledby="feedback-history-title">
    <div className="feedback-section-heading"><h2 id="feedback-history-title">My requests</h2><button type="button" disabled={loading} onClick={() => void load()}>{loading ? 'Refreshing…' : 'Refresh requests'}</button></div>
    <p className="feedback-help">Only requests from your signed-in account appear here. Your report text stays private. Email notifications use your signed-in address.</p>
    {error && <p role="alert" className="feedback-error">{error}</p>}
    {!requests.length && !loading && !error && <p>No requests yet. Send feedback above to start tracking it here.</p>}
    {requests.map(request => <article key={request.feedback_id} className="feedback-request">
      <div className="feedback-section-heading"><h3>{request.type === 'bug' ? 'Bug report' : 'Feature request'}</h3><div className="feedback-request-badges"><span className="feedback-state">{FEEDBACK_LABELS[request.status] || 'Update available'}</span>{request.unread && <span className="feedback-state">New update</span>}</div></div>
      <p className="feedback-reference">Reference: <code>{request.feedback_id}</code></p>
      <p className="feedback-request-message">{request.message}</p>
      <p>{descriptions[request.status]}</p>
      {request.status === 'shipped' && request.changelog_id && <Link className="feedback-changelog-link" to={`/changelog#${encodeURIComponent(request.changelog_id)}`}>See this change in What’s new</Link>}
      <p className="feedback-help">Submitted {new Date(request.created_at).toLocaleDateString()} · Updated {new Date(request.updated_at).toLocaleDateString()}</p>
      {request.unread && <button type="button" disabled={marking !== null || loading} onClick={() => void markRead(request)}>{marking === request.feedback_id ? 'Marking…' : 'Mark update as read'}</button>}
    </article>)}
    {cursor && <button type="button" disabled={loading} onClick={() => void load(cursor)}>Load older requests</button>}
  </section>;
}
