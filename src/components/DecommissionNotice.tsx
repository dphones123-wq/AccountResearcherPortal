import { useState } from 'react';
import { workerFetch } from '../lib/supabase';

const DESKTOP_RELEASE_MANIFEST = '/desktop-release/latest?channel=stable';
const STABLE_INSTALLER_PATH = /^\/desktop-release\/download\/stable\/\d+\.\d+\.\d+\/AccountResearcher\.pkg$/;

export default function DecommissionNotice({ signedIn = true }: { signedIn?: boolean }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');

  async function downloadInstaller() {
    setDownloading(true);
    setError('');
    try {
      const manifest = await workerFetch(DESKTOP_RELEASE_MANIFEST, { redirect: 'error' });
      if (!manifest.ok) throw new Error('Release unavailable');
      const { download } = await manifest.json();
      if (typeof download !== 'string' || !STABLE_INSTALLER_PATH.test(download)) {
        throw new Error('Invalid installer path');
      }
      const installer = await workerFetch(download, { redirect: 'error' });
      if (!installer.ok) throw new Error('Installer unavailable');

      const url = URL.createObjectURL(await installer.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = 'AccountResearcher.pkg';
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      setError('Could not download the macOS installer. Make sure you are signed in with your Figma account and try again.');
    } finally {
      setDownloading(false);
    }
  }

  return (
    <aside aria-label="Decommission notice" style={{
      background: 'var(--accent-subtle)', border: '1px solid var(--border)', borderRadius: 8,
      padding: '14px 16px', marginBottom: 16,
    }}>
      <p style={{ margin: 0, color: 'var(--text-primary)', fontSize: 15, fontWeight: 600 }}>
        The hosted Account Researcher service is being decommissioned
      </p>
      <p style={{ margin: '4px 0 0', color: 'var(--text-secondary)', fontSize: 13, lineHeight: 1.5 }}>
        New research sessions require the desktop app. You can still view and download your historical briefs here.
        {!signedIn && ' Sign in to download the macOS app or access your briefs.'}
      </p>
      {signedIn && (
        <button type="button" onClick={downloadInstaller} disabled={downloading} style={{
          marginTop: 10, padding: 0, background: 'none', border: 'none', color: 'var(--text-primary)',
          fontSize: 13, fontWeight: 600, textDecoration: 'underline', cursor: downloading ? 'wait' : 'pointer',
        }}>
          {downloading ? 'Downloading installer…' : 'Download the desktop app for macOS'}
        </button>
      )}
      {error && <p role="alert" style={{ margin: '8px 0 0', color: 'var(--status-failed-text)' }}>{error}</p>}
    </aside>
  );
}
