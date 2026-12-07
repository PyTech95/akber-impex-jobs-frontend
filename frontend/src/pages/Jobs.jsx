import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { useSite } from '../lib/site.jsx';
import { api } from '../lib/api.js';
import { JobCard } from '../components/cards.jsx';
import { ApplyForm } from '../components/forms.jsx';
import { Empty, Loading, PageHead } from '../components/ui.jsx';

const PAGE_SIZE = 10;

export default function Jobs() {
  const { t, tr, lang } = useI18n();
  const { departments } = useSite();
  usePageMeta(t('jobs.title'), t('jobs.lead'));

  // Filters live in the address bar, so a search can be shared as a link.
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const city = params.get('city') || '';
  const department = params.get('department') || '';

  const [form, setForm] = useState({ q, city, department });
  const [data, setData] = useState({ items: [], total: 0, cities: [] });
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const load = useCallback(
    (pageNumber, append) => {
      setLoading(true);
      return api
        .get('/api/public/jobs', { q, city, department, page: pageNumber, limit: PAGE_SIZE })
        .then((result) => {
          setData((prev) => (append ? { ...result, items: [...prev.items, ...result.items] } : result));
          setPage(pageNumber);
        })
        .catch(() => {})
        .finally(() => setLoading(false));
    },
    [q, city, department],
  );

  useEffect(() => {
    setForm({ q, city, department });
    load(1, false);
  }, [q, city, department, load]);

  function apply(next) {
    const clean = {};
    Object.entries(next).forEach(([key, value]) => {
      if (value && String(value).trim()) clean[key] = String(value).trim();
    });
    setParams(clean);
  }

  function submit(event) {
    event.preventDefault();
    apply(form);
  }

  const filtered = Boolean(q || city || department);

  return (
    <>
      <PageHead eyebrow={t('home.jobs.eyebrow')} title={t('jobs.title')} lead={t('jobs.lead')} />
      <section className="section--tight">
        <div className="container">
          <form className="job-search" onSubmit={submit} role="search">
            <label className="control">
              <Search />
              <input
                value={form.q}
                onChange={(e) => setForm((f) => ({ ...f, q: e.target.value }))}
                placeholder={t('jobs.keyword')}
                aria-label={t('jobs.keyword')}
              />
            </label>
            <label className="control">
              <select
                value={form.city}
                aria-label={t('jobs.city')}
                onChange={(e) => {
                  const next = { ...form, city: e.target.value };
                  setForm(next);
                  apply(next);
                }}
              >
                <option value="">{t('jobs.all_cities')}</option>
                {data.cities.map((c) => (
                  <option key={c.en} value={c.en}>{c[lang] || c.en}</option>
                ))}
              </select>
            </label>
            <label className="control">
              <select
                value={form.department}
                aria-label={t('jobs.department')}
                onChange={(e) => {
                  const next = { ...form, department: e.target.value };
                  setForm(next);
                  apply(next);
                }}
              >
                <option value="">{t('jobs.all_departments')}</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>{tr(d, 'name')}</option>
                ))}
              </select>
            </label>
            <button className="btn btn--primary" type="submit">{t('common.search')}</button>
          </form>

          <div className="row row--between" style={{ marginBottom: 18 }}>
            <p className="muted small">{t('jobs.found')}: {data.total}</p>
            {filtered ? (
              <button type="button" className="text-link" onClick={() => apply({})}>{t('jobs.reset')}</button>
            ) : null}
          </div>

          {data.items.length ? (
            <div className="job-list">
              {data.items.map((job) => (
                <JobCard key={job.id} job={job} />
              ))}
            </div>
          ) : loading ? (
            <Loading />
          ) : (
            <Empty title={t('jobs.empty_title')} text={filtered ? t('jobs.empty_filtered') : t('jobs.empty_text')} />
          )}

          {data.items.length < data.total ? (
            <p className="center" style={{ marginTop: 28 }}>
              <button type="button" className="btn btn--outline" disabled={loading} onClick={() => load(page + 1, true)}>
                {loading ? t('common.loading') : t('jobs.load_more')}
              </button>
            </p>
          ) : null}
        </div>
      </section>

      {/* General resume, for visitors who found no suitable vacancy */}
      <section className="section section--mist" id="resume">
        <div className="container split">
          <div>
            <p className="eyebrow">{t('jobs.resume_eyebrow')}</p>
            <h2 className="h2">{t('jobs.resume_title')}</h2>
            <p className="lead">{t('jobs.resume_text')}</p>
          </div>
          <div className="panel">
            <ApplyForm />
          </div>
        </div>
      </section>
    </>
  );
}
