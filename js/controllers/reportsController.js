/* Controller: Reports (training statistics and employee reports). */
(function (App) {
  'use strict';
  const { $, $$, esc, todayISO, fileSafe, fmtDate } = App.core.utils;

  const M = () => App.models;
  const V = () => App.views;
  const C = () => App.controllers;

  const ReportsController = {
    show() {
      const R = V().reports, s = C().state.ui.reports, Emp = M().employee;
      const root = C().router.view();
      if (s.empId && !Emp.byId(s.empId)) s.empId = '';
      root.innerHTML = R.page(s.tab);
      const tabs = [...root.querySelectorAll('[data-rtab]')];
      const pick = b => { s.tab = b.dataset.rtab; ReportsController.show(); $(`[data-rtab="${s.tab}"]`, root).focus({ preventScroll: true }); };
      tabs.forEach(b => {
        b.addEventListener('click', () => pick(b));
        b.addEventListener('keydown', ev => { const to = V().components.arrowTarget(ev, tabs); if (to) pick(to); });
      });
      const body = $('[data-region="report"]', root);
      if (s.tab === 'training') ReportsController.drawTraining(body); else ReportsController.drawEmployee(body);
      V().menu.attach($('[data-action="export"]', root), V().menu.exportItems(() => ReportsController.exportCSV(), () => ReportsController.exportPDF(), () => ReportsController.exportCSV('xlsx')));
      $('[data-action="print"]', root).addEventListener('click', () => ReportsController.print());
    },

    drawTraining(body) {
      const s = C().state.ui.reports, f = s.training, Course = M().course;
      const lists = { year: Course.years(), cat: Course.allCategoryNames(), provider: Course.providers(), pos: M().employee.positions() };
      Object.keys(lists).forEach(k => { if (f[k] && !lists[k].includes(f[k])) f[k] = ''; });
      // The Year dropdown sits beside the button, so the badge counts only what is inside the popup.
      const activeCount = () => ['cat', 'status', 'provider', 'pos'].filter(k => f[k]).length;
      body.innerHTML = V().reports.trainingFilters({
        f, years: lists.year, cats: lists.cat, providers: lists.provider, positions: lists.pos, filtersOpen: !!s.filtersOpen, activeFilters: activeCount()
      });
      const filters = C().filterPanel.wire(body, s, activeCount), out = $('[data-region="training"]', body);
      const draw = () => { out.innerHTML = V().reports.training(M().report.training(f)); filters.refresh(); };
      const selects = $$('select[data-filter]', body);
      selects.forEach(sel => sel.addEventListener('change', () => { f[sel.dataset.filter] = sel.value; draw(); }));
      $('[data-action="clear"]', body).addEventListener('click', () => { selects.forEach(sel => { f[sel.dataset.filter] = sel.value = ''; }); draw(); });
      draw();
    },

    drawEmployee(body) {
      const s = C().state.ui.reports, Emp = M().employee, R = V().reports;
      const positions = Emp.positions();
      if (s.pos && !positions.includes(s.pos)) s.pos = '';
      body.innerHTML = R.employeeToolbar({ emps: Emp.sorted(), empId: s.empId, positions, pos: s.pos });
      $('[data-filter="empId"]', body).addEventListener('change', e => { s.empId = e.target.value; ReportsController.drawEmployee(body); });
      const ps = $('[data-filter="pos"]', body);
      if (ps) ps.addEventListener('change', e => { s.pos = e.target.value; ReportsController.drawEmployee(body); });
      const out = $('[data-region="emp"]', body);
      if (s.empId) {
        const e = Emp.byId(s.empId);
        out.innerHTML = R.employeeDoc(V().profile.report(e, Emp.devSummary(e), M().report.skillsByType(e)));
        // The employee's card opens their profile.
        const card = $('.report-section', out);
        if (card) {
          card.classList.add('report-link');
          card.setAttribute('role', 'link');
          card.tabIndex = 0;
          card.setAttribute('aria-label', `Open the profile of ${e.name}`);
          const openProfile = () => C().router.go('#/employee/' + e.id);
          card.addEventListener('click', openProfile);
          card.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openProfile(); } });
        }
        return;
      }
      const drawSummary = () => {
        const all = M().report.employeeSummaryRows(s.pos, s);
        const pg = App.core.utils.paginate(all, App.core.utils.pageFor(s, ['emp', s.pos, s.sort, s.dir].join('|')));
        out.innerHTML = R.employeeSummary(pg.items, pg, s);
      };
      drawSummary();
      out.addEventListener('click', ev => {
        if (V().components.onPagerClick(ev, s, drawSummary, out)) return;
        if (V().components.onSortClick(ev, s, drawSummary, out, ['trainings', 'certifications', 'conferences', 'organizations', 'projects', 'latest'])) return;
        const p = ev.target.closest('[data-pick]');
        if (p) { s.empId = p.dataset.pick; ReportsController.drawEmployee(body); window.scrollTo(0, 0); }
      });
    },

    /** kind: 'csv' (default) or 'xlsx'. */
    exportCSV(kind = 'csv') {
      const s = C().state.ui.reports, f = s.training, Report = M().report, P = V().print;
      if (s.tab === 'training') {
        P.exportSheet(kind, `training-report${f.year ? '-' + f.year : ''}-${todayISO()}.csv`, null, Report.trainingSections(Report.training(f), f), true,
          { title: `Training Report${f.year ? ': ' + f.year : ''}`, sub: Report.trainingFilterText(f) });
      } else if (s.empId) {
        const e = M().employee.byId(s.empId);
        P.exportSheet(kind, `employee-report-${fileSafe(e.name)}-${todayISO()}.csv`, null, Report.employeeSections(e), true,
          { title: `Employee Report: ${e.name}`, sub: e.position });
      } else {
        P.exportSheet(kind, `employee-development-summary-${todayISO()}.csv`, Report.employeeSummaryHeaders, Report.employeeSummaryRows(s.pos, s).map(r => r.cells), false,
          { title: 'Employee Professional Development Summary', sub: s.pos ? 'Position: ' + s.pos : 'All positions' });
      }
    },

    async exportPDF() {
      const s = C().state.ui.reports, f = s.training, Report = M().report, D = V().pdfDocs, Emp = M().employee;
      if (s.tab === 'training') {
        D.save(D.sectioned(`Training Report${f.year ? ': ' + f.year : ''}`, Report.trainingSections(Report.training(f), f)),
          `training-report${f.year ? '-' + f.year : ''}-${todayISO()}.pdf`);
      } else if (s.empId) {
        const e = Emp.byId(s.empId);
        D.save(await D.employee(e, Report.skillsByType(e)), `employee-report-${fileSafe(e.name)}-${todayISO()}.pdf`);
      } else {
        D.save(D.table({ title: 'Employee Professional Development Summary', sub: s.pos ? 'Position: ' + s.pos : 'All positions',
          headers: Report.employeeSummaryHeaders, rows: Report.employeeSummaryRows(s.pos, s).map(r => r.cells) }), `employee-development-summary-${todayISO()}.pdf`);
      }
    },

    print() {
      const s = C().state.ui.reports, f = s.training, Report = M().report, P = V().print, Emp = M().employee;
      if (s.tab === 'training') {
        P.print(`Training Report${f.year ? ': ' + f.year : ''}`, P.sections(Report.trainingSections(Report.training(f), f)));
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
