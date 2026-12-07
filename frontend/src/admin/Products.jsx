import { useCallback, useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { Field, PRODUCT_ICONS, ProductIcon } from '../components/ui.jsx';
import { Bilingual, Modal, PageHead, useAdmin } from './ui.jsx';

/** Image of a category or product, loaded with the admin login so that
    pictures of hidden items can be previewed too. */
function AdminImage({ path, imageId, icon, large }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl;
    setSrc('');
    if (imageId) {
      api
        .photo(path)
        .then((blob) => {
          if (active) {
            objectUrl = URL.createObjectURL(blob);
            setSrc(objectUrl);
          }
        })
        .catch(() => { /* keep the icon if the image is gone */ });
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path, imageId]);
  return (
    <span className={`thumb ${large ? 'thumb--lg' : ''}`}>
      {src ? <img src={src} alt="" /> : <ProductIcon name={icon} />}
    </span>
  );
}

/** Photo picker used in both forms: current photo, new file, remove. */
function ImageField({ path, imageId, icon, file, onFile, onRemove }) {
  const { t } = useI18n();
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file) {
      setPreview('');
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <div className="row" style={{ gap: 16, alignItems: 'flex-start' }}>
      {preview ? (
        <span className="thumb thumb--lg"><img src={preview} alt="" /></span>
      ) : (
        <AdminImage path={path} imageId={imageId} icon={icon} large />
      )}
      <div style={{ flex: 1, minWidth: 220 }} className="stack">
        <Field label={t('admin.prod.image')} hint={t('admin.prod.image_hint')}>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => onFile(e.target.files?.[0] || null)} />
        </Field>
        {imageId && !file ? (
          <button type="button" className="btn btn--sm btn--danger" onClick={onRemove}><Trash2 />{t('admin.prod.image_remove')}</button>
        ) : null}
      </div>
    </div>
  );
}

const BLANK_CATEGORY = { name_ru: '', name_en: '', description_ru: '', description_en: '', icon: 'package', order: '', active: true };

function CategoryForm({ category, onClose, onSaved }) {
  const { t } = useI18n();
  const { fail } = useAdmin();
  const [form, setForm] = useState(() => ({ ...BLANK_CATEGORY, ...(category || {}) }));
  const [imageId, setImageId] = useState(category?.image_id || '');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const base = category ? `/api/admin/product-categories/${category.id}` : '';

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    const payload = {
      name_ru: form.name_ru,
      name_en: form.name_en,
      description_ru: form.description_ru,
      description_en: form.description_en,
      icon: form.icon,
      active: Boolean(form.active),
    };
    if (form.order !== '' && form.order !== null) payload.order = Number(form.order);
    try {
      const saved = category ? await api.put(base, payload) : await api.post('/api/admin/product-categories', payload);
      if (file) await api.upload(`/api/admin/product-categories/${saved.id}/image`, { file });
      onSaved();
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  }

  async function removeImage() {
    try {
      await api.del(`${base}/image`);
      setImageId('');
    } catch (error) {
      fail(error);
    }
  }

  return (
    <Modal
      title={category ? t('admin.prod.edit_category') : t('admin.prod.add_category')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="category-form" className="btn btn--primary" disabled={busy}>{t('common.save')}</button>
        </>
      }
    >
      <form id="category-form" className="adm-form" onSubmit={submit}>
        <Bilingual label={t('admin.prod.name')} field="name" value={form} onChange={setForm} required />
        <Bilingual label={t('admin.prod.description')} field="description" value={form} onChange={setForm} textarea rows={2} />
        <ImageField path={`${base}/image`} imageId={imageId} icon={form.icon} file={file} onFile={setFile} onRemove={removeImage} />
        <div className="field">
          <span>{t('admin.deps.icon')}</span>
          <div className="row" style={{ gap: 8 }}>
            {Object.keys(PRODUCT_ICONS).map((name) => (
              <button
                key={name}
                type="button"
                className={`icon-btn ${form.icon === name ? 'icon-btn--on' : ''}`}
                style={{ width: 42, height: 42 }}
                aria-pressed={form.icon === name}
                aria-label={name}
                title={name}
                onClick={() => setForm((f) => ({ ...f, icon: name }))}
              >
                <ProductIcon name={name} />
              </button>
            ))}
          </div>
        </div>
        <div className="cols">
          <Field label={t('admin.deps.order')} hint={t('admin.deps.order_hint')}>
            <input type="number" min={0} value={form.order ?? ''} onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))} />
          </Field>
          <label className="switch" style={{ alignSelf: 'center' }}>
            <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
            {t('admin.deps.active')}
          </label>
        </div>
      </form>
    </Modal>
  );
}

const BLANK_PRODUCT = { category_id: '', name_ru: '', name_en: '', description_ru: '', description_en: '', order: '', active: true };

function ProductForm({ product, categoryId, categories, onClose, onSaved }) {
  const { t, tr } = useI18n();
  const { fail } = useAdmin();
  const [form, setForm] = useState(() => ({ ...BLANK_PRODUCT, category_id: categoryId, ...(product || {}) }));
  const [imageId, setImageId] = useState(product?.image_id || '');
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const base = product ? `/api/admin/products/${product.id}` : '';
  const icon = categories.find((c) => c.id === form.category_id)?.icon;

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    const payload = {
      category_id: form.category_id,
      name_ru: form.name_ru,
      name_en: form.name_en,
      description_ru: form.description_ru,
      description_en: form.description_en,
      active: Boolean(form.active),
    };
    if (form.order !== '' && form.order !== null) payload.order = Number(form.order);
    try {
      const saved = product ? await api.put(base, payload) : await api.post('/api/admin/products', payload);
      if (file) await api.upload(`/api/admin/products/${saved.id}/image`, { file });
      onSaved();
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  }

  async function removeImage() {
    try {
      await api.del(`${base}/image`);
      setImageId('');
    } catch (error) {
      fail(error);
    }
  }

  return (
    <Modal
      title={product ? t('admin.prod.edit_product') : t('admin.prod.add_product')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="product-form" className="btn btn--primary" disabled={busy}>{t('common.save')}</button>
        </>
      }
    >
      <form id="product-form" className="adm-form" onSubmit={submit}>
        <Field label={`${t('admin.prod.category')} *`}>
          <select value={form.category_id} onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))} required>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>{tr(c, 'name')}</option>
            ))}
          </select>
        </Field>
        <Bilingual label={t('admin.prod.name')} field="name" value={form} onChange={setForm} required />
        <Bilingual label={t('admin.prod.description')} field="description" value={form} onChange={setForm} textarea rows={2} />
        <ImageField path={`${base}/image`} imageId={imageId} icon={icon} file={file} onFile={setFile} onRemove={removeImage} />
        <div className="cols">
          <Field label={t('admin.deps.order')} hint={t('admin.deps.order_hint')}>
            <input type="number" min={0} value={form.order ?? ''} onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))} />
          </Field>
          <label className="switch" style={{ alignSelf: 'center' }}>
            <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
            {t('admin.deps.active')}
          </label>
        </div>
      </form>
    </Modal>
  );
}

/** Product catalogue: categories (main headings) with their products. */
export default function Products() {
  const { t } = useI18n();
  const { notify, fail, confirm } = useAdmin();
  const [items, setItems] = useState(null);
  const [dialog, setDialog] = useState(null); // { kind: 'category' | 'product', item, categoryId }
  const mounted = useRef(true);

  const load = useCallback(() => {
    api
      .get('/api/admin/product-categories')
      .then((data) => mounted.current && setItems(data.items))
      .catch(fail);
  }, [fail]);

  useEffect(() => {
    mounted.current = true;
    load();
    return () => {
      mounted.current = false;
    };
  }, [load]);

  async function toggle(path, item) {
    try {
      await api.put(path, { active: !item.active });
      notify(t('common.saved'));
      load();
    } catch (error) {
      fail(error);
    }
  }

  async function removeCategory(category) {
    const name = category.name_ru || category.name_en;
    if (!(await confirm(t('admin.prod.delete_category_confirm', { name, n: category.products.length })))) return;
    try {
      await api.del(`/api/admin/product-categories/${category.id}`);
      notify(t('admin.common.deleted'));
      load();
    } catch (error) {
      fail(error);
    }
  }

  async function removeProduct(product) {
    if (!(await confirm(t('admin.prod.delete_product_confirm', { name: product.name_ru || product.name_en })))) return;
    try {
      await api.del(`/api/admin/products/${product.id}`);
      notify(t('admin.common.deleted'));
      load();
    } catch (error) {
      fail(error);
    }
  }

  function saved() {
    setDialog(null);
    notify(t('common.saved'));
    load();
  }

  return (
    <>
      <PageHead title={t('admin.nav.products')} text={t('admin.prod.lead')}>
        <button type="button" className="btn btn--primary" onClick={() => setDialog({ kind: 'category', item: null })}>
          <Plus />
          {t('admin.prod.add_category')}
        </button>
      </PageHead>

      {!items ? <div className="adm-empty">{t('common.loading')}</div> : null}
      {items && !items.length ? <div className="adm-card"><div className="adm-empty">{t('admin.prod.empty')}</div></div> : null}

      <div className="stack">
        {(items || []).map((category) => (
          <div className="adm-card" key={category.id}>
            <div className="adm-card__head">
              <div className="who">
                <AdminImage path={`/api/admin/product-categories/${category.id}/image`} imageId={category.image_id} icon={category.icon} />
                <div>
                  <h2>{category.name_ru || category.name_en}</h2>
                  <small className="muted">
                    {category.name_en} · {t('admin.prod.count')}: {category.products.length}
                  </small>
                </div>
              </div>
              <div className="adm-actions">
                <label className="switch">
                  <input type="checkbox" checked={Boolean(category.active)} onChange={() => toggle(`/api/admin/product-categories/${category.id}`, category)} aria-label={t('admin.deps.active')} />
                  <span className={`badge ${category.active ? 'badge--green' : 'badge--grey'}`}>{category.active ? t('admin.deps.shown') : t('admin.deps.hidden')}</span>
                </label>
                <button type="button" className="btn btn--sm btn--outline" onClick={() => setDialog({ kind: 'product', item: null, categoryId: category.id })}>
                  <Plus />
                  {t('admin.prod.add_product')}
                </button>
                <button type="button" className="icon-btn" title={t('admin.prod.edit_category')} aria-label={t('admin.prod.edit_category')} onClick={() => setDialog({ kind: 'category', item: category })}><Pencil /></button>
                <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => removeCategory(category)}><Trash2 /></button>
              </div>
            </div>
            {category.products.length ? (
              <div className="adm-table-wrap">
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>{t('admin.prod.product')} · RU</th>
                      <th>{t('admin.prod.product')} · EN</th>
                      <th>{t('admin.deps.order')}</th>
                      <th>{t('admin.deps.on_site')}</th>
                      <th aria-label={t('admin.common.actions')} />
                    </tr>
                  </thead>
                  <tbody>
                    {category.products.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <div className="who">
                            <AdminImage path={`/api/admin/products/${product.id}/image`} imageId={product.image_id} icon={category.icon} />
                            <b>{product.name_ru || '—'}</b>
                          </div>
                        </td>
                        <td>{product.name_en || '—'}</td>
                        <td>{product.order}</td>
                        <td>
                          <label className="switch">
                            <input type="checkbox" checked={Boolean(product.active)} onChange={() => toggle(`/api/admin/products/${product.id}`, product)} aria-label={t('admin.deps.active')} />
                            <span className={`badge ${product.active ? 'badge--green' : 'badge--grey'}`}>{product.active ? t('admin.deps.shown') : t('admin.deps.hidden')}</span>
                          </label>
                        </td>
                        <td>
                          <div className="acts">
                            <button type="button" className="icon-btn" title={t('common.edit')} aria-label={t('common.edit')} onClick={() => setDialog({ kind: 'product', item: product, categoryId: category.id })}><Pencil /></button>
                            <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => removeProduct(product)}><Trash2 /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="adm-empty" style={{ padding: '22px 20px' }}>{t('admin.prod.no_products')}</div>
            )}
          </div>
        ))}
      </div>

      {dialog?.kind === 'category' ? (
        <CategoryForm category={dialog.item} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
      {dialog?.kind === 'product' ? (
        <ProductForm product={dialog.item} categoryId={dialog.categoryId} categories={items || []} onClose={() => setDialog(null)} onSaved={saved} />
      ) : null}
    </>
  );
}
