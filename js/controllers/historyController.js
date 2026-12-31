/* Controller: Attendance History. */
(function (App) {
  'use strict';
  const { ATT_STATUSES, ATTENDED } = App.core.constants;
  const { $, $$, esc, uniqSorted, sortRows, fmtDate, todayISO, debounce, paginate, pageFor } = App.core.utils;

  const M = () => App.models;
  const V = () => App.views;
  const C = () => App.controllers;

  function filterSummary(s) {
    const parts = [];
    if (s.empId) parts.push('Employee: ' + (M().employee.byId(s.empId) || {}).name);
    if (s.courseId) parts.push('Course: ' + (M().course.byId(s.courseId) || {}).title);
    if (s.q) parts.push(`Employee search “${s.q}”`);
    [['status', 'Status'], ['cat', 'Category'], ['pos', 'Position']].forEach(([k, l]) => { if (s[k]) parts.push(`${l}: ${s[k]}`); });
    if (s.period) parts.push(`Date: ${fmtDate(s.period)}`);
    return parts.length ? 'Filtered by ' + parts.join(' · ') : 'All records';
  }

  const activeCount = s => ['courseId', 'status', 'cat', 'pos', 'period'].filter(k => s[k]).length;

  const HistoryController = {
    show() {
      const Att = M().attendance, Emp = M().employee, Course = M().course, H = V().history;
      const State = C().state, s = State.ui.history;
      const root = C().router.view();
      if (s.empId && !Emp.byId(s.empId)) s.empId = '';
      if (s.courseId && !Course.byId(s.courseId)) s.courseId = '';
      const all = Att.rows();
      // Courses with attendance records. Courses that share a title also show their date.
      const ids = new Set(all.map(r => r.course.id));
      const courses = sortRows(Course.all().filter(c => ids.has(c.id) || c.id === s.courseId), c => c.title);
      const dates = all.map(r => r.course.date).filter(Boolean);
      root.innerHTML = H.page({
        s, courses: courses.map(c => ({ value: c.id, label: courses.some(x => x !== c && x.title === c.title) ? `${c.title} · ${fmtDate(c.date)}` : c.title })),
        cats: uniqSorted(all.map(r => r.course.category)),
        dates, positions: Emp.positions(),
        filtersOpen: !!s.filtersOpen, activeFilters: activeCount(s)
      });
      const focusEl = $('[data-region="focus"]', root), sumEl = $('[data-region="summary"]', root), rowsEl = $('[data-region="rows"]', root);
      const filters = C().filterPanel.wire(root, s, () => activeCount(s));
      V().components.wireSideToggle(root, $('.hist-layout', root));
      const current = () => Att.sort(Att.filter(all, s), s);
      const draw = () => {
        filters.refresh();
        const rows = current();
        focusEl.innerHTML = H.focusChips(s.empId && Emp.byId(s.empId), s.courseId && Course.byId(s.courseId), s);
        // Cards count every record matching the other filters, so each status stays visible while one is selected.
        const base = Att.filter(all, { ...s, status: '' });
        const held = base.filter(r => r.course.status !== 'Cancelled'); // a cancelled course does not count toward the rate
        sumEl.innerHTML = H.stats(ATT_STATUSES.map(st => [st, base.filter(r => r.status === st).length]), base.length, held.length, held.filter(r => ATTENDED.includes(r.status)).length, s.status);
        const pg = paginate(rows, pageFor(s, JSON.stringify([s.q, s.status, s.cat, s.period, s.pos, s.empId, s.courseId, s.sort, s.dir])));
        rowsEl.innerHTML = H.rows(pg.items, rows.length, all.length, s, pg);
      };
      /** Set one filter from a cell, card or chip, and keep its dropdown in step. */
      const setFilter = (key, value) => {
        s[key] = value;
        const sel = $(`select[data-f="${key}"]`, root);
        if (sel) sel.value = value;
        draw();
      };
      $('[data-f="q"]', root).addEventListener('input', debounce(e => { s.q = e.target.value; draw(); }, 80));
      $$('select[data-f]', root).forEach(el => el.addEventListener('change', () => { s[el.dataset.f] = el.value; draw(); }));
      const periodEl = $('[data-region="period"]', root);
      $('[data-dateby]', root).addEventListener('change', e => {
        s.dateBy = e.target.value; s.period = '';
        periodEl.innerHTML = H.periodField(s, dates);
        draw();
      });
      periodEl.addEventListener('change', e => { if (e.target.matches('[data-period]')) { s.period = e.target.value; draw(); } });
      // A status card filters the table; clicking the active card (or the rate card) shows every status again.
      sumEl.addEventListener('click', ev => {
        const b = ev.target.closest('[data-status]');
        if (!b) return;
        setFilter('status', b.dataset.status !== s.status ? b.dataset.status : '');
      });
      $('[data-action="reset"]', root).addEventListener('click', () => { State.resetHistoryFilters(); HistoryController.show(); });
      rowsEl.addEventListener('click', ev => {
        if (V().components.onSortClick(ev, s, draw, rowsEl, ['date'])) return;
        const fe = ev.target.closest('[data-femp]'); if (fe) return setFilter('empId', fe.dataset.femp);
        const fc = ev.target.closest('[data-fcourse]'); if (fc) return setFilter('courseId', fc.dataset.fcourse);
        const ce = ev.target.closest('[data-cell]');
        if (ce) return setFilter(ce.dataset.cell, s[ce.dataset.cell] === ce.dataset.value ? '' : ce.dataset.value);
        V().components.onPagerClick(ev, s, draw, rowsEl);
      });
      focusEl.addEventListener('click', ev => {
        const u = ev.target.closest('[data-unfocus]');
        if (u) setFilter(u.dataset.unfocus, '');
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
