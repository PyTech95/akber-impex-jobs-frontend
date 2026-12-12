/* Visitor statistics: Yandex Metrica and, if switched on, Google Analytics 4.

   The counter numbers come from the site settings (Admin -> SEO). Nothing is
   loaded until the visitor agrees in the notice at the bottom of the page, and
   the choice can be changed on the Privacy page. Without a counter number this
   file does nothing at all. */

const KEY = 'akber_stats'; // 'yes' | 'no'
let ids = { metrica: '', ga4: '' };
let started = false;
const listeners = new Set();

export function statsChoice() {
  try {
    return localStorage.getItem(KEY) || '';
  } catch {
    return 'no'; // storage is off: do not count, do not ask
  }
}

export const statsNames = () => [ids.metrica && 'Яндекс Метрика', ids.ga4 && 'Google Analytics'].filter(Boolean);
export const statsConfigured = () => Boolean(ids.metrica || ids.ga4);

export function onStatsChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function start() {
  if (started || !statsConfigured() || statsChoice() !== 'yes') return;
  started = true;
  if (ids.metrica) {
    window.ym = window.ym || function ym(...args) {
      (window.ym.a = window.ym.a || []).push(args);
    };
    window.ym.l = Date.now();
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js';
    document.head.appendChild(script);
    // defer: page views are sent by pageView() below, one per address; no session recording (webvisor)
    window.ym(Number(ids.metrica), 'init', { defer: true, clickmap: true, trackLinks: true, accurateTrackBounce: true });
  }
  if (ids.ga4) {
    window.dataLayer = window.dataLayer || [];
    window.gtag = function gtag() {
      window.dataLayer.push(arguments); // eslint-disable-line prefer-rest-params
    };
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${ids.ga4}`;
    document.head.appendChild(script);
    window.gtag('js', new Date());
    window.gtag('config', ids.ga4, { send_page_view: false });
  }
  pageView();
}

/** Called once the site settings are loaded. */
export function configureStats(settings) {
  ids = { metrica: settings?.seo_metrica_id || '', ga4: settings?.seo_ga4_id || '' };
  listeners.forEach((listener) => listener());
  start();
}

export function chooseStats(answer) {
  try {
    localStorage.setItem(KEY, answer ? 'yes' : 'no');
  } catch {
    /* ignore */
  }
  listeners.forEach((listener) => listener());
  if (answer) start();
  else if (started) window.location.reload(); // the simplest honest way to stop a running counter
}

/** One page view. Waits a moment so that the new page title is already in place. */
export function pageView() {
  if (!started || window.location.pathname.startsWith('/admin')) return;
  setTimeout(() => {
    const address = window.location.href;
    if (ids.metrica) window.ym(Number(ids.metrica), 'hit', address, { title: document.title });
    if (ids.ga4) window.gtag('event', 'page_view', { page_location: address, page_title: document.title });
  }, 500);
}

/** A goal: a form that was sent. The names are listed in the README, to create the same goals in Metrica. */
export function track(goal) {
  if (!started) return;
  if (ids.metrica) window.ym(Number(ids.metrica), 'reachGoal', goal);
  if (ids.ga4) window.gtag('event', goal);
}
