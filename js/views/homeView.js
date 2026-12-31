/* View: layout navigation and the Home tab (employee directory). */
(function (App) {
  'use strict';
  const { esc, plural, colorFor, initials, splitSort } = App.core.utils;
  const { icon, avatar, optionList, searchBox, emptyState, pageHeader, sampleTag, rowMenu, rowActionButtons, pager, sortButton, sortTh } = App.views.components;

  const NAV = [['home', 'Home', 'users', 'Home'], ['training', 'Training Records', 'book', 'Training'], ['history', 'Attendance History', 'history', 'Attendance'], ['reports', 'Reports', 'chart', 'Reports']];
  const nav = short => NAV.map(([k, l, i, s]) => `<a href="#/${k}" data-nav="${k}" data-label="${l}">${icon(i)}<span class="side-label">${short ? s : l}</span></a>`).join('');

  /** Sort choices: [value for Employee.directory, label, icon]. */
  const SORTS = [['name-asc', 'Name (A–Z)', 'user'], ['name-desc', 'Name (Z–A)', 'user'], ['position-asc', 'Position (A–Z)', 'briefcase'],
    ['trainings-desc', 'Most trainings', 'book'], ['certifications-desc', 'Most certifications', 'award'], ['hired-desc', 'Newest hires', 'calendar'], ['hired-asc', 'Oldest hires', 'history']];
  /** The other directions, reached from the table headers. */
  const REVERSED = { 'position-desc': 'Position (Z–A)', 'trainings-asc': 'Fewest trainings', 'certifications-asc': 'Fewest certifications' };

  /**
   * Page shell. vm: { total, positionCount, sampleCount, positions, q, pos, viewMode }
   */
  function page(vm) {
    return pageHeader('Employee Directory',
      `${plural(vm.total, 'employee')} · ${plural(vm.positionCount, 'position')}`) +
      `<button type="button" class="fab" data-action="add" aria-label="Add employee"><span class="fab-icon">${icon('plus')}</span><span class="fab-tip" aria-hidden="true">Add employee</span></button>` +
      `<div class="toolbar">
          ${searchBox('data-filter="q"', 'Search by name or position', vm.q)}
          <select data-filter="pos" aria-label="Filter by position">${optionList(vm.positions.map(p => ({ value: p.name, label: `${p.name} (${p.count})` })), vm.pos, 'All positions')}</select>
          ${sortButton('employees')}
          <div class="seg" role="group" aria-label="Layout">
            <button type="button" data-viewmode="cards" class="${vm.viewMode === 'cards' ? 'on' : ''}" aria-pressed="${vm.viewMode === 'cards'}" title="Card view">${icon('grid')}<span class="sr-only">Cards</span></button>
            <button type="button" data-viewmode="table" class="${vm.viewMode === 'table' ? 'on' : ''}" aria-pressed="${vm.viewMode === 'table'}" title="Table view">${icon('list')}<span class="sr-only">Table</span></button>
          </div>
        </div>
      <div class="result-line" data-region="resultLine" aria-live="polite"></div>
      <div data-region="results"></div>`;
  }

  function resultLine(shown, total, filtered, sort) {
    const by = REVERSED[sort] || (SORTS.find(o => o[0] === sort) || SORTS[0])[1];
    return `Showing <strong>${shown}</strong> of ${total} employees, sorted by <strong>${esc(by)}</strong>${filtered ? ' <button type="button" class="link-btn" data-action="clear">Clear search and filter</button>' : ''}`;
  }

  /**
   * The name is the link; its hit area covers the card.
   * Profile card (layout based on the supplied sample: full-bleed photo, name with
   * verified mark, short bio, stats, and a pill button).
   * item: { emp, summary } where summary = Employee.devSummary(emp)
   */
  function profileCard({ emp, summary }, i = 0) {
    const bio = emp.resume.summary;
    const src = App.core.utils.photoSrc(emp.photo);
    const media = src
      ? `<img class="pcard-photo" src="${esc(src)}" alt="" loading="lazy">`
      : `<div class="pcard-initials" style="--pc:${colorFor(emp.id)}" aria-hidden="true">${esc(initials(emp.name))}</div>`;
    return `<article class="pcard" style="--i:${Math.min(i, 14)}">
      <div class="pcard-media">${media}</div>
      <div class="pcard-top">
        <span>${sampleTag(emp.isSample)}</span>
        <div class="pcard-actions">${rowActionButtons(emp.id, emp.name)}</div>
      </div>
      <div class="pcard-body">
        <h2 class="pcard-name"><a class="pcard-name-text" href="#/employee/${esc(emp.id)}">${esc(emp.name)}</a></h2>
        <p class="pcard-pos">${icon('briefcase')}<span>${esc(emp.position) || 'No position set'}</span></p>
        <p class="pcard-bio">${bio ? esc(bio) : '<span class="pcard-bio-empty">No professional summary yet.</span>'}</p>
        <div class="pcard-stats">
          <span class="pcard-stat" title="${plural(summary.trainings, 'training record')}">${icon('book')}<span>${summary.trainings}</span><span class="pcard-stat-label">trainings</span></span>
          <span class="pcard-stat" title="${plural(summary.certifications, 'certification')}">${icon('award')}<span>${summary.certifications}</span><span class="pcard-stat-label">certifications</span></span>
        </div>
      </div>
    </article>`;
  }

  function table(items, sort) {
    const s = splitSort(sort);
    return `<div class="card table-card"><div class="table-wrap"><table class="table table-cards">
      <thead><tr>${sortTh('name', 'Employee', s)}${sortTh('position', 'Position', s)}${sortTh('trainings', 'Trainings', s, 'num')}${sortTh('certifications', 'Certifications', s, 'num')}<th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items.map(({ emp, summary }) => `<tr data-open="${esc(emp.id)}" class="row-click">
        <td data-label="Employee"><div class="person">${avatar(emp, 'sm')}<div><a href="#/employee/${esc(emp.id)}" class="strong-link">${esc(emp.name)}</a> ${sampleTag(emp.isSample)}</div></div></td>
        <td data-label="Position">${esc(emp.position)}</td>
        <td data-label="Trainings" class="num">${summary.trainings}</td>
        <td data-label="Certifications" class="num">${summary.certifications}</td>
        <td class="col-actions">${rowMenu(emp.id, emp.name)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  /** vm: { items, total, matched, viewMode, pg, sort } (pg: pagination for cards and table) */
  function results(vm) {
    if (!vm.total) return emptyState('No employees yet', 'Add your first employee to start building the directory.', `<button type="button" class="btn btn-primary" data-action="add">${icon('plus')} Add Employee</button>`, { icon: 'users' });
    if (!vm.matched) return emptyState('No matching employees', 'Try a different name or position, or clear the filter.');
    const body = vm.viewMode === 'table' ? table(vm.items, vm.sort) : `<div class="emp-grid">${vm.items.map((it, i) => profileCard(it, i)).join('')}</div>`;
    return body + pager(vm.pg, 'employees');
  }

  App.views.layout = { nav };
  App.views.home = { SORTS, page, resultLine, results, profileCard };
})(window.App);
