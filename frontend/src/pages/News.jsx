import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { api, fileUrl } from '../lib/api.js';
import { formatDate } from '../lib/extras.js';
import { DemoTag, Empty, Loading, PageHead } from '../components/ui.jsx';
import { RichText, Share } from '../components/widgets.jsx';
import { ArticleCard } from './HomeSections.jsx';

const CATEGORIES = ['company', 'employers', 'candidates'];
const PAGE = 9;

/** News and articles: the list with a filter by section. */
export default function News() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const category = CATEGORIES.includes(params.get('category')) ? params.get('category') : '';
  const [state, setState] = useState({ items: [], total: 0, page: 0, loading: true });
  usePageMeta(t('news.title'), t('news.lead'));

  useEffect(() => {
    let active = true;
    setState({ items: [], total: 0, page: 0, loading: true });
    api
      .get('/api/public/articles', { category, limit: PAGE })
      .then((data) => active && setState({ items: data.items, total: data.total, page: 1, loading: false }))
      .catch(() => active && setState({ items: [], total: 0, page: 1, loading: false }));
    return () => {
      active = false;
    };
  }, [category]);

  async function more() {
    const next = state.page + 1;
    try {
      const data = await api.get('/api/public/articles', { category, limit: PAGE, page: next });
      setState((s) => ({ ...s, items: [...s.items, ...data.items], total: data.total, page: next }));
    } catch {
      /* the button stays, the visitor can try again */
    }
  }

  return (
    <>
      <PageHead eyebrow={t('nav.news')} title={t('news.title')} lead={t('news.lead')} />
      <section className="section--tight">
        <div className="container">
          <div className="chips" role="group" aria-label={t('admin.blocks.category')}>
            <button type="button" className="chip" aria-pressed={!category} onClick={() => setParams({})}>{t('news.all')}</button>
            {CATEGORIES.map((key) => (
              <button key={key} type="button" className="chip" aria-pressed={category === key} onClick={() => setParams({ category: key })}>
                {t(`news.cat_${key}`)}
              </button>
            ))}
          </div>
          {state.loading ? <Loading /> : null}
          {!state.loading && !state.items.length ? <Empty title={t('news.empty_title')} text={t('news.empty_text')} /> : null}
          <div className="grid grid--3">
            {state.items.map((article) => (
              <ArticleCard key={article.id} article={article} />
            ))}
          </div>
          {state.items.length < state.total ? (
            <p className="center" style={{ marginTop: 34 }}>
              <button type="button" className="btn btn--outline" onClick={more}>{t('news.more')}</button>
            </p>
          ) : null}
        </div>
      </section>
    </>
  );
}

/** One article on its own page. */
export function Article() {
  const { slug } = useParams();
  const { t, tr, link, lang } = useI18n();
  const [article, setArticle] = useState(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let active = true;
    setArticle(null);
    setMissing(false);
    api
      .get(`/api/public/articles/${encodeURIComponent(slug)}`)
      .then((data) => active && setArticle(data))
      .catch(() => active && setMissing(true));
    return () => {
      active = false;
    };
  }, [slug]);

  usePageMeta(article ? tr(article, 'title') : t('news.title'), article ? tr(article, 'summary') : '');

  if (missing) {
    return (
      <section className="section">
        <div className="container">
          <Empty title={t('news.not_found')}>
            <Link className="btn btn--primary" to={link('/news')}>{t('news.back')}</Link>
          </Empty>
        </div>
      </section>
    );
  }
  if (!article) return <Loading />;

  return (
    <>
      <header className="page-head">
        <div className="container article-head">
          <Link className="back-link" to={link('/news')}>
            <ArrowLeft />
            {t('news.back')}
          </Link>
          <div className="tags">
            <span className="tag tag--lime">{t(`news.cat_${article.category || 'company'}`)}</span>
            {formatDate(article.date, lang) ? <span className="tag tag--line">{formatDate(article.date, lang)}</span> : null}
            {article.demo ? <DemoTag /> : null}
          </div>
          <h1 className="h1" style={{ fontSize: 'clamp(30px, 4.2vw, 46px)' }}>{tr(article, 'title')}</h1>
          {tr(article, 'summary') ? <p className="lead">{tr(article, 'summary')}</p> : null}
        </div>
      </header>
      <section className="section--tight">
        <div className="container article">
          {article.image_id ? <img className="article__cover" src={fileUrl(article.image_id)} alt="" /> : null}
          <RichText text={tr(article, 'body')} />
          <Share title={tr(article, 'title')} />
          <div className="cta-band" style={{ marginTop: 44 }}>
            <div>
              <h2 className="h3">{t('news.cta_title')}</h2>
              <p>{t('news.cta_text')}</p>
            </div>
            <Link className="btn btn--light" to={link('/contact')}>
              {t('news.cta')}
              <ArrowRight />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
