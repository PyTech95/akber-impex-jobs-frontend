import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FileText, Trash2, UserRound } from 'lucide-react';
import { useI18n } from '../i18n/index.jsx';
import { api } from '../lib/api.js';
import { dateTime } from '../lib/format.js';
import { APP_STATUSES, PageHead, Pager, useAdmin, useDebounced } from './ui.jsx';

const LIMIT = 20;

/** Job applications sent from the website (with or without an account). */
export default function Applications() {
  const { t, tr, lang } = useI18n();
  const { notify, fail, confirm, refreshCounts } = useAdmin();
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const q = params.get('q') || '';
  const page = Number(params.get('page')) || 1;
  const [search, setSearch] = useState(q);
  const debounced = useDebounced(search);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);

  function setFilter(next) {
    const merged = { q, status, ...next };
    setParams(Object.fromEntries(Object.entries(merged).filter(([, v]) => v)), { replace: true });
  }

  useEffect(() => {
    if (debounced !== q) setFilter({ q: debounced });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced]);

  const load = useCallback(() => {
    setLoading(true);
    api
      .get('/api/admin/applications', { q, status, page, limit: LIMIT })
      .then(setData)
      .catch(fail)
      .finally(() => setLoading(false));
  }, [q, status, page, fail]);

  useEffect(() => {
    load();
  }, [load]);

  async function setStatus(item, value) {
    try {
      const saved = await api.put(`/api/admin/applications/${item.id}`, { status: value });
      setData((d) => ({ ...d, items: d.items.map((x) => (x.id === item.id ? { ...x, status: saved.status } : x)) }));
      notify(t('common.saved'));
      refreshCounts();
    } catch (error) {
      fail(error);
    }
  }

  async function remove(item) {
    if (!(await confirm(t('admin.apps.delete_confirm', { name: item.name })))) return;
    try {
      await api.del(`/api/admin/applications/${item.id}`);
      notify(t('admin.common.deleted'));
      load();
      refreshCounts();
    } catch (error) {
      fail(error);
    }
  }

  return (
    <>
      <PageHead title={t('admin.nav.applications')} text={t('admin.apps.lead')} />
      <div className="adm-card">
        <div className="adm-toolbar">
          <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('admin.apps.search')} aria-label={t('admin.apps.search')} />
          <select value={status} onChange={(e) => setFilter({ status: e.target.value })} aria-label={t('admin.cand.status')}>
            <option value="">{t('admin.cand.all_statuses')}</option>
            {APP_STATUSES.map((s) => (
              <option key={s} value={s}>{t(`appStatus.${s}`)}</option>
            ))}
          </select>
        </div>
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>{t('admin.apps.applicant')}</th>
                <th>{t('admin.apps.vacancy')}</th>
                <th>{t('admin.apps.received')}</th>
                <th>{t('admin.cand.status')}</th>
                <th aria-label={t('admin.common.actions')} />
              </tr>
            </thead>
            <tbody>
              {data.items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <b>{a.name}</b>
                    <small>
                      <a href={`mailto:${a.email}`}>{a.email}</a>
                      {a.phone ? ` · ${a.phone}` : ''}
                      {a.city ? ` · ${a.city}` : ''}
                    </small>
                  </td>
                  <td style={{ maxWidth: 340 }}>
                    {tr(a, 'job_title') || <span className="badge badge--grey">{t('admin.apps.general')}</span>}
                    {a.position ? <small>{t('form.desired_position')}: {a.position}</small> : null}
                    {a.message ? <small style={{ whiteSpace: 'pre-wrap' }}>“{a.message}”</small> : null}
                  </td>
                  <td>
                    {dateTime(a.created_at, lang)}
                    <small>{t(`admin.apps.source_${a.source || 'guest'}`)}</small>
                  </td>
                  <td>
                    <select value={a.status} onChange={(e) => setStatus(a, e.target.value)} aria-label={t('admin.cand.status')}>
                      {APP_STATUSES.map((s) => (
                        <option key={s} value={s}>{t(`appStatus.${s}`)}</option>
                      ))}
                    </select>
                  </td>
                  <td>
                    <div className="acts">
                      <button type="button" className="icon-btn" disabled={!a.has_resume} title={t('admin.cand.resume_download')} aria-label={t('admin.cand.resume_download')} onClick={() => api.download(`/api/admin/applications/${a.id}/resume`).catch(fail)}>
                        <FileText />
                      </button>
                      {a.candidate_id ? (
                        <Link className="icon-btn" to={`/admin/candidates/${a.candidate_id}`} title={t('admin.apps.open_profile')} aria-label={t('admin.apps.open_profile')}><UserRound /></Link>
                      ) : null}
                      <button type="button" className="icon-btn icon-btn--danger" title={t('common.delete')} aria-label={t('common.delete')} onClick={() => remove(a)}><Trash2 /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data.items.length ? <div className="adm-empty">{loading ? t('common.loading') : t('admin.apps.empty')}</div> : null}
        <Pager page={page} total={data.total} limit={LIMIT} onPage={(next) => setParams({ ...Object.fromEntries(params), page: String(next) })} />
      </div>
    </>
  );
}
