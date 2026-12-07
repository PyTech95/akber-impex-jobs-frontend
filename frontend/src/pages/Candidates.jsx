import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, CalendarDays, MapPin } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useSite } from '../lib/site.jsx';
import { api } from '../lib/api.js';
import { monthYear, years } from '../lib/format.js';
import { CandidateCard, PlacedCard } from '../components/cards.jsx';
import { MessageForm } from '../components/forms.jsx';
import { Avatar, DemoTag, Empty, Loading, PageHead } from '../components/ui.jsx';

function DepartmentChips({ value, onChange, countKey }) {
  const { t, tr } = useI18n();
  const { departments } = useSite();
  return (
    <div className="chips" role="group" aria-label={t('jobs.department')}>
      <button type="button" className="chip" aria-pressed={!value} onClick={() => onChange('')}>
        {t('common.all')}
      </button>
      {departments
        .filter((d) => !countKey || d[countKey] > 0 || d.id === value)
        .map((d) => (
          <button key={d.id} type="button" className="chip" aria-pressed={value === d.id} onClick={() => onChange(d.id)}>
            {tr(d, 'name')}
          </button>
        ))}
    </div>
  );
}

function useCandidates(section, department) {
  const [state, setState] = useState({ items: [], loading: true });
  useEffect(() => {
    let active = true;
    setState((s) => ({ ...s, loading: true }));
    api
      .get('/api/public/candidates', { section, department })
      .then((data) => active && setState({ items: data.items, loading: false }))
      .catch(() => active && setState({ items: [], loading: false }));
    return () => {
      active = false;
    };
  }, [section, department]);
  return state;
}

/** Candidate profiles the admin has published on the website. */
export default function Candidates() {
  const { t, link } = useI18n();
  usePageMeta(t('candidates.title'), t('candidates.lead'));
  const [params, setParams] = useSearchParams();
  const department = params.get('department') || '';
  const { items, loading } = useCandidates('profiles', department);

  return (
    <>
      <PageHead eyebrow={t('home.candidates.eyebrow')} title={t('candidates.title')} lead={t('candidates.lead')} />
      <section className="section--tight">
        <div className="container">
          <DepartmentChips value={department} countKey="profiles" onChange={(id) => setParams(id ? { department: id } : {})} />
          {loading && !items.length ? (
            <Loading />
          ) : items.length ? (
            <div className="grid grid--4">
              {items.map((candidate) => (
                <CandidateCard key={candidate.id} candidate={candidate} />
              ))}
            </div>
          ) : (
            <Empty title={t('candidates.empty_title')} text={t('candidates.empty_text')} />
          )}
        </div>
      </section>
      <section className="section--tight" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-band">
            <div>
              <h2 className="h3" style={{ fontSize: 24 }}>{t('candidates.cta_title')}</h2>
              <p>{t('candidates.cta_text')}</p>
            </div>
            <Link className="btn btn--light" to={link('/employers')}>
              {t('home.employers.cta')}
              <ArrowRight />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

/** Candidates who already work in Russia. */
export function Placed() {
  const { t, link } = useI18n();
  usePageMeta(t('placed.title'), t('placed.lead'));
  const [department, setDepartment] = useState('');
  const { items, loading } = useCandidates('placed', department);

  return (
    <>
      <PageHead eyebrow={t('home.placed.eyebrow')} title={t('placed.title')} lead={t('placed.lead')} />
      <section className="section--tight">
        <div className="container">
          <DepartmentChips value={department} onChange={setDepartment} />
          {loading && !items.length ? (
            <Loading />
          ) : items.length ? (
            <div className="grid grid--4">
              {items.map((candidate) => (
                <PlacedCard key={candidate.id} candidate={candidate} />
              ))}
            </div>
          ) : (
            <Empty title={t('placed.empty_title')} text={t('placed.empty_text')} />
          )}
        </div>
      </section>
      <section className="section--tight" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-band">
            <div>
              <h2 className="h3" style={{ fontSize: 24 }}>{t('placed.cta_title')}</h2>
              <p>{t('placed.cta_text')}</p>
            </div>
            <Link className="btn btn--light" to={link('/jobs')}>
              {t('home.jobs.all')}
              <ArrowRight />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}

export function CandidateDetail() {
  const { id } = useParams();
  const { t, tr, link, lang } = useI18n();
  const { department } = useSite();
  const [candidate, setCandidate] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    setCandidate(null);
    setMissing(false);
    api
      .get(`/api/public/candidates/${id}`)
      .then((data) => active && setCandidate(data))
      .catch(() => active && setMissing(true));
    return () => {
      active = false;
    };
  }, [id]);

  usePageMeta(candidate ? `${candidate.name} — ${tr(candidate, 'position')}` : t('candidates.title'), '');

  if (missing) {
    return (
      <section className="section">
        <div className="container">
          <Empty title={t('candidates.missing_title')} text={t('candidates.missing_text')}>
            <Link className="btn btn--primary" to={link('/candidates')}>{t('home.candidates.all')}</Link>
          </Empty>
        </div>
      </section>
    );
  }
  if (!candidate) return <Loading />;

  const c = candidate;
  const dept = department(c.department_id);
  const placed = c.section === 'placed';
  const place = [c.city, c.country].filter(Boolean).join(', ');
  const summary = tr(c, 'summary');
  const facts = [
    [t('candidates.profile_id'), c.code],
    c.experience_years != null && [t('common.experience'), years(c.experience_years, lang)],
    place && [t('candidates.location'), place],
    c.languages.length && [t('candidates.languages'), c.languages.join(', ')],
    c.education && [t('candidates.education'), c.education],
    c.has_passport != null && [t('candidates.passport'), c.has_passport ? t('common.yes') : t('common.no')],
  ].filter(Boolean);

  return (
    <>
      <header className="page-head">
        <div className="container">
          <Link className="back-link" to={link(placed ? '/placed' : '/candidates')}>
            <ArrowLeft />
            {placed ? t('placed.title') : t('candidates.back')}
          </Link>
          <div className="row" style={{ gap: 24, alignItems: 'center' }}>
            <Avatar name={c.name} photoId={c.photo_id} size="lg" />
            <div className="stack" style={{ '--gap': '10px' }}>
              <div className="tags">
                {dept ? <span className="tag tag--lime">{tr(dept, 'name')}</span> : null}
                {placed ? <span className="tag tag--gold">{t('candStatus.placed')}</span> : null}
                {c.demo ? <DemoTag /> : null}
              </div>
              <h1 className="h1" style={{ fontSize: 'clamp(30px, 4vw, 44px)', marginTop: 10 }}>{c.name}</h1>
              <p className="lead" style={{ marginTop: 6 }}>{tr(c, 'position')}</p>
            </div>
          </div>
        </div>
      </header>

      <section className="section--tight">
        <div className="container detail">
          <div className="prose">
            <dl className="facts">
              {facts.map(([label, value]) => (
                <div className="fact" key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            {summary ? (
              <>
                <h2>{t('candidates.about')}</h2>
                {summary.split(/\n{2,}/).map((paragraph, index) => (
                  <p key={index}>{paragraph}</p>
                ))}
              </>
            ) : null}
            {c.skills.length ? (
              <>
                <h2>{t('candidates.skills')}</h2>
                <div className="tags">
                  {c.skills.map((skill) => (
                    <span key={skill} className="tag tag--line" style={{ fontSize: 13.5, padding: '7px 14px' }}>{skill}</span>
                  ))}
                </div>
              </>
            ) : null}
            {placed && tr(c, 'quote') ? <blockquote style={{ margin: '28px 0 0', fontStyle: 'italic' }}>«{tr(c, 'quote')}»</blockquote> : null}
          </div>

          <aside className="detail__aside">
            <div className="panel">
              {placed ? (
                <>
                  <h2 className="h3">{t('placed.card_title')}</h2>
                  <div className="placed-card__where">
                    {tr(c, 'placed_city') ? <span><MapPin />{tr(c, 'placed_city')}</span> : null}
                    {c.placed_date ? <span><CalendarDays />{t('placed.since')} {monthYear(c.placed_date, lang)}</span> : null}
                  </div>
                  <p className="muted small">{t('placed.card_text')}</p>
                  <Link className="btn btn--primary btn--block" to={link('/candidates')}>{t('home.candidates.all')}</Link>
                </>
              ) : (
                <>
                  <h2 className="h3">{t('candidates.request')}</h2>
                  <p className="muted small">{t('candidates.request_text')}</p>
                  <MessageForm type="employer" candidateCode={c.code} />
                </>
              )}
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
