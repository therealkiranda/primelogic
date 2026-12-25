import { FormEvent, ReactNode, useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';

type Row = Record<string, any>;
export type ManagePage = 'products' | 'orders' | 'customers' | 'licenses' | 'support' | 'security';
const endpoint: Record<ManagePage, string> = { products: '/admin/products', orders: '/admin/orders', customers: '/admin/customers', licenses: '/admin/licenses', support: '/admin/tickets', security: '/admin/audit-logs' };
const day = (v?: string) => v ? new Date(v).toLocaleDateString() : '—';
const blank = { name: '', slug: '', category: '', summary: '', description: '', features: '', price_npr: '', price_usd: '', billing: 'yearly', deployment: 'both', version: '', status: 'draft', featured: false, activation_limit: 1, maintenance_months: 12 };
const btn = 'button button-outline button-small';

export function AdminManage({ page }: { page: ManagePage }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [pageNo, setPageNo] = useState(1);
  const [last, setLast] = useState(1);
  const [filter, setFilter] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState<Row | null>(null);
  const [keys, setKeys] = useState<string[]>([]);
  const [customers, setCustomers] = useState<Row[]>([]);
  const [products, setProducts] = useState<Row[]>([]);

  const load = useCallback(async () => {
    setBusy(true);
    try { const r = await api.get<Row>(`${endpoint[page]}?page=${pageNo}`); setRows(r.data); setLast(r.last_page); }
    catch (e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  }, [page, pageNo]);
  useEffect(() => { void load(); }, [load]);

  const run = async (job: () => Promise<unknown>, done: string) => {
    setBusy(true); setMsg('');
    try { await job(); setForm(null); await load(); setMsg(done); }
    catch (e) { setMsg((e as Error).message); }
    finally { setBusy(false); }
  };
  const field = (key: string, label: string, type = 'text', options?: (string | [number, string])[]) => <label key={key}>{label}
    {options ? <select required value={form![key] ?? ''} onChange={e => setForm({ ...form!, [key]: e.target.value })}><option value="">Select…</option>{options.map(o => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>)}</select>
      : type === 'area' ? <textarea rows={4} value={form![key] ?? ''} onChange={e => setForm({ ...form!, [key]: e.target.value })} />
      : <input type={type} step="any" value={form![key] ?? ''} onChange={e => setForm({ ...form!, [key]: e.target.value })} />}
  </label>;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const f = form!;
    if (page === 'products') {
      const body = { ...f, features: String(f.features || '').split('\n').map(x => x.trim()).filter(Boolean) };
      void run(() => f.id ? api.put(`/admin/products/${f.id}`, body) : api.post('/admin/products', body), 'Product saved.');
    } else if (page === 'support') {
      void run(() => api.put(`/admin/tickets/${f.id}`, { admin_reply: f.admin_reply, status: f.status }), 'Reply saved.');
    } else {
      void run(async () => { const r = await api.post<Row>('/admin/licenses', { ...f, expires_at: f.expires_at || null }); setKeys([r.license_key]); }, 'Licence issued.');
    }
  };

  const updateOrder = (id: number, body: Row) => run(async () => {
    const r = await api.put<Row>(`/admin/orders/${id}`, body);
    setKeys((r.issued_licenses || []).map((l: Row) => `${l.product}: ${l.license_key}`));
  }, 'Order updated.');

  const openIssue = async () => {
    try {
      const all = async (path: string) => { let out: Row[] = [], p = 1, end = 1; do { const r = await api.get<Row>(`${path}?page=${p}`); out = out.concat(r.data); end = r.last_page; } while (++p <= end); return out; };
      setCustomers(await all('/admin/customers')); setProducts(await all('/admin/products'));
      setForm({ user_id: '', product_id: '', type: 'perpetual', activation_limit: 1, expires_at: '' });
    } catch (e) { setMsg((e as Error).message); }
  };

  const table: Record<ManagePage, [string[], (r: Row) => ReactNode[]]> = {
    products: [['Product', 'NPR', 'USD', 'Status', ''], r => [r.name, r.price_npr ?? 'Quote', r.price_usd ?? 'Quote', r.status, <button className={btn} onClick={() => setForm({ ...r, features: (r.features || []).join('\n') })}>Edit</button>]],
    orders: [['Order', 'Customer', 'Items', 'Total', 'Payment', 'Status'], r => [r.number, r.user?.email, r.items?.map((i: Row) => `${i.product_name} × ${i.quantity}`).join(', '), `${r.currency} ${r.total}`,
      <select disabled={busy} value={r.payment_status} onChange={e => { if (window.confirm(`Set payment to ${e.target.value}?`)) void updateOrder(r.id, { payment_status: e.target.value }); }}>{['unpaid', 'pending', 'paid', 'failed', 'refunded'].map(x => <option key={x}>{x}</option>)}</select>,
      <select disabled={busy} value={r.status} onChange={e => void updateOrder(r.id, { status: e.target.value })}>{['pending', 'processing', 'fulfilled', 'cancelled', 'refunded'].map(x => <option key={x}>{x}</option>)}</select>]],
    customers: [['Name', 'Email', 'Company', 'Status', 'Joined', ''], r => [r.name, r.email, r.company || '—', r.status, day(r.created_at), <button className={btn} disabled={busy} onClick={() => { const status = r.status === 'active' ? 'suspended' : 'active'; if (window.confirm((status === 'suspended' ? 'Suspend' : 'Reactivate') + ' this customer account?')) void run(() => api.put(`/admin/customers/${r.id}`, { status }), `Customer ${status === 'active' ? 'reactivated' : 'suspended'}.`); }}>{r.status === 'active' ? 'Suspend' : 'Reactivate'}</button>]],
    licenses: [['Key', 'Customer', 'Product', 'Type', 'Expiry', 'Domains', 'Status', ''], r => [r.key_prefix + '…', r.user?.email, r.product?.name, r.type, day(r.expires_at), r.activations?.map((a: Row) => a.domain).join(', ') || '—', r.status,
      r.status === 'active' && <button className={btn} disabled={busy} onClick={() => { if (window.confirm('Revoke this licence?')) void run(() => api.put(`/admin/licenses/${r.id}/revoke`, {}), 'Licence revoked.'); }}>Revoke</button>]],
    support: [['#', 'From', 'Subject', 'Status', ''], r => [r.id, r.user?.email || 'Website visitor', r.subject, r.status, <button className={btn} onClick={() => setForm({ ...r, admin_reply: r.admin_reply || '', status: 'answered' })}>Open</button>]],
    security: [['When', 'User', 'Action', 'IP'], r => [new Date(r.created_at).toLocaleString(), r.user?.email || '—', r.action, r.ip_address]],
  };
  const [heads, cells] = table[page];
  const shown = rows.filter(r => JSON.stringify(r).toLowerCase().includes(filter.toLowerCase()));
  const exportCsv = () => {
    const cols = page === 'orders' ? ['number', 'currency', 'total', 'status', 'payment_status', 'created_at'] : ['name', 'email', 'company', 'status', 'created_at'];
    const safe = (v: unknown) => { const s = String(v ?? ''); return `"${(/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""')}"`; };
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([[cols.join(','), ...shown.map(r => cols.map(c => safe(r[c])).join(','))].join('\n')], { type: 'text/csv' }));
    a.download = `${page}.csv`; a.click(); URL.revokeObjectURL(a.href);
  };

  return <>
    <div className="admin-toolbar">
      <input className="admin-filter" placeholder="Filter this page" value={filter} onChange={e => setFilter(e.target.value)} />
      {page === 'products' && <button className="button button-primary button-small" onClick={() => setForm({ ...blank })}>Add product</button>}
      {page === 'licenses' && <button className="button button-primary button-small" onClick={() => void openIssue()}>Issue licence</button>}
      {(page === 'orders' || page === 'customers') && <button className={btn} onClick={exportCsv}>Export CSV</button>}
    </div>
    {msg && <div className="inline-notice" role="status">{msg}</div>}
    {keys.length > 0 && <div className="admin-panel"><b>Copy now. Keys are shown only once.</b>{keys.map(k => <p key={k}><code>{k}</code></p>)}<button className={btn} onClick={() => void navigator.clipboard.writeText(keys.join('\n'))}>Copy</button> <button className={btn} onClick={() => setKeys([])}>Close</button></div>}
    {form && <form className="admin-panel profile-form" onSubmit={submit}>
      {page === 'products' && <>{field('name', 'Name')}{field('slug', 'Slug')}{field('category', 'Category')}{field('summary', 'Summary')}{field('description', 'Description', 'area')}{field('features', 'Features (one per line)', 'area')}{field('price_npr', 'Price NPR', 'number')}{field('price_usd', 'Price USD', 'number')}{field('billing', 'Billing', 'text', ['one-time', 'monthly', 'yearly'])}{field('deployment', 'Deployment', 'text', ['self-hosted', 'saas', 'both'])}{field('version', 'Version')}{field('status', 'Status', 'text', ['draft', 'published', 'archived'])}{field('activation_limit', 'Activation limit', 'number')}{field('maintenance_months', 'Maintenance months', 'number')}</>}
      {page === 'support' && <><h3>{form.subject}</h3><p style={{ whiteSpace: 'pre-wrap' }}>{form.message}</p>{field('admin_reply', 'Reply (shown to the customer, not emailed)', 'area')}{field('status', 'Status', 'text', ['open', 'in_progress', 'answered', 'closed'])}</>}
      {page === 'licenses' && <>{field('user_id', 'Customer', 'text', customers.map(c => [c.id, c.email] as [number, string]))}{field('product_id', 'Product', 'text', products.map(p => [p.id, p.name] as [number, string]))}{field('type', 'Type', 'text', ['perpetual', 'subscription'])}{field('activation_limit', 'Activation limit', 'number')}{field('expires_at', 'Expires (blank = never)', 'date')}</>}
      <button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button> <button type="button" className={btn} onClick={() => setForm(null)}>Cancel</button>
    </form>}
    <div className="admin-panel admin-table-wrap"><div className="table-scroll"><table>
      <thead><tr>{heads.map(h => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{shown.length ? shown.map(r => <tr key={r.id}>{cells(r).map((c, i) => <td key={i}>{c}</td>)}</tr>) : <tr><td colSpan={heads.length}>{busy ? 'Loading…' : 'No records.'}</td></tr>}</tbody>
    </table></div></div>
    {last > 1 && <div className="admin-toolbar"><button className={btn} disabled={pageNo <= 1} onClick={() => setPageNo(pageNo - 1)}>Previous</button><span>{pageNo} / {last}</span><button className={btn} disabled={pageNo >= last} onClick={() => setPageNo(pageNo + 1)}>Next</button></div>}
  </>;
}
