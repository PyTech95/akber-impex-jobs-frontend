import { useEffect, useState } from 'react';
// Content pages: visa process, about, employers, privacy, 404.
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useSite } from '../lib/site.jsx';
import { chooseStats, onStatsChange, statsChoice } from '../lib/stats.js';
import { MessageForm } from '../components/forms.jsx';
import { Faq, Notice, PageHead, SectionHead } from '../components/ui.jsx';
import { useExtras } from '../lib/extras.js';
import { ClientsStrip, Funnel, Guarantees, TeamBlock } from './HomeSections.jsx';

const pad = (n) => String(n).padStart(2, '0');

export function Visa() {
  const { t, tr, link } = useI18n();
  const { settings } = useSite();
  usePageMeta(t('visa.title'), t('visa.lead'));
  const steps = (settings.visa_steps || []).filter((step) => tr(step, 'title'));

  return (
    <>
      <PageHead eyebrow={t('home.visa.eyebrow')} title={t('visa.h1')} lead={t('visa.lead')} />
      <section className="section--tight">
        <div className="container detail">
          <div>
            <h2 className="h3" style={{ marginBottom: 26 }}>{t('visa.steps_title')}</h2>
            <ol className="plain timeline">
              {steps.map((step, index) => (
                <li key={index}>
                  <span className="timeline__num">{pad(index + 1)}</span>
                  <div>
                    <h3>{tr(step, 'title')}</h3>
                    <p>{tr(step, 'text')}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <aside className="detail__aside">
            <div className="panel">
              <h2 className="h3">{t('visa.docs_title')}</h2>
              <ul className="plain ticks">
                {t('visa.docs').map((item) => (
                  <li key={item}><Check />{item}</li>
                ))}
              </ul>
              <Notice>{t('visa.note')}</Notice>
            </div>
          </aside>
        </div>
      </section>
      <section className="section--tight" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-band">
            <div>
              <h2 className="h3" style={{ fontSize: 24 }}>{t('visa.cta_title')}</h2>
              <p>{t('visa.cta_text')}</p>
            </div>
            <div className="row">
              <Link className="btn btn--light" to={link('/jobs')}>
                {t('home.jobs.all')}
                <ArrowRight />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

export function About() {
  const { t, tr, link } = useI18n();
  const { settings, stats } = useSite();
  const extras = useExtras();
  usePageMeta(t('about.title'), t('about.lead'));
  const paragraphs = tr(settings, 'about').split(/\n{2,}/).filter(Boolean);

  return (
    <>
      <PageHead eyebrow={t('nav.about')} title={t('about.h1')} lead={t('about.lead')} />
      <section className="section--tight">
        <div className="container split">
          <div className="prose">
            <h2>AKBER IMPEX</h2>
            {paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
          <div className="stats" style={{ gridTemplateColumns: '1fr 1fr' }}>
            {[
              [stats.jobs, t('home.stats.jobs')],
              [stats.profiles, t('home.stats.profiles')],
              [stats.placed, t('home.stats.placed')],
              [stats.departments, t('home.stats.departments')],
            ].map(([value, label], index) => (
              <div
                className="stat"
                key={label}
                style={{ borderRight: index % 2 ? 0 : undefined, borderBottom: index < 2 ? '1px solid var(--line)' : 0 }}
              >
                <div className="stat__value">{value}</div>
                <div className="stat__label">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section section--mist">
        <div className="container">
          <SectionHead eyebrow={t('about.values_eyebrow')} title={t('about.values_title')} />
          <div className="grid grid--3">
            {t('about.values').map((value) => (
              <div className="card" key={value.title} style={{ padding: 28 }}>
                <h3 className="h3">{value.title}</h3>
                <p className="muted" style={{ marginTop: 10, fontSize: 15 }}>{value.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <TeamBlock team={extras.team} />
      <ClientsStrip clients={extras.clients} />

      <section className="section">
        <div className="container">
          <SectionHead
            eyebrow={t('about.process_eyebrow')}
            title={t('about.process_title1')}
            soft={t('about.process_title2')}
            lead={t('about.process_lead')}
          />
          <ol className="plain steps">
            {t('about.process').map((step, index) => (
              <li key={step.title}>
                <span className="steps__num">{pad(index + 1)}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </li>
            ))}
          </ol>
          <p style={{ marginTop: 40 }}>
            <Link className="btn btn--primary" to={link('/contact')}>
              {t('about.cta')}
              <ArrowRight />
            </Link>
          </p>
        </div>
      </section>
    </>
  );
}

export function Employers() {
  const { t } = useI18n();
  const { settings } = useSite();
  const extras = useExtras();
  const [params] = useSearchParams();
  usePageMeta(t('employers.title'), t('employers.lead'));
  const steps = t('home.employers.steps');
  const faqs = (settings.faqs || []).slice(-2);

  return (
    <>
      <PageHead eyebrow={t('home.employers.eyebrow')} title={t('employers.h1')} lead={t('employers.lead')} />
      <section className="section--tight">
        <div className="container detail">
          <div>
            <h2 className="h3" style={{ marginBottom: 26 }}>{t('home.employers.steps_label')}</h2>
            <ol className="plain timeline">
              {steps.map((step, index) => (
                <li key={step.title}>
                  <span className="timeline__num">{pad(index + 1)}</span>
                  <div>
                    <h3>{step.title}</h3>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            {faqs.length ? (
              <div style={{ marginTop: 44 }}>
                <Faq items={faqs} />
              </div>
            ) : null}
          </div>
          <aside className="detail__aside">
            <div className="panel">
              <h2 className="h3">{t('employers.form_title')}</h2>
              <MessageForm type="employer" candidateCode={params.get('candidate') || ''} />
            </div>
          </aside>
        </div>
      </section>
      <Funnel />
      <Guarantees items={settings.guarantees} />
      <ClientsStrip clients={extras.clients} />
    </>
  );
}

/** Shown only while a visitor counter is set up in Admin -> SEO. */
function StatsSection() {
  const { t } = useI18n();
  const { settings } = useSite();
  const [choice, setChoice] = useState(statsChoice());
  useEffect(() => onStatsChange(() => setChoice(statsChoice())), []);
  if (!settings.seo_metrica_id && !settings.seo_ga4_id) return null;
  const names = [settings.seo_metrica_id && 'Яндекс Метрика', settings.seo_ga4_id && 'Google Analytics'].filter(Boolean);
  return (
    <div className="stack" id="statistics">
      <h2>{t('privacy.stats_title')}</h2>
      <p>{t('privacy.stats_text', { names: names.join(', ') })}</p>
      {settings.seo_metrica_id ? <p>{t('privacy.stats_metrica')}</p> : null}
      {settings.seo_ga4_id ? <p>{t('privacy.stats_ga')}</p> : null}
      <p>
        <b>{choice === 'yes' ? t('privacy.stats_yes') : t('privacy.stats_no')}</b>
      </p>
      <p>
        <button type="button" className="btn btn--outline btn--sm" onClick={() => chooseStats(choice !== 'yes')}>
          {choice === 'yes' ? t('privacy.stats_stop') : t('privacy.stats_allow')}
        </button>
      </p>
    </div>
  );
}

export function Privacy() {
  const { t } = useI18n();
  usePageMeta(t('privacy.title'), '');
  return (
    <>
      <PageHead eyebrow="AKBER IMPEX" title={t('privacy.title')} />
      <section className="section--tight">
        <div className="container prose" style={{ maxWidth: 780 }}>
          {t('privacy.sections').map((section) => (
            <div key={section.title} className="stack">
              <h2>{section.title}</h2>
              <p>{section.text}</p>
            </div>
          ))}
          <StatsSection />
        </div>
      </section>
    </>
  );
}

export function NotFound() {
  const { t, link } = useI18n();
  usePageMeta(t('notfound.title'), '');
  return (
    <section className="section">
      <div className="container center stack">
        <p className="eyebrow" style={{ justifyContent: 'center' }}>404</p>
        <h1 className="h1">{t('notfound.title')}</h1>
        <p className="lead" style={{ marginInline: 'auto' }}>{t('notfound.text')}</p>
        <p style={{ paddingTop: 12 }}>
          <Link className="btn btn--primary" to={link('')}>{t('notfound.home')}</Link>
        </p>
      </div>
    </section>
  );
}
