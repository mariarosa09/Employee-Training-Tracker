/* View: Reports, training statistics and employee development reports. */
(function (App) {
  'use strict';
  const { COURSE_STATUSES } = App.core.constants;
  const { esc, pct, plural, fmtDate } = App.core.utils;
  const { icon, avatar, optionList, emptyState, pageHeader, barList, pager, iconButton, filterButton, filterPanel, sortTh } = App.views.components;

  const C = () => App.views.charts;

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
  /** views: the choice shown in each card with a switch, { trend, courses, employees }. */
  function training(d, views) {
    const courseRows = list => list.map(({ c, st }) => ({ label: c.title, parts: st, total: st.registered, value: `${st.attended} of ${st.marked}`, sub: `attended · ${st.rate}%` }));
    const employeeRows = list => list.map(({ e, count }) => ({ label: e.name, value: count, picture: avatar(e, 'sm') }));
    // Both choices of a card use the same scale, so they can be compared.
    const courseMax = Math.max(1, ...d.most.concat(d.least).map(x => x.st.registered));
    const trainMax = Math.max(1, ...d.mostTrained.map(x => x.count));
    const month = (key, o) => new Date(key + '-01T00:00:00').toLocaleDateString(undefined, o);
    const months = d.months.map((m, i) => ({
      label: month(m.key, { month: 'short' }), sub: i === 0 || m.key.endsWith('-01') ? m.key.slice(0, 4) : '', value: m.attended,
      tip: `${month(m.key, { month: 'long', year: 'numeric' })}: ${m.courses ? `${m.attended} of ${m.marked} attended, ${plural(m.courses, 'course')}` : 'no attendance recorded'}`
    }));
    const unmarked = Math.max(0, d.totals.registered - d.marked);
    const periods = d.catPeriods.cols.slice(-5);
    const card = (title, note, body, choices = '') => `<section class="card"><div class="card-top"><h2>${title}</h2>${choices}</div><p class="muted small">${note}</p>${body}</section>`;
    /** Switch in a card's corner. options: [[value, label]], remembered in views[key]. */
    const choose = (key, label, options) => `<div class="seg seg-sm" role="group" aria-label="${label}">${options.map(([v, l]) => `<button type="button" data-view="${key}" data-value="${v}" class="${views[key] === v ? 'on' : ''}" aria-pressed="${views[key] === v}">${l}</button>`).join('')}</div>`;
    const most = views.courses === 'most', top = views.employees === 'most', monthly = views.trend === 'month';
    return `
      <div class="grid-2 grid-wide">
        ${card('Attendance Over Time', monthly ? 'Employees who attended (Present + Late), by the month of the training course.' : 'Marked attendance in all years, whichever year is chosen in the filters.', monthly
          ? C().line(months, 'Employees who attended', 'No attendance recorded yet.')
          : C().columns(d.byYear.filter(([, o]) => o.Present + o.Late + o.Absent + o.Excused).map(([y, o]) => ({ label: y, sub: `${plural(o.courses, 'course')} · ${pct(o.Present + o.Late, o.Present + o.Late + o.Absent + o.Excused)}% attended`, parts: o })), 'No attendance recorded yet.'),
          choose('trend', 'Show attendance by', [['month', 'Month'], ['year', 'Year']]))}
        ${card('Attendance Results', `${plural(d.marked, 'marked record')} in ${plural(d.courses.length, 'training course')}, ${d.conducted} conducted.${unmarked ? ` ${plural(unmarked, 'registration is', 'registrations are')} not marked yet.` : ''}${d.cancelled ? ` ${plural(d.cancelled, 'cancelled course is', 'cancelled courses are')} not counted.` : ''}`, C().donut(d.totals, d.rate + '%', 'attended'))}
      </div>
      <div class="grid-2">
        ${card(`${most ? 'Most' : 'Least'} Attended Courses`, most ? 'A longer bar means more registered employees.' : 'Only courses with attendance marked.', C().stacked(courseRows(most ? d.most : d.least), courseMax, 'No attendance recorded yet.'),
          choose('courses', 'Show courses with the', [['most', 'Most'], ['least', 'Least']]))}
        ${card(`Employees With the ${top ? 'Most' : 'Least'} Training`, top ? 'Training courses in employee profiles, including manual entries.' : d.untrained ? `${plural(d.untrained, 'employee has', 'employees have')} no training records.` : 'Every employee has at least one training record.',
          C().lollipop(employeeRows(top ? d.mostTrained : d.leastTrained), trainMax, top ? 'No training records yet.' : 'No employees yet.'),
          choose('employees', 'Show employees with the', [['most', 'Most'], ['least', 'Least']]))}
      </div>
      <div class="grid-2">
        ${card('Training Records by Category', `Training records in employee profiles. A stronger color means more records.${d.catPeriods.cols.length > periods.length ? ' The total includes earlier years.' : ''}`, C().heatmap('Category', periods, d.byCat.map(g => ({ label: g.label, total: g.value, cells: periods.map(p => d.catPeriods.cell(g.label, p)) })), 'No training records yet.'))}
        ${card('Training Participation by Position', 'Attendance records, with employees who participated out of headcount.', barList(d.byPos.slice(0, 15).map(g => ({ label: g.label, value: g.value, sub: `· ${g.participants}/${g.headcount} staff` }))))}
      </div>`;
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
    return `<section class="card table-card"><h2>Employee Professional Development Summary</h2><p class="muted small">Select an employee to see their full report: training history, certifications, conferences, development summary, and resume information.</p>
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
