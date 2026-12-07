import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useSite } from '../lib/site.jsx';
import { DEPT_ICONS, DeptIcon, Field } from '../components/ui.jsx';
import { Bilingual, Modal, PageHead, useAdmin } from './ui.jsx';
import { useAdminDepartments } from './Candidates.jsx';

const BLANK = { name_ru: '', name_en: '', description_ru: '', description_en: '', icon: 'briefcase', order: '', active: true };

function DepartmentForm({ department, onClose, onSaved }) {
  const { t } = useI18n();
  const { fail } = useAdmin();
  const [form, setForm] = useState(() => ({ ...BLANK, ...(department || {}) }));
  const [busy, setBusy] = useState(false);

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
      if (department) await api.put(`/api/admin/departments/${department.id}`, payload);
      else await api.post('/api/admin/departments', payload);
      onSaved();
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={department ? t('admin.deps.edit') : t('admin.deps.add')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="dept-form" className="btn btn--primary" disabled={busy}>{t('common.save')}</button>
        </>
      }
    >
      <form id="dept-form" className="adm-form" onSubmit={submit}>
        <Bilingual label={t('admin.deps.name')} field="name" value={form} onChange={setForm} required />
        <Bilingual label={t('admin.deps.description')} field="description" value={form} onChange={setForm} textarea rows={2} />
        <div className="cols">
          <Field label={t('admin.deps.order')} hint={t('admin.deps.order_hint')}>
            <input type="number" min={0} value={form.order ?? ''} onChange={(e) => setForm((f) => ({ ...f, order: e.target.value }))} />
          </Field>
          <label className="switch" style={{ alignSelf: 'center' }}>
            <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
            {t('admin.deps.active')}
          </label>
        </div>
        <div className="field">
          <span>{t('admin.deps.icon')}</span>
          <div className="row" style={{ gap: 8 }}>
            {Object.keys(DEPT_ICONS).map((name) => (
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
                <DeptIcon name={name} />
              </button>
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}

/** Departments (Manpower, Digital, ...) group vacancies and candidate profiles on the website. */
export default function Departments() {
  const { t } = useI18n();
  const { notify, fail, confirm } = useAdmin();
  const { reload: reloadSite } = useSite();
  const { departments, reload } = useAdminDepartments();
  const [editing, setEditing] = useState(undefined);

  function changed() {
    reload();
    reloadSite();
  }

  async function toggle(department) {
    try {
      await api.put(`/api/admin/departments/${department.id}`, { active: !department.active });
      notify(t('common.saved'));
      changed();
    } catch (error) {
      fail(error);
    }
  }

  async function remove(department) {
    if (!(await confirm(t('admin.deps.delete_confirm', { name: department.name_ru || department.name_en })))) return;
    try {
      await api.del(`/api/admin/departments/${department.id}`);
      notify(t('admin.common.deleted'));
      changed();
    } catch (error) {
      fail(error);
    }
  }

  return (
    <>
      <PageHead title={t('admin.nav.departments')} text={t('admin.deps.lead')}>
        <button type="button" className="btn btn--primary" onClick={() => setEditing(null)}><Plus />{t('admin.deps.add')}</button>
      </PageHead>
      <div className="adm-card">
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t('admin.deps.name')} · RU</th>
                <th>{t('admin.deps.name')} · EN</th>
                <th>{t('admin.nav.candidates')}</th>
                <th>{t('admin.nav.jobs')}</th>
                <th>{t('admin.deps.order')}</th>
                <th>{t('admin.deps.on_site')}</th>
                <th aria-label={t('admin.common.actions')} />
              </tr>
            </thead>
            <tbody>
              {departments.map((d) => (
                <tr key={d.id}>
                  <td>
                    <div className="who" style={{ minWidth: 0 }}>
                      <span className="icon-btn" style={{ cursor: 'default' }}><DeptIcon name={d.icon} /></span>
                      <b>{d.name_ru || '—'}</b>
                    </div>
                  </td>
                  <td>{d.name_en || '—'}</td>
                  <td>{d.candidates}</td>
                  <td>{d.jobs}</td>
                  <td>{d.order}</td>
                  <td>
                    <label className="switch">
                      <input type="checkbox" checked={Boolean(d.active)} onChange={() => toggle(d)} aria-label={t('admin.deps.active')} />
                      <span className={`badge ${d.active ? 'badge--green' : 'badge--grey'}`}>{d.active ? t('admin.deps.shown') : t('admin.deps.hidden')}</span>
                    </label>
                  </td>
                  <td>
                    <div className="acts">
                      <button type="button" className="icon-btn" title={t('common.edit')} aria-label={t('common.edit')} onClick={() => setEditing(d)}><Pencil /></button>
                      <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => remove(d)}><Trash2 /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!departments.length ? <div className="adm-empty">{t('admin.deps.empty')}</div> : null}
      </div>
      {editing !== undefined ? (
        <DepartmentForm
          department={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            notify(t('common.saved'));
            changed();
          }}
        />
      ) : null}
    </>
  );
}
