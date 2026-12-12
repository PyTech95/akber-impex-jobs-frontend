import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useI18n, usePageMeta } from '../i18n/index.jsx';
import { api, fileUrl } from '../lib/api.js';
import { MessageForm } from '../components/forms.jsx';
import { Empty, Loading, PageHead, ProductIcon, SectionHead } from '../components/ui.jsx';
import { NotFound } from './Info.jsx';

/** Loads the visible categories with their products (managed in Admin → Products). */
export function useProductCatalogue() {
  const [state, setState] = useState({ categories: [], loading: true });
  useEffect(() => {
    let active = true;
    api
      .get('/api/public/products')
      .then((data) => active && setState({ categories: data.categories, loading: false }))
      .catch(() => active && setState({ categories: [], loading: false }));
    return () => {
      active = false;
    };
  }, []);
  return state;
}

function ProductCard({ product, icon, withMedia, onAsk }) {
  const { t, tr } = useI18n();
  const name = tr(product, 'name');
  const description = tr(product, 'description');

  // Categories without any photos show a compact list; one photo switches the
  // whole category to picture cards, with the category icon as a placeholder.
  if (!withMedia) {
    return (
      <button type="button" className="card prod-chip" onClick={() => onAsk(name)} title={t('products.request')}>
        <span className="prod-chip__icon"><ProductIcon name={icon} /></span>
        <span className="prod-chip__text">
          <b>{name}</b>
          {description ? <small>{description}</small> : null}
        </span>
        <ArrowRight className="prod-chip__go" />
      </button>
    );
  }
  return (
    <article className="card prod-card">
      <div className="prod-card__media">
        {product.image_id ? <img src={fileUrl(product.image_id)} alt={name} loading="lazy" /> : <ProductIcon name={icon} />}
      </div>
      <div className="prod-card__body">
        <h3>{name}</h3>
        {description ? <p>{description}</p> : null}
        <button type="button" className="text-link" onClick={() => onAsk(name)}>
          {t('products.request')}
          <ArrowRight />
        </button>
      </div>
    </article>
  );
}

function CategoryBlock({ category, onAsk }) {
  const { t, tr } = useI18n();
  const name = tr(category, 'name');
  const description = tr(category, 'description');
  const withMedia = category.products.some((product) => product.image_id);

  return (
    <section className="prod-cat" id={`cat-${category.id}`}>
      <header className="prod-cat__head">
        <span className="prod-cat__icon">
          {category.image_id ? <img src={fileUrl(category.image_id)} alt="" loading="lazy" /> : <ProductIcon name={category.icon} />}
        </span>
        <div className="prod-cat__text">
          <h2>{name}</h2>
          {description ? <p>{description}</p> : null}
        </div>
        <button type="button" className="btn btn--outline btn--sm" onClick={() => onAsk(name)}>
          {t('products.request')}
        </button>
      </header>
      {category.products.length ? (
        <div className={withMedia ? 'prod-grid prod-grid--media' : 'prod-grid'}>
          {category.products.map((product) => (
            <ProductCard key={product.id} product={product} icon={category.icon} withMedia={withMedia} onAsk={onAsk} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

/** Address of a category page: /products/spices. Old links with ?category=<id> still open. */
const categoryPath = (category) => (category.slug ? `/products/${category.slug}` : `/products?category=${category.id}`);

/** The whole catalogue on /products, and one category on /products/<slug>. */
export default function Products() {
  const { t, tr, link } = useI18n();
  usePageMeta(t('products.title'), t('products.lead'));
  const { categories, loading } = useProductCatalogue();
  const { slug } = useParams();
  const [params] = useSearchParams();
  const [enquiry, setEnquiry] = useState('');

  const chosen = slug
    ? categories.find((c) => c.slug === slug)
    : categories.find((c) => c.id === params.get('category'));
  const visible = chosen ? [chosen] : categories;
  const selected = chosen?.id || '';

  function ask(productName) {
    setEnquiry(productName);
    document.getElementById('enquiry')?.scrollIntoView({ behavior: 'smooth' });
  }

  if (slug && !loading && !chosen) return <NotFound />;

  return (
    <>
      <PageHead
        eyebrow={chosen ? t('products.title') : 'AKBER IMPEX'}
        title={chosen ? t('products.category_h1', { name: tr(chosen, 'name') }) : t('products.h1')}
        lead={(chosen && tr(chosen, 'description')) || t('products.lead')}
      />
      <section className="section--tight">
        <div className="container">
          {loading ? (
            <Loading />
          ) : categories.length ? (
            <>
              <nav className="chips" aria-label={t('products.title')}>
                <Link className="chip" aria-current={selected ? undefined : 'page'} to={link('/products')}>
                  {t('products.all')}
                </Link>
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    className="chip"
                    aria-current={selected === category.id ? 'page' : undefined}
                    to={link(categoryPath(category))}
                  >
                    {tr(category, 'name')}
                  </Link>
                ))}
              </nav>
              {visible.map((category) => (
                <CategoryBlock key={category.id} category={category} onAsk={ask} />
              ))}
            </>
          ) : (
            <Empty title={t('products.empty_title')} text={t('products.empty_text')}>
              <Link className="btn btn--primary" to={link('/contact')}>{t('about.cta')}</Link>
            </Empty>
          )}
        </div>
      </section>

      <section className="section section--mist" id="enquiry">
        <div className="container split">
          <div>
            <p className="eyebrow">{t('products.enquiry_eyebrow')}</p>
            <h2 className="h2">{t('products.enquiry_title')}</h2>
            <p className="lead">{t('products.enquiry_text')}</p>
          </div>
          <div className="panel">
            {/* the key resets the form when another product is chosen */}
            <MessageForm key={enquiry} type="product" product={enquiry} />
          </div>
        </div>
      </section>
    </>
  );
}

/** Home page block: every category, and one button that opens the whole catalogue. */
export function ProductsTeaser() {
  const { t, tr, link } = useI18n();
  const { categories } = useProductCatalogue();
  if (!categories.length) return null;

  return (
    <section className="section" id="products">
      <div className="container">
        <SectionHead
          eyebrow={t('products.home_eyebrow')}
          title={t('products.home_title1')}
          soft={t('products.home_title2')}
          lead={t('products.home_lead')}
          action={
            <Link className="btn btn--primary" to={link('/products')}>
              {t('products.view_all')}
              <ArrowRight />
            </Link>
          }
        />
        <div className="prod-tiles">
          {categories.map((category) => (
            <Link key={category.id} to={link(categoryPath(category))} className="card prod-tile">
              <span className="prod-tile__icon">
                {category.image_id ? <img src={fileUrl(category.image_id)} alt="" loading="lazy" /> : <ProductIcon name={category.icon} />}
              </span>
              <b>{tr(category, 'name')}</b>
              {category.products.length ? <small>{t('products.items')}: {category.products.length}</small> : <small>&nbsp;</small>}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
