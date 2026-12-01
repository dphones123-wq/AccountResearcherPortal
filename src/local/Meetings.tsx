import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Banner from '../components/Banner';
import StatusBadge from '../components/StatusBadge';
import usePageTitle from '../hooks/usePageTitle';
import { createMeeting, getMeeting, listMeetings, meetingDownloadUrl, type MeetingRecord } from './api';
import './meetings.css';

const when = (value: string) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

export default function Meetings({ ready }: { ready: boolean }) {
  usePageTitle('Meetings');
  const { id } = useParams();
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [record, setRecord] = useState<MeetingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [company, setCompany] = useState('');
  const [website, setWebsite] = useState('');
  const [executive, setExecutive] = useState('');
  const [date, setDate] = useState('');
  const [objective, setObjective] = useState('');

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setLoading(true); setRecord(null); setError('');
    const load = async () => {
      try {
        const [list, selected] = await Promise.all([listMeetings(), id ? getMeeting(id) : Promise.resolve(null)]);
        if (cancelled) return;
        setMeetings(list.meetings); setRecord(selected); setLoading(false); setError('');
        if (list.meetings.some(m => m.status === 'running') || selected?.status === 'running') timer = setTimeout(load, 3000);
      } catch (e) { if (!cancelled) { setError(e instanceof Error ? e.message : 'Could not load meetings'); setLoading(false); } }
    };
    void load();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [id]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    try {
      const meetingAt = new Date(date);
      if (!Number.isFinite(+meetingAt) || meetingAt <= new Date()) throw new Error('Choose a future meeting date and time');
      const result = await createMeeting({ company, website, executive, meeting_at: meetingAt.toISOString(), objective });
      setCompany(''); setWebsite(''); setExecutive(''); setDate(''); setObjective('');
      navigate(`/meetings/${result.id}`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start meeting research'); }
    finally { setBusy(false); }
  }

  function retry() {
    if (!record) return;
    setCompany(record.input.company); setWebsite(record.input.website); setExecutive(record.input.executive); setObjective(record.input.objective);
    const local = new Date(record.input.meeting_at);
    setDate(new Date(+local - local.getTimezoneOffset() * 60000).toISOString().slice(0, 16));
    navigate('/meetings');
  }

  return <div className="meetings-page">
    <header className="meeting-header">
      <div><div className="meeting-eyebrow">Meeting preparation</div><h1>Meetings</h1>
        <p>Executive priorities, evidence and questions for your next conversation.</p></div>
      {id && <Link className="meeting-button" to="/meetings">New meeting</Link>}
    </header>
    {error && <div role="alert"><Banner type="error">{error}</Banner></div>}
    {!id ? <>
      {!ready && <Banner type="warning">Add your research keys in <Link to="/setup">Setup</Link> before generating a meeting brief.</Banner>}
      <section className="meeting-panel">
        <h2>Prepare a meeting brief</h2>
        <p className="meeting-muted">Research one executive at a confirmed company. Briefs stay on this computer.</p>
        <form onSubmit={submit} className="meeting-form">
          <label>Company<input required maxLength={200} value={company} onChange={e => setCompany(e.target.value)} placeholder="e.g. Monzo" autoComplete="organization" /></label>
          <label>Company website<input required maxLength={500} value={website} onChange={e => setWebsite(e.target.value)} placeholder="e.g. monzo.com" inputMode="url" />
            <span className="meeting-hint">Use the company’s own website to disambiguate its identity.</span></label>
          <label>Executive<input required maxLength={200} value={executive} onChange={e => setExecutive(e.target.value)} placeholder="Full name and role, if known" /></label>
          <label>Meeting date and time<input required type="datetime-local" value={date} onChange={e => setDate(e.target.value)} />
            <span className="meeting-hint">Your timezone: {Intl.DateTimeFormat().resolvedOptions().timeZone}</span></label>
          <label className="meeting-wide">What do you want to learn? <span className="meeting-optional">Optional</span>
            <textarea maxLength={2000} rows={3} value={objective} onChange={e => setObjective(e.target.value)} placeholder="Meeting goal, context or a question to explore" /></label>
          <div className="meeting-wide meeting-actions"><button className="meeting-button meeting-primary" disabled={!ready || busy || meetings.some(m => m.status === 'running')}>{busy ? 'Starting…' : 'Generate meeting brief'}</button>
            <span className="meeting-hint">Uses your existing research setup. Provider charges apply.</span></div>
        </form>
      </section>
      <section aria-labelledby="saved-meetings"><div className="meeting-eyebrow" id="saved-meetings">Saved meetings</div>
        {loading ? <p className="meeting-muted" role="status">Loading meetings…</p> : !meetings.length ? <div className="meeting-empty"><h2>No meeting briefs yet</h2><p className="meeting-muted">Add a company, executive and meeting time above to prepare your first one.</p></div> :
          <div className="meeting-list">{meetings.map(m => <Link to={`/meetings/${m.id}`} key={m.id} className="meeting-row">
            <div><strong>{m.input.company}</strong><div className="meeting-muted">{m.input.executive}</div></div>
            <span className="meeting-muted">{when(m.input.meeting_at)}</span><StatusBadge status={m.status} />
          </Link>)}</div>}
      </section>
    </> : loading ? <p role="status" className="meeting-muted">Loading meeting…</p> : record && <>
      <div className="meeting-summary"><div><h2>{record.input.company}</h2><p>{record.input.executive} · {when(record.input.meeting_at)}</p></div><StatusBadge status={record.status} /></div>
      {record.status === 'running' && <div role="status" className="meeting-panel"><h2>Researching your meeting</h2><p className="meeting-muted">Checking the executive’s priorities and recent company evidence. You can leave this page and return from Meetings.</p></div>}
      {record.status === 'failed' && <Banner type="error">{record.error || 'Research failed.'} <button className="meeting-button" onClick={retry}>Try again</button></Banner>}
      {record.brief && <article className="meeting-brief">
        <div className="meeting-actions"><span className="meeting-muted">Prepared for {record.brief.vendor} · Researched {when(record.brief.generated_at)}</span><a className="meeting-button" href={meetingDownloadUrl(record.id)} download>Download brief</a></div>
        {record.input.objective && <div className="meeting-panel"><div className="meeting-eyebrow">Meeting goal</div><p>{record.input.objective}</p></div>}
        {record.brief.gaps.length > 0 && <section className="meeting-panel"><h2>Evidence gaps</h2><ul>{record.brief.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul></section>}
        <div className="meeting-sections">{record.brief.sections.map(section => <section key={section.title} className="meeting-panel"><h2>{section.title}</h2><ul>{section.items.map((item, i) => <li key={i}>
          {item.kind === 'inference' && <span className="meeting-kind">Hypothesis</span>}{item.text} {item.source_ids.map(s => <a className="meeting-cite" href={`#meeting-source-${s}`} key={s} aria-label={`Source ${s}`}>[{s}]</a>)}
        </li>)}</ul></section>)}</div>
        {record.brief.quotes.length > 0 && <section className="meeting-panel"><h2>In their words</h2>{record.brief.quotes.map((q, i) => <div key={i} className="meeting-quote"><blockquote>“{q.quote}” <a href={`#meeting-source-${q.source_id}`}>[{q.source_id}]</a></blockquote><p className="meeting-muted">{q.why_it_matters}</p></div>)}</section>}
        <section className="meeting-panel"><h2>Sources</h2><ol className="meeting-sources">{record.brief.sources.map(s => <li id={`meeting-source-${s.id}`} key={s.id} value={s.id}>
          {/^https?:\/\//i.test(s.url) ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}{s.date && <span className="meeting-hint"> · {s.date.slice(0, 10)}</span>}
        </li>)}</ol><p className="meeting-hint">Public-source research can be incomplete. Validate hypotheses in the meeting.</p></section>
      </article>}
    </>}
  </div>;
}
