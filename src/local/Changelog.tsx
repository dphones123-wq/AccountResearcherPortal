import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import usePageTitle from '../hooks/usePageTitle';
import { getChangelog, type ChangelogEntry } from './api';
import './feedback.css';

export default function Changelog() {
  usePageTitle('What’s new');
  const { hash } = useLocation();
  const [entries, setEntries] = useState<ChangelogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setError('');
    getChangelog().then(data => {
      if (!Array.isArray(data.entries)) throw new Error('What’s new is not available on this version.');
      if (!cancelled) setEntries(data.entries);
    }).catch(err => { if (!cancelled) { setEntries([]); setError(err.message || 'Could not load What’s new.'); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [revision]);
  const selected = hash.slice(1);
  useEffect(() => {
    if (selected && !loading) document.getElementById(selected)?.scrollIntoView?.({ block: 'start' });
  }, [selected, loading, entries]);
  return <section className="local-feedback local-changelog" aria-labelledby="changelog-title">
    <header><h1 id="changelog-title">What’s new</h1><p>Shipped improvements to Account Researcher. Your private feedback is never posted here.</p></header>
    <button type="button" disabled={loading} onClick={() => setRevision(value => value + 1)}>{loading ? 'Refreshing…' : 'Refresh changes'}</button>
    {error && <p role="alert" className="feedback-error">{error}</p>}
    {!loading && !error && !entries.length && <p className="feedback-notice">No release notes have been published yet.</p>}
    {!loading && !error && selected && !entries.some(entry => entry.id === selected) && <p className="feedback-notice">That release note is not available. Refresh to try again.</p>}
    {entries.map(entry => <article id={entry.id} key={entry.id} className="feedback-request" data-selected={entry.id === selected || undefined} tabIndex={-1}>
      <p className="feedback-help">Version {entry.version} · {new Date(entry.published_at).toLocaleDateString()}</p>
      <h2>{entry.title}</h2><p className="feedback-request-message">{entry.body}</p>
    </article>)}
  </section>;
}
