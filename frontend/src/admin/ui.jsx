import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';

/* Shared admin services: toast messages, confirm dialog, sidebar counters. */
const AdminContext = createContext(null);
export const useAdmin = () => useContext(AdminContext);

export function AdminProvider({ children }) {
  const { t } = useI18n();
  const [toast, setToast] = useState(null);
  const [dialog, setDialog] = useState(null);
  const [counts, setCounts] = useState({});
  const timer = useRef(null);

  const notify = useCallback((text, kind = 'ok') => {
    clearTimeout(timer.current);
    setToast({ text, kind });
    timer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  // API errors are shown in the admin's language.
  const fail = useCallback(
    (error) => {
      const key = `errors.${error?.code}`;
      const text = error?.code && t(key) !== key ? t(key) : t('common.error');
      notify(text, 'error');
    },
    [notify, t],
  );

  // const ok = await confirm('Delete?')  -> true / false
  const confirm = useCallback((text, action) => new Promise((resolve) => setDialog({ text, action, resolve })), []);

  const refreshCounts = useCallback(() => {
    api.get('/api/admin/dashboard').then((data) => setCounts(data.counts)).catch(() => {});
  }, []);

  useEffect(() => {
    refreshCounts();
    return () => clearTimeout(timer.current);
  }, [refreshCounts]);

  const value = useMemo(
    () => ({ notify, fail, confirm, counts, refreshCounts }),
    [notify, fail, confirm, counts, refreshCounts],
  );

  function close(result) {
    dialog.resolve(result);
    setDialog(null);
  }

  return (
    <AdminContext.Provider value={value}>
      {children}
      {dialog ? (
        <Modal title={t('admin.common.confirm_title')} onClose={() => close(false)} width={440}
          footer={
            <>
              <button type="button" className="btn btn--outline" onClick={() => close(false)}>{t('common.cancel')}</button>
              <button type="button" className="btn btn--primary" onClick={() => close(true)} autoFocus>
                {dialog.action || t('common.delete')}
              </button>
            </>
          }
        >
          <p>{dialog.text}</p>
        </Modal>
      ) : null}
      {toast ? <div className={`toast ${toast.kind === 'error' ? 'toast--error' : ''}`} role="status">{toast.text}</div> : null}
    </AdminContext.Provider>
  );
}

export function Modal({ title, onClose, children, footer, width }) {
  useEffect(() => {
    const onKey = (event) => event.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} style={width ? { width: `min(${width}px, 100%)` } : undefined}>
        <div className="modal__head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X /></button>
        </div>
        <div className="modal__body">{children}</div>
        {footer ? <div className="modal__foot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Pager({ page, total, limit, onPage }) {
  const { t } = useI18n();
  const pages = Math.max(1, Math.ceil(total / limit));
  if (total <= limit) return null;
  return (
    <div className="adm-pager">
      <span>{t('admin.common.page', { page, pages, total })}</span>
      <span className="row" style={{ gap: 6 }}>
        <button type="button" className="icon-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Previous"><ChevronLeft /></button>
        <button type="button" className="icon-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Next"><ChevronRight /></button>
      </span>
    </div>
  );
}

export function PageHead({ title, text, children }) {
  return (
    <div className="adm-head">
      <div>
        <h1>{title}</h1>
        {text ? <p>{text}</p> : null}
      </div>
      {children ? <div className="adm-actions">{children}</div> : null}
    </div>
  );
}

/** Two inputs side by side for the Russian and the English version of a text. */
export function Bilingual({ label, value, onChange, field, textarea, rows = 3, required }) {
  const Tag = textarea ? 'textarea' : 'input';
  return (
    <div className="cols">
      {['ru', 'en'].map((code) => (
        <label className="field" key={code}>
          <span>{label} · {code.toUpperCase()}{required && code === 'ru' ? ' *' : ''}</span>
          <Tag
            value={value[`${field}_${code}`] || ''}
            rows={textarea ? rows : undefined}
            onChange={(e) => onChange({ ...value, [`${field}_${code}`]: e.target.value })}
          />
        </label>
      ))}
    </div>
  );
}

/** Debounced value, used for search boxes. */
export function useDebounced(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

export const CAND_STATUSES = ['new', 'screening', 'shortlisted', 'interview', 'offer', 'visa', 'placed', 'rejected'];
export const APP_STATUSES = ['new', 'reviewed', 'shortlisted', 'interview', 'offer', 'hired', 'rejected'];
export const SECTIONS = ['hidden', 'profiles', 'placed'];
export const JOB_STATUSES = ['draft', 'published', 'closed'];
export const EMPLOYMENT = ['full_time', 'rotation', 'contract', 'part_time'];
