import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from './api.js';

/* The page's <title> and search-engine tags.

   On the first load the server has already written them into the page
   (backend/app/seo.py). This hook asks the server for the same data when the
   visitor moves to another page without reloading, so the title, description,
   canonical address, language links and link-preview tags always belong to the
   address in the browser. Tags managed here carry the attribute data-seo. */
export function useHead() {
  const { pathname, search } = useLocation();
  const first = useRef(true);

  useEffect(() => {
    // the server-made tags of the first page are already right
    if (first.current && document.head.querySelector('[data-seo]')) {
      first.current = false;
      return undefined;
    }
    first.current = false;
    let live = true;
    const query = new URLSearchParams(search);
    const params = { path: pathname };
    ['department', 'category'].forEach((key) => {
      if (query.get(key)) params[key] = query.get(key);
    });
    api
      .get('/api/public/seo', params)
      .then((head) => {
        if (!live) return;
        document.title = head.title;
        document.documentElement.lang = head.lang;
        document.head.querySelectorAll('[data-seo]').forEach((el) => el.remove());
        head.tags.forEach(([name, attrs]) => {
          const el = document.createElement(name);
          Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
          el.setAttribute('data-seo', '');
          document.head.appendChild(el);
        });
        head.jsonld.forEach((data) => {
          const el = document.createElement('script');
          el.type = 'application/ld+json';
          el.setAttribute('data-seo', '');
          el.textContent = JSON.stringify(data);
          document.head.appendChild(el);
        });
      })
      .catch(() => {
        /* the old tags stay; nothing to show the visitor */
      });
    return () => {
      live = false;
    };
  }, [pathname, search]);
}
