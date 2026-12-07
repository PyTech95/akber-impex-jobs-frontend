import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Building2, CalendarDays, Clock, Languages, MapPin, Users } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { useSite } from '../lib/site.jsx';
import { monthYear, salary, years } from '../lib/format.js';
import { Avatar, DemoTag, DeptIcon } from './ui.jsx';

export function DeptCard({ dept }) {
  const { t, tr, link } = useI18n();
  return (
    <Link to={link(`/jobs?department=${dept.id}`)} className="card dept-card">
      <span className="dept-card__icon">
        <DeptIcon name={dept.icon} />
      </span>
      <h3 className="h3">{tr(dept, 'name')}</h3>
      <p>{tr(dept, 'description')}</p>
      <div className="dept-card__meta">
        <span>{t('home.departments.jobs')}: {dept.jobs}</span>
        <span>{t('home.departments.profiles')}: {dept.profiles}</span>
      </div>
    </Link>
  );
}

export function JobCard({ job }) {
  const { t, tr, link, lang } = useI18n();
  const { department } = useSite();
  const dept = department(job.department_id);
  return (
    <Link to={link(`/jobs/${job.id}`)} className="card job-card">
      <div>
        <div className="job-card__top">
          {dept ? <span className="tag">{tr(dept, 'name')}</span> : null}
          {job.featured ? <span className="tag tag--gold">{t('jobs.featured')}</span> : null}
          {job.demo ? <DemoTag /> : null}
        </div>
        <h3 className="job-card__title">{tr(job, 'title')}</h3>
        <div className="job-card__meta">
          {tr(job, 'city') ? <span><MapPin />{tr(job, 'city')}</span> : null}
          <span><Clock />{t(`employment.${job.employment || 'full_time'}`)}</span>
          {job.vacancies ? <span><Users />{t('jobs.openings')}: {job.vacancies}</span> : null}
        </div>
      </div>
      <div className="job-card__side">
        <div className="job-card__salary">{salary(job, t, lang)}</div>
        <span className="job-card__more">
          {t('common.more')}
          <ArrowRight />
        </span>
      </div>
    </Link>
  );
}

export function CandidateCard({ candidate: c }) {
  const { t, tr, link, lang } = useI18n();
  const { department } = useSite();
  const dept = department(c.department_id);
  const place = [c.city, c.country].filter(Boolean).join(', ');
  return (
    <Link to={link(`/candidates/${c.id}`)} className="card cand-card">
      <div className="cand-card__head">
        <Avatar name={c.name} photoId={c.photo_id} />
        <div>
          <div className="cand-card__name">{c.name}</div>
          <div className="cand-card__role">{tr(c, 'position')}</div>
        </div>
      </div>
      <div className="cand-card__facts">
        {c.experience_years != null ? (
          <span><Briefcase />{t('common.experience')}: {years(c.experience_years, lang)}</span>
        ) : null}
        {place ? <span><MapPin />{place}</span> : null}
        {c.languages.length ? <span><Languages />{c.languages.join(', ')}</span> : null}
      </div>
      {c.skills.length ? (
        <div className="tags">
          {c.skills.slice(0, 4).map((skill) => (
            <span key={skill} className="tag tag--line">{skill}</span>
          ))}
        </div>
      ) : null}
      <div className="cand-card__foot">
        <span>{dept ? tr(dept, 'name') : ''}</span>
        <span className="row" style={{ gap: 8, flexWrap: 'nowrap', flex: 'none' }}>
          {c.demo ? <DemoTag /> : null}
          {c.code}
        </span>
      </div>
    </Link>
  );
}

export function PlacedCard({ candidate: c }) {
  const { t, tr, lang } = useI18n();
  const { department } = useSite();
  const dept = department(c.department_id);
  const quote = tr(c, 'quote');
  return (
    <article className="card placed-card">
      <div className="cand-card__head">
        <Avatar name={c.name} photoId={c.photo_id} />
        <div>
          <div className="cand-card__name">{c.name}</div>
          <div className="cand-card__role">{tr(c, 'position')}</div>
        </div>
      </div>
      <div className="placed-card__where">
        {tr(c, 'placed_city') ? <span><MapPin />{tr(c, 'placed_city')}</span> : null}
        {c.placed_company ? <span><Building2 />{c.placed_company}</span> : null}
        {c.placed_date ? <span><CalendarDays />{t('placed.since')} {monthYear(c.placed_date, lang)}</span> : null}
      </div>
      {quote ? <blockquote>«{quote}»</blockquote> : null}
      <div className="cand-card__foot">
        <span>{dept ? tr(dept, 'name') : ''}</span>
        {c.demo ? <DemoTag /> : <span className="tag tag--lime">{t('candStatus.placed')}</span>}
      </div>
    </article>
  );
}
