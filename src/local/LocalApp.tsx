// The local edition: one owner on one laptop, no login, no admin, no credits.
// Built with VITE_LOCAL_MODE=1 and served by prospect-research/local/server.mjs.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Send, FileText, Settings, Sun, Moon, RefreshCw, Check, Eye, MessageSquare } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import Banner from '../components/Banner';
import AccountSearch, { type AccountSelection } from '../components/AccountSearch';
import StatusBadge from '../components/StatusBadge';
import usePageTitle from '../hooks/usePageTitle';
import useWindowWidth from '../hooks/useWindowWidth';
import ResearchEditor from './ResearchEditor';
import Feedback from './Feedback';
import Changelog from './Changelog';
import BriefDocument from './BriefDocument';
import TutorialPage, { LEGACY_TUTORIAL_VIDEO } from './TutorialPage';
import { confirmedDomain } from '../lib/submission';
import {
  LANGUAGE_OPTIONS, LANGUAGE_LABEL, initialLanguageState, nextLanguageState,
  overrideLanguage, acceptSuggestion, declineSuggestion,
} from '../lib/language-detect';
import {
  getSetup, saveKeys, listJobs, getJob, createJob, briefUrl, supportsFeedback, searchLocalAccounts,
  LocalApiError, type SetupStatus, type LocalJob, type KeyName, type ProviderPreflightItem,
} from './api';

const inputStyle: React.CSSProperties = {
  background: 'var(--bg-input)', border: '1px solid var(--border-strong)', borderRadius: 6,
  padding: '8px 12px', fontSize: 13, color: 'var(--text-primary)', width: '100%', outline: 'none',
};
const labelStyle: React.CSSProperties = { display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6 };
const hintStyle: React.CSSProperties = { fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 };
const snapshotUnavailable = 'Whitespace data is unavailable. Reinstall Account Researcher or contact Daniel.';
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

const FREE_BRIEF_ALLOWANCE = {
  heading: 'Free tiers cover about 23 briefs a month',
  summary: 'Estimate without Apollo or TheirStack.',
  providers: {
    Exa: 'The free $10/month covers about 43 briefs without Apollo. Complete onboarding for a one-time $10 bonus.',
    Parallel: 'The free $5/month credit requires a card on file and covers about 23 briefs. Check your account for any signup credit (up to $80) and its expiry.',
    'Apollo (optional)': '75 free credits/month cover about 6–12 briefs with work email enrichment. Without Apollo, briefs still include contacts.',
    OpenAI: 'Figma provides your key, so there’s no out-of-pocket cost.',
  },
  caveat: 'Estimates for an example brief, checked Dec 2026. Usage varies. Parallel spend limits send alerts but don’t stop charges.',
};

const KEY_HELP: Record<KeyName, { url: string; hint: string; question: string; about: React.ReactNode }> = {
  OPENAI_API_KEY: {
    url: 'https://app.opal.dev/search', hint: 'In Opal, request “Access to OpenAI API Platform”, then create a key.', question: 'What is this for?',
    about: <>
      <p>Does the research reading and writes the brief.</p>
      <p><b>Cost:</b> {FREE_BRIEF_ALLOWANCE.providers.OpenAI}</p>
    </>,
  },
  EXA_API_KEY: {
    url: 'https://dashboard.exa.ai/api-keys', hint: 'Web search and contacts.', question: 'What is this for?',
    about: <>
      <p>Searches the web for the account&apos;s news, reports and pages, and finds the people to contact (name, title, LinkedIn).</p>
      <p><b>Cost:</b> {FREE_BRIEF_ALLOWANCE.providers.Exa}</p>
    </>,
  },
  PARALLEL_API_KEY: {
    url: 'https://platform.parallel.ai/settings?tab=api-keys', hint: 'Deeper page reading and news.', question: 'Why is this required?',
    about: <>
      <p>Reads the account&apos;s pages and recent news in more depth, and checks that sources really are about this company.</p>
      <p><b>Cost:</b> {FREE_BRIEF_ALLOWANCE.providers.Parallel}</p>
      <h4>Why it&apos;s required</h4>
      <ul>
        <li>Briefs scored 8.0 out of 10 for sales usefulness with Parallel and 7.3 without.</li>
        <li>Major factual errors fell from 4 to 1 across the 10 test accounts.</li>
        <li>The biggest gain is on accounts researched in their own language: Parallel&apos;s brief won 8 of 10 blind comparisons.</li>
      </ul>
      <h4>Trade-off</h4>
      <ul>
        <li>About 1½ minutes longer per brief.</li>
      </ul>
    </>,
  },
  THEIRSTACK_API_KEY: {
    url: 'https://app.theirstack.com', hint: 'Current job postings.', question: 'Do I need this?',
    about: <>
      <p>Pulls current job postings from a jobs database, which shows who the account is hiring in design, product and engineering.</p>
      <h4>With TheirStack</h4>
      <ul>
        <li>About 3 live roles per brief instead of 1.</li>
        <li>Far fewer dead links: 3 of 31 roles had already closed, against 13 of 35 without it.</li>
        <li>Useful for mapping the design team at English-speaking tech companies.</li>
      </ul>
      <h4>Without TheirStack</h4>
      <ul>
        <li>Jobs still come from web search, but there are fewer of them and more have already closed.</li>
        <li>The main pitch is rarely affected: job posts appeared in the &quot;Why now&quot; or &quot;Why Figma&quot; sections only 2 times out of 34.</li>
        <li>It adds little on non-English accounts, and briefs take about 1½ minutes longer with it.</li>
      </ul>
    </>,
  },
  APOLLO_API_KEY: {
    url: 'https://app.apollo.io/#/settings/integrations/api', hint: 'Work emails for your contacts.', question: 'Do I need this?',
    about: <>
      <p>Looks up verified work emails for the contacts in your brief.</p>
      <p><b>Cost:</b> {FREE_BRIEF_ALLOWANCE.providers['Apollo (optional)']}</p>
      <h4>With Apollo</h4>
      <ul>
        <li>Verified work emails: it found 37 across 4 of 6 test accounts.</li>
        <li>Found more people to contact on 5 of 6 test accounts.</li>
      </ul>
      <h4>Without Apollo</h4>
      <ul>
        <li>You still get contacts from Exa, with names, titles and LinkedIn profiles, but no emails.</li>
      </ul>
      <p><b>Worth knowing:</b> on some companies Apollo finds few people, or its emails use a different domain from the website. Those emails are dropped rather than shown.</p>
    </>,
  },
};

const popoverStyle: React.CSSProperties = {
  width: 340, maxWidth: 'calc(100vw - 48px)',
  background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)', borderRadius: 8,
  padding: '12px 14px', fontSize: 12, lineHeight: 1.55, color: 'var(--text-primary)',
  boxShadow: '0 8px 24px rgba(0,0,0,0.25)', textAlign: 'left',
};

function KeyInfo({ id, question, children }: { id: string; question: string; children: React.ReactNode }) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'closed' | 'hovered' | 'pinned'>('closed');
  const open = mode !== 'closed';
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setMode('closed'); };
    const onPointerDown = (e: PointerEvent) => {
      if (e.target instanceof Node && !wrapper.current?.contains(e.target)) setMode('closed');
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open]);
  const popId = `${id}-info`;
  return (
    <div
      ref={wrapper}
      style={{ display: 'flex', position: 'relative', marginLeft: 'auto' }}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setMode(m => m === 'pinned' ? m : 'hovered'); }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setMode(m => m === 'hovered' ? 'closed' : m); }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setMode('closed'); }}
    >
      <button
        type="button" aria-expanded={open} aria-controls={popId} onClick={() => setMode(m => m === 'pinned' ? 'closed' : 'pinned')}
        style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'none', border: 'none', padding: 0, fontSize: 12, color: 'var(--text-secondary)', cursor: 'pointer' }}
      >
        <span aria-hidden style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 14, height: 14, border: '1px solid currentColor', borderRadius: '50%', fontSize: 10, fontWeight: 600 }}>i</span>
        {question}
      </button>
      {open && (
        <div style={{ position: 'absolute', right: 0, top: '100%', paddingTop: 6, zIndex: 10 }}>
          <div id={popId} role="tooltip" className="key-info" style={popoverStyle}>{children}</div>
        </div>
      )}
    </div>
  );
}

const NAV = [
  { path: '/submit', label: 'New brief', icon: Send },
  { path: '/briefs', label: 'Briefs', icon: FileText },
  { path: '/setup', label: 'Setup', icon: Settings },
  { path: '/tutorial', label: 'Tutorial', icon: Eye },
  { path: '/feedback', label: 'Feedback', icon: MessageSquare },
  { path: '/changelog', label: 'What’s new', icon: FileText },
];

function LocalLayout({ children, feedbackAvailable }: { children: React.ReactNode; feedbackAvailable: boolean }) {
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
  const items = NAV.filter(item => item.path !== '/feedback' || feedbackAvailable).map(item => {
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
        <nav style={{ display: 'flex', flexWrap: 'wrap', gap: 4, padding: 8, borderBottom: '1px solid var(--border)', background: 'var(--bg-sidebar)' }}>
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
  const [watching, setWatching] = useState(false);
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
      <section aria-label="Tutorial" style={{ marginBottom: 20, padding: 16, border: '1px solid var(--accent)', borderRadius: 8, background: 'var(--bg-surface)' }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, margin: '0 0 6px' }}>New here? Watch the tutorial</h2>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 12px' }}>See how to edit prompts and rules and review the changes before they go live.</p>
        <button type="button" style={ghostButton} aria-expanded={watching} onClick={() => setWatching(on => !on)}><Eye size={14} />{watching ? 'Hide tutorial' : 'Watch tutorial'}</button>
        {/* Plays here rather than navigating, so keys typed below are not lost. */}
        {watching && <video controls autoPlay preload="metadata" src={LEGACY_TUTORIAL_VIDEO} style={{ display: 'block', width: '100%', marginTop: 12, borderRadius: 8, border: '1px solid var(--border)' }}>Your browser can&apos;t play this video.</video>}
      </section>
      {status && (
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 20, lineHeight: 1.6 }}>
          OpenAI, Exa and Parallel keys are required; Apollo and TheirStack are optional. Keys are saved in {storeLabel[status.backend]} and never leave this computer except to call that provider.
        </p>
      )}
      {status?.whitespace_snapshot && (
        status.whitespace_snapshot.state === 'ok'
          ? <p style={{ ...hintStyle, marginBottom: 16 }}>
            Whitespace data installed · {status.whitespace_snapshot.row_count.toLocaleString()} accounts · {status.whitespace_snapshot.exported_at.slice(0, 10)}
          </p>
          : <Banner type="warning" style={{ marginBottom: 16 }}>{snapshotUnavailable} {status.whitespace_snapshot.reason}</Banner>
      )}
      {error && <Banner type="error" style={{ marginBottom: 16 }}>{error}</Banner>}
      {status && (
        <form onSubmit={save}>
          <section aria-labelledby="free-brief-allowance" style={{ marginBottom: 20, padding: 16, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-surface)' }}>
            <h2 id="free-brief-allowance" style={{ fontSize: 15, fontWeight: 600, margin: '0 0 6px' }}>{FREE_BRIEF_ALLOWANCE.heading}</h2>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
              <p style={{ margin: 0 }}>{FREE_BRIEF_ALLOWANCE.summary}</p>
              <ul style={{ margin: '8px 0', paddingInlineStart: 18 }}>
                {Object.entries(FREE_BRIEF_ALLOWANCE.providers).map(([name, detail]) => (
                  <li key={name}><strong style={{ color: 'var(--text-primary)' }}>{name}:</strong> {detail}</li>
                ))}
              </ul>
              <p style={{ fontSize: 12, margin: 0 }}>{FREE_BRIEF_ALLOWANCE.caveat}</p>
            </div>
          </section>
          {(Object.keys(status.keys) as KeyName[]).map(key => {
            const k = status.keys[key];
            return (
              <div key={key} style={{ marginBottom: 18 }}>
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 6 }}>
                <label htmlFor={key} style={{ ...labelStyle, display: 'flex', alignItems: 'center', gap: 8, marginBottom: 0 }}>
                  {k.label}
                  <span style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-tertiary)', border: '1px solid var(--chip-border)', borderRadius: 4, padding: '0 6px' }}>
                    {k.required ? 'Required' : 'Optional'}
                  </span>
                  {k.set && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, color: 'var(--status-complete-text)' }}><Check size={12} />Saved</span>}
                </label>
                <KeyInfo id={key} question={KEY_HELP[key].question}>{KEY_HELP[key].about}</KeyInfo>
                </div>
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
      <section style={{ marginTop: 28, padding: 16, border: '1px solid var(--border)', borderRadius: 8, background: 'var(--bg-surface)' }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, margin: '0 0 6px' }}>Prompts &amp; rules</h2>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 12px' }}>Add products, update sales rules, or edit the prompts used in future briefs.</p>
        <button type="button" style={ghostButton} onClick={() => navigate('/setup/research')}>Open editor</button>
      </section>
    </div>
  );
}

function SubmitPage({ ready, domainCheck, domainCheckSignedIn, snapshot }: {
  ready: boolean; domainCheck: boolean; domainCheckSignedIn: boolean; snapshot?: SetupStatus['whitespace_snapshot'];
}) {
  usePageTitle('New brief');
  const navigate = useNavigate();
  const [selection, setSelection] = useState<AccountSelection | null>(null);
  const [language, setLanguage] = useState(() => initialLanguageState(null));
  const [submittedJob, setSubmittedJob] = useState<LocalJob | null>(null);
  const [creditIssues, setCreditIssues] = useState<ProviderPreflightItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const confirmed = confirmedDomain(selection);
  useEffect(() => { setLanguage(prev => nextLanguageState(prev, confirmed) ?? prev); }, [confirmed]);
  useEffect(() => { setCreditIssues(null); }, [selection?.name, confirmed]);
  const suggested = language.detected ? LANGUAGE_LABEL[language.detected] : null;
  const snapshotNotReady = snapshot !== undefined && snapshot.state !== 'ok';
  const enabled = ready && !snapshotNotReady && !!confirmed && !submitting;

  async function runSubmission(allowFallback = false) {
    if (!enabled || !selection || !confirmed) return;
    setSubmitting(true); setError(null);
    try {
      const job = await createJob({
        company: selection.name, url: `https://${confirmed}`,
        language: LANGUAGE_LABEL[language.code].toLowerCase(),
        ...(selection.kind === 'whitespace_account'
          ? { account_id: selection.account_id, domain_confirmed: selection.domain_confirmed,
              domain_source: selection.domain_source }
          : {}),
        ...(allowFallback ? { allow_fallback: true } : {}),
      });
      setCreditIssues(null);
      setSubmittedJob(job);
    } catch (err) {
      if (err instanceof LocalApiError && err.code === 'PROVIDER_OUT_OF_CREDITS' && err.outOfCredits?.length) {
        setCreditIssues(err.outOfCredits);
      } else {
        setCreditIssues(null);
        setError((err as Error).message);
      }
    } finally { setSubmitting(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    await runSubmission(false);
  }

  if (submittedJob) return (
    <div style={{ maxWidth: 560 }}>
      <Banner type="success">Research request submitted for {submittedJob.company}.</Banner>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 16 }}>
        <button style={primaryButton(true)} onClick={() => navigate(`/briefs/${submittedJob.id}`)}>View brief</button>
        <button style={ghostButton} onClick={() => navigate('/briefs')}>View briefs</button>
        <button style={ghostButton} onClick={() => { setSelection(null); setLanguage(initialLanguageState(null)); setSubmittedJob(null); }}>
          Start another brief
        </button>
      </div>
    </div>
  );

  return (
    <div style={{ maxWidth: 560 }}>
      <div style={headerStyle}><h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>New Research Request</h1></div>
      {!ready && (
        <Banner type="info" style={{ marginBottom: 16 }}>
          Add your OpenAI, Exa and Parallel keys in <a href="setup" onClick={e => { e.preventDefault(); navigate('/setup'); }} style={{ color: 'inherit' }}>Setup</a> before running a brief.
        </Banner>
      )}
      {snapshotNotReady && <Banner type="warning" style={{ marginBottom: 16 }}>{snapshotUnavailable}</Banner>}
      {error && <Banner type="error" style={{ marginBottom: 16 }}>{error}</Banner>}
      {creditIssues && creditIssues.length > 0 && (
        <Banner type="warning" style={{ marginBottom: 16 }}>
          <div style={{ fontWeight: 600, marginBottom: 6 }}>
            {creditIssues.map(p => p.name).join(', ')} {creditIssues.length === 1 ? 'is' : 'are'} out of credits
          </div>
          <p style={{ margin: '0 0 8px' }}>
            You can pause now to add credits, or continue using the fallback. Continuing with the fallback means output quality may be lower.
          </p>
          <ul style={{ margin: '0 0 12px', paddingInlineStart: 18 }}>
            {creditIssues.map(p => (
              <li key={p.id} style={{ marginBottom: 4 }}>
                <strong>{p.name}:</strong> fallback uses {p.fallback}. {p.quality_warning}{' '}
                <a href={p.billing_url} target="_blank" rel="noreferrer" style={{ color: 'inherit', textDecoration: 'underline' }}>
                  Add {p.name} credits
                </a>
              </li>
            ))}
          </ul>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" style={primaryButton(!submitting)} disabled={submitting} onClick={() => setCreditIssues(null)}>
              Pause to add credits
            </button>
            <button type="button" style={ghostButton} disabled={submitting} onClick={() => runSubmission(true)}>
              {submitting ? 'Starting...' : 'Continue with fallback'}
            </button>
          </div>
        </Banner>
      )}
      <form onSubmit={submit}>
        <div style={{ marginBottom: 16 }}>
          <AccountSearch value={selection} onChange={setSelection} label="Company" autoFocus allowNewProspect allowWebsiteOverride
            domainCheck={domainCheck && domainCheckSignedIn} domainCheckSignInRequired={domainCheck && !domainCheckSignedIn}
            disabled={submitting} fetcher={searchLocalAccounts} />
        </div>
        <div style={{ marginBottom: 16 }}>
          <label htmlFor="language" style={labelStyle}>Language</label>
          <select id="language" value={language.code} onChange={e => setLanguage(prev => overrideLanguage(prev, e.target.value))}
            disabled={submitting} style={inputStyle}>
            {LANGUAGE_OPTIONS.map(l => <option key={l.code} value={l.code}>{l.flag} {l.label}</option>)}
          </select>
          {language.decision === 'pending' && suggested ? (
            <Banner type="warning" style={{ marginTop: 8 }}>
              <strong>{language.forDomain}</strong> suggests <strong>{suggested}</strong>.
              The research and the finished brief would both be in {suggested}, not English.
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                <button type="button" style={primaryButton(true)} onClick={() => setLanguage(acceptSuggestion)}>Use {suggested}</button>
                <button type="button" style={ghostButton} onClick={() => setLanguage(declineSuggestion)}>Keep English</button>
              </div>
            </Banner>
          ) : (
            <p style={hintStyle}>
              {language.decision === 'accepted' ? `From ${language.forDomain} — change it here if that is wrong`
                : language.decision === 'declined' ? `Staying in English — ${language.forDomain} suggested ${suggested}`
                : confirmed ? `${confirmed} does not suggest a language — change this if the brief should not be in English`
                : 'Confirm a domain above and we will suggest a language if the domain implies one'}
            </p>
          )}
        </div>
        <p style={{ ...hintStyle, marginBottom: 16 }}>
          Whitespace uses the snapshot shipped with this installer. If no account is selected, Figma usage is unknown.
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
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    setJob(null); setError(null);
    const load = () => getJob(id).then(j => {
      if (cancelled) return;
      setJob(j); setError(null);
      if (j.status === 'queued' || j.status === 'running') timer = setTimeout(load, 4000);
    }).catch(e => { if (!cancelled) setError(e.message); });
    load();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [id]);

  if (error) return <Banner type="error">{error}</Banner>;
  if (!job) return null;
  const done = job.status === 'complete';
  return (
    <div style={{ maxWidth: 1100 }}>
      <button onClick={() => navigate('/briefs')} style={{ ...ghostButton, marginBottom: 16 }}>Back to briefs</button>
      <div style={{ ...headerStyle, flexWrap: 'wrap', gap: 12 }}>
        <div style={{ minWidth: 0, flex: '1 1 240px', overflowWrap: 'anywhere' }}>
          <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>{job.company}</h1>
          <div style={{ fontSize: 12, color: 'var(--text-tertiary)', marginTop: 4 }}>
            {job.url.replace(/^https?:\/\//, '')} · started {when(job.started_at ?? job.created_at)}
            {job.finished_at && ` · finished ${when(job.finished_at)}`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <StatusBadge status={job.status} />
          {done && <a href={briefUrl(job.id, true)} download style={ghostButton}><FileText size={12} />Download PDF</a>}
        </div>
      </div>
      {job.status === 'failed' && (
        <Banner type="error" style={{ marginBottom: 16 }}>
          {job.error || 'The run failed.'}{' '}
          <button onClick={() => navigate('/submit')} style={{ background: 'none', border: 'none', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontSize: 13 }}>Start a new brief</button>
        </Banner>
      )}
      {done ? (
        <BriefDocument key={job.id} id={job.id} />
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
  const [portalSignedIn, setPortalSignedIn] = useState<boolean>();
  const [error, setError] = useState<string | null>(null);
  const [feedbackAvailable, setFeedbackAvailable] = useState<boolean | null>(null);
  useEffect(() => { getSetup().then(setSetup).catch(e => setError(e.message)); }, []);
  useEffect(() => {
    const changed = (detail?: { signedIn?: boolean }) => {
      if (typeof detail?.signedIn === 'boolean') setPortalSignedIn(detail.signedIn);
    };
    const localChange = (event: Event) => changed((event as CustomEvent).detail);
    window.addEventListener('account-researcher-auth', localChange);
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('account-researcher-auth') : null;
    if (channel) channel.onmessage = event => changed(event.data);
    return () => { window.removeEventListener('account-researcher-auth', localChange); channel?.close(); };
  }, []);
  useEffect(() => {
    let cancelled = false;
    // A rebuilt portal can also run on older local servers without Feedback.
    supportsFeedback().then(supported => { if (!cancelled) setFeedbackAvailable(supported); });
    return () => { cancelled = true; };
  }, []);

  if (error) {
    return (
      <div style={{ padding: 40, maxWidth: 560 }}>
        <Banner type="error">Can&apos;t reach the local server ({error}). Start it with <code>account-researcher</code>.</Banner>
      </div>
    );
  }
  if (!setup) return null;
  return (
    <LocalLayout feedbackAvailable={feedbackAvailable === true}>
      <Routes>
        <Route path="/setup" element={<SetupPage onSaved={setSetup} />} />
        <Route path="/setup/research" element={<ResearchEditor />} />
        <Route path="/tutorial" element={<TutorialPage />} />
        <Route path="/changelog" element={<Changelog />} />
        <Route path="/feedback" element={feedbackAvailable === null ? null : feedbackAvailable ? <Feedback /> : <Navigate to="/briefs" replace />} />
        <Route path="/submit" element={<SubmitPage ready={setup.ready} domainCheck={setup.domain_check === true}
          domainCheckSignedIn={portalSignedIn ?? setup.domain_check_signed_in === true} snapshot={setup.whitespace_snapshot} />} />
        <Route path="/briefs" element={<BriefsPage />} />
        <Route path="/briefs/:id" element={<BriefPage />} />
        <Route path="*" element={<Navigate to={setup.ready ? '/submit' : '/setup'} replace />} />
      </Routes>
    </LocalLayout>
  );
}
