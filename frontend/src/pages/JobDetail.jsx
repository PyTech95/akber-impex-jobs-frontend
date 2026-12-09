import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Send } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useSite } from '../lib/site.jsx';
import { api } from '../lib/api.js';
import { lines, salary, shortDate } from '../lib/format.js';
import { ApplyForm } from '../components/forms.jsx';
import { DemoTag, Empty, Field, Loading, Notice, useErrorText } from '../components/ui.jsx';
import { Share } from '../components/widgets.jsx';

/** One-click application for a signed-in candidate, using the profile's resume. */
function AccountApply({ job }) {
  const { t, link } = useI18n();
  const errorText = useErrorText();
  const [message, setMessage] = useState('');
  const [state, setState] = useState({ busy: false, sent: false, error: '', code: '' });

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, sent: false, error: '', code: '' });
    try {
      await api.post('/api/me/applications', { job_id: job.id, message });
      setState({ busy: false, sent: true, error: '', code: '' });
    } catch (error) {
      setState({ busy: false, sent: false, error: errorText(error), code: error.code });
    }
  }

  if (state.sent) {
    return (
      <Notice kind="ok">
        <strong>{t('form.sent_title')}</strong> {t('job.sent_account')}{' '}
        <Link to={link('/account?tab=applications')} style={{ textDecoration: 'underline' }}>{t('account.tab_apps')}</Link>
      </Notice>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      <p className="muted small">{t('job.apply_logged')}</p>
      <Field label={t('form.cover')} optional>
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={2000} style={{ minHeight: 96 }} />
      </Field>
      {state.error ? (
        <Notice kind="error">
          {state.error}{' '}
          {state.code === 'resume_required' ? (
            <Link to={link('/account?tab=files')} style={{ textDecoration: 'underline' }}>{t('job.to_account')}</Link>
          ) : null}
        </Notice>
      ) : null}
      <button className="btn btn--primary btn--block" type="submit" disabled={state.busy || state.code === 'already_applied'}>
        <Send />
        {state.busy ? t('common.sending') : t('job.apply_one_click')}
      </button>
    </form>
  );
}

export default function JobDetail() {
  const { id } = useParams();
  const { t, tr, link, lang } = useI18n();
  const { user } = useAuth();
  const { department } = useSite();
  const [job, setJob] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    setJob(null);
    setMissing(false);
    api
      .get(`/api/public/jobs/${id}`)
      .then((data) => active && setJob(data))
      .catch(() => active && setMissing(true));
    return () => {
      active = false;
    };
  }, [id]);

  usePageMeta(job ? tr(job, 'title') : t('jobs.title'), job ? tr(job, 'description').slice(0, 160) : '');

  if (missing) {
    return (
      <section className="section">
        <div className="container">
          <Empty title={t('errors.job_not_found')} text={t('job.closed_text')}>
            <Link className="btn btn--primary" to={link('/jobs')}>{t('home.jobs.all')}</Link>
          </Empty>
        </div>
      </section>
    );
  }
  if (!job) return <Loading />;

  const dept = department(job.department_id);
  const requirements = lines(tr(job, 'requirements'));
  const benefits = lines(tr(job, 'benefits'));

  return (
    <>
      <header className="page-head">
        <div className="container">
          <Link className="back-link" to={link('/jobs')}>
            <ArrowLeft />
            {t('job.back')}
          </Link>
          <div className="tags">
            {dept ? <span className="tag tag--lime">{tr(dept, 'name')}</span> : null}
            {job.featured ? <span className="tag tag--gold">{t('jobs.featured')}</span> : null}
            {job.demo ? <DemoTag /> : null}
          </div>
          <h1 className="h1" style={{ fontSize: 'clamp(32px, 4.4vw, 48px)' }}>{tr(job, 'title')}</h1>
          <dl className="facts" style={{ paddingTop: 8 }}>
            <div className="fact">
              <dt>{t('job.salary')}</dt>
              <dd>{salary(job, t, lang)}</dd>
            </div>
            {tr(job, 'city') ? (
              <div className="fact">
                <dt>{t('jobs.city')}</dt>
                <dd>{tr(job, 'city')}</dd>
              </div>
            ) : null}
            <div className="fact">
              <dt>{t('job.employment')}</dt>
              <dd>{t(`employment.${job.employment || 'full_time'}`)}</dd>
            </div>
            {job.vacancies ? (
              <div className="fact">
                <dt>{t('jobs.openings')}</dt>
                <dd>{job.vacancies}</dd>
              </div>
            ) : null}
          </dl>
        </div>
      </header>

      <section className="section--tight">
        <div className="container detail">
          <div className="prose">
            {tr(job, 'description') ? (
              <>
                <h2>{t('job.description')}</h2>
                {tr(job, 'description').split(/\n{2,}/).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </>
            ) : null}
            {requirements.length ? (
              <>
                <h2>{t('job.requirements')}</h2>
                <ul className="plain ticks">
                  {requirements.map((item) => (
                    <li key={item}><Check />{item}</li>
                  ))}
                </ul>
              </>
            ) : null}
            {benefits.length ? (
              <>
                <h2>{t('job.benefits')}</h2>
                <ul className="plain ticks">
                  {benefits.map((item) => (
                    <li key={item}><Check />{item}</li>
                  ))}
                </ul>
              </>
            ) : null}
            <p className="small muted" style={{ paddingTop: 12 }}>{t('job.posted')}: {shortDate(job.created_at, lang)}</p>
            <Share title={tr(job, 'title')} />
          </div>

          <aside className="detail__aside">
            <div className="panel">
              <h2 className="h3">{t('job.apply_title')}</h2>
              {user?.role === 'candidate' ? (
                <AccountApply job={job} />
              ) : user?.role === 'admin' ? (
                <Notice>{t('job.admin_note')}</Notice>
              ) : (
                <>
                  <p className="muted small">
                    {t('job.apply_lead')}{' '}
                    <Link to={link(`/login?next=/jobs/${job.id}`)} style={{ color: 'var(--pine)', textDecoration: 'underline' }}>
                      {t('job.login_hint')}
                    </Link>
                  </p>
                  <ApplyForm job={job} />
                </>
              )}
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
