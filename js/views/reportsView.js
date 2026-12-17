/* View: Reports, training statistics and employee development reports. */
(function (App) {
  'use strict';
  const { esc, pct, plural, fmtDate } = App.core.utils;
  const { icon, avatar, optionList, emptyState, pageHeader, barList, pager } = App.views.components;

  function page(tab) {
    return pageHeader('Reports', 'Training statistics and employee professional development summaries.',
      `<button type="button" class="btn btn-ghost" data-action="print">${icon('print')}<span>Print</span></button>
       <button type="button" class="btn btn-secondary" data-action="export">${icon('download')}<span>Export</span>${icon('chevronDown', 'btn-chev')}</button>`) +
      `<div class="seg seg-tabs" role="tablist" aria-label="Report type">
        <button type="button" role="tab" id="tab-training" aria-controls="reportPanel" tabindex="${tab === 'training' ? 0 : -1}" data-rtab="training" class="${tab === 'training' ? 'on' : ''}" aria-selected="${tab === 'training'}">Training Reports</button>
        <button type="button" role="tab" id="tab-employee" aria-controls="reportPanel" tabindex="${tab === 'employee' ? 0 : -1}" data-rtab="employee" class="${tab === 'employee' ? 'on' : ''}" aria-selected="${tab === 'employee'}">Employee Reports</button>
      </div><div data-region="report" id="reportPanel" role="tabpanel" aria-labelledby="tab-${tab === 'training' ? 'training' : 'employee'}"></div>`;
  }

  /** d = Report.training(year) */
  function training(d, years, year) {
    const maxYear = Math.max(1, ...d.byYear.map(([, o]) => o.Present + o.Late + o.Absent + o.Excused));
    return `
      <div class="toolbar report-toolbar"><label class="inline-label">Year <select data-filter="year">${optionList(years, year, 'All years')}</select></label></div>
      <div class="stat-grid stat-grid-4">
        <div class="stat-card"><span class="stat-label">Training courses conducted</span><span class="stat-value">${d.conducted}</span><span class="muted small">of ${plural(d.courses.length, 'course')}</span></div>
        <div class="stat-card"><span class="stat-label">Employee attendance records</span><span class="stat-value">${d.marked}</span><span class="muted small">${d.totals.registered} registrations</span></div>
        <div class="stat-card"><span class="stat-label">Attended (Present + Late)</span><span class="stat-value">${d.attended}</span><span class="muted small">${d.totals.Absent} absent · ${d.totals.Excused} excused</span></div>
        <div class="stat-card"><span class="stat-label">Overall attendance rate</span><span class="stat-value">${d.rate}%</span><div class="mini-progress"><div style="width:${d.rate}%"></div></div></div>
      </div>
      <div class="grid-2">
        <section class="card"><h2>Most attended training courses</h2>
          ${barList(d.most.map(({ c, st }) => ({ label: c.title, value: st.attended, sub: `· ${st.rate}%` })), { empty: 'No attendance recorded yet.' })}</section>
        <section class="card"><h2>Training records by category</h2><p class="muted small">Completed training records in employee profiles, including manual entries.</p>
          ${barList(d.byCat, { empty: 'No training records yet.' })}</section>
      </div>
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
  function employeeToolbar(vm) {
    return `<div class="toolbar report-toolbar">
        <label class="inline-label grow">Employee <select data-filter="empId">${optionList(vm.emps.map(e => ({ value: e.id, label: e.position ? `${e.name} · ${e.position}` : e.name })), vm.empId, 'All employees (summary table)')}</select></label>
        ${vm.empId ? '' : `<label class="inline-label">Position <select data-filter="pos">${optionList(vm.positions, vm.pos, 'All positions')}</select></label>`}
      </div><div data-region="emp"></div>`;
  }
  /** rows from Report.employeeSummaryRows */
  function employeeSummary(rows, pg) {
    return `<section class="card"><h2>Employee professional development summary</h2><p class="muted small">Sorted by name. Select an employee to see their full report: training history, certifications, conferences, development summary, and resume information.</p>
      ${rows.length ? `<div class="table-wrap"><table class="table table-cards"><thead><tr><th>Employee</th><th class="num">Trainings</th><th class="num">Certifications</th><th class="num">Conferences</th><th class="num">Organizations</th><th class="num">Projects</th><th>Most recent training</th></tr></thead>
      <tbody>${rows.map(({ e, s }) => `<tr class="row-click" data-pick="${esc(e.id)}"><td data-label="Employee"><div class="person">${avatar(e, 'sm')}<div><button type="button" class="link-btn strong" data-pick="${esc(e.id)}">${esc(e.name)}</button><div class="muted small">${esc(e.position)}</div></div></div></td>
        <td class="num" data-label="Trainings">${s.trainings}</td><td class="num" data-label="Certifications">${s.certifications}</td><td class="num" data-label="Conferences">${s.conferences}</td>
        <td class="num" data-label="Organizations">${s.organizations}</td><td class="num" data-label="Projects">${s.projects}</td>
        <td data-label="Most recent training">${s.latest ? `${esc(s.latest.title)}<div class="muted small">${esc(fmtDate(s.latest.date))}</div>` : '<span class="muted">None yet</span>'}</td></tr>`).join('')}</tbody></table></div>${pager(pg, 'employees')}` : emptyState('No employees to show', 'Choose another position, or add employees in the Employee Directory.', '', { icon: 'users' })}</section>`;
  }
  const employeeDoc = html => `<div class="report-doc">${html}</div>`;

  App.views.reports = { page, training, employeeToolbar, employeeSummary, employeeDoc };
})(window.App);
