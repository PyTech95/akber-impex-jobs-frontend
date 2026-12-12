import { useEffect, useState } from 'react';
import { ExternalLink, Save } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { useSite } from '../lib/site.jsx';
import { Field } from '../components/ui.jsx';
import { PageHead, useAdmin } from './ui.jsx';

const CODES = ['seo_google_verification', 'seo_yandex_verification', 'seo_metrica_id', 'seo_ga4_id'];
const FIELDS = [
  ['title', 'ru', 65],
  ['title', 'en', 65],
  ['description', 'ru', 160],
  ['description', 'en', 160],
];

/** How long the text is, next to the length search engines usually show in full. */
function Count({ text, best }) {
  const length = (text || '').length;
  return (
    <small className={length > best ? 'seo-count seo-count--long' : 'seo-count'}>
      {length} / {best}
    </small>
  );
}

/** Search engines: verification codes, visitor counters, and the title and description of every page. */
export default function SeoPage() {
  const { t } = useI18n();
  const { notify, fail } = useAdmin();
  const { reload: reloadSite } = useSite();
  const [form, setForm] = useState(null);
  const [info, setInfo] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/api/admin/settings'), api.get('/api/admin/seo')])
      .then(([settings, overview]) => {
        setInfo(overview);
        setForm({
          ...Object.fromEntries(CODES.map((key) => [key, settings[key] || ''])),
          pages: settings.seo_pages || {},
        });
      })
      .catch(fail);
  }, [fail]);

  if (!form || !info) return <div className="loading">{t('common.loading')}</div>;

  const setCode = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const setPage = (page, name) => (e) =>
    setForm((f) => ({ ...f, pages: { ...f.pages, [page]: { ...f.pages[page], [name]: e.target.value } } }));

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const { pages, ...codes } = form;
      const saved = await api.put('/api/admin/settings', { ...codes, seo_pages: pages });
      setForm({ ...Object.fromEntries(CODES.map((key) => [key, saved[key] || ''])), pages: saved.seo_pages || {} });
      notify(t('common.saved'));
      reloadSite();
    } catch (error) {
      fail(error);
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save}>
      <PageHead title={t('admin.seo.title')} text={t('admin.seo.lead')}>
        <button className="btn btn--primary" type="submit" disabled={busy}><Save />{busy ? t('common.loading') : t('common.save')}</button>
      </PageHead>

      <div className="stack">
        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.seo.engines')}</h2></div>
          <div className="adm-card__body adm-form">
            <div className="cols">
              <Field label={t('admin.seo.yandex')} hint={t('admin.seo.yandex_hint')}>
                <input value={form.seo_yandex_verification} onChange={setCode('seo_yandex_verification')} maxLength={400} spellCheck={false} />
              </Field>
              <Field label={t('admin.seo.google')} hint={t('admin.seo.google_hint')}>
                <input value={form.seo_google_verification} onChange={setCode('seo_google_verification')} maxLength={400} spellCheck={false} />
              </Field>
            </div>
            <div className="cols">
              <Field label={t('admin.seo.metrica')} hint={t('admin.seo.metrica_hint')}>
                <input value={form.seo_metrica_id} onChange={setCode('seo_metrica_id')} maxLength={20} inputMode="numeric" spellCheck={false} />
              </Field>
              <Field label={t('admin.seo.ga4')} hint={t('admin.seo.ga4_hint')}>
                <input value={form.seo_ga4_id} onChange={setCode('seo_ga4_id')} maxLength={24} placeholder="G-" spellCheck={false} />
              </Field>
            </div>
            <p className="seo-links">
              <span>{t('admin.seo.files')}:</span>
              <a href="/sitemap.xml" target="_blank" rel="noopener">sitemap.xml <ExternalLink /></a>
              <a href="/robots.txt" target="_blank" rel="noopener">robots.txt <ExternalLink /></a>
            </p>
          </div>
        </div>

        <div className="adm-card">
          <div className="adm-card__head"><h2>{t('admin.seo.pages')}</h2></div>
          <div className="adm-card__body">
            <p className="muted" style={{ marginBottom: 18 }}>{t('admin.seo.pages_hint')}</p>
            {info.pages.map((page) => (
              <details className="seo-page" key={page.key}>
                <summary>
                  <b>{t(`admin.seo.names.${page.key}`)}</b>
                  <span>/{'{ru|en}'}{page.path ? `/${page.path}` : ''}</span>
                  {Object.values(form.pages[page.key] || {}).some(Boolean) ? <em>{t('admin.seo.own')}</em> : null}
                </summary>
                <div className="adm-form">
                  {[0, 2].map((start) => (
                    <div className="cols" key={start}>
                      {FIELDS.slice(start, start + 2).map(([kind, lang, best]) => {
                        const name = `${kind}_${lang}`;
                        const value = form.pages[page.key]?.[name] || '';
                        const Tag = kind === 'title' ? 'input' : 'textarea';
                        return (
                          <label className="field" key={name}>
                            <span>
                              {t(`admin.seo.f_${kind}`)} · {lang.toUpperCase()}
                              <Count text={value || page[name]} best={best} />
                            </span>
                            <Tag
                              value={value}
                              placeholder={page[name]}
                              rows={kind === 'title' ? undefined : 3}
                              maxLength={kind === 'title' ? 120 : 320}
                              onChange={setPage(page.key, name)}
                            />
                          </label>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </form>
  );
}
