/* Controller helper: "Filters" button that opens the filter options as a popup and shows the
 * active-filter count. The popup closes on an outside click, Escape, or its close button;
 * clicks inside dropdown lists and calendars that belong to it don't close it. */
(function (App) {
  'use strict';
  const { $ } = App.core.utils;
  const INNER_POPUPS = '.cselect-pop, .dp-pop, .combo-pop, .menu-pop';

  /**
   * st: page state object (st.filtersOpen keeps the popup open across re-renders of the page).
   * countFn(): number of active filters, shown on the button badge.
   */
  function wire(root, st, countFn) {
    const btn = $('[data-filter-toggle]', root);
    if (!btn) return { refresh() {} };
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    const badge = $('[data-filter-count]', btn);
    const host = panel.parentElement; // positioned (see .filter-host in the CSS)
    host.classList.add('filter-host');

    const place = () => {
      if (!st.filtersOpen) return;
      const h = host.getBoundingClientRect(), b = btn.getBoundingClientRect();
      panel.style.top = (b.bottom - h.top + 8) + 'px';
      // Lined up with the button's right edge, unless that would push it past the left side.
      panel.style.right = Math.max(12, Math.min(h.right - b.right, h.width - panel.offsetWidth - 12)) + 'px';
    };
    const apply = () => {
      const open = !!st.filtersOpen;
      panel.classList.toggle('open', open);
      panel.inert = !open;
      btn.classList.toggle('on', open);
      btn.setAttribute('aria-expanded', String(open));
      place();
    };
    const setOpen = (open, focusBtn) => {
      st.filtersOpen = open;
      apply();
      if (open) {
        const first = panel.querySelector('.filter-panel-body .cselect-btn, .filter-panel-body input, .filter-panel-body select');
        if (first) setTimeout(() => first.focus({ preventScroll: true }), 60);
      } else if (focusBtn) btn.focus();
    };
    btn.addEventListener('click', () => setOpen(!st.filtersOpen));
    panel.querySelector('[data-filter-close]').addEventListener('click', () => setOpen(false, true));

    // Global listeners remove themselves once this page has been replaced.
    const alive = () => document.contains(panel);
    const onDown = e => {
      if (!alive()) return document.removeEventListener('pointerdown', onDown, true);
      if (!st.filtersOpen || panel.contains(e.target) || btn.contains(e.target) || e.target.closest(INNER_POPUPS)) return;
      setOpen(false);
    };
    const onKey = e => {
      if (!alive()) return document.removeEventListener('keydown', onKey);
      if (e.key === 'Escape' && st.filtersOpen) { e.preventDefault(); setOpen(false, true); }
    };
    const onResize = () => { if (!alive()) return window.removeEventListener('resize', onResize); place(); };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    // Leaving the page closes the popup, so it isn't open again on the next visit.
    window.addEventListener('hashchange', () => { st.filtersOpen = false; }, { once: true });

    apply();
    const refresh = () => { const n = countFn(); badge.textContent = n; badge.hidden = !n; };
    refresh();
    return { refresh };
  }

  App.controllers.filterPanel = { wire };
})(window.App);
