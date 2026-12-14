/* View: Export Records dialog. */
(function (App) {
  'use strict';
  const { ATT_STATUSES, COURSE_STATUSES } = App.core.constants;
  const { esc, plural, fmtDate } = App.core.utils;
  const { icon, optionList } = App.views.components;

  const TYPES = [
    { value: 'attendance', label: 'Consolidated employee attendance records' },
    { value: 'course', label: 'Individual training course attendance list' },
    { value: 'courses', label: 'Complete training course records' },
    { value: 'histories', label: 'Employee training histories' }];

  /** vm: { o, courses, emps, cats, years, positions } */
  function body(vm) {
    const o = vm.o;
    const sel = (k, label, options, all, forTypes, full) => `<div class="field${full ? ' full' : ''}" data-for="${forTypes}"><label for="ex_${k}">${label}</label><select id="ex_${k}" data-k="${k}">${optionList(options, o[k], all)}</select></div>`;
    return `<p class="muted">Choose what to export, narrow it down with filters, then download it as a formatted Excel workbook, a plain CSV file, or a PDF document.</p>
      <div class="form-grid">
        <div class="field full"><label for="ex_type">Records to export</label><select id="ex_type" data-k="type">${optionList(TYPES, o.type)}</select></div>
        ${sel('courseId', 'Training course', vm.courses.map(c => ({ value: c.id, label: `${c.title} · ${fmtDate(c.date)}` })), undefined, 'course', true)}
        ${sel('empId', 'Employee', vm.emps.map(e => ({ value: e.id, label: e.position ? `${e.name} · ${e.position}` : e.name })), 'All employees', 'histories', true)}
        ${sel('cat', 'Training category', vm.cats, 'All categories', 'attendance courses histories')}
        ${sel('year', 'Year', vm.years, 'All years', 'attendance courses histories')}
        ${sel('pos', 'Position', vm.positions, 'All positions', 'attendance course histories')}
        ${sel('status', 'Attendance status', [...ATT_STATUSES], 'All attendance statuses', 'attendance')}
        <div class="field" data-for="course"><label for="ex_status2">Attendance status</label><select id="ex_status2" data-k="status">${optionList([...ATT_STATUSES, 'Not marked'], o.status, 'All attendance statuses')}</select></div>
        ${sel('cstatus', 'Training status', COURSE_STATUSES, 'All training statuses', 'courses')}
      </div>
      <div class="export-preview" data-preview></div>`;
  }
  const footer = () => `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
    <button type="button" class="btn btn-secondary" data-pdf>${icon('file')}<span>Download PDF</span></button>
    <button type="button" class="btn btn-secondary" data-csv>${icon('sheet')}<span>Download CSV</span></button>
    <button type="button" class="btn btn-primary" data-xlsx>${icon('sheet')}<span>Download Excel</span></button>`;

  /** ex = Report.buildExport(o) */
  function preview(ex) {
    return `<div class="preview-head"><strong>${esc(ex.title)}</strong><span>${plural(ex.rows.length, 'record')} will be exported</span></div>
      <p class="muted small">${esc(ex.filterText)}</p>
      ${ex.rows.length ? `<div class="table-wrap preview-table"><table class="table"><thead><tr>${ex.headers.slice(0, 8).map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>
        <tbody>${ex.rows.slice(0, 5).map(r => `<tr>${r.slice(0, 8).map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        ${ex.rows.length > 5 ? `<p class="muted small">Showing the first 5 rows${ex.headers.length > 8 ? ' and 8 columns' : ''} as a preview.</p>` : ''}`
      : '<p class="warn-text">No records match these filters.</p>'}`;
  }

  App.views.exportDialog = { body, footer, preview };
})(window.App);
