import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Archive, ArrowLeft, Download, FileDown, FileText, Pencil, Plus, Save, Star, Trash2, Upload } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { shortDate, splitList } from '../lib/format.js';
import { Avatar, Field, Notice } from '../components/ui.jsx';
import { Bilingual, CAND_STATUSES, PageHead, Pager, SECTIONS, useAdmin, useDebounced } from './ui.jsx';

const LIMIT = 20;
const SOURCES = ['admin', 'website', 'account'];

/** All departments, including hidden ones, for admin selects. */
export function useAdminDepartments() {
  const [items, setItems] = useState([]);
  const reload = useCallback(() => {
    api.get('/api/admin/departments').then((data) => setItems(data.items)).catch(() => {});
  }, []);
  useEffect(() => {
    reload();
  }, [reload]);
  return { departments: items, reload };
}

/* ------------------------------------------------------------------ */
/* List                                                               */
/* ------------------------------------------------------------------ */
export function CandidateList() {
  const { t, tr, lang } = useI18n();
  const { notify, fail, confirm, refreshCounts } = useAdmin();
  const { departments } = useAdminDepartments();
  const [params, setParams] = useSearchParams();
  const filters = {
    q: params.get('q') || '',
    department: params.get('department') || '',
    status: params.get('status') || '',
    section: params.get('section') || '',
    source: params.get('source') || '',
  };
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(filters.q);
  const debounced = useDebounced(search);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const key = JSON.stringify(filters) + page;

  function setFilter(name, value) {
    const next = { ...filters, [name]: value };
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v));
    setParams(clean, { replace: true });
  }

  useEffect(() => {
    if (debounced !== filters.q) setFilter('q', debounced);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get('/api/admin/candidates', { ...filters, page, limit: LIMIT })
      .then(setData)
      .catch(fail)
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    load();
  }, [load]);

  async function update(candidate, patch) {
    try {
      const saved = await api.put(`/api/admin/candidates/${candidate.id}`, patch);
      setData((d) => ({ ...d, items: d.items.map((item) => (item.id === saved.id ? saved : item)) }));
      notify(t('common.saved'));
      refreshCounts();
    } catch (error) {
      fail(error);
    }
  }

  async function remove(candidate) {
    if (!(await confirm(t('admin.cand.delete_confirm', { name: candidate.full_name })))) return;
    try {
      await api.del(`/api/admin/candidates/${candidate.id}`);
      notify(t('admin.common.deleted'));
      load();
      refreshCounts();
    } catch (error) {
      fail(error);
    }
  }

  const download = (path, query) => api.download(path, query).catch(fail);
  const deptName = (id) => {
    const dept = departments.find((d) => d.id === id);
    return dept ? tr(dept, 'name') : '—';
  };

  return (
    <>
      <PageHead title={t('admin.nav.candidates')} text={t('admin.cand.lead')}>
        <button type="button" className="btn btn--outline" onClick={() => download('/api/admin/candidates/export.csv', filters)}>
          <FileDown />
          {t('admin.cand.export')}
        </button>
        <Link className="btn btn--primary" to="/admin/candidates/new"><Plus />{t('admin.cand.add')}</Link>
      </PageHead>

      <div className="adm-card">
        <div className="adm-toolbar">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.cand.search')} aria-label={t('admin.cand.search')} />
          <select value={filters.department} onChange={(e) => setFilter('department', e.target.value)} aria-label={t('jobs.department')}>
            <option value="">{t('jobs.all_departments')}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{tr(d, 'name')}</option>
            ))}
            <option value="none">{t('admin.cand.no_department')}</option>
          </select>
          <select value={filters.status} onChange={(e) => setFilter('status', e.target.value)} aria-label={t('admin.cand.status')}>
            <option value="">{t('admin.cand.all_statuses')}</option>
            {CAND_STATUSES.map((s) => (
              <option key={s} value={s}>{t(`candStatus.${s}`)}</option>
            ))}
          </select>
          <select value={filters.section} onChange={(e) => setFilter('section', e.target.value)} aria-label={t('admin.cand.website')}>
            <option value="">{t('admin.cand.all_sections')}</option>
            {SECTIONS.map((s) => (
              <option key={s} value={s}>{t(`section.${s}`)}</option>
            ))}
          </select>
          <select value={filters.source} onChange={(e) => setFilter('source', e.target.value)} aria-label={t('admin.cand.source')}>
            <option value="">{t('admin.cand.all_sources')}</option>
            {SOURCES.map((s) => (
              <option key={s} value={s}>{t(`source.${s}`)}</option>
            ))}
          </select>
        </div>

        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t('admin.cand.candidate')}</th>
                <th>{t('admin.cand.position')}</th>
                <th>{t('admin.cand.status')}</th>
                <th>{t('admin.cand.website')}</th>
                <th>{t('admin.cand.files')}</th>
                <th>{t('admin.cand.added')}</th>
                <th aria-label={t('admin.common.actions')} />
              </tr>
            </thead>
            <tbody>
              {data.items.map((c) => (
                <tr key={c.id}>
                  <td>
                    <div className="who">
                      <Avatar name={c.full_name} photoId={c.photo_id} privatePath={`/api/admin/candidates/${c.id}/photo`} size="sm" />
                      <div>
                        <Link className="link" to={`/admin/candidates/${c.id}`}>{c.full_name}</Link>
                        <small>{c.code}{c.email ? ` · ${c.email}` : ''}{c.demo ? ` · ${t('common.demo')}` : ''}</small>
                      </div>
                    </div>
                  </td>
                  <td className="wide">
                    {tr(c, 'position') || '—'}
                    <small>{deptName(c.department_id)}</small>
                  </td>
                  <td>
                    <select value={c.status} onChange={(e) => update(c, { status: e.target.value })} aria-label={t('admin.cand.status')}>
                      {CAND_STATUSES.map((s) => (
                        <option key={s} value={s}>{t(`candStatus.${s}`)}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <select value={c.site_section} onChange={(e) => update(c, { site_section: e.target.value })} aria-label={t('admin.cand.website')}>
                        {SECTIONS.map((s) => (
                          <option key={s} value={s}>{t(`section.${s}`)}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className={`icon-btn ${c.featured ? 'icon-btn--on' : ''}`}
                        disabled={c.site_section !== 'profiles'}
                        title={t('admin.cand.featured_hint')}
                        aria-label={t('admin.cand.featured')}
                        aria-pressed={Boolean(c.featured)}
                        onClick={() => update(c, { featured: !c.featured })}
                      >
                        <Star fill={c.featured ? 'currentColor' : 'none'} />
                      </button>
                    </div>
                  </td>
                  <td>
                    <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      <button type="button" className="icon-btn" disabled={!c.resume_id} title={t('admin.cand.resume_download')} aria-label={t('admin.cand.resume_download')} onClick={() => download(`/api/admin/candidates/${c.id}/resume`)}>
                        <FileText />
                      </button>
                      <button type="button" className="icon-btn" title={t('admin.cand.pdf')} aria-label={t('admin.cand.pdf')} onClick={() => download(`/api/admin/candidates/${c.id}/profile.pdf`, { lang })}>
                        <Download />
                      </button>
                      <button type="button" className="icon-btn" title={t('admin.cand.zip')} aria-label={t('admin.cand.zip')} onClick={() => download(`/api/admin/candidates/${c.id}/package.zip`, { lang })}>
                        <Archive />
                      </button>
                    </div>
                  </td>
                  <td className="nowrap">
                    {shortDate(c.created_at, lang)}
                    <small>{t(`source.${c.source || 'admin'}`)}</small>
                  </td>
                  <td>
                    <div className="acts">
                      <Link className="icon-btn" to={`/admin/candidates/${c.id}`} title={t('common.edit')} aria-label={t('common.edit')}><Pencil /></Link>
                      <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => remove(c)}><Trash2 /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.items.length ? <div className="adm-empty">{loading ? t('common.loading') : t('admin.cand.empty')}</div> : null}
        <Pager page={page} total={data.total} limit={LIMIT} onPage={(next) => setParams({ ...Object.fromEntries(params), page: String(next) })} />
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Editor (new profile and existing profile)                          */
/* ------------------------------------------------------------------ */
const BLANK = {
  full_name: '', public_name: '', email: '', phone: '', country: '', city: '', department_id: '',
  position_ru: '', position_en: '', experience_years: '', skills: '', languages: '', education: '',
  summary_ru: '', summary_en: '', has_passport: '', status: 'new', site_section: 'hidden', featured: false,
  placed_company: '', placed_city_ru: '', placed_city_en: '', placed_date: '', quote_ru: '', quote_en: '', notes: '',
};

function toForm(c) {
  const form = { ...BLANK };
  Object.keys(BLANK).forEach((key) => {
    if (c[key] !== undefined && c[key] !== null) form[key] = c[key];
  });
  form.skills = (c.skills || []).join(', ');
  form.languages = (c.languages || []).join(', ');
  form.experience_years = c.experience_years ?? '';
  form.has_passport = c.has_passport == null ? '' : c.has_passport ? 'yes' : 'no';
  return form;
}

function toPayload(form) {
  return {
    ...form,
    experience_years: form.experience_years === '' ? null : Number(form.experience_years),
    skills: splitList(form.skills),
    languages: splitList(form.languages),
    has_passport: form.has_passport === '' ? null : form.has_passport === 'yes',
  };
}

export function CandidateEditor() {
  const { id } = useParams();
  const isNew = !id;
  const navigate = useNavigate();
  const { t, tr, lang } = useI18n();
  const { notify, fail, confirm, refreshCounts } = useAdmin();
  const { departments } = useAdminDepartments();
  const [candidate, setCandidate] = useState(null);
  const [form, setForm] = useState(BLANK);
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(false);
  const [pending, setPending] = useState({ resume: null, photo: null }); // files chosen before the first save
  const resumeRef = useRef(null);
  const photoRef = useRef(null);

  useEffect(() => {
    let active = true;
    setMissing(false);
    if (isNew) {
      setCandidate(null);
      setForm(BLANK);
      return undefined;
    }
    api
      .get(`/api/admin/candidates/${id}`)
      .then((data) => {
        if (!active) return;
        setCandidate(data);
        setForm(toForm(data));
      })
      .catch(() => active && setMissing(true));
    return () => {
      active = false;
    };
  }, [id, isNew]);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      if (isNew) {
        const created = await api.post('/api/admin/candidates', toPayload(form));
        if (pending.resume) await api.upload(`/api/admin/candidates/${created.id}/resume`, { file: pending.resume });
        if (pending.photo) await api.upload(`/api/admin/candidates/${created.id}/photo`, { file: pending.photo });
        notify(t('admin.cand.created'));
        refreshCounts();
        navigate(`/admin/candidates/${created.id}`, { replace: true });
      } else {
        const saved = await api.put(`/api/admin/candidates/${id}`, toPayload(form));
        setCandidate((c) => ({ ...c, ...saved }));
        setForm(toForm(saved));
        notify(t('common.saved'));
        refreshCounts();
      }
    } catch (error) {
      fail(error);
    }
    setBusy(false);
  }

  async function uploadFile(kind, file) {
    if (!file) return;
    if (isNew) {
      setPending((p) => ({ ...p, [kind]: file }));
      return;
    }
    try {
      const saved = await api.upload(`/api/admin/candidates/${id}/${kind}`, { file });
      setCandidate((c) => ({ ...c, ...saved }));
      notify(t('common.saved'));
    } catch (error) {
      fail(error);
    }
    if (resumeRef.current) resumeRef.current.value = '';
    if (photoRef.current) photoRef.current.value = '';
  }

  async function removeFile(kind) {
    if (!(await confirm(t('admin.cand.file_confirm')))) return;
    try {
      const saved = await api.del(`/api/admin/candidates/${id}/${kind}`);
      setCandidate((c) => ({ ...c, ...saved }));
    } catch (error) {
      fail(error);
    }
  }

  async function remove() {
    if (!(await confirm(t('admin.cand.delete_confirm', { name: candidate.full_name })))) return;
    try {
      await api.del(`/api/admin/candidates/${id}`);
      notify(t('admin.common.deleted'));
      refreshCounts();
      navigate('/admin/candidates');
    } catch (error) {
      fail(error);
    }
  }

  const download = (path, query) => api.download(path, query).catch(fail);

  if (missing) return <Notice kind="error">{t('admin.cand.missing')}</Notice>;
  if (!isNew && !candidate) return <div className="loading">{t('common.loading')}</div>;

  const showPlacement = form.site_section === 'placed' || form.status === 'placed';

  return (
    <form onSubmit={save}>
      <PageHead
        title={isNew ? t('admin.cand.add') : candidate.full_name}
        text={isNew ? t('admin.cand.new_lead') : `${candidate.code} · ${t(`source.${candidate.source || 'admin'}`)} · ${shortDate(candidate.created_at, lang)}`}
      >
        <Link className="btn btn--outline" to="/admin/candidates"><ArrowLeft />{t('admin.common.back')}</Link>
        <button className="btn btn--primary" type="submit" disabled={busy}><Save />{busy ? t('common.loading') : t('common.save')}</button>
      </PageHead>

      <div className="adm-editor">
        <div className="adm-card">
          <div className="adm-card__body adm-form">
            <fieldset className="adm-fieldset adm-form">
              <legend>{t('admin.cand.sec_personal')}</legend>
              <div className="cols">
                <Field label={`${t('account.full_name')} *`}>
                  <input value={form.full_name} onChange={set('full_name')} required minLength={2} maxLength={120} />
                </Field>
                <Field label={t('admin.cand.public_name')} hint={t('admin.cand.public_name_hint')}>
                  <input value={form.public_name} onChange={set('public_name')} maxLength={120} />
                </Field>
              </div>
              <div className="cols">
                <Field label={t('form.email')}>
                  <input type="email" value={form.email} onChange={set('email')} maxLength={160} />
                </Field>
                <Field label={t('form.phone')}>
                  <input value={form.phone} onChange={set('phone')} maxLength={40} />
                </Field>
              </div>
              <div className="cols">
                <Field label={t('form.country')}>
                  <input value={form.country} onChange={set('country')} maxLength={80} />
                </Field>
                <Field label={t('form.city')}>
                  <input value={form.city} onChange={set('city')} maxLength={80} />
                </Field>
              </div>
            </fieldset>

            <fieldset className="adm-fieldset adm-form">
              <legend>{t('admin.cand.sec_professional')}</legend>
              <Bilingual label={t('admin.cand.position')} field="position" value={form} onChange={setForm} />
              <div className="cols cols--3">
                <Field label={t('jobs.department')}>
                  <select value={form.department_id} onChange={set('department_id')}>
                    <option value="">{t('common.not_set')}</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>{tr(d, 'name')}</option>
                    ))}
                  </select>
                </Field>
                <Field label={t('account.experience')}>
                  <input type="number" min={0} max={60} value={form.experience_years} onChange={set('experience_years')} />
                </Field>
                <Field label={t('candidates.passport')}>
                  <select value={form.has_passport} onChange={set('has_passport')}>
                    <option value="">{t('common.not_set')}</option>
                    <option value="yes">{t('common.yes')}</option>
                    <option value="no">{t('common.no')}</option>
                  </select>
                </Field>
              </div>
              <Field label={t('candidates.skills')} hint={t('account.list_hint')}>
                <input value={form.skills} onChange={set('skills')} maxLength={600} />
              </Field>
              <div className="cols">
                <Field label={t('candidates.languages')} hint={t('account.list_hint')}>
                  <input value={form.languages} onChange={set('languages')} maxLength={300} />
                </Field>
                <Field label={t('candidates.education')}>
                  <input value={form.education} onChange={set('education')} maxLength={300} />
                </Field>
              </div>
              <Bilingual label={t('candidates.about')} field="summary" value={form} onChange={setForm} textarea rows={4} />
            </fieldset>

            {showPlacement ? (
              <fieldset className="adm-fieldset adm-form">
                <legend>{t('admin.cand.sec_placement')}</legend>
                <div className="cols">
                  <Field label={t('admin.cand.placed_company')}>
                    <input value={form.placed_company} onChange={set('placed_company')} maxLength={160} />
                  </Field>
                  <Field label={t('admin.cand.placed_date')}>
                    <input type="month" value={form.placed_date} onChange={set('placed_date')} />
                  </Field>
                </div>
                <Bilingual label={t('admin.cand.placed_city')} field="placed_city" value={form} onChange={setForm} />
                <Bilingual label={t('admin.cand.quote')} field="quote" value={form} onChange={setForm} textarea rows={2} />
                <p className="small muted">{t('admin.cand.quote_hint')}</p>
              </fieldset>
            ) : null}

            <fieldset className="adm-fieldset adm-form">
              <legend>{t('admin.cand.sec_notes')}</legend>
              <Field label={t('admin.cand.notes')} hint={t('admin.cand.notes_hint')}>
                <textarea value={form.notes} onChange={set('notes')} maxLength={3000} />
              </Field>
            </fieldset>
          </div>
        </div>

        <div className="adm-editor__side">
          <div className="adm-card">
            <div className="adm-card__head"><h2>{t('admin.cand.sec_site')}</h2></div>
            <div className="adm-card__body adm-form">
              <Field label={t('admin.cand.status')}>
                <select value={form.status} onChange={set('status')}>
                  {CAND_STATUSES.map((s) => (
                    <option key={s} value={s}>{t(`candStatus.${s}`)}</option>
                  ))}
                </select>
              </Field>
              <Field label={t('admin.cand.website')} hint={t(`admin.cand.section_hint_${form.site_section}`)}>
                <select
                  value={form.site_section}
                  onChange={(e) => setForm((f) => ({ ...f, site_section: e.target.value, status: e.target.value === 'placed' ? 'placed' : f.status }))}
                >
                  {SECTIONS.map((s) => (
                    <option key={s} value={s}>{t(`section.${s}`)}</option>
                  ))}
                </select>
              </Field>
              <label className="switch">
                <input type="checkbox" checked={Boolean(form.featured)} onChange={set('featured')} disabled={form.site_section !== 'profiles'} />
                {t('admin.cand.featured')}
              </label>
            </div>
          </div>

          <div className="adm-card">
            <div className="adm-card__head"><h2>{t('admin.cand.sec_files')}</h2></div>
            <div className="adm-card__body adm-form">
              <div className="row" style={{ gap: 14 }}>
                <Avatar name={form.full_name} photoId={candidate?.photo_id} privatePath={`/api/admin/candidates/${candidate?.id}/photo`} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <Field label={t('admin.cand.photo')}>
                    <input ref={photoRef} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => uploadFile('photo', e.target.files?.[0])} />
                  </Field>
                </div>
              </div>
              {candidate?.photo_id ? (
                <button type="button" className="btn btn--sm btn--danger" onClick={() => removeFile('photo')}><Trash2 />{t('admin.cand.photo_remove')}</button>
              ) : null}

              {candidate?.resume_id ? (
                <div className="file-row">
                  <b>{candidate.resume_name}</b>
                  <span className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
                    <button type="button" className="icon-btn" title={t('common.download')} aria-label={t('admin.cand.resume_download')} onClick={() => download(`/api/admin/candidates/${id}/resume`)}><Download /></button>
                    <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => removeFile('resume')}><Trash2 /></button>
                  </span>
                </div>
              ) : null}
              <Field label={candidate?.resume_id ? t('account.resume_replace') : t('admin.cand.resume_upload')} hint={t('form.resume_hint')}>
                <input ref={resumeRef} type="file" accept=".pdf,.doc,.docx,.rtf,.odt" onChange={(e) => uploadFile('resume', e.target.files?.[0])} />
              </Field>
              {isNew && (pending.resume || pending.photo) ? <p className="small muted"><Upload size={13} style={{ display: 'inline', verticalAlign: '-2px' }} /> {t('admin.cand.pending_files')}</p> : null}
            </div>
          </div>

          {!isNew ? (
            <div className="adm-card">
              <div className="adm-card__head"><h2>{t('admin.cand.sec_downloads')}</h2></div>
              <div className="adm-card__body stack">
                <div className="row">
                  <button type="button" className="btn btn--sm btn--outline" onClick={() => download(`/api/admin/candidates/${id}/profile.pdf`, { lang: 'ru' })}><Download />PDF · RU</button>
                  <button type="button" className="btn btn--sm btn--outline" onClick={() => download(`/api/admin/candidates/${id}/profile.pdf`, { lang: 'en' })}><Download />PDF · EN</button>
                </div>
                <button type="button" className="btn btn--sm btn--outline" onClick={() => download(`/api/admin/candidates/${id}/package.zip`, { lang })}><Archive />{t('admin.cand.zip')}</button>
                <p className="small muted">{t('admin.cand.downloads_hint')}</p>
              </div>
            </div>
          ) : null}

          {!isNew && candidate.applications?.length ? (
            <div className="adm-card">
              <div className="adm-card__head"><h2>{t('admin.nav.applications')}</h2></div>
              <ul className="plain adm-list">
                {candidate.applications.map((a) => (
                  <li key={a.id} style={{ padding: '10px 20px' }}>
                    <span>
                      <b>{tr(a, 'job_title') || t('admin.apps.general')}</b>
                      <small>{shortDate(a.created_at, lang)}</small>
                    </span>
                    <span className={`status status--${a.status}`}>{t(`appStatus.${a.status}`)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {!isNew ? (
            <button type="button" className="btn btn--danger" onClick={remove}><Trash2 />{t('admin.cand.delete')}</button>
          ) : null}
        </div>
      </div>
    </form>
  );
}
