/* Controller helper: "Filters" button that shows/hides a filter panel and shows the active-filter count. */
(function (App) {
  'use strict';
  const { $ } = App.core.utils;

  /**
   * st: page state object (st.filtersOpen is remembered while the app is open).
   * countFn(): number of active filters, shown on the button badge.
   */
  function wire(root, st, countFn) {
    const btn = $('[data-filter-toggle]', root);
    if (!btn) return { refresh() {} };
    const panel = document.getElementById(btn.getAttribute('aria-controls'));
    const badge = $('[data-filter-count]', btn);
    const apply = () => {
      const open = !!st.filtersOpen;
      panel.classList.toggle('open', open);
      panel.inert = !open;
      btn.classList.toggle('on', open);
      btn.setAttribute('aria-expanded', String(open));
    };
    btn.addEventListener('click', () => {
      st.filtersOpen = !st.filtersOpen;
      apply();
      if (st.filtersOpen) {
        const first = panel.querySelector('.cselect-btn, input, select');
        if (first) setTimeout(() => first.focus({ preventScroll: true }), 60);
      }
    });
    apply();
    const refresh = () => { const n = countFn(); badge.textContent = n; badge.hidden = !n; };
    refresh();
    return { refresh };
  }

  App.controllers.filterPanel = { wire };
})(window.App);
