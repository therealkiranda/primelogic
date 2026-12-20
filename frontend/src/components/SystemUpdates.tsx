import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Clock3, Download, ExternalLink, History, LoaderCircle, RefreshCw, ShieldCheck, ShieldX } from 'lucide-react';
import { api } from '../lib/api';

type UpdateCheck = {
  installed_version: string;
  latest_version: string | null;
  update_available: boolean;
  message?: string;
  release: { tag: string; name: string; notes: string; published_at: string | null; package_size: number | null; verified: boolean; sha256: string } | null;
};
type UpdateStatus = {
  installed_version: string;
  runner_configured: boolean;
  status: { state: string; message?: string; current_version?: string; target_version?: string; installed_version?: string; started_at?: string; finished_at?: string; backup?: string };
  history: Array<{ version: string; installed_at: string; backup?: string }>;
};

const busyStates = ['starting', 'downloading', 'installing'];
const prettyDate = (value?: string | null) => value ? new Date(value).toLocaleString() : '—';
const prettySize = (value?: number | null) => value ? value > 1024 * 1024 ? (value / 1024 / 1024).toFixed(1) + ' MB' : (value / 1024).toFixed(0) + ' KB' : '—';

export function SystemUpdates() {
  const [check, setCheck] = useState<UpdateCheck | null>(null);
  const [system, setSystem] = useState<UpdateStatus | null>(null);
  const [checking, setChecking] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const refreshStatus = useCallback(async () => {
    try { setSystem(await api.get<UpdateStatus>('/admin/system-updates/status')); } catch { /* keep last known status */ }
  }, []);

  const checkUpdates = useCallback(async () => {
    setChecking(true); setError(''); setNotice('');
    try {
      const result = await api.get<UpdateCheck>('/admin/system-updates/check');
      setCheck(result);
      setNotice(result.release ? (result.update_available ? 'A verified update is available.' : 'This installation is up to date.') : '');
      await refreshStatus();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to check for updates.'); }
    finally { setChecking(false); }
  }, [refreshStatus]);

  useEffect(() => { void refreshStatus(); void checkUpdates(); }, [refreshStatus, checkUpdates]);
  useEffect(() => {
    if (!system || !busyStates.includes(system.status.state)) return;
    const timer = window.setInterval(() => { void refreshStatus(); }, 4000);
    return () => window.clearInterval(timer);
  }, [system, refreshStatus]);

  const installUpdate = async () => {
    if (!check?.update_available || !check.release?.verified || !system?.runner_configured) return;
    setInstalling(true); setError(''); setNotice('');
    try {
      const result = await api.post<{ message: string }>('/admin/system-updates/install', {});
      setNotice(result.message);
      setSystem(current => current ? { ...current, status: { ...current.status, state: 'starting', message: result.message } } : current);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not start the update.'); }
    finally { setInstalling(false); }
  };

  const state = system?.status?.state || 'idle';
  const busy = busyStates.includes(state);
  return <section className="system-updates">
    <div className="system-update-heading">
      <div><span className="eyebrow"><i/> PLATFORM MAINTENANCE</span><h2>System Updates</h2><p>Check, verify and install signed Prime Logic releases from the official GitHub repository.</p></div>
      <button className="button button-secondary button-small" onClick={() => void checkUpdates()} disabled={checking || busy}>
        {checking ? <LoaderCircle className="spin" size={15}/> : <RefreshCw size={15}/>} Check for updates
      </button>
    </div>
    <div className="system-update-version-grid">
      <div className="admin-panel system-version-card"><small>INSTALLED VERSION</small><strong>v{system?.installed_version || check?.installed_version || '1.0.0'}</strong><span>Current server installation</span></div>
      <div className="admin-panel system-version-card"><small>LATEST RELEASE</small><strong>{check?.latest_version ? 'v' + check.latest_version : check ? 'Not published' : 'Not checked'}</strong><span>{check?.release?.published_at ? 'Published ' + prettyDate(check.release.published_at) : 'GitHub release channel'}</span></div>
      <div className="admin-panel system-version-card"><small>PACKAGE SECURITY</small><strong className="system-security-value">{check?.release?.verified ? 'Verified' : check ? 'Awaiting release' : 'Not verified'}</strong><span>{check?.release?.verified ? 'Ed25519 signature + SHA-256' : check ? 'Waiting for the first signed release' : 'A release must pass verification'}</span></div>
    </div>
    {error && <div className="system-update-alert is-error"><AlertCircle size={17}/><span>{error}</span></div>}
    {notice && <div className="system-update-alert is-success"><CheckCircle2 size={17}/><span>{notice}</span></div>}
    <div className="admin-panel system-release-panel">
      <div className="panel-heading"><h3>Release information</h3>{check?.release?.verified && <span className="status-pill status-green"><ShieldCheck size={13}/> Signature verified</span>}</div>
      {check?.release ? <>
        <div className="system-release-title"><div><h4>{check.release.name}</h4><p>Release tag {check.release.tag} · Package {prettySize(check.release.package_size)}</p></div><span className={'status-pill ' + (check.update_available ? 'status-blue' : 'status-green')}>{check.update_available ? 'Update available' : 'Up to date'}</span></div>
        <div className="system-release-notes">{check.release.notes || 'No release notes were published.'}</div>
        <div className="system-checksum"><small>SHA-256</small><code>{check.release.sha256}</code></div>
        <div className="system-update-actions">
          <button className="button button-primary" onClick={() => void installUpdate()} disabled={!check.update_available || !check.release.verified || installing || busy || !system?.runner_configured}>
            {installing || busy ? <LoaderCircle className="spin" size={16}/> : <Download size={16}/>} {busy ? 'Installing update…' : 'Install update'}
          </button>
          <a href="https://github.com/therealkiranda/primelogic/releases" target="_blank" rel="noreferrer">View GitHub releases <ExternalLink size={13}/></a>
        </div>
        {!system?.runner_configured && <div className="system-runner-warning"><AlertCircle size={16}/><span>Secure update runner is not installed on this server. Install it once using <code>scripts/install-updater-helper.sh</code> as root. Updates remain disabled until then.</span></div>}
      </> : check ? <div className="system-empty"><Clock3 size={23}/><p>{check.message || 'No signed release is available yet.'}</p></div> : <div className="system-empty"><Clock3 size={23}/><p>Check GitHub to load the latest signed release.</p></div>}
    </div>
    {system && system.status.state !== 'idle' && <div className="admin-panel system-progress-panel">
      <div className="panel-heading"><h3>Update activity</h3><span className={'status-pill ' + (state === 'completed' ? 'status-green' : state === 'failed' ? 'status-amber' : 'status-blue')}>{state}</span></div>
      <p>{system.status.message || (state === 'completed' ? 'The platform update completed.' : state === 'failed' ? 'The update did not complete. Check the updater log.' : 'The signed package is being processed.')}</p>
      {system.status.target_version && <small>Target version: v{system.status.target_version}</small>}
      {system.status.finished_at && <small>Finished: {prettyDate(system.status.finished_at)}</small>}
      {busy && <div className="system-progress-track"><span/></div>}
    </div>}
    <div className="admin-panel system-history-panel">
      <div className="panel-heading"><h3><History size={17}/> Update history</h3></div>
      {system?.history?.length ? <div className="system-history-list">{system.history.map((item, index) => <div key={item.version + item.installed_at + index}><CheckCircle2 size={16}/><b>v{item.version}</b><span>{prettyDate(item.installed_at)}</span></div>)}</div> : <p className="system-history-empty">No updates have been installed through this panel yet.</p>}
    </div>
    <div className="system-update-footnote"><ShieldX size={15}/> Updates are accepted only when the release manifest matches the embedded Ed25519 public key and the package checksum. Your private signing key is never stored on this server.</div>
  </section>;
}
