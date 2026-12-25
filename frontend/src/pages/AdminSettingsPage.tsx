import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, LoaderCircle, Save, Settings2, AlertCircle, RotateCcw, Info } from 'lucide-react';
import { api } from '../lib/api';
import { SystemUpdates } from '../components/SystemUpdates';

type FieldValue = string | number | boolean | string[];
type SettingSection = { title: string; description: string; defaults: Record<string, FieldValue> };

const sections: Record<string, SettingSection> = {
  general: { title: 'General settings', description: 'Manage your public brand identity, contact information and regional preferences.', defaults: {'brand.name':'Prime Logic','brand.legal_name':'Divine Skill Development Hub Pvt. Ltd.','brand.tagline':"Building Tomorrow's Digital World.",'brand.email':'info@primelogic.com.np','brand.phone':'','brand.address':'','regional.timezone':'Asia/Kathmandu','regional.currency':'NPR'} },
  commerce: { title: 'Commerce settings', description: 'Configure checkout defaults, supported currencies, tax and invoice details.', defaults: {'commerce.default_currency':'NPR','commerce.supported_currencies':['NPR','USD'],'commerce.tax_enabled':false,'commerce.tax_rate':0,'commerce.invoice_prefix':'PL-','commerce.manual_payment_enabled':true,'commerce.bank_details':''} },
  licensing: { title: 'Licensing settings', description: 'Set the default activation policy and software update channel.', defaults: {'licensing.default_activation_limit':1,'licensing.staging_activations':1,'licensing.grace_period_days':7,'licensing.update_channel':'stable','licensing.domain_lock_enabled':true} },
  email: { title: 'Email settings', description: 'Set the sender identity shown in platform emails. Mail server credentials are configured on the server.', defaults: {'mail.from_name':'Prime Logic','mail.from_address':'info@primelogic.com.np','mail.reply_to':'info@primelogic.com.np','mail.support_address':'info@primelogic.com.np'} },
  integrations: { title: 'Integrations', description: 'Configure public integration IDs and non-secret integration options.', defaults: {'integrations.cloudflare_enabled':false,'integrations.analytics_id':'','integrations.payment_provider':'manual','integrations.webhook_url':''} },
  access: { title: 'Access policies', description: 'Configure platform access preferences. Security enforcement remains server-side.', defaults: {'security.session_lifetime':120,'security.admin_mfa_required':false,'security.login_attempt_limit':8,'security.audit_retention_days':365} }
};

type SettingResponse = Record<string, { value?: unknown } | unknown>;

const labels: Record<string, string> = {
  'brand.name':'Website name','brand.legal_name':'Registered legal name','brand.tagline':'Tagline','brand.email':'Public email address','brand.phone':'Contact phone number','brand.address':'Business address',
  'regional.timezone':'Time zone','regional.currency':'Default currency','commerce.default_currency':'Checkout currency','commerce.supported_currencies':'Accepted currencies','commerce.tax_enabled':'Enable tax','commerce.tax_rate':'Tax rate (%)','commerce.invoice_prefix':'Invoice number prefix','commerce.manual_payment_enabled':'Enable bank transfer payments','commerce.bank_details':'Bank transfer instructions',
  'licensing.default_activation_limit':'Production activations per licence','licensing.staging_activations':'Staging activations per licence','licensing.grace_period_days':'Offline grace period (days)','licensing.update_channel':'Release update channel','licensing.domain_lock_enabled':'Lock licence to domain',
  'mail.from_name':'Sender name','mail.from_address':'Sender email','mail.reply_to':'Reply-to email','mail.support_address':'Support email',
  'integrations.cloudflare_enabled':'Enable Cloudflare integration','integrations.analytics_id':'Analytics measurement ID','integrations.payment_provider':'Payment provider','integrations.webhook_url':'Webhook URL',
  'security.session_lifetime':'Session lifetime (minutes)','security.admin_mfa_required':'Require administrator MFA','security.login_attempt_limit':'Maximum login attempts','security.audit_retention_days':'Audit log retention (days)'
};

const help: Record<string, string> = {
  'commerce.supported_currencies':'Separate multiple currencies with commas, for example NPR, USD.',
  'commerce.tax_rate':'Enter a percentage, not a decimal fraction.',
  'commerce.bank_details':'These instructions are shown to customers during manual checkout. Do not enter passwords or private API keys.',
  'licensing.default_activation_limit':'Maximum number of active production domains for a newly issued licence.',
  'licensing.staging_activations':'Allowed staging activations for each licence.',
  'integrations.webhook_url':'Use an HTTPS endpoint you control.',
  'security.session_lifetime':'Changing this value does not replace server-side session configuration.'
};

function prettyLabel(key: string) {
  return labels[key] || key.split('.').pop()!.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

function normalizeValue(value: unknown): FieldValue {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') return value;
  return value == null ? '' : String(value);
}

export function AdminSettingsPage() {
  const { section = 'general' } = useParams();
  const current = sections[section];
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError(''); setNotice('');
    try {
      const response = await api.get<SettingResponse>('/admin/settings');
      const next: Record<string, FieldValue> = {};
      Object.entries(response || {}).forEach(([key, item]) => {
        const wrapped = item as { value?: unknown };
        const stored = wrapped && typeof wrapped === 'object' && 'value' in wrapped ? wrapped.value : item;
        const unwrapped = stored && typeof stored === 'object' && !Array.isArray(stored) && 'value' in stored
          ? (stored as { value: unknown }).value : stored;
        next[key] = normalizeValue(unwrapped);
      });
      setValues({ ...current!.defaults, ...Object.fromEntries(Object.entries(next).filter(([key]) => key in current!.defaults)) });
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load settings.'); }
    finally { setLoading(false); }
  }, [current]);

  useEffect(() => { if (section === 'updates' || !current) return; void load(); }, [section, current, load]);

  const change = (key: string, value: FieldValue) => setValues(previous => ({ ...previous, [key]: value }));

  const save = async () => {
    setError(''); setNotice('');
    const settings: Record<string, FieldValue> = {};
    try {
      Object.keys(current!.defaults).forEach(key => {
        const value = values[key] ?? current!.defaults[key];
        if (typeof current!.defaults[key] === 'number') {
          const number = Number(value);
          if (!Number.isFinite(number) || number < 0) throw new Error(prettyLabel(key) + ' must be a valid non-negative number.');
          settings[key] = number;
        } else if (Array.isArray(current!.defaults[key])) {
          settings[key] = typeof value === 'string' ? value.split(',').map(item => item.trim().toUpperCase()).filter(Boolean) : value as string[];
        } else settings[key] = value;
      });
    } catch (e) { setError(e instanceof Error ? e.message : 'Please check the entered values.'); return; }
    setSaving(true);
    try { await api.put('/admin/settings', { settings }); setValues(previous => ({ ...previous, ...settings })); setNotice('Your settings have been saved.'); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save settings.'); }
    finally { setSaving(false); }
  };

  if (section === 'updates') return <SystemUpdates/>;
  if (!current) return <div className="admin-panel"><h2>Settings section not found</h2><Link to="/admin/settings">Return to settings</Link></div>;

  return <section className="admin-settings-section">
    <div className="admin-page-heading settings-page-heading">
      <div><span className="eyebrow"><i/> PLATFORM SETTINGS</span><h1>{current.title}</h1><p>{current.description}</p></div>
      <Link className="button button-outline button-small" to="/admin/settings"><ArrowLeft size={15}/> All settings</Link>
    </div>
    <div className="admin-panel settings-editor">
      <div className="panel-heading"><div className="settings-panel-title"><span className="settings-panel-icon"><Settings2 size={18}/></span><div><h3>Preferences</h3><p>Changes apply to the relevant platform features.</p></div></div><button className="button button-outline button-small" onClick={() => void load()} disabled={loading || saving}><RotateCcw size={14}/> Reload</button></div>
      {error && <div className="system-update-alert is-error"><AlertCircle size={17}/>{error}</div>}
      {notice && <div className="system-update-alert is-success"><CheckCircle2 size={17}/>{notice}</div>}
      {loading ? <div className="settings-loading"><LoaderCircle className="spin"/> Loading your settings…</div> : <div className="settings-fields">
        {Object.entries(current.defaults).map(([key, fallback]) => {
          const value = values[key] ?? fallback;
          const isBoolean = typeof fallback === 'boolean';
          const isNumber = typeof fallback === 'number';
          const isArray = Array.isArray(fallback);
          const isLongText = ['commerce.bank_details','brand.address'].includes(key);
          const selectOptions: Record<string, string[]> = {
            'regional.currency':['NPR','USD'],
            'commerce.default_currency':['NPR','USD'],
            'licensing.update_channel':['stable','beta'],
            'integrations.payment_provider':['manual','paddle','stripe']
          };
          return <div className={`settings-field ${isBoolean ? 'settings-field-toggle' : ''}`} key={key}>
            <div className="settings-field-copy"><label htmlFor={`setting-${key}`}>{prettyLabel(key)}</label>{help[key] && <small>{help[key]}</small>}</div>
            {isBoolean ? <label className="settings-switch" htmlFor={`setting-${key}`}><input id={`setting-${key}`} type="checkbox" checked={Boolean(value)} onChange={e=>change(key,e.target.checked)}/><span/><b>{value ? 'Enabled' : 'Disabled'}</b></label>
            : isArray ? <input id={`setting-${key}`} type="text" value={Array.isArray(value) ? value.join(', ') : String(value)} onChange={e=>change(key,e.target.value)} placeholder="NPR, USD"/>
            : selectOptions[key] ? <select id={`setting-${key}`} value={String(value)} onChange={e=>change(key,e.target.value)}>{selectOptions[key].map(option=><option key={option} value={option}>{option}</option>)}</select>
            : isLongText || key.endsWith('_url') ? <textarea id={`setting-${key}`} rows={isLongText ? 4 : 2} value={String(value)} onChange={e=>change(key,e.target.value)} placeholder={key.endsWith('_url') ? 'https://example.com/webhook' : ''}/>
            : <input id={`setting-${key}`} type={isNumber ? 'number' : key.endsWith('.email') || key.endsWith('_address') ? 'email' : 'text'} min={isNumber ? 0 : undefined} step={isNumber ? 'any' : undefined} value={String(value)} onChange={e=>change(key,isNumber ? (e.target.value === '' ? '' : Number(e.target.value)) : e.target.value)} />}
          </div>;
        })}
      </div>}
      <div className="settings-editor-actions"><button className="button button-primary" onClick={()=>void save()} disabled={loading || saving}>{saving?<LoaderCircle className="spin" size={16}/>:<Save size={16}/>} Save changes</button><button className="button button-outline" onClick={()=>void load()} disabled={loading || saving}>Discard changes</button></div>
    </div>
    <div className="admin-note"><Info size={17}/> Sensitive credentials, mail passwords, signing keys and private API tokens belong in protected server environment variables, never in website settings.</div>
  </section>;
}
