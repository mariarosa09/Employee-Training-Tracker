/* View: Training Records (course directory) and the categories dialog. */
(function (App) {
  'use strict';
  const { COURSE_STATUSES } = App.core.constants;
  const { esc, plural, slug, fmtDate, timeRange } = App.core.utils;
  const { icon, badge, statusBadge, sampleTag, optionList, searchBox, emptyState, pageHeader, rowMenu, filterButton, filterPanel, pager, kpi, iconButton, sortTh, sideToggle, sideHidden } = App.views.components;

  /** vm: { s, total, upcoming, completed, totals:{attended,registered}, rate, cats, years } */
  function page(vm) {
    const s = vm.s;
    return pageHeader('Training Records', 'Manage training courses, registrations, and attendance. Attendance automatically updates each employee’s training history.',
      iconButton('categories', 'tag', 'Categories') + iconButton('print', 'print', 'Print') + iconButton('export', 'download', 'Export')) +
      `<div class="train-layout${sideHidden('training') ? ' side-hidden' : ''}">
      <div class="stat-grid stat-grid-4" id="trainStats">
        ${kpi('book', 'Training courses', vm.total)}
        ${kpi('calendar', 'Upcoming', vm.upcoming)}
        ${kpi('check', 'Completed', vm.completed)}
        ${kpi('chart', 'Overall attendance rate', vm.rate + '%', `<span class="muted small">${vm.totals.attended} of ${vm.totals.marked} marked records</span>`)}
      </div>
      <section class="card table-card">
        <div class="toolbar">
          ${searchBox('data-filter="q"', 'Search courses, providers, venues', s.q)}
          ${filterButton('courseFilters', vm.filtersOpen, vm.activeFilters)}
          ${sideToggle('training', 'trainStats trainCal trainSide')}
        </div>
        ${filterPanel('courseFilters', vm.filtersOpen, `
          <label class="pf-field"><span>Category</span><select data-filter="cat">${optionList(vm.cats, s.cat, 'All categories')}</select></label>
          <label class="pf-field"><span>Status</span><select data-filter="status">${optionList(COURSE_STATUSES, s.status, 'All statuses')}</select></label>
          <label class="pf-field pf-wide"><span>Year</span><select data-filter="year">${optionList(vm.years, s.year, 'All years')}</select></label>
          <label class="pf-field"><span>From</span><input type="date" data-filter="from" value="${esc(s.from)}"></label>
          <label class="pf-field"><span>To</span><input type="date" data-filter="to" value="${esc(s.to)}"></label>
          <div class="pf-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="clear">Clear filters</button></div>`)}
        <div data-region="rows"></div>
      </section>
      <section class="card train-cal" id="trainCal" data-region="calendar" aria-label="Training calendar"></section>
      <div class="train-side" id="trainSide">
        <section class="card" data-region="upcoming"></section>
        <section class="card" data-region="unmarked"></section>
      </div>
      </div>
      <button type="button" class="fab" data-action="add" aria-label="Add training course"><span class="fab-icon">${icon('plus')}</span><span class="fab-tip" aria-hidden="true">Add training course</span></button>`;
  }

  /* ---------- Calendar, today and upcoming, attendance not marked ---------- */
  const dayDate = iso => new Date(iso + 'T00:00:00');
  /** One course as a link: date, title, details, and something on the right. */
  const courseItem = (c, details, side) => `<li><a class="tr-item" href="#/course/${esc(c.id)}">
      <span class="tr-date">${c.date ? `<strong>${dayDate(c.date).getDate()}</strong><span>${esc(dayDate(c.date).toLocaleDateString(undefined, { month: 'short' }))}</span>` : '<span>No date</span>'}</span>
      <span class="tr-main"><strong>${esc(c.title)}</strong><span class="muted small">${esc(details.filter(Boolean).join(' · '))}</span></span>${side}</a></li>`;
  /** Course list that shows the first few entries until it is expanded. */
  function courseList(items, open, region) {
    const FEW = 3;
    return `<ul class="tr-list">${(open ? items : items.slice(0, FEW)).join('')}</ul>
      ${items.length > FEW ? `<button type="button" class="btn btn-ghost btn-sm" data-expand="${region}" aria-expanded="${open}">${open ? 'Show fewer' : `Show all ${items.length}`}</button>` : ''}`;
  }

  /** vm: { month: 'YYYY-MM', day: 'YYYY-MM-DD' or '', today, courses } (courses of that month). Days are coloured by training status. */
  function calendar(vm) {
    const first = dayDate(vm.month + '-01'), days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const title = first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const cells = Array(first.getDay()).fill('<td></td>');
    for (let d = 1; d <= days; d++) {
      const iso = `${vm.month}-${String(d).padStart(2, '0')}`, list = vm.courses.filter(c => c.date === iso);
      const cls = iso === vm.today ? ' today' : '';
      cells.push(`<td>${list.length
        ? `<button type="button" class="cal-day cal-${slug(list[0].status)}${cls}" data-day="${iso}" aria-pressed="${iso === vm.day}" aria-label="${esc(`${fmtDate(iso)}: ${list.map(c => `${c.title} (${c.status})`).join(', ')}`)}" title="${esc(list.map(c => c.title).join('\n'))}">${d}${list.length > 1 ? `<span class="cal-dots">${list.slice(0, 4).map(c => `<i class="cal-${slug(c.status)}"></i>`).join('')}</span>` : ''}</button>`
        : `<span class="cal-day${cls}">${d}</span>`}</td>`);
    }
    while (cells.length % 7) cells.push('<td></td>');
    const weeks = Array.from({ length: cells.length / 7 }, (_, i) => `<tr>${cells.slice(i * 7, i * 7 + 7).join('')}</tr>`).join('');
    const shown = vm.day ? vm.courses.filter(c => c.date === vm.day) : [];
    return `<div class="cal-head"><h2 aria-live="polite">${esc(title)}</h2>
        <button type="button" class="btn btn-ghost btn-sm" data-cal="today">Today</button>
        <button type="button" class="icon-btn" data-cal="prev" aria-label="Previous month">${icon('chevronLeft')}</button>
        <button type="button" class="icon-btn" data-cal="next" aria-label="Next month">${icon('chevronRight')}</button></div>
      <table class="cal-grid"><thead><tr>${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => `<th scope="col">${d}</th>`).join('')}</tr></thead><tbody>${weeks}</tbody></table>
      <ul class="cal-legend" aria-label="Colors by training status">${COURSE_STATUSES.map(s => `<li><i class="cal-${slug(s)}"></i>${esc(s)}</li>`).join('')}</ul>
      <div class="cal-list" aria-live="polite">${shown.length
        ? `<ul class="tr-list">${shown.map(c => courseItem(c, [timeRange(c), c.venue], statusBadge(c.status))).join('')}</ul>`
        : `<p class="muted small">${vm.courses.length ? 'Select a colored day to see its training courses.' : 'No training courses this month.'}</p>`}</div>`;
  }
  /** "Today", "Tomorrow", "In 5 days", or "Ongoing" for a course that started earlier. */
  function whenLabel(date, today) {
    if (!date) return 'Ongoing';
    const n = Math.round((dayDate(date) - dayDate(today)) / 864e5);
    return n < 0 ? 'Ongoing' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `In ${n} days`;
  }
  const upcoming = (list, today, open) => `<h2>Today and Upcoming</h2>${list.length
    ? courseList(list.map(c => courseItem(c, [timeRange(c), c.venue], badge(whenLabel(c.date, today), c.date <= today ? 'ongoing' : 'upcoming'))), open, 'upcoming')
    : '<p class="muted small">No training courses today or coming up.</p>'}`;
  /** list: [{ c, st }] from Course.awaitingAttendance */
  const unmarked = (list, open) => `<h2>Attendance Not Marked</h2>${list.length
    ? `<p class="muted small">Finished training courses that still need attendance. Select one to mark it.</p>` +
      courseList(list.map(({ c, st }) => courseItem(c, [fmtDate(c.date), c.venue], badge(`${st.unmarked} of ${st.registered} left`, 'late'))), open, 'unmarked')
    : '<p class="muted small">Attendance is marked for every finished training course.</p>'}`;

  /** rows: [{ c, st }] for the current page; pg from utils.paginate; s: { sort, dir } */
  function rows(list, total, pg, s) {
    if (!total) return emptyState('No training courses yet', 'Add a training course to start tracking attendance.', '', { icon: 'book' });
    if (!list.length) return emptyState('No matching training courses', 'Try a different search, category, status, or date range.');
    return `<div class="table-wrap"><table class="table table-cards course-table">
      <thead><tr>${sortTh('title', 'Training Course', s)}${sortTh('category', 'Category', s)}${sortTh('date', 'Date & Time', s)}${sortTh('venue', 'Venue', s)}${sortTh('status', 'Status', s)}${sortTh('registered', 'Registered', s, 'num')}${sortTh('attended', 'Attended', s, 'num')}${sortTh('rate', 'Attendance', s)}<th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${list.map(({ c, st }) => `<tr data-open="${esc(c.id)}" class="row-click">
          <td data-label="Training Course"><a class="plain-link" href="#/course/${esc(c.id)}">${esc(c.title)}</a> ${sampleTag(c.isSample)}${c.provider ? `<div class="muted small">${esc(c.provider)}</div>` : ''}<div class="muted small narrow-only">${esc([c.category, c.venue].filter(Boolean).join(' · '))}</div></td>
          <td data-label="Category">${esc(c.category)}</td>
          <td data-label="Date &amp; Time">${esc(fmtDate(c.date))}<div class="muted small">${esc(timeRange(c))}</div></td>
          <td data-label="Venue">${esc(c.venue)}</td>
          <td data-label="Status">${statusBadge(c.status)}</td>
          <td data-label="Registered" class="num">${st.registered}</td>
          <td data-label="Attended" class="num">${st.attended}</td>
          <td data-label="Attendance"><div class="mini-progress" title="${st.rate}% attended"><div style="width:${st.rate}%"></div></div><span class="small">${st.marked ? st.rate + '%' : '<span class="muted">Not taken</span>'}</span><div class="muted small narrow-only">${st.marked ? `${st.attended} of ${st.marked} marked` : `${st.registered} registered`}</div></td>
          <td class="col-actions">${rowMenu(c.id, c.title)}</td>
        </tr>`).join('')}</tbody></table></div>${pager(pg, 'courses')}`;
  }

  const categoriesBody = () => `<p class="muted">Categories are shared by training courses, training records, and conference records.</p>
    <div class="cat-add"><input type="text" data-newcat placeholder="New category name" aria-label="New category name"><button type="button" class="btn btn-primary" data-addcat>${icon('plus')}<span>Add</span></button></div>
    <ul class="cat-list" data-list></ul>`;
  /** items: [{ name, uses }] */
  const categoryItems = items => items.map((c, i) => `<li><span>${esc(c.name)}</span><span class="muted small">${plural(c.uses, 'use')}</span>
    <div class="row-actions"><button type="button" class="icon-btn" data-ren="${i}" title="Rename" aria-label="Rename ${esc(c.name)}">${icon('edit')}</button>
    <button type="button" class="icon-btn danger" data-rm="${i}" title="Delete" aria-label="Delete ${esc(c.name)}">${icon('trash')}</button></div></li>`).join('');

  App.views.training = { courseItem, page, calendar, upcoming, unmarked, rows, categoriesBody, categoryItems };
})(window.App);
