import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.jsx';
import { useSite } from '../lib/site.jsx';
import { safeUrl, useExtras } from '../lib/extras.js';
import { NAV_ITEMS } from './Header.jsx';
import { LogoMark } from './ui.jsx';

export default function Footer() {
  const { t, tr, link } = useI18n();
  const { settings } = useSite();
  const extras = useExtras();
  const year = new Date().getFullYear();
  const socials = [
    ['VK', settings.social_vk],
    ['MAX', settings.social_max],
    [t('footer.dzen'), settings.social_dzen],
    ['TenChat', settings.social_tenchat],
  ].filter(([, url]) => safeUrl(url));

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="site-footer__grid">
          <div>
            <Link to={link('')} className="brand">
              <LogoMark />
              <span>
                <span className="brand__name">AKBER IMPEX</span>
                <span className="brand__tag">{t('brand.tagline')}</span>
              </span>
            </Link>
            <p style={{ marginTop: 18, maxWidth: '32ch' }}>{t('footer.about')}</p>
            {socials.length ? (
              <div className="socials" aria-label={t('footer.follow')}>
                <span>{t('footer.follow')}</span>
                {socials.map(([name, url]) => (
                  <a key={name} href={url} target="_blank" rel="noreferrer">{name}</a>
                ))}
              </div>
            ) : null}
          </div>
          <div>
            <h4>{t('footer.candidates')}</h4>
            <ul className="plain">
              <li><Link to={link('/jobs')}>{t('nav.jobs')}</Link></li>
              <li><Link to={link('/visa')}>{t('nav.visa')}</Link></li>
              <li><Link to={link('/placed')}>{t('nav.placed')}</Link></li>
              <li><Link to={link('/account')}>{t('nav.account')}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t('footer.company')}</h4>
            <ul className="plain">
              {NAV_ITEMS.filter(([key]) => ['candidates', 'employers', 'products', 'about', 'contact'].includes(key)).map(
                ([key, path]) => (
                  <li key={key}><Link to={link(path)}>{t(`nav.${key}`)}</Link></li>
                ),
              )}
              {extras.articles.length ? <li><Link to={link('/news')}>{t('nav.news')}</Link></li> : null}
              <li><Link to={link('/reviews')}>{t('nav.reviews')}</Link></li>
            </ul>
          </div>
          <div>
            <h4>{t('footer.contacts')}</h4>
            <ul className="plain">
              {tr(settings, 'address') ? <li>{tr(settings, 'address')}</li> : null}
              {settings.phone ? (
                <li>
                  <a href={`tel:${settings.phone.replace(/[^\d+]/g, '')}`}>{settings.phone}</a>
                  {tr(settings, 'phone_label') ? <small>{tr(settings, 'phone_label')}</small> : null}
                </li>
              ) : null}
              {settings.email ? <li><a href={`mailto:${settings.email}`}>{settings.email}</a></li> : null}
              {tr(settings, 'hours') ? <li>{tr(settings, 'hours')}</li> : null}
            </ul>
          </div>
        </div>
        <div className="site-footer__bottom">
          <span>© {year} AKBER IMPEX. {t('footer.rights')}</span>
          <nav>
            <Link to={link('/privacy')}>{t('footer.privacy')}</Link>
            <Link to="/admin">{t('footer.team_login')}</Link>
          </nav>
        </div>
        <p className="site-footer__credit">
          {t('footer.made_by')}{' '}
          <a href="https://www.pytechdigital.com/" target="_blank" rel="noopener">pytechdigital.com</a>
        </p>
      </div>
    </footer>
  );
}
