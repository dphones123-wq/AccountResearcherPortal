import { useEffect, useState } from 'react';
import { BriefContent, MetricsBar } from '../components/BriefContent';
import Banner from '../components/Banner';
import useWindowWidth from '../hooks/useWindowWidth';
import { getBrief, type LocalBriefData } from './api';

// Presentation has no hosted dependencies. The only fetch is to our loopback
// API; external citations open only when the owner follows their links.
export default function BriefDocument({ id }: { id: string }) {
  const [data, setData] = useState<LocalBriefData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isMobile = useWindowWidth() <= 768;
  useEffect(() => {
    let cancelled = false;
    setLoading(true); setData(null); setError(null);
    getBrief(id).then(({ brief }) => { if (!cancelled) setData(brief); })
      .catch(e => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  if (loading) return <p role="status" style={{ color: 'var(--text-secondary)', fontSize: 13 }}>Loading brief…</p>;
  if (error) return <Banner type="error">{error}</Banner>;
  if (!data) return <p style={{ color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.6 }}>
    This older brief was saved as a PDF. You can still download it above. Generate a new brief to read updated research here.
  </p>;
  return <>
    <MetricsBar pov={data.pov_json} isMobile={isMobile} revenueHeadline={data.revenue_headline} revenueUsdSubtext={data.revenue_usd_subtext} />
    <BriefContent pov={data.pov_json} personas={data.personas_json} hooksData={data.hooks_json}
      valuePyramid={data.value_pyramid || data.pov_json.value_pyramid} market={data.market} revenueHeadline={data.revenue_headline} />
  </>;
}
