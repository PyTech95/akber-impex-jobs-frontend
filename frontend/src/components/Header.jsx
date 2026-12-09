import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ArrowUpRight, Clock, Menu, Phone, UserRound, X } from 'lucide-react';
import { LANGS, useI18n } from '../i18n/index.jsx';
import { useAuth } from '../lib/auth.jsx';
import { useSite } from '../lib/site.jsx';
import { useExtras } from '../lib/extras.js';
import { useRequest } from './RequestDialog.jsx';
import { Brand } from './ui.jsx';

export const NAV_ITEMS = [
  ['jobs', '/jobs'],
  ['candidates', '/candidates'],
  ['placed', '/placed'],
  ['visa', '/visa'],
  ['employers', '/employers'],
  ['products', '/products'],
  ['about', '/about'],
  ['contact', '/contact'],
];

export function LangSwitch() {
  const { lang, setLang } = useI18n();
  return (
    <div className="lang-switch" role="group" aria-label="Language / Язык">
      {LANGS.map((code) => (
        <button key={code} type="button" aria-pressed={lang === code} onClick={() => setLang(code)}>
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** Slim bar above the menu: phone, working hours, news and reviews, and the two request buttons. */
function TopBar({ extraLinks }) {
  const { t, tr, link } = useI18n();
  const { settings } = useSite();
  const { openRequest } = useRequest();
  const hours = tr(settings, 'hours');
  return (
    <div className="topbar">
      <div className="container topbar__inner">
        <div className="topbar__info">
          {settings.phone ? (
            <a href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`}>
              <Phone />
              {settings.phone}
            </a>
          ) : null}
          {hours ? (
            <span className="topbar__hours">
              <Clock />
              {hours}
            </span>
          ) : null}
        </div>
        <div className="topbar__actions">
          {extraLinks.map(([key, path]) => (
            <Link key={key} className="topbar__link" to={link(path)}>{t(`nav.${key}`)}</Link>
          ))}
          <button type="button" className="topbar__btn" onClick={() => openRequest('callback')}>{t('request.call_me')}</button>
          <button type="button" className="topbar__btn topbar__btn--solid" onClick={() => openRequest('employer')}>{t('request.leave')}</button>
        </div>
      </div>
    </div>
  );
}

export default function Header() {
  const { t, link } = useI18n();
  const { user } = useAuth();
  const extras = useExtras();
  // News and Reviews appear in the menus once there is something to read.
  const extraLinks = [
    extras.articles.length ? ['news', '/news'] : null,
    extras.reviews_total ? ['reviews', '/reviews'] : null,
  ].filter(Boolean);
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [location.pathname]);

  const accountLink = user?.role === 'admin' ? '/admin' : link('/account');

  return (
    <>
    <TopBar extraLinks={extraLinks} />
    <header className="site-header">
      <div className="container site-header__inner">
        <Brand to={link('')} />
        <nav className="site-nav" aria-label={t('nav.menu')}>
          {NAV_ITEMS.map(([key, path]) => (
            <NavLink key={key} to={link(path)}>
              {t(`nav.${key}`)}
            </NavLink>
          ))}
        </nav>
        <div className="header-tools">
          <LangSwitch />
          {user ? (
            <Link className="btn btn--primary btn--sm" to={accountLink}>
              <UserRound />
              {user.role === 'admin' ? t('nav.admin') : t('nav.account')}
            </Link>
          ) : (
            <Link className="btn btn--primary btn--sm" to={link('/login')}>
              {t('nav.login')}
            </Link>
          )}
          <button
            type="button"
            className="menu-btn"
            aria-expanded={open}
            aria-label={open ? t('nav.close') : t('nav.menu')}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      <div className={`mobile-nav ${open ? 'open' : ''}`}>
        <nav className="container" aria-label={t('nav.menu')}>
          {NAV_ITEMS.map(([key, path]) => (
            <Link key={key} to={link(path)}>
              {t(`nav.${key}`)}
              <ArrowUpRight size={18} />
            </Link>
          ))}
          {extraLinks.map(([key, path]) => (
            <Link key={key} to={link(path)}>
              {t(`nav.${key}`)}
              <ArrowUpRight size={18} />
            </Link>
          ))}
          <Link to={user ? accountLink : link('/login')}>
            {user ? (user.role === 'admin' ? t('nav.admin') : t('nav.account')) : t('nav.login')}
            <ArrowUpRight size={18} />
          </Link>
        </nav>
      </div>
    </header>
    </>
  );
}
