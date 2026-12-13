/* View: Training Records (course directory) and the categories dialog. */
(function (App) {
  'use strict';
  const { COURSE_STATUSES } = App.core.constants;
  const { esc, plural, fmtDate, timeRange } = App.core.utils;
  const { icon, statusBadge, sampleTag, optionList, searchBox, emptyState, pageHeader, rowActionButtons } = App.views.components;

  /** vm: { s, total, upcoming, completed, totals:{attended,registered}, rate, cats, years } */
  function page(vm) {
    const s = vm.s;
    return pageHeader('Training Records', 'Manage training courses, registrations, and attendance. Attendance automatically updates each employee’s training history.',
      `<button type="button" class="btn btn-ghost" data-action="categories">${icon('tag')}<span>Categories</span></button>
       <button type="button" class="btn btn-secondary" data-action="export">${icon('download')}<span>Export Records</span></button>
       <button type="button" class="btn btn-primary" data-action="add">${icon('plus')}<span>Add Training Course</span></button>`) +
      `<div class="stat-grid stat-grid-4">
        <div class="stat-card"><span class="stat-label">Training courses</span><span class="stat-value">${vm.total}</span></div>
        <div class="stat-card"><span class="stat-label">Upcoming</span><span class="stat-value">${vm.upcoming}</span></div>
        <div class="stat-card"><span class="stat-label">Completed</span><span class="stat-value">${vm.completed}</span></div>
        <div class="stat-card"><span class="stat-label">Overall attendance rate</span><span class="stat-value">${vm.rate}%</span><span class="muted small">${vm.totals.attended} attended of ${vm.totals.registered} registrations</span></div>
      </div>
      <section class="card">
        <div class="toolbar toolbar-wrap">
          ${searchBox('data-filter="q"', 'Search courses, providers, venues', s.q)}
          <select data-filter="cat" aria-label="Filter by category">${optionList(vm.cats, s.cat, 'All categories')}</select>
          <select data-filter="status" aria-label="Filter by status">${optionList(COURSE_STATUSES, s.status, 'All statuses')}</select>
          <select data-filter="year" aria-label="Filter by year">${optionList(vm.years, s.year, 'All years')}</select>
          <label class="inline-label">From <input type="date" data-filter="from" value="${esc(s.from)}"></label>
          <label class="inline-label">To <input type="date" data-filter="to" value="${esc(s.to)}"></label>
          <select data-filter="sort" aria-label="Sort courses">${optionList([
            { value: 'date-desc', label: 'Sort: Date (newest)' }, { value: 'date-asc', label: 'Sort: Date (oldest)' },
            { value: 'title', label: 'Sort: Title (A–Z)' }, { value: 'rate', label: 'Sort: Attendance rate' }], s.sort)}</select>
          <button type="button" class="link-btn" data-action="clear">Clear filters</button>
        </div>
        <div data-region="rows"></div>
      </section>`;
  }

  /** rows: [{ c, st }] */
  function rows(list, total) {
    if (!total) return emptyState('No training courses yet', 'Add a training course to start tracking attendance.');
    if (!list.length) return emptyState('No matching training courses', 'Try a different search, category, status, or date range.');
    return `<p class="muted small result-count">${plural(list.length, 'course')}</p><div class="table-wrap"><table class="table table-cards course-table">
      <thead><tr><th>Training Course</th><th>Category</th><th>Date &amp; Time</th><th>Venue</th><th>Status</th><th class="num">Registered</th><th class="num">Attended</th><th>Attendance</th><th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${list.map(({ c, st }) => `<tr data-open="${esc(c.id)}" class="row-click">
          <td data-label="Training Course"><a class="strong-link" href="#/course/${esc(c.id)}">${esc(c.title)}</a> ${sampleTag(c.isSample)}<div class="muted small">${esc(c.provider) || 'No provider listed'}</div></td>
          <td data-label="Category">${esc(c.category)}</td>
          <td data-label="Date &amp; Time">${esc(fmtDate(c.date))}<div class="muted small">${esc(timeRange(c))}</div></td>
          <td data-label="Venue">${esc(c.venue) || '—'}</td>
          <td data-label="Status">${statusBadge(c.status)}</td>
          <td data-label="Registered" class="num">${st.registered}</td>
          <td data-label="Attended" class="num">${st.attended}</td>
          <td data-label="Attendance"><div class="mini-progress" title="${st.rate}% attended"><div style="width:${st.rate}%"></div></div><span class="small">${st.marked ? st.rate + '%' : '<span class="muted">Not taken</span>'}</span></td>
          <td class="col-actions"><div class="row-actions"><a class="icon-btn" href="#/course/${esc(c.id)}" title="View details &amp; attendance" aria-label="View ${esc(c.title)}">${icon('eye')}</a>${rowActionButtons(c.id, c.title)}</div></td>
        </tr>`).join('')}</tbody></table></div>`;
  }

  const categoriesBody = () => `<p class="muted">Categories are shared by training courses, training records, and conference records.</p>
    <div class="cat-add"><input type="text" data-newcat placeholder="New category name" aria-label="New category name"><button type="button" class="btn btn-primary" data-addcat>${icon('plus')}<span>Add</span></button></div>
    <ul class="cat-list" data-list></ul>`;
  /** items: [{ name, uses }] */
  const categoryItems = items => items.map((c, i) => `<li><span>${esc(c.name)}</span><span class="muted small">${plural(c.uses, 'use')}</span>
    <div class="row-actions"><button type="button" class="icon-btn" data-ren="${i}" title="Rename" aria-label="Rename ${esc(c.name)}">${icon('edit')}</button>
    <button type="button" class="icon-btn danger" data-rm="${i}" title="Delete" aria-label="Delete ${esc(c.name)}">${icon('trash')}</button></div></li>`).join('');

  App.views.training = { page, rows, categoriesBody, categoryItems };
})(window.App);
