import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, RefreshCw, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { dateTime } from '../lib/format.js';
import { PageHead, Pager, useAdmin } from './ui.jsx';

const LIMIT = 30;

/** Contact form messages and employer staffing requests. */
export default function Messages() {
  const { t, lang } = useI18n();
  const { notify, fail, confirm, refreshCounts } = useAdmin();
  const [type, setType] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get('/api/admin/messages', { type, status, page, limit: LIMIT })
      .then(setData)
      .catch(fail)
      .finally(() => setLoading(false));
  }, [type, status, page, fail]);

  useEffect(() => {
    load();
  }, [load]);

  async function mark(message, next) {
    try {
      await api.put(`/api/admin/messages/${message.id}`, { status: next });
      load();
      refreshCounts();
    } catch (error) {
      fail(error);
    }
  }

  async function remove(message) {
    if (!(await confirm(t('admin.msgs.delete_confirm', { name: message.name })))) return;
    try {
      await api.del(`/api/admin/messages/${message.id}`);
      notify(t('admin.common.deleted'));
      load();
      refreshCounts();
    } catch (error) {
      fail(error);
    }
  }

  return (
    <>
      <PageHead title={t('admin.nav.messages')} text={t('admin.msgs.lead')} />
      <div className="adm-card">
        <div className="adm-toolbar">
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label={t('admin.msgs.type')}>
            <option value="">{t('admin.msgs.all_types')}</option>
            <option value="contact">{t('admin.msgs.type_contact')}</option>
            <option value="employer">{t('admin.msgs.type_employer')}</option>
            <option value="product">{t('admin.msgs.type_product')}</option>
            <option value="callback">{t('admin.msgs.type_callback')}</option>
          </select>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label={t('admin.cand.status')}>
            <option value="">{t('admin.cand.all_statuses')}</option>
            <option value="new">{t('admin.msgs.status_new')}</option>
            <option value="read">{t('admin.msgs.status_read')}</option>
          </select>
        </div>
        {data.items.map((m) => (
          <article key={m.id} className={`msg ${m.status === 'new' ? 'msg--new' : ''}`}>
            <div className="msg__head">
              <div>
                <b>{m.name}</b>{' '}
                <span className={`badge ${m.type === 'employer' || m.type === 'callback' ? 'badge--gold' : m.type === 'product' ? 'badge--green' : 'badge--blue'}`}>{t(`admin.msgs.type_${m.type}`)}</span>
                <div className="msg__meta">
                  {m.email ? <a href={`mailto:${m.email}`}>{m.email}</a> : null}
                  {m.phone ? (
                    m.type === 'callback' ? <a href={`tel:${m.phone.replace(/[^\d+]/g, '')}`}><b>{m.phone}</b></a> : <span>{m.phone}</span>
                  ) : null}
                  {m.city ? <span>{m.city}</span> : null}
                  <span>{dateTime(m.created_at, lang)}</span>
                </div>
              </div>
              <div className="acts" style={{ display: 'flex', gap: 6 }}>
                {m.status === 'new' ? (
                  <button type="button" className="btn btn--sm btn--outline" onClick={() => mark(m, 'read')}><Check />{t('admin.msgs.mark_read')}</button>
                ) : (
                  <button type="button" className="icon-btn" title={t('admin.msgs.mark_new')} aria-label={t('admin.msgs.mark_new')} onClick={() => mark(m, 'new')}><RefreshCw /></button>
                )}
                <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => remove(m)}><Trash2 /></button>
              </div>
            </div>
            {m.type === 'employer' ? (
              <div className="msg__meta">
                {m.company ? <span>{t('form.company')}: <b>{m.company}</b></span> : null}
                {m.position ? <span>{t('form.position')}: <b>{m.position}</b></span> : null}
                {m.headcount ? <span>{t('form.headcount')}: <b>{m.headcount}</b></span> : null}
                {m.candidate_code ? (
                  <span>
                    {t('form.candidate_code')}:{' '}
                    <Link to={`/admin/candidates?q=${encodeURIComponent(m.candidate_code)}`}>{m.candidate_code}</Link>
                  </span>
                ) : null}
              </div>
            ) : null}
            {m.type === 'product' ? (
              <div className="msg__meta">
                {m.product ? <span>{t('form.product')}: <b>{m.product}</b></span> : null}
                {m.company ? <span>{t('form.company')}: <b>{m.company}</b></span> : null}
              </div>
            ) : null}
            {m.message ? <p className="msg__text">{m.message}</p> : null}
          </article>
        ))}
        {!data.items.length ? <div className="adm-empty">{loading ? t('common.loading') : t('admin.msgs.empty')}</div> : null}
        <Pager page={page} total={data.total} limit={LIMIT} onPage={setPage} />
      </div>
    </>
  );
}
