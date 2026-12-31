/* View: Attendance History. */
(function (App) {
  'use strict';
  const { ATT_STATUSES } = App.core.constants;
  const { esc, pct, slug, fmtDate, uniqSorted } = App.core.utils;
  const { icon, avatar, statusBadge, optionList, searchBox, emptyState, pageHeader, filterButton, filterPanel, pager, iconButton, sortTh, sideToggle, sideHidden } = App.views.components;

  const DATE_MODES = [{ value: 'date', label: 'Full date' }, { value: 'month', label: 'Month and year only' }, { value: 'year', label: 'Year only' }];
  /** The control for the chosen kind of date. dates: ISO dates that have records; months and years are listed from them, newest first. */
  function periodField(s, dates) {
    if (!s.dateBy) return '';
    if (s.dateBy === 'date') return `<label class="pf-field"><span>Date</span><input type="date" data-period value="${esc(s.period)}"></label>`;
    const month = s.dateBy === 'month';
    const list = uniqSorted(dates.map(d => d.slice(0, month ? 7 : 4))).reverse().map(v => ({ value: v, label: fmtDate(v) }));
    return `<label class="pf-field"><span>${month ? 'Month and year' : 'Year'}</span><select data-period>${optionList(list, s.period, month ? 'All months' : 'All years')}</select></label>`;
  }

  /** vm: { s, courses, cats, dates, positions } */
  function page(vm) {
    const s = vm.s;
    return pageHeader('Attendance History', '',
      iconButton('print', 'print', 'Print') + iconButton('export', 'download', 'Export')) +
      `<div class="hist-layout${sideHidden('history') ? ' side-hidden' : ''}"><div class="att-stats" id="histStats" data-region="summary" role="group" aria-label="Filter by attendance status"></div>
      <section class="card table-card">
        <div class="toolbar">
          ${searchBox('data-f="q"', 'Search employee name', s.q)}
          ${filterButton('historyFilters', vm.filtersOpen, vm.activeFilters)}
          ${sideToggle('history', 'histStats')}
        </div>
        ${filterPanel('historyFilters', vm.filtersOpen, `
          <label class="pf-field pf-wide"><span>Training course</span><select data-f="courseId">${optionList(vm.courses, s.courseId, 'All training courses')}</select></label>
          <label class="pf-field"><span>Attendance status</span><select data-f="status">${optionList(ATT_STATUSES, s.status, 'All attendance statuses')}</select></label>
          <label class="pf-field"><span>Category</span><select data-f="cat">${optionList(vm.cats, s.cat, 'All categories')}</select></label>
          <label class="pf-field pf-wide"><span>Position</span><select data-f="pos">${optionList(vm.positions, s.pos, 'All positions')}</select></label>
          <label class="pf-field"><span>Filter by date</span><select data-dateby>${optionList(DATE_MODES, s.dateBy, 'Any date')}</select></label>
          <div data-region="period">${periodField(s, vm.dates)}</div>
          <div class="pf-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="reset">Reset filters</button></div>`)}
        <div class="focus-chips" data-region="focus"></div>
        <div data-region="rows"></div>
      </section></div>`;
  }

  /** What the table is narrowed to, each with a button to undo it. */
  function focusChips(emp, course, s) {
    const chip = (key, ic, label, value, all) => (value ? `<span class="focus-chip">${icon(ic)}${label}: <strong>${esc(value)}</strong><button type="button" class="icon-btn" data-unfocus="${key}" aria-label="Show all ${all}">${icon('x')}</button></span>` : '');
    return (emp ? `<span class="focus-chip">${avatar(emp, 'xs')}Employee: <strong>${esc(emp.name)}</strong> <a href="#/employee/${esc(emp.id)}/training" class="small">Open profile</a><button type="button" class="icon-btn" data-unfocus="empId" aria-label="Show all employees">${icon('x')}</button></span>` : '') +
      (course ? `<span class="focus-chip">${icon('book')}Course: <strong>${esc(course.title)}</strong> <a href="#/course/${esc(course.id)}" class="small">Open course</a><button type="button" class="icon-btn" data-unfocus="courseId" aria-label="Show all courses">${icon('x')}</button></span>` : '') +
      chip('pos', 'briefcase', 'Position', s.pos, 'positions') + chip('cat', 'tag', 'Category', s.cat, 'categories');
  }

  const STATUS_ICONS = { Present: 'check', Absent: 'x', Late: 'clock', Excused: 'file' };
  /** Clickable status cards (like the course attendance summary). counts: [[status, n]] of all `total` records; the rate uses the `counted` ones. status: active filter. */
  function stats(counts, total, counted, attended, status) {
    const rate = pct(attended, counted);
    const card = (st, n) => `<button type="button" class="att-stat ms-${slug(st)}${status === st ? ' on' : ''}" data-status="${esc(st)}" aria-pressed="${status === st}" title="${status === st ? 'Show all statuses' : 'Show only ' + esc(st)}">
        <span class="kpi-ico">${icon(STATUS_ICONS[st])}</span><span class="as-lbl">${esc(st)}</span><span class="as-val">${n}</span><span class="as-sub">${pct(n, total)}% of records</span></button>`;
    return counts.map(([st, n]) => card(st, n)).join('') +
      `<button type="button" class="att-stat as-rate${status ? '' : ' on'}" data-status="" aria-pressed="${!status}" title="Show all statuses">
        <span class="kpi-ico">${icon('chart')}</span><span class="as-lbl">Attendance rate</span><span class="as-val">${rate}%</span>
        <span class="as-bar" aria-hidden="true"><i style="width:${rate}%"></i></span><span class="as-sub">${attended} of ${counted} marked records${counted < total ? ', without cancelled courses' : ''}</span></button>`;
  }

  function rows(list, matched, total, s, pg) {
    if (!total) return emptyState('No attendance recorded yet', 'Open a training course in Training Records to check attendance.', '', { icon: 'history' });
    if (!matched) return emptyState('No matching attendance records', 'Try different filters or reset them.');
    const th = (k, l) => sortTh(k, l, s);
    // A position or category cell filters the table by its value; a second click shows everything again.
    const cell = (k, v, all) => (v ? `<button type="button" class="link-btn plain-link" data-cell="${k}" data-value="${esc(v)}" title="${s[k] === v ? `Show all ${all}` : `Show only ${esc(v)}`}">${esc(v)}</button>` : '');
    return `<div class="table-wrap"><table class="table table-cards hist-table">
      <thead><tr>${th('name', 'Employee Name')}${th('position', 'Position')}${th('course', 'Training Course')}${th('date', 'Date')}${th('category', 'Category')}${th('status', 'Attendance Status')}</tr></thead>
      <tbody>${list.map(r => `<tr>
        <td data-label="Employee"><div class="person">${avatar(r.emp, 'sm')}<div><button type="button" class="link-btn strong" data-femp="${esc(r.emp.id)}" title="Show this employee’s attendance history">${esc(r.emp.name)}</button><div class="small narrow-only">${cell('pos', r.emp.position, 'positions')}</div></div></div></td>
        <td data-label="Position">${cell('pos', r.emp.position, 'positions')}</td>
        <td data-label="Training Course"><button type="button" class="link-btn plain-link" data-fcourse="${esc(r.course.id)}" title="Show attendance history of this course">${esc(r.course.title)}</button><div class="small narrow-only">${cell('cat', r.course.category, 'categories')}</div></td>
        <td data-label="Date">${esc(fmtDate(r.course.date))}</td>
        <td data-label="Category">${cell('cat', r.course.category, 'categories')}</td>
        <td data-label="Attendance">${statusBadge(r.status)}</td></tr>`).join('')}</tbody></table></div>${pager(pg, 'records')}`;
  }

  App.views.history = { page, periodField, focusChips, stats, rows };
})(window.App);
