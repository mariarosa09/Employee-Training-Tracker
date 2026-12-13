/* View: custom dropdown that replaces the browser's native select list so every picker
 * matches the app. The real <select> stays in the DOM (hidden) and keeps its value, name,
 * form membership and change events, so models/controllers need no changes.
 * Accessible listbox pattern: button + aria-activedescendant, arrow keys, Home/End,
 * Enter/Space, Escape, Tab, and type-ahead. */
(function (App) {
  'use strict';
  const { esc, uid } = App.core.utils;
  const { icon } = App.views.components;
  const valueDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const indexDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'selectedIndex');
  let openState = null; // { sel, btn, pop, items, active, close }

  function labelText(sel) {
    if (sel.getAttribute('aria-label')) return sel.getAttribute('aria-label');
    const lab = sel.id && document.querySelector(`label[for="${CSS.escape(sel.id)}"]`);
    if (lab) return lab.textContent.replace('*', '').trim();
    const wrapLab = sel.closest('label');
    if (!wrapLab) return '';
    const copy = wrapLab.cloneNode(true);
    copy.querySelectorAll('select, .cselect, input').forEach(n => n.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
  }

  function enhance(sel) {
    if (sel.dataset.cs || sel.multiple || sel.size > 1) return;
    sel.dataset.cs = '1';
    const wrap = document.createElement('div');
    wrap.className = 'cselect';
    if (sel.classList.contains('inline-select')) wrap.classList.add('cselect-inline');
    sel.parentNode.insertBefore(wrap, sel);
    const btn = document.createElement('button');
    btn.type = 'button';
    const vid = uid('csv'), lid = uid('csl');
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-labelledby', `${lid} ${vid}`);
    btn.innerHTML = `<span class="sr-only" id="${lid}">${esc(labelText(sel))}</span><span class="cselect-value" id="${vid}"></span>${icon('chevronDown', 'cselect-chev')}`;
    wrap.appendChild(btn);
    wrap.appendChild(sel);
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');

    const sync = () => {
      const o = sel.options[sel.selectedIndex];
      btn.querySelector('.cselect-value').textContent = o ? o.textContent : '';
      btn.className = 'cselect-btn ' + sel.className;
      btn.disabled = sel.disabled;
      btn.classList.toggle('is-placeholder', !sel.value);
    };
    sel._csSync = sync;
    // Keep the button in step with programmatic changes (value, options, class, disabled).
    Object.defineProperty(sel, 'value', { configurable: true, get() { return valueDesc.get.call(this); }, set(v) { valueDesc.set.call(this, v); sync(); } });
    Object.defineProperty(sel, 'selectedIndex', { configurable: true, get() { return indexDesc.get.call(this); }, set(v) { indexDesc.set.call(this, v); sync(); } });
    sel.addEventListener('change', sync);
    new MutationObserver(sync).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'disabled'] });
    if (sel.id) {
      const lab = document.querySelector(`label[for="${CSS.escape(sel.id)}"]`);
      if (lab) lab.addEventListener('click', e => { e.preventDefault(); btn.focus(); });
    }

    btn.addEventListener('click', () => (openState && openState.sel === sel ? close() : open(sel, btn)));
    btn.addEventListener('keydown', e => onKey(e, sel, btn));
    sync();
  }

  function open(sel, btn) {
    close();
    const pop = document.createElement('ul');
    pop.className = 'cselect-pop';
    pop.id = uid('csp');
    pop.setAttribute('role', 'listbox');
    pop.setAttribute('aria-labelledby', btn.getAttribute('aria-labelledby').split(' ')[0]);
    const opts = [...sel.options];
    pop.innerHTML = opts.map((o, i) => `<li role="option" id="${pop.id}-${i}" data-i="${i}" class="cselect-opt${o.disabled ? ' disabled' : ''}${i === sel.selectedIndex ? ' selected' : ''}${o.value === '__new__' ? ' cselect-new' : ''}" aria-selected="${i === sel.selectedIndex}"${o.disabled ? ' aria-disabled="true"' : ''}>
      <span>${esc(o.textContent)}</span>${icon('check', 'cselect-tick')}</li>`).join('');
    document.body.appendChild(pop);
    if (document.activeElement !== btn) btn.focus({ preventScroll: true });
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', pop.id);
    btn.classList.add('open');
    place(btn, pop);
    const state = openState = { sel, btn, pop, active: -1 };
    setActive(Math.max(0, sel.selectedIndex), true);
    pop.addEventListener('mousedown', e => e.preventDefault()); // keep focus on the button
    pop.addEventListener('click', e => {
      const li = e.target.closest('[data-i]');
      if (li && !li.classList.contains('disabled')) choose(+li.dataset.i);
    });
    pop.addEventListener('mousemove', e => {
      const li = e.target.closest('[data-i]');
      if (li && +li.dataset.i !== state.active) setActive(+li.dataset.i, false);
    });
  }

  function place(btn, pop) {
    const r = btn.getBoundingClientRect();
    pop.style.minWidth = Math.max(r.width, 180) + 'px';
    pop.style.left = Math.min(r.left, window.innerWidth - Math.max(r.width, 180) - 8) + 'px';
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
    const h = Math.min(pop.scrollHeight, 320);
    if (below < h && above > below) {
      pop.style.top = ''; pop.style.bottom = (window.innerHeight - r.top + 6) + 'px';
      pop.style.maxHeight = Math.min(320, above) + 'px'; pop.classList.add('up');
    } else {
      pop.style.bottom = ''; pop.style.top = (r.bottom + 6) + 'px';
      pop.style.maxHeight = Math.min(320, Math.max(below, 140)) + 'px';
    }
  }

  function setActive(i, scroll) {
    const s = openState;
    if (!s) return;
    const items = s.pop.children;
    if (s.active >= 0 && items[s.active]) items[s.active].classList.remove('active');
    s.active = i;
    const li = items[i];
    if (!li) return;
    li.classList.add('active');
    s.btn.setAttribute('aria-activedescendant', li.id);
    if (scroll) li.scrollIntoView({ block: 'nearest' });
  }

  function move(delta) {
    const s = openState, n = s.pop.children.length;
    let i = s.active;
    for (let k = 0; k < n; k++) {
      i = Math.min(n - 1, Math.max(0, i + delta));
      if (!s.pop.children[i].classList.contains('disabled')) break;
    }
    setActive(i, true);
  }

  function choose(i) {
    const { sel, btn } = openState;
    close();
    if (sel.selectedIndex !== i) {
      sel.selectedIndex = i;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (document.contains(btn)) btn.focus();
  }

  function close() {
    const s = openState;
    if (!s) return;
    openState = null;
    s.btn.setAttribute('aria-expanded', 'false');
    s.btn.removeAttribute('aria-activedescendant');
    s.btn.removeAttribute('aria-controls');
    s.btn.classList.remove('open');
    s.pop.classList.add('closing');
    setTimeout(() => s.pop.remove(), 120);
  }

  let typed = '', typedAt = 0;
  function onKey(e, sel, btn) {
    const isOpen = openState && openState.sel === sel;
    if (!isOpen) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); open(sel, btn); }
      return;
    }
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); move(1); break;
      case 'ArrowUp': e.preventDefault(); move(-1); break;
      case 'Home': e.preventDefault(); setActive(0, true); break;
      case 'End': e.preventDefault(); setActive(openState.pop.children.length - 1, true); break;
      case 'Enter': case ' ': e.preventDefault(); choose(openState.active); break;
      case 'Escape': e.preventDefault(); e.stopPropagation(); close(); break; // don't close the surrounding dialog
      case 'Tab': close(); break;
      default:
        if (e.key.length === 1 && /\S/.test(e.key)) {
          const now = Date.now();
          typed = (now - typedAt > 700 ? '' : typed) + e.key.toLowerCase();
          typedAt = now;
          const opts = [...sel.options];
          const start = typed.length === 1 ? openState.active + 1 : openState.active;
          const order = [...opts.keys()].map(k => (k + start) % opts.length);
          const hit = order.find(k => opts[k].textContent.trim().toLowerCase().startsWith(typed));
          if (hit !== undefined) setActive(hit, true);
        }
    }
  }

  // Close on outside press, scroll of the page or resize.
  document.addEventListener('pointerdown', e => {
    if (openState && !openState.pop.contains(e.target) && !openState.btn.contains(e.target)) close();
  }, true);
  window.addEventListener('scroll', e => { if (openState && !openState.pop.contains(e.target)) close(); }, true);
  window.addEventListener('resize', close);
  // Escape closes only the open list, never the dialog around it.
  window.addEventListener('keydown', e => {
    if (e.key === 'Escape' && openState) { e.preventDefault(); e.stopPropagation(); const b = openState.btn; close(); b.focus(); }
  }, true);

  function enhanceWithin(root) {
    if (root.tagName === 'SELECT') enhance(root);
    else if (root.querySelectorAll) root.querySelectorAll('select').forEach(enhance);
  }
  /** Enhance every select now and whenever new ones are rendered. */
  function start() {
    enhanceWithin(document.body);
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) enhanceWithin(n); }));
      if (openState && !document.contains(openState.btn)) close();
    }).observe(document.body, { childList: true, subtree: true });
  }

  App.views.select = { start, enhance, close };
})(window.App);
