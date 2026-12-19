/* View: small dropdown menu (menu button pattern) for Download / Export choices.
 * attach(button, items) where items() returns [{ label, sub?, icon?, run }] or { heading }.
 * Items with a `checked` flag become a single-choice list with a tick (used by attachSort). */
(function (App) {
  'use strict';
  const { esc, uid } = App.core.utils;
  const { icon } = App.views.components;
  let cur = null; // { btn, pop, items }

  function close(focusBtn) {
    if (!cur) return;
    const { btn, pop } = cur;
    cur = null;
    btn.setAttribute('aria-expanded', 'false');
    btn.classList.remove('open');
    pop.classList.add('closing');
    setTimeout(() => pop.remove(), 120);
    if (focusBtn && document.contains(btn)) btn.focus();
  }

  function open(btn, items, viaKey) {
    close();
    const pop = document.createElement('ul');
    pop.className = 'menu-pop';
    pop.id = uid('menu');
    pop.setAttribute('role', 'menu');
    pop.setAttribute('aria-labelledby', btn.id || (btn.id = uid('mbtn')));
    const list = items();
    pop.innerHTML = list.map((it, i) => it.heading
      ? `<li role="presentation" class="menu-heading">${esc(it.heading)}</li>`
      : `<li role="none"><button type="button" role="${'checked' in it ? `menuitemradio" aria-checked="${it.checked}` : 'menuitem'}" tabindex="-1" class="menu-item${it.danger ? ' danger' : ''}" data-i="${i}"${it.disabled ? ' aria-disabled="true"' : ''}>
          ${it.icon ? `<span class="menu-ico">${icon(it.icon)}</span>` : ''}<span class="menu-text"><span class="menu-label">${esc(it.label)}</span>${it.sub ? `<span class="menu-sub">${esc(it.sub)}</span>` : ''}</span>${'checked' in it ? icon('check', 'menu-tick') : ''}</button></li>`).join('');
    document.body.appendChild(pop);
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', pop.id);
    btn.classList.add('open');
    // Right-align under the button, flipping up when there is no room below.
    const r = btn.getBoundingClientRect();
    pop.style.minWidth = Math.max(150, r.width) + 'px'; // before measuring
    const pw = pop.offsetWidth;
    pop.style.left = Math.max(8, Math.min(r.right - pw, window.innerWidth - pw - 8)) + 'px';
    if (window.innerHeight - r.bottom < pop.offsetHeight + 16 && r.top > pop.offsetHeight + 16) {
      pop.style.bottom = (window.innerHeight - r.top + 6) + 'px'; pop.classList.add('up');
    } else pop.style.top = (r.bottom + 6) + 'px';
    cur = { btn, pop, list };
    const buttons = () => [...pop.querySelectorAll('.menu-item:not([aria-disabled])')];
    if (viaKey) (pop.querySelector('[aria-checked="true"]') || buttons()[0] || pop).focus();
    pop.addEventListener('click', e => {
      const b = e.target.closest('.menu-item');
      if (!b || b.hasAttribute('aria-disabled')) return;
      const it = list[+b.dataset.i];
      close(true);
      it.run();
    });
    pop.addEventListener('keydown', e => {
      const bs = buttons(), i = bs.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); bs[(i + 1) % bs.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); bs[(i - 1 + bs.length) % bs.length].focus(); }
      else if (e.key === 'Home') { e.preventDefault(); bs[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); bs[bs.length - 1].focus(); }
      else if (e.key === 'Tab') { e.preventDefault(); close(true); }
    });
    pop.addEventListener('mousemove', e => { const b = e.target.closest('.menu-item'); if (b && document.activeElement !== b) b.focus({ preventScroll: true }); });
  }

  function attach(btn, items) {
    btn.setAttribute('aria-haspopup', 'menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', e => (cur && cur.btn === btn ? close() : open(btn, items, e.detail === 0)));
    btn.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); open(btn, items, true); }
    });
  }

  /** Row options in tables (components.rowMenu). Listens on the whole page, because tables are redrawn often. */
  const rowItems = btn => () => {
    const press = sel => () => btn.parentElement.querySelector(sel).click();
    return [{ label: 'Edit', icon: 'edit', run: press('[data-edit]') }, { label: 'Delete', icon: 'trash', danger: true, run: press('[data-del]') }];
  };
  document.addEventListener('click', e => {
    const btn = e.target.closest && e.target.closest('[data-rowmenu]');
    if (!btn) return;
    e.stopPropagation(); // the row itself opens the record
    if (cur && cur.btn === btn) close(); else open(btn, rowItems(btn), e.detail === 0);
  }, true);
  document.addEventListener('keydown', e => {
    const btn = e.target.closest && e.target.closest('[data-rowmenu]');
    if (btn && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); open(btn, rowItems(btn), true); }
  });

  /**
   * Sort popup for an icon-only button. options: [[value, label, icon?]]; get() returns the current value, set(value) applies a new one.
   * The current choice is part of the button's accessible name.
   */
  function attachSort(btn, { options, get, set }) {
    const refresh = () => {
      const on = options.find(o => o[0] === get()); // none when a table header sorts by another column
      btn.setAttribute('aria-label', `Sort ${btn.dataset.what}${on ? ', now by ' + on[1] : ''}`);
    };
    attach(btn, () => [{ heading: 'Sort by' }, ...options.map(([value, label, ic]) => ({
      label, icon: ic, checked: value === get(), run: () => { set(value); refresh(); }
    }))]);
    refresh();
    return { refresh };
  }

  document.addEventListener('pointerdown', e => { if (cur && !cur.pop.contains(e.target) && !cur.btn.contains(e.target)) close(); }, true);
  window.addEventListener('scroll', e => { if (cur && !cur.pop.contains(e.target)) close(); }, true);
  window.addEventListener('resize', () => close());
  window.addEventListener('hashchange', () => close());
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && cur) { e.preventDefault(); e.stopPropagation(); close(true); } }, true);

  /** Standard Export menu: Excel, CSV and PDF. */
  const exportItems = (csv, pdf, xlsx) => () => [
    ...(xlsx ? [{ label: 'Excel workbook', sub: 'Formatted .xlsx with colours and filters', icon: 'sheet', run: xlsx }] : []),
    { label: 'CSV file', sub: 'Plain data for any spreadsheet app', icon: 'sheet', run: csv },
    { label: 'PDF document', sub: 'Ready to share or print', icon: 'file', run: pdf }];

  App.views.menu = { attach, attachSort, close, exportItems };
})(window.App);
