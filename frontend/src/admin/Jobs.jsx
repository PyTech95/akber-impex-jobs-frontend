import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useSite } from '../lib/site.jsx';
import { salary, shortDate } from '../lib/format.js';
import { Field } from '../components/ui.jsx';
import { Bilingual, EMPLOYMENT, JOB_STATUSES, Modal, PageHead, useAdmin } from './ui.jsx';
import { useAdminDepartments } from './Candidates.jsx';

const BLANK = {
  title_ru: '', title_en: '', department_id: '', city_ru: '', city_en: '', salary_min: '', salary_max: '',
  currency: 'RUB', employment: 'full_time', vacancies: 1, description_ru: '', description_en: '',
  requirements_ru: '', requirements_en: '', benefits_ru: '', benefits_en: '', status: 'published', featured: false,
};

function JobForm({ job, departments, onClose, onSaved }) {
  const { t, tr } = useI18n();
  const { fail } = useAdmin();
  const [form, setForm] = useState(() => {
    const base = { ...BLANK };
    if (job) Object.keys(BLANK).forEach((key) => { if (job[key] !== undefined && job[key] !== null) base[key] = job[key]; });
    return base;
  });
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    const payload = {
      ...form,
      salary_min: form.salary_min === '' ? null : Number(form.salary_min),
      salary_max: form.salary_max === '' ? null : Number(form.salary_max),
      vacancies: Number(form.vacancies) || 0,
    };
    try {
      const saved = job ? await api.put(`/api/admin/jobs/${job.id}`, payload) : await api.post('/api/admin/jobs', payload);
      onSaved(saved);
    } catch (error) {
      fail(error);
      setBusy(false);
    }
  }

  return (
    <Modal
      title={job ? t('admin.jobs.edit') : t('admin.jobs.add')}
      onClose={onClose}
      width={860}
      footer={
        <>
          <button type="button" className="btn btn--outline" onClick={onClose}>{t('common.cancel')}</button>
          <button type="submit" form="job-form" className="btn btn--primary" disabled={busy}>{t('common.save')}</button>
        </>
      }
    >
      <form id="job-form" className="adm-form" onSubmit={submit}>
        <Bilingual label={t('admin.jobs.title')} field="title" value={form} onChange={setForm} required />
        <Bilingual label={t('jobs.city')} field="city" value={form} onChange={setForm} />
        <div className="cols cols--3">
          <Field label={t('jobs.department')}>
            <select value={form.department_id} onChange={set('department_id')}>
              <option value="">{t('common.not_set')}</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>{tr(d, 'name')}</option>
              ))}
            </select>
          </Field>
          <Field label={t('job.employment')}>
            <select value={form.employment} onChange={set('employment')}>
              {EMPLOYMENT.map((e) => (
                <option key={e} value={e}>{t(`employment.${e}`)}</option>
              ))}
            </select>
          </Field>
          <Field label={t('jobs.openings')}>
            <input type="number" min={0} value={form.vacancies} onChange={set('vacancies')} />
          </Field>
        </div>
        <div className="cols cols--3">
          <Field label={t('admin.jobs.salary_min')}>
            <input type="number" min={0} step={1000} value={form.salary_min} onChange={set('salary_min')} />
          </Field>
          <Field label={t('admin.jobs.salary_max')}>
            <input type="number" min={0} step={1000} value={form.salary_max} onChange={set('salary_max')} />
          </Field>
          <Field label={t('admin.jobs.currency')}>
            <select value={form.currency} onChange={set('currency')}>
              {['RUB', 'USD', 'EUR', 'INR'].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </Field>
        </div>
        <Bilingual label={t('job.description')} field="description" value={form} onChange={setForm} textarea rows={4} />
        <Bilingual label={t('admin.jobs.requirements')} field="requirements" value={form} onChange={setForm} textarea rows={4} />
        <Bilingual label={t('admin.jobs.benefits')} field="benefits" value={form} onChange={setForm} textarea rows={4} />
        <p className="small muted">{t('admin.jobs.lines_hint')}</p>
        <div className="cols">
          <Field label={t('admin.cand.status')}>
            <select value={form.status} onChange={set('status')}>
              {JOB_STATUSES.map((s) => (
                <option key={s} value={s}>{t(`admin.jobs.status_${s}`)}</option>
              ))}
            </select>
          </Field>
          <label className="switch" style={{ alignSelf: 'end', paddingBottom: 10 }}>
            <input type="checkbox" checked={Boolean(form.featured)} onChange={set('featured')} />
            {t('admin.jobs.featured')}
          </label>
        </div>
      </form>
    </Modal>
  );
}

export default function Jobs() {
  const { t, tr, lang } = useI18n();
  const { notify, fail, confirm, refreshCounts } = useAdmin();
  const { reload: reloadSite } = useSite();
  const { departments } = useAdminDepartments();
  const [items, setItems] = useState(null);
  const [editing, setEditing] = useState(undefined); // undefined = closed, null = new, object = edit

  const load = useCallback(() => {
    api.get('/api/admin/jobs').then((data) => setItems(data.items)).catch(fail);
  }, [fail]);

  useEffect(() => {
    load();
  }, [load]);

  function changed() {
    load();
    refreshCounts();
    reloadSite();
  }

  async function patch(job, body) {
    try {
      await api.put(`/api/admin/jobs/${job.id}`, body);
      notify(t('common.saved'));
      changed();
    } catch (error) {
      fail(error);
    }
  }

  async function remove(job) {
    if (!(await confirm(t('admin.jobs.delete_confirm', { name: tr(job, 'title') })))) return;
    try {
      await api.del(`/api/admin/jobs/${job.id}`);
      notify(t('admin.common.deleted'));
      changed();
    } catch (error) {
      fail(error);
    }
  }

  const deptName = (id) => {
    const dept = departments.find((d) => d.id === id);
    return dept ? tr(dept, 'name') : '—';
  };

  return (
    <>
      <PageHead title={t('admin.nav.jobs')} text={t('admin.jobs.lead')}>
        <button type="button" className="btn btn--primary" onClick={() => setEditing(null)}><Plus />{t('admin.jobs.add')}</button>
      </PageHead>
      <div className="adm-card">
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t('admin.jobs.title')}</th>
                <th>{t('jobs.department')}</th>
                <th>{t('job.salary')}</th>
                <th>{t('admin.nav.applications')}</th>
                <th>{t('admin.cand.status')}</th>
                <th aria-label={t('admin.common.actions')} />
              </tr>
            </thead>
            <tbody>
              {(items || []).map((job) => (
                <tr key={job.id}>
                  <td>
                    <b>{tr(job, 'title')}</b>
                    <small>{tr(job, 'city')}{job.demo ? ` · ${t('common.demo')}` : ''} · {shortDate(job.created_at, lang)}</small>
                  </td>
                  <td>{deptName(job.department_id)}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>{salary(job, t, lang)}</td>
                  <td>{job.applications}</td>
                  <td>
                    <select value={job.status} onChange={(e) => patch(job, { status: e.target.value })} aria-label={t('admin.cand.status')}>
                      {JOB_STATUSES.map((s) => (
                        <option key={s} value={s}>{t(`admin.jobs.status_${s}`)}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="acts">
                      <button type="button" className={`icon-btn ${job.featured ? 'icon-btn--on' : ''}`} title={t('admin.jobs.featured')} aria-label={t('admin.jobs.featured')} aria-pressed={Boolean(job.featured)} onClick={() => patch(job, { featured: !job.featured })}>
                        <Star fill={job.featured ? 'currentColor' : 'none'} />
                      </button>
                      <button type="button" className="icon-btn" title={t('common.edit')} aria-label={t('common.edit')} onClick={() => setEditing(job)}><Pencil /></button>
                      <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => remove(job)}><Trash2 /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {items && !items.length ? <div className="adm-empty">{t('admin.jobs.empty')}</div> : null}
        {!items ? <div className="adm-empty">{t('common.loading')}</div> : null}
      </div>
      {editing !== undefined ? (
        <JobForm
          job={editing}
          departments={departments}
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
