/* View: shared components — icons, avatars, badges, headers, empty states, bars, toasts. */
(function (App) {
  'use strict';
  const { $, esc, slug, colorFor, initials } = App.core.utils;

  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
    trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="m19 6-1 14H6L5 6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
    download: '<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="4" y="9" width="16" height="8" rx="2"/><path d="M7 14h10v7H7z"/>',
    back: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
    arrow: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    pin: '<path d="M12 21s-7-6.2-7-12a7 7 0 0 1 14 0c0 5.8-7 12-7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7"/><path d="M18 14a6.5 6.5 0 0 1 3.5 6"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5z"/><path d="M4 21.5V4.5"/>',
    award: '<circle cx="12" cy="9" r="6"/><path d="m8.5 13.5-1.5 8 5-3 5 3-1.5-8"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    upload: '<path d="M12 21V9"/><path d="m7 14 5-5 5 5"/><path d="M5 3h14"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'
  };
  const icon = (name, cls = '') =>
    `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  function avatar(emp, size = 'md') {
    if (emp.photo) return `<img class="avatar avatar-${size}" src="${esc(emp.photo)}" alt="">`;
    return `<span class="avatar avatar-${size} avatar-initials" style="background:${colorFor(emp.id)}" aria-hidden="true">${esc(initials(emp.name))}</span>`;
  }
  const badge = (text, kind = 'neutral') => `<span class="badge badge-${kind}">${esc(text)}</span>`;
  const statusBadge = s => (s ? badge(s, slug(s)) : badge('Not marked', 'none'));
  const sampleTag = isSample => (isSample ? '<span class="tag-sample" title="Fictional sample record">Sample</span>' : '');
  function optionList(values, selected, allLabel) {
    return (allLabel !== undefined ? `<option value="">${esc(allLabel)}</option>` : '') +
      values.map(v => {
        const o = typeof v === 'object' ? v : { value: v, label: v };
        return `<option value="${esc(o.value)}"${String(o.value) === String(selected) ? ' selected' : ''}>${esc(o.label)}</option>`;
      }).join('');
  }
  function searchBox(attrs, placeholder, value = '') {
    return `<div class="search">${icon('search')}<input type="search" ${attrs} placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}" value="${esc(value)}" autocomplete="off"></div>`;
  }
  function emptyState(title, text = '', action = '') {
    return `<div class="empty"><div class="empty-icon">${icon('search')}</div><h3>${esc(title)}</h3>${text ? `<p>${text}</p>` : ''}${action}</div>`;
  }
  function pageHeader(title, sub = '', actions = '') {
    return `<div class="page-head"><div><h1>${esc(title)}</h1>${sub ? `<p class="page-sub">${sub}</p>` : ''}</div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
  }
  const backLink = (href, label) => `<a href="${href}" class="back-link">${icon('back')} ${esc(label)}</a>`;
  const rowActionButtons = (id, label = '') =>
    `<button type="button" class="icon-btn" data-edit="${esc(id)}" title="Edit" aria-label="Edit${label ? ' ' + esc(label) : ''}">${icon('edit')}</button><button type="button" class="icon-btn danger" data-del="${esc(id)}" title="Delete" aria-label="Delete${label ? ' ' + esc(label) : ''}">${icon('trash')}</button>`;
  const rowActions = (id, label) => `<div class="row-actions">${rowActionButtons(id, label)}</div>`;
  function barList(items, opts = {}) {
    if (!items.length) return `<p class="muted small">${opts.empty || 'No data yet.'}</p>`;
    const max = Math.max(1, ...items.map(i => i.value));
    return `<div class="bars">${items.map(i => `
      <div class="bar-row">
        <div class="bar-label" title="${esc(i.label)}">${esc(i.label)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${Math.max(2, (i.value / max) * 100)}%"></div></div>
        <div class="bar-val">${esc(i.value)}${i.sub ? `<span class="muted small"> ${esc(i.sub)}</span>` : ''}</div>
      </div>`).join('')}</div>`;
  }
  function moreButton(shown, total) {
    return shown < total ? `<div class="more-wrap"><button type="button" class="btn btn-ghost" data-more>Show more (${total - shown} remaining)</button></div>` : '';
  }

  /** "Filters" toggle button; the count badge shows how many filters are active. */
  function filterButton(panelId, open, count) {
    return `<button type="button" class="btn btn-secondary filter-btn${open ? ' on' : ''}" data-filter-toggle aria-expanded="${open}" aria-controls="${panelId}">
      ${icon('filter')}<span>Filters</span><span class="filter-count" data-filter-count ${count ? '' : 'hidden'}>${count}</span>${icon('chevronDown', 'filter-chev')}</button>`;
  }
  /** Collapsible panel holding the filter controls (animated open/close). */
  function filterPanel(panelId, open, inner) {
    return `<div class="filter-panel${open ? ' open' : ''}" id="${panelId}" ${open ? '' : 'inert'}><div class="filter-panel-inner"><div class="filter-panel-body">${inner}</div></div></div>`;
  }

  /** Brief status message in the corner. */
  function toast(msg, type = 'success', ms = 3400) {
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.innerHTML = `<span class="toast-dot" aria-hidden="true"></span><span>${esc(msg)}</span>`;
    $('#toastRoot').appendChild(t);
    setTimeout(() => t.classList.add('out'), ms);
    setTimeout(() => t.remove(), ms + 400);
  }

  App.views.components = {
    icon, avatar, badge, statusBadge, sampleTag, optionList, searchBox, emptyState, pageHeader,
    backLink, rowActions, rowActionButtons, barList, moreButton, toast, filterButton, filterPanel
  };
})(window.App);
