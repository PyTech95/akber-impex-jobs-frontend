import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BadgeCheck, Briefcase, Globe, Inbox, MessageCircle, Plus, Trash2, UserRound } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useSite } from '../lib/site.jsx';
import { dateTime } from '../lib/format.js';
import { CAND_STATUSES, PageHead, useAdmin } from './ui.jsx';

function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((row) => row[1]));
  return (
    <div>
      {rows.map(([label, value]) => (
        <div className="bar-row" key={label}>
          <span>{label}</span>
          <span className="bar-row__track">
            <span className="bar-row__fill" style={{ width: `${(value / max) * 100}%`, display: 'block' }} />
          </span>
          <b>{value}</b>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { t, tr, lang } = useI18n();
  const { confirm, notify, fail, refreshCounts } = useAdmin();
  const { reload: reloadSite } = useSite();
  const [data, setData] = useState(null);

  const load = useCallback(() => {
    api.get('/api/admin/dashboard').then(setData).catch(fail);
  }, [fail]);

  useEffect(() => {
    load();
  }, [load]);

  async function removeDemo() {
    if (!(await confirm(t('admin.dash.demo_confirm')))) return;
    try {
      await api.del('/api/admin/demo-data');
      notify(t('admin.dash.demo_removed'));
      load();
      refreshCounts();
      reloadSite();
    } catch (error) {
      fail(error);
    }
  }

  if (!data) return <div className="loading">{t('common.loading')}</div>;
  const c = data.counts;

  const cards = [
    [UserRound, t('admin.nav.candidates'), c.candidates, '/admin/candidates', c.candidates_new ? [c.candidates_new, t('admin.dash.new')] : null],
    [Inbox, t('admin.nav.applications'), c.applications, '/admin/applications', c.applications_new ? [c.applications_new, t('admin.dash.new')] : null],
    [Briefcase, t('admin.dash.open_jobs'), c.jobs_published, '/admin/jobs', null],
    [Globe, t('admin.dash.on_site'), c.on_site, '/admin/candidates?section=profiles', null],
    [BadgeCheck, t('admin.dash.placed'), c.placed, '/admin/candidates?status=placed', null],
    [MessageCircle, t('admin.dash.new_messages'), c.messages_new, '/admin/messages', null],
  ];

  return (
    <>
      <PageHead title={t('admin.nav.dashboard')} text={t('admin.dash.lead')}>
        <Link className="btn btn--primary" to="/admin/candidates/new"><Plus />{t('admin.cand.add')}</Link>
      </PageHead>

      {data.demo ? (
        <div className="adm-banner">
          <span>{t('admin.dash.demo_banner', { n: data.demo })}</span>
          <button type="button" className="btn btn--sm btn--danger" onClick={removeDemo}>
            <Trash2 />
            {t('admin.dash.demo_remove')}
          </button>
        </div>
      ) : null}

      <div className="adm-stats" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(158px, 1fr))' }}>
        {cards.map(([Icon, label, value, to, extra]) => (
          <Link className="adm-stat" to={to} key={label}>
            <span className="adm-stat__label"><Icon />{label}</span>
            <span className="adm-stat__value">{value}</span>
            <span className="adm-stat__sub">{extra ? <><b>{extra[0]}</b> {extra[1]}</> : ' '}</span>
          </Link>
        ))}
      </div>

      <div className="adm-grid-2">
        <div className="stack">
          <div className="adm-card">
            <div className="adm-card__head">
              <h2>{t('admin.dash.recent_apps')}</h2>
              <Link className="text-link small" to="/admin/applications">{t('admin.common.view_all')}</Link>
            </div>
            {data.recent_applications.length ? (
              <ul className="plain adm-list">
                {data.recent_applications.map((a) => (
                  <li key={a.id}>
                    <span>
                      <b>{a.name}</b>
                      <small>{tr(a, 'job_title') || t('admin.apps.general')} · {dateTime(a.created_at, lang)}</small>
                    </span>
                    <span className={`status status--${a.status}`}>{t(`appStatus.${a.status}`)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="adm-empty">{t('admin.apps.empty')}</div>
            )}
          </div>
          <div className="adm-card">
            <div className="adm-card__head">
              <h2>{t('admin.dash.recent_msgs')}</h2>
              <Link className="text-link small" to="/admin/messages">{t('admin.common.view_all')}</Link>
            </div>
            {data.recent_messages.length ? (
              <ul className="plain adm-list">
                {data.recent_messages.map((m) => (
                  <li key={m.id}>
                    <span>
                      <b>{m.name}{m.company ? ` · ${m.company}` : ''}</b>
                      <small>{t(`admin.msgs.type_${m.type}`)} · {dateTime(m.created_at, lang)}</small>
                    </span>
                    {m.status === 'new' ? <span className="badge badge--gold">{t('admin.dash.new')}</span> : null}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="adm-empty">{t('admin.msgs.empty')}</div>
            )}
          </div>
        </div>
        <div className="stack">
          <div className="adm-card">
            <div className="adm-card__head"><h2>{t('admin.dash.by_status')}</h2></div>
            <div className="adm-card__body">
              <Bars rows={CAND_STATUSES.map((s) => [t(`candStatus.${s}`), data.by_status[s] || 0])} />
            </div>
          </div>
          <div className="adm-card">
            <div className="adm-card__head"><h2>{t('admin.dash.by_department')}</h2></div>
            <div className="adm-card__body">
              {data.departments.length ? (
                <Bars rows={data.departments.map((d) => [tr(d, 'name'), d.candidates])} />
              ) : (
                <p className="muted">{t('admin.deps.empty')}</p>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
