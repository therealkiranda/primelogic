import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, LoaderCircle, Save, Settings2, AlertCircle } from 'lucide-react';
import { api } from '../lib/api';
import { SystemUpdates } from '../components/SystemUpdates';

const sections: Record<string, { title: string; description: string; defaults: Record<string, unknown> }> = {
  general: { title: 'General settings', description: 'Brand identity, contact details and regional defaults.', defaults: {'brand.name':'Prime Logic','brand.legal_name':'Divine Skill Development Hub Pvt. Ltd.','brand.tagline':"Building Tomorrow's Digital World.",'brand.email':'info@primelogic.com.np','brand.phone':'','brand.address':'','regional.timezone':'Asia/Kathmandu','regional.currency':'NPR'} },
  commerce: { title: 'Commerce settings', description: 'Currency, tax, checkout and invoice defaults.', defaults: {'commerce.default_currency':'NPR','commerce.supported_currencies':['NPR','USD'],'commerce.tax_enabled':false,'commerce.tax_rate':0,'commerce.invoice_prefix':'PL-','commerce.manual_payment_enabled':true,'commerce.bank_details':''} },
  licensing: { title: 'Licensing settings', description: 'License policy, activation limits and update channels.', defaults: {'licensing.default_activation_limit':1,'licensing.staging_activations':1,'licensing.grace_period_days':7,'licensing.update_channel':'stable','licensing.domain_lock_enabled':true} },
  email: { title: 'Email settings', description: 'Sender identity and mail delivery configuration. Keep credentials in server environment variables.', defaults: {'mail.from_name':'Prime Logic','mail.from_address':'info@primelogic.com.np','mail.reply_to':'info@primelogic.com.np','mail.support_address':'info@primelogic.com.np'} },
  integrations: { title: 'Integrations', description: 'Public integration identifiers and feature toggles. Store private API secrets in server environment variables, not here.', defaults: {'integrations.cloudflare_enabled':false,'integrations.analytics_id':'','integrations.payment_provider':'manual','integrations.webhook_url':''} },
  access: { title: 'Access policies', description: 'Administrative access policy preferences. Enforcement must remain server-side.', defaults: {'security.session_lifetime':120,'security.admin_mfa_required':false,'security.login_attempt_limit':8,'security.audit_retention_days':365} }
};

type SettingResponse = Record<string, { value?: unknown } | unknown>;

export function AdminSettingsPage() {
  const { section = 'general' } = useParams();
  const current = sections[section];
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [raw, setRaw] = useState('{}');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotice('');
    try {
      const response = await api.get<SettingResponse>('/admin/settings');
      const next: Record<string, unknown> = {};
      Object.entries(response || {}).forEach(([key, item]) => {
        const wrapped = item as { value?: unknown };
        const stored = wrapped && typeof wrapped === 'object' && 'value' in wrapped ? wrapped.value : item;
        next[key] = stored && typeof stored === 'object' && !Array.isArray(stored) && 'value' in stored
          ? (stored as { value: unknown }).value
          : stored;
      });
      const filtered = current ? { ...current.defaults, ...Object.fromEntries(Object.entries(next).filter(([key]) => key in current.defaults)) } : next;
      setValues(filtered);
      setRaw(JSON.stringify(filtered, null, 2));
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load settings.'); }
    finally { setLoading(false); }
  }, [current]);

  useEffect(() => { if (section === 'updates') return; if (!current) { setLoading(false); return; } void load(); }, [section, current, load]);

  const save = async () => {
    setError(''); setNotice('');
    let parsed: Record<string, unknown>;
    try {
      const value = JSON.parse(raw);
      if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error('Settings must be a JSON object.');
      parsed = value as Record<string, unknown>;
      if (Object.keys(parsed).some(key => !/^[a-z][a-z0-9_.-]{1,100}$/.test(key))) throw new Error('A setting key has an invalid format.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Invalid JSON.'); return; }
    setSaving(true);
    try { await api.put('/admin/settings', { settings: parsed }); setValues(parsed); setNotice('Settings saved successfully.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save settings.'); }
    finally { setSaving(false); }
  };

  if (section === 'updates') return <SystemUpdates/>;
  if (!current) return <div className="admin-panel"><h2>Settings section not found</h2><Link to="/admin/settings">Return to settings</Link></div>;

  return <section className="admin-settings-section">
    <div className="admin-page-heading"><div><span className="eyebrow"><i/> PLATFORM SETTINGS</span><h1>{current.title}</h1><p>{current.description}</p></div><Link className="button button-outline button-small" to="/admin/settings"><ArrowLeft size={15}/> All settings</Link></div>
    <div className="admin-panel settings-editor">
      <div className="panel-heading"><h3><Settings2 size={17}/> Configuration values</h3><button className="button button-outline button-small" onClick={() => void load()} disabled={loading || saving}>Reload</button></div>
      <p className="settings-help">Edit the JSON object below. Values are stored in the Laravel settings table. Application behaviour changes only for options consumed by the corresponding backend/frontend feature. Keep credentials and private secrets in server environment variables.</p>
      {error && <div className="system-update-alert is-error"><AlertCircle size={17}/>{error}</div>}
      {notice && <div className="system-update-alert is-success"><CheckCircle2 size={17}/>{notice}</div>}
      {loading ? <div className="settings-loading"><LoaderCircle className="spin"/> Loading settings…</div> : <textarea className="settings-json-editor" spellCheck={false} value={raw} onChange={e=>setRaw(e.target.value)} aria-label={`${current.title} JSON configuration`} />}
      <div className="settings-editor-actions"><button className="button button-primary" onClick={()=>void save()} disabled={loading || saving}>{saving?<LoaderCircle className="spin" size={16}/>:<Save size={16}/>} Save settings</button><button className="button button-outline" onClick={()=>setRaw(JSON.stringify(values,null,2))} disabled={loading || saving}>Discard changes</button></div>
    </div>
    <div className="admin-note"><AlertCircle size={17}/> Payment credentials, mail passwords, signing keys and private tokens must be configured as protected server environment variables. Do not paste secrets into this editor.</div>
  </section>;
}
