/* Controller: Reports (training statistics and employee reports). */
(function (App) {
  'use strict';
  const { $, $$, esc, todayISO, fileSafe, fmtDate } = App.core.utils;

  const M = () => App.models;
  const V = () => App.views;
  const C = () => App.controllers;

  /** Training report rows for PDF and print. The first row starts with the report name, which is already the page title. */
  const pdfSections = f => {
    const [first, ...rest] = M().report.trainingSections(M().report.training(f), f);
    return [first.slice(1), ...rest];
  };

  const ReportsController = {
    show() {
      const R = V().reports, s = C().state.ui.reports;
      const root = C().router.view();
      const tab = s.tab === 'training' ? ReportsController.trainingTab(s) : ReportsController.employeeTab(s);
      root.innerHTML = R.page(s.tab, { html: tab.filtersHtml, open: !!s.filtersOpen, count: tab.activeCount() });
      const tabs = [...root.querySelectorAll('[data-rtab]')];
      const pick = b => { s.tab = b.dataset.rtab; s.filtersOpen = false; ReportsController.show(); $(`[data-rtab="${s.tab}"]`, root).focus({ preventScroll: true }); };
      tabs.forEach(b => {
        b.addEventListener('click', () => pick(b));
        b.addEventListener('keydown', ev => { const to = V().components.arrowTarget(ev, tabs); if (to) pick(to); });
      });
      const badge = C().filterPanel.wire(root, s, tab.activeCount), out = $('[data-region="report"]', root);
      const selects = $$('select[data-filter]', root);
      const draw = () => { tab.draw(out, selects); badge.refresh(); };
      selects.forEach(sel => sel.addEventListener('change', () => { tab.values[sel.dataset.filter] = sel.value; draw(); }));
      $('[data-action="clear"]', root).addEventListener('click', () => { selects.forEach(sel => { tab.values[sel.dataset.filter] = sel.value = ''; }); draw(); });
      tab.wire(out, selects, draw);
      draw();
      V().menu.attach($('[data-action="export"]', root), () => [
        { heading: 'PDF' },
        { label: 'Tables', sub: 'Every figure in rows and columns', icon: 'list', run: () => ReportsController.exportPDF() },
        { label: 'Graphs', sub: 'Charts only, easier to present', icon: 'chart', run: () => ReportsController.exportGraphs() },
        { heading: 'Spreadsheet (tables only)' },
        { label: 'Excel workbook', sub: 'Formatted .xlsx with colours and filters', icon: 'sheet', run: () => ReportsController.exportCSV('xlsx') },
        { label: 'CSV file', sub: 'Plain data for any spreadsheet app', icon: 'sheet', run: () => ReportsController.exportCSV() }
      ]);
      V().menu.attach($('[data-action="print"]', root), () => [
        { heading: 'Print' },
        { label: 'Tables', sub: 'Every figure in rows and columns', icon: 'list', run: () => ReportsController.print() },
        { label: 'Graphs', sub: 'Charts only, easier to present', icon: 'chart', run: () => ReportsController.printGraphs() }
      ]);
    },

    /* Each tab: { values (filter values by key), filtersHtml, activeCount(), draw(out, selects), wire(out, selects, draw) } */
    trainingTab(s) {
      const f = s.training, Course = M().course;
      const lists = { year: Course.years(), cat: Course.allCategoryNames(), provider: Course.providers(), pos: M().employee.positions() };
      Object.keys(lists).forEach(k => { if (f[k] && !lists[k].includes(f[k])) f[k] = ''; });
      return {
        values: f,
        filtersHtml: V().reports.trainingFilters({ f, years: lists.year, cats: lists.cat, providers: lists.provider, positions: lists.pos }),
        activeCount: () => ['year', 'cat', 'status', 'provider', 'pos'].filter(k => f[k]).length,
        draw(out) { out.innerHTML = V().reports.training(M().report.training(f), s.views); },
        wire(out, selects, draw) {
          V().charts.wireTips(out.parentElement);
          out.addEventListener('click', ev => {
            const b = ev.target.closest('[data-view]');
            if (!b) return;
            s.views[b.dataset.view] = b.dataset.value;
            draw();
            $(`[data-view="${b.dataset.view}"][data-value="${b.dataset.value}"]`, out).focus({ preventScroll: true });
          });
        }
      };
    },

    employeeTab(s) {
      const Emp = M().employee, R = V().reports;
      const positions = Emp.positions();
      if (s.pos && !positions.includes(s.pos)) s.pos = '';
      if (s.empId && !Emp.byId(s.empId)) s.empId = '';
      /** A chosen position also limits the employee list. */
      const choices = () => Emp.sorted().filter(e => !s.pos || e.position === s.pos);
      let listedPos = s.pos;
      const drawSummary = out => {
        const all = M().report.employeeSummaryRows(s.pos, s);
        const pg = App.core.utils.paginate(all, App.core.utils.pageFor(s, ['emp', s.pos, s.sort, s.dir].join('|')));
        out.innerHTML = R.employeeSummary(pg.items, pg, s);
      };
      return {
        values: s,
        filtersHtml: R.employeeFilters({ emps: choices(), empId: s.empId, positions, pos: s.pos }),
        activeCount: () => [s.empId, s.pos].filter(Boolean).length,
        draw(out, selects) {
          const list = choices();
          if (s.empId && !list.some(e => e.id === s.empId)) s.empId = '';
          const sel = selects.find(x => x.dataset.filter === 'empId');
          if (listedPos !== s.pos) { sel.innerHTML = R.employeeOptions(list, s.empId); listedPos = s.pos; }
          if (sel.value !== s.empId) sel.value = s.empId;
          if (!s.empId) return drawSummary(out);
          const e = Emp.byId(s.empId);
          out.innerHTML = R.employeeDoc(V().profile.report(e, Emp.devSummary(e), M().report.skillsByType(e)));
          // The employee's card opens their profile.
          const card = $('.report-section', out);
          if (!card) return;
          card.classList.add('report-link');
          card.setAttribute('role', 'link');
          card.tabIndex = 0;
          card.setAttribute('aria-label', `Open the profile of ${e.name}`);
          const openProfile = () => C().router.go('#/employee/' + e.id);
          card.addEventListener('click', openProfile);
          card.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openProfile(); } });
        },
        wire(out, selects, draw) {
          out.addEventListener('click', ev => {
            if (ev.target.closest('[data-action="all-employees"]')) { s.empId = ''; draw(); return window.scrollTo(0, 0); }
            if (s.empId) return;
            const redraw = () => drawSummary(out);
            if (V().components.onPagerClick(ev, s, redraw, out)) return;
            if (V().components.onSortClick(ev, s, redraw, out, ['trainings', 'certifications', 'conferences', 'organizations', 'projects', 'latest'])) return;
            const p = ev.target.closest('[data-pick]');
            if (p) { s.empId = p.dataset.pick; draw(); window.scrollTo(0, 0); }
          });
        }
      };
    },

    /** kind: 'csv' (default) or 'xlsx'. */
    exportCSV(kind = 'csv') {
      const s = C().state.ui.reports, f = s.training, Report = M().report, P = V().print;
      if (s.tab === 'training') {
        P.exportSheet(kind, `training-report${f.year ? '-' + f.year : ''}-${todayISO()}.csv`, null, Report.trainingSections(Report.training(f), f), true,
          { title: `Training Report${f.year ? ': ' + f.year : ''}`, sub: Report.trainingFilterText(f) });
      } else if (s.empId) {
        const e = M().employee.byId(s.empId);
        P.exportSheet(kind, `report-${fileSafe(e.name)}.csv`, null, Report.employeeSections(e), true,
          { title: `Employee Report: ${e.name}`, sub: e.position });
      } else {
        P.exportSheet(kind, `employee-summary-${todayISO()}.csv`, Report.employeeSummaryHeaders, Report.employeeSummaryRows(s.pos, s).map(r => r.cells), false,
          { title: 'Employee Professional Development Summary', sub: s.pos ? 'Position: ' + s.pos : 'All positions' });
      }
    },

    async exportPDF() {
      const s = C().state.ui.reports, f = s.training, Report = M().report, D = V().pdfDocs, Emp = M().employee;
      if (s.tab === 'training') {
        D.save(D.sectioned(`Training Report${f.year ? ': ' + f.year : ''}`, pdfSections(f), V().reports.PDF_WIDTHS),
          `training-report${f.year ? '-' + f.year : ''}-${todayISO()}.pdf`);
      } else if (s.empId) {
        const e = Emp.byId(s.empId);
        D.save(await D.employee(e, Report.skillsByType(e)), `report-${fileSafe(e.name)}.pdf`);
      } else {
        D.save(D.table({ title: 'Employee Professional Development Summary', sub: s.pos ? 'Position: ' + s.pos : 'All positions',
          headers: Report.employeeSummaryHeaders, rows: Report.employeeSummaryRows(s.pos, s).map(r => r.cells) }), `employee-summary-${todayISO()}.pdf`);
      }
    },

    /** The chosen report as graphs: { title, sub, file, list }, with the same filters as the tables. */
    graphs() {
      const s = C().state.ui.reports, f = s.training, Report = M().report, R = V().reports, Emp = M().employee;
      if (s.tab === 'training') {
        return { title: `Training Report${f.year ? ': ' + f.year : ''}`, sub: Report.trainingFilterText(f) || 'All records',
          file: `training-graphs${f.year ? '-' + f.year : ''}-${todayISO()}.pdf`, list: R.trainingGraphs(Report.training(f)) };
      }
      if (s.empId) {
        const e = Emp.byId(s.empId);
        return { title: `Employee Report: ${e.name}`, sub: e.position, file: `graphs-${fileSafe(e.name)}.pdf`, list: R.employeeGraphs(e, Emp.devSummary(e), Emp.trainingCategoryCounts(e)) };
      }
      return { title: 'Employee Professional Development Summary', sub: s.pos ? 'Position: ' + s.pos : 'All positions',
        file: `employee-graphs-${todayISO()}.pdf`, list: R.employeesGraphs(Report.employeeSummaryRows(s.pos, s)) };
    },
    exportGraphs() {
      const g = ReportsController.graphs();
      V().pdfDocs.save(V().pdfGraphs.build(g.title, g.sub, g.list), g.file);
    },
    printGraphs() {
      const g = ReportsController.graphs();
      V().print.print(g.title, V().reports.graphsHtml(g.list), g.sub);
    },

    print() {
      const s = C().state.ui.reports, f = s.training, Report = M().report, P = V().print, Emp = M().employee;
      if (s.tab === 'training') {
        P.print(`Training Report${f.year ? ': ' + f.year : ''}`, P.sections(pdfSections(f), V().reports.PDF_WIDTHS));
      } else if (s.empId) {
        const e = Emp.byId(s.empId);
        P.print(`Employee Report: ${e.name}`, V().profile.report(e, Emp.devSummary(e), Report.skillsByType(e)),
          [e.position, e.dateHired ? 'Hired ' + fmtDate(e.dateHired) : ''].filter(Boolean).join(' · '));
      } else {
        P.print('Employee Professional Development Summary', `<p class="print-meta">${s.pos ? 'Position: ' + esc(s.pos) : 'All positions'}</p>` +
          P.table(Report.employeeSummaryHeaders, Report.employeeSummaryRows(s.pos, s).map(r => r.cells)));
      }
    }
  };

  App.controllers.reports = ReportsController;
})(window.App);
