import { lazy, Suspense, useCallback, useEffect } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { detectLang, I18nProvider, LANGS, rememberLang, useI18n } from './i18n/index.jsx';
import { AuthProvider } from './lib/auth.jsx';
import { SiteProvider, useSite } from './lib/site.jsx';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import { Notice } from './components/ui.jsx';
import { RequestProvider } from './components/RequestDialog.jsx';
import { usePageFade, useScrollReveal, useScrolledFlag } from './lib/motion.js';
import { CookieNotice } from './components/widgets.jsx';
import { useHead } from './lib/head.js';
import { configureStats, pageView } from './lib/stats.js';
import Home from './pages/Home.jsx';
import Jobs from './pages/Jobs.jsx';
import JobDetail from './pages/JobDetail.jsx';
import Candidates, { CandidateDetail, Placed } from './pages/Candidates.jsx';
import Contact from './pages/Contact.jsx';
import Products from './pages/Products.jsx';
import News, { Article } from './pages/News.jsx';
import Reviews from './pages/Reviews.jsx';
import { About, Employers, NotFound, Privacy, Visa } from './pages/Info.jsx';
import { Login, Register } from './pages/Auth.jsx';
import Account from './pages/Account.jsx';

// The admin panel is loaded only when someone opens /admin.
const AdminApp = lazy(() => import('./admin/AdminApp.jsx'));

/** "/" (and any address without a language) opens in the visitor's language. */
function LanguageRedirect() {
  const location = useLocation();
  return <Navigate to={`/${detectLang()}${location.pathname === '/' ? '' : location.pathname}${location.search}${location.hash}`} replace />;
}

function ScrollManager() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      // wait for the page to render before jumping to the section
      const timer = setTimeout(() => {
        document.getElementById(hash.slice(1))?.scrollIntoView();
      }, 80);
      return () => clearTimeout(timer);
    }
    window.scrollTo(0, 0);
    return undefined;
  }, [pathname, hash]);
  return null;
}

function OfflineNotice() {
  const { t } = useI18n();
  const { failed } = useSite();
  if (!failed) return null;
  return (
    <div className="container" style={{ paddingTop: 16 }}>
      <Notice kind="error">{t('errors.network')}</Notice>
    </div>
  );
}

function PublicLayout() {
  const { lang } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const setLang = useCallback(
    (next) => {
      rememberLang(next); // the visitor's choice wins over the browser language from now on
      const rest = location.pathname.replace(/^\/(ru|en)(?=\/|$)/, '');
      navigate(`/${next}${rest}${location.search}${location.hash}`);
    },
    [location, navigate],
  );

  // motion: blocks fade up on scroll, pages fade in, the sticky header lifts off
  useScrollReveal(LANGS.includes(lang));
  usePageFade(location.pathname.replace(/^\/(ru|en)(?=\/|$)/, ''));
  useScrolledFlag();

  if (!LANGS.includes(lang)) return <LanguageRedirect />;

  return (
    <I18nProvider lang={lang} setLang={setLang}>
      <RequestProvider>
        <SkipLink />
        <ScrollManager />
        <Header />
        <OfflineNotice />
        <main id="main">
          <Outlet />
        </main>
        <Footer />
        <CookieNotice />
      </RequestProvider>
    </I18nProvider>
  );
}

function SkipLink() {
  const { t } = useI18n();
  return <a className="skip-link" href="#main">{t('common.skip')}</a>;
}

/** Admin addresses are matched first, so "/admin/candidates" can never be
    mistaken for a public page in a language called "admin". */
function AppRoutes() {
  const { pathname, search } = useLocation();
  const { settings, ready } = useSite();

  // title, description and the other search-engine tags of the current address
  useHead();
  // visitor statistics: start once the settings are known, then one page view per address
  useEffect(() => {
    if (ready) configureStats(settings);
  }, [ready, settings]);
  useEffect(() => {
    pageView();
  }, [pathname, search]);

  if (/^\/admin(\/|$)/.test(pathname)) {
    return (
      <Routes>
        <Route
          path="/admin/*"
          element={
            <Suspense fallback={<div className="loading">…</div>}>
              <AdminApp />
            </Suspense>
          }
        />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route path="/" element={<LanguageRedirect />} />
      <Route path="/:lang" element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="jobs" element={<Jobs />} />
        <Route path="jobs/:id" element={<JobDetail />} />
        <Route path="candidates" element={<Candidates />} />
        <Route path="candidates/:id" element={<CandidateDetail />} />
        <Route path="placed" element={<Placed />} />
        <Route path="visa" element={<Visa />} />
        <Route path="employers" element={<Employers />} />
        <Route path="products" element={<Products />} />
        <Route path="products/:slug" element={<Products />} />
        <Route path="news" element={<News />} />
        <Route path="news/:slug" element={<Article />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="about" element={<About />} />
        <Route path="contact" element={<Contact />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="account" element={<Account />} />
        <Route path="privacy" element={<Privacy />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SiteProvider>
          <AppRoutes />
        </SiteProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
