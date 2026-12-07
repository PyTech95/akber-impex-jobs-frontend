import { createContext, useContext, useEffect, useMemo } from 'react';
import ru from './ru.js';
import en from './en.js';

export const LANGS = ['ru', 'en'];
export const DEFAULT_LANG = 'ru';
const DICTS = { ru, en };
const STORAGE_KEY = 'akber_lang';

export function rememberLang(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore */
  }
}

/**
 * Which language to open the site in:
 * 1. the visitor's own earlier choice (RU / EN switch),
 * 2. otherwise the first supported language of their browser,
 * 3. otherwise Russian.
 */
export function detectLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (LANGS.includes(saved)) return saved;
  } catch {
    /* ignore */
  }
  const preferred =
    typeof navigator !== 'undefined'
      ? navigator.languages?.length
        ? navigator.languages
        : [navigator.language || '']
      : [];
  for (const tag of preferred) {
    const code = String(tag).toLowerCase().slice(0, 2);
    if (LANGS.includes(code)) return code;
  }
  return DEFAULT_LANG;
}

function lookup(dict, key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), dict);
}

const I18nContext = createContext(null);

export function I18nProvider({ lang, setLang, children }) {
  const value = useMemo(() => {
    const other = lang === 'ru' ? 'en' : 'ru';
    // t('home.title') -> text; {name} placeholders are filled from `vars`
    const t = (key, vars) => {
      let text = lookup(DICTS[lang], key);
      if (text === undefined) text = lookup(DICTS.en, key);
      if (text === undefined) return key;
      if (vars && typeof text === 'string') {
        text = text.replace(/\{(\w+)\}/g, (_, name) => (vars[name] ?? ''));
      }
      return text;
    };
    // tr(job, 'title') -> job.title_ru or job.title_en, falling back to the other language
    const tr = (obj, field) => (obj && (obj[`${field}_${lang}`] || obj[`${field}_${other}`])) || '';
    // link('/jobs') -> '/ru/jobs'
    const link = (path = '') => `/${lang}${path}`;
    return { lang, other, t, tr, link, setLang };
  }, [lang, setLang]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export const useI18n = () => useContext(I18nContext);

/** Sets the browser tab title and description for the current page. */
export function usePageMeta(title, description) {
  const { t } = useI18n();
  useEffect(() => {
    document.title = title ? `${title} | AKBER IMPEX` : t('meta.title');
    const meta = document.querySelector('meta[name="description"]');
    if (meta) meta.setAttribute('content', description || t('meta.description'));
  }, [title, description, t]);
}
