/*
  side-panel.js: the bar's "other projects" button opens an empty column at the right edge (its content comes later:
  put it in .side-panel__body in index.html). The button again, Escape or a click beside it closes it.
  On a wide screen the column's left edge stands just left of the language word in the bar; on a phone (where that
  word is inside the menu) the CSS width applies. The slide is a CSS transition, so it can be turned round half-way.
*/
const btn = document.querySelector('[data-side-open]');
const panel = document.getElementById('side-panel');
if (btn && panel) {
  const GAP = 24;                                           // from the column's edge to the language word
  const lang = document.querySelector('[data-lang-toggle]');
  const word = lang?.querySelector('span') || lang;
  const isOpen = () => panel.classList.contains('is-open');
  const fit = () => {
    const r = word?.getBoundingClientRect();
    const wide = r && r.width > 0 && matchMedia('(min-width: 1024px)').matches;
    if (wide) panel.style.setProperty('--side-w', Math.round(panel.parentElement.clientWidth - r.left + GAP) + 'px');
    else panel.style.removeProperty('--side-w');
  };
  const set = open => {
    // on a phone the button can also sit in the open menu sheet: close that first
    const nav = document.querySelector('header.nav');
    if (open && nav?.classList.contains('is-open')) nav.querySelector('.nav__toggle')?.click();
    if (open) fit();
    panel.classList.toggle('is-open', open);
    panel.inert = !open;
    btn.setAttribute('aria-expanded', String(open));
  };
  btn.addEventListener('click', () => set(!isOpen()));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) { set(false); btn.focus({ preventScroll: true }); } });
  document.addEventListener('pointerdown', e => {
    if (isOpen() && !panel.contains(e.target) && !e.target.closest('header.nav')) set(false);
  });
  addEventListener('resize', fit);
  document.addEventListener('i18n:changed', fit);
  document.fonts?.ready.then(fit);
  fit();
}
