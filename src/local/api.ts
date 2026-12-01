// Client for the local edition's loopback server (prospect-research/local/server.mjs).

export type KeyName = 'OPENAI_API_KEY' | 'EXA_API_KEY' | 'PARALLEL_API_KEY' | 'THEIRSTACK_API_KEY' | 'APOLLO_API_KEY';

export interface SetupStatus {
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

export class LocalApiError extends Error {
  readonly issues: ResearchIssue[];

  constructor(message: string, issues: ResearchIssue[] = []) {
    super(message);
    this.issues = issues;
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new LocalApiError(body.error || `Request failed (${res.status})`, body.issues);
  return body as T;
}

export const getSetup = () => call<SetupStatus>('/api/setup');
export const saveKeys = (keys: Partial<Record<KeyName, string | null>>) =>
  call<SetupStatus>('/api/setup', { method: 'PUT', body: JSON.stringify(keys) });
export const listJobs = () => call<{ jobs: LocalJob[]; active: string | null }>('/api/jobs');
export const getJob = (id: string) => call<LocalJob>(`/api/jobs/${encodeURIComponent(id)}`);
export const createJob = (job: { company: string; url: string; language: string }) =>
  call<LocalJob>('/api/jobs', { method: 'POST', body: JSON.stringify(job) });
export const briefUrl = (id: string) => `/api/jobs/${encodeURIComponent(id)}/brief.pdf`;
export interface MeetingInput { company: string; website: string; executive: string; meeting_at: string; objective: string }
export interface MeetingItem {
  text: string; kind: 'fact' | 'inference' | 'question' | 'gap'; source_ids: number[];
  appearance?: { speakers: string[]; relation: 'executive' | 'colleague' | 'uncertain'; basis: 'transcript' | 'chapters' | 'summary' | 'metadata'; timestamp: string | null } | null;
  proof?: { customer: string; attribution: string; source_urls?: string[] } | null;
}
export interface MeetingBrief {
  schema_version: number; meeting: MeetingInput; vendor: string; provider: string; generated_at: string;
  sections: { title: string; items: MeetingItem[] }[];
  quotes: { quote: string; speaker?: string; source_id: number; why_it_matters: string }[];
  gaps: string[];
  sources: { id: number; title: string; url: string; date: string | null }[];
}
export interface MeetingRecord {
  id: string; input: MeetingInput; status: 'running' | 'complete' | 'failed';
  created_at: string; finished_at: string | null; error: string | null; brief: MeetingBrief | null;
}
export const listMeetings = () => call<{ meetings: MeetingRecord[] }>('/api/meetings');
export const getMeeting = (id: string) => call<MeetingRecord>(`/api/meetings/${encodeURIComponent(id)}`);
export const createMeeting = (input: MeetingInput) => call<MeetingRecord>('/api/meetings', { method: 'POST', body: JSON.stringify(input) });
export const meetingDownloadUrl = (id: string) => `/api/meetings/${encodeURIComponent(id)}/brief.md`;
export interface MeetingExecutive { name: string; title: string }
export interface MeetingExecutives {
  executives: MeetingExecutive[];
  brief: { id: string; company: string; website: string; finished_at: string | null } | null;
}
export const getMeetingExecutives = (company: string, website: string) =>
  call<MeetingExecutives>(`/api/meeting-executives?${new URLSearchParams({ company, website })}`);
export interface FeedbackStatus { configured: boolean; app_version: string; macos_version: string | null }
export interface FeedbackAttachment { filename: string; content_type: string; content_base64: string }
export interface FeedbackInput { type: 'bug' | 'feature'; message: string; attachment?: FeedbackAttachment }
export const getFeedbackStatus = () => call<FeedbackStatus>('/api/feedback');
export const sendFeedback = (input: FeedbackInput) => call<{ sent: boolean }>('/api/feedback', { method: 'POST', body: JSON.stringify(input) });
export const getResearchConfig = () => call<ResearchConfig>('/api/research-config');
export const getResearchHistory = () => call<{ versions: ResearchVersion[] }>('/api/research-config/versions');
export const getResearchVersion = (revision: number) => call<ResearchConfig>(`/api/research-config/versions/${revision}`);

// Guided review: proposed prompt/profile changes and onboarding drafts are reviewed item by item and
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
export interface OnboardingInstall { revision: number; at: string }
export interface OnboardingReview extends ReviewView { id: string; vendorName: string; vendorUrl?: string; installTarget: string | null; installable: boolean; installed?: OnboardingInstall | null }
export interface OnboardingDraft { id: string; vendorName: string; generatedAt: string; total: number; pending: number; flagged: number; signoff: ReviewSignoff | null; installed?: OnboardingInstall | null }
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

const draftPath = (id: string) => `/api/onboarding/${encodeURIComponent(id)}`;
export const listOnboarding = () => call<{ drafts: OnboardingDraft[] }>('/api/onboarding');
export const getOnboarding = (id: string) => call<OnboardingReview>(draftPath(id));
export const onboardingAction = (id: string, action: ReviewAction) => post<OnboardingReview>(`${draftPath(id)}/action`, action);
export const approveAllOnboarding = (id: string, group?: ReviewGroup) => post<OnboardingReview>(`${draftPath(id)}/approve-all`, { group });
export const signOffOnboarding = (id: string, signoff: SignOff) => post<OnboardingReview>(`${draftPath(id)}/signoff`, signoff);
export const installOnboarding = (id: string) => post<{ config: ResearchConfig; review: OnboardingReview }>(`${draftPath(id)}/install`, {});
