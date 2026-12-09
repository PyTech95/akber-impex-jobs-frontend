import { useEffect, useState } from 'react';
import { api } from './api.js';

// Reviews, clients, team and the latest articles for the home page blocks.
// Loaded once per visit and shared by every page that shows them.
const EMPTY = { reviews: [], reviews_total: 0, clients: [], team: [], articles: [] };
let cache = null;
let pending = null;

export function useExtras() {
  const [data, setData] = useState(cache || EMPTY);
  useEffect(() => {
    let active = true;
    if (!pending) {
      pending = api
        .get('/api/public/extras')
        .then((result) => {
          cache = result;
          return result;
        })
        .catch(() => {
          pending = null; // try again on the next page
          return EMPTY;
        });
    }
    pending.then((result) => active && setData(result));
    return () => {
      active = false;
    };
  }, []);
  return data;
}

/** Called by the admin panel after an edit, so the public pages show fresh data. */
export function resetExtras() {
  cache = null;
  pending = null;
}

/** A link is shown only when it is a real web address. */
export const safeUrl = (value) => (/^https?:\/\//i.test(value || '') ? value : '');

/** Turns a RuTube, VK Video or YouTube page link into the address of its player. */
export function videoEmbed(url) {
  const link = safeUrl((url || '').trim());
  if (!link) return '';
  let match = link.match(/rutube\.ru\/(?:video|play\/embed)\/([a-z0-9]+)/i);
  if (match) return `https://rutube.ru/play/embed/${match[1]}`;
  match = link.match(/(?:vk\.com|vkvideo\.ru)\/.*?video(-?\d+)_(\d+)/i);
  if (match) return `https://vk.com/video_ext.php?oid=${match[1]}&id=${match[2]}&hd=2`;
  match = link.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{6,})/i);
  if (match) return `https://www.youtube.com/embed/${match[1]}`;
  return '';
}

/** "2026-12-09" -> "9 December 2026" / "9 декабря 2026 г." */
export function formatDate(value, lang) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return '';
  const [y, m, d] = value.split('-').map(Number);
  try {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(
      new Date(Date.UTC(y, m - 1, d, 12)),
    );
  } catch {
    return value;
  }
}
