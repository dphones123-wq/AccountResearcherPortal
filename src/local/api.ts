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

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json' } : undefined,
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Request failed (${res.status})`);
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
