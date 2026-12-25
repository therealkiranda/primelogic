import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ArrowLeft, FilePlus2, RefreshCw, Save } from 'lucide-react';
import { api } from '../lib/api';

type SitePage = {
  id: number;
  slug: string;
  title: string;
  content: Record<string, unknown> | null;
  meta_title: string | null;
  meta_description: string | null;
  status: 'draft' | 'published';
  created_at?: string;
  updated_at?: string;
};

type EditorState = {
  id?: number;
  slug: string;
  title: string;
  content: string;
  meta_title: string;
  meta_description: string;
  status: 'draft' | 'published';
};

const emptyEditor = (): EditorState => ({
  slug: '',
  title: '',
  content: '{\n  "sections": []\n}',
  meta_title: '',
  meta_description: '',
  status: 'draft',
});

export function CmsManager() {
  const [pages, setPages] = useState<SitePage[]>([]);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadPages = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await api.get<SitePage[]>('/admin/pages');
      setPages(Array.isArray(result) ? result : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to load CMS pages.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadPages(); }, [loadPages]);

  const editPage = (page: SitePage) => {
    setNotice('');
    setError('');
    setEditor({
      id: page.id,
      slug: page.slug,
      title: page.title,
      content: JSON.stringify(page.content ?? { sections: [] }, null, 2),
      meta_title: page.meta_title ?? '',
      meta_description: page.meta_description ?? '',
      status: page.status,
    });
  };

  const savePage = async (event: FormEvent) => {
    event.preventDefault();
    if (!editor) return;
    setSaving(true);
    setNotice('');
    setError('');
    let parsedContent: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(editor.content || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Page content must be a JSON object.');
      }
      parsedContent = parsed as Record<string, unknown>;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Page content contains invalid JSON.');
      setSaving(false);
      return;
    }

    const payload = {
      slug: editor.slug.trim(),
      title: editor.title.trim(),
      content: parsedContent,
      meta_title: editor.meta_title.trim() || null,
      meta_description: editor.meta_description.trim() || null,
      status: editor.status,
    };

    try {
      if (editor.id) {
        await api.put(`/admin/pages/${editor.id}`, payload);
        setNotice('Page updated successfully.');
      } else {
        await api.post('/admin/pages', payload);
        setNotice('Page created successfully.');
      }
      setEditor(null);
      await loadPages();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to save this page.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="cms-manager">
      <div className="admin-toolbar">
        <div>
          <h3>Pages &amp; sections</h3>
          <p>Manage website pages using the Prime Logic Laravel content API.</p>
        </div>
        <div className="cms-manager-actions">
          <button type="button" className="button button-outline button-small" onClick={() => void loadPages()} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button type="button" className="button button-primary button-small" onClick={() => { setError(''); setNotice(''); setEditor(emptyEditor()); }}>
            <FilePlus2 size={15} /> Create page
          </button>
        </div>
      </div>

      {notice && <div className="inline-notice" role="status">{notice}</div>}
      {error && <div className="inline-notice" role="alert">{error}</div>}

      {editor && (
        <form className="admin-panel profile-form cms-editor" onSubmit={savePage}>
          <div className="panel-heading">
            <h3>{editor.id ? 'Edit page' : 'Create page'}</h3>
            <button type="button" className="button button-outline button-small" onClick={() => setEditor(null)}>
              <ArrowLeft size={14} /> Back to pages
            </button>
          </div>
          <label>Page title
            <input required maxLength={190} value={editor.title} onChange={e => setEditor({ ...editor, title: e.target.value })} />
          </label>
          <label>URL slug
            <input required maxLength={150} pattern="[A-Za-z0-9_-]+" value={editor.slug} onChange={e => setEditor({ ...editor, slug: e.target.value })} placeholder="about-us" />
          </label>
          <label>Page content (JSON)
            <textarea required rows={12} spellCheck={false} value={editor.content} onChange={e => setEditor({ ...editor, content: e.target.value })} />
            <small>Store page sections as a JSON object. Example: {"{ \"sections\": [] }"}.</small>
          </label>
          <label>SEO title
            <input maxLength={190} value={editor.meta_title} onChange={e => setEditor({ ...editor, meta_title: e.target.value })} />
          </label>
          <label>SEO description
            <textarea rows={3} maxLength={320} value={editor.meta_description} onChange={e => setEditor({ ...editor, meta_description: e.target.value })} />
          </label>
          <label>Publication status
            <select value={editor.status} onChange={e => setEditor({ ...editor, status: e.target.value as EditorState['status'] })}>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
            </select>
          </label>
          <div className="cms-manager-actions">
            <button className="button button-primary" disabled={saving}>
              <Save size={15} /> {saving ? 'Saving…' : 'Save page'}
            </button>
            <button type="button" className="button button-outline" onClick={() => setEditor(null)} disabled={saving}>Cancel</button>
          </div>
        </form>
      )}

      <div className="admin-panel admin-table-wrap">
        <div className="table-scroll">
          <table>
            <thead><tr><th>Page</th><th>URL</th><th>Status</th><th>Last updated</th><th /></tr></thead>
            <tbody>
              {pages.map(page => (
                <tr key={page.id}>
                  <td><strong>{page.title}</strong></td>
                  <td><code>/{page.slug}</code></td>
                  <td><span className={`status-pill ${page.status === 'published' ? 'status-green' : ''}`}>{page.status}</span></td>
                  <td>{page.updated_at ? new Date(page.updated_at).toLocaleString() : '—'}</td>
                  <td><button type="button" className="button button-outline button-small" onClick={() => editPage(page)}>Edit</button></td>
                </tr>
              ))}
              {!loading && pages.length === 0 && <tr><td colSpan={5}>No CMS pages yet. Create your first page.</td></tr>}
              {loading && <tr><td colSpan={5}>Loading pages…</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
      <p className="form-note">Page records are saved through the authenticated Laravel admin API. Deletion and visual section editing are not exposed by the current backend API.</p>
    </section>
  );
}
