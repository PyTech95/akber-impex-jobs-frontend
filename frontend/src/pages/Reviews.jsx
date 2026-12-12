import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Star } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { track } from '../lib/stats.js';
import { useSite } from '../lib/site.jsx';
import { Empty, Field, Loading, Notice, PageHead, useErrorText } from '../components/ui.jsx';
import { RatingBadges, ReviewCard } from './HomeSections.jsx';

const BLANK = { author: '', company: '', role: '', text: '', email: '', website: '' };

/** Anyone can send a review; it is shown only after the team approves it. */
function ReviewForm() {
  const { t, link, lang } = useI18n();
  const errorText = useErrorText();
  const [values, setValues] = useState(BLANK);
  const [rating, setRating] = useState(5);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState({ busy: false, sent: false, error: '' });
  const set = (key) => (event) => setValues((v) => ({ ...v, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, sent: false, error: '' });
    try {
      await api.post('/api/public/reviews', { ...values, rating, lang, consent });
      track('review_sent');
      setValues(BLANK);
      setConsent(false);
      setState({ busy: false, sent: true, error: '' });
    } catch (error) {
      setState({ busy: false, sent: false, error: errorText(error) });
    }
  }

  if (state.sent) {
    return (
      <Notice kind="ok">
        <strong>{t('form.sent_title')}</strong> {t('reviews.sent')}
      </Notice>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form__row">
        <Field label={`${t('reviews.name')} *`}>
          <input value={values.author} onChange={set('author')} required minLength={2} maxLength={120} autoComplete="name" />
        </Field>
        <Field label={t('reviews.company')} optional>
          <input value={values.company} onChange={set('company')} maxLength={160} autoComplete="organization" />
        </Field>
      </div>
      <div className="form__row">
        <Field label={t('reviews.role')} optional>
          <input value={values.role} onChange={set('role')} maxLength={160} />
        </Field>
        <Field label={t('reviews.email')} optional hint={t('reviews.email_hint')}>
          <input type="email" value={values.email} onChange={set('email')} maxLength={160} autoComplete="email" />
        </Field>
      </div>
      <fieldset className="star-input">
        <legend>{t('reviews.rating')}</legend>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={n <= rating ? 'on' : ''}>
            <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => setRating(n)} />
            <Star aria-hidden="true" />
            <span className="sr-only">{t('reviews.stars', { n })}</span>
          </label>
        ))}
      </fieldset>
      <Field label={`${t('reviews.text')} *`} hint={t('reviews.text_hint')}>
        <textarea value={values.text} onChange={set('text')} required minLength={20} maxLength={3000} rows={5} />
      </Field>
      <div className="hp" aria-hidden="true">
        <label>
          Website
          <input type="text" tabIndex={-1} autoComplete="off" value={values.website} onChange={set('website')} />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} required />
        <span>
          {t('form.consent')}{' '}
          <Link to={link('/privacy')} target="_blank" rel="noreferrer">{t('form.privacy_link')}</Link>
        </span>
      </label>
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      <button className="btn btn--primary" type="submit" disabled={state.busy}>
        <Send />
        {state.busy ? t('common.sending') : t('reviews.send')}
      </button>
    </form>
  );
}

export default function Reviews() {
  const { t } = useI18n();
  const { settings } = useSite();
  const [items, setItems] = useState(null);
  usePageMeta(t('reviews.title'), t('reviews.lead'));

  useEffect(() => {
    let active = true;
    api
      .get('/api/public/reviews')
      .then((data) => active && setItems(data.items))
      .catch(() => active && setItems([]));
    return () => {
      active = false;
    };
  }, []);

  return (
    <>
      <PageHead eyebrow={t('nav.reviews')} title={t('reviews.h1')} lead={t('reviews.lead')}>
        <RatingBadges ratings={settings.ratings} className="ratings--row" />
      </PageHead>
      <section className="section--tight">
        <div className="container detail">
          <div>
            {items === null ? <Loading /> : null}
            {items && !items.length ? <Empty title={t('reviews.empty_title')} text={t('reviews.empty_text')} /> : null}
            <div className="review-list">
              {(items || []).map((review) => (
                <ReviewCard key={review.id} review={review} />
              ))}
            </div>
          </div>
          <aside className="detail__aside" id="form">
            <div className="panel">
              <h2 className="h3">{t('reviews.form_title')}</h2>
              <p className="muted small" style={{ marginTop: 6 }}>{t('reviews.form_lead')}</p>
              <ReviewForm />
            </div>
          </aside>
        </div>
      </section>
    </>
  );
}
