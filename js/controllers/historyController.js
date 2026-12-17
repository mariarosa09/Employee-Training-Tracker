/* Controller: Attendance History. */
(function (App) {
  'use strict';
  const { ATT_STATUSES, ATTENDED } = App.core.constants;
  const { $, $$, esc, uniqSorted, yearOf, todayISO, debounce, paginate, pageFor } = App.core.utils;

  const M = () => App.models;
  const V = () => App.views;
  const C = () => App.controllers;

  function filterSummary(s) {
    const parts = [];
    if (s.empId) parts.push('Employee: ' + (M().employee.byId(s.empId) || {}).name);
    if (s.courseId) parts.push('Course: ' + (M().course.byId(s.courseId) || {}).title);
    if (s.q) parts.push(`Employee search “${s.q}”`);
    if (s.courseQ) parts.push(`Course search “${s.courseQ}”`);
    [['status', 'Status'], ['cat', 'Category'], ['year', 'Year'], ['pos', 'Position']].forEach(([k, l]) => { if (s[k]) parts.push(`${l}: ${s[k]}`); });
    return parts.length ? 'Filtered by ' + parts.join(' · ') : 'All records';
  }

  const activeCount = s => ['courseQ', 'status', 'cat', 'year', 'pos'].filter(k => s[k]).length;

  const HistoryController = {
    show() {
      const Att = M().attendance, Emp = M().employee, Course = M().course, H = V().history;
      const State = C().state, s = State.ui.history;
      const root = C().router.view();
      if (s.empId && !Emp.byId(s.empId)) s.empId = '';
      if (s.courseId && !Course.byId(s.courseId)) s.courseId = '';
      const all = Att.rows();
      root.innerHTML = H.page({
        s, cats: uniqSorted(all.map(r => r.course.category)),
        years: uniqSorted(all.map(r => yearOf(r.course.date))).reverse(),
        positions: Emp.positions(),
        filtersOpen: !!s.filtersOpen, activeFilters: activeCount(s)
      });
      const focusEl = $('[data-region="focus"]', root), sumEl = $('[data-region="summary"]', root), rowsEl = $('[data-region="rows"]', root);
      const filters = C().filterPanel.wire(root, s, () => activeCount(s));
      const current = () => Att.sort(Att.filter(all, s), s);
      const draw = () => {
        filters.refresh();
        const rows = current();
        focusEl.innerHTML = H.focusChips(s.empId && Emp.byId(s.empId), s.courseId && Course.byId(s.courseId));
        // Cards count every record matching the other filters, so each status stays visible while one is selected.
        const base = Att.filter(all, { ...s, status: '' });
        sumEl.innerHTML = H.stats(ATT_STATUSES.map(st => [st, base.filter(r => r.status === st).length]), base.length, base.filter(r => ATTENDED.includes(r.status)).length, s.status);
        const pg = paginate(rows, pageFor(s, JSON.stringify([s.q, s.courseQ, s.status, s.cat, s.year, s.pos, s.empId, s.courseId, s.sort, s.dir])));
        rowsEl.innerHTML = H.rows(pg.items, rows.length, all.length, s, pg);
      };
      $$('input[data-f]', root).forEach(el => el.addEventListener('input', debounce(() => { s[el.dataset.f] = el.value; s.limit = 100; draw(); }, 80)));
      $$('select[data-f]', root).forEach(el => el.addEventListener('change', () => { s[el.dataset.f] = el.value; s.limit = 100; draw(); }));
      // A status card filters the table; clicking the active card (or the rate card) shows every status again.
      sumEl.addEventListener('click', ev => {
        const b = ev.target.closest('[data-status]');
        if (!b) return;
        const next = b.dataset.status && b.dataset.status !== s.status ? b.dataset.status : '';
        const sel = $('select[data-f="status"]', root);
        if (sel) { sel.value = next; sel.dispatchEvent(new Event('change', { bubbles: true })); }
        else { s.status = next; s.limit = 100; draw(); }
      });
      $('[data-action="reset"]', root).addEventListener('click', () => { State.resetHistoryFilters(); HistoryController.show(); });
      rowsEl.addEventListener('click', ev => {
        const so = ev.target.closest('[data-sort]');
        if (so) {
          if (s.sort === so.dataset.sort) s.dir = s.dir === 'asc' ? 'desc' : 'asc';
          else { s.sort = so.dataset.sort; s.dir = so.dataset.sort === 'date' ? 'desc' : 'asc'; }
          return draw();
        }
        const fe = ev.target.closest('[data-femp]'); if (fe) { s.empId = fe.dataset.femp; s.limit = 100; return draw(); }
        const fc = ev.target.closest('[data-fcourse]'); if (fc) { s.courseId = fc.dataset.fcourse; s.limit = 100; return draw(); }
        V().components.onPagerClick(ev, s, draw, rowsEl);
      });
      focusEl.addEventListener('click', ev => {
        const u = ev.target.closest('[data-unfocus]');
        if (!u) return;
        if (u.dataset.unfocus === 'emp') s.empId = ''; else s.courseId = '';
        draw();
      });
      const exportAs = kind => {
        const rows = current();
        if (!rows.length) return V().components.toast('No records match the current filters, so there is nothing to export.', 'warn');
        if (kind !== 'pdf') return V().print.exportSheet(kind, `attendance-history-${todayISO()}.csv`, Att.historyHeaders, rows.map(Att.historyRow), false, { title: 'Attendance History', sub: filterSummary(s) });
        V().pdfDocs.save(V().pdfDocs.table({ title: 'Attendance History', sub: filterSummary(s), headers: Att.historyHeaders, rows: rows.map(Att.historyRow) }), `attendance-history-${todayISO()}.pdf`);
      };
      V().menu.attach($('[data-action="export"]', root), V().menu.exportItems(() => exportAs('csv'), () => exportAs('pdf'), () => exportAs('xlsx')));
      $('[data-action="print"]', root).addEventListener('click', () =>
        V().print.print('Attendance History', `<p class="print-meta">${esc(filterSummary(s))}</p>` + V().print.table(Att.historyHeaders, current().map(Att.historyRow))));
      draw();
    }
  };

  App.controllers.history = HistoryController;
})(window.App);
