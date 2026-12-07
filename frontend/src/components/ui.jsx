import { useEffect, useState } from 'react';
import {
  Apple, Bean, Briefcase, BriefcaseMedical, Carrot, ChefHat, ChevronDown, CircleAlert, CircleCheck, Citrus,
  Coffee, Factory, Fish, Grape, HardHat, HeartPulse, Info, Leaf, Milk, Monitor, Nut, Package, Pill, Salad,
  Scissors, ShoppingBasket, Soup, Sparkles, Sprout, Syringe, Truck, Users, Warehouse, Wheat, Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/index.jsx';
import { api, fileUrl } from '../lib/api.js';
import { initials } from '../lib/format.js';

/* ---------- Brand ---------- */
export function LogoMark({ className = 'brand__mark' }) {
  return (
    <svg className={className} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#173f35" />
      <path d="M32 13 13 51h9.2l9.8-20.6L41.8 51H51L32 13Z" fill="#fafbf8" />
      <path d="M25.5 44h13l3.4 7H22.1l3.4-7Z" fill="#bd9d63" />
    </svg>
  );
}

export function Brand({ to }) {
  const { t } = useI18n();
  return (
    <Link to={to} className="brand" aria-label={`AKBER IMPEX — ${t('nav.home')}`}>
      <LogoMark />
      <span>
        <span className="brand__name">AKBER IMPEX</span>
        <span className="brand__tag">{t('brand.tagline')}</span>
      </span>
    </Link>
  );
}

/* ---------- Department icons (chosen in the admin panel) ---------- */
export const DEPT_ICONS = {
  briefcase: Briefcase,
  construction: HardHat,
  factory: Factory,
  warehouse: Warehouse,
  hospitality: ChefHat,
  manpower: Users,
  digital: Monitor,
  agriculture: Sprout,
  healthcare: HeartPulse,
  transport: Truck,
  cleaning: Sparkles,
  sewing: Scissors,
  technical: Wrench,
};

export function DeptIcon({ name, ...props }) {
  const Icon = DEPT_ICONS[name] || Briefcase;
  return <Icon {...props} />;
}

/* ---------- Product category icons (chosen in the admin panel) ---------- */
export const PRODUCT_ICONS = {
  package: Package,
  basket: ShoppingBasket,
  carrot: Carrot,
  salad: Salad,
  apple: Apple,
  citrus: Citrus,
  grape: Grape,
  leaf: Leaf,
  bowl: Soup,
  wheat: Wheat,
  bean: Bean,
  nut: Nut,
  coffee: Coffee,
  milk: Milk,
  fish: Fish,
  medical: BriefcaseMedical,
  syringe: Syringe,
  pill: Pill,
};

export function ProductIcon({ name, ...props }) {
  const Icon = PRODUCT_ICONS[name] || Package;
  return <Icon {...props} />;
}

/* ---------- Small building blocks ---------- */
function PrivatePhoto({ path, name }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let active = true;
    let objectUrl;
    api.photo(path).then((blob) => {
      if (active) {
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      }
    }).catch(() => { /* keep initials if the photo was removed */ });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return src ? <img src={src} alt="" /> : initials(name);
}

export function Avatar({ name, photoId, privatePath, size = '' }) {
  let content = initials(name);
  if (photoId) {
    content = privatePath
      ? <PrivatePhoto key={privatePath + photoId} path={privatePath} name={name} />
      : <img src={fileUrl(photoId)} alt="" loading="lazy" />;
  }
  return (
    <span className={`avatar ${size ? `avatar--${size}` : ''}`} aria-hidden="true">
      {content}
    </span>
  );
}

export function Notice({ kind = 'info', children }) {
  const Icon = kind === 'ok' ? CircleCheck : kind === 'error' ? CircleAlert : Info;
  return (
    <div className={`notice notice--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
      <Icon />
      <div>{children}</div>
    </div>
  );
}

/** Translates an API error into a message in the current language. */
export function useErrorText() {
  const { t } = useI18n();
  return (error) => {
    const code = error?.code;
    if (code) {
      const text = t(`errors.${code}`);
      if (text !== `errors.${code}`) return text;
    }
    return t('common.error');
  };
}

export function Field({ label, optional, hint, children }) {
  const { t } = useI18n();
  return (
    <label className="field">
      <span>
        {label}
        {optional ? <em> · {t('common.optional')}</em> : null}
      </span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

export function SectionHead({ eyebrow, title, soft, lead, action, as: Tag = 'h2' }) {
  return (
    <div className="section-head">
      <div className="section-head__text">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <Tag className="h2">
          {title}
          {soft ? (
            <>
              <br />
              <span className="soft">{soft}</span>
            </>
          ) : null}
        </Tag>
        {lead ? <p className="lead">{lead}</p> : null}
      </div>
      {action || null}
    </div>
  );
}

export function PageHead({ eyebrow, title, lead, children }) {
  return (
    <header className="page-head">
      <div className="container">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className="h1">{title}</h1>
        {lead ? <p className="lead">{lead}</p> : null}
        {children}
      </div>
    </header>
  );
}

export function Faq({ items }) {
  const { tr } = useI18n();
  const visible = (items || []).filter((item) => tr(item, 'q'));
  return (
    <div className="faq">
      {visible.map((item, index) => (
        <details key={index}>
          <summary>
            {tr(item, 'q')}
            <ChevronDown />
          </summary>
          <p>{tr(item, 'a')}</p>
        </details>
      ))}
    </div>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <div className="loading">{t('common.loading')}</div>;
}

export function Empty({ title, text, children }) {
  return (
    <div className="empty">
      <h3 className="h3">{title}</h3>
      {text ? <p>{text}</p> : null}
      {children}
    </div>
  );
}

export function DemoTag() {
  const { t } = useI18n();
  return <span className="tag tag--demo" title={t('common.demo_hint')}>{t('common.demo')}</span>;
}
