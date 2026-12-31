/* View: shared components, icons, avatars, badges, headers, empty states, bars, toasts. */
(function (App) {
  'use strict';
  const { $, esc, slug, colorFor, initials } = App.core.utils;

  const ICONS = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
    key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.8-9.8M16 7l3 3"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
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
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
    file: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
    check: '<path d="m5 12 5 5 9-10"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M10.6 5.1A10.4 10.4 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6C3.7 8.5 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/><path d="m3 3 18 18"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h1M14 7h1M9 11h1M14 11h1M9 15h1M14 15h1"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2"/><path d="M3 13h18"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
    sort: '<path d="M7 20V4"/><path d="m3 8 4-4 4 4"/><path d="M17 4v16"/><path d="m21 16-4 4-4-4"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
    chevronLeft: '<path d="m15 18-6-6 6-6"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronRight: '<path d="m9 18 6-6-6-6"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z"/>',
    mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 6L2 7"/>',
    sheet: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 13h8M8 17h8M12 11v8"/>',
    resume: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><circle cx="10" cy="12" r="2"/><path d="M7 17.5a3 3 0 0 1 6 0"/><path d="M15 13h2M15 16h2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    folder: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    panelRight: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'
  };
  const icon = (name, cls = '') =>
    `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  function avatar(emp, size = 'md') {
    const src = App.core.utils.photoSrc(emp.photo);
    if (src) return `<img class="avatar avatar-${size}" src="${esc(src)}" alt="">`;
    return `<span class="avatar avatar-${size} avatar-initials" style="background:${colorFor(emp.id)}" aria-hidden="true">${esc(initials(emp.name))}</span>`;
  }
  const badge = (text, kind = 'neutral') => `<span class="badge badge-${kind}">${esc(text)}</span>`;
  const statusBadge = s => (s ? badge(s, slug(s)) : badge('Not marked', 'none'));
  /** Sample records are no longer tagged in the UI (kept as a no-op so callers stay simple). */
  const sampleTag = () => '';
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
  /** opts.icon: what is missing (the search icon is for "no matches"); opts.level: 1 when it is the whole page. */
  function emptyState(title, text = '', action = '', { icon: ic = 'search', level = 2 } = {}) {
    return `<div class="empty"><div class="empty-icon">${icon(ic)}</div><h${level}>${esc(title)}</h${level}>${text ? `<p>${text}</p>` : ''}${action}</div>`;
  }
  /** Page title with its last word in the blue gradient. */
  function accentTitle(title) {
    const i = title.lastIndexOf(' ');
    return i < 0 ? `<span class="title-accent">${esc(title)}</span>` : `${esc(title.slice(0, i))} <span class="title-accent">${esc(title.slice(i + 1))}</span>`;
  }
  function pageHeader(title, sub = '', actions = '') {
    return `<div class="page-head"><div><h1>${accentTitle(title)}</h1>${sub ? `<p class="page-sub">${sub}</p>` : ''}</div>${actions ? `<div class="page-actions">${actions}</div>` : ''}</div>`;
  }
  const backLink = (href, label) => `<a href="${href}" class="back-link">${icon('back')} ${esc(label)}</a>`;
  const rowActionButtons = (id, label = '') =>
    `<button type="button" class="icon-btn" data-edit="${esc(id)}" title="Edit" aria-label="Edit${label ? ' ' + esc(label) : ''}">${icon('edit')}</button><button type="button" class="icon-btn danger" data-del="${esc(id)}" title="Delete" aria-label="Delete${label ? ' ' + esc(label) : ''}">${icon('trash')}</button>`;
  /** Options button of a table row. views/menu.js opens its popup; each choice presses the matching hidden button, so the page's own edit and delete handling applies. */
  const rowMenu = (id, label = '') => `<div class="row-actions"><button type="button" class="icon-btn row-menu" data-rowmenu aria-haspopup="menu" aria-expanded="false" title="Options" aria-label="Options${label ? ' for ' + esc(label) : ''}">${icon('more')}</button>
    <button type="button" data-edit="${esc(id)}" hidden></button><button type="button" data-del="${esc(id)}" hidden></button></div>`;
  const rowActions = (id, label) => `<div class="row-actions">${rowActionButtons(id, label)}</div>`;
  function barList(items, opts = {}) {
    if (!items.length) return `<p class="muted small">${opts.empty || 'No data yet.'}</p>`;
    const max = Math.max(1, ...items.map(i => i.value));
    return `<div class="bars">${items.map(i => `
      <div class="bar-row">
        <div class="bar-label" title="${esc(i.label)}">${esc(i.label)}</div>
        <div class="bar-track"><div class="bar-fill" style="width:${i.value ? Math.max(2, (i.value / max) * 100) : 0}%"></div></div>
        <div class="bar-val">${esc(i.value)}${i.sub ? `<span class="muted small"> ${esc(i.sub)}</span>` : ''}</div>
      </div>`).join('')}</div>`;
  }
  /** Arrow keys, Home and End inside a radio group or tab list: returns the item to move to, or null. */
  function arrowTarget(ev, items) {
    const i = items.indexOf(ev.target);
    if (i < 0) return null;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key];
    const to = step ? (i + step + items.length) % items.length : ev.key === 'Home' ? 0 : ev.key === 'End' ? items.length - 1 : -1;
    if (to < 0) return null;
    ev.preventDefault();
    return items[to];
  }
  /** Pagination bar shown below a table. pg comes from utils.paginate. */
  function pager(pg, noun = 'records') {
    if (!pg || !pg.total) return '';
    // Five numbers: two on each side of the current page, shifted at either end so there are still five.
    const first = Math.max(1, Math.min(pg.page - 2, pg.pages - 4)), last = Math.min(pg.pages, first + 4);
    const btn = (n, cls = '') => `<button type="button" class="pager-btn${n === pg.page ? ' on' : ''}${cls}" data-page="${n}" aria-label="Page ${n}"${n === pg.page ? ' aria-current="page"' : ''}>${n}</button>`;
    const gap = '<span class="pager-gap pager-edge" aria-hidden="true">…</span>';
    const numbers = (first > 1 ? btn(1, ' pager-edge') + (first > 2 ? gap : '') : '') +
      Array.from({ length: last - first + 1 }, (_, i) => btn(first + i)).join('') +
      (last < pg.pages ? (last < pg.pages - 1 ? gap : '') + btn(pg.pages, ' pager-edge') : '');
    return `<nav class="pager" aria-label="Pagination">
      <span class="pager-info">Showing <strong>${pg.from}–${pg.to}</strong> of ${pg.total} ${esc(noun)}</span>
      <div class="pager-btns">
        <button type="button" class="pager-btn pager-nav" data-page="${pg.page - 1}" aria-label="Previous page" ${pg.page <= 1 ? 'disabled' : ''}>${icon('chevronLeft')}</button>
        ${numbers}
        <button type="button" class="pager-btn pager-nav" data-page="${pg.page + 1}" aria-label="Next page" ${pg.page >= pg.pages ? 'disabled' : ''}>${icon('chevronRight')}</button>
      </div>
    </nav>`;
  }
  /** The pager for card lists and timelines: only shown when there is more than one page. */
  const pagerIfMany = (pg, noun) => (pg && pg.pages > 1 ? pager(pg, noun) : '');
  /** Handle a click on a pager button inside container: sets holder.page and redraws. Returns true if handled. */
  function onPagerClick(ev, holder, redraw, container) {
    const b = ev.target.closest('[data-page]');
    if (!b || b.disabled) return false;
    holder.page = +b.dataset.page;
    redraw();
    const top = container.getBoundingClientRect().top;
    if (top < 0) container.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    const again = container.querySelector(`.pager [data-page="${holder.page}"].on`);
    if (again) again.focus({ preventScroll: true });
    return true;
  }

  function moreButton(shown, total) {
    return shown < total ? `<div class="more-wrap"><button type="button" class="btn btn-ghost" data-more>Show more (${total - shown} remaining)</button></div>` : '';
  }

  /** Table header that sorts by its column. s: { sort, dir } */
  function sortTh(key, label, s, cls = '') {
    const on = s.sort === key, asc = s.dir === 'asc';
    return `<th${cls ? ` class="${cls}"` : ''} aria-sort="${on ? (asc ? 'ascending' : 'descending') : 'none'}"><button type="button" class="th-sort${on ? ' on' : ''}" data-sort="${key}">${esc(label)}<span class="sort-ind" aria-hidden="true">${on ? (asc ? '▲' : '▼') : '↕'}</span></button></th>`;
  }
  /**
   * Handle a click on a sortable header inside container: updates s.sort and s.dir, then redraws. Returns true if handled.
   * descFirst: columns that start with the newest or highest value.
   */
  function onSortClick(ev, s, redraw, container, descFirst = []) {
    const b = ev.target.closest('[data-sort]');
    if (!b) return false;
    const key = b.dataset.sort;
    if (s.sort === key) s.dir = s.dir === 'asc' ? 'desc' : 'asc';
    else { s.sort = key; s.dir = descFirst.includes(key) ? 'desc' : 'asc'; }
    const left = b.closest('tr').scrollLeft; // on phones the headers are a row that scrolls sideways
    redraw();
    const again = container.querySelector(`[data-sort="${key}"]`);
    if (again) { again.closest('tr').scrollLeft = left; again.focus({ preventScroll: true }); }
    return true;
  }
  /** Round icon-only button; the label is its tooltip and accessible name. */
  const iconButton = (action, ic, label, cls = '') => `<button type="button" class="icon-btn outline tip tip-below${cls}" data-action="${action}" aria-label="${esc(label)}" data-tip="${esc(label)}">${icon(ic)}</button>`;
  /** Icon-only button that opens the sort popup (see menu.attachSort). */
  const sortButton = what => `<button type="button" class="icon-btn outline tip toolbar-icon" data-action="sort" data-what="${esc(what)}" data-tip="Sort">${icon('sort')}</button>`;
  /** Key figure with an icon. extra: HTML below the label. */
  const kpi = (ic, label, value, extra = '') => `<div class="stat-card kpi"><span class="kpi-ico">${icon(ic)}</span><span class="stat-label">${label}</span><span class="stat-value">${value}</span>${extra}</div>`;

  /* The cards on the right of Training Records and Attendance History can be hidden to give the table the full width.
     The choice is kept on this device, for each page (key). On narrower screens the cards are not at the side, so
     they stay visible and the button is hidden (see .side-toggle in the CSS). */
  const sideKey = key => 'etrt.side.' + key;
  function sideHidden(key) {
    try { return localStorage.getItem(sideKey(key)) === 'hidden'; } catch (e) { return false; }
  }
  const sideLabel = hidden => (hidden ? 'Show side panel' : 'Hide side panel');
  /** controls: ids of the cards it shows and hides. */
  const sideToggle = (key, controls) => {
    const hidden = sideHidden(key);
    return `<button type="button" class="icon-btn outline tip side-toggle" data-side-toggle="${key}" aria-controls="${controls}" aria-expanded="${!hidden}" aria-label="Side panel" data-tip="${sideLabel(hidden)}">${icon('panelRight')}</button>`;
  };
  /** layout: the grid that holds the table and the cards. */
  function wireSideToggle(root, layout) {
    const btn = root.querySelector('[data-side-toggle]');
    btn.addEventListener('click', () => {
      const hidden = layout.classList.toggle('side-hidden');
      btn.setAttribute('aria-expanded', String(!hidden));
      btn.dataset.tip = sideLabel(hidden);
      try { localStorage.setItem(sideKey(btn.dataset.sideToggle), hidden ? 'hidden' : 'shown'); } catch (e) { /* storage blocked */ }
    });
  }

  /** "Filters" toggle button; the count badge shows how many filters are active. */
  function filterButton(panelId, open, count) {
    return `<button type="button" class="btn btn-secondary filter-btn${open ? ' on' : ''}" data-filter-toggle aria-expanded="${open}" aria-controls="${panelId}">
      ${icon('filter')}<span>Filters</span><span class="filter-count" data-filter-count ${count ? '' : 'hidden'}>${count}</span>${icon('chevronDown', 'filter-chev')}</button>`;
  }
  /** Popup panel holding the filter controls, anchored under the Filters button. */
  function filterPanel(panelId, open, inner) {
    return `<div class="filter-panel${open ? ' open' : ''}" id="${panelId}" role="dialog" aria-label="Filters" ${open ? '' : 'inert'}><div class="filter-panel-inner">
      <div class="fp-head"><strong>Filters</strong><button type="button" class="icon-btn" data-filter-close aria-label="Close filters">${icon('x')}</button></div>
      <div class="filter-panel-body">${inner}</div></div></div>`;
  }

  /** Brief status message in the corner. */
  /** action: { label, run } adds a button; a click anywhere on the message presses it. */
  function toast(msg, type = 'success', ms = 3400, action = null) {
    const t = document.createElement('div');
    t.className = 'toast toast-' + type;
    t.setAttribute('role', type === 'error' ? 'alert' : 'status');
    t.innerHTML = action ? `<span>${esc(msg)}</span><button type="button" class="toast-btn">${esc(action.label)}</button>` : esc(msg);
    $('#toastRoot').appendChild(t);
    const leave = () => {
      // It stays while the pointer or the keyboard focus is on its button.
      if (action && t.matches(':hover, :focus-within')) return setTimeout(leave, 1000);
      t.classList.add('out');
      setTimeout(() => t.remove(), 400);
    };
    setTimeout(leave, ms);
    if (!action) return;
    t.classList.add('toast-action');
    t.addEventListener('click', () => { t.remove(); action.run(); });
  }

  /* ---------- 6-digit code ----------
   * One real input (so pasting and phone autofill of the code keep working) lies invisibly over six boxes
   * that show the digits. Used on the log-in screens and in the Account dialog. */
  const otpBoxes = (id, attrs = '') => `<div class="otp"><input id="${id}" name="code" type="text" autocomplete="one-time-code" inputmode="numeric" maxlength="6" autocapitalize="off" spellcheck="false" ${attrs}>
      <div class="otp-cells" aria-hidden="true">${'<span></span>'.repeat(6)}</div></div>`;
  /** Copies the code into its boxes and marks the box the next digit goes in. */
  function paintOtp(input) {
    const v = input.value, at = document.activeElement === input ? Math.min(v.length, 5) : -1;
    input.parentElement.querySelectorAll('.otp-cells span').forEach((cell, i) => {
      cell.textContent = v[i] || '';
      cell.classList.toggle('is-filled', !!v[i]);
      cell.classList.toggle('is-active', i === at);
    });
  }
  const otpInput = t => (t && t.tagName === 'INPUT' && t.closest('.otp') ? t : null);
  document.addEventListener('input', e => {
    const input = otpInput(e.target);
    if (!input) return;
    const digits = input.value.replace(/\D/g, '').slice(0, 6); // a pasted "123 456" works too
    if (digits !== input.value) input.value = digits;
    paintOtp(input);
  });
  // The caret always sits after the last digit, so typing and Backspace work box by box.
  ['focusin', 'focusout', 'click'].forEach(type => document.addEventListener(type, e => {
    const input = otpInput(e.target);
    if (!input) return;
    paintOtp(input);
    if (type !== 'focusout') requestAnimationFrame(() => { const n = input.value.length; input.setSelectionRange(n, n); paintOtp(input); });
  }));

  App.views.components = {
    sideToggle, sideHidden, wireSideToggle,
    otpBoxes, paintOtp,
    icon, avatar, badge, statusBadge, sampleTag, optionList, searchBox, emptyState, pageHeader,
    backLink, rowActions, rowActionButtons, rowMenu, barList, moreButton, pager, pagerIfMany, onPagerClick, arrowTarget, toast, filterButton, filterPanel, sortButton, sortTh, onSortClick, iconButton, kpi
  };
})(window.App);
