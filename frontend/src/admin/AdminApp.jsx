import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import {
  Briefcase, ExternalLink, FileText, Inbox, Layers, LayoutDashboard, LogOut, Menu, MessageCircle, MessageSquareQuote, Newspaper, Package, Search, Settings, UserRound,
} from 'lucide-react';
import './admin.css';
import { detectLang, I18nProvider, rememberLang, useI18n } from '../i18n/index.jsx';
import { useAuth } from '../lib/auth.jsx';
import { Field, LogoMark, Notice, useErrorText } from '../components/ui.jsx';
import { LangSwitch } from '../components/Header.jsx';
import { AdminProvider, useAdmin } from './ui.jsx';
import Dashboard from './Dashboard.jsx';
import { CandidateEditor, CandidateList } from './Candidates.jsx';
import Applications from './Applications.jsx';
import Jobs from './Jobs.jsx';
import Departments from './Departments.jsx';
import Products from './Products.jsx';
import Messages from './Messages.jsx';
import { Content, AdminSettings } from './Content.jsx';
import { NewsPage, TrustPage } from './Blocks.jsx';
import SeoPage from './Seo.jsx';

function AdminLogin() {
  const { t } = useI18n();
  const { user, login, logout } = useAuth();
  const errorText = useErrorText();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [state, setState] = useState({ busy: false, error: '' });

  async function submit(event) {
    event.preventDefault();
    setState({ busy: true, error: '' });
    try {
      await login(email, password);
      setState({ busy: false, error: '' });
    } catch (error) {
      setState({ busy: false, error: errorText(error) });
    }
  }

  return (
    <div className="adm-login">
      <div className="panel">
        <div className="row row--between">
          <span className="brand">
            <LogoMark />
            <span>
              <span className="brand__name">AKBER IMPEX</span>
              <span className="brand__tag">{t('admin.title')}</span>
            </span>
          </span>
          <LangSwitch />
        </div>
        <h1>{t('admin.login_title')}</h1>
        {user ? (
          <>
            <Notice kind="error">{t('admin.not_admin')}</Notice>
            <button type="button" className="btn btn--outline btn--block" onClick={logout}>{t('auth.logout')}</button>
          </>
        ) : (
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
        )}
        <p className="small center">
          <Link to="/" className="muted">← {t('admin.view_site')}</Link>
        </p>
      </div>
    </div>
  );
}

const NAV = [
  ['', 'dashboard', LayoutDashboard],
  ['candidates', 'candidates', UserRound],
  ['applications', 'applications', Inbox, 'applications_new'],
  ['jobs', 'jobs', Briefcase],
  ['departments', 'departments', Layers],
  ['products', 'products', Package],
  ['messages', 'messages', MessageCircle, 'messages_new'],
  ['trust', 'trust', MessageSquareQuote, 'reviews_new'],
  ['news', 'news', Newspaper],
  ['content', 'content', FileText],
  ['seo', 'seo', Search],
  ['settings', 'settings', Settings],
];

function Shell() {
  const { t } = useI18n();
  const { user, logout } = useAuth();
  const { counts } = useAdmin();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    document.title = `${t('admin.title')} | AKBER IMPEX`;
  }, [t]);

  return (
    <div className="adm">
      <aside className={`adm-side ${open ? 'open' : ''}`}>
        <Link to="/admin" className="brand">
          <LogoMark />
          <span>
            <span className="brand__name">AKBER IMPEX</span>
            <span className="brand__tag">{t('admin.title')}</span>
          </span>
        </Link>
        <nav className="adm-nav">
          {NAV.map(([path, key, Icon, countKey]) => (
            <NavLink key={key} to={`/admin/${path}`.replace(/\/$/, '')} end={path === ''}>
              <Icon />
              {t(`admin.nav.${key}`)}
              {countKey && counts[countKey] ? <span className="count">{counts[countKey]}</span> : null}
            </NavLink>
          ))}
        </nav>
        <div className="adm-side__foot">
          <LangSwitch />
          <a className="adm-side__link" href="/" target="_blank" rel="noreferrer">
            <ExternalLink />
            {t('admin.view_site')}
          </a>
          <button type="button" className="adm-side__link" onClick={logout}>
            <LogOut />
            {t('auth.logout')}
          </button>
          <span className="adm-user">{user.email}</span>
        </div>
      </aside>
      <div>
        <div className="adm-mobilebar">
          <span>AKBER IMPEX</span>
          <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Menu"><Menu size={20} /></button>
        </div>
        <main className="adm-main" onClick={() => open && setOpen(false)}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="candidates" element={<CandidateList />} />
            <Route path="candidates/new" element={<CandidateEditor />} />
            <Route path="candidates/:id" element={<CandidateEditor />} />
            <Route path="applications" element={<Applications />} />
            <Route path="jobs" element={<Jobs />} />
            <Route path="departments" element={<Departments />} />
            <Route path="products" element={<Products />} />
            <Route path="messages" element={<Messages />} />
            <Route path="trust" element={<TrustPage />} />
            <Route path="news" element={<NewsPage />} />
            <Route path="seo" element={<SeoPage />} />
            <Route path="content" element={<Content />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="*" element={<Dashboard />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function Gate() {
  const { user, loading } = useAuth();
  const { t } = useI18n();
  if (loading) return <div className="loading">{t('common.loading')}</div>;
  if (!user || user.role !== 'admin') return <AdminLogin />;
  return (
    <AdminProvider>
      <Shell />
    </AdminProvider>
  );
}

export default function AdminApp() {
  const [lang, setLangState] = useState(detectLang);
  const setLang = useCallback((next) => {
    rememberLang(next);
    setLangState(next);
  }, []);
  return (
    <I18nProvider lang={lang} setLang={setLang}>
      <Gate />
    </I18nProvider>
  );
}
