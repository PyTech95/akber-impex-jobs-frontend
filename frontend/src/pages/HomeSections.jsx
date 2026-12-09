import { Link } from 'react-router-dom';
import {
  ArrowRight, BadgeCheck, Briefcase, Building2, ExternalLink, FileCheck, Files, Languages, Package, PhoneCall,
  PlaneLanding, Play, Quote, SearchX, ScanSearch, ShieldCheck, Star, UserX, Users,
} from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { fileUrl } from '../lib/api.js';
import { formatDate, safeUrl, videoEmbed } from '../lib/extras.js';
import { useRequest } from '../components/RequestDialog.jsx';
import { Avatar, DemoTag, SectionHead } from '../components/ui.jsx';
import { CountUp, Stars } from '../components/widgets.jsx';

/* The blocks below are added to the home page (and reused on other pages).
   Everything that states a fact about the company - numbers, ratings, reviews,
   clients, guarantees - comes from the admin panel and is hidden while empty. */

/** Live counters plus the company's own numbers from the admin panel. */
export function StatStrip({ items }) {
  const visible = items.filter(([value]) => value !== '' && value !== null && value !== undefined);
  if (!visible.length) return null;
  const n = visible.length;
  // columns on wide / medium / narrow screens; the last cell is stretched so no row ends with a hole
  const layout = (cols) => [cols, cols * Math.ceil(n / cols) - n + 1];
  const [lg, lgLast] = layout(n <= 6 ? n : 4);
  const [md, mdLast] = layout(Math.min(n, 3));
  const [, smLast] = layout(Math.min(n, 2));
  const style = { '--lg': lg, '--lg-last': lgLast, '--md': md, '--md-last': mdLast, '--sm-last': smLast };
  return (
    <div className="stats stats--auto" style={style}>
      {visible.map(([value, label], index) => (
        <div className="stat" key={`${label}-${index}`}>
          <div className="stat__value"><CountUp value={value} /></div>
          <div className="stat__label">{label}</div>
        </div>
      ))}
    </div>
  );
}

/** Ratings on review platforms, e.g. "4.9 Yandex Maps, 56 reviews". */
export function RatingBadges({ ratings, className = '' }) {
  const { t } = useI18n();
  const items = (ratings || []).filter((item) => item.platform && item.rating);
  if (!items.length) return null;
  return (
    <ul className={`plain ratings ${className}`}>
      {items.map((item) => {
        const body = (
          <>
            <span className="rating__value"><Star />{item.rating}</span>
            <span className="rating__text">
              <b>{item.platform}</b>
              {item.count ? <small>{t('home.ratings.reviews', { n: item.count })}</small> : null}
            </span>
          </>
        );
        const label = t('home.ratings.aria', { rating: item.rating, platform: item.platform });
        return (
          <li key={item.platform}>
            {safeUrl(item.url) ? (
              <a className="rating" href={item.url} target="_blank" rel="noreferrer" aria-label={label}>{body}</a>
            ) : (
              <span className="rating" aria-label={label}>{body}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Client logos. A client without a logo is shown by name. */
export function ClientsStrip({ clients }) {
  const { t } = useI18n();
  if (!clients?.length) return null;
  return (
    <section className="section--tight clients" aria-label={t('home.clients.title')}>
      <div className="container">
        <p className="eyebrow">{t('home.clients.title')}</p>
        <ul className="plain clients__list">
          {clients.map((client) => {
            const body = client.image_id ? <img src={fileUrl(client.image_id)} alt={client.name} loading="lazy" /> : <span>{client.name}</span>;
            return (
              <li key={client.id} className={client.demo ? 'is-demo' : ''}>
                {safeUrl(client.url) ? <a href={client.url} target="_blank" rel="noreferrer" title={client.name}>{body}</a> : body}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

const SERVICE_META = [
  [Users, '/employers'],
  [ScanSearch, '/candidates'],
  [FileCheck, '/visa'],
  [PlaneLanding, '/visa'],
  [Briefcase, '/jobs'],
  [Package, '/products'],
];

export function Services() {
  const { t, link } = useI18n();
  return (
    <section className="section section--mist" id="services">
      <div className="container">
        <SectionHead
          eyebrow={t('home.services.eyebrow')}
          title={t('home.services.title1')}
          soft={t('home.services.title2')}
          lead={t('home.services.lead')}
        />
        <div className="grid grid--3 services">
          {t('home.services.items').map((item, index) => {
            const [Icon, to] = SERVICE_META[index] || SERVICE_META[0];
            return (
              <Link className="card service-card" key={item.title} to={link(to)}>
                <span className="service-card__icon"><Icon /></span>
                <h3 className="h3">{item.title}</h3>
                <p>{item.text}</p>
                <span className="service-card__more">
                  {t('home.services.more')}
                  <ArrowRight />
                </span>
              </Link>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const PROBLEM_ICONS = [SearchX, ScanSearch, Files, Languages, UserX];

/** Why hiring abroad alone is hard, each with what the agency does about it. */
export function Problems() {
  const { t } = useI18n();
  const { openRequest } = useRequest();
  return (
    <section className="section section--mist" id="why">
      <div className="container">
        <SectionHead
          eyebrow={t('home.problems.eyebrow')}
          title={t('home.problems.title1')}
          soft={t('home.problems.title2')}
          lead={t('home.problems.lead')}
          action={
            <button type="button" className="text-link" onClick={() => openRequest('employer')}>
              {t('home.request.cta')}
              <ArrowRight />
            </button>
          }
        />
        <ol className="plain problems swipe">
          {t('home.problems.items').map((item, index) => {
            const Icon = PROBLEM_ICONS[index] || SearchX;
            return (
              <li className="problem" key={item.title}>
                <span className="problem__icon"><Icon /></span>
                <h3>{item.title}</h3>
                <p>{item.text}</p>
                <p className="problem__answer">
                  <BadgeCheck />
                  <span>{item.answer}</span>
                </p>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

/** Selection funnel: each stage is narrower than the one before. */
export function Funnel() {
  const { t } = useI18n();
  const steps = t('home.funnel.steps');
  return (
    <section className="section" id="selection">
      <div className="container split">
        <div>
          <p className="eyebrow">{t('home.funnel.eyebrow')}</p>
          <h2 className="h2">
            {t('home.funnel.title1')}
            <br />
            <span className="soft">{t('home.funnel.title2')}</span>
          </h2>
          <p className="lead">{t('home.funnel.lead')}</p>
        </div>
        <ol className="plain funnel">
          {steps.map((step, index) => (
            <li key={step.title} style={{ '--w': `${100 - index * (56 / Math.max(1, steps.length - 1))}%` }}>
              <span className="funnel__bar">
                <span className="funnel__num">{String(index + 1).padStart(2, '0')}</span>
                <b>{step.title}</b>
              </span>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

export function Guarantees({ items }) {
  const { t, tr } = useI18n();
  const visible = (items || []).filter((item) => tr(item, 'title'));
  if (!visible.length) return null;
  return (
    <section className="section section--mist" id="guarantees">
      <div className="container">
        <SectionHead
          eyebrow={t('home.guarantees.eyebrow')}
          title={t('home.guarantees.title1')}
          soft={t('home.guarantees.title2')}
          lead={t('home.guarantees.lead')}
        />
        <div className={`grid grid--${Math.min(3, Math.max(2, visible.length))}`}>
          {visible.map((item, index) => (
            <div className="card guarantee" key={index}>
              <span className="guarantee__icon"><ShieldCheck /></span>
              <h3 className="h3">{tr(item, 'title')}</h3>
              {tr(item, 'text') ? <p>{tr(item, 'text')}</p> : null}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Wide call to action that opens the request dialog. */
export function RequestBand() {
  const { t } = useI18n();
  const { openRequest } = useRequest();
  return (
    <section className="section--tight">
      <div className="container">
        <div className="cta-band">
          <div>
            <h2 className="h3">{t('home.request.title')}</h2>
            <p>{t('home.request.text')}</p>
          </div>
          <div className="cta-band__actions">
            <button type="button" className="btn btn--light" onClick={() => openRequest('employer')}>
              {t('home.request.cta')}
              <ArrowRight />
            </button>
            <button type="button" className="btn btn--ghost" onClick={() => openRequest('callback')}>
              <PhoneCall />
              {t('home.request.call')}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function VideoBlock({ url, title }) {
  const { t } = useI18n();
  const link = safeUrl(url);
  if (!link) return null;
  const embed = videoEmbed(link);
  const heading = title || t('home.video.title');
  return (
    <section className="section section--mist" id="video">
      <div className="container">
        <SectionHead eyebrow={t('home.video.eyebrow')} title={heading} />
        {embed ? (
          <div className="video">
            <iframe
              src={embed}
              title={heading}
              loading="lazy"
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            />
          </div>
        ) : (
          <a className="btn btn--primary" href={link} target="_blank" rel="noreferrer">
            <Play />
            {t('home.video.open')}
          </a>
        )}
      </div>
    </section>
  );
}

export function ReviewCard({ review }) {
  const { t, tr, lang } = useI18n();
  const role = [tr(review, 'role'), review.company].filter(Boolean).join(' · ');
  return (
    <article className="card review">
      <div className="review__top">
        <Quote className="review__quote" />
        <span className="row" style={{ gap: 8 }}>
          {review.demo ? <DemoTag /> : null}
          <Stars value={review.rating} label={t('reviews.stars', { n: review.rating })} />
        </span>
      </div>
      <p className="review__text">{tr(review, 'text')}</p>
      <footer className="review__foot">
        <Avatar name={review.author} photoId={review.image_id} size="sm" />
        <span>
          <b>{review.author}</b>
          {role ? <small>{role}</small> : null}
        </span>
        <span className="review__meta">
          {formatDate(review.date, lang) ? <time dateTime={review.date}>{formatDate(review.date, lang)}</time> : null}
          {safeUrl(review.source_url) ? (
            <a href={review.source_url} target="_blank" rel="noreferrer">
              {t('home.reviews.source')}
              <ExternalLink />
            </a>
          ) : null}
        </span>
      </footer>
    </article>
  );
}

export function ReviewsBlock({ reviews, total, ratings }) {
  const { t, link } = useI18n();
  if (!reviews?.length) return null;
  const shown = reviews.slice(0, 3);
  return (
    <section className="section" id="reviews">
      <div className="container">
        <SectionHead
          eyebrow={t('home.reviews.eyebrow')}
          title={t('home.reviews.title1')}
          soft={t('home.reviews.title2')}
          lead={t('home.reviews.lead')}
          action={
            <Link className="text-link" to={link('/reviews')}>
              {total > shown.length ? t('home.reviews.all') : t('home.reviews.leave')}
              <ArrowRight />
            </Link>
          }
        />
        <RatingBadges ratings={ratings} className="ratings--row" />
        <div className={`grid grid--${Math.min(3, Math.max(2, shown.length))}`}>
          {shown.map((review) => (
            <ReviewCard key={review.id} review={review} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function ArticleCard({ article }) {
  const { t, tr, link, lang } = useI18n();
  return (
    <Link className="card article-card" to={link(`/news/${article.slug}`)}>
      <span className={`article-card__media ${article.image_id ? '' : 'article-card__media--empty'}`}>
        {article.image_id ? <img src={fileUrl(article.image_id)} alt="" loading="lazy" /> : <Building2 />}
      </span>
      <span className="article-card__body">
        <span className="tags">
          <span className="tag tag--lime">{t(`news.cat_${article.category || 'company'}`)}</span>
          {article.demo ? <DemoTag /> : null}
        </span>
        <b className="article-card__title">{tr(article, 'title')}</b>
        {tr(article, 'summary') ? <span className="article-card__text">{tr(article, 'summary')}</span> : null}
        <span className="article-card__foot">
          <time dateTime={article.date}>{formatDate(article.date, lang)}</time>
          <span>
            {t('home.news.read')}
            <ArrowRight />
          </span>
        </span>
      </span>
    </Link>
  );
}

export function NewsBlock({ articles }) {
  const { t, link } = useI18n();
  if (!articles?.length) return null;
  return (
    <section className="section section--mist" id="news">
      <div className="container">
        <SectionHead
          eyebrow={t('home.news.eyebrow')}
          title={t('home.news.title1')}
          soft={t('home.news.title2')}
          lead={t('home.news.lead')}
          action={
            <Link className="text-link" to={link('/news')}>
              {t('home.news.all')}
              <ArrowRight />
            </Link>
          }
        />
        <div className="grid grid--3 swipe">
          {articles.slice(0, 3).map((article) => (
            <ArticleCard key={article.id} article={article} />
          ))}
        </div>
      </div>
    </section>
  );
}

export function TeamBlock({ team }) {
  const { t, tr } = useI18n();
  if (!team?.length) return null;
  return (
    <section className="section" id="team">
      <div className="container">
        <SectionHead eyebrow={t('team.eyebrow')} title={t('team.title1')} soft={t('team.title2')} />
        <div className="grid grid--4">
          {team.map((person) => (
            <div className="card person" key={person.id}>
              <Avatar name={person.name} photoId={person.image_id} size="lg" />
              <b>{person.name}</b>
              {tr(person, 'role') ? <span className="person__role">{tr(person, 'role')}</span> : null}
              {tr(person, 'bio') ? <p>{tr(person, 'bio')}</p> : null}
              {person.demo ? <DemoTag /> : null}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
