import { getLabels, FONTS, COLORS, ChatMarkdown, IcpBadge, TierBadge, AgeBadge, MetricsBar, BriefContent } from '../components/BriefContent';
import type { LabelKey } from '../components/BriefContent';
import { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase, workerFetch, openBriefFile } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';
import Layout from '../components/Layout';
import TableSkeleton from '../components/TableSkeleton';
import usePageTitle from '../hooks/usePageTitle';
import useWindowWidth from '../hooks/useWindowWidth';
import { ArrowLeft, FileText, X, ExternalLink, Send, Trash2, Activity, RefreshCw, Paperclip, ClipboardList, Copy, Check, MoreHorizontal, Mail } from 'lucide-react';
import { isMeaningfulFeedback } from '../lib/feedback';
import { ClaimAuditBanner, useClaimAuditFindings } from '../components/ClaimAudit';
import { SELLER } from '../lib/deployment';
// DOMPurify removed — CitedProse now renders React elements instead of innerHTML

/* ------------------------------------------------------------------ */
/*  Types                                                              */
/* ------------------------------------------------------------------ */

interface Run {
  id: string;
  company: string;
  url: string | null;
  created_at: string;
  status: string;
  pdf_url: string | null;
  brief_id: string | null;
  market: string | null;
  debug_events_url: string | null;
}

interface Brief {
  pov_json: Record<string, any> | null;
  personas_json: Record<string, any> | null;
  hooks_json: Record<string, any> | null;
  value_pyramid: Record<string, any> | null;
  schema_version: number | null;
}

interface ChatAttachment {
  type: 'pdf' | 'image';
  mimeType: string;
  filename: string;
  data: string; // base64
  file?: File; // original file for preview
}

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: ChatAttachment[];
  reviewMode?: boolean;
  timestamp?: string;
}

const LANGUAGE_FLAGS: Record<string, string> = {
  de: '\u{1F1E9}\u{1F1EA}', fr: '\u{1F1EB}\u{1F1F7}', es: '\u{1F1EA}\u{1F1F8}',
  it: '\u{1F1EE}\u{1F1F9}', nl: '\u{1F1F3}\u{1F1F1}', pt: '\u{1F1F5}\u{1F1F9}',
  ja: '\u{1F1EF}\u{1F1F5}', ko: '\u{1F1F0}\u{1F1F7}', sv: '\u{1F1F8}\u{1F1EA}',
  no: '\u{1F1F3}\u{1F1F4}', da: '\u{1F1E9}\u{1F1F0}', fi: '\u{1F1EB}\u{1F1EE}',
};

const SUGGESTED_PROMPTS: Record<string, string[]> = {
  en: [
    "What's the strongest angle for this account?",
    "Who should I contact first and why?",
    "Draft a cold email to the Head of Design",
    "What are the key triggers to reference on the call?",
    "Summarise the ICP fit in 2 sentences",
    "What objections should I prepare for?",
  ],
  fr: [
    "Quel est le meilleur angle d'approche pour ce compte ?",
    "Qui devrais-je contacter en premier et pourquoi ?",
    "Rédige un email de prospection pour le responsable Design",
    "Quels sont les déclencheurs clés à mentionner lors de l'appel ?",
    "Résume l'adéquation ICP en 2 phrases",
    "Quelles objections dois-je anticiper ?",
  ],
};

function getSuggestedPrompts(market: string | null): string[] {
  if (market && market !== 'en' && market !== 'auto' && SUGGESTED_PROMPTS[market]) {
    return SUGGESTED_PROMPTS[market];
  }
  return SUGGESTED_PROMPTS.en;
}

/* ------------------------------------------------------------------ */
/*  Section labels — localised for fr, defaults to en                  */
/* ------------------------------------------------------------------ */

const FEEDBACK_SECTIONS = [
  { id: 'icp_fit',           label: 'ICP Fit',                  icon: '\u25CE' },
  { id: 'about',             label: 'About',                    icon: '\u25A4' },
  { id: 'why_anything',      label: 'Why Anything',             icon: '\u25C8' },
  { id: 'why_now',           label: 'Why Now',                  icon: '\u25F7' },
  { id: 'why_figma',         label: `Why ${SELLER}`,                icon: '\u25C6' },
  { id: 'whitespace',        label: 'Whitespace & Opportunity', icon: '\u25EB' },
  { id: 'value_pyramid',     label: 'Value Pyramid',            icon: '\u25B3' },
  { id: 'contact_matrix',    label: 'Key Contacts',             icon: '\u25C9' },
  { id: 'research_deep_dive', label: 'Research Deep Dive',      icon: '\u25C8' },
];

function RunHistory({ currentRunId, company }: { currentRunId: string; company: string }) {
  const [runs, setRuns] = useState<any[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (!company) return;
    supabase
      .from('runs')
      .select('id, created_at, status, brief_id')
      .ilike('company', company)
      .eq('status', 'complete')
      .order('created_at', { ascending: false })
      .limit(10)
      .then(({ data }) => {
        if (data && data.length > 1) setRuns(data);
      });
  }, [company]);

  const [expanded, setExpanded] = useState(false);

  if (runs.length < 2) return null;

  const activeRun = runs.find(r => r.id === currentRunId);
  const activeDate = activeRun ? new Date(activeRun.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : null;

  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <button
          onClick={() => setExpanded(e => !e)}
          style={{
            background: 'none', border: 'none', cursor: 'pointer', padding: '2px 0',
            fontSize: 11, color: COLORS.faint, fontFamily: FONTS.sans,
            textTransform: 'uppercase', letterSpacing: '0.05em',
            display: 'flex', alignItems: 'center', gap: 4,
          }}
        >
          <span style={{
            display: 'inline-block', transition: 'transform 150ms',
            transform: expanded ? 'rotate(90deg)' : 'none',
            fontSize: 13,
          }}>{'\u203A'}</span>
          {runs.length} runs
        </button>
        {!expanded && activeDate && (
          <span style={{ fontSize: 11, color: COLORS.faint, fontFamily: FONTS.sans }}>
            {'\u00B7'} viewing {activeDate}
          </span>
        )}
      </div>
      {expanded && (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          {runs.map((r) => {
            const active = r.id === currentRunId;
            const date = new Date(r.created_at);
            return (
              <button key={r.id} onClick={() => navigate(`/briefs/${r.id}`)} style={{
                fontSize: 11, padding: '3px 8px', borderRadius: 4, fontFamily: FONTS.sans,
                background: active ? COLORS.purple : 'var(--brief-surface)',
                color: active ? '#fff' : COLORS.secondary,
                border: 'none', cursor: active ? 'default' : 'pointer',
              }}>
                {date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/*  Brief content (all sections assembled)                             */
/* ------------------------------------------------------------------ */

export default function BriefView() {
  const { run_id } = useParams<{ run_id: string }>();
  const navigate = useNavigate();
  const { session, userProfile } = useAuth();
  usePageTitle('Brief');
  const isMobile = useWindowWidth() <= 768;

  const [run, setRun] = useState<Run | null>(null);
  const [brief, setBrief] = useState<Brief | null>(null);
  // Unsourced Figma claims the pipeline found in this brief after generating it.
  // Empty on almost every brief: the audit only runs when there was no whitespace
  // record to check the claims against.
  const claimAuditFindings = useClaimAuditFindings(run_id);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatWidth, setChatWidth] = useState(360);
  const MIN_CHAT_WIDTH = 280;

  const handleChatResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startWidth = chatWidth;
    document.body.style.userSelect = 'none';
    document.body.style.cursor = 'col-resize';

    const onMouseMove = (ev: MouseEvent) => {
      const maxWidth = window.innerWidth * 0.4;
      const delta = startX - ev.clientX;
      setChatWidth(Math.min(maxWidth, Math.max(MIN_CHAT_WIDTH, startWidth + delta)));
    };

    const onMouseUp = () => {
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  };
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [streaming, setStreaming] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [chatErrorCode, setChatErrorCode] = useState<string | null>(null);
  const [chatTotal, setChatTotal] = useState(0);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [runningEnglish, setRunningEnglish] = useState(false);
  const [englishSubmitted, setEnglishSubmitted] = useState(false);
  const [rerendering, setRerendering] = useState(false);
  const [rerenderDone, setRerenderDone] = useState(false);
  const [overflowOpen, setOverflowOpen] = useState(false);
  const [mobileActionsOpen, setMobileActionsOpen] = useState(false);
  const overflowRef = useRef<HTMLDivElement>(null);
  const [rateModalOpen, setRateModalOpen] = useState(false);
  const [overallComment, setOverallComment] = useState('');
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(false);
  const [feedbackSubmitting, setFeedbackSubmitting] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pendingAttachments, setPendingAttachments] = useState<ChatAttachment[]>([]);
  const [reviewMode, setReviewMode] = useState(false);
  const [outreachMode, setOutreachMode] = useState(false);
  const [outreachPickerOpen, setOutreachPickerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<'credit' | 'neutral'>('neutral');
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Section feedback state
  const [sectionFeedback, setSectionFeedback] = useState<Record<string, { score: number; comment: string }>>({});
  const sectionFeedbackRef = useRef(sectionFeedback);
  sectionFeedbackRef.current = sectionFeedback;
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [emailCopied, setEmailCopied] = useState<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const reviewFileInputRef = useRef<HTMLInputElement>(null);


  const handleRunInEnglish = async () => {
    if (!session || !run) return;
    setRunningEnglish(true);
    try {
      await workerFetch('/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company: run.company, url: run.url, market: 'en' }),
      });
      setEnglishSubmitted(true);
    } catch { /* ignore */ }
    finally { setRunningEnglish(false); }
  };

  const handleDownloadPdf = async () => {
    if (!run?.id || pdfLoading) return;
    setPdfLoading(true);
    try {
      await openBriefFile(run.id, 'pdf');
    } catch {
      // Silently fail — the button just stops loading
    } finally {
      setPdfLoading(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const res = await workerFetch(`/run/${run_id}`, { method: 'DELETE' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Delete failed' }));
        alert(err.error || 'Delete failed');
        return;
      }
      navigate('/my-briefs');
    } catch (err: any) {
      alert('Delete failed: ' + err.message);
    } finally { setDeleting(false); }
  };

  const handleRegeneratePdf = async () => {
    if (!session || !run) return;
    setRerendering(true);
    try {
      const res = await workerFetch(`/regenerate-pdf/${run.id}`, { method: 'POST' });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Re-render failed' }));
        alert(err.error || 'Re-render failed');
        return;
      }
      setRerenderDone(true);
      setTimeout(() => setRerenderDone(false), 3000);
    } catch (err: any) {
      alert('Re-render failed: ' + err.message);
    } finally { setRerendering(false); }
  };

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Close overflow menu on outside click
  useEffect(() => {
    if (!overflowOpen) return;
    const handler = (e: MouseEvent) => {
      if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) setOverflowOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [overflowOpen]);

  // Modal submit — sends all section ratings + overall comment
  const handleModalSubmit = async () => {
    if (!run_id) return;
    setFeedbackSubmitting(true);
    const sectionRatings: Record<string, 'up' | 'down'> = {};
    const sectionComments: Record<string, string> = {};
    for (const [key, fb] of Object.entries(sectionFeedback)) {
      if (fb.score === 1) sectionRatings[key] = 'up';
      else if (fb.score === -1) sectionRatings[key] = 'down';
      if (fb.comment) sectionComments[key] = fb.comment;
    }
    const ups = Object.values(sectionRatings).filter(r => r === 'up').length;
    const downs = Object.values(sectionRatings).filter(r => r === 'down').length;
    try {
      await workerFetch(`/feedback/${run_id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: ups - downs,
          section_feedback: sectionFeedback,
          section_ratings: sectionRatings,
          section_comments: sectionComments,
          overall_comment: overallComment || null,
          overall_score: Object.keys(sectionRatings).length > 0
            ? ups / (ups + downs) : null,
          source: 'modal',
        }),
      });
      setFeedbackSubmitted(true);
      setTimeout(() => setRateModalOpen(false), 2000);
      pollForFeedbackNotification();
    } catch { /* silent */ }
    setFeedbackSubmitting(false);
  };

  // Show a transient toast (bottom-right). 'credit' tone gets a green border.
  const showToast = (message: string, tone: 'credit' | 'neutral' = 'neutral') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastTone(tone);
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 4000);
  };

  // Poll for the async feedback-credit notification (max 10s, every 2s).
  const pollForFeedbackNotification = () => {
    if (!run_id) return;
    let attempts = 0;
    const pollInterval = setInterval(async () => {
      attempts++;
      if (attempts > 5) { clearInterval(pollInterval); return; }
      try {
        const res = await workerFetch(`/notifications/feedback/${run_id}`);
        if (res.ok) {
          const data = await res.json();
          if (data.message && !data.read) {
            showToast(data.message, /\bcredit/i.test(data.message) ? 'credit' : 'neutral');
            clearInterval(pollInterval);
          }
        }
      } catch { /* silent */ }
    }, 2000);
  };

  // Section feedback handler — debounced auto-save (inline) or state-only (modal)
  const handleSectionFeedback = (key: string, score: number, comment: string, autoSave = true) => {
    const updated = { ...sectionFeedbackRef.current, [key]: { score, comment } };
    // Remove entries reset to 0 with no comment
    if (score === 0 && !comment) delete updated[key];
    setSectionFeedback(updated);

    if (!autoSave) return; // Modal handles its own save on submit

    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      if (!run_id) return;
      const rated = Object.values(updated).filter(f => f.score !== 0);
      const thumbsUp = rated.filter(f => f.score === 1).length;
      const overallScore = rated.length > 0 ? thumbsUp / rated.length : null;
      try {
        await workerFetch(`/feedback/${run_id}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            section_feedback: updated,
            overall_score: overallScore,
            source: 'inline',
          }),
        });
      } catch { /* silent */ }
    }, 1000);
  };

  // Hydrate feedbackSubmitted from server on mount / run change
  useEffect(() => {
    if (!run_id || !session) return;
    let cancelled = false;
    workerFetch(`/feedback/${run_id}`)
      .then(r => r.json())
      .then(data => {
        if (cancelled) return;
        if (data.exists && (isMeaningfulFeedback(data.comment) || isMeaningfulFeedback(data.overall_comment))) {
          setFeedbackSubmitted(true);
        }
      })
      .catch(() => {}); // silent — non-critical
    return () => { cancelled = true; };
  }, [run_id, session]);

  // sparkle keyframes moved to inline <style> tag in JSX

  useEffect(() => {
    if (!run_id) return;
    let cancelled = false;

    async function load() {
      const { data: runData, error: runErr } = await supabase
        .from('runs')
        .select('id, company, url, created_at, status, pdf_url, brief_id, market, debug_events_url')
        .eq('id', run_id)
        .single();

      if (cancelled) return;
      if (runErr || !runData) { setError('Run not found.'); setLoading(false); return; }
      setRun(runData as Run);

      // Fire brief + chat history in parallel — chat_history no longer bundled with brief
      const briefPromise = runData.brief_id
        ? supabase
            .from('briefs')
            .select('pov_json, personas_json, hooks_json, value_pyramid, schema_version')
            .eq('id', runData.brief_id)
            .single()
        : Promise.resolve({ data: null });

      const chatPromise = workerFetch(`/chat/${run_id}/history?offset=0&limit=100`)
        .then(r => {
          if (!r.ok) throw new Error(`Chat history fetch failed: ${r.status}`);
          return r.json();
        })
        .catch((err) => {
          console.warn('[BriefChat] Failed to load chat history:', err.message);
          return { messages: [], total: 0 };
        });

      const [briefResult, chatData] = await Promise.all([briefPromise, chatPromise]);

      if (cancelled) return;
      if (briefResult.data) setBrief(briefResult.data as Brief);

      // Seed chat messages from persisted history (always set — clears stale state on navigation)
      const msgs = Array.isArray(chatData.messages) ? chatData.messages : [];
      setChatMessages(msgs);
      setChatTotal(chatData.total ?? 0);

      if (!cancelled) setLoading(false);
    }

    load();
    return () => { cancelled = true; };
  }, [run_id]);

  const loadEarlierMessages = async () => {
    if (!run_id || loadingEarlier) return;
    setLoadingEarlier(true);
    try {
      const scrollEl = chatScrollRef.current;
      const prevHeight = scrollEl?.scrollHeight || 0;

      const currentOffset = chatMessages.length;
      const res = await workerFetch(
        `/chat/${run_id}/history?offset=${currentOffset}&limit=50`
      );
      const { messages: earlier } = await res.json();
      if (earlier.length > 0) {
        setChatMessages(prev => [...earlier, ...prev]);
        // Restore scroll position after prepend
        requestAnimationFrame(() => {
          if (scrollEl) {
            scrollEl.scrollTop = scrollEl.scrollHeight - prevHeight;
          }
        });
      }
    } catch (err) {
      console.error('Failed to load earlier messages', err);
    } finally {
      setLoadingEarlier(false);
    }
  };

  const pov = brief?.pov_json;
  const personas = brief?.personas_json;
  const hooksData = brief?.hooks_json;

  // Flattened, deduped, tier-ordered contact list used by the outreach picker.
  const outreachContacts = useMemo(() => {
    const matrix = personas?.matrix;
    if (!matrix) return [] as any[];
    const hooksLookup = new Map<string, any>();
    if (Array.isArray(hooksData?.contacts)) {
      for (const hc of hooksData.contacts) {
        if (hc?.name) hooksLookup.set(hc.name.toLowerCase(), hc);
      }
    }
    const all: any[] = [];
    for (const fn of ['design', 'engineering', 'product']) {
      for (const tier of ['eb', 'champion', 'coach']) {
        const list = matrix?.[fn]?.[tier];
        if (Array.isArray(list)) {
          for (const c of list) {
            const h = c?.name ? hooksLookup.get(c.name.toLowerCase()) : null;
            all.push({ ...c, ...h, function: fn, tier });
          }
        }
      }
    }
    const seen = new Set<string>();
    const unique = all.filter(c => {
      const k = (c?.name || '').toLowerCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    const tierOrder: Record<string, number> = { eb: 0, champion: 1, coach: 2 };
    unique.sort((a, b) => (tierOrder[a.tier] ?? 9) - (tierOrder[b.tier] ?? 9));
    return unique;
  }, [personas, hooksData]);

  const toBase64 = (file: File): Promise<string> => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(',')[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const handleFileSelect = async (files: FileList | null) => {
    if (!files) return;
    const fileArr = Array.from(files);
    const errors: string[] = [];

    // Enforce limits
    const totalCount = pendingAttachments.length + fileArr.length;
    if (totalCount > 5) { errors.push('Max 5 attachments total.'); }

    const validFiles: ChatAttachment[] = [];
    for (const file of fileArr.slice(0, 5 - pendingAttachments.length)) {
      if (file.type === 'application/pdf' && file.size > 10 * 1024 * 1024) {
        errors.push(`${file.name}: PDF must be under 10MB.`);
        continue;
      }
      if (file.type.startsWith('image/') && file.size > 5 * 1024 * 1024) {
        errors.push(`${file.name}: Image must be under 5MB.`);
        continue;
      }
      if (!file.type.startsWith('image/') && file.type !== 'application/pdf') {
        errors.push(`${file.name}: Only PDF and image files are supported.`);
        continue;
      }
      try {
        const data = await toBase64(file);
        validFiles.push({
          type: file.type === 'application/pdf' ? 'pdf' : 'image',
          mimeType: file.type,
          filename: file.name,
          data,
          file,
        });
      } catch {
        errors.push(`${file.name}: Failed to read file.`);
      }
    }

    if (errors.length > 0) {
      setToastMessage(errors.join(' '));
      setTimeout(() => setToastMessage(null), 4000);
    }
    if (validFiles.length > 0) {
      setPendingAttachments(prev => [...prev, ...validFiles]);
    }
  };

  const removeAttachment = (index: number) => {
    setPendingAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const sendMessage = async (content: string) => {
    if ((!content.trim() && pendingAttachments.length === 0) || streaming) return;

    const currentAttachments = pendingAttachments.length > 0 ? [...pendingAttachments] : undefined;
    const currentReviewMode = reviewMode;
    const userMessage: ChatMessage = { role: 'user', content, attachments: currentAttachments, reviewMode: currentReviewMode || undefined };
    const newMessages = [...chatMessages, userMessage];
    setChatMessages(newMessages);
    setChatInput('');
    setPendingAttachments([]);
    setReviewMode(false);
    setChatError(null);
    setChatErrorCode(null);
    setStreaming(true);

    const assistantMessage: ChatMessage = { role: 'assistant', content: '', reviewMode: currentReviewMode || undefined };
    setChatMessages([...newMessages, assistantMessage]);

    // Build messages for API — convert attachments to content blocks for the current message
    const apiMessages = newMessages.map(m => {
      if (m.attachments && m.attachments.length > 0) {
        const content: any[] = [];
        for (const att of m.attachments) {
          if (att.type === 'pdf') {
            content.push({ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: att.data } });
          } else {
            content.push({ type: 'image', source: { type: 'base64', media_type: att.mimeType, data: att.data } });
          }
        }
        content.push({ type: 'text', text: m.content || '(attached files)' });
        return { role: m.role, content };
      }
      return { role: m.role, content: m.content };
    });

    try {
      const res = await workerFetch('/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          run_id,
          market: run?.market ?? null,
          messages: apiMessages,
          reviewMode: currentReviewMode || undefined,
          outreachMode: outreachMode || undefined,
          attachments: currentAttachments?.map(a => ({ type: a.type, mimeType: a.mimeType, filename: a.filename, data: a.data })),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setChatError(errData.error || `HTTP ${res.status}`);
        setChatErrorCode(errData.error_code || null);
        setChatMessages(prev => prev.slice(0, -1)); // remove placeholder
        return;
      }

      const reader = res.body!.getReader();
      const decoder = new TextDecoder();
      let assistantContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6).trim();
            if (data === '[DONE]') break;
            try {
              const parsed = JSON.parse(data);
              if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                assistantContent += parsed.delta.text;
                setChatMessages(prev => {
                  const updated = [...prev];
                  updated[updated.length - 1] = { role: 'assistant', content: assistantContent };
                  return updated;
                });
              }
            } catch { /* skip malformed chunks */ }
          }
        }
      }
      // Optimistically bump chat total — worker saves asynchronously
      setChatTotal(prev => prev + 2);
    } catch (err: any) {
      if (!chatError) {
        setChatError(err.message || 'Something went wrong. Please try again.');
        setChatErrorCode(null);
      }
      setChatMessages(prev => prev.slice(0, -1)); // remove placeholder
    } finally {
      setStreaming(false);
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const openOutreachPicker = () => {
    setChatOpen(true);
    setOutreachMode(true);
    setOutreachPickerOpen(true);
  };

  const selectOutreachContact = (contact: any) => {
    const companyName = pov?.company_name || run?.company || '';
    const name = contact?.name || 'this contact';
    const title = contact?.title || '';
    const bullets: string[] = [];
    if (Array.isArray(contact?.briefing_bullets)) {
      for (const b of contact.briefing_bullets) {
        if (typeof b === 'string' && b.trim()) bullets.push(b.trim());
      }
    }
    if (bullets.length === 0 && typeof contact?.outreach_context === 'string' && contact.outreach_context.trim()) {
      bullets.push(contact.outreach_context.trim());
    }
    if (contact?.recommended_angle && bullets.length < 5) {
      bullets.push(String(contact.recommended_angle).trim());
    }
    const hookList = bullets.slice(0, 5).map(b => `- ${b}`).join('\n');
    const titleClause = title ? `, ${title}` : '';
    const prompt = [
      `Write a cold email to ${name}${titleClause} at ${companyName}.`,
      '',
      'Their research hooks:',
      hookList || '- (no specific hooks found — use the brief context)',
      '',
      'Use the OPPS framework. Under 75 words. Subject line: First name + hook. No feature lists.',
    ].join('\n');
    setOutreachPickerOpen(false);
    sendMessage(prompt);
  };

  const mainStyle: React.CSSProperties = {
    paddingBottom: 64,
  };

  // Button style helper
  const btnStyle = (variant: 'primary' | 'secondary' | 'ghost' = 'secondary'): React.CSSProperties => ({
    display: 'inline-flex', alignItems: 'center', gap: 6,
    padding: '6px 14px', fontSize: 13, fontWeight: 500, borderRadius: 6,
    cursor: 'pointer', fontFamily: FONTS.sans, textDecoration: 'none',
    transition: 'all 120ms',
    ...(variant === 'primary' ? { background: COLORS.purple, color: '#fff', border: 'none' } :
      variant === 'ghost' ? { background: 'transparent', color: COLORS.tertiary, border: `1px solid ${COLORS.border}` } :
      { background: 'transparent', color: COLORS.secondary, border: `1px solid ${COLORS.border}` }),
  });

  if (loading) {
    return (
      <Layout bgColor={COLORS.bg}>
          <div style={{ padding: '32px 0' }}>
            <TableSkeleton rows={8} cols={1} />
          </div>
      </Layout>
    );
  }

  if (error || !run) {
    return (
      <Layout bgColor={COLORS.bg}>
          <div style={{ padding: '32px 0', color: COLORS.secondary, fontSize: 13, fontFamily: FONTS.sans }}>
            {error || 'Run not found.'}
            <button onClick={() => navigate('/my-briefs')} style={{
              marginLeft: 12, background: 'none', border: 'none', color: COLORS.purple,
              cursor: 'pointer', fontSize: 13, fontFamily: FONTS.sans,
            }}>
              Back to My Briefs
            </button>
          </div>
      </Layout>
    );
  }

  return (
    <Layout bgColor={COLORS.bg}>
      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateX(-50%) translateY(8px); }
          to { opacity: 1; transform: translateX(-50%) translateY(0); }
        }
        @keyframes sparkle-spin {
          0%   { transform: rotate(0deg) scale(1);    opacity: 1; }
          25%  { transform: rotate(15deg) scale(1.15); opacity: 0.8; }
          50%  { transform: rotate(0deg) scale(0.95);  opacity: 1; }
          75%  { transform: rotate(-10deg) scale(1.1); opacity: 0.85; }
          100% { transform: rotate(0deg) scale(1);    opacity: 1; }
        }
        @keyframes sparkle-dot {
          0%, 100% { opacity: 0.3; transform: scale(0.8); }
          50%       { opacity: 1;   transform: scale(1.2); }
        }
        .sparkle-main { animation: sparkle-spin 2.2s ease-in-out infinite; transform-origin: center; }
        .sparkle-dot1 { animation: sparkle-dot 1.4s ease-in-out infinite; }
        .sparkle-dot2 { animation: sparkle-dot 1.4s ease-in-out infinite 0.5s; }
        .sparkle-dot3 { animation: sparkle-dot 1.4s ease-in-out infinite 0.9s; }
      `}</style>
      <div style={{
        paddingRight: chatOpen ? chatWidth + 20 : 0,
        transition: 'padding-right 200ms ease',
        minHeight: '100vh',
      }}>
      <div style={mainStyle}>
        {/* ============ HEADER ============ */}
        <div style={{
          background: 'var(--brief-card)',
          borderBottom: `1px solid ${COLORS.border}`,
          margin: isMobile ? '-16px -16px 16px' : '-32px -40px 24px',
        }}>
          <div style={{ padding: isMobile ? '16px 16px 14px' : '32px 40px 20px' }}>
            {/* Back link */}
            <button onClick={() => navigate('/my-briefs')} style={{
              display: 'inline-flex', alignItems: 'center', gap: 6,
              background: 'none', border: 'none', color: COLORS.secondary,
              cursor: 'pointer', fontSize: 13, padding: 0, marginBottom: 20,
              fontFamily: FONTS.sans,
            }}>
              <ArrowLeft size={14} /> My Briefs
            </button>

            {/* Part 1 — Company name + badges */}
            <h1 style={{
              fontFamily: FONTS.sans, fontSize: 20, fontWeight: 500,
              margin: 0, color: COLORS.heading,
            }}>
              {pov?.company_name || run.company}
            </h1>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4, marginBottom: 16 }}>
              {(userProfile?.role === 'manager' || userProfile?.role === 'admin') && (
                <IcpBadge score={pov?.icp_fit?.score} size="small" market={run?.market} />
              )}
              <AgeBadge createdAt={run.created_at} market={run?.market} />
            </div>

            {/* Part 2 — Button row */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
              {/* On mobile: PDF + overflow only. On desktop: all buttons. */}
              {!isMobile && (
                <>
                  <button className={`btn-pulse${chatOpen ? ' active' : ''}`} onClick={() => setChatOpen(prev => !prev)} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '6px 13px',
                    borderRadius: 'var(--border-radius-md, 8px)',
                    border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                    fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                    background: chatOpen ? '#f3f0ff' : 'var(--color-background-secondary, #f5f5f0)',
                    color: chatOpen ? '#7c3aed' : COLORS.secondary,
                    ...(chatOpen ? { borderColor: '#7c3aed' } : {}),
                  }}>
                    <svg width="14" height="14" viewBox="0 0 20 20" fill="none" style={{ display: 'block', flexShrink: 0 }}>
                      <path className="sparkle-main" d="M10 2.5 L11.3 7.2 L16.5 8.5 L11.3 9.8 L10 14.5 L8.7 9.8 L3.5 8.5 L8.7 7.2 Z" fill={chatOpen ? '#7c3aed' : '#7F77DD'}/>
                      <circle className="sparkle-dot1" cx="16" cy="3" r="1.5" fill="#AFA9EC"/>
                      <circle className="sparkle-dot2" cx="4" cy="15.5" r="1" fill="#CECBF6"/>
                      <circle className="sparkle-dot3" cx="17.5" cy="12" r="1" fill="#AFA9EC"/>
                    </svg>
                    Chat
                  </button>
                  <button onClick={() => {
                    setChatOpen(true);
                    reviewFileInputRef.current?.click();
                  }} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '6px 13px',
                    borderRadius: 'var(--border-radius-md, 8px)',
                    border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                    fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                    background: 'transparent', color: COLORS.secondary,
                  }}>
                    <ClipboardList size={14} /> Review PSP
                  </button>
                  {userProfile?.role === 'admin' && (
                    <button onClick={openOutreachPicker} style={{
                      display: 'flex', alignItems: 'center', gap: 6, padding: '6px 13px',
                      borderRadius: 'var(--border-radius-md, 8px)',
                      border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                      fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                      background: 'transparent', color: COLORS.secondary,
                    }}>
                      <Mail size={14} /> Write Outreach
                    </button>
                  )}
                  <button onClick={() => {
                    setToastMessage('Coming soon — Generate PSP will be available once we\'ve reviewed example plans.');
                    setTimeout(() => setToastMessage(null), 4000);
                  }} style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '6px 13px',
                    borderRadius: 'var(--border-radius-md, 8px)',
                    border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                    fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                    background: 'transparent', color: COLORS.secondary,
                  }}>
                    <FileText size={14} /> Generate PSP
                  </button>
                  <div style={{ width: 0.5, height: 18, background: 'var(--color-border-tertiary, #e7e5e4)' }} />
                  {session && (
                    <button onClick={() => setRateModalOpen(true)} style={{
                      display: 'flex', alignItems: 'center', gap: 8, padding: '6px 13px',
                      borderRadius: 'var(--border-radius-md, 8px)',
                      border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                      fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                      background: 'transparent', color: COLORS.secondary,
                    }}>
                      <span style={{ fontSize: 14 }}>{feedbackSubmitted ? '\u2605' : '\u2606'}</span> Rate
                      <span style={{
                        fontSize: 10, fontWeight: 700, letterSpacing: '0.05em',
                        padding: '2px 7px', borderRadius: 10,
                        background: feedbackSubmitted ? 'rgba(34,197,94,0.08)' : '#f0eeeb',
                        color: feedbackSubmitted ? '#16a34a' : '#999',
                        border: feedbackSubmitted ? '1px solid rgba(34,197,94,0.2)' : '1px solid #e5e2de',
                      }}>
                        {feedbackSubmitted ? 'RATED \u2713' : 'NOT RATED'}
                      </span>
                    </button>
                  )}
                </>
              )}
              {/* PDF button — always visible */}
              {isMobile && run.pdf_url && (
                <button onClick={handleDownloadPdf} disabled={pdfLoading} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '6px 13px',
                  borderRadius: 'var(--border-radius-md, 8px)',
                  border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                  fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                  background: 'transparent', color: COLORS.secondary,
                }}>
                  <FileText size={14} /> {pdfLoading ? 'Loading...' : 'PDF'}
                </button>
              )}
              {/* Mobile overflow button → bottom sheet */}
              {isMobile && (
                <button onClick={() => setMobileActionsOpen(true)} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px',
                  borderRadius: 'var(--border-radius-md, 8px)',
                  border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                  fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                  background: 'transparent', color: COLORS.secondary,
                }}>
                  <MoreHorizontal size={16} />
                </button>
              )}
              <input
                ref={reviewFileInputRef}
                type="file"
                accept="application/pdf,image/*"
                multiple
                style={{ display: 'none' }}
                onChange={async (e) => {
                  if (e.target.files && e.target.files.length > 0) {
                    await handleFileSelect(e.target.files);
                    setChatInput('Please review this PSP against the brief.');
                    setReviewMode(true);
                  }
                  e.target.value = '';
                }}
              />

              {/* Overflow menu */}
              <div ref={overflowRef} style={{ position: 'relative' }}>
                <button onClick={() => setOverflowOpen(o => !o)} style={{
                  display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px',
                  borderRadius: 'var(--border-radius-md, 8px)',
                  border: '0.5px solid var(--color-border-secondary, #d6d3d1)',
                  fontSize: 13, cursor: 'pointer', fontFamily: FONTS.sans,
                  background: 'transparent', color: COLORS.secondary, minWidth: 0,
                }}>
                  {'\u22EF'}
                </button>
                {overflowOpen && (
                  <div style={{
                    position: 'absolute', right: 0, top: '100%', marginTop: 4,
                    background: 'var(--brief-card)', border: `1px solid ${COLORS.border}`,
                    borderRadius: 8, boxShadow: '0 4px 12px rgba(0,0,0,0.08)',
                    minWidth: 180, zIndex: 50, overflow: 'hidden',
                  }}>
                    {/* Sharing removed 2026-08-24. The button minted a
                        `shared_briefs` row whose token GET /share-brief/:token
                        redeemed with no login check, and those tokens were
                        millisecond timestamps. The endpoint now returns 410, so
                        leaving the button here would only produce links that do
                        not work. A colleague who needs this brief gets it the
                        same way they get any other: they sign in to the portal. */}
                    {/* Download PDF */}
                    {run.pdf_url && (
                      <button onClick={() => { handleDownloadPdf(); setOverflowOpen(false); }} disabled={pdfLoading}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                          padding: '10px 14px', fontSize: 13, color: COLORS.secondary,
                          background: 'none', border: 'none', cursor: 'pointer',
                          fontFamily: FONTS.sans, borderBottom: `1px solid ${COLORS.borderLight}`,
                          textAlign: 'left',
                        }}>
                        <FileText size={14} /> {pdfLoading ? 'Loading...' : (run.market && run.market !== 'en' && run.market !== 'auto' && LANGUAGE_FLAGS[run.market]
                          ? `${LANGUAGE_FLAGS[run.market]} Download PDF` : 'Download PDF')}
                      </button>
                    )}
                    {run.market && run.market !== 'en' && run.market !== 'auto' && !englishSubmitted && (
                      <button onClick={() => { handleRunInEnglish(); setOverflowOpen(false); }} disabled={runningEnglish}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                          padding: '10px 14px', fontSize: 13, color: COLORS.secondary,
                          background: 'none', border: 'none', cursor: 'pointer',
                          fontFamily: FONTS.sans, borderBottom: `1px solid ${COLORS.borderLight}`,
                          textAlign: 'left',
                        }}>
                        {'\u{1F1EC}\u{1F1E7}'} {runningEnglish ? 'Submitting\u2026' : 'Run in English'}
                      </button>
                    )}
                    {englishSubmitted && (
                      <div style={{
                        display: 'flex', alignItems: 'center', gap: 8,
                        padding: '10px 14px', fontSize: 13, color: '#065f46',
                        fontFamily: FONTS.sans, borderBottom: `1px solid ${COLORS.borderLight}`,
                      }}>
                        {'\u{1F1EC}\u{1F1E7}'} English run submitted
                      </div>
                    )}
                    {userProfile?.role === 'admin' && run.debug_events_url && (
                      <a href={`/AccountResearcherPortal/debug/${run.id}`}
                        onClick={() => setOverflowOpen(false)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8,
                          padding: '10px 14px', fontSize: 13, color: COLORS.secondary,
                          textDecoration: 'none', fontFamily: FONTS.sans,
                          borderBottom: `1px solid ${COLORS.borderLight}`,
                        }}>
                        <Activity size={14} /> Debug
                      </a>
                    )}
                    {userProfile?.role === 'admin' && run.status === 'complete' && (
                      <button onClick={() => { handleRegeneratePdf(); setOverflowOpen(false); }}
                        disabled={rerendering || rerenderDone}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                          padding: '10px 14px', fontSize: 13,
                          color: rerenderDone ? '#065f46' : COLORS.secondary,
                          background: 'none', border: 'none', cursor: 'pointer',
                          fontFamily: FONTS.sans, borderBottom: `1px solid ${COLORS.borderLight}`,
                          textAlign: 'left', opacity: rerendering ? 0.6 : 1,
                        }}>
                        <RefreshCw size={14} style={rerendering ? { animation: 'spin 1s linear infinite' } : undefined} />
                        {rerendering ? 'Re-rendering\u2026' : rerenderDone ? 'Dispatched!' : 'Re-render PDF'}
                      </button>
                    )}
                    {userProfile?.role === 'admin' && (
                      <>
                        {!deleteConfirm ? (
                          <button onClick={() => { setDeleteConfirm(true); setOverflowOpen(false); }}
                            style={{
                              display: 'flex', alignItems: 'center', gap: 8, width: '100%',
                              padding: '10px 14px', fontSize: 13, color: '#dc2626',
                              background: 'none', border: 'none', cursor: 'pointer',
                              fontFamily: FONTS.sans, textAlign: 'left',
                            }}>
                            <Trash2 size={14} /> Delete
                          </button>
                        ) : (
                          <div style={{ padding: '10px 14px' }}>
                            <div style={{ fontSize: 12, color: '#854d0e', fontFamily: FONTS.sans, marginBottom: 8 }}>Delete permanently?</div>
                            <div style={{ display: 'flex', gap: 6 }}>
                              <button onClick={handleDelete} disabled={deleting} style={{
                                background: '#dc2626', border: 'none', color: '#fff',
                                padding: '4px 12px', fontSize: 12, borderRadius: 4, cursor: 'pointer',
                                fontWeight: 500, opacity: deleting ? 0.6 : 1, fontFamily: FONTS.sans,
                              }}>{deleting ? 'Deleting...' : 'Yes, delete'}</button>
                              <button onClick={() => setDeleteConfirm(false)} style={{
                                background: 'transparent', border: `1px solid ${COLORS.border}`,
                                color: COLORS.secondary, padding: '4px 10px',
                                fontSize: 12, borderRadius: 4, cursor: 'pointer', fontFamily: FONTS.sans,
                              }}>Cancel</button>
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Part 3 — Stat cards */}
            {pov && <MetricsBar pov={pov} hooksData={hooksData} personas={personas} isMobile={isMobile} />}
          </div>
        </div>

        {/* Research Gaps warning — separate card below header */}
        {pov?.research_gaps && (
          <details style={{
            background: 'var(--badge-yellow-bg)', border: '1px solid var(--badge-yellow-text)',
            borderRadius: 6, marginTop: 10, marginBottom: 16, cursor: 'pointer',
          }}>
            <summary style={{
              padding: '10px 14px', fontSize: 13, color: 'var(--badge-yellow-text)',
              fontWeight: 500, listStyle: 'none', display: 'flex',
              alignItems: 'center', gap: 8, userSelect: 'none',
              fontFamily: FONTS.sans,
            }}>
              <span>{'\u26A0'}</span>
              <span>{getLabels(run?.market).research_gaps_banner}</span>
              <span style={{ marginLeft: 'auto', fontSize: 11, color: COLORS.faint }}>{getLabels(run?.market).research_gaps_expand}</span>
            </summary>
            <div style={{ padding: '0 14px 12px', fontSize: 13, color: COLORS.secondary, lineHeight: 1.6, fontFamily: FONTS.sans }}>
              {Array.isArray(pov.research_gaps) ? (
                <ul style={{ paddingLeft: 20, margin: 0 }}>
                  {pov.research_gaps.map((gap: string, i: number) => <li key={i} style={{ marginBottom: 4 }}>{gap}</li>)}
                </ul>
              ) : (
                <p style={{ margin: 0 }}>{pov.research_gaps}</p>
              )}
            </div>
          </details>
        )}

        {/* Run history */}
        <RunHistory currentRunId={run_id || ''} company={run.company} />

        {/* Old schema warning */}
        {brief && !brief.schema_version && (
          <div style={{
            background: 'var(--badge-yellow-bg)', border: '1px solid var(--badge-yellow-text)',
            borderRadius: 6, padding: '10px 14px', marginBottom: 20,
            fontSize: 13, color: 'var(--badge-yellow-text)', fontFamily: FONTS.sans,
          }}>
            {getLabels(run?.market).old_schema_warning}
            {run.pdf_url && (
              <button onClick={handleDownloadPdf} disabled={pdfLoading} style={{ background: 'none', border: 'none', padding: 0, color: COLORS.purple, marginLeft: 8, cursor: 'pointer', fontSize: 'inherit', fontFamily: 'inherit' }}>
                {pdfLoading ? 'Loading...' : getLabels(run?.market).download_full_pdf} <ExternalLink size={11} style={{ display: 'inline', verticalAlign: 'middle' }} />
              </button>
            )}
          </div>
        )}

        {/* No brief data fallback */}
        {!pov && (
          <div style={{
            background: 'var(--brief-card)', border: `1px solid ${COLORS.border}`,
            borderRadius: 8, padding: 24, textAlign: 'center',
          }}>
            <div style={{ fontSize: 14, fontWeight: 500, color: COLORS.secondary, marginBottom: 8, fontFamily: FONTS.sans }}>
              Brief data not yet available
            </div>
            <div style={{ fontSize: 13, color: COLORS.tertiary, marginBottom: 16, fontFamily: FONTS.sans }}>
              The structured brief will appear here once the pipeline completes.
            </div>
            {run.pdf_url && (
              <button onClick={handleDownloadPdf} disabled={pdfLoading} style={btnStyle('primary')}>
                <FileText size={14} /> {pdfLoading ? 'Loading...' : 'Download PDF'}
              </button>
            )}
          </div>
        )}

        {/* ============ Claim audit ============ */}
        {/* Above the brief, not below it and not behind an icon. The claim is in
            the prose the AE is about to read, and by the time they have read it
            the warning has arrived too late. */}
        <ClaimAuditBanner findings={claimAuditFindings} />

        {/* ============ Brief content sections ============ */}
        {pov && (
          <BriefContent
            pov={pov} personas={personas} hooksData={hooksData}
            valuePyramid={brief?.value_pyramid || pov?.value_pyramid}
            userRole={userProfile?.role}
            market={run?.market}
          />
        )}
      </div>
      </div>

      {/* ============ Rate modal ============ */}
      {rateModalOpen && (() => {
        const ratedCount = Object.values(sectionFeedback).filter(f => f.score !== 0).length;
        const ups = Object.values(sectionFeedback).filter(f => f.score === 1).length;
        const downs = Object.values(sectionFeedback).filter(f => f.score === -1).length;
        const netScore = ups - downs;
        return (
          <>
            {/* Overlay */}
            <div
              onClick={() => setRateModalOpen(false)}
              style={{
                position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)',
                backdropFilter: 'blur(4px)', zIndex: 200,
              }}
            />
            {/* Modal */}
            <div style={{
              position: 'fixed', top: '50%', left: '50%',
              transform: 'translate(-50%, -50%)',
              width: 480, maxHeight: '85vh',
              background: 'var(--brief-card)', border: '1px solid var(--brief-border)',
              borderRadius: 12, zIndex: 201,
              display: 'flex', flexDirection: 'column',
              fontFamily: FONTS.sans, color: 'var(--brief-heading)',
              boxShadow: '0 24px 48px rgba(0,0,0,0.5)',
            }}>
              {/* Header */}
              <div style={{
                padding: '18px 20px 14px', borderBottom: '1px solid var(--brief-border)',
                display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start',
                flexShrink: 0,
              }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 16, marginBottom: 4 }}>{getLabels(run?.market).rate_this_brief}</div>
                  <div style={{ fontSize: 12, color: 'var(--brief-tertiary)' }}>
                    {pov?.company_name || run?.company}
                    {run?.created_at && <> &middot; {new Date(run.created_at).toLocaleDateString()}</>}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {/* Live score badge */}
                  {ratedCount > 0 && (
                    <span style={{
                      fontSize: 13, fontWeight: 600, padding: '3px 10px',
                      borderRadius: 12,
                      background: netScore > 0 ? 'rgba(34,197,94,0.12)' : netScore < 0 ? 'rgba(239,68,68,0.12)' : 'rgba(136,136,136,0.12)',
                      color: netScore > 0 ? '#22c55e' : netScore < 0 ? '#ef4444' : 'var(--brief-tertiary)',
                    }}>
                      {netScore > 0 ? '+' : ''}{netScore} &middot; {ratedCount} rated
                    </span>
                  )}
                  <button onClick={() => setRateModalOpen(false)} style={{
                    background: 'none', border: 'none', cursor: 'pointer', color: 'var(--brief-tertiary)', padding: 4,
                  }}>
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Scrollable section list */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '8px 20px' }}>
                {feedbackSubmitted ? (
                  <div style={{
                    display: 'flex', flexDirection: 'column', alignItems: 'center',
                    justifyContent: 'center', padding: '48px 0', gap: 12,
                  }}>
                    <Check size={32} style={{ color: '#22c55e' }} />
                    <div style={{ fontSize: 16, fontWeight: 500, color: 'var(--brief-heading)' }}>{getLabels(run?.market).feedback_thanks}</div>
                    <div style={{ fontSize: 13, color: 'var(--brief-tertiary)' }}>{getLabels(run?.market).feedback_helps}</div>
                  </div>
                ) : (
                  <>
                    {/* Overall thoughts — top of body */}
                    <div style={{ padding: '12px 0 8px' }}>
                      <div style={{
                        fontSize: 11, fontWeight: 600, letterSpacing: '0.06em',
                        textTransform: 'uppercase', color: 'var(--brief-faint)', marginBottom: 8,
                      }}>
                        Overall thoughts
                      </div>
                      <textarea
                        value={overallComment}
                        onChange={e => setOverallComment(e.target.value)}
                        placeholder="How accurate was this brief overall? Anything specific that was off? (optional)"
                        style={{
                          width: '100%', minHeight: 64, padding: '8px 10px',
                          fontSize: 13, fontFamily: FONTS.sans,
                          background: 'var(--brief-input-bg)', border: '1px solid var(--brief-input-border)',
                          borderRadius: 6, color: 'var(--brief-body)', resize: 'vertical',
                          outline: 'none',
                        }}
                        onFocus={e => { e.currentTarget.style.borderColor = '#5e6ad2'; }}
                        onBlur={e => { e.currentTarget.style.borderColor = ''; }}
                      />
                      {userProfile?.feedback_gate_enabled && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                          <div style={{ fontSize: 11, color: 'var(--brief-faint)' }}>
                            Add a comment to submit feedback (min. 20 characters)
                          </div>
                          <div style={{
                            fontSize: 11, fontVariantNumeric: 'tabular-nums',
                            color: overallComment.trim().length >= 20 ? '#22c55e' : 'var(--brief-faint)',
                          }}>
                            {overallComment.trim().length}/20
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Divider + section header */}
                    <div style={{ height: 1, background: 'var(--brief-border)', margin: '4px 0' }} />
                    <div style={{
                      fontSize: 11, fontWeight: 600, letterSpacing: '0.06em',
                      textTransform: 'uppercase', color: 'var(--brief-faint)', padding: '12px 0 4px',
                    }}>
                      Rate each section
                    </div>

                    {FEEDBACK_SECTIONS.filter(s => s.id !== 'icp_fit' || userProfile?.role === 'manager' || userProfile?.role === 'admin').map(section => {
                      const fb = sectionFeedback[section.id];
                      const score = fb?.score ?? 0;
                      const comment = fb?.comment ?? '';
                      const labelKey = `fb_${section.id}` as LabelKey;
                      const localisedLabel = getLabels(run?.market)[labelKey] || section.label;
                      return (
                        <div key={section.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--brief-border)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                            <span style={{ fontSize: 16, width: 24, textAlign: 'center', color: 'var(--brief-faint)' }}>{section.icon}</span>
                            <span style={{ flex: 1, fontSize: 14, color: 'var(--brief-heading)' }}>{localisedLabel}</span>
                            {/* Thumbs up */}
                            <button
                              onClick={() => handleSectionFeedback(section.id, score === 1 ? 0 : 1, score === 1 ? '' : comment, false)}
                              style={{
                                background: score === 1 ? 'rgba(34,197,94,0.12)' : 'transparent',
                                border: score === 1 ? '1px solid rgba(34,197,94,0.3)' : '1px solid var(--brief-input-border)',
                                borderRadius: 6, cursor: 'pointer', padding: '5px 10px',
                                fontSize: 15, color: score === 1 ? '#22c55e' : 'var(--brief-faint)',
                                transition: 'all 0.15s',
                              }}
                            >
                              {'\uD83D\uDC4D'}
                            </button>
                            {/* Thumbs down */}
                            <button
                              onClick={() => handleSectionFeedback(section.id, score === -1 ? 0 : -1, '', false)}
                              style={{
                                background: score === -1 ? 'rgba(239,68,68,0.12)' : 'transparent',
                                border: score === -1 ? '1px solid rgba(239,68,68,0.3)' : '1px solid var(--brief-input-border)',
                                borderRadius: 6, cursor: 'pointer', padding: '5px 10px',
                                fontSize: 15, color: score === -1 ? '#ef4444' : 'var(--brief-faint)',
                                transition: 'all 0.15s',
                              }}
                            >
                              {'\uD83D\uDC4E'}
                            </button>
                          </div>
                          {/* Comment field when thumbs down */}
                          {score === -1 && (
                            <div style={{ marginTop: 8, marginLeft: 34 }}>
                              <textarea
                                value={comment}
                                onChange={e => handleSectionFeedback(section.id, score, e.target.value, false)}
                                placeholder="What was wrong with this section?"
                                style={{
                                  width: '100%', minHeight: 48, padding: '8px 10px',
                                  fontSize: 12, fontFamily: FONTS.sans,
                                  background: 'var(--brief-input-bg)', border: '1px solid var(--brief-input-border)',
                                  borderRadius: 6, color: 'var(--brief-body)', resize: 'vertical',
                                  outline: 'none',
                                }}
                                onFocus={e => { e.currentTarget.style.borderColor = '#5e6ad2'; }}
                                onBlur={e => { e.currentTarget.style.borderColor = ''; }}
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </>
                )}
              </div>

              {/* Footer */}
              {!feedbackSubmitted && (() => {
                const gateActive = !!userProfile?.feedback_gate_enabled;
                const hasAnyComment = Object.values(sectionFeedback).some(f => f.comment && f.comment.trim().length > 0);
                const meetsMeaningful = isMeaningfulFeedback(overallComment) || (hasAnyComment && Object.values(sectionFeedback).some(f => isMeaningfulFeedback(f.comment)));
                // Submit always enabled when no gate (zero sections rated is a valid "read" signal).
                const canSubmit = (!gateActive || meetsMeaningful) && !feedbackSubmitting;
                return (
                  <div style={{
                    padding: '14px 20px', borderTop: '1px solid var(--brief-border)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    flexShrink: 0,
                  }}>
                    <span style={{ fontSize: 12, color: 'var(--brief-faint)' }}>
                      {ratedCount} of {FEEDBACK_SECTIONS.filter(s => s.id !== 'icp_fit' || userProfile?.role === 'manager' || userProfile?.role === 'admin').length} sections rated
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => setRateModalOpen(false)} style={{
                        background: 'transparent', border: '1px solid var(--brief-input-border)',
                        borderRadius: 6, padding: '7px 16px', fontSize: 13,
                        color: 'var(--brief-tertiary)', cursor: 'pointer', fontFamily: FONTS.sans,
                      }}>
                        Cancel
                      </button>
                      <button
                        onClick={handleModalSubmit}
                        disabled={!canSubmit}
                        style={{
                          background: canSubmit ? '#5e6ad2' : 'var(--brief-input-border)',
                          border: 'none', borderRadius: 6, padding: '7px 20px',
                          fontSize: 13, fontWeight: 500,
                          color: canSubmit ? '#fff' : 'var(--brief-faint)',
                          cursor: canSubmit ? 'pointer' : 'default',
                          fontFamily: FONTS.sans,
                        }}
                      >
                        {feedbackSubmitting ? 'Sending...' : 'Submit'}
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>
          </>
        );
      })()}

      {/* ============ Mobile actions bottom sheet ============ */}
      {mobileActionsOpen && (
        <div style={{
          position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)',
          zIndex: 200, display: 'flex', alignItems: 'flex-end', justifyContent: 'center',
        }} onClick={() => setMobileActionsOpen(false)}>
          <div onClick={e => e.stopPropagation()} style={{
            background: 'var(--brief-card)', borderRadius: '16px 16px 0 0', width: '100%',
            maxWidth: 480, padding: '12px 0 calc(12px + max(env(safe-area-inset-bottom), 8px))',
          }}>
            {[
              { label: 'Chat', icon: <svg width="16" height="16" viewBox="0 0 20 20" fill="none"><path d="M10 2.5 L11.3 7.2 L16.5 8.5 L11.3 9.8 L10 14.5 L8.7 9.8 L3.5 8.5 L8.7 7.2 Z" fill="#7F77DD"/></svg>, action: () => { setMobileActionsOpen(false); setChatOpen(true); } },
              { label: 'Review PSP', icon: <ClipboardList size={16} />, action: () => { setMobileActionsOpen(false); setChatOpen(true); reviewFileInputRef.current?.click(); } },
              ...(userProfile?.role === 'admin' ? [{ label: 'Write Outreach', icon: <Mail size={16} />, action: () => {
                setMobileActionsOpen(false);
                openOutreachPicker();
              } }] : []),
              { label: 'Generate PSP', icon: <FileText size={16} />, action: () => { setMobileActionsOpen(false); setToastMessage('Coming soon — Generate PSP will be available once we\'ve reviewed example plans.'); setTimeout(() => setToastMessage(null), 4000); } },
              ...(session ? [{ label: feedbackSubmitted ? 'Rated!' : 'Rate', icon: <span style={{ fontSize: 16 }}>{feedbackSubmitted ? '\u2605' : '\u2606'}</span>, action: () => { setMobileActionsOpen(false); setRateModalOpen(true); } }] : []),
            ].map((item, i) => (
              <button key={i} onClick={item.action} style={{
                display: 'flex', alignItems: 'center', gap: 12, width: '100%',
                padding: '14px 20px', fontSize: 14, color: COLORS.body,
                background: 'none', border: 'none', borderBottom: `1px solid ${COLORS.borderLight}`,
                cursor: 'pointer', fontFamily: FONTS.sans, textAlign: 'left',
              }}>
                {item.icon} {item.label}
              </button>
            ))}
            <button onClick={() => setMobileActionsOpen(false)} style={{
              width: '100%', padding: '14px 20px', fontSize: 14, fontWeight: 500,
              color: COLORS.tertiary, background: 'none', border: 'none', cursor: 'pointer',
              fontFamily: FONTS.sans,
            }}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ============ Chat panel ============ */}
      {chatOpen && (
        <div style={{
          position: 'fixed',
          ...(isMobile ? { inset: 0 } : { right: 0, top: 0, bottom: 0, width: chatWidth }),
          background: 'var(--brief-card)', borderLeft: isMobile ? 'none' : `1px solid ${COLORS.border}`,
          display: 'flex', flexDirection: 'column', zIndex: 100,
          animation: 'slideIn 150ms ease-out',
          fontFamily: FONTS.sans,
        }}>
          {/* Resize drag handle — desktop only */}
          {!isMobile && (
            <div
              onMouseDown={handleChatResizeStart}
              style={{
                position: 'absolute', left: 0, top: 0, bottom: 0, width: 6,
                cursor: 'col-resize', zIndex: 10,
              }}
            />
          )}
          {/* Header */}
          <div style={{
            padding: '14px 18px', borderBottom: `1px solid ${COLORS.border}`,
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            flexShrink: 0,
          }}>
            <div>
              <div style={{ fontWeight: 500, fontSize: 13, color: COLORS.body, display: 'flex', alignItems: 'center', gap: 8 }}>
                Chat
                {outreachMode && (
                  <span style={{
                    background: 'var(--badge-yellow-bg)', color: 'var(--badge-yellow-text)',
                    fontSize: 10, fontWeight: 600, borderRadius: 4, padding: '2px 7px',
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                  }}>
                    Outreach mode
                    <button onClick={() => { setOutreachMode(false); setOutreachPickerOpen(false); }} style={{
                      background: 'none', border: 'none', color: 'var(--badge-yellow-text)',
                      cursor: 'pointer', padding: 0, fontSize: 10, fontWeight: 400,
                      textDecoration: 'underline', fontFamily: FONTS.sans,
                    }}>Exit</button>
                  </span>
                )}
              </div>
              <div style={{ fontSize: 12, color: COLORS.tertiary, marginTop: 1 }}>
                {pov?.company_name || run.company}
              </div>
            </div>
            <button onClick={() => setChatOpen(false)} style={{
              background: 'none', border: 'none', color: COLORS.faint,
              cursor: 'pointer', padding: 4, borderRadius: 4,
            }}>
              <X size={16} />
            </button>
          </div>

          {/* Messages */}
          <div ref={chatScrollRef} style={{ flex: 1, overflowY: 'auto', padding: '16px 18px' }}>
            {chatMessages.length === 0 ? (
              <div>
                <p style={{ fontSize: 12, color: COLORS.tertiary, marginBottom: 12 }}>
                  Ask anything about this brief
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {getSuggestedPrompts(run?.market ?? null).map((prompt, i) => (
                    <button key={i} onClick={() => sendMessage(prompt)} style={{
                      textAlign: 'left', background: 'var(--brief-bg)',
                      border: `1px solid ${COLORS.border}`, borderRadius: 6,
                      padding: '8px 12px', fontSize: 13, color: COLORS.secondary,
                      cursor: 'pointer',
                    }}>
                      {prompt}
                    </button>
                  ))}
                </div>
                <p style={{ fontSize: 11, color: COLORS.faint, marginTop: 16, lineHeight: 1.5 }}>
                  Answers are based on this brief only — verify critical facts before your meeting.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {chatTotal > chatMessages.length && (
                  <button
                    onClick={loadEarlierMessages}
                    disabled={loadingEarlier}
                    style={{
                      display: 'block', width: '100%', padding: '8px',
                      fontSize: 13, color: COLORS.tertiary,
                      background: 'transparent',
                      border: `0.5px solid ${COLORS.border}`,
                      borderRadius: 6, cursor: 'pointer', marginBottom: 4,
                      fontFamily: FONTS.sans,
                    }}
                  >
                    {loadingEarlier ? 'Loading...' : `Load earlier messages (${chatTotal - chatMessages.length} more)`}
                  </button>
                )}
                {chatMessages.map((msg, i) => (
                  <div key={i}>
                    <div style={{
                      display: 'flex',
                      flexDirection: msg.role === 'user' ? 'row-reverse' : 'row',
                      gap: 8,
                    }}>
                      <div style={{
                        maxWidth: '85%', padding: '8px 12px',
                        borderRadius: msg.role === 'user' ? '12px 12px 4px 12px' : '12px 12px 12px 4px',
                        background: msg.role === 'user' ? COLORS.purple : 'var(--brief-surface)',
                        fontSize: 13, lineHeight: 1.5,
                        color: msg.role === 'user' ? '#fff' : COLORS.body,
                        whiteSpace: msg.role === 'user' ? 'pre-wrap' : 'normal',
                      }}>
                        {/* Attachment chips in user messages */}
                        {msg.role === 'user' && msg.attachments && msg.attachments.length > 0 && (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                            {msg.attachments.map((att, j) => (
                              <span key={j} style={{
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                                background: 'rgba(255,255,255,0.2)', borderRadius: 4,
                                padding: '2px 8px', fontSize: 11,
                              }}>
                                {att.type === 'pdf' ? <FileText size={11} /> : null}
                                {att.type === 'image' && att.file ? (
                                  <img src={URL.createObjectURL(att.file)} alt="" style={{ height: 20, borderRadius: 2 }} />
                                ) : null}
                                {att.filename}
                              </span>
                            ))}
                          </div>
                        )}
                        {msg.role === 'assistant' ? <ChatMarkdown text={msg.content} /> : msg.content}
                        {streaming && i === chatMessages.length - 1 && msg.role === 'assistant' && (
                          <span style={{
                            display: 'inline-block', width: 2, height: 14,
                            background: COLORS.faint, marginLeft: 2,
                            animation: 'pulse-dot 1s ease-in-out infinite',
                            verticalAlign: 'text-bottom',
                          }} />
                        )}
                      </div>
                    </div>
                    {/* Copy as Email button for review mode responses */}
                    {msg.role === 'assistant' && msg.reviewMode && msg.content && !streaming && (
                      <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: 6 }}>
                        <button
                          onClick={() => {
                            const accountName = pov?.company_name || run.company;
                            const plain = msg.content
                              .replace(/\*\*([^*]+)\*\*/g, '$1')
                              .replace(/##\s*/g, '')
                              .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
                              .replace(/^[-*]\s/gm, '- ')
                              .replace(/`([^`]+)`/g, '$1');
                            // Extract sections
                            const workingMatch = plain.match(/What'?s working\n([\s\S]*?)(?=Areas to develop|$)/i);
                            const areasMatch = plain.match(/Areas to develop\n([\s\S]*?)(?=Priorities before|$)/i);
                            const prioritiesMatch = plain.match(/Priorities before[^\n]*\n([\s\S]*?)$/i);
                            const working = workingMatch ? workingMatch[1].trim() : '';
                            const areas = areasMatch ? areasMatch[1].trim() : '';
                            const priorities = prioritiesMatch ? prioritiesMatch[1].trim() : '';
                            const priorityList = priorities
                              .split('\n')
                              .filter(l => l.trim())
                              .map((l, idx) => `${idx + 1}. ${l.replace(/^\d+\.\s*/, '').replace(/^[-*]\s*/, '')}`)
                              .slice(0, 3)
                              .join('\n');
                            const email = `Subject: PSP Review — ${accountName}\n\nHi [Rep Name],\n\nHere's a summary of my coaching notes on your ${accountName} PSP ahead of our next session.\n\n${working}\n\n${areas}\n\nBefore our next session:\n${priorityList}\n\nHappy to dig into any of these together.\n\n${userProfile?.name || '[Manager Name]'}`;
                            navigator.clipboard.writeText(email);
                            setEmailCopied(i);
                            setTimeout(() => setEmailCopied(null), 2000);
                          }}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            background: 'none', border: `1px solid ${COLORS.border}`,
                            borderRadius: 4, padding: '4px 10px', fontSize: 11,
                            color: COLORS.secondary, cursor: 'pointer', fontFamily: FONTS.sans,
                          }}
                        >
                          {emailCopied === i ? <><Check size={11} /> Copied</> : <><Copy size={11} /> Copy as email</>}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* API error banner */}
          {chatError && (
            <div style={{
              margin: '0 18px 0', padding: '10px 14px',
              background: 'var(--badge-yellow-bg)',
              border: '0.5px solid var(--badge-yellow-text)',
              borderRadius: 8, fontSize: 13, lineHeight: 1.5,
              color: 'var(--badge-yellow-text)',
            }}>
              {chatErrorCode === 'anthropic_overloaded' || chatErrorCode === 'anthropic_error' ? (
                <>
                  <strong style={{ display: 'block', marginBottom: 4 }}>Claude is experiencing availability issues</strong>
                  {"Anthropic's API is currently degraded. This isn't a problem with the portal. "}
                  <a href="https://status.claude.com" target="_blank" rel="noopener noreferrer"
                    style={{ color: 'inherit', textDecoration: 'underline' }}>
                    Check the Anthropic status page
                  </a>
                  {' for updates, and try again in a few minutes.'}
                </>
              ) : chatErrorCode === 'anthropic_rate_limited' ? (
                <>
                  <strong style={{ display: 'block', marginBottom: 4 }}>Rate limit reached</strong>
                  Too many requests — please wait a moment before sending another message.
                </>
              ) : (
                chatError
              )}
            </div>
          )}

          {/* Outreach contact picker */}
          {outreachPickerOpen && userProfile?.role === 'admin' && (
            <div style={{
              borderTop: `1px solid ${COLORS.border}`,
              background: 'var(--brief-bg)',
              flexShrink: 0,
              maxHeight: '45%',
              display: 'flex', flexDirection: 'column',
            }}>
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '10px 18px 6px',
              }}>
                <div style={{ fontSize: 11, fontWeight: 600, color: COLORS.faint, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {outreachContacts.length > 0 ? 'Pick a contact' : 'No contacts'}
                </div>
                <button onClick={() => setOutreachPickerOpen(false)} style={{
                  background: 'none', border: 'none', color: COLORS.faint,
                  cursor: 'pointer', padding: 2, borderRadius: 4,
                }} title="Close picker">
                  <X size={14} />
                </button>
              </div>
              {outreachContacts.length === 0 ? (
                <div style={{ padding: '4px 18px 14px', fontSize: 13, color: COLORS.tertiary, fontFamily: FONTS.sans }}>
                  No contacts found for this brief.
                </div>
              ) : (
                <div style={{ overflowY: 'auto', padding: '0 12px 10px' }}>
                  {outreachContacts.map((c, i) => {
                    const companyName = pov?.company_name || run.company || '';
                    const firstBullet = Array.isArray(c?.briefing_bullets) && c.briefing_bullets[0]
                      ? c.briefing_bullets[0]
                      : (c?.outreach_context || c?.recommended_angle || '');
                    return (
                      <button
                        key={c?.name || i}
                        onClick={() => selectOutreachContact(c)}
                        disabled={streaming}
                        style={{
                          display: 'block', width: '100%', textAlign: 'left',
                          background: 'var(--brief-card)', border: `1px solid ${COLORS.border}`,
                          borderRadius: 8, padding: '8px 10px', marginBottom: 6,
                          cursor: streaming ? 'not-allowed' : 'pointer',
                          fontFamily: FONTS.sans, opacity: streaming ? 0.5 : 1,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.heading }}>
                            {c?.name || 'Unknown'}
                          </span>
                          {c?.tier && <TierBadge tier={c.tier} />}
                        </div>
                        <div style={{ fontSize: 12, color: COLORS.tertiary, marginTop: 2 }}>
                          {[c?.title, companyName].filter(Boolean).join(' · ')}
                        </div>
                        {firstBullet && (
                          <div style={{
                            fontSize: 12, color: COLORS.secondary, marginTop: 4,
                            overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }}>
                            {firstBullet}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Input */}
          <div style={{ padding: '12px 18px', borderTop: `1px solid ${COLORS.border}`, flexShrink: 0 }}>
            {/* Attachment preview strip */}
            {pendingAttachments.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {pendingAttachments.map((att, i) => (
                  <div key={i} style={{
                    display: 'inline-flex', alignItems: 'center', gap: 4,
                    background: 'var(--brief-surface)', border: `1px solid ${COLORS.border}`,
                    borderRadius: 6, padding: '4px 8px', fontSize: 12, color: COLORS.body,
                  }}>
                    {att.type === 'pdf' ? (
                      <><FileText size={12} color={COLORS.secondary} /> {att.filename}</>
                    ) : (
                      att.file ? <img src={URL.createObjectURL(att.file)} alt="" style={{ height: 32, borderRadius: 3 }} /> : att.filename
                    )}
                    <button onClick={() => removeAttachment(i)} style={{
                      background: 'none', border: 'none', cursor: 'pointer', padding: 0,
                      color: COLORS.faint, marginLeft: 2, lineHeight: 1,
                    }}>
                      <X size={12} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            {reviewMode && (
              <div style={{
                background: 'var(--badge-purple-bg)', borderRadius: 6, padding: '6px 10px',
                fontSize: 11, color: COLORS.purple, marginBottom: 6, fontWeight: 500,
              }}>
                PSP Review mode — Claude will coach against this brief
              </div>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={streaming}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  color: COLORS.secondary, padding: '4px', alignSelf: 'flex-end',
                  opacity: streaming ? 0.4 : 1,
                }}
                title="Attach file"
              >
                <Paperclip size={16} />
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,image/*"
                multiple
                style={{ display: 'none' }}
                onChange={e => { handleFileSelect(e.target.files); e.target.value = ''; }}
              />
              <textarea
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage(chatInput);
                  }
                }}
                placeholder="Ask about this brief..."
                disabled={streaming}
                rows={2}
                style={{
                  flex: 1, background: 'var(--brief-bg)',
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 6, padding: '8px 12px',
                  fontSize: 13, color: COLORS.body,
                  resize: 'none', outline: 'none', fontFamily: FONTS.sans,
                }}
              />
              <button
                onClick={() => sendMessage(chatInput)}
                disabled={(!chatInput.trim() && pendingAttachments.length === 0) || streaming}
                style={{
                  background: COLORS.purple, color: '#fff',
                  border: 'none', borderRadius: 6, padding: '0 14px',
                  fontSize: 13, fontWeight: 500, cursor: 'pointer',
                  opacity: ((!chatInput.trim() && pendingAttachments.length === 0) || streaming) ? 0.4 : 1,
                  alignSelf: 'flex-end', height: 36,
                  display: 'flex', alignItems: 'center', gap: 4,
                }}
              >
                {streaming ? '...' : <Send size={14} />}
              </button>
            </div>
            <p style={{ fontSize: 11, color: COLORS.faint, marginTop: 6 }}>
              Enter to send &middot; Shift+Enter for new line
            </p>
          </div>
        </div>
      )}

      {/* Toast notification */}
      {toastMessage && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24,
          background: 'var(--brief-card)', color: 'var(--brief-heading)', padding: '12px 18px',
          borderRadius: 8, fontSize: 13, fontFamily: FONTS.sans,
          border: toastTone === 'credit' ? '1px solid #22c55e' : '1px solid var(--brief-input-border)',
          boxShadow: '0 8px 24px rgba(0,0,0,0.4)', zIndex: 250,
          width: 280, lineHeight: 1.4,
          animation: 'slideIn 150ms ease-out',
        }}>
          {toastMessage}
        </div>
      )}
    </Layout>
  );
}
