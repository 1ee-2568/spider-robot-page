/*
  side-panel.js: the bar's "other projects" button opens an empty column at the right edge (its content comes later:
  put it in .side-panel__body in index.html). The button again, the cross, Escape or a click beside it closes it.
  The slide is a CSS transition on transform, so a second click half-way turns it round from where it is.
*/
const btn = document.querySelector('[data-side-open]');
const panel = document.getElementById('side-panel');
if (btn && panel) {
  const cross = panel.querySelector('.side-panel__close');
  const isOpen = () => panel.classList.contains('is-open');
  const set = (open, refocus = true) => {
    // on a phone the button can also sit in the open menu sheet: close that first
    const nav = document.querySelector('header.nav');
    if (open && nav?.classList.contains('is-open')) nav.querySelector('.nav__toggle')?.click();
    panel.classList.toggle('is-open', open);
    panel.inert = !open;
    btn.setAttribute('aria-expanded', String(open));
    if (open) cross.focus({ preventScroll: true });
    else if (refocus) btn.focus({ preventScroll: true });
  };
  btn.addEventListener('click', () => set(!isOpen()));
  cross.addEventListener('click', () => set(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) set(false); });
  document.addEventListener('pointerdown', e => {
    if (isOpen() && !panel.contains(e.target) && !btn.contains(e.target)) set(false, false);
  });
}
