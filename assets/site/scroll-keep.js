/*
  scroll-keep.js: opening or reloading the page always starts at the hero (the main title).

  The browser would otherwise put a reload back where it was (and land wrongly, as the page grows while it loads),
  and a #section left in the address bar by the menu would send a reload to that section. Here:
    reload, back/forward, or a link to the page: start at the top; a #hash left from the menu is dropped
    a fresh visit to a link with a #hash (someone shared "#wiring"): that section, as usual
*/
(() => {
  // the hero's down arrow glides to the 3D model and leaves the address bar clean
  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('.hero-ascii__down');
    const to = a && document.querySelector('#model');
    if (!to) return;
    e.preventDefault();
    const nav = document.querySelector('header.nav');
    const y = to.getBoundingClientRect().top + scrollY - (nav ? nav.getBoundingClientRect().height : 0) + 1;
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // focus moves to the heading only once the glide has ended (moving it earlier would stop the scroll)
    const h = to.querySelector('h2');
    const land = () => { if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } };
    if (!still && 'onscrollend' in window) addEventListener('scrollend', land, { once: true });
    scrollTo({ top: Math.max(0, y), behavior: still ? 'auto' : 'smooth' });
    if (still || !('onscrollend' in window)) land();
  });

  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  const kind = nav ? nav.type : 'navigate';
  if (location.hash && kind === 'navigate') return;          // a shared link to a section: let the browser jump there
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  // once the visitor has moved the page (a slow load), it is theirs: no more pulling back to the top
  let moved = false;
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { moved = true; }, { passive: true, once: true });
  const top = () => { if (!moved) scrollTo({ top: 0, left: 0, behavior: 'instant' }); };
  top();
  addEventListener('DOMContentLoaded', top, { once: true });
  addEventListener('load', () => requestAnimationFrame(top), { once: true });
})();
