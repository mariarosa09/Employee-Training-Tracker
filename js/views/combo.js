/* View: type-ahead suggestion list that replaces the browser's <datalist> popup, so fields
 * such as "Current position" show suggestions styled like the app's dropdowns.
 * The input stays a normal text input (any value can still be typed). Combobox pattern:
 * role=combobox, aria-autocomplete=list, aria-activedescendant; ArrowUp/Down, Enter, Escape. */
(function (App) {
  'use strict';
  const { esc, uid, norm } = App.core.utils;
  const { icon } = App.views.components;
  let S = null; // { input, pop, items, active }

  function enhance(input) {
    if (input.dataset.combo) return;
    const dl = document.getElementById(input.getAttribute('list'));
    if (!dl) return;
    input.dataset.combo = '1';
    const options = [...dl.options].map(o => o.value).filter(Boolean);
    input.removeAttribute('list');
    dl.remove();
    input._comboOptions = options;
    input.setAttribute('role', 'combobox');
    input.setAttribute('aria-autocomplete', 'list');
    input.setAttribute('aria-expanded', 'false');
    input.setAttribute('autocomplete', 'off');
    const wrap = document.createElement('div');
    wrap.className = 'combo';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'combo-btn';
    btn.tabIndex = -1;
    btn.setAttribute('aria-label', 'Show suggestions');
    btn.innerHTML = icon('chevronDown');
    wrap.appendChild(btn);
    btn.addEventListener('mousedown', e => e.preventDefault());
    btn.addEventListener('click', () => { if (S && S.input === input) close(); else { input.focus(); open(input, true); } });
    input.addEventListener('input', () => { if (!input._comboMute) open(input, false); });
    input.addEventListener('click', () => { if (!S) open(input, true); });
    input.addEventListener('keydown', e => onKey(e, input));
    input.addEventListener('blur', () => setTimeout(() => { if (S && S.input === input && document.activeElement !== input) close(); }, 80));
  }

  function matches(input, showAll) {
    const q = norm(input.value);
    const all = input._comboOptions;
    if (showAll || !q || all.some(o => norm(o) === q)) return all;
    const hits = all.filter(o => norm(o).includes(q));
    return hits.sort((a, b) => (norm(b).startsWith(q) - norm(a).startsWith(q)) || a.localeCompare(b));
  }

  function highlight(text, q) {
    const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
    if (i < 0) return esc(text);
    return esc(text.slice(0, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length));
  }

  function open(input, showAll) {
    const items = matches(input, showAll);
    if (!items.length) { close(); return; }
    let pop = S && S.input === input ? S.pop : null;
    if (!pop) {
      close();
      pop = document.createElement('ul');
      pop.className = 'cselect-pop combo-pop';
      pop.id = uid('cb');
      pop.setAttribute('role', 'listbox');
      const lab = input.id && document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
      if (lab) pop.setAttribute('aria-label', lab.textContent.replace('*', '').trim() + ' suggestions');
      document.body.appendChild(pop);
      pop.addEventListener('mousedown', e => e.preventDefault());
      pop.addEventListener('click', e => { const li = e.target.closest('[data-v]'); if (li) choose(li.dataset.v); });
      pop.addEventListener('mousemove', e => { const li = e.target.closest('[data-i]'); if (li) setActive(+li.dataset.i, false); });
      input.setAttribute('aria-controls', pop.id);
      input.setAttribute('aria-expanded', 'true');
      input.closest('.combo').classList.add('open');
    }
    const q = showAll ? '' : input.value.trim();
    const cur = norm(input.value);
    pop.innerHTML = items.map((o, i) => `<li role="option" id="${pop.id}-${i}" data-i="${i}" data-v="${esc(o)}" class="cselect-opt${norm(o) === cur ? ' selected' : ''}" aria-selected="${norm(o) === cur}"><span>${highlight(o, q)}</span>${icon('check', 'cselect-tick')}</li>`).join('');
    S = { input, pop, items, active: -1 };
    place();
  }

  function place() {
    const { input, pop } = S;
    const r = input.getBoundingClientRect();
    pop.style.minWidth = r.width + 'px';
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - r.width - 8)) + 'px';
    const below = window.innerHeight - r.bottom - 12, above = r.top - 12;
    const h = Math.min(pop.scrollHeight, 280);
    pop.classList.remove('up');
    if (below < h && above > below) { pop.style.top = ''; pop.style.bottom = (window.innerHeight - r.top + 6) + 'px'; pop.style.maxHeight = Math.min(280, above) + 'px'; pop.classList.add('up'); }
    else { pop.style.bottom = ''; pop.style.top = (r.bottom + 6) + 'px'; pop.style.maxHeight = Math.min(280, Math.max(below, 120)) + 'px'; }
  }

  function setActive(i, scroll) {
    if (!S) return;
    const lis = S.pop.children;
    if (lis[S.active]) lis[S.active].classList.remove('active');
    S.active = i;
    if (!lis[i]) { S.input.removeAttribute('aria-activedescendant'); return; }
    lis[i].classList.add('active');
    S.input.setAttribute('aria-activedescendant', lis[i].id);
    if (scroll) lis[i].scrollIntoView({ block: 'nearest' });
  }

  function choose(v) {
    const { input } = S;
    close();
    input.value = v;
    input._comboMute = true; // don't reopen the list from our own input event
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input._comboMute = false;
    input.focus();
  }

  function close() {
    if (!S) return;
    const { input, pop } = S;
    S = null;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    input.removeAttribute('aria-controls');
    const w = input.closest('.combo'); if (w) w.classList.remove('open');
    pop.classList.add('closing');
    setTimeout(() => pop.remove(), 120);
  }

  function onKey(e, input) {
    const isOpen = S && S.input === input;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isOpen) { open(input, true); if (S) setActive(e.key === 'ArrowDown' ? 0 : S.items.length - 1, true); return; }
      const nItems = S.items.length;
      setActive(S.active < 0 ? (e.key === 'ArrowDown' ? 0 : nItems - 1) : (S.active + (e.key === 'ArrowDown' ? 1 : -1) + nItems) % nItems, true);
    } else if (e.key === 'Enter' && isOpen && S.active >= 0) {
      e.preventDefault();
      choose(S.items[S.active]);
    } else if (e.key === 'Tab' && isOpen) close();
  }

  document.addEventListener('pointerdown', e => {
    if (S && !S.pop.contains(e.target) && !S.input.closest('.combo').contains(e.target)) close();
  }, true);
  window.addEventListener('scroll', e => { if (S && !S.pop.contains(e.target)) close(); }, true);
  window.addEventListener('resize', () => close());
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && S) { e.preventDefault(); e.stopPropagation(); close(); } }, true);

  function within(root) {
    if (!root.querySelectorAll) return;
    if (root.matches && root.matches('input[list]')) enhance(root);
    root.querySelectorAll('input[list]').forEach(enhance);
  }
  function start() {
    within(document.body);
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(nd => { if (nd.nodeType === 1) within(nd); }));
      if (S && !document.contains(S.input)) close();
    }).observe(document.body, { childList: true, subtree: true });
  }

  App.views.combo = { start, enhance, close };
})(window.App);
