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
  try {
    // the same choice for the server, which sends an address without a language to /ru or /en
    document.cookie = `${STORAGE_KEY}=${lang}; path=/; max-age=31536000; samesite=lax`;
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

/**
 * Kept so that pages can go on naming themselves. The title, description and
 * the other search-engine tags of every address are written by the server and
 * kept in step by lib/head.js, so this hook has nothing left to do.
 */
// eslint-disable-next-line no-unused-vars
export function usePageMeta(title, description) {}
