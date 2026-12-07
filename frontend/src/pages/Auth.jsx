import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useSite } from '../lib/site.jsx';
import { Field, Loading, Notice, useErrorText } from '../components/ui.jsx';

// Only in-site paths are accepted as a return address after login.
function safeNext(value) {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '';
}

function useAfterLogin() {
  const { link } = useI18n();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  return {
    next,
    target: (user) => (user.role === 'admin' ? '/admin' : link(next || '/account')),
    go(user) {
      navigate(user.role === 'admin' ? '/admin' : link(next || '/account'), { replace: true });
    },
  };
}

export function Login() {
  const { t, link } = useI18n();
  const { user, loading, login } = useAuth();
  const { registration_enabled: registrationEnabled, ready } = useSite();
  const after = useAfterLogin();
  const errorText = useErrorText();
  usePageMeta(t('auth.login_title'), '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState({ busy: false, error: '' });

  if (loading) return <Loading />;
  if (user) return <Navigate to={after.target(user)} replace />;

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, error: '' });
    try {
      after.go(await login(email, password));
    } catch (error) {
      setState({ busy: false, error: errorText(error) });
    }
  }

  return (
    <div className="auth-wrap">
      <div className="panel">
        <p className="eyebrow">{t('nav.account')}</p>
        <h1>{t('auth.login_title')}</h1>
        <p className="muted">{t('auth.login_lead')}</p>
        <form className="form" onSubmit={submit}>
          <Field label={t('form.email')}>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
          </Field>
          <Field label={t('auth.password')}>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </Field>
          {state.error ? <Notice kind="error">{state.error}</Notice> : null}
          <button className="btn btn--primary btn--block" type="submit" disabled={state.busy}>
            {state.busy ? t('common.loading') : t('auth.login_btn')}
          </button>
        </form>
        {ready && registrationEnabled !== false && (
          <p className="small muted center">
            {t('auth.no_account')}{' '}
            <Link to={link(`/register${after.next ? `?next=${encodeURIComponent(after.next)}` : ''}`)} style={{ color: 'var(--pine)', fontWeight: 600 }}>
              {t('auth.create')}
            </Link>
          </p>
        )}
      </div>
    </div>
  );
}

export function Register() {
  const { t, link } = useI18n();
  const { user, loading, register } = useAuth();
  const { registration_enabled: registrationEnabled, ready } = useSite();
  const after = useAfterLogin();
  const errorText = useErrorText();
  usePageMeta(t('auth.register_title'), '');
  const [values, setValues] = useState({ name: '', email: '', phone: '', password: '' });
  const [consent, setConsent] = useState(false);
  const [state, setState] = useState({ busy: false, error: '' });
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: e.target.value }));

  if (user) return <Navigate to={after.target(user)} replace />;
  if (loading || !ready) return <Loading />;
  if (registrationEnabled === false) {
    return (
      <div className="auth-wrap">
        <div className="panel">
          <h1>{t('auth.register_title')}</h1>
          <p>{t('errors.registration_closed')}</p>
          <Link to={link('/jobs')} className="btn btn--primary">{t('nav.jobs')}</Link>
        </div>
      </div>
    );
  }

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, error: '' });
    try {
      after.go(await register({ ...values, consent }));
    } catch (error) {
      setState({ busy: false, error: errorText(error) });
    }
  }

  return (
    <div className="auth-wrap">
      <div className="panel">
        <p className="eyebrow">{t('nav.account')}</p>
        <h1>{t('auth.register_title')}</h1>
        <p className="muted">{t('auth.register_lead')}</p>
        <form className="form" onSubmit={submit}>
          <Field label={`${t('form.name')} *`}>
            <input value={values.name} onChange={set('name')} required minLength={2} maxLength={120} autoComplete="name" />
          </Field>
          <Field label={`${t('form.email')} *`}>
            <input type="email" value={values.email} onChange={set('email')} required maxLength={160} autoComplete="username" />
          </Field>
          <Field label={t('form.phone')} optional>
            <input type="tel" value={values.phone} onChange={set('phone')} maxLength={40} autoComplete="tel" />
          </Field>
          <Field label={`${t('auth.password')} *`} hint={t('auth.password_hint')}>
            <input type="password" value={values.password} onChange={set('password')} required minLength={8} maxLength={64} autoComplete="new-password" />
          </Field>
          <label className="check">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
            <span>
              {t('form.consent')}{' '}
              <Link to={link('/privacy')} target="_blank" rel="noreferrer">{t('form.privacy_link')}</Link>
            </span>
          </label>
          {state.error ? <Notice kind="error">{state.error}</Notice> : null}
          <button className="btn btn--primary btn--block" type="submit" disabled={state.busy}>
            {state.busy ? t('common.loading') : t('auth.register_btn')}
          </button>
        </form>
        <p className="small muted center">
          {t('auth.have_account')}{' '}
          <Link to={link('/login')} style={{ color: 'var(--pine)', fontWeight: 600 }}>{t('auth.login_btn')}</Link>
        </p>
      </div>
    </div>
  );
}
