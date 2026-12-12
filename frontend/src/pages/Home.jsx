import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Check, FileCheck, MapPin, Plane, Search, Users } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useSite } from '../lib/site.jsx';
import { api, fileUrl } from '../lib/api.js';
import { CandidateCard, DeptCard, JobCard, PlacedCard } from '../components/cards.jsx';
import { MessageForm } from '../components/forms.jsx';
import { Empty, Faq, SectionHead } from '../components/ui.jsx';
import { ContactDetails } from './Contact.jsx';
import { ProductsTeaser } from './Products.jsx';
import { MAP_HEIGHT, MAP_LAND, MAP_PINS, MAP_WIDTH } from '../lib/worldMap.js';
import { useExtras } from '../lib/extras.js';
import {
  ClientsStrip, Funnel, Guarantees, NewsBlock, Problems, RatingBadges, RequestBand, ReviewsBlock, Services, StatStrip, VideoBlock,
} from './HomeSections.jsx';

// India → Russia route on a real world map (coastlines only, no borders).
// The pins stand on New Delhi and Moscow; the map is positioned with CSS
// (see .hero__map) so that both stay in view on every screen width.
function HeroRoute({ from, to }) {
  const { moscow, delhi } = MAP_PINS;
  const arc = `M${delhi.x} ${delhi.y} Q ${delhi.x - 37} ${delhi.y - 67.4} ${moscow.x} ${moscow.y}`;
  return (
    <div className="hero__route" aria-hidden="true">
      <div className="hero__map">
        <svg className="hero__land" viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}>
          <defs>
            {/* the route is drawn from India to Russia once, when the page opens */}
            <mask id="hero-arc-mask" maskUnits="userSpaceOnUse" x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT}>
              <path className="hero__arc-reveal" d={arc} pathLength="100" />
            </mask>
          </defs>
          <path id="hero-land" d={MAP_LAND} />
          <use href="#hero-land" x={-MAP_WIDTH} />
          <use href="#hero-land" x={MAP_WIDTH} />
          <g mask="url(#hero-arc-mask)">
            <path className="hero__arc" d={arc} vectorEffect="non-scaling-stroke" />
          </g>
          {/* a light that keeps travelling along the route */}
          <g className="hero__flyer" opacity="0">
            <circle className="hero__flyer-halo" r="9" />
            <circle r="3.2" />
            <animateMotion dur="3.6s" begin="2.6s" repeatCount="indefinite" path={arc} calcMode="spline" keyTimes="0;1" keySplines="0.45 0 0.55 1" />
            <animate attributeName="opacity" dur="3.6s" begin="2.6s" repeatCount="indefinite" values="0;1;1;0" keyTimes="0;0.14;0.82;1" />
          </g>
        </svg>
        <span className="hero__point hero__point--to" style={{ left: `${moscow.left}%`, top: `${moscow.top}%` }}>
          <i className="hero__ping" />
          <span>{to}</span>
        </span>
        <span className="hero__point hero__point--from" style={{ left: `${delhi.left}%`, top: `${delhi.top}%` }}>
          <i className="hero__ping" />
          <span>{from}</span>
        </span>
      </div>
    </div>
  );
}

function JobSearch({ cities }) {
  const { t, tr, link, lang } = useI18n();
  const { departments } = useSite();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [city, setCity] = useState('');
  const [department, setDepartment] = useState('');

  function submit(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (q.trim()) params.set('q', q.trim());
    if (city) params.set('city', city);
    if (department) params.set('department', department);
    const qs = params.toString();
    navigate(link(`/jobs${qs ? `?${qs}` : ''}`));
  }

  return (
    <form className="job-search" onSubmit={submit} role="search">
      <label className="control">
        <Search />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('jobs.keyword')} aria-label={t('jobs.keyword')} />
      </label>
      <label className="control">
        <select value={city} onChange={(e) => setCity(e.target.value)} aria-label={t('jobs.city')}>
          <option value="">{t('jobs.all_cities')}</option>
          {cities.map((c) => (
            <option key={c.en} value={c.en}>{c[lang] || c.en}</option>
          ))}
        </select>
      </label>
      <label className="control">
        <select value={department} onChange={(e) => setDepartment(e.target.value)} aria-label={t('jobs.department')}>
          <option value="">{t('jobs.all_departments')}</option>
          {departments.map((d) => (
            <option key={d.id} value={d.id}>{tr(d, 'name')}</option>
          ))}
        </select>
      </label>
      <button className="btn btn--primary" type="submit">{t('common.search')}</button>
    </form>
  );
}

export default function Home() {
  const { t, tr, link } = useI18n();
  const { settings, departments, stats } = useSite();
  const extras = useExtras();
  usePageMeta('', '');

  const [jobs, setJobs] = useState({ items: [], cities: [] });
  const [featured, setFeatured] = useState([]);
  const [placed, setPlaced] = useState([]);

  useEffect(() => {
    let active = true;
    api.get('/api/public/jobs', { limit: 4 }).then((data) => active && setJobs(data)).catch(() => {});
    api
      .get('/api/public/candidates', { featured: true, limit: 4 })
      .then((data) => {
        if (data.items.length) return data;
        return api.get('/api/public/candidates', { limit: 4 });
      })
      .then((data) => active && setFeatured(data.items))
      .catch(() => {});
    api.get('/api/public/candidates', { section: 'placed', limit: 4 }).then((data) => active && setPlaced(data.items)).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const heroPhoto = settings.hero_image_id ? fileUrl(settings.hero_image_id) : '';
  const employerSteps = t('home.employers.steps');
  const statItems = [
    [stats.jobs, t('home.stats.jobs')],
    [stats.profiles, t('home.stats.profiles')],
    [stats.placed, t('home.stats.placed')],
    [stats.departments, t('home.stats.departments')],
    // the company's own numbers, entered in the admin panel
    ...(settings.figures || []).map((figure) => [figure.value, tr(figure, 'label')]),
  ];

  return (
    <>
      {/* Hero */}
      <section className="hero">
        <div className="container">
          <div className="hero__grid">
            <div className="hero__copy">
              {/* one heading for search engines: the phrase people look for, then the headline */}
              <h1 className="hero__h1">
                <span className="eyebrow">{t('home.hero.eyebrow')}</span>
                <span className="h1">
                  {t('home.hero.title1')}
                  <br />
                  <span className="soft">{t('home.hero.title2')}</span>
                </span>
              </h1>
              <p className="lead">{t('home.hero.lead')}</p>
              <div className="hero__actions">
                <Link className="btn btn--primary" to={link('/jobs')}>{t('home.hero.cta_jobs')}</Link>
                <Link className="text-link" to={link('/employers')}>
                  {t('home.hero.cta_hire')}
                  <ArrowRight />
                </Link>
              </div>
              <div className="hero__note">
                <span className="hero__note-icon"><Users size={18} /></span>
                <span>
                  {t('home.hero.note1')}
                  <br />
                  {t('home.hero.note2')}
                </span>
              </div>
            </div>
            <div className={`hero__visual ${heroPhoto ? 'hero__visual--photo' : ''}`}>
              {heroPhoto ? (
                <img className="hero__photo" src={heroPhoto} alt="" />
              ) : (
                <HeroRoute from={t('home.hero.route_from')} to={t('home.hero.route_to')} />
              )}
              {tr(settings, 'address') ? (
                <span className="hero__chip"><MapPin />{tr(settings, 'address')}</span>
              ) : null}
              <div className="hero__caption">
                <span className="eyebrow">{t('home.hero.card_eyebrow')}</span>
                <p>
                  {t('home.hero.card_title1')}
                  <br />
                  {t('home.hero.card_title2')}
                </p>
              </div>
              <div className="hero__float">
                <span className="hero__float-icon"><Plane size={19} /></span>
                <span>
                  <strong>{t('home.hero.float1')}</strong>
                  {t('home.hero.float2')}
                </span>
              </div>
            </div>
          </div>
          <ul className="plain hero__checks">
            {t('home.hero.checks').map((item) => (
              <li key={item}><Check />{item}</li>
            ))}
          </ul>
          <RatingBadges ratings={settings.ratings} className="hero__ratings" />
        </div>
      </section>

      {/* Numbers, counted live from the database */}
      <section className="section--tight" style={{ paddingTop: 12 }}>
        <div className="container">
          <StatStrip items={statItems} />
        </div>
      </section>

      {/* Client logos and the list of services */}
      <ClientsStrip clients={extras.clients} />
      <Services />

      {/* Departments */}
      {departments.length ? (
        <section className="section" id="departments">
          <div className="container">
            <SectionHead
              eyebrow={t('home.departments.eyebrow')}
              title={t('home.departments.title1')}
              soft={t('home.departments.title2')}
              lead={t('home.departments.lead')}
            />
            <div className="grid grid--4">
              {departments.map((dept) => (
                <DeptCard key={dept.id} dept={dept} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Vacancies */}
      <section className="section section--mist" id="jobs">
        <div className="container">
          <SectionHead
            eyebrow={t('home.jobs.eyebrow')}
            title={t('home.jobs.title1')}
            soft={t('home.jobs.title2')}
            lead={t('home.jobs.lead')}
            action={
              <Link className="text-link" to={link('/jobs')}>
                {t('home.jobs.all')}
                <ArrowRight />
              </Link>
            }
          />
          <JobSearch cities={jobs.cities} />
          {jobs.items.length ? (
            <div className="job-list">
              {jobs.items.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          ) : (
            <Empty title={t('jobs.empty_title')} text={t('jobs.empty_text')}>
              <Link className="btn btn--primary" to={link('/jobs#resume')}>{t('jobs.send_resume')}</Link>
            </Empty>
          )}
        </div>
      </section>

      {/* Featured candidate profiles */}
      {featured.length ? (
        <section className="section" id="candidates">
          <div className="container">
            <SectionHead
              eyebrow={t('home.candidates.eyebrow')}
              title={t('home.candidates.title1')}
              soft={t('home.candidates.title2')}
              lead={t('home.candidates.lead')}
              action={
                <Link className="text-link" to={link('/candidates')}>
                  {t('home.candidates.all')}
                  <ArrowRight />
                </Link>
              }
            />
            <div className="grid grid--4">
              {featured.map((candidate) => (
                <CandidateCard key={candidate.id} candidate={candidate} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Why hiring abroad alone is hard */}
      <Problems />

      {/* Employers */}
      <section className="section section--deep" id="employers">
        <div className="container split">
          <div>
            <p className="eyebrow">{t('home.employers.eyebrow')}</p>
            <h2 className="h2">
              {t('home.employers.title1')}
              <br />
              <span style={{ color: 'var(--lime)' }}>{t('home.employers.title2')}</span>
            </h2>
            <p className="lead">{t('home.employers.text')}</p>
            <p style={{ paddingTop: 10 }}>
              <Link className="btn btn--light" to={link('/employers')}>
                {t('home.employers.cta')}
                <ArrowRight />
              </Link>
            </p>
          </div>
          <div className="dark-steps">
            <div className="dark-steps__label">{t('home.employers.steps_label')}</div>
            <ol className="plain">
              {employerSteps.map((step, index) => (
                <li key={step.title}>
                  <span className="dark-steps__num">0{index + 1}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* How candidates are selected, guarantees, and a quick way to send a request */}
      <Funnel />
      <Guarantees items={settings.guarantees} />
      <RequestBand />
      <VideoBlock url={settings.video_url} title={tr(settings, 'video_title')} />

      {/* Products the company supplies */}
      <ProductsTeaser />

      {/* Already placed */}
      {placed.length ? (
        <section className="section" id="placed">
          <div className="container">
            <SectionHead
              eyebrow={t('home.placed.eyebrow')}
              title={t('home.placed.title1')}
              soft={t('home.placed.title2')}
              lead={t('home.placed.lead')}
              action={
                <Link className="text-link" to={link('/placed')}>
                  {t('home.placed.all')}
                  <ArrowRight />
                </Link>
              }
            />
            <div className="grid grid--4">
              {placed.map((candidate) => (
                <PlacedCard key={candidate.id} candidate={candidate} />
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Visa and relocation */}
      {settings.visa_steps?.length ? (
        <section className="section section--mist" id="visa">
          <div className="container">
            <SectionHead
              eyebrow={t('home.visa.eyebrow')}
              title={t('home.visa.title1')}
              soft={t('home.visa.title2')}
              lead={t('home.visa.lead')}
              action={
                <Link className="text-link" to={link('/visa')}>
                  {t('home.visa.more')}
                  <ArrowRight />
                </Link>
              }
            />
            <ol className="plain steps">
              {settings.visa_steps.slice(0, 4).map((step, index) => (
                <li key={index}>
                  <span className="steps__num">0{index + 1}</span>
                  <h3>{tr(step, 'title')}</h3>
                  <p>{tr(step, 'text')}</p>
                </li>
              ))}
            </ol>
            {settings.visa_steps.length > 4 ? (
              <p className="small muted" style={{ marginTop: 26, display: 'flex', alignItems: 'center', gap: 9 }}>
                <FileCheck size={16} />
                {t('home.visa.and_more', { n: settings.visa_steps.length - 4 })}
              </p>
            ) : null}
          </div>
        </section>
      ) : null}

      {/* Reviews, then news and articles */}
      <ReviewsBlock reviews={extras.reviews} total={extras.reviews_total} ratings={settings.ratings} />
      <NewsBlock articles={extras.articles} />

      {/* FAQ */}
      {settings.faqs?.length ? (
        <section className="section" id="faq">
          <div className="container split">
            <div>
              <p className="eyebrow">{t('home.faq.eyebrow')}</p>
              <h2 className="h2">{t('home.faq.title')}</h2>
              <p className="lead">{t('home.faq.lead')}</p>
            </div>
            <Faq items={settings.faqs} />
          </div>
        </section>
      ) : null}

      {/* Contact */}
      <section className="section section--mist" id="contact">
        <div className="container split">
          <div>
            <p className="eyebrow">{t('home.contact.eyebrow')}</p>
            <h2 className="h2">
              {t('home.contact.title1')}
              <br />
              <span className="soft">{t('home.contact.title2')}</span>
            </h2>
            <p className="lead">{t('home.contact.lead')}</p>
            <div style={{ paddingTop: 12 }}>
              <ContactDetails />
            </div>
          </div>
          <div className="panel">
            <MessageForm type="contact" />
          </div>
        </div>
      </section>
    </>
  );
}
