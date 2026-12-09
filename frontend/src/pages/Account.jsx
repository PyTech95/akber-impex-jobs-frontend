import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { Download, FileText, LogOut, Upload } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useSite } from '../lib/site.jsx';
import { api } from '../lib/api.js';
import { shortDate, splitList } from '../lib/format.js';
import { Avatar, Empty, Field, Loading, Notice, useErrorText } from '../components/ui.jsx';

const TABS = ['profile', 'files', 'applications', 'security'];
const TAB_LABELS = { profile: 'tab_profile', files: 'tab_files', applications: 'tab_apps', security: 'tab_security' };

function toForm(profile, lang) {
  const other = lang === 'ru' ? 'en' : 'ru';
  return {
    full_name: profile.full_name || '',
    phone: profile.phone || '',
    country: profile.country || '',
    city: profile.city || '',
    department_id: profile.department_id || '',
    position: profile[`position_${lang}`] || profile[`position_${other}`] || '',
    summary: profile[`summary_${lang}`] || profile[`summary_${other}`] || '',
    experience_years: profile.experience_years ?? '',
    skills: (profile.skills || []).join(', '),
    languages: (profile.languages || []).join(', '),
    education: profile.education || '',
    has_passport: profile.has_passport == null ? '' : profile.has_passport ? 'yes' : 'no',
  };
}

function ProfileTab({ profile, onSaved }) {
  const { t, tr, lang } = useI18n();
  const { departments } = useSite();
  const errorText = useErrorText();
  const [form, setForm] = useState(() => toForm(profile, lang));
  const [state, setState] = useState({ busy: false, saved: false, error: '' });
  const set = (key) => (e) => {
    setForm((f) => ({ ...f, [key]: e.target.value }));
    setState((s) => ({ ...s, saved: false }));
  };

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, saved: false, error: '' });
    try {
      const saved = await api.put('/api/me/profile', {
        ...form,
        experience_years: form.experience_years === '' ? null : Number(form.experience_years),
        skills: splitList(form.skills),
        languages: splitList(form.languages),
        has_passport: form.has_passport === '' ? null : form.has_passport === 'yes',
        lang,
      });
      onSaved(saved);
      setState({ busy: false, saved: true, error: '' });
    } catch (error) {
      setState({ busy: false, saved: false, error: errorText(error) });
    }
  }

  return (
    <form className="panel form" onSubmit={submit}>
      <div className="form__row">
        <Field label={`${t('account.full_name')} *`}>
          <input value={form.full_name} onChange={set('full_name')} required minLength={2} maxLength={120} />
        </Field>
        <Field label={t('form.phone')}>
          <input type="tel" value={form.phone} onChange={set('phone')} maxLength={40} />
        </Field>
      </div>
      <div className="form__row">
        <Field label={t('form.country')}>
          <input value={form.country} onChange={set('country')} maxLength={80} />
        </Field>
        <Field label={t('form.city')}>
          <input value={form.city} onChange={set('city')} maxLength={80} />
        </Field>
      </div>
      <div className="form__row">
        <Field label={t('form.desired_position')}>
          <input value={form.position} onChange={set('position')} maxLength={160} />
        </Field>
        <Field label={t('jobs.department')}>
          <select value={form.department_id} onChange={set('department_id')}>
            <option value="">{t('common.not_set')}</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>{tr(d, 'name')}</option>
            ))}
          </select>
        </Field>
      </div>
      <div className="form__row">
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
      <div className="form__row">
        <Field label={t('candidates.languages')} hint={t('account.list_hint')}>
          <input value={form.languages} onChange={set('languages')} maxLength={300} />
        </Field>
        <Field label={t('candidates.education')}>
          <input value={form.education} onChange={set('education')} maxLength={300} />
        </Field>
      </div>
      <Field label={t('account.summary')}>
        <textarea value={form.summary} onChange={set('summary')} maxLength={3000} />
      </Field>
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state.saved ? <Notice kind="ok">{t('common.saved')}</Notice> : null}
      <div>
        <button className="btn btn--primary" type="submit" disabled={state.busy}>
          {state.busy ? t('common.loading') : t('common.save')}
        </button>
      </div>
    </form>
  );
}

function FilesTab({ profile, onSaved }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const resumeRef = useRef(null);
  const photoRef = useRef(null);
  const [state, setState] = useState({ busy: '', error: '', ok: '' });

  async function upload(kind, file) {
    if (!file) return;
    setState({ busy: kind, error: '', ok: '' });
    try {
      const saved = await api.upload(`/api/me/${kind}`, { file });
      onSaved(saved);
      setState({ busy: '', error: '', ok: kind });
    } catch (error) {
      setState({ busy: '', error: errorText(error), ok: '' });
    }
    if (resumeRef.current) resumeRef.current.value = '';
    if (photoRef.current) photoRef.current.value = '';
  }

  return (
    <div className="grid grid--2">
      <div className="panel">
        <h2 className="h3">{t('account.resume_title')}</h2>
        {profile.resume_id ? (
          <div className="row row--between">
            <span className="row" style={{ gap: 10 }}>
              <FileText size={20} color="var(--pine)" />
              <b style={{ wordBreak: 'break-all' }}>{profile.resume_name}</b>
            </span>
            <button type="button" className="btn btn--outline btn--sm" onClick={() => api.download('/api/me/resume', null, profile.resume_name)}>
              <Download />
              {t('common.download')}
            </button>
          </div>
        ) : (
          <Notice>{t('account.resume_none')}</Notice>
        )}
        <Field label={profile.resume_id ? t('account.resume_replace') : t('account.resume_upload')} hint={t('form.resume_hint')}>
          <input ref={resumeRef} type="file" accept=".pdf,.doc,.docx,.rtf,.odt" disabled={state.busy === 'resume'} onChange={(e) => upload('resume', e.target.files?.[0])} />
        </Field>
        {state.ok === 'resume' ? <Notice kind="ok">{t('account.resume_saved')}</Notice> : null}
      </div>
      <div className="panel">
        <h2 className="h3">{t('account.photo_title')}</h2>
        <div className="row" style={{ gap: 18 }}>
          <Avatar name={profile.full_name} photoId={profile.photo_id} privatePath="/api/me/photo" size="lg" />
          <p className="muted small" style={{ flex: 1, minWidth: 160 }}>{t('account.photo_hint')}</p>
        </div>
        <Field label={t('account.photo_upload')}>
          <input ref={photoRef} type="file" accept="image/png,image/jpeg,image/webp" disabled={state.busy === 'photo'} onChange={(e) => upload('photo', e.target.files?.[0])} />
        </Field>
        {state.ok === 'photo' ? <Notice kind="ok">{t('common.saved')}</Notice> : null}
      </div>
      {/* CV builder: the profile as a ready PDF, in either language */}
      <div className="panel" style={{ gridColumn: '1 / -1' }}>
        <div className="row row--between">
          <div style={{ flex: 1, minWidth: 220 }}>
            <h2 className="h3">{t('account.cv_title')}</h2>
            <p className="muted small" style={{ marginTop: 6 }}>{t('account.cv_text')}</p>
          </div>
          <span className="row" style={{ gap: 10 }}>
            {['en', 'ru'].map((code) => (
              <button
                key={code}
                type="button"
                className={`btn btn--sm ${code === 'en' ? 'btn--primary' : 'btn--outline'}`}
                onClick={() => api.download('/api/me/cv', { lang: code }, 'CV.pdf').catch((error) => setState({ busy: '', error: errorText(error), ok: '' }))}
              >
                <Download />
                {t(`account.cv_${code}`)}
              </button>
            ))}
          </span>
        </div>
      </div>
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
    </div>
  );
}

function ApplicationsTab() {
  const { t, tr, link, lang } = useI18n();
  const [items, setItems] = useState(null);

  useEffect(() => {
    let active = true;
    api.get('/api/me/applications').then((data) => active && setItems(data.items)).catch(() => active && setItems([]));
    return () => {
      active = false;
    };
  }, []);

  if (!items) return <Loading />;
  if (!items.length) {
    return (
      <Empty title={t('account.apps_empty')} text={t('account.apps_empty_text')}>
        <Link className="btn btn--primary" to={link('/jobs')}>{t('home.jobs.all')}</Link>
      </Empty>
    );
  }
  return (
    <div className="table-wrap">
      <table className="simple">
        <thead>
          <tr>
            <th>{t('account.col_job')}</th>
            <th>{t('account.col_date')}</th>
            <th>{t('account.col_status')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id}>
              <td>
                {item.job_id ? (
                  <Link to={link(`/jobs/${item.job_id}`)} style={{ fontWeight: 600 }}>{tr(item, 'job_title')}</Link>
                ) : (
                  tr(item, 'job_title')
                )}
              </td>
              <td>{shortDate(item.created_at, lang)}</td>
              <td><span className={`status status--${item.status}`}>{t(`appStatus.${item.status}`)}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PasswordForm() {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [values, setValues] = useState({ current_password: '', new_password: '' });
  const [state, setState] = useState({ busy: false, saved: false, error: '' });

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, saved: false, error: '' });
    try {
      await api.post('/api/auth/change-password', values);
      setValues({ current_password: '', new_password: '' });
      setState({ busy: false, saved: true, error: '' });
    } catch (error) {
      setState({ busy: false, saved: false, error: errorText(error) });
    }
  }

  return (
    <form className="form" onSubmit={submit} style={{ maxWidth: 440 }}>
      <Field label={t('account.current_password')}>
        <input type="password" value={values.current_password} onChange={(e) => setValues((v) => ({ ...v, current_password: e.target.value }))} required autoComplete="current-password" />
      </Field>
      <Field label={t('account.new_password')} hint={t('auth.password_hint')}>
        <input type="password" value={values.new_password} onChange={(e) => setValues((v) => ({ ...v, new_password: e.target.value }))} required minLength={8} maxLength={64} autoComplete="new-password" />
      </Field>
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      {state.saved ? <Notice kind="ok">{t('account.password_changed')}</Notice> : null}
      <div>
        <button className="btn btn--primary" type="submit" disabled={state.busy}>{t('account.change_password')}</button>
      </div>
    </form>
  );
}

export default function Account() {
  const { t, link, lang } = useI18n();
  const { user, loading, logout, setUser } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  usePageMeta(t('account.title'), '');
  const [profile, setProfile] = useState(null);
  const tab = TABS.includes(params.get('tab')) ? params.get('tab') : 'profile';

  useEffect(() => {
    let active = true;
    if (user?.role === 'candidate') {
      api.get('/api/me/profile').then((data) => active && setProfile(data)).catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [user]);

  if (loading) return <Loading />;
  if (!user) return <Navigate to={link('/login')} replace />;
  if (user.role === 'admin') return <Navigate to="/admin" replace />;
  if (!profile) return <Loading />;

  function saved(next) {
    setProfile(next);
    if (next.full_name !== user.name) setUser({ ...user, name: next.full_name });
  }

  return (
    <>
      <header className="page-head">
        <div className="container">
          <div className="row row--between">
            <div className="row" style={{ gap: 18 }}>
              <Avatar name={profile.full_name} photoId={profile.photo_id} privatePath="/api/me/photo" />
              <div>
                <p className="eyebrow">{t('account.title')}</p>
                <h1 className="h2" style={{ marginTop: 8 }}>{profile.full_name}</h1>
              </div>
            </div>
            <button
              type="button"
              className="btn btn--outline btn--sm"
              onClick={() => {
                logout();
                navigate(link(''));
              }}
            >
              <LogOut />
              {t('auth.logout')}
            </button>
          </div>
          {!profile.resume_id ? <Notice>{t('account.complete_hint')}</Notice> : null}
          <div className="tabs" role="tablist">
            {TABS.map((key) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setParams(key === 'profile' ? {} : { tab: key })}>
                {t(`account.${TAB_LABELS[key]}`)}
              </button>
            ))}
          </div>
        </div>
      </header>
      <section className="section--tight">
        <div className="container">
          {tab === 'profile' ? <ProfileTab key={lang} profile={profile} onSaved={saved} /> : null}
          {tab === 'files' ? <FilesTab profile={profile} onSaved={saved} /> : null}
          {tab === 'applications' ? <ApplicationsTab /> : null}
          {tab === 'security' ? (
            <div className="panel">
              <h2 className="h3">{t('account.password_title')}</h2>
              <PasswordForm />
            </div>
          ) : null}
        </div>
      </section>
    </>
  );
}
