import { useEffect } from 'react';

/* Site-wide motion.

   Blocks fade up as they scroll into view. The hidden starting state is added
   by this script only, so a visitor without scripts, a page preview or a
   printout sees every block as usual. Visitors who asked their device for
   reduced motion get no animation at all. */

const REVEAL = [
  '.section-head', '.stats', '.clients__list > li', '.card', '.panel', '.problem', '.funnel > li', '.cta-band',
  '.review', '.person', '.guarantee', '.steps > li', '.timeline > li', '.dark-steps > li', '.faq > *', '.fact',
  '.prod-cat', '.prod-tile', '.prod-chip', '.contact-list > li', '.video', '.job-list > *', '.split > *',
].join(',');

const STEP = 70; // ms between neighbours in one row
const DONE_AFTER = 800; // ms: the reveal is over, hand the element back to its own hover styles

function motionAllowed() {
  return typeof window !== 'undefined'
    && typeof IntersectionObserver !== 'undefined'
    && typeof MutationObserver !== 'undefined'
    && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Fade-up on scroll for everything inside `root` (a CSS selector), including blocks that load later. */
export function useScrollReveal(active = true, root = '#main') {
  useEffect(() => {
    if (!active || !motionAllowed()) return undefined;
    const host = document.querySelector(root);
    if (!host) return undefined;

    const seen = new WeakSet();
    const waiting = new Set();
    const timers = new Set();

    const show = (el) => {
      if (!waiting.delete(el)) return;
      observer.unobserve(el);
      el.classList.add('is-in');
      const delay = parseFloat(el.style.transitionDelay) || 0;
      const timer = setTimeout(() => {
        timers.delete(timer);
        el.classList.remove('rv', 'is-in');
        el.style.transitionDelay = '';
      }, DONE_AFTER + delay);
      timers.add(timer);
    };

    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && show(entry.target)),
      { rootMargin: '0px 0px -6% 0px' },
    );

    const take = (target) => {
      let el = target;
      if (seen.has(el)) return;
      seen.add(el);
      // a row that is swiped sideways on phones comes in as one piece, so its cards are there when the finger moves
      const row = el.parentElement;
      if (row?.classList.contains('swipe') && getComputedStyle(row).overflowX !== 'visible') {
        if (seen.has(row)) return;
        seen.add(row);
        el = row;
      }
      // one moving block at a time: a card inside a block that is itself revealed stays still
      if (el.parentElement?.closest('.rv')) return;
      const index = el.parentElement ? Array.prototype.indexOf.call(el.parentElement.children, el) : 0;
      el.style.transitionDelay = `${(index % 4) * STEP}ms`;
      el.classList.add('rv');
      waiting.add(el);
      observer.observe(el);
    };

    const scan = (node) => {
      if (node.nodeType !== 1) return;
      if (node.matches(REVEAL)) take(node);
      node.querySelectorAll(REVEAL).forEach(take);
    };

    // Safety net: nothing that is on screen may stay hidden, whatever the browser does with the observer.
    const rescue = () => {
      waiting.forEach((el) => {
        if (!el.isConnected) {
          waiting.delete(el);
          observer.unobserve(el);
          return;
        }
        const box = el.getBoundingClientRect();
        if (box.top < window.innerHeight && box.bottom > 0 && box.left < window.innerWidth && box.right > 0) show(el);
      });
    };
    const rescueTimer = setInterval(rescue, 2500);

    const mutations = new MutationObserver((records) => {
      records.forEach((record) => record.addedNodes.forEach(scan));
    });
    scan(host);
    mutations.observe(host, { childList: true, subtree: true });

    return () => {
      mutations.disconnect();
      observer.disconnect();
      clearInterval(rescueTimer);
      timers.forEach(clearTimeout);
      host.querySelectorAll('.rv').forEach((el) => {
        el.classList.remove('rv', 'is-in');
        el.style.transitionDelay = '';
      });
    };
  }, [active, root]);
}

/** A soft fade when the visitor opens another page. `page` is the address without the language. */
export function usePageFade(page, root = '#main') {
  useEffect(() => {
    if (!motionAllowed()) return;
    const host = document.querySelector(root);
    if (!host) return;
    host.classList.remove('page-in');
    void host.offsetWidth; // restart the animation
    host.classList.add('page-in');
  }, [page, root]);
}

/** Marks the page as scrolled, so the sticky header can lift off with a shadow. */
export function useScrolledFlag(after = 48) {
  useEffect(() => {
    const flag = document.documentElement;
    const update = () => flag.classList.toggle('scrolled', window.scrollY > after);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => {
      window.removeEventListener('scroll', update);
      flag.classList.remove('scrolled');
    };
  }, [after]);
}
