/*
  scroll-keep.js: a reload (or back/forward) returns to the same place on the page.

  The browser's own restore runs while the page is still growing (the pinned parts chapters, the 3D viewer and
  the demos size themselves after load), so it lands in the wrong place or at the top. Instead the place is kept
  as "which section, and how far into it" and put back once the layout has settled; if a section changed height
  in between, the depth is scaled to it. A URL with a #hash is left to the browser.
*/
(() => {
  if (!('scrollRestoration' in history)) return;
  const KEY = 'sr-scroll:' + location.pathname;
  history.scrollRestoration = 'manual';

  const sections = () => [...document.querySelectorAll('main > section[id], body > section[id], header.hero, section.hero')];
  function place() {
    let at = null;
    for (const s of sections()) { if (s.getBoundingClientRect().top <= 1) at = s; }
    if (!at) return { y: scrollY };
    const r = at.getBoundingClientRect();
    return { sel: at.id ? '#' + at.id : '.hero', off: -r.top, h: r.height, y: scrollY };
  }
  let pending = false;
  function save() {
    pending = false;
    try { sessionStorage.setItem(KEY, JSON.stringify(place())); } catch {}
  }
  addEventListener('scroll', () => { if (!pending) { pending = true; requestAnimationFrame(save); } }, { passive: true });
  addEventListener('pagehide', save);

  const nav = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
  const kind = nav ? nav.type : 'navigate';
  if (location.hash || (kind !== 'reload' && kind !== 'back_forward')) return;
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch {}
  if (!saved) return;

  // the person moving the page first wins: no restore after they have scrolled themselves
  let touched = false;
  const stop = () => { touched = true; };
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, stop, { passive: true, once: true });

  function restore() {
    if (touched) return;
    let y = saved.y;
    const el = saved.sel && document.querySelector(saved.sel);
    if (el) {
      const r = el.getBoundingClientRect();
      const off = saved.h && Math.abs(r.height - saved.h) > 2 ? saved.off * (r.height / saved.h) : saved.off;
      y = r.top + scrollY + off;
    }
    scrollTo({ top: Math.round(y), behavior: 'instant' });
  }
  const settle = () => requestAnimationFrame(() => requestAnimationFrame(restore));
  if (document.readyState === 'complete') settle(); else addEventListener('load', settle, { once: true });
  // the pinned chapters and the viewer can still resize a moment later: put it back once more if untouched
  addEventListener('load', () => setTimeout(restore, 600), { once: true });
})();
