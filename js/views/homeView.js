/* View: layout navigation and the Home tab (employee directory). */
(function (App) {
  'use strict';
  const { esc, plural, colorFor, initials } = App.core.utils;
  const { icon, avatar, optionList, searchBox, emptyState, pageHeader, sampleTag, rowActions, rowActionButtons, moreButton } = App.views.components;

  const NAV = [['home', 'Home', 'users', 'Home'], ['training', 'Training Records', 'book', 'Training'], ['history', 'Attendance History', 'history', 'Attendance'], ['reports', 'Reports', 'chart', 'Reports']];
  const nav = short => NAV.map(([k, l, i, s]) => `<a href="#/${k}" data-nav="${k}">${icon(i)}<span>${short ? s : l}</span></a>`).join('');

  /**
   * Page shell. vm: { total, positionCount, sampleCount, positions, q, pos, viewMode }
   */
  function page(vm) {
    return pageHeader('Employee Directory',
      `${plural(vm.total, 'employee')} · ${plural(vm.positionCount, 'position')}${vm.sampleCount ? ` · ${sampleTag(true)} ${vm.sampleCount} fictional sample records` : ''}`,
      `<button type="button" class="btn btn-primary" data-action="add">${icon('plus')}<span>Add Employee</span></button>`) +
      `<section class="card toolbar-card">
        <div class="toolbar">
          ${searchBox('data-filter="q"', 'Search by name or position', vm.q)}
          <select data-filter="pos" aria-label="Filter by position">${optionList(vm.positions.map(p => ({ value: p.name, label: `${p.name} (${p.count})` })), vm.pos, 'All positions')}</select>
          <div class="seg" role="group" aria-label="Layout">
            <button type="button" data-viewmode="cards" class="${vm.viewMode === 'cards' ? 'on' : ''}" aria-pressed="${vm.viewMode === 'cards'}" title="Card view">${icon('grid')}<span class="sr-only">Cards</span></button>
            <button type="button" data-viewmode="table" class="${vm.viewMode === 'table' ? 'on' : ''}" aria-pressed="${vm.viewMode === 'table'}" title="Table view">${icon('list')}<span class="sr-only">Table</span></button>
          </div>
        </div>
        <p class="muted small sort-note">${icon('list')} Sorted alphabetically by name</p>
      </section>
      <div class="result-line" data-region="resultLine" aria-live="polite"></div>
      <div data-region="results"></div>`;
  }

  function resultLine(shown, total, filtered) {
    return `Showing <strong>${shown}</strong> of ${total} employees${filtered ? ' <button type="button" class="link-btn" data-action="clear">Clear search and filter</button>' : ''}`;
  }

  /**
   * Profile card (layout based on the supplied sample: full-bleed photo, name with
   * verified mark, short bio, stats, and a pill button).
   * item: { emp, summary } where summary = Employee.devSummary(emp)
   */
  function profileCard({ emp, summary }) {
    const certified = summary.certifications > 0;
    const bio = emp.resume.summary;
    const media = emp.photo
      ? `<img class="pcard-photo" src="${esc(emp.photo)}" alt="" loading="lazy">`
      : `<div class="pcard-initials" style="--pc:${colorFor(emp.id)}" aria-hidden="true">${esc(initials(emp.name))}</div>`;
    return `<article class="pcard" data-open="${esc(emp.id)}" tabindex="0" aria-label="${esc(emp.name)}${emp.position ? ', ' + esc(emp.position) : ''}. Open profile.">
      <div class="pcard-media">${media}</div>
      <div class="pcard-top">
        <span>${sampleTag(emp.isSample)}</span>
        <div class="pcard-actions">${rowActionButtons(emp.id, emp.name)}</div>
      </div>
      <div class="pcard-body">
        <h3 class="pcard-name"><span class="pcard-name-text">${esc(emp.name)}</span>${certified ? `<span class="pcard-verified" title="Certified: ${plural(summary.certifications, 'certification')}" role="img" aria-label="Certified">${icon('check')}</span>` : ''}</h3>
        <p class="pcard-pos">${icon('briefcase')}<span>${esc(emp.position) || 'No position set'}</span></p>
        <p class="pcard-bio">${bio ? esc(bio) : '<span class="pcard-bio-empty">No professional summary yet.</span>'}</p>
        <div class="pcard-foot">
          <div class="pcard-stats">
            <span class="pcard-stat" title="${plural(summary.trainings, 'training record')}">${icon('book')}<span>${summary.trainings}</span><span class="sr-only"> training records</span></span>
            <span class="pcard-stat" title="${plural(summary.certifications, 'certification')}">${icon('award')}<span>${summary.certifications}</span><span class="sr-only"> certifications</span></span>
          </div>
          <button type="button" class="pcard-btn" data-open="${esc(emp.id)}">View profile ${icon('arrow')}</button>
        </div>
      </div>
    </article>`;
  }

  function table(items) {
    return `<div class="card flush"><div class="table-wrap"><table class="table table-cards">
      <thead><tr><th>Employee</th><th>Position</th><th class="num">Trainings</th><th class="num">Certifications</th><th class="col-actions"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${items.map(({ emp, summary }) => `<tr data-open="${esc(emp.id)}" class="row-click">
        <td data-label="Employee"><div class="person">${avatar(emp, 'sm')}<div><a href="#/employee/${esc(emp.id)}" class="strong-link">${esc(emp.name)}</a> ${sampleTag(emp.isSample)}</div></div></td>
        <td data-label="Position">${esc(emp.position) || '<span class="muted">—</span>'}</td>
        <td data-label="Trainings" class="num">${summary.trainings}</td>
        <td data-label="Certifications" class="num">${summary.certifications}</td>
        <td class="col-actions">${rowActions(emp.id, emp.name)}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  /** vm: { items, total, matched, viewMode } */
  function results(vm) {
    if (!vm.total) return emptyState('No employees yet', 'Add your first employee to start building the directory.', `<button type="button" class="btn btn-primary" data-action="add">${icon('plus')} Add Employee</button>`);
    if (!vm.matched) return emptyState('No matching employees', 'Try a different name or position, or clear the filter.');
    const body = vm.viewMode === 'table' ? table(vm.items) : `<div class="emp-grid">${vm.items.map(profileCard).join('')}</div>`;
    return body + moreButton(vm.items.length, vm.matched);
  }

  App.views.layout = { nav };
  App.views.home = { page, resultLine, results, profileCard };
})(window.App);
