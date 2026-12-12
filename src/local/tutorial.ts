export interface TutorialAsset {
  file: string;
  sha256: string;
  bytes: number;
  mime: string;
}

export interface TutorialChapter {
  id: string;
  title: string;
  summary?: string;
  description?: string;
  content_revision: number;
  duration_seconds: number;
  burned_in_captions?: boolean;
  video: TutorialAsset;
  captions: TutorialAsset;
  transcript: TutorialAsset;
}

export interface TutorialManifest {
  schema_version: number;
  set_id: string;
  title: string;
  approval?: {
    status?: string;
    approved_by?: string;
    [key: string]: unknown;
  };
  publication?: Record<string, unknown>;
  disclosures?: string[];
  chapters: TutorialChapter[];
}

export interface TranscriptBlock {
  kind: 'heading' | 'paragraph' | 'item';
  text: string;
  seconds?: number;
  timestampLabel?: string;
}

const SAFE_SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const TIMESTAMP_PREFIX_RE = /^\[?(\d{1,2}):(\d{2})(?::(\d{2}))?(\.\d+)?\]?\s*(?:[-–—]\s*)?/;
const TIMESTAMP_ONLY_RE = /^\[?(\d{1,2}):(\d{2})(?::(\d{2}))?(\.\d+)?\]?$/;

export function isSafeSegment(value: unknown): value is string {
  return typeof value === 'string' && SAFE_SEGMENT_RE.test(value) && !value.includes('..');
}

function parseAsset(raw: unknown): TutorialAsset | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (!isSafeSegment(obj.file)) return null;
  if (typeof obj.mime !== 'string' || !obj.mime.trim()) return null;
  const bytes = typeof obj.bytes === 'number' && Number.isFinite(obj.bytes) && obj.bytes >= 0 ? obj.bytes : 0;
  const sha256 = typeof obj.sha256 === 'string' ? obj.sha256 : '';
  return { file: obj.file, sha256, bytes, mime: obj.mime };
}

function parseChapter(raw: unknown): TutorialChapter | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || !obj.id.trim()) return null;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;
  const video = parseAsset(obj.video);
  const captions = parseAsset(obj.captions);
  const transcript = parseAsset(obj.transcript);
  if (!video || !captions || !transcript) return null;
  const duration = typeof obj.duration_seconds === 'number' && Number.isFinite(obj.duration_seconds) && obj.duration_seconds >= 0
    ? obj.duration_seconds
    : 0;
  const contentRevision = typeof obj.content_revision === 'number' && Number.isFinite(obj.content_revision)
    ? obj.content_revision
    : 1;
  return {
    id: obj.id.trim(),
    title: obj.title.trim(),
    summary: typeof obj.summary === 'string' && obj.summary.trim() ? obj.summary.trim() : undefined,
    description: typeof obj.description === 'string' && obj.description.trim() ? obj.description.trim() : undefined,
    content_revision: contentRevision,
    duration_seconds: duration,
    burned_in_captions: obj.burned_in_captions === true,
    video,
    captions,
    transcript,
  };
}

export function parseTutorialManifest(raw: unknown): TutorialManifest | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schema_version !== 1) return null;
  if (!isSafeSegment(obj.set_id)) return null;
  if (typeof obj.title !== 'string' || !obj.title.trim()) return null;
  if (!Array.isArray(obj.chapters) || obj.chapters.length === 0) return null;

  const chapters: TutorialChapter[] = [];
  for (const item of obj.chapters) {
    const parsed = parseChapter(item);
    if (!parsed) return null;
    chapters.push(parsed);
  }
  chapters.sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

  const approval = obj.approval && typeof obj.approval === 'object' && !Array.isArray(obj.approval)
    ? obj.approval as TutorialManifest['approval']
    : undefined;
  const publication = obj.publication && typeof obj.publication === 'object' && !Array.isArray(obj.publication)
    ? obj.publication as Record<string, unknown>
    : undefined;
  const disclosures = Array.isArray(obj.disclosures)
    ? obj.disclosures.filter((d): d is string => typeof d === 'string' && d.trim().length > 0).map(d => d.trim())
    : undefined;

  return {
    schema_version: 1,
    set_id: obj.set_id,
    title: obj.title.trim(),
    approval,
    publication,
    disclosures: disclosures?.length ? disclosures : undefined,
    chapters,
  };
}

export function tutorialManifestUrl(baseUrl = import.meta.env.BASE_URL): string {
  return `${baseUrl}tutorial/tutorial-set.json`;
}

export function tutorialAssetUrl(setId: string, file: string, baseUrl = import.meta.env.BASE_URL): string {
  if (!isSafeSegment(setId) || !isSafeSegment(file)) {
    throw new Error('Invalid tutorial asset path');
  }
  return `${baseUrl}tutorial/${encodeURIComponent(setId)}/${encodeURIComponent(file)}`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function parseTimestampMatch(match: RegExpExecArray): { seconds: number; timestampLabel: string } {
  const a = Number(match[1]);
  const b = Number(match[2]);
  const c = match[3] !== undefined ? Number(match[3]) : null;
  const frac = match[4] !== undefined ? Number(match[4]) : 0;
  const wholeSeconds = c !== null ? a * 3600 + b * 60 + c : a * 60 + b;
  const seconds = wholeSeconds + frac;
  const timestampLabel = c !== null && a > 0
    ? `${a}:${String(b).padStart(2, '0')}:${String(c).padStart(2, '0')}`
    : formatDuration(wholeSeconds);
  return { seconds, timestampLabel };
}

function extractLeadingTimestamp(line: string): { text: string; seconds?: number; timestampLabel?: string } {
  const match = TIMESTAMP_PREFIX_RE.exec(line);
  if (!match) return { text: line };
  const { seconds, timestampLabel } = parseTimestampMatch(match);
  const rest = line.slice(match[0].length).trim();
  return { text: rest || line, seconds, timestampLabel };
}

export function parseTranscriptBlocks(markdown: string): TranscriptBlock[] {
  const blocks: TranscriptBlock[] = [];
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  let paragraphLines: string[] = [];
  let pendingTimestamp: { seconds: number; timestampLabel: string } | null = null;

  const flushParagraph = () => {
    if (!paragraphLines.length) return;
    const joined = paragraphLines.join(' ').trim();
    paragraphLines = [];
    if (!joined) return;
    const extracted = extractLeadingTimestamp(joined);
    if (extracted.seconds !== undefined) {
      pendingTimestamp = null;
      blocks.push({ kind: 'paragraph', ...extracted });
    } else if (pendingTimestamp) {
      const ts = pendingTimestamp;
      pendingTimestamp = null;
      blocks.push({ kind: 'paragraph', text: joined, ...ts });
    } else {
      blocks.push({ kind: 'paragraph', text: joined });
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }
    const headingMatch = /^#{1,6}\s+(.+)$/.exec(trimmed);
    if (headingMatch) {
      flushParagraph();
      const headingText = headingMatch[1].trim();
      const tsOnly = TIMESTAMP_ONLY_RE.exec(headingText);
      if (tsOnly) {
        pendingTimestamp = parseTimestampMatch(tsOnly);
      } else {
        pendingTimestamp = null;
        blocks.push({ kind: 'heading', text: headingText });
      }
      continue;
    }
    const itemMatch = /^[-*+]\s+(.+)$/.exec(trimmed);
    if (itemMatch) {
      flushParagraph();
      const extracted = extractLeadingTimestamp(itemMatch[1].trim());
      if (extracted.seconds !== undefined) {
        pendingTimestamp = null;
        blocks.push({ kind: 'item', ...extracted });
      } else if (pendingTimestamp) {
        const ts = pendingTimestamp;
        pendingTimestamp = null;
        blocks.push({ kind: 'item', text: extracted.text, ...ts });
      } else {
        blocks.push({ kind: 'item', text: extracted.text });
      }
      continue;
    }
    paragraphLines.push(trimmed);
  }
  flushParagraph();
  return blocks;
}

export function countQueryMatches(blocks: TranscriptBlock[], query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 0;
  let count = 0;
  for (const block of blocks) {
    const hay = block.text.toLowerCase();
    let idx = 0;
    while ((idx = hay.indexOf(q, idx)) !== -1) {
      count += 1;
      idx += q.length;
    }
  }
  return count;
}

export function filterTranscriptBlocks(blocks: TranscriptBlock[], query: string): TranscriptBlock[] {
  const q = query.trim().toLowerCase();
  if (!q) return blocks;
  return blocks.filter(b => b.text.toLowerCase().includes(q));
}
