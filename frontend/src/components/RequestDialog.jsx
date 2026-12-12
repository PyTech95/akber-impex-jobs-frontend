import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Phone, PhoneCall, X } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { track } from '../lib/stats.js';
import { MessageForm } from './forms.jsx';
import { Field, Notice, useErrorText } from './ui.jsx';

// "Request a call" and "Send a request" open the same dialog from anywhere on the site.
const RequestContext = createContext({ openRequest: () => {} });
export const useRequest = () => useContext(RequestContext);

/** Simple modal window for the public site. */
export function Dialog({ title, onClose, children }) {
  const { t } = useI18n();
  const panel = useRef(null);

  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // the page behind does not scroll
    panel.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return (
    <div className="dialog-back" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
        <div className="dialog__head">
          <h2 className="h3">{title}</h2>
          <button type="button" className="dialog__close" onClick={onClose} aria-label={t('request.close')}><X /></button>
        </div>
        <div className="dialog__body">{children}</div>
      </div>
    </div>
  );
}

/** "Call me back": a name and a phone number are enough. */
function CallbackForm() {
  const { t, link } = useI18n();
  const errorText = useErrorText();
  const [values, setValues] = useState({ name: '', phone: '', message: '', website: '' });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState({ busy: false, sent: false, error: '' });
  const set = (key) => (event) => setValues((v) => ({ ...v, [key]: event.target.value }));

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, sent: false, error: '' });
    try {
      await api.post('/api/public/messages', { ...values, type: 'callback', email: '', consent });
      track('lead_callback');
      setState({ busy: false, sent: true, error: '' });
    } catch (error) {
      setState({ busy: false, sent: false, error: errorText(error) });
    }
  }

  if (state.sent) {
    return (
      <Notice kind="ok">
        <strong>{t('form.sent_title')}</strong> {t('request.sent_callback')}
      </Notice>
    );
  }

  return (
    <form className="form" onSubmit={submit}>
      <div className="form__row">
        <Field label={`${t('form.name')} *`}>
          <input value={values.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
        </Field>
        <Field label={`${t('form.phone')} *`}>
          <input type="tel" value={values.phone} onChange={set('phone')} required minLength={7} maxLength={40} autoComplete="tel" placeholder="+7" />
        </Field>
      </div>
      <Field label={t('request.best_time')} optional hint={t('request.best_time_hint')}>
        <input value={values.message} onChange={set('message')} maxLength={200} />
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
        <PhoneCall />
        {state.busy ? t('common.sending') : t('request.send_callback')}
      </button>
    </form>
  );
}

export function RequestProvider({ children }) {
  const { t } = useI18n();
  const location = useLocation();
  const [mode, setMode] = useState(''); // '' | 'callback' | 'employer'
  const openRequest = useCallback((next = 'callback') => setMode(next), []);
  const close = useCallback(() => setMode(''), []);
  const value = useMemo(() => ({ openRequest }), [openRequest]);

  // moving to another page closes the dialog
  useEffect(() => {
    setMode('');
  }, [location.pathname]);

  return (
    <RequestContext.Provider value={value}>
      {children}
      <button type="button" className="call-fab" onClick={() => openRequest('callback')} aria-label={t('request.call_me')} title={t('request.call_me')}>
        <Phone />
      </button>
      {mode ? (
        <Dialog title={t('request.title')} onClose={close}>
          <div className="tabs dialog__tabs" role="tablist">
            {['callback', 'employer'].map((key) => (
              <button key={key} type="button" role="tab" aria-selected={mode === key} onClick={() => setMode(key)}>
                {t(`request.tab_${key}`)}
              </button>
            ))}
          </div>
          <p className="muted dialog__lead">{t(`request.${mode}_lead`)}</p>
          {mode === 'callback' ? <CallbackForm /> : <MessageForm type="employer" />}
        </Dialog>
      ) : null}
    </RequestContext.Provider>
  );
}
