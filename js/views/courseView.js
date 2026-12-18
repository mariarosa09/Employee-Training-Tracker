/* View: course detail page: attendance checklist, summary, save bar, registrants dialog. */
(function (App) {
  'use strict';
  const { ATT_STATUSES } = App.core.constants;
  const { esc, plural, pct, slug, fmtDate, timeRange } = App.core.utils;
  const { icon, avatar, statusBadge, sampleTag, optionList, searchBox, emptyState, backLink, pager, iconButton, filterButton, filterPanel, sortTh } = App.views.components;

  const notFound = () => backLink('#/training', 'Training Records') +
    emptyState('Training course not found', 'It may have been deleted.', '<a class="btn btn-primary" href="#/training">Back to Training Records</a>', { icon: 'book', level: 1 });

  /** vm: { c, af, positions, activeFilters } */
  function page({ c, af, positions, activeFilters }) {
    return `
      ${backLink('#/training', 'Training Records')}
      <section class="card course-head">
        <div class="course-head-main">
          <div class="course-badges"><span class="tag">${esc(c.category)}</span>${statusBadge(c.status)}${sampleTag(c.isSample)}</div>
          <h1>${esc(c.title)}</h1>
          <div class="course-meta">
            <span>${icon('calendar')}${esc(fmtDate(c.date))}</span>
            ${timeRange(c) ? `<span>${icon('clock')}${esc(timeRange(c))}</span>` : ''}
            ${c.venue ? `<span>${icon('pin')}${esc(c.venue)}</span>` : ''}
            ${c.provider ? `<span>${icon('building')}${esc(c.provider)}</span>` : ''}
          </div>
          ${c.description ? `<p class="course-desc pre">${esc(c.description)}</p>` : ''}
          ${c.notes ? `<p class="course-notes"><strong>Notes:</strong> ${esc(c.notes)}</p>` : ''}
        </div>
        <div class="profile-actions">
          ${iconButton('edit', 'edit', 'Edit course')}
          ${iconButton('export', 'download', 'Download attendance list')}
          ${iconButton('print', 'print', 'Print attendance list')}
          ${iconButton('history', 'history', 'Attendance history')}
          ${iconButton('delete', 'trash', 'Delete course', ' danger')}
        </div>
      </section>
      <section class="card" data-region="summary" aria-live="polite"></section>
      <section class="card table-card">
        <div class="section-head"><div><h2>Attendance Checklist</h2><p class="muted small">Mark each registered employee, then save. Present and Late count as attended and are added to the employee’s training records.</p></div>
          <button type="button" class="btn btn-secondary" data-action="registrants">${icon('users')}<span>Manage registrants (${c.registered.length})</span></button></div>
        <div class="toolbar">
          ${searchBox('data-filter="q"', 'Search name or position', af.q)}
          ${filterButton('checklistFilters', !!af.filtersOpen, activeFilters)}
        </div>
        ${filterPanel('checklistFilters', !!af.filtersOpen, `
          <label class="pf-field"><span>Position</span><select data-filter="pos">${optionList(positions, af.pos, 'All positions')}</select></label>
          <label class="pf-field"><span>Attendance status</span><select data-filter="status">${optionList([...ATT_STATUSES, { value: 'none', label: 'Not marked' }], af.status, 'All attendance statuses')}</select></label>
          <div class="pf-actions"><button type="button" class="btn btn-ghost btn-sm" data-action="clear">Clear filters</button></div>`)}
        <div class="bulk-bar" data-region="bulk"></div>
        <div data-region="rows"></div>
      </section>
      <div class="save-bar" data-region="savebar" hidden></div>`;
  }

  function summary(st, dirty) {
    const segs = [['Present', st.Present], ['Late', st.Late], ['Excused', st.Excused], ['Absent', st.Absent], ['Not marked', st.unmarked]];
    const R = 34, C = 2 * Math.PI * R;
    return `<div class="section-head"><div><h2>Attendance Summary</h2><p class="muted small">${dirty ? '<strong class="warn-text">Preview includes unsaved changes.</strong>' : 'Attendance rate counts Present and Late.'}</p></div></div>
      <div class="summary-layout">
        <div class="ring-wrap" role="img" aria-label="Attendance rate ${st.rate} percent">
          <svg viewBox="0 0 80 80" class="ring"><circle cx="40" cy="40" r="${R}" class="ring-bg"/>${st.rate > 0 ? `<circle cx="40" cy="40" r="${R}" class="ring-fg" stroke-dasharray="${(st.rate / 100) * C} ${C}" transform="rotate(-90 40 40)"/>` : ''}</svg>
          <div class="ring-label"><strong>${st.rate}%</strong><span>attended</span></div>
        </div>
        <div class="summary-main">
          <div class="mini-stats">
            <div><span class="ms-val">${st.registered}</span><span class="ms-lbl">Registered</span></div>
            <div><span class="ms-val">${st.Present}</span><span class="ms-lbl">Present</span></div>
            <div><span class="ms-val">${st.Absent}</span><span class="ms-lbl">Absent</span></div>
            <div><span class="ms-val">${st.Late}</span><span class="ms-lbl">Late</span></div>
            <div><span class="ms-val">${st.Excused}</span><span class="ms-lbl">Excused</span></div>
            <div><span class="ms-val">${st.unmarked}</span><span class="ms-lbl">Not marked</span></div>
          </div>
          <div class="stack-bar" aria-hidden="true">${st.registered ? segs.filter(x => x[1]).map(([k, v]) => `<div class="seg-${slug(k)}" style="width:${(v / st.registered) * 100}%" title="${k}: ${v}"></div>`).join('') : ''}</div>
          <div class="stack-legend">${segs.map(([k, v]) => `<span><i class="dot seg-${slug(k)}"></i>${k} ${v}${st.registered ? ` (${pct(v, st.registered)}%)` : ''}</span>`).join('')}</div>
        </div>
      </div>`;
  }

  function bulk(count, selectedCount, allSelected) {
    if (!count) return '';
    return `<label class="check-label"><input type="checkbox" data-selall ${allSelected ? 'checked' : ''}> Select all shown</label>
      <span class="muted small">${selectedCount} selected</span>
      <div class="bulk-actions">
        <span class="small">Mark selected:</span>
        ${ATT_STATUSES.map(s => `<button type="button" class="btn btn-sm btn-ghost st-btn-${slug(s)}" data-bulk="${s}" ${selectedCount ? '' : 'disabled'}>${s}</button>`).join('')}
        <button type="button" class="btn btn-sm btn-secondary" data-allpresent title="Marks every employee shown who is not yet marked">${icon('check')}<span>Mark unmarked shown as Present</span></button>
      </div>`;
  }

  /** rows: [{ e, cur, changed, selected }]; s: { sort, dir } */
  function rows(list, registeredCount, pg, s) {
    if (!registeredCount) return emptyState('No registered employees', 'Register employees for this course to take attendance.', '<button type="button" class="btn btn-primary" data-action="registrants">Manage registrants</button>', { icon: 'users' });
    if (!list.length) return emptyState('No matching employees', 'Try a different search or filter.');
    return `<div class="table-wrap"><table class="table att-table">
      <thead><tr><th class="col-check"><span class="sr-only">Select</span></th>${sortTh('name', 'Employee', s)}${sortTh('position', 'Position', s)}${sortTh('status', 'Attendance Status', s)}</tr></thead>
      <tbody>${list.map(({ e, cur, changed, selected }) => `<tr class="${changed ? 'changed' : ''}">
          <td class="col-check"><label class="check-hit"><input type="checkbox" data-sel="${esc(e.id)}" ${selected ? 'checked' : ''} aria-label="Select ${esc(e.name)}"></label></td>
          <td data-label="Employee"><div class="person">${avatar(e, 'sm')}<div><a class="strong-link" href="#/employee/${esc(e.id)}/training">${esc(e.name)}</a><span class="changed-tag${changed ? '' : ' is-off'}">Unsaved</span></div></div></td>
          <td data-label="Position">${esc(e.position)}</td>
          <td data-label="Attendance"><div class="att-seg" role="radiogroup" aria-label="Attendance for ${esc(e.name)}">
            ${ATT_STATUSES.map((s, i) => `<button type="button" role="radio" aria-checked="${cur === s}" tabindex="${cur === s || (!cur && !i) ? 0 : -1}" class="att-btn att-${slug(s)}${cur === s ? ' on' : ''}" data-mark="${s}" data-emp="${esc(e.id)}">${s}</button>`).join('')}
          </div></td></tr>`).join('')}</tbody></table></div>${pager(pg, 'employees')}`;
  }

  function saveBar(n) {
    return n ? `<span><strong>${plural(n, 'unsaved change')}</strong> to attendance</span>
      <div class="save-actions"><button type="button" class="btn btn-ghost" data-discard>Discard</button>
      <button type="button" class="btn btn-primary" data-save>${icon('check')}<span>Save Attendance</span></button></div>` : '';
  }

  function saveConfirm(c, n, impact) {
    return `<p>Save ${plural(n, 'change')} for <strong>${esc(c.title)}</strong>: ${impact.tally.join(', ')}.</p>
      <ul class="confirm-list">${impact.toAttended ? `<li>${plural(impact.toAttended, 'employee')} will get this course added to their training records.</li>` : ''}
      ${impact.fromAttended ? `<li>${plural(impact.fromAttended, 'employee')} will have this course removed from their completed training records.</li>` : ''}
      <li>Absent and Excused employees are not recorded as having completed the training.</li></ul>`;
  }

  /* ---------- Registrants dialog ---------- */
  const registrantsBody = (c, positions) => `<p class="muted">Choose the employees registered for <strong>${esc(c.title)}</strong>. Only registered employees appear on the attendance list.</p>
    <div class="toolbar">${searchBox('data-q', 'Search employees by name or position')}<select data-pos aria-label="Filter by position">${optionList(positions, '', 'All positions')}</select></div>
    <div class="reg-box">
      <div class="reg-head">
        <label class="reg-all"><input type="checkbox" data-toggleall><span class="reg-col-name">Name</span></label>
        <span class="reg-col-pos">Position</span>
        <span class="reg-count" data-count aria-live="polite"></span>
      </div>
      <div class="reg-list" data-list></div>
    </div>`;
  /** Header checkbox state for the shown employees: none, some (mixed) or all selected. */
  function registrantHead(box, shownCount, shownSelected) {
    const cb = box.querySelector('[data-toggleall]');
    const all = shownCount > 0 && shownSelected === shownCount;
    cb.checked = all;
    cb.indeterminate = shownSelected > 0 && !all;
    cb.disabled = !shownCount;
    const action = all ? 'Clear all shown' : 'Select all shown';
    cb.setAttribute('aria-label', `${action} (${shownCount})`);
    cb.closest('.reg-all').title = action;
    box.querySelector('.reg-head').classList.toggle('has-sel', shownSelected > 0);
  }
  const registrantItems = (emps, sel) => emps.map(e => `<label class="reg-item${sel.has(e.id) ? ' on' : ''}"><input type="checkbox" value="${esc(e.id)}" ${sel.has(e.id) ? 'checked' : ''} aria-label="${esc(e.name)}">
    <span class="reg-person">${avatar(e, 'sm')}<strong>${esc(e.name)}</strong></span><span class="reg-pos muted small">${esc(e.position) || 'No position set'}</span></label>`).join('') ||
    '<p class="muted small reg-empty">No employees match.</p>';

  App.views.course = { notFound, page, summary, bulk, rows, saveBar, saveConfirm, registrantsBody, registrantItems, registrantHead };
})(window.App);
