/* Controller: Export Records dialog. */
(function (App) {
  'use strict';
  const { $, $$ } = App.core.utils;

  const ExportController = {
    open(preset = {}) {
      const M = App.models, V = App.views, X = V.exportDialog;
      const o = { type: 'attendance', courseId: '', empId: '', cat: '', year: '', pos: '', status: '', cstatus: '', ...preset };
      const courses = M.course.newestFirst();
      if (!o.courseId && courses[0]) o.courseId = courses[0].id;
      const m = V.modal.open({
        title: 'Export Records', size: 'lg',
        body: X.body({ o, courses, emps: M.employee.sorted(), cats: M.course.allCategoryNames(), years: M.report.exportYears(), positions: M.employee.positions() }),
        footer: X.footer()
      });
      const update = () => {
        $$('[data-for]', m.el).forEach(f => { f.hidden = !f.dataset.for.split(' ').includes(o.type); });
        const ex = M.report.buildExport(o);
        $('[data-preview]', m.el).innerHTML = X.preview(ex);
        $('[data-csv]', m.el).disabled = !ex.rows.length;
        $('[data-xlsx]', m.el).disabled = !ex.rows.length;
        $('[data-pdf]', m.el).disabled = !ex.rows.length;
      };
      m.el.addEventListener('change', e => {
        const k = e.target.dataset.k;
        if (!k) return;
        o[k] = e.target.value;
        if (k === 'type') { o.status = ''; $$('[data-k="status"]', m.el).forEach(s => { s.value = ''; }); }
        update();
      });
      $('[data-csv]', m.el).addEventListener('click', () => {
        const ex = M.report.buildExport(o);
        V.print.exportCSV(ex.filename, ex.headers, ex.rows);
        m.close();
      });
      $('[data-xlsx]', m.el).addEventListener('click', () => {
        const ex = M.report.buildExport(o);
        V.print.exportExcel(ex.filename, ex.headers, ex.rows, false, { title: ex.title, sub: ex.filterText });
        m.close();
      });
      $('[data-pdf]', m.el).addEventListener('click', () => {
        const ex = M.report.buildExport(o);
        V.pdfDocs.save(V.pdfDocs.table({ title: ex.title, sub: ex.filterText, headers: ex.headers, rows: ex.rows }), ex.filename.replace(/\.csv$/, '.pdf'));
        m.close();
      });
      update();
    }
  };

  App.controllers.exporter = ExportController;
})(window.App);
