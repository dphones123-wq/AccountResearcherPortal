import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import TutorialPage from './TutorialPage';
import { formatDuration, parseTranscriptBlocks, parseTutorialManifest, tutorialAssetUrl } from './tutorial';

const SAMPLE_MANIFEST = {
  schema_version: 1,
  set_id: '2026-12-02-release',
  title: 'Account Researcher tutorials',
  approval: { status: 'approved', approved_by: 'Daniel' },
  publication: { destination: 'both' },
  chapters: [
    {
      id: '02',
      title: 'Running your first brief',
      content_revision: 1,
      duration_seconds: 125,
      burned_in_captions: true,
      video: { file: '02-running-brief.mp4', sha256: 'b'.repeat(64), bytes: 2048, mime: 'video/mp4' },
      captions: { file: '02-running-brief.vtt', sha256: 'c'.repeat(64), bytes: 256, mime: 'text/vtt' },
      transcript: { file: '02-running-brief.md', sha256: 'd'.repeat(64), bytes: 512, mime: 'text/markdown' },
    },
    {
      id: '01',
      title: 'Setting up API keys',
      content_revision: 1,
      duration_seconds: 75,
      video: { file: '01-setup-keys.mp4', sha256: 'a'.repeat(64), bytes: 1024, mime: 'video/mp4' },
      captions: { file: '01-setup-keys.vtt', sha256: 'e'.repeat(64), bytes: 200, mime: 'text/vtt' },
      transcript: { file: '01-setup-keys.md', sha256: 'f'.repeat(64), bytes: 400, mime: 'text/markdown' },
    },
    {
      id: '03',
      title: 'Reading a brief and PDF',
      content_revision: 1,
      duration_seconds: 90,
      video: { file: '03-reading-brief.mp4', sha256: '1'.repeat(64), bytes: 1500, mime: 'video/mp4' },
      captions: { file: '03-reading-brief.vtt', sha256: '2'.repeat(64), bytes: 180, mime: 'text/vtt' },
      transcript: { file: '03-reading-brief.md', sha256: '3'.repeat(64), bytes: 320, mime: 'text/markdown' },
    },
    {
      id: '04',
      title: 'Editing prompts and rules',
      content_revision: 1,
      duration_seconds: 110,
      video: { file: '04-prompts-rules.mp4', sha256: '4'.repeat(64), bytes: 1800, mime: 'video/mp4' },
      captions: { file: '04-prompts-rules.vtt', sha256: '5'.repeat(64), bytes: 210, mime: 'text/vtt' },
      transcript: { file: '04-prompts-rules.md', sha256: '6'.repeat(64), bytes: 420, mime: 'text/markdown' },
    },
  ],
};

const SAMPLE_TRANSCRIPTS: Record<string, string> = {
  '01-setup-keys.md': '# Setting up API keys\n\n[00:10] Request your OpenAI key in Opal and paste it into Setup.\n\n[00:45] Exa and Parallel keys stay in your macOS Keychain.',
  '02-running-brief.md': '# Running your first brief\n\nSelect a Salesforce account and confirm the research domain before submitting.',
  '03-reading-brief.md': '# Reading a brief\n\nReview whitespace metrics, executive hooks, and download the PDF.',
  '04-prompts-rules.md': '# Prompts and rules\n\nPropose changes in the editor and sign off before they affect future briefs.',
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('parseTutorialManifest sorts chapters and rejects unsafe asset paths', () => {
  const parsed = parseTutorialManifest(SAMPLE_MANIFEST);
  expect(parsed).not.toBeNull();
  expect(parsed!.chapters.map(c => c.id)).toEqual(['01', '02', '03', '04']);
  expect(formatDuration(125)).toBe('2:05');
  expect(tutorialAssetUrl('2026-12-02-release', '01-setup-keys.mp4', '/AccountResearcherPortal/')).toBe(
    '/AccountResearcherPortal/tutorial/2026-12-02-release/01-setup-keys.mp4',
  );

  expect(parseTutorialManifest({ ...SAMPLE_MANIFEST, set_id: '../escape' })).toBeNull();
  expect(parseTutorialManifest({ ...SAMPLE_MANIFEST, schema_version: 2 })).toBeNull();
  expect(parseTutorialManifest({
    ...SAMPLE_MANIFEST,
    chapters: [{
      ...SAMPLE_MANIFEST.chapters[0],
      video: { ...SAMPLE_MANIFEST.chapters[0].video, file: '../secret.mp4' },
    }],
  })).toBeNull();
});

test('parseTranscriptBlocks extracts headings, paragraphs, items, and fractional timestamps', () => {
  const blocks = parseTranscriptBlocks('# Intro\n\n## 00:01:01.900\n\nStart here.\n\n- [01:30] Check Opal.');
  expect(blocks).toEqual([
    { kind: 'heading', text: 'Intro' },
    { kind: 'paragraph', text: 'Start here.', seconds: 61.9, timestampLabel: '1:01' },
    { kind: 'item', text: 'Check Opal.', seconds: 90, timestampLabel: '1:30' },
  ]);
});

test('TutorialPage renders four ordered chapters, one player with captions, and cross-chapter transcript search', async () => {
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.endsWith('/tutorial/tutorial-set.json')) {
      return { ok: true, json: async () => SAMPLE_MANIFEST };
    }
    const match = /\/tutorial\/2026-12-02-release\/([^/]+\.md)$/.exec(url);
    if (match && SAMPLE_TRANSCRIPTS[match[1]]) {
      return { ok: true, text: async () => SAMPLE_TRANSCRIPTS[match[1]] };
    }
    return { ok: false, status: 404, json: async () => ({}), text: async () => '' };
  }));

  const { container } = render(<TutorialPage />);

  await screen.findByRole('heading', { name: 'Account Researcher tutorials' });

  const chapterGroup = screen.getByRole('group', { name: 'Tutorial chapters' });
  const chapterButtons = Array.from(chapterGroup.querySelectorAll('button'));
  expect(chapterButtons).toHaveLength(4);
  expect(chapterButtons.map(b => b.textContent)).toEqual([
    expect.stringContaining('01'),
    expect.stringContaining('02'),
    expect.stringContaining('03'),
    expect.stringContaining('04'),
  ]);
  expect(chapterButtons[0].getAttribute('aria-pressed')).toBe('true');

  // Single player with chapter 01 video and VTT captions
  expect(container.querySelectorAll('video')).toHaveLength(1);
  expect(container.querySelector('video')?.getAttribute('src')).toBe(
    `${import.meta.env.BASE_URL}tutorial/2026-12-02-release/01-setup-keys.mp4`,
  );
  expect(container.querySelector('track')?.getAttribute('src')).toBe(
    `${import.meta.env.BASE_URL}tutorial/2026-12-02-release/01-setup-keys.vtt`,
  );

  // Transcript loads for chapter 01
  await screen.findByText(/Request your OpenAI key in Opal/);

  // Search for a term in chapter 03 while on chapter 01
  const searchInput = screen.getByRole('searchbox', { name: 'Search transcript' });
  fireEvent.change(searchInput, { target: { value: 'whitespace' } });

  const jumpButton = await screen.findByRole('button', { name: /03 · Reading a brief and PDF/ });
  fireEvent.click(jumpButton);

  await waitFor(() => {
    expect(container.querySelector('video')?.getAttribute('src')).toBe(
      `${import.meta.env.BASE_URL}tutorial/2026-12-02-release/03-reading-brief.mp4`,
    );
  });
  expect(container.querySelector('track')?.getAttribute('src')).toBe(
    `${import.meta.env.BASE_URL}tutorial/2026-12-02-release/03-reading-brief.vtt`,
  );
  expect(container.querySelectorAll('video')).toHaveLength(1);
  expect(chapterButtons[2].getAttribute('aria-pressed')).toBe('true');

  // Optional VTT track is off by default and toggleable
  expect(container.querySelector('track')?.hasAttribute('default')).toBe(false);
  const captionsToggle = screen.getByRole('button', { name: 'Captions off' });
  expect(captionsToggle.getAttribute('aria-pressed')).toBe('false');
  fireEvent.click(captionsToggle);
  expect(screen.getByRole('button', { name: 'Captions on' }).getAttribute('aria-pressed')).toBe('true');

  fireEvent.click(chapterButtons[1]);
  expect(container.querySelector('video')?.getAttribute('src')).toBe(
    `${import.meta.env.BASE_URL}tutorial/2026-12-02-release/02-running-brief.mp4`,
  );
  expect(screen.queryByRole('button', { name: /^Captions / })).toBeNull();
  expect(container.querySelector('track')).toBeNull();

  fireEvent.click(chapterButtons[2]);
  expect(screen.getByRole('button', { name: 'Captions on' }).getAttribute('aria-pressed')).toBe('true');
  expect(container.querySelector('track')).not.toBeNull();
});

test('TutorialPage falls back to legacy guided-review video when manifest is unavailable', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 404 })));

  const { container } = render(<TutorialPage />);

  await screen.findByRole('heading', { name: /^Tutorial: reviewing what Account Researcher knows/ });
  expect(container.querySelector('video')?.getAttribute('src')).toMatch(/tutorial\/guided-review\.mp4$/);
});
