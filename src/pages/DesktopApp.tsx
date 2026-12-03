import { Link } from 'react-router-dom';
import DecommissionNotice from '../components/DecommissionNotice';
import Layout from '../components/Layout';
import usePageTitle from '../hooks/usePageTitle';
import { WORKER_BASE } from '../lib/supabase';

export default function DesktopApp() {
  usePageTitle('Desktop App');
  return (
    <Layout showDecommissionNotice={false}>
      <div style={{ maxWidth: 680 }}>
        <p style={{
          color: 'var(--text-secondary)', fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', margin: 0,
        }}>ACCOUNT RESEARCHER</p>
        <h1 style={{ fontSize: 36, fontWeight: 700, margin: '4px 0 16px' }}>New research sessions</h1>
        <DecommissionNotice />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
          <Link to="/my-briefs" style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}>
            View my historical briefs
          </Link>
          <a
            href={`${WORKER_BASE}/tutorials`}
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--text-primary)', textDecoration: 'underline' }}
          >
            Watch tutorials
          </a>
        </div>
      </div>
    </Layout>
  );
}
