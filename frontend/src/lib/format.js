// Language-aware formatting helpers.
const locale = (lang) => (lang === 'ru' ? 'ru-RU' : 'en-GB');

export function money(value, lang) {
  return new Intl.NumberFormat(locale(lang)).format(value);
}

const CURRENCY = { RUB: '₽', USD: '$', EUR: '€', INR: '₹' };

export function salary(job, t, lang) {
  const sign = CURRENCY[job.currency] || job.currency || '₽';
  const { salary_min: min, salary_max: max } = job;
  const month = t('common.per_month');
  if (min && max && min !== max) return `${money(min, lang)} – ${money(max, lang)} ${sign} ${month}`;
  if (min && max) return `${money(min, lang)} ${sign} ${month}`;
  if (min) return `${t('common.from')} ${money(min, lang)} ${sign} ${month}`;
  if (max) return `${t('common.up_to')} ${money(max, lang)} ${sign} ${month}`;
  return t('common.negotiable');
}

// 1 год, 2 года, 5 лет / 1 year, 2 years
export function years(n, lang) {
  if (n === null || n === undefined || n === '') return '';
  if (lang === 'ru') {
    const mod10 = n % 10;
    const mod100 = n % 100;
    const word = mod10 === 1 && mod100 !== 11 ? 'год' : mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14) ? 'года' : 'лет';
    return `${n} ${word}`;
  }
  return `${n} ${n === 1 ? 'year' : 'years'}`;
}

// "2026-10" -> "октябрь 2026" / "October 2026"
export function monthYear(value, lang) {
  if (!value) return '';
  const match = /^(\d{4})-(\d{1,2})/.exec(value);
  if (!match) return value;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  const text = new Intl.DateTimeFormat(locale(lang), { month: 'long', year: 'numeric' }).format(date);
  return text.replace(' г.', '').replace(/^./, (ch) => ch.toUpperCase());
}

export function shortDate(iso, lang) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale(lang), { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function dateTime(iso, lang) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(locale(lang), {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
}

export function initials(name) {
  return (name || '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');
}

// Multi-line text from the admin panel -> list items
export const lines = (text) => (text || '').split('\n').map((s) => s.trim()).filter(Boolean);

// "a, b ,c" -> ["a","b","c"]
export const splitList = (text) => (text || '').split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
