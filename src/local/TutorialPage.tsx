import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, FileText, Search, X } from 'lucide-react';
import usePageTitle from '../hooks/usePageTitle';
import useWindowWidth from '../hooks/useWindowWidth';
import {
  countQueryMatches,
  filterTranscriptBlocks,
  formatDuration,
  parseTranscriptBlocks,
  parseTutorialManifest,
  tutorialAssetUrl,
  tutorialManifestUrl,
  type TranscriptBlock,
  type TutorialManifest,
} from './tutorial';

export const LEGACY_TUTORIAL_VIDEO = `${import.meta.env.BASE_URL}tutorial/guided-review.mp4`;

const headerStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  flexWrap: 'wrap',
  gap: 8,
  borderBottom: '1px solid var(--border)',
  paddingBottom: 20,
  marginBottom: 20,
};

const ghostButton: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  background: 'transparent',
  border: '1px solid var(--border-strong)',
  borderRadius: 6,
  padding: '4px 10px',
  fontSize: 12,
  color: 'var(--text-secondary)',
  cursor: 'pointer',
};

function HighlightedText({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (!q) return <>{text}</>;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  let idx = lower.indexOf(needle, cursor);
  let key = 0;
  while (idx !== -1) {
    if (idx > cursor) parts.push(text.slice(cursor, idx));
    parts.push(
      <mark
        key={key++}
        style={{
          background: 'var(--accent-subtle)',
          color: 'var(--text-primary)',
          borderRadius: 3,
          padding: '0 2px',
        }}
      >
        {text.slice(idx, idx + q.length)}
      </mark>,
    );
    cursor = idx + q.length;
    idx = lower.indexOf(needle, cursor);
  }
  if (cursor < text.length) parts.push(text.slice(cursor));
  return <>{parts}</>;
}

export default function TutorialPage() {
  usePageTitle('Tutorial');
  const isMobile = useWindowWidth() <= 768;
  const videoRef = useRef<HTMLVideoElement>(null);

  const [manifest, setManifest] = useState<TutorialManifest | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'fallback'>('loading');
  const [activeId, setActiveId] = useState<string>('');
  const [captionsOn, setCaptionsOn] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [transcripts, setTranscripts] = useState<Record<string, TranscriptBlock[]>>({});
  const [transcriptError, setTranscriptError] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let cancelled = false;
    fetch(tutorialManifestUrl(), { cache: 'no-store' })
      .then(async res => {
        if (!res.ok) return null;
        return parseTutorialManifest(await res.json());
      })
      .then(parsed => {
        if (cancelled) return;
        if (parsed && parsed.chapters.length > 0) {
          setManifest(parsed);
          setActiveId(parsed.chapters[0].id);
          setLoadState('ready');
        } else {
          setLoadState('fallback');
        }
      })
      .catch(() => {
        if (!cancelled) setLoadState('fallback');
      });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (!manifest) return;
    let cancelled = false;
    for (const chapter of manifest.chapters) {
      const url = tutorialAssetUrl(manifest.set_id, chapter.transcript.file);
      fetch(url, { cache: 'no-store' })
        .then(async res => {
          if (!res.ok) throw new Error('Transcript unavailable');
          return parseTranscriptBlocks(await res.text());
        })
        .then(blocks => {
          if (!cancelled) setTranscripts(prev => ({ ...prev, [chapter.id]: blocks }));
        })
        .catch(() => {
          if (!cancelled) setTranscriptError(prev => ({ ...prev, [chapter.id]: true }));
        });
    }
    return () => { cancelled = true; };
  }, [manifest]);

  const activeChapter = useMemo(() => {
    if (!manifest) return null;
    return manifest.chapters.find(c => c.id === activeId) ?? manifest.chapters[0] ?? null;
  }, [manifest, activeId]);

  const applyCaptionMode = (enabled: boolean) => {
    const tracks = videoRef.current?.textTracks;
    if (!tracks) return;
    for (let i = 0; i < tracks.length; i += 1) {
      tracks[i].mode = enabled ? 'showing' : 'hidden';
    }
  };

  useEffect(() => {
    applyCaptionMode(captionsOn);
  }, [captionsOn, activeChapter?.id]);

  const chapterMatchCounts = useMemo(() => {
    const trimmed = query.trim();
    if (!manifest || !trimmed) return {} as Record<string, number>;
    const counts: Record<string, number> = {};
    for (const chapter of manifest.chapters) {
      const blocks = transcripts[chapter.id];
      if (blocks) counts[chapter.id] = countQueryMatches(blocks, trimmed);
    }
    return counts;
  }, [manifest, transcripts, query]);

  const totalMatches = useMemo(
    () => Object.values(chapterMatchCounts).reduce((sum, n) => sum + n, 0),
    [chapterMatchCounts],
  );

  const activeBlocks = activeChapter ? transcripts[activeChapter.id] : undefined;
  const visibleBlocks = useMemo(
    () => (activeBlocks ? filterTranscriptBlocks(activeBlocks, query) : []),
    [activeBlocks, query],
  );

  const seekTo = (seconds: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = seconds;
    if (video.paused) {
      void video.play().catch(() => {});
    }
  };

  if (loadState === 'loading') {
    return (
      <div style={{ maxWidth: 920 }}>
        <div style={headerStyle}>
          <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Tutorial</h1>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: 0 }}>Loading tutorial…</p>
      </div>
    );
  }

  if (loadState === 'fallback' || !manifest || !activeChapter) {
    return (
      <div style={{ maxWidth: 920 }}>
        <div style={headerStyle}>
          <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>Tutorial: reviewing what Account Researcher knows</h1>
        </div>
        <p style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '0 0 16px', lineHeight: 1.6 }}>
          A short narrated walkthrough of editing prompts and rules, reviewing the changes, and signing them off before they reach a brief.
        </p>
        <video
          controls
          preload="metadata"
          src={LEGACY_TUTORIAL_VIDEO}
          style={{ width: '100%', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--bg-surface)' }}
        >
          Your browser can&apos;t play this video.
        </video>
      </div>
    );
  }

  const videoUrl = tutorialAssetUrl(manifest.set_id, activeChapter.video.file);
  const captionsUrl = activeChapter.burned_in_captions
    ? null
    : tutorialAssetUrl(manifest.set_id, activeChapter.captions.file);
  const totalSeconds = manifest.chapters.reduce((sum, ch) => sum + ch.duration_seconds, 0);
  const otherMatchingChapters = query.trim()
    ? manifest.chapters.filter(ch => ch.id !== activeChapter.id && (chapterMatchCounts[ch.id] || 0) > 0)
    : [];
  const activeSummary = activeChapter.summary || activeChapter.description;

  return (
    <div style={{ maxWidth: 920 }}>
      <div style={headerStyle}>
        <h1 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>{manifest.title}</h1>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text-tertiary)' }}>
          <Clock size={13} />
          {manifest.chapters.length} chapters · {formatDuration(totalSeconds)} total
        </span>
      </div>

      <div
        role="group"
        aria-label="Tutorial chapters"
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, minmax(0, 1fr))',
          gap: 8,
          marginBottom: 16,
        }}
      >
        {manifest.chapters.map(chapter => {
          const selected = chapter.id === activeChapter.id;
          const matches = chapterMatchCounts[chapter.id] || 0;
          return (
            <button
              key={chapter.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setActiveId(chapter.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 8,
                textAlign: 'left',
                border: `1px solid ${selected ? 'var(--accent)' : 'var(--border)'}`,
                background: selected ? 'var(--accent-subtle)' : 'var(--bg-surface)',
                color: 'var(--text-primary)',
                cursor: 'pointer',
                minWidth: 0,
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0, flex: 1 }}>
                <span
                  style={{
                    flexShrink: 0,
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11,
                    fontWeight: 600,
                    color: selected ? 'var(--accent)' : 'var(--text-tertiary)',
                    border: `1px solid ${selected ? 'var(--accent)' : 'var(--chip-border)'}`,
                    borderRadius: 4,
                    padding: '1px 5px',
                  }}
                >
                  {chapter.id}
                </span>
                <span
                  style={{
                    fontSize: 13,
                    fontWeight: selected ? 600 : 500,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {chapter.title}
                </span>
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                {matches > 0 && (
                  <span
                    style={{
                      fontSize: 11,
                      color: 'var(--text-primary)',
                      border: '1px solid var(--chip-border)',
                      borderRadius: 4,
                      padding: '0 5px',
                    }}
                  >
                    {matches}
                  </span>
                )}
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-tertiary)' }}>
                  {formatDuration(chapter.duration_seconds)}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <section
        aria-label={`Chapter ${activeChapter.id}: ${activeChapter.title}`}
        style={{
          border: '1px solid var(--border)',
          borderRadius: 8,
          background: 'var(--bg-surface)',
          padding: isMobile ? 12 : 16,
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
              {activeChapter.id}. {activeChapter.title}
            </h2>
            {activeSummary && (
              <p style={{ fontSize: 12, color: 'var(--text-secondary)', margin: '4px 0 0', lineHeight: 1.5 }}>
                {activeSummary}
              </p>
            )}
          </div>
          {captionsUrl && (
            <button
              type="button"
              aria-pressed={captionsOn}
              onClick={() => setCaptionsOn(on => !on)}
              style={{
                ...ghostButton,
                borderColor: captionsOn ? 'var(--accent)' : 'var(--border-strong)',
                color: captionsOn ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {captionsOn ? 'Captions on' : 'Captions off'}
            </button>
          )}
        </div>

        <video
          key={activeChapter.id}
          ref={videoRef}
          controls
          preload="metadata"
          src={videoUrl}
          onLoadedMetadata={() => applyCaptionMode(captionsOn)}
          style={{
            display: 'block',
            width: '100%',
            borderRadius: 6,
            border: '1px solid var(--border)',
            background: 'var(--bg-app)',
          }}
        >
          {captionsUrl && (
            <track
              kind="captions"
              src={captionsUrl}
              srcLang="en"
              label="English"
            />
          )}
          Your browser can&apos;t play this video.
        </video>
      </section>

      <section
        aria-label="Transcript"
        style={{
          border: '1px solid var(--border)',
          borderRadius: 8,
          background: 'var(--bg-surface)',
          padding: isMobile ? 12 : 16,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: transcriptOpen ? 12 : 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <FileText size={14} style={{ color: 'var(--text-secondary)' }} />
            <h2 style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Transcript</h2>
            {query.trim() && (
              <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>
                · {totalMatches} {totalMatches === 1 ? 'match' : 'matches'}
              </span>
            )}
          </div>
          <button
            type="button"
            aria-expanded={transcriptOpen}
            onClick={() => setTranscriptOpen(open => !open)}
            style={ghostButton}
          >
            {transcriptOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
            {transcriptOpen ? 'Hide transcript' : 'Show transcript'}
          </button>
        </div>

        {transcriptOpen && (
          <>
            <div style={{ position: 'relative', marginBottom: 12 }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: 10,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  color: 'var(--text-tertiary)',
                  pointerEvents: 'none',
                }}
              />
              <input
                type="search"
                aria-label="Search transcript"
                placeholder="Search transcript across all chapters…"
                value={query}
                onChange={e => setQuery(e.target.value)}
                style={{
                  width: '100%',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 6,
                  padding: '7px 32px 7px 30px',
                  fontSize: 13,
                  color: 'var(--text-primary)',
                  outline: 'none',
                }}
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear transcript search"
                  onClick={() => setQuery('')}
                  style={{
                    position: 'absolute',
                    right: 6,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: 'var(--text-tertiary)',
                    padding: 4,
                    display: 'inline-flex',
                    alignItems: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {otherMatchingChapters.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
                <span style={{ fontSize: 12, color: 'var(--text-tertiary)' }}>Also in:</span>
                {otherMatchingChapters.map(ch => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => setActiveId(ch.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      background: 'transparent',
                      border: '1px solid var(--chip-border)',
                      borderRadius: 6,
                      padding: '2px 8px',
                      fontSize: 12,
                      color: 'var(--text-secondary)',
                      cursor: 'pointer',
                    }}
                  >
                    <span>{ch.id} · {ch.title}</span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--text-tertiary)' }}>
                      ({chapterMatchCounts[ch.id]})
                    </span>
                  </button>
                ))}
              </div>
            )}

            <div
              style={{
                maxHeight: 320,
                overflowY: 'auto',
                paddingRight: 4,
                fontSize: 13,
                lineHeight: 1.6,
                color: 'var(--text-secondary)',
              }}
            >
              {transcriptError[activeChapter.id] ? (
                <p style={{ margin: 0, color: 'var(--text-tertiary)' }}>Transcript unavailable for this chapter.</p>
              ) : !activeBlocks ? (
                <p style={{ margin: 0, color: 'var(--text-tertiary)' }}>Loading transcript…</p>
              ) : visibleBlocks.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--text-tertiary)' }}>
                  No matches in Chapter {activeChapter.id}.
                  {otherMatchingChapters.length > 0 ? ' Select another chapter above to jump to its matches.' : ''}
                </p>
              ) : (
                visibleBlocks.map((block, index) => {
                  if (block.kind === 'heading') {
                    return (
                      <h3
                        key={index}
                        style={{
                          fontSize: 13,
                          fontWeight: 600,
                          color: 'var(--text-primary)',
                          margin: index === 0 ? '0 0 8px' : '14px 0 6px',
                        }}
                      >
                        <HighlightedText text={block.text} query={query} />
                      </h3>
                    );
                  }
                  return (
                    <p
                      key={index}
                      style={{
                        margin: '0 0 8px',
                        paddingLeft: block.kind === 'item' ? 12 : 0,
                      }}
                    >
                      {block.timestampLabel && typeof block.seconds === 'number' && (
                        <button
                          type="button"
                          onClick={() => seekTo(block.seconds!)}
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11,
                            color: 'var(--accent)',
                            background: 'transparent',
                            border: '1px solid var(--chip-border)',
                            borderRadius: 4,
                            padding: '0 5px',
                            marginRight: 8,
                            cursor: 'pointer',
                          }}
                        >
                          {block.timestampLabel}
                        </button>
                      )}
                      {block.kind === 'item' && <span aria-hidden style={{ marginRight: 6 }}>•</span>}
                      <HighlightedText text={block.text} query={query} />
                    </p>
                  );
                })
              )}
            </div>
          </>
        )}
      </section>

      {manifest.disclosures && manifest.disclosures.length > 0 && (
        <p style={{ fontSize: 11, color: 'var(--text-tertiary)', margin: '12px 0 0', lineHeight: 1.5 }}>
          {manifest.disclosures.join(' · ')}
        </p>
      )}
    </div>
  );
}
