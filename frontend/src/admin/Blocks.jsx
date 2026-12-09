import { useCallback, useEffect, useRef, useState } from 'react';
import { Building2, ExternalLink, MessageSquareQuote, Newspaper, Pencil, Plus, Trash2, UserRound } from 'lucide-react';
import { detectLang, useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { resetExtras } from '../lib/extras.js';
import { Field } from '../components/ui.jsx';
import { Bilingual, Modal, PageHead, useAdmin } from './ui.jsx';

/* Reviews, clients, team members and articles are managed the same way:
   a list, a form with one optional picture, and a "shown on the website" switch.
   Each kind is described once in KINDS and drawn by the same components. */
const KINDS = {
  reviews: {
    icon: MessageSquareQuote,
    blank: { author: '', company: '', role_ru: '', role_en: '', text_ru: '', text_en: '', rating: 5, date: '', source_url: '', order: '', published: true },
    name: (item) => item.author,
    sub: (item) => [item.role_ru || item.role_en, item.company].filter(Boolean).join(' · '),
  },
  clients: {
    icon: Building2,
    blank: { name: '', url: '', order: '', published: true },
    name: (item) => item.name,
    sub: (item) => item.url,
  },
  team: {
    icon: UserRound,
    blank: { name: '', role_ru: '', role_en: '', bio_ru: '', bio_en: '', order: '', published: true },
    name: (item) => item.name,
    sub: (item) => item.role_ru || item.role_en,
  },
  articles: {
    icon: Newspaper,
    blank: { category: 'company', title_ru: '', title_en: '', summary_ru: '', summary_en: '', body_ru: '', body_en: '', date: '', slug: '', published: true },
    name: (item) => item.title_ru || item.title_en,
    sub: (item) => [item.date, `/news/${item.slug}`].filter(Boolean).join(' · '),
  },
};

/** Picture loaded with the admin login, so hidden items can be previewed too. */
function AdminImage({ kind, item, large }) {
  const [src, setSrc] = useState('');
  const Icon = KINDS[kind].icon;
  useEffect(() => {
    let active = true;
    let objectUrl;
    setSrc('');
    if (item?.image_id) {
      api
        .photo(`/api/admin/${kind}/${item.id}/image`)
        .then((blob) => {
          if (active) {
            objectUrl = URL.createObjectURL(blob);
            setSrc(objectUrl);
          }
        })
        .catch(() => { /* keep the icon if the picture is gone */ });
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [kind, item?.id, item?.image_id]);
  return <span className={`thumb ${large ? 'thumb--lg' : ''}`}>{src ? <img src={src} alt="" /> : <Icon />}</span>;
}

function ItemForm({ kind, item, onClose, onSaved }) {
  const { t } = useI18n();
  const { fail } = useAdmin();
  const [form, setForm] = useState(() => ({ ...KINDS[kind].blank, ...(item || {}) }));
  const [imageId, setImageId] = useState(item?.image_id || '');
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  useEffect(() => {
    if (!file) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    // send only the fields this kind has
    const payload = Object.fromEntries(Object.keys(KINDS[kind].blank).map((key) => [key, form[key]]));
    payload.published = Boolean(form.published);
    if ('rating' in payload) payload.rating = Number(payload.rating) || 0;
    if ('order' in payload) {
      if (payload.order === '' || payload.order === null) delete payload.order;
      else payload.order = Number(payload.order);
    }
    try {
      const saved = item ? await api.put(`/api/admin/${kind}/${item.id}`, payload) : await api.post(`/api/admin/${kind}`, payload);
      if (file) await api.upload(`/api/admin/${kind}/${saved.id}/image`, { file });
      onSaved();
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  }

  async function removeImage() {
    try {
      await api.del(`/api/admin/${kind}/${item.id}/image`);
      setImageId('');
    } catch (error) {
      fail(error);
    }
  }

  const orderField = (
    <Field label={t('admin.blocks.order')} hint={t('admin.deps.order_hint')}>
      <input type="number" min={0} value={form.order ?? ''} onChange={set('order')} />
    </Field>
  );
  const shownSwitch = (
    <label className="switch" style={{ alignSelf: 'center' }}>
      <input type="checkbox" checked={Boolean(form.published)} onChange={(e) => setForm((f) => ({ ...f, published: e.target.checked }))} />
      {t('admin.blocks.show')}
    </label>
  );

  return (
    <Modal
      title={t(`admin.blocks.edit_${kind}`)}
      onClose={onClose}
      width={kind === 'articles' ? 860 : 680}
      footer={
        <>
          <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="block-form" className="btn btn--primary" disabled={busy}>{t('common.save')}</button>
        </>
      }
    >
      <form id="block-form" className="adm-form" onSubmit={submit}>
        {kind === 'reviews' ? (
          <>
            <div className="cols">
              <Field label={`${t('admin.blocks.author')} *`}><input value={form.author} onChange={set('author')} required maxLength={120} /></Field>
              <Field label={t('admin.blocks.company')}><input value={form.company} onChange={set('company')} maxLength={160} /></Field>
            </div>
            <Bilingual label={t('admin.blocks.role')} field="role" value={form} onChange={setForm} />
            <Bilingual label={t('admin.blocks.review_text')} field="text" value={form} onChange={setForm} textarea rows={5} />
            <div className="cols">
              <Field label={t('admin.blocks.rating')}>
                <select value={form.rating} onChange={set('rating')}>
                  <option value={0}>{t('admin.blocks.rating_none')}</option>
                  {[5, 4, 3, 2, 1].map((n) => (
                    <option key={n} value={n}>{'★'.repeat(n)}</option>
                  ))}
                </select>
              </Field>
              <Field label={t('admin.blocks.date')}><input type="date" value={form.date || ''} onChange={set('date')} /></Field>
            </div>
            <Field label={t('admin.blocks.source_url')} hint={t('admin.blocks.source_url_hint')}>
              <input type="url" value={form.source_url || ''} onChange={set('source_url')} maxLength={300} placeholder="https://" />
            </Field>
            {item?.email ? <p className="small muted">{t('admin.blocks.sender_email')}: <b>{item.email}</b></p> : null}
          </>
        ) : null}

        {kind === 'clients' ? (
          <div className="cols">
            <Field label={`${t('admin.blocks.client_name')} *`}><input value={form.name} onChange={set('name')} required maxLength={160} /></Field>
            <Field label={t('admin.blocks.url')} hint={t('admin.blocks.url_hint')}>
              <input type="url" value={form.url || ''} onChange={set('url')} maxLength={300} placeholder="https://" />
            </Field>
          </div>
        ) : null}

        {kind === 'team' ? (
          <>
            <Field label={`${t('admin.blocks.name')} *`}><input value={form.name} onChange={set('name')} required maxLength={120} /></Field>
            <Bilingual label={t('admin.blocks.role')} field="role" value={form} onChange={setForm} />
            <Bilingual label={t('admin.blocks.bio')} field="bio" value={form} onChange={setForm} textarea rows={3} />
          </>
        ) : null}

        {kind === 'articles' ? (
          <>
            <Bilingual label={t('admin.blocks.title')} field="title" value={form} onChange={setForm} required />
            <Bilingual label={t('admin.blocks.summary')} field="summary" value={form} onChange={setForm} textarea rows={2} />
            <Bilingual label={t('admin.blocks.body')} field="body" value={form} onChange={setForm} textarea rows={12} />
            <p className="small muted">{t('admin.blocks.body_hint')}</p>
            <div className="cols cols--3">
              <Field label={t('admin.blocks.category')}>
                <select value={form.category} onChange={set('category')}>
                  {['company', 'employers', 'candidates'].map((key) => (
                    <option key={key} value={key}>{t(`news.cat_${key}`)}</option>
                  ))}
                </select>
              </Field>
              <Field label={t('admin.blocks.date')}><input type="date" value={form.date || ''} onChange={set('date')} /></Field>
              <Field label={t('admin.blocks.slug')} hint={t('admin.blocks.slug_hint')}>
                <input value={form.slug || ''} onChange={set('slug')} maxLength={120} pattern="[A-Za-z0-9\-]*" />
              </Field>
            </div>
          </>
        ) : null}

        <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
          {preview ? <span className="thumb thumb--lg"><img src={preview} alt="" /></span> : <AdminImage kind={kind} item={item ? { ...item, image_id: imageId } : null} large />}
          <div style={{ flex: 1, minWidth: 220 }} className="stack">
            <Field label={t(`admin.blocks.image_${kind}`)} hint={t('admin.blocks.image_hint')}>
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => setFile(e.target.files?.[0] || null)} />
            </Field>
            {imageId && !file ? (
              <button type="button" className="btn btn--sm btn--danger" onClick={removeImage}><Trash2 />{t('admin.blocks.image_remove')}</button>
            ) : null}
          </div>
        </div>

        <div className="cols">
          {kind === 'articles' ? <span /> : orderField}
          {shownSwitch}
        </div>
      </form>
    </Modal>
  );
}

function Manager({ kind }) {
  const { t } = useI18n();
  const { notify, fail, confirm, refreshCounts } = useAdmin();
  const [items, setItems] = useState(null);
  const [dialog, setDialog] = useState(null); // { item } | null
  const mounted = useRef(true);
  const conf = KINDS[kind];

  const load = useCallback(() => {
    api
      .get(`/api/admin/${kind}`)
      .then((data) => mounted.current && setItems(data.items))
      .catch(fail);
  }, [kind, fail]);

  useEffect(() => {
    mounted.current = true;
    setItems(null);
    load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  function changed(message) {
    resetExtras(); // the public pages pick up the change on their next load
    notify(message);
    load();
    refreshCounts();
  }

  async function toggle(item) {
    try {
      await api.put(`/api/admin/${kind}/${item.id}`, { published: !item.published });
      changed(t('common.saved'));
    } catch (error) {
      fail(error);
    }
  }

  async function remove(item) {
    if (!(await confirm(t('admin.blocks.delete_confirm', { name: conf.name(item) || '—' })))) return;
    try {
      await api.del(`/api/admin/${kind}/${item.id}`);
      changed(t('admin.common.deleted'));
    } catch (error) {
      fail(error);
    }
  }

  return (
    <div className="adm-card">
      <div className="adm-card__head">
        <h2>{kind === 'articles' ? t('admin.nav.news') : t(`admin.blocks.tab_${kind}`)}</h2>
        <button type="button" className="btn btn--sm btn--primary" onClick={() => setDialog({ item: null })}>
          <Plus />
          {t(`admin.blocks.add_${kind}`)}
        </button>
      </div>
      {!items ? <div className="adm-empty">{t('common.loading')}</div> : null}
      {items && !items.length ? <div className="adm-empty">{t('admin.blocks.empty')}</div> : null}
      {items?.length ? (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <tbody>
              {items.map((item) => (
                <tr key={item.id}>
                  <td>
                    <div className="who">
                      <AdminImage kind={kind} item={item} />
                      <div>
                        <b>{conf.name(item) || '—'}</b>
                        <small>{conf.sub(item) || ' '}</small>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="row" style={{ gap: 6 }}>
                      {item.status === 'new' ? <span className="badge badge--gold">{t('admin.blocks.from_site')}</span> : null}
                      {item.demo ? <span className="badge badge--blue">{t('common.demo')}</span> : null}
                      {kind === 'reviews' && item.rating ? <span className="badge badge--grey">{'★'.repeat(item.rating)}</span> : null}
                      {kind === 'articles' ? <span className="badge badge--grey">{t(`news.cat_${item.category || 'company'}`)}</span> : null}
                    </span>
                  </td>
                  <td>
                    <label className="switch">
                      <input type="checkbox" checked={Boolean(item.published)} onChange={() => toggle(item)} aria-label={t('admin.blocks.show')} />
                      <span className={`badge ${item.published ? 'badge--green' : 'badge--grey'}`}>{item.published ? t('admin.blocks.shown') : t('admin.blocks.hidden')}</span>
                    </label>
                  </td>
                  <td>
                    <div className="acts">
                      {kind === 'articles' && item.published ? (
                        <a className="icon-btn" href={`/${detectLang()}/news/${item.slug}`} target="_blank" rel="noreferrer" title={t('admin.blocks.open')} aria-label={t('admin.blocks.open')}><ExternalLink /></a>
                      ) : null}
                      <button type="button" className="icon-btn" title={t('common.edit')} aria-label={t('common.edit')} onClick={() => setDialog({ item })}><Pencil /></button>
                      <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => remove(item)}><Trash2 /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {dialog ? (
        <ItemForm
          kind={kind}
          item={dialog.item}
          onClose={() => setDialog(null)}
          onSaved={() => {
            setDialog(null);
            changed(t('common.saved'));
          }}
        />
      ) : null}
    </div>
  );
}

const TRUST_TABS = ['reviews', 'clients', 'team'];

/** Admin → Reviews, clients, team */
export function TrustPage() {
  const { t } = useI18n();
  const { counts } = useAdmin();
  const [tab, setTab] = useState('reviews');
  return (
    <>
      <PageHead title={t('admin.nav.trust')} text={t('admin.blocks.lead_trust')} />
      <div className="tabs" role="tablist" style={{ marginBottom: 18 }}>
        {TRUST_TABS.map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
            {t(`admin.blocks.tab_${key}`)}
            {key === 'reviews' && counts.reviews_new ? ` · ${counts.reviews_new}` : ''}
          </button>
        ))}
      </div>
      <Manager key={tab} kind={tab} />
    </>
  );
}

/** Admin → News & articles */
export function NewsPage() {
  const { t } = useI18n();
  return (
    <>
      <PageHead title={t('admin.nav.news')} text={t('admin.blocks.lead_news')} />
      <Manager kind="articles" />
    </>
  );
}
