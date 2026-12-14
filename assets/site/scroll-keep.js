/*
  scroll-keep.js: opening or reloading the page always starts at the hero (the main title).

  The browser would otherwise put a reload back where it was (and land wrongly, as the page grows while it loads),
  and a #section left in the address bar by the menu would send a reload to that section. Here:
    reload, back/forward, or a link to the page: start at the top; a #hash left from the menu is dropped
    a fresh visit to a link with a #hash (someone shared "#wiring"): that section, as usual
*/
(() => {
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  const kind = nav ? nav.type : 'navigate';
  if (location.hash && kind === 'navigate') return;          // a shared link to a section: let the browser jump there
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const top = () => scrollTo({ top: 0, left: 0, behavior: 'instant' });
  top();
  addEventListener('DOMContentLoaded', top, { once: true });
  addEventListener('load', () => requestAnimationFrame(top), { once: true });
})();
