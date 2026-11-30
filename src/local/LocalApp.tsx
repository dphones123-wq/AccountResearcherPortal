// The local edition: one owner on one laptop, no login, no admin, no credits.
// Built with VITE_LOCAL_MODE=1 and served by prospect-research/local/server.mjs.
import { useCallback, useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Send, FileText, Settings, Sun, Moon, RefreshCw, ExternalLink, Check } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import Banner from '../components/Banner';
import StatusBadge from '../components/StatusBadge';
import usePageTitle from '../hooks/usePageTitle';
import useWindowWidth from '../hooks/useWindowWidth';
import { LANGUAGE_OPTIONS, detectLanguageFromUrl } from '../lib/language-detect';
import {
  getSetup, saveKeys, listJobs, getJob, createJob, briefUrl,
  type SetupStatus, type LocalJob, type KeyName,
} from './api';

const inputStyle: React.CSSProperties = {
  background: 'var(--bg-input)', border: '1px solid var(--border-strong)', borderRadius: 6,
  padding: '8px 12px', fontSize: 13, color: 'var(--text-primary)', width: '100%', outline: 'none',
};
const labelStyle: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6 };
const hintStyle: React.CSSProperties = { fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 };
const headerStyle: React.CSSProperties = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  borderBottom: '1px solid var(--border)', paddingBottom: 20, marginBottom: 24,
};
const primaryButton = (enabled: boolean): React.CSSProperties => ({
  background: 'var(--accent)', color: '#fff', padding: '8px 14px', fontSize: 13, fontWeight: 500,
  borderRadius: 6, border: 'none', opacity: enabled ? 1 : 0.4, cursor: enabled ? 'pointer' : 'not-allowed',
});
const ghostButton: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent',
  border: '1px solid var(--border-strong)', borderRadius: 6, padding: '4px 10px',
  fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer', textDecoration: 'none',
};

const KEY_HELP: Record<KeyName, { url: string; hint: string }> = {
  OPENAI_API_KEY: { url: 'https://platform.openai.com/api-keys', hint: 'Runs the research and writing. Set a monthly budget on the OpenAI project.' },
  EXA_API_KEY: { url: 'https://dashboard.exa.ai/api-keys', hint: 'Finds the people to contact.' },
  PARALLEL_API_KEY: { url: 'https://platform.parallel.ai/settings?tab=api-keys', hint: 'Optional. Deeper page reading and news.' },
  THEIRSTACK_API_KEY: { url: 'https://app.theirstack.com', hint: 'Optional. Job postings from a jobs database instead of web search.' },
  APOLLO_API_KEY: { url: 'https://app.apollo.io/#/settings/integrations/api', hint: 'Optional. Contacts and work emails from Apollo; without it, contacts come from Exa.' },
};

const NAV = [
  { path: '/submit', label: 'New brief', icon: Send },
  { path: '/briefs', label: 'Briefs', icon: FileText },
  { path: '/setup', label: 'Setup', icon: Settings },
];

function LocalLayout({ children }: { children: React.ReactNode }) {
  const { theme, toggle } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const isMobile = useWindowWidth() <= 768;
  const navButton = (active: boolean): React.CSSProperties => ({
    display: 'flex', alignItems: 'center', gap: 8, padding: '6px 12px', borderRadius: 6,
    fontSize: 13, fontWeight: 500, border: 'none', textAlign: 'left', cursor: 'pointer',
    width: isMobile ? 'auto' : '100%',
    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
    background: active ? 'var(--bg-elevated)' : 'transparent',
  });
  const items = NAV.map(item => {
    const Icon = item.icon;
    const active = location.pathname.startsWith(item.path);
    return (
      <button key={item.path} onClick={() => navigate(item.path)} style={navButton(active)}>
        <Icon size={16} />{item.label}
      </button>
    );
  });
  const themeButton = (
    <button onClick={toggle} style={navButton(false)} title="Switch theme">
      {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
      {isMobile ? null : theme === 'dark' ? 'Light mode' : 'Dark mode'}
    </button>
  );

  return (
    <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', minHeight: '100vh' }}>
      {isMobile ? (
        <nav style={{ display: 'flex', gap: 4, padding: 8, borderBottom: '1px solid var(--border)', background: 'var(--bg-sidebar)' }}>
          {items}<div style={{ flex: 1 }} />{themeButton}
        </nav>
      ) : (
        <aside style={{
          width: 220, background: 'var(--bg-sidebar)', borderRight: '1px solid var(--border)',
          padding: '16px 12px', display: 'flex', flexDirection: 'column', height: '100vh',
          position: 'fixed', left: 0, top: 0,
        }}>
          <div style={{ marginBottom: 24, padding: '0 12px' }}>
            <div style={{ fontSize: 16, fontWeight: 600, color: 'var(--text-primary)' }}>Account Researcher</div>
            <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 2 }}>On this computer</div>
          </div>
          <nav style={{ display: 'flex', flexDirection: 'column', gap: 2, flex: 1 }}>{items}</nav>
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12 }}>{themeButton}</div>
        </aside>
      )}
      <main style={{
        marginLeft: isMobile ? 0 : 220, flex: 1, padding: isMobile ? 16 : '32px 40px',
        background: 'var(--bg-app)', minHeight: '100vh',
      }}>
        {children}
      </main>
    </div>
  );
}

function SetupPage({ onSaved }: { onSaved: (s: SetupStatus) => void }) {
  usePageTitle('Setup');
  const navigate = useNavigate();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [draft, setDraft] = useState<Partial<Record<KeyName, string>>>({});
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => { getSetup().then(setStatus).catch(e => setError(e.message)); }, []);

  const changed = Object.values(draft).some(v => v && v.trim());
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!changed) return;
    setSaving(true); setError(null);
    try {
      const entries = Object.entries(draft).filter(([, v]) => v && v.trim()).map(([k, v]) => [k, v!.trim()]);
      const next = await saveKeys(Object.fromEntries(entries));
      setStatus(next); setDraft({}); onSaved(next);
      if (next.ready && !status?.ready) navigate('/submit');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }
  async function clear(key: KeyName) {
    setDraft(d => {
      const next = { ...d };
      delete next[key];
      return next;
    });
    try { const next = await saveKeys({ [key]: null }); setStatus(next); onSaved(next); }
    catch (err) { setError((err as Error).message); }
  }

  const storeLabel: Record<SetupStatus['backend'], string> = {
    macos: 'your macOS Keychain', 'secret-tool': 'your system keyring',
    dpapi: 'a file encrypted for your Windows account', file: 'a file only your user can read',
  };
  return (
    <div style={{ maxWidth: 560 }}>
      <div style={headerStyle}><h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Setup</h1></div>
      {status && (
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20, lineHeight: 1.6 }}>
          Briefs run on your own API keys. OpenAI and Exa are required. Keys are saved in {storeLabel[status.backend]} and never leave this computer except to call that provider.
        </p>
      )}
      {error && <Banner type="error" style={{ marginBottom: 16 }}>{error}</Banner>}
      {status && (
        <form onSubmit={save}>
          {(Object.keys(status.keys) as KeyName[]).map(key => {
            const k = status.keys[key];
            return (
              <div key={key} style={{ marginBottom: 18 }}>
                <label htmlFor={key} style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 8 }}>
                  {k.label}
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-tertiary)', border: '1px solid var(--chip-border)', borderRadius: 4, padding: '0 6px' }}>
                    {k.required ? 'Required' : 'Optional'}
                  </span>
                  {k.set && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, color: 'var(--status-complete-text)' }}><Check size={12} />Saved</span>}
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id={key} type="password" autoComplete="off" spellCheck={false}
                    placeholder={k.set ? 'Saved. Paste a new key to replace it' : 'Paste key'}
                    value={draft[key] ?? ''} onChange={e => setDraft(d => ({ ...d, [key]: e.target.value }))}
                    style={inputStyle}
                  />
                  {k.set && !k.required && <button type="button" onClick={() => clear(key)} style={ghostButton}>Remove</button>}
                </div>
                <div style={hintStyle}>
                  {KEY_HELP[key].hint}{' '}
                  <a href={KEY_HELP[key].url} target="_blank" rel="noreferrer" style={{ color: 'var(--accent)' }}>Get a key</a>
                </div>
              </div>
            );
          })}
          <button type="submit" disabled={!changed || saving} style={primaryButton(changed && !saving)}>
            {saving ? 'Saving...' : 'Save keys'}
          </button>
        </form>
      )}
    </div>
  );
}

function SubmitPage({ ready }: { ready: boolean }) {
  usePageTitle('New brief');
  const navigate = useNavigate();
  const [company, setCompany] = useState('');
  const [url, setUrl] = useState('');
  const [language, setLanguage] = useState('auto');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const detected = detectLanguageFromUrl(/^https?:\/\//.test(url) ? url : `https://${url}`);
  const enabled = ready && !!company.trim() && !!url.trim() && !submitting;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!enabled) return;
    setSubmitting(true); setError(null);
    try {
      const job = await createJob({ company: company.trim(), url: url.trim(), language });
      navigate(`/briefs/${job.id}`);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  }

  return (
    <div style={{ maxWidth: 560 }}>
      <div style={headerStyle}><h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>New Research Request</h1></div>
      {!ready && (
        <Banner type="info" style={{ marginBottom: 16 }}>
          Add your OpenAI and Exa keys in <a href="setup" onClick={e => { e.preventDefault(); navigate('/setup'); }} style={{ color: 'inherit' }}>Setup</a> before running a brief.
        </Banner>
      )}
      {error && <Banner type="error" style={{ marginBottom: 16 }}>{error}</Banner>}
      <form onSubmit={submit}>
        <div style={{ marginBottom: 16 }}>
          <label htmlFor="company" style={labelStyle}>Company</label>
          <input id="company" value={company} onChange={e => setCompany(e.target.value)} placeholder="Monzo" style={inputStyle} />
        </div>
        <div style={{ marginBottom: 16 }}>
          <label htmlFor="website" style={labelStyle}>Website</label>
          <input id="website" value={url} onChange={e => setUrl(e.target.value)} placeholder="monzo.com" style={inputStyle} />
          <div style={hintStyle}>The company&apos;s own site. A parent, subsidiary or mail domain gives you a brief about the wrong company.</div>
        </div>
        <div style={{ marginBottom: 16 }}>
          <label htmlFor="language" style={labelStyle}>Language</label>
          <select id="language" value={language} onChange={e => setLanguage(e.target.value)} style={inputStyle}>
            <option value="auto">{detected && detected !== 'english' ? `From the website (${detected[0].toUpperCase()}${detected.slice(1)})` : 'From the website'}</option>
            {LANGUAGE_OPTIONS.map(l => <option key={l.code} value={l.label.toLowerCase()}>{l.flag} {l.label}</option>)}
          </select>
        </div>
        <p style={{ ...hintStyle, marginBottom: 16 }}>
          There is no whitespace book on this computer, so Figma usage shows as unknown in the brief.
        </p>
        <button type="submit" disabled={!enabled} style={{ ...primaryButton(enabled), width: '100%' }}>
          {submitting ? 'Starting...' : 'Run Research'}
        </button>
      </form>
    </div>
  );
}

function when(iso: string | null) {
  return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

function BriefsPage() {
  usePageTitle('Briefs');
  const navigate = useNavigate();
  const [jobs, setJobs] = useState<LocalJob[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => listJobs().then(r => { setJobs(r.jobs); setError(null); }).catch(e => setError(e.message)), []);
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <div style={{ maxWidth: 900 }}>
      <div style={headerStyle}>
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Briefs</h1>
        <button onClick={load} style={ghostButton}><RefreshCw size={12} />Refresh</button>
      </div>
      {error && <Banner type="error" style={{ marginBottom: 16 }}>{error}</Banner>}
      {jobs && jobs.length === 0 && (
        <p style={{ fontSize: 13, color: 'var(--text-secondary)' }}>No briefs on this computer yet.</p>
      )}
      {jobs && jobs.length > 0 && (
        <div style={{ border: '1px solid var(--border)', borderRadius: 8, overflow: 'hidden' }}>
          {jobs.map((job, i) => (
            <button
              key={job.id} type="button" onClick={() => navigate(`/briefs/${job.id}`)}
              style={{
                display: 'flex', alignItems: 'center', gap: 12, padding: '10px 14px', cursor: 'pointer',
                width: '100%', textAlign: 'left', font: 'inherit', color: 'inherit', border: 'none',
                borderTop: i ? '1px solid var(--border)' : 'none', background: 'var(--bg-surface)',
              }}
            >
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)' }}>{job.company}</div>
                <div style={{ fontSize: 12, color: 'var(--text-tertiary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {job.url.replace(/^https?:\/\//, '')} · {when(job.created_at)}
                </div>
              </div>
              <StatusBadge status={job.status} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function BriefPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [job, setJob] = useState<LocalJob | null>(null);
  const [error, setError] = useState<string | null>(null);
  usePageTitle(job?.company ?? 'Brief');

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const load = () => getJob(id).then(j => {
      setJob(j); setError(null);
      if (j.status === 'queued' || j.status === 'running') timer = setTimeout(load, 4000);
    }).catch(e => setError(e.message));
    load();
    return () => clearTimeout(timer);
  }, [id]);

  if (error) return <Banner type="error">{error}</Banner>;
  if (!job) return null;
  const done = job.status === 'complete';
  return (
    <div style={{ maxWidth: 1100 }}>
      <div style={headerStyle}>
        <div>
          <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>{job.company}</h1>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>
            {job.url.replace(/^https?:\/\//, '')} · started {when(job.started_at ?? job.created_at)}
            {job.finished_at && ` · finished ${when(job.finished_at)}`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <StatusBadge status={job.status} />
          {done && <a href={briefUrl(job.id)} target="_blank" rel="noreferrer" style={ghostButton}><ExternalLink size={12} />Open PDF</a>}
        </div>
      </div>
      {job.status === 'failed' && (
        <Banner type="error" style={{ marginBottom: 16 }}>
          {job.error || 'The run failed.'}{' '}
          <button onClick={() => navigate('/submit')} style={{ background: 'none', border: 'none', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: 13 }}>Start a new brief</button>
        </Banner>
      )}
      {done ? (
        <iframe title={`${job.company} brief`} src={briefUrl(job.id)} style={{ width: '100%', height: '80vh', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-surface)' }} />
      ) : (
        <>
          {job.status !== 'failed' && (
            <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
              {job.status === 'queued' ? 'Waiting for the brief in front of it to finish.' : 'Researching. A full brief usually takes 15 to 30 minutes; you can leave this page.'}
            </p>
          )}
          {job.log && (
            <pre style={{
              fontFamily: 'var(--font-mono)', fontSize: 11, lineHeight: 1.5, color: 'var(--text-secondary)',
              background: 'var(--bg-surface)', border: '1px solid var(--border)', borderRadius: 8,
              padding: 12, maxHeight: '60vh', overflow: 'auto', whiteSpace: 'pre-wrap', margin: 0,
            }}>{job.log}</pre>
          )}
        </>
      )}
    </div>
  );
}

export default function LocalApp() {
  const [setup, setSetup] = useState<SetupStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { getSetup().then(setSetup).catch(e => setError(e.message)); }, []);

  if (error) {
    return (
      <div style={{ padding: 40, maxWidth: 560 }}>
        <Banner type="error">Can&apos;t reach the local server ({error}). Start it with <code>account-researcher</code>.</Banner>
      </div>
    );
  }
  if (!setup) return null;
  return (
    <LocalLayout>
      <Routes>
        <Route path="/setup" element={<SetupPage onSaved={setSetup} />} />
        <Route path="/submit" element={<SubmitPage ready={setup.ready} />} />
        <Route path="/briefs" element={<BriefsPage />} />
        <Route path="/briefs/:id" element={<BriefPage />} />
        <Route path="*" element={<Navigate to={setup.ready ? '/submit' : '/setup'} replace />} />
      </Routes>
    </LocalLayout>
  );
}
