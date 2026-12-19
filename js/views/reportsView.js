/* View: Reports, training statistics and employee development reports. */
(function (App) {
  'use strict';
  const { COURSE_STATUSES } = App.core.constants;
  const { esc, pct, plural, fmtDate } = App.core.utils;
  const { icon, avatar, optionList, emptyState, pageHeader, barList, pager, kpi, iconButton, filterButton, filterPanel, sortTh } = App.views.components;

  /** filters: { html, open, count }, the options of the current tab shown in the Filters popup. */
  function page(tab, filters) {
    return pageHeader('Reports', 'Training statistics and employee professional development summaries.',
      iconButton('print', 'print', 'Print') + iconButton('export', 'download', 'Export')) +
      `<div class="report-filters"><div class="toolbar report-toolbar"><div class="seg" role="tablist" aria-label="Report type">
        <button type="button" role="tab" id="tab-training" aria-controls="reportPanel" tabindex="${tab === 'training' ? 0 : -1}" data-rtab="training" class="${tab === 'training' ? 'on' : ''}" aria-selected="${tab === 'training'}">Training Reports</button>
        <button type="button" role="tab" id="tab-employee" aria-controls="reportPanel" tabindex="${tab === 'employee' ? 0 : -1}" data-rtab="employee" class="${tab === 'employee' ? 'on' : ''}" aria-selected="${tab === 'employee'}">Employee Reports</button>
      </div>${filterButton('reportFilters', filters.open, filters.count)}</div>
      ${filterPanel('reportFilters', filters.open, filters.html + '<div class="pf-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="clear">Clear filters</button></div>')}</div>
      <div data-region="report" id="reportPanel" role="tabpanel" aria-labelledby="tab-${tab === 'training' ? 'training' : 'employee'}"></div>`;
  }

  /** vm: { f, years, cats, providers, positions } */
  function trainingFilters(vm) {
    const f = vm.f;
    return `
        <label class="pf-field pf-wide"><span>Year</span><select data-filter="year">${optionList(vm.years, f.year, 'All years')}</select></label>
        <label class="pf-field"><span>Training category</span><select data-filter="cat">${optionList(vm.cats, f.cat, 'All categories')}</select></label>
        <label class="pf-field"><span>Training status</span><select data-filter="status">${optionList(COURSE_STATUSES, f.status, 'All statuses')}</select></label>
        <label class="pf-field"><span>Provider or organizer</span><select data-filter="provider">${optionList(vm.providers, f.provider, 'All providers')}</select></label>
        <label class="pf-field"><span>Employee position</span><select data-filter="pos">${optionList(vm.positions, f.pos, 'All positions')}</select></label>`;
  }

  /** d = Report.training(filters) */
  function training(d) {
    const courseBars = list => list.map(({ c, st }) => ({ label: c.title, value: st.attended, sub: `· ${st.rate}%` }));
    const employeeBars = list => list.map(({ e, count }) => ({ label: e.name, value: count }));
    const maxYear = Math.max(1, ...d.byYear.map(([, o]) => o.Present + o.Late + o.Absent + o.Excused));
    return `
      <div class="stat-grid stat-grid-4">
        ${kpi('book', 'Training courses conducted', d.conducted, `<span class="muted small">of ${plural(d.courses.length, 'course')}</span>`)}
        ${kpi('users', 'Employee attendance records', d.marked, `<span class="muted small">${d.totals.registered} registrations</span>`)}
        ${kpi('check', 'Attended (Present + Late)', d.attended, `<span class="muted small">${d.totals.Absent} absent · ${d.totals.Excused} excused</span>`)}
        ${kpi('chart', 'Overall attendance rate', d.rate + '%', `<div class="mini-progress"><div style="width:${d.rate}%"></div></div>`)}
      </div>
      <div class="grid-2">
        <section class="card"><h2>Most attended training courses</h2>
          <p class="muted small">Employees who attended, and the attendance rate.</p>
          ${barList(courseBars(d.most), { empty: 'No attendance recorded yet.' })}</section>
        <section class="card"><h2>Least attended training courses</h2><p class="muted small">Only courses with attendance marked.</p>
          ${barList(courseBars(d.least), { empty: 'No attendance recorded yet.' })}</section>
      </div>
      <div class="grid-2">
        <section class="card"><h2>Employees with the most training courses</h2><p class="muted small">Training records in employee profiles, including manual entries.</p>
          ${barList(employeeBars(d.mostTrained), { empty: 'No training records yet.' })}</section>
        <section class="card"><h2>Employees with the least training courses</h2><p class="muted small">${d.untrained ? `${plural(d.untrained, 'employee has', 'employees have')} no training records.` : 'Every employee has at least one training record.'}</p>
          ${barList(employeeBars(d.leastTrained), { empty: 'No employees yet.' })}</section>
      </div>
      <section class="card"><h2>Training records by category</h2><p class="muted small">Completed training records in employee profiles, including manual entries.</p>
        ${barList(d.byCat, { empty: 'No training records yet.' })}</section>
      <section class="card"><h2>Training participation by position</h2><p class="muted small">Attendance records, with employees who participated out of headcount.</p>
        ${barList(d.byPos.slice(0, 15).map(g => ({ label: g.label, value: g.value, sub: `· ${g.participants}/${g.headcount} staff` })))}</section>
      <section class="card"><div class="section-head"><div><h2>Training attendance trends by year</h2><p class="muted small">All years. Bars show marked attendance; the darker part is Present + Late.</p></div></div>
        ${d.byYear.length ? `<div class="col-chart" role="img" aria-label="Attendance by year">${d.byYear.map(([y, o]) => {
          const m = o.Present + o.Late + o.Absent + o.Excused; const a = o.Present + o.Late;
          return `<div class="col"><div class="col-val">${a}/${m}</div><div class="col-bar" style="height:${(m / maxYear) * 160}px"><div class="col-fill" style="height:${m ? (a / m) * 100 : 0}%"></div></div><div class="col-lbl">${y}</div><div class="col-sub">${plural(o.courses, 'course')} · ${pct(a, m)}%</div></div>`;
        }).join('')}</div>` : '<p class="muted small">No dated courses yet.</p>'}
      </section>`;
  }

  /** vm: { emps, empId, positions, pos } */
  function employeeFilters(vm) {
    return `
        <label class="pf-field pf-wide"><span>Employee</span><select data-filter="empId">${employeeOptions(vm.emps, vm.empId)}</select></label>
        <label class="pf-field pf-wide"><span>Position</span><select data-filter="pos">${optionList(vm.positions, vm.pos, 'All positions')}</select></label>`;
  }
  const employeeOptions = (emps, empId) =>
    optionList(emps.map(e => ({ value: e.id, label: e.position ? `${e.name} · ${e.position}` : e.name })), empId, 'All employees (summary table)');
  /** rows from Report.employeeSummaryRows; s: { sort, dir } */
  function employeeSummary(rows, pg, s) {
    const num = (k, l) => sortTh(k, l, s, 'num');
    return `<section class="card table-card"><h2>Employee professional development summary</h2><p class="muted small">Select an employee to see their full report: training history, certifications, conferences, development summary, and resume information.</p>
      ${rows.length ? `<div class="table-wrap"><table class="table table-cards"><thead><tr>${sortTh('name', 'Employee', s)}${num('trainings', 'Trainings')}${num('certifications', 'Certifications')}${num('conferences', 'Conferences')}${num('organizations', 'Organizations')}${num('projects', 'Projects')}${sortTh('latest', 'Most recent training', s)}</tr></thead>
      <tbody>${rows.map(({ e, s }) => `<tr class="row-click" data-pick="${esc(e.id)}"><td data-label="Employee"><div class="person">${avatar(e, 'sm')}<div><button type="button" class="link-btn strong" data-pick="${esc(e.id)}">${esc(e.name)}</button><div class="muted small">${esc(e.position)}</div></div></div></td>
        <td class="num" data-label="Trainings">${s.trainings}</td><td class="num" data-label="Certifications">${s.certifications}</td><td class="num" data-label="Conferences">${s.conferences}</td>
        <td class="num" data-label="Organizations">${s.organizations}</td><td class="num" data-label="Projects">${s.projects}</td>
        <td data-label="Most recent training">${s.latest ? `${esc(s.latest.title)}<div class="muted small">${esc(fmtDate(s.latest.date))}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>${pager(pg, 'employees')}` : emptyState('No employees to show', 'Choose another position, or add employees in the Employee Directory.', '', { icon: 'users' })}</section>`;
  }
  /**
   * Training report PDF: column widths (%) by number of columns. All tables share the same column edges
   * (30, 51, 65, 76, 87), so the columns line up down the page even though the tables differ.
   */
  const PDF_WIDTHS = { 2: [51, 49], 3: [30, 35, 35], 5: [30, 21, 25, 11, 13], 6: [30, 21, 14, 11, 11, 13], 7: [30, 11, 10, 14, 11, 11, 13] };
  const employeeDoc = html => `<button type="button" class="back-link link-btn" data-action="all-employees">${icon('back')} All employees</button><div class="report-doc">${html}</div>`;

  App.views.reports = { page, trainingFilters, training, employeeFilters, employeeOptions, employeeSummary, employeeDoc, PDF_WIDTHS };
})(window.App);
