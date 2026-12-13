// Client for the local edition's loopback server (prospect-research/local/server.mjs).

export type KeyName = 'OPENAI_API_KEY' | 'EXA_API_KEY' | 'PARALLEL_API_KEY' | 'THEIRSTACK_API_KEY' | 'APOLLO_API_KEY';

export interface SetupStatus {
  domain_check?: boolean;
  domain_check_signed_in?: boolean;
  whitespace_snapshot?:
    | { state: 'ok'; row_count: number; exported_at: string }
    | { state: 'missing' | 'unreadable'; reason: string };
  backend: 'macos' | 'secret-tool' | 'dpapi' | 'file';
  ready: boolean;
  keys: Record<KeyName, { label: string; required: boolean; set: boolean }>;
}

export interface LocalJob {
  id: string;
  company: string;
  url: string;
  language: string;
  status: 'queued' | 'running' | 'complete' | 'failed';
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  error: string | null;
  brief: string | null;
  log?: string;
}

export type ProfileValue = string | number | boolean | null | ProfileValue[] | VendorProfile;
export interface VendorProfile { [key: string]: ProfileValue }
export interface ResearchVersion { revision: number; savedAt: string | null; reviewedBy?: string }
export interface ResearchConfig extends ResearchVersion {
  brainId: string;
  vendorName: string;
  profile: VendorProfile | null;
  prompts: { id: string; name: string; group: string; defaultText: string; text: string }[];
}
export interface ResearchIssue { id: string; message: string; path?: string }

export interface ProviderPreflightItem {
  id: string;
  name: string;
  key: KeyName;
  status: 'ok' | 'out_of_credits' | 'unavailable';
  http_status: number | null;
  message: string | null;
  billing_url: string;
  fallback: string;
  quality_warning: string;
}

export class LocalApiError extends Error {
  readonly issues: ResearchIssue[];
  readonly status?: number;
  readonly code?: string;
  readonly outOfCredits?: ProviderPreflightItem[];

  constructor(
    message: string,
    issues: ResearchIssue[] = [],
    status?: number,
    code?: string,
    outOfCredits?: ProviderPreflightItem[],
  ) {
    super(message);
    this.issues = issues;
    this.status = status;
    this.code = code;
    this.outOfCredits = outOfCredits;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(path, {
    ...init,
    headers: init?.body || init?.headers ? headers : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new LocalApiError(
      body.error || `Request failed (${res.status})`,
      body.issues,
      res.status,
      typeof body.code === 'string' ? body.code : undefined,
      Array.isArray(body.out_of_credits) ? body.out_of_credits : undefined,
    );
  }
  return body as T;
}

export const getSetup = () => call<SetupStatus>('/api/setup');
export const saveKeys = (keys: Partial<Record<KeyName, string | null>>) =>
  call<SetupStatus>('/api/setup', { method: 'PUT', body: JSON.stringify(keys) });
export const listJobs = () => call<{ jobs: LocalJob[]; active: string | null }>('/api/jobs');
export const getJob = (id: string) => call<LocalJob>(`/api/jobs/${encodeURIComponent(id)}`);
export const createJob = (job: {
  company: string;
  url: string;
  language: string;
  account_id?: string;
  domain_confirmed?: boolean;
  domain_source?: 'whitespace' | 'user_entered';
  allow_fallback?: boolean;
}) => call<LocalJob>('/api/jobs', { method: 'POST', body: JSON.stringify(job) });
export const searchLocalAccounts = (path: string, init?: RequestInit) => fetch(`/api${path}`, init);
export const briefUrl = (id: string, download = false) => `/api/jobs/${encodeURIComponent(id)}/brief.pdf${download ? '?download=1' : ''}`;

export interface LocalBriefData {
  pov_json: Record<string, unknown>;
  revenue_headline?: string | null;
  revenue_usd_subtext?: string | null;
  personas_json: Record<string, unknown> | null;
  hooks_json: Record<string, unknown> | null;
  value_pyramid: Record<string, unknown> | null;
  schema_version: number;
  market: string | null;
}
export const getBrief = (id: string) => call<{ brief: LocalBriefData | null }>(`/api/jobs/${encodeURIComponent(id)}/brief.json`);
export interface FeedbackStatus { configured: boolean; app_version: string; macos_version: string | null }
export interface FeedbackAttachment { filename: string; content_type: string; content_base64: string }
export interface FeedbackInput { type: 'bug' | 'feature'; message: string; attachment?: FeedbackAttachment }
export async function getFeedbackStatus(): Promise<FeedbackStatus | null> {
  try { return await call<FeedbackStatus>('/api/feedback'); }
  catch (err) {
    if (err instanceof LocalApiError && err.status === 404) return null;
    throw err;
  }
}
// Only an explicit missing endpoint means this is an older local server.
// Leave transient failures to the Feedback page's existing retry flow.
export async function supportsFeedback(): Promise<boolean> {
  try { return (await fetch('/api/feedback')).status !== 404; }
  catch { return true; }
}
export type FeedbackState = 'received' | 'reviewed' | 'planned' | 'shipped' | 'not_planned' | 'duplicate';
export interface FeedbackReceipt { sent: boolean; feedback_id?: string; status?: FeedbackState }
export interface FeedbackRequest {
  feedback_id: string; type: 'bug' | 'feature'; message: string; status: FeedbackState;
  category: 'bug' | 'feature' | 'question' | null; duplicate_of: string | null;
  created_at: string; updated_at: string; status_changed_at: string; unread: boolean; changelog_id: string | null;
}
export interface ChangelogEntry { id: string; version: string; published_at: string; title: string; body: string }
export const sendFeedback = (input: FeedbackInput, idempotencyKey: string) => call<FeedbackReceipt>('/api/feedback', {
  method: 'POST', headers: { 'Idempotency-Key': idempotencyKey }, body: JSON.stringify(input),
});
export const getFeedbackRequests = (cursor?: string) => call<{ requests: FeedbackRequest[]; next_cursor: string | null }>(
  `/api/feedback/requests${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`, { cache: 'no-store' });
export const markFeedbackSeen = (request: FeedbackRequest) => call<{ seen: boolean }>('/api/feedback/seen', {
  method: 'POST', body: JSON.stringify({ feedback_ids: [request.feedback_id], seen_before: { [request.feedback_id]: request.status_changed_at } }),
});
export const getChangelog = () => call<{ entries: ChangelogEntry[] }>('/api/changelog', { cache: 'no-store' });
export const getResearchConfig = () => call<ResearchConfig>('/api/research-config');
export const getResearchHistory = () => call<{ versions: ResearchVersion[] }>('/api/research-config/versions');
export const getResearchVersion = (revision: number) => call<ResearchConfig>(`/api/research-config/versions/${revision}`);

// Guided review: proposed prompt/profile changes are reviewed item by item and
// only take effect after a named sign-off (prospect-research src/guided-review.mjs).
export type ReviewGroup = 'products' | 'proof' | 'personas' | 'rules' | 'prompts';
export interface ReviewComment { id: string; by: string | null; at: string; text: string }
export interface ReviewItem {
  id: string; group: ReviewGroup; title: string; subtitle?: string; link?: string;
  value: ProfileValue; current: ProfileValue; hash: string; flags: string[]; chips: string[];
  removable: boolean; editable?: boolean; kind?: 'add' | 'change' | 'delete'; before?: ProfileValue;
  defaultText?: string; path?: string;
  review: { status: 'pending' | 'approved' | 'removed'; edited?: ProfileValue; comments: ReviewComment[]; changed?: boolean };
}
export interface ReviewSummary {
  groups: Partial<Record<ReviewGroup, { total: number; pending: number; approved: number; removed: number }>>;
  pending: number; flagged: number; comments: number; edited: number; removed: number; total: number;
  issues: ResearchIssue[]; blockers: string[]; ready: boolean;
}
export interface ReviewSignoff { by: string; at: string; approved: number; edited: number; removed: number; flagged: number; comments: number }
export interface ReviewView { items: ReviewItem[]; summary: ReviewSummary; signoff: ReviewSignoff | null; updatedAt: string | null }
export interface ChangeReview extends ReviewView { baseRevision: number; stale: boolean; createdAt: string }
export type ReviewActionName = 'approve' | 'pending' | 'remove' | 'restore' | 'edit' | 'edit_approve' | 'revert' | 'comment' | 'delete_comment';
export interface ReviewAction { id: string; action: ReviewActionName; value?: ProfileValue; text?: string; by?: string }
export interface SignOff { by: string; confirm: boolean }

const post = <T>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) });
export const getChangeReview = () => call<{ review: ChangeReview | null }>('/api/research-config/review');
export const proposeChanges = (draft: { revision: number; profile?: VendorProfile; prompts: Record<string, string> }) =>
  call<{ review: ChangeReview }>('/api/research-config/review', { method: 'PUT', body: JSON.stringify(draft) });
export const discardChanges = () => call<{ review: null }>('/api/research-config/review', { method: 'DELETE', body: '{}' });
export const changeReviewAction = (action: ReviewAction) => post<{ review: ChangeReview }>('/api/research-config/review/action', action);
export const approveAllChanges = (group?: ReviewGroup) => post<{ review: ChangeReview }>('/api/research-config/review/approve-all', { group });
export const signOffChanges = (signoff: SignOff) => post<{ config: ResearchConfig }>('/api/research-config/review/signoff', signoff);
