import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Link2, Share2, Star, X } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { chooseStats, onStatsChange, statsChoice, statsConfigured, statsNames } from '../lib/stats.js';

/** Number that counts up once when it scrolls into view ("1 642", "97%", "12+"). */
export function CountUp({ value }) {
  const text = String(value ?? '');
  const match = text.match(/^(\D*?)(\d[\d\s.,]*)(.*)$/);
  const target = match ? Number(match[2].replace(/[\s,]/g, '')) : NaN;
  const animate = Boolean(match) && Number.isFinite(target) && Number.isInteger(target) && target > 0;
  // null = show the real number. It is the default, so the number is right even
  // before the block is scrolled into view, without scripts, or in a page preview.
  const [shown, setShown] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    setShown(null);
    if (!animate || !ref.current) return undefined;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced || typeof IntersectionObserver === 'undefined') return undefined;
    let frame;
    // starts as the block's first pixel enters the screen, before the digits are in view
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      const started = performance.now();
      const step = (time) => {
        const progress = Math.min(1, (time - started) / 900);
        setShown(progress < 1 ? Math.round(target * (1 - (1 - progress) ** 3)) : null);
        if (progress < 1) frame = requestAnimationFrame(step);
      };
      setShown(0);
      frame = requestAnimationFrame(step);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [animate, target]);

  if (!animate) return <span>{text}</span>;
  const current = shown ?? target;
  // keep the thousands separator the admin typed ("1 642")
  const grouped = /\d[\s,]\d{3}/.test(match[2]) ? current.toLocaleString('ru-RU').replace(/[\u00a0\u202f]/g, ' ') : String(current);
  return (
    <span ref={ref}>
      {match[1]}
      {grouped}
      {match[3]}
    </span>
  );
}

export function Stars({ value, label }) {
  const stars = Math.max(0, Math.min(5, Math.round(Number(value) || 0)));
  if (!stars) return null;
  return (
    <span className="stars" role="img" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={n <= stars ? 'on' : ''} />
      ))}
    </span>
  );
}

/** Article text typed in the admin panel: paragraphs, "## " headings and "- " lists.
    Rendered as plain React elements, so no HTML from the text is ever executed. */
export function RichText({ text }) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  return (
    <div className="prose">
      {blocks.map((block, index) => {
        const lines = block.split('\n').map((line) => line.trim());
        if (lines.every((line) => /^[-•]\s+/.test(line))) {
          return (
            <ul key={index}>
              {lines.map((line, i) => (
                <li key={i}>{line.replace(/^[-•]\s+/, '')}</li>
              ))}
            </ul>
          );
        }
        if (/^##\s+/.test(lines[0]) && lines.length === 1) return <h2 key={index}>{lines[0].replace(/^##\s+/, '')}</h2>;
        return <p key={index}>{lines.join(' ')}</p>;
      })}
    </div>
  );
}

/** Share a page: VK for the Russian version, WhatsApp for the English one
    (that is where each audience is), plus "copy link" and the phone's own share sheet. */
export function Share({ title }) {
  const { t, lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const url = typeof window !== 'undefined' ? window.location.href : '';
  const encoded = encodeURIComponent(url);
  const text = encodeURIComponent(title || '');
  const canNative = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      /* clipboard blocked: the address bar still has the link */
    }
  }

  return (
    <div className="share">
      <span className="share__label">{t('share.label')}</span>
      {lang === 'ru' ? (
        <a className="share__btn" href={`https://vk.com/share.php?url=${encoded}&title=${text}`} target="_blank" rel="noreferrer">VK</a>
      ) : (
        <a className="share__btn" href={`https://wa.me/?text=${text}%20${encoded}`} target="_blank" rel="noreferrer">WhatsApp</a>
      )}
      <button type="button" className="share__btn" onClick={copy}>
        {copied ? <Check /> : <Link2 />}
        {copied ? t('share.copied') : t('share.copy')}
      </button>
      {canNative ? (
        <button type="button" className="share__btn share__btn--icon" aria-label={t('share.label')} onClick={() => navigator.share({ title, url }).catch(() => {})}>
          <Share2 />
        </button>
      ) : null}
    </div>
  );
}

const COOKIE_KEY = 'akber_notice_ok';

/** One-time note that the site keeps the language choice and sign-in on the device. */
export function CookieNotice() {
  const { t, link } = useI18n();
  const [open, setOpen] = useState(false);
  // visitor statistics (Admin -> SEO): when a counter is set up, the visitor is asked first
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    const check = () => setAsk(statsConfigured() && statsChoice() === '');
    check();
    return onStatsChange(check);
  }, []);

  useEffect(() => {
    try {
      setOpen(localStorage.getItem(COOKIE_KEY) !== '1');
    } catch {
      setOpen(false); // storage is off, so nothing is kept anyway
    }
  }, []);

  const close = () => {
    try {
      localStorage.setItem(COOKIE_KEY, '1');
    } catch {
      /* ignore */
    }
    setOpen(false);
  };
  if (ask) {
    const answer = (yes) => () => {
      chooseStats(yes);
      close();
    };
    return (
      <div className="cookie cookie--ask" role="region" aria-label={t('cookie.more')}>
        <p>
          {t('cookie.stats_text', { names: statsNames().join(', ') })} <Link to={link('/privacy')}>{t('cookie.more')}</Link>
        </p>
        <button type="button" className="btn btn--primary btn--sm" onClick={answer(true)}>{t('cookie.accept')}</button>
        <button type="button" className="btn btn--outline btn--sm" onClick={answer(false)}>{t('cookie.decline')}</button>
      </div>
    );
  }
  if (!open) return null;
  return (
    <div className="cookie" role="region" aria-label={t('cookie.more')}>
      <p>
        {t('cookie.text')} <Link to={link('/privacy')}>{t('cookie.more')}</Link>
      </p>
      <button type="button" className="btn btn--primary btn--sm" onClick={close}>{t('cookie.ok')}</button>
      <button type="button" className="cookie__x" onClick={close} aria-label={t('request.close')}><X /></button>
    </div>
  );
}
