/* Controller: Home tab — employee directory filtered by position and sorted by name. */
(function (App) {
  'use strict';
  const { $, debounce, paginate, pageFor } = App.core.utils;
  const { PAGE_SIZE } = App.core.constants;

  const HomeController = {
    show() {
      const Emp = App.models.employee, Store = App.models.store;
      const V = App.views.home;
      const C = App.controllers;
      const s = C.state.ui.home;
      const root = C.router.view();
      const positions = Emp.positions();
      if (s.pos && !positions.includes(s.pos)) s.pos = '';
      const viewMode = Store.prefs().homeView === 'table' ? 'table' : 'cards';

      root.innerHTML = V.page({
        total: Emp.all().length, positionCount: positions.length, sampleCount: Emp.sampleCount(),
        positions: positions.map(p => ({ name: p, count: Emp.countByPosition(p) })),
        q: s.q, pos: s.pos, viewMode
      });
      const lineEl = $('[data-region="resultLine"]', root);
      const resultsEl = $('[data-region="results"]', root);

      const draw = () => {
        const list = Emp.directory({ q: s.q, pos: s.pos });
        // Table view pages 25 rows at a time; the card grid keeps "Show more".
        const pg = viewMode === 'table' ? paginate(list, pageFor(s, JSON.stringify([s.q, s.pos]))) : null;
        const items = (pg ? pg.items : list.slice(0, s.limit)).map(emp => ({ emp, summary: Emp.devSummary(emp) }));
        lineEl.innerHTML = V.resultLine(list.length, Emp.all().length, !!(s.q || s.pos));
        resultsEl.innerHTML = V.results({ items, total: Emp.all().length, matched: list.length, viewMode, pg });
      };
      const open = id => C.router.go('#/employee/' + id);

      $('[data-filter="q"]', root).addEventListener('input', debounce(e => { s.q = e.target.value; s.limit = PAGE_SIZE; draw(); }, 80));
      $('[data-filter="pos"]', root).addEventListener('change', e => { s.pos = e.target.value; s.limit = PAGE_SIZE; draw(); });
      root.querySelectorAll('[data-viewmode]').forEach(b => b.addEventListener('click', () => {
        Store.prefs().homeView = b.dataset.viewmode; Store.save(); HomeController.show();
      }));
      root.querySelector('.fab').addEventListener('click', () => C.employee.openForm());
      lineEl.addEventListener('click', ev => {
        if (ev.target.closest('[data-action="clear"]')) { Object.assign(s, { q: '', pos: '', limit: PAGE_SIZE }); HomeController.show(); }
      });
      resultsEl.addEventListener('click', ev => {
        const t = ev.target;
        if (t.closest('[data-action="add"]')) return C.employee.openForm();
        if (t.closest('[data-more]')) { s.limit += PAGE_SIZE; return draw(); }
        if (App.views.components.onPagerClick(ev, s, draw, resultsEl)) return;
        const ed = t.closest('[data-edit]'); if (ed) { ev.preventDefault(); return C.employee.openForm(Emp.byId(ed.dataset.edit)); }
        const dl = t.closest('[data-del]'); if (dl) { ev.preventDefault(); return C.employee.remove(Emp.byId(dl.dataset.del)); }
        if (t.closest('a')) return;
        const op = t.closest('[data-open]'); if (op) open(op.dataset.open);
      });
      resultsEl.addEventListener('keydown', ev => {
        const card = ev.target.closest('.pcard');
        if (card && ev.target === card && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); open(card.dataset.open); }
      });
      // Staggered entrance for the first render only (not while typing in the search box)
      resultsEl.classList.add('stagger');
      setTimeout(() => resultsEl.classList.remove('stagger'), 1100);
      draw();
    }
  };

  App.controllers.home = HomeController;
})(window.App);
