import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Banner from '../components/Banner';
import StatusBadge from '../components/StatusBadge';
import usePageTitle from '../hooks/usePageTitle';
import { briefUrl, createMeeting, getMeeting, getMeetingExecutives, listMeetings, meetingDownloadUrl, type MeetingExecutive, type MeetingExecutives, type MeetingRecord, type MeetingItem } from './api';
import './meetings.css';

const when = (value: string) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const DRAFT_KEY = 'account-researcher.meeting-draft.v1';
const emptyDraft = { company: '', website: '', executive: '', date: '', objective: '' };
function Citations({ ids }: { ids: number[] }) {
  return <>{ids.map(id => <a className="meeting-cite" href={`#meeting-source-${id}`} key={id} aria-label={`Source ${id}`}>[{id}]</a>)}</>;
}
function BriefItems({ items, ranked }: { items: MeetingItem[]; ranked: boolean }) {
  const List = ranked ? 'ol' : 'ul';
  return <List>{items.map((item, index) => <li key={index}>
    {item.kind === 'inference' && <span className="meeting-kind">Hypothesis</span>}
    {item.kind === 'gap' && <span className="meeting-kind">Evidence gap</span>}
    {item.appearance && <div className="meeting-hint">{item.appearance.relation === 'uncertain' ? 'Speaker unconfirmed' : item.appearance.speakers.join(', ')} · {item.appearance.basis}{item.appearance.timestamp && ` · ${item.appearance.timestamp}`}</div>}
    {item.text} <Citations ids={item.source_ids} />
  </li>)}</List>;
}
function BriefSection({ title, items, vendor, expanded }: { title: string; items: MeetingItem[]; vendor: string; expanded: boolean }) {
  const proofs = items.filter(item => item.proof), remaining = items.filter(item => !item.proof);
  return <section className={`meeting-panel${expanded && !['Questions to ask, ranked', 'Two angles'].includes(title) ? ' meeting-section-wide' : ''}`}>
    <h2>{title}{title === 'Proof to bring' && ` (${vendor})`}</h2>
    {proofs.length > 0 && <div className="meeting-proof-scroll" role="region" aria-label="Seller proof table" tabIndex={0}><table className="tbl meeting-proof-table"><caption className="meeting-hint">Vendor-pack claims, not independently verified results for this buyer.</caption><thead><tr><th scope="col">Customer</th><th scope="col">Claim and caveat</th><th scope="col">Sources</th></tr></thead><tbody>{proofs.map((item, index) => <tr key={index}>
      <th scope="row">{item.proof!.customer}</th><td>{item.text}<p className="meeting-hint">{item.proof!.attribution}</p></td><td><Citations ids={item.source_ids} />{item.proof!.source_urls?.filter(url => /^https?:\/\//i.test(url)).map((url, i) => <a className="meeting-proof-link" href={url} target="_blank" rel="noreferrer" key={url}>Case study{i ? ` ${i + 1}` : ''}</a>)}</td>
    </tr>)}</tbody></table></div>}
    {remaining.length > 0 && <BriefItems items={remaining} ranked={title === 'Questions to ask, ranked'} />}
  </section>;
}
function readDraft() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? '{}');
    return Object.fromEntries(Object.entries({ company: 200, website: 500, executive: 200, date: 40, objective: 2000 })
      .map(([key, limit]) => [key, typeof saved?.[key] === 'string' ? saved[key].slice(0, limit) : ''])) as typeof emptyDraft;
  } catch { return emptyDraft; }
}

function ExecutivePicker({ company, website, value, onChange }: { company: string; website: string; value: string; onChange: (value: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<MeetingExecutives | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [filtering, setFiltering] = useState(false);
  const [active, setActive] = useState(-1);
  useEffect(() => {
    let cancelled = false;
    setSource(null); setFailed(false); setOpen(false); setActive(-1); setFiltering(false);
    const canLookUp = !!company.trim() && !!website.trim();
    setLoading(canLookUp);
    const timer = canLookUp ? setTimeout(() => {
      getMeetingExecutives(company.trim(), website.trim()).then(result => {
        if (!cancelled) setSource(result);
      }).catch(() => { if (!cancelled) setFailed(true); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }, 250) : undefined;
    return () => { cancelled = true; clearTimeout(timer); };
  }, [company, website]);
  const suggestions = source?.executives ?? [];
  const words = filtering ? value.toLowerCase().split(/[\s,]+/).filter(Boolean) : [];
  const matches = suggestions.filter(person => words.every(word => `${person.name} ${person.title}`.toLowerCase().includes(word)));
  const expanded = open && suggestions.length > 0;
  useEffect(() => {
    if (expanded && active >= 0) document.getElementById(`meeting-executive-${active}`)?.scrollIntoView?.({ block: 'nearest' });
  }, [expanded, active]);
  function choose(person: MeetingExecutive) {
    const label = person.title ? `${person.name}, ${person.title}` : person.name;
    onChange(label.length <= 200 ? label : person.name);
    input.current?.focus(); setFiltering(false); setOpen(false); setActive(-1);
  }
  function keyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    // IME Enter confirms composed text, not an executive selection.
    if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return;
    if (event.key === 'Escape' || event.key === 'Tab') { setOpen(false); setActive(-1); return; }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && suggestions.length) {
      event.preventDefault();
      if (!expanded) { setFiltering(false); setOpen(true); setActive(event.key === 'ArrowDown' ? 0 : suggestions.length - 1); }
      else if (matches.length) setActive(index => event.key === 'ArrowDown' ? (index + 1) % matches.length : (index <= 0 ? matches.length - 1 : index - 1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const selected = expanded ? matches[active] : undefined;
      if (selected) choose(selected); else { setOpen(false); setActive(-1); }
    }
  }
  return <div className="meeting-field">
    <label htmlFor="meeting-executive">Executive</label>
    <div className="meeting-executive-picker" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <div className="meeting-executive-control">
        <input id="meeting-executive" ref={input} required maxLength={200} value={value} role="combobox" autoComplete="off"
          aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? 'meeting-executive-options' : undefined}
          aria-activedescendant={expanded && matches[active] ? `meeting-executive-${active}` : undefined} aria-describedby="meeting-executive-hint"
          onChange={event => { onChange(event.target.value); setFiltering(true); setOpen(true); setActive(-1); }}
          onFocus={() => setOpen(true)} onKeyDown={keyDown} placeholder="Search saved executives or type a name" />
        <button type="button" tabIndex={-1} className="meeting-executive-toggle" aria-label="Show executives from saved brief" disabled={!suggestions.length}
          onMouseDown={event => event.preventDefault()} onClick={() => { input.current?.focus(); setFiltering(false); setOpen(!expanded); setActive(-1); }}><span aria-hidden="true">▾</span></button>
      </div>
      {expanded && <div id="meeting-executive-options" className="meeting-executive-options" role="listbox" aria-label="Executives from saved account brief">
        {matches.map((person, index) => <button type="button" role="option" id={`meeting-executive-${index}`} key={`${person.name}:${person.title}`} tabIndex={-1}
          aria-selected={active === index} className="meeting-executive-option" onMouseDown={event => event.preventDefault()}
          onMouseEnter={() => setActive(index)} onClick={() => choose(person)}><strong>{person.name}</strong><span>{person.title}</span></button>)}
        {!matches.length && <p className="meeting-hint" role="status">No matching saved executive. Use the name you typed.</p>}
      </div>}
    </div>
    <div id="meeting-executive-hint" className="meeting-hint" aria-live="polite">
      {loading ? 'Checking saved account briefs…' : failed ? 'Could not load saved executives. You can still type any name.' : source?.brief ? <>
        {suggestions.length ? 'Choose from your saved brief, or type anyone else.' : 'No saved executives in this brief. Type an executive’s name.'} {' '}
        <a href={briefUrl(source.brief.id)} target="_blank" rel="noreferrer">View account brief</a>
      </> : company.trim() && website.trim() ? 'No saved account brief matches this company and website. Type an executive’s name.' : 'Add the company and website to see executives from its saved account brief.'}
    </div>
  </div>;
}

export default function Meetings({ ready }: { ready: boolean }) {
  usePageTitle('Meetings');
  const { id } = useParams();
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<MeetingRecord[]>([]);
  const [record, setRecord] = useState<MeetingRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [draft] = useState(readDraft);
  const [company, setCompany] = useState(draft.company);
  const [website, setWebsite] = useState(draft.website);
  const [executive, setExecutive] = useState(draft.executive);
  const [date, setDate] = useState(draft.date);
  const [objective, setObjective] = useState(draft.objective);

  // A source PDF may open in this tab depending on browser policy. Keep the
  // unfinished form through Back/reload, scoped to this browser tab only.
  useEffect(() => {
    try {
      const draft = { company, website, executive, date, objective };
      if (Object.values(draft).some(Boolean)) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      else sessionStorage.removeItem(DRAFT_KEY);
    } catch { /* Browser storage restrictions must not block meeting creation. */ }
  }, [company, website, executive, date, objective]);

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
      try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* optional form recovery */ }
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
          <label>Company<input required maxLength={200} value={company} onChange={e => { setCompany(e.target.value); setExecutive(''); }} placeholder="e.g. Monzo" autoComplete="organization" /></label>
          <label>Company website<input required maxLength={500} value={website} onChange={e => { setWebsite(e.target.value); setExecutive(''); }} placeholder="e.g. monzo.com" inputMode="url" />
            <span className="meeting-hint">Use the company’s own website to disambiguate its identity.</span></label>
          <ExecutivePicker company={company} website={website} value={executive} onChange={setExecutive} />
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
        {record.brief.schema_version >= 2 && <p className="meeting-hint">Meeting details supplied by the requester; invite, attendees and seller-side participants are not verified by this research.</p>}
        {record.input.objective && <div className="meeting-panel"><div className="meeting-eyebrow">Your meeting context</div><p>{record.input.objective}</p></div>}
        <div className="meeting-sections">{record.brief.sections.map(section => <BriefSection key={section.title} {...section} vendor={record.brief!.vendor} expanded={record.brief!.schema_version >= 2} />)}</div>
        {record.brief.quotes.length > 0 && <section className="meeting-panel"><h2>In their words</h2>{record.brief.quotes.map((q, i) => <div key={i} className="meeting-quote"><blockquote>“{q.quote}” <a href={`#meeting-source-${q.source_id}`}>[{q.source_id}]</a></blockquote><p className="meeting-muted">{q.why_it_matters}</p></div>)}</section>}
        {record.brief.gaps.length > 0 && <section className="meeting-panel"><h2>Evidence gaps</h2><ul>{record.brief.gaps.map((g, i) => <li key={i}>{g}</li>)}</ul></section>}
        <section className="meeting-panel"><h2>Sources</h2><ol className="meeting-sources">{record.brief.sources.map(s => <li id={`meeting-source-${s.id}`} key={s.id} value={s.id}>
          {/^https?:\/\//i.test(s.url) ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}{s.date && <span className="meeting-hint"> · {s.date.slice(0, 10)}</span>}
        </li>)}</ol><p className="meeting-hint">Public-source research can be incomplete. Validate hypotheses in the meeting.</p></section>
      </article>}
    </>}
  </div>;
}
