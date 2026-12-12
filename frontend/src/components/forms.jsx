import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Send } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { track } from '../lib/stats.js';
import { Field, Notice, useErrorText } from './ui.jsx';

function Consent({ checked, onChange }) {
  const { t, link } = useI18n();
  return (
    <label className="check">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} required />
      <span>
        {t('form.consent')}{' '}
        <Link to={link('/privacy')} target="_blank" rel="noreferrer">{t('form.privacy_link')}</Link>
      </span>
    </label>
  );
}

// Hidden field that real visitors never fill in; bots usually do.
function Honeypot({ value, onChange }) {
  return (
    <div className="hp" aria-hidden="true">
      <label>
        Website
        <input type="text" tabIndex={-1} autoComplete="off" value={value} onChange={(e) => onChange(e.target.value)} />
      </label>
    </div>
  );
}

const EMPTY_MESSAGE = {
  name: '', email: '', phone: '', city: '', company: '', position: '', headcount: '', product: '', message: '', website: '',
};

/** Contact form (type="contact"), employer staffing request (type="employer")
    and product enquiry (type="product"). */
export function MessageForm({ type = 'contact', candidateCode = '', product = '' }) {
  const { t } = useI18n();
  const errorText = useErrorText();
  const [values, setValues] = useState({ ...EMPTY_MESSAGE, candidate_code: candidateCode, product });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState({ busy: false, sent: false, error: '' });
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));
  const employer = type === 'employer';
  const enquiry = type === 'product';

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, sent: false, error: '' });
    try {
      await api.post('/api/public/messages', { ...values, type, consent });
      track(`lead_${type}`); // lead_contact, lead_employer, lead_product
      setValues({ ...EMPTY_MESSAGE, candidate_code: '' });
      setConsent(false);
      setState({ busy: false, sent: true, error: '' });
    } catch (error) {
      setState({ busy: false, sent: false, error: errorText(error) });
    }
  }

  if (state.sent) {
    return (
      <Notice kind="ok">
        <strong>{t('form.sent_title')}</strong>{' '}
        {employer ? t('form.sent_employer') : enquiry ? t('form.sent_product') : t('form.sent_contact')}
      </Notice>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form__row">
        <Field label={`${t('form.name')} *`}>
          <input value={values.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
        </Field>
        <Field label={`${t('form.email')} *`}>
          <input type="email" value={values.email} onChange={set('email')} required maxLength={160} autoComplete="email" />
        </Field>
      </div>
      <div className="form__row">
        <Field label={t('form.phone')} optional>
          <input type="tel" value={values.phone} onChange={set('phone')} maxLength={40} autoComplete="tel" />
        </Field>
        {employer || enquiry ? (
          <Field label={employer ? `${t('form.company')} *` : t('form.company')} optional={enquiry}>
            <input value={values.company} onChange={set('company')} required={employer} maxLength={160} autoComplete="organization" />
          </Field>
        ) : (
          <Field label={t('form.city')} optional>
            <input value={values.city} onChange={set('city')} maxLength={80} />
          </Field>
        )}
      </div>
      {employer ? (
        <>
          <div className="form__row">
            <Field label={`${t('form.position')} *`}>
              <input value={values.position} onChange={set('position')} required maxLength={160} />
            </Field>
            <Field label={t('form.headcount')} optional>
              <input value={values.headcount} onChange={set('headcount')} maxLength={40} inputMode="numeric" />
            </Field>
          </div>
          <Field label={t('form.candidate_code')} optional hint={t('form.candidate_code_hint')}>
            <input value={values.candidate_code} onChange={set('candidate_code')} maxLength={20} placeholder="AI-0001" />
          </Field>
        </>
      ) : null}
      {enquiry ? (
        <Field label={`${t('form.product')} *`}>
          <input value={values.product} onChange={set('product')} required maxLength={200} />
        </Field>
      ) : null}
      <Field
        label={employer ? t('form.conditions') : enquiry ? t('form.product_details') : `${t('form.message')} *`}
        optional={employer || enquiry}
      >
        <textarea value={values.message} onChange={set('message')} required={!employer && !enquiry} maxLength={4000} />
      </Field>
      <Honeypot value={values.website} onChange={(website) => setValues((v) => ({ ...v, website }))} />
      <Consent checked={consent} onChange={setConsent} />
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      <div className="row row--between">
        <button className="btn btn--primary" type="submit" disabled={state.busy}>
          <Send />
          {state.busy ? t('common.sending') : employer ? t('form.submit_request') : enquiry ? t('form.submit_enquiry') : t('form.submit_message')}
        </button>
        <span className="small muted">{t('common.required_note')}</span>
      </div>
    </form>
  );
}

const EMPTY_APPLY = { name: '', email: '', phone: '', city: '', country: '', position: '', message: '', website: '' };

/** Application with a resume, for visitors without an account.
    With `job` it is an application for that vacancy, otherwise a general resume. */
export function ApplyForm({ job = null }) {
  const { t, lang } = useI18n();
  const errorText = useErrorText();
  const fileRef = useRef(null);
  const [values, setValues] = useState(EMPTY_APPLY);
  const [file, setFile] = useState(null);
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState({ busy: false, sent: false, error: '' });
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function submit(event) {
    event.preventDefault();
    if (!file) return;
    setState({ busy: true, sent: false, error: '' });
    try {
      await api.upload('/api/public/apply', {
        ...values,
        job_id: job ? job.id : '',
        lang,
        consent: consent ? 'true' : 'false',
        resume: file,
      });
      track('job_apply');
      setValues(EMPTY_APPLY);
      setFile(null);
      setConsent(false);
      if (fileRef.current) fileRef.current.value = '';
      setState({ busy: false, sent: true, error: '' });
    } catch (error) {
      setState({ busy: false, sent: false, error: errorText(error) });
    }
  }

  if (state.sent) {
    return (
      <Notice kind="ok">
        <strong>{t('form.sent_title')}</strong> {t('form.sent_apply')}
      </Notice>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      <Field label={`${t('form.name')} *`}>
        <input value={values.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
      </Field>
      <div className="form__row">
        <Field label={`${t('form.email')} *`}>
          <input type="email" value={values.email} onChange={set('email')} required maxLength={160} autoComplete="email" />
        </Field>
        <Field label={`${t('form.phone')} *`}>
          <input type="tel" value={values.phone} onChange={set('phone')} required maxLength={40} autoComplete="tel" />
        </Field>
      </div>
      <div className="form__row">
        <Field label={t('form.country')} optional>
          <input value={values.country} onChange={set('country')} maxLength={80} autoComplete="country-name" />
        </Field>
        <Field label={t('form.city')} optional>
          <input value={values.city} onChange={set('city')} maxLength={80} />
        </Field>
      </div>
      {job ? null : (
        <Field label={`${t('form.desired_position')} *`}>
          <input value={values.position} onChange={set('position')} required maxLength={160} />
        </Field>
      )}
      <Field label={`${t('form.resume')} *`} hint={t('form.resume_hint')}>
        <input
          ref={fileRef}
          type="file"
          required
          accept=".pdf,.doc,.docx,.rtf,.odt"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
        />
      </Field>
      <Field label={t('form.cover')} optional>
        <textarea value={values.message} onChange={set('message')} maxLength={2000} style={{ minHeight: 96 }} />
      </Field>
      <Honeypot value={values.website} onChange={(website) => setValues((v) => ({ ...v, website }))} />
      <Consent checked={consent} onChange={setConsent} />
      {state.error ? <Notice kind="error">{state.error}</Notice> : null}
      <button className="btn btn--primary btn--block" type="submit" disabled={state.busy}>
        <Send />
        {state.busy ? t('common.sending') : t('form.submit_apply')}
      </button>
    </form>
  );
}
