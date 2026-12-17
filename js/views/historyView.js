/* View: Attendance History. */
(function (App) {
  'use strict';
  const { ATT_STATUSES } = App.core.constants;
  const { esc, pct, slug, fmtDate } = App.core.utils;
  const { icon, avatar, badge, statusBadge, optionList, searchBox, emptyState, pageHeader, filterButton, filterPanel, pager } = App.views.components;

  /** vm: { s, cats, years, positions } */
  function page(vm) {
    const s = vm.s;
    return pageHeader('Attendance History', '',
      `<button type="button" class="btn btn-ghost" data-action="print">${icon('print')}<span>Print</span></button>
       <button type="button" class="btn btn-secondary" data-action="export">${icon('download')}<span>Export</span>${icon('chevronDown', 'btn-chev')}</button>`) +
      `<div class="att-stats" data-region="summary" role="group" aria-label="Filter by attendance status"></div>
      <section class="card table-card">
        <div class="toolbar">
          ${searchBox('data-f="q"', 'Search employee name', s.q)}
          ${filterButton('historyFilters', vm.filtersOpen, vm.activeFilters)}
        </div>
        ${filterPanel('historyFilters', vm.filtersOpen, `
          <label class="pf-field pf-wide"><span>Training course</span>${searchBox('data-f="courseQ"', 'Search training course', s.courseQ)}</label>
          <label class="pf-field"><span>Attendance status</span><select data-f="status">${optionList(ATT_STATUSES, s.status, 'All attendance statuses')}</select></label>
          <label class="pf-field"><span>Category</span><select data-f="cat">${optionList(vm.cats, s.cat, 'All categories')}</select></label>
          <label class="pf-field"><span>Year</span><select data-f="year">${optionList(vm.years, s.year, 'All years')}</select></label>
          <label class="pf-field"><span>Position</span><select data-f="pos">${optionList(vm.positions, s.pos, 'All positions')}</select></label>
          <div class="pf-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="reset">Reset filters</button></div>`)}
        <div class="focus-chips" data-region="focus"></div>
        <div data-region="rows"></div>
      </section>`;
  }

  function focusChips(emp, course) {
    return (emp ? `<span class="focus-chip">${avatar(emp, 'xs')}Employee: <strong>${esc(emp.name)}</strong> <a href="#/employee/${esc(emp.id)}/training" class="small">Open profile</a><button type="button" class="icon-btn" data-unfocus="emp" aria-label="Show all employees">${icon('x')}</button></span>` : '') +
      (course ? `<span class="focus-chip">${icon('book')}Course: <strong>${esc(course.title)}</strong> <a href="#/course/${esc(course.id)}" class="small">Open course</a><button type="button" class="icon-btn" data-unfocus="course" aria-label="Show all courses">${icon('x')}</button></span>` : '');
  }

  const STATUS_ICONS = { Present: 'check', Absent: 'x', Late: 'clock', Excused: 'file' };
  /** Clickable status cards (like the course attendance summary). counts: [[status, n]], status: active filter. */
  function stats(counts, total, attended, status) {
    const rate = pct(attended, total);
    const card = (st, n) => `<button type="button" class="att-stat ms-${slug(st)}${status === st ? ' on' : ''}" data-status="${esc(st)}" aria-pressed="${status === st}" title="${status === st ? 'Show all statuses' : 'Show only ' + esc(st)}">
        <span class="kpi-ico">${icon(STATUS_ICONS[st])}</span><span class="as-lbl">${esc(st)}</span><span class="as-val">${n}</span><span class="as-sub">${pct(n, total)}% of records</span></button>`;
    return counts.map(([st, n]) => card(st, n)).join('') +
      `<button type="button" class="att-stat as-rate${status ? '' : ' on'}" data-status="" aria-pressed="${!status}" title="Show all statuses">
        <span class="kpi-ico">${icon('chart')}</span><span class="as-lbl">Attendance rate</span><span class="as-val">${rate}%</span>
        <span class="as-bar" aria-hidden="true"><i style="width:${rate}%"></i></span><span class="as-sub">${attended} of ${total} attended</span></button>`;
  }

  function rows(list, matched, total, s, pg) {
    if (!total) return emptyState('No attendance recorded yet', 'Open a training course in Training Records to check attendance.', '', { icon: 'history' });
    if (!matched) return emptyState('No matching attendance records', 'Try different filters or reset them.');
    const th = (k, l) => `<th aria-sort="${s.sort === k ? (s.dir === 'asc' ? 'ascending' : 'descending') : 'none'}"><button type="button" class="th-sort${s.sort === k ? ' on' : ''}" data-sort="${k}">${l}<span class="sort-ind" aria-hidden="true">${s.sort === k ? (s.dir === 'asc' ? '▲' : '▼') : '↕'}</span></button></th>`;
    return `<div class="table-wrap"><table class="table table-cards">
      <thead><tr>${th('name', 'Employee Name')}${th('position', 'Position')}${th('course', 'Training Course')}${th('date', 'Date')}${th('category', 'Category')}${th('status', 'Attendance Status')}</tr></thead>
      <tbody>${list.map(r => `<tr>
        <td data-label="Employee"><div class="person">${avatar(r.emp, 'sm')}<button type="button" class="link-btn strong" data-femp="${esc(r.emp.id)}" title="Show this employee’s attendance history">${esc(r.emp.name)}</button></div></td>
        <td data-label="Position">${esc(r.emp.position)}</td>
        <td data-label="Training Course"><button type="button" class="link-btn plain-link" data-fcourse="${esc(r.course.id)}" title="Show attendance history of this course">${esc(r.course.title)}</button></td>
        <td data-label="Date">${esc(fmtDate(r.course.date))}</td>
        <td data-label="Category">${esc(r.course.category)}</td>
        <td data-label="Attendance">${statusBadge(r.status)}</td></tr>`).join('')}</tbody></table></div>${pager(pg, 'records')}`;
  }

  App.views.history = { page, focusChips, stats, rows };
})(window.App);
