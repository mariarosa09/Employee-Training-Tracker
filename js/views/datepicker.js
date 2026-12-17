/* View: custom calendar popup for date fields, styled like the rest of the app.
 * Enhances <input type="date"> and "date or year" text inputs ([data-datey]). The input keeps
 * its ISO value (YYYY-MM-DD, or YYYY for year-only fields), so controllers need no changes.
 * Inputs with [data-yearpick] get a year list only (no months or days).
 * Keyboard: Alt+Down/F4 opens; arrows move by day/week; PageUp/PageDown by month
 * (Shift for year); Home/End to week start/end; Enter picks; Escape closes. */
(function (App) {
  'use strict';
  const { esc, uid } = App.core.utils;
  const { icon } = App.views.components;
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DOW = [['Su', 'Sunday'], ['Mo', 'Monday'], ['Tu', 'Tuesday'], ['We', 'Wednesday'], ['Th', 'Thursday'], ['Fr', 'Friday'], ['Sa', 'Saturday']];
  const pad = v => String(v).padStart(2, '0');
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const sameDay = (a, b) => a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  function parse(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || '');
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    const y = /^(\d{4})$/.exec((v || '').trim());
    return y ? new Date(+y[1], 0, 1) : null;
  }
  const addMonths = (d, k) => { const r = new Date(d.getFullYear(), d.getMonth() + k, 1); r.setDate(Math.min(d.getDate(), new Date(r.getFullYear(), r.getMonth() + 1, 0).getDate())); return r; };

  let S = null; // open state: { input, btn, pop, view, cursor, selected, yearOnly, yearsOnly }

  function labelFor(input) {
    if (input.getAttribute('aria-label')) return input.getAttribute('aria-label');
    const lab = input.id && document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
    if (lab) return lab.textContent.replace('*', '').trim();
    const wrap = input.closest('label');
    return wrap ? (wrap.querySelector('span') || wrap).textContent.trim() : '';
  }

  function enhance(input) {
    if (input.dataset.dp) return;
    input.dataset.dp = '1';
    const wrap = document.createElement('div');
    wrap.className = 'dpick';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dpick-btn';
    const name = labelFor(input);
    const what = input.hasAttribute('data-yearpick') ? 'Choose year' : 'Choose date';
    btn.setAttribute('aria-label', name ? `${what}: ${name}` : what);
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = icon('calendar');
    wrap.appendChild(btn);
    btn.addEventListener('click', e => {
      e.preventDefault();
      if (S && S.input === input) return close(true);
      open(input, btn, true);
    });
    input.addEventListener('keydown', e => {
      if ((e.altKey && e.key === 'ArrowDown') || e.key === 'F4') { e.preventDefault(); open(input, btn, true); }
    });
    if (input.type === 'date') {
      // The browser's own calendar is replaced by ours: open on a click in the field.
      input.addEventListener('click', e => { e.preventDefault(); if (!S || S.input !== input) open(input, btn, false); });
    }
  }

  function open(input, btn, focusGrid) {
    close();
    const selected = parse(input.value);
    const pop = document.createElement('div');
    pop.className = 'dp-pop';
    pop.id = uid('dp');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', btn.getAttribute('aria-label'));
    document.body.appendChild(pop);
    const yearsOnly = input.hasAttribute('data-yearpick');
    S = { input, btn, pop, view: yearsOnly ? 'years' : 'days', cursor: selected || new Date(), selected, yearOnly: input.hasAttribute('data-datey'), yearsOnly };
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', pop.id);
    input.closest('.dpick').classList.add('open');
    render(focusGrid);
    place();
    pop.addEventListener('mousedown', e => { if (!e.target.closest('button')) e.preventDefault(); });
    pop.addEventListener('click', onClick);
    pop.addEventListener('keydown', onKey);
  }

  function place() {
    const { input, pop } = S;
    const r = input.getBoundingClientRect();
    const pw = pop.offsetWidth, ph = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - pw - 8)) + 'px';
    if (window.innerHeight - r.bottom < ph + 12 && r.top > ph + 12) { pop.style.top = (r.top - ph - 6) + 'px'; pop.classList.add('up'); }
    else pop.style.top = Math.min(r.bottom + 6, Math.max(8, window.innerHeight - ph - 8)) + 'px';
  }

  function close(focusInput) {
    if (!S) return;
    const { input, btn, pop } = S;
    S = null;
    btn.setAttribute('aria-expanded', 'false');
    btn.removeAttribute('aria-controls');
    const w = input.closest('.dpick'); if (w) w.classList.remove('open');
    pop.classList.add('closing');
    setTimeout(() => pop.remove(), 120);
    if (focusInput && document.contains(input)) input.focus();
  }

  function pick(value) {
    const { input } = S;
    close(true);
    if (input.value !== value) {
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
  }

  function render(focusGrid) {
    const { pop, view, cursor, selected, yearOnly, yearsOnly } = S;
    const today = new Date();
    const y = cursor.getFullYear(), m = cursor.getMonth();
    let title, prevLabel, nextLabel, body;
    if (view === 'days') {
      title = `${MONTHS[m]} ${y}`; prevLabel = 'Previous month'; nextLabel = 'Next month';
      const first = new Date(y, m, 1);
      const start = new Date(y, m, 1 - first.getDay());
      const cells = [];
      for (let i = 0; i < 42; i++) {
        const d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
        const cls = ['dp-day', d.getMonth() !== m ? 'out' : '', sameDay(d, today) ? 'today' : '', sameDay(d, selected) ? 'sel' : ''].filter(Boolean).join(' ');
        const isCur = sameDay(d, cursor);
        cells.push(`<td role="gridcell"><button type="button" class="${cls}" data-date="${iso(d)}" tabindex="${isCur ? 0 : -1}"${sameDay(d, selected) ? ' aria-selected="true"' : ''}${sameDay(d, today) ? ' aria-current="date"' : ''} aria-label="${esc(d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }))}">${d.getDate()}</button></td>`);
      }
      const rows = [];
      for (let i = 0; i < 6; i++) rows.push(`<tr>${cells.slice(i * 7, i * 7 + 7).join('')}</tr>`);
      body = `<table class="dp-grid" role="grid" aria-label="${esc(title)}"><thead><tr>${DOW.map(([s, l]) => `<th scope="col" abbr="${l}"><span aria-hidden="true">${s}</span><span class="sr-only">${l}</span></th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
    } else if (view === 'months') {
      title = String(y); prevLabel = 'Previous year'; nextLabel = 'Next year';
      body = `<div class="dp-cells" role="group" aria-label="Months of ${y}">${MONTHS.map((name, i) => {
        const cls = ['dp-cell', selected && selected.getFullYear() === y && selected.getMonth() === i ? 'sel' : '', today.getFullYear() === y && today.getMonth() === i ? 'today' : ''].filter(Boolean).join(' ');
        return `<button type="button" class="${cls}" data-month="${i}" tabindex="${i === m ? 0 : -1}" aria-label="${name} ${y}">${name.slice(0, 3)}</button>`;
      }).join('')}</div>`;
    } else {
      const from = Math.floor(y / 12) * 12;
      title = `${from} – ${from + 11}`; prevLabel = 'Previous 12 years'; nextLabel = 'Next 12 years';
      body = `<div class="dp-cells" role="group" aria-label="Years ${from} to ${from + 11}">${Array.from({ length: 12 }, (_, i) => from + i).map(yr => {
        const cls = ['dp-cell', selected && selected.getFullYear() === yr ? 'sel' : '', today.getFullYear() === yr ? 'today' : ''].filter(Boolean).join(' ');
        return `<button type="button" class="${cls}" data-year="${yr}" tabindex="${yr === y ? 0 : -1}">${yr}</button>`;
      }).join('')}</div>`;
    }
    pop.innerHTML = `
      <div class="dp-head">
        <button type="button" class="dp-nav" data-step="-1" aria-label="${prevLabel}">${icon('chevronLeft')}</button>
        <button type="button" class="dp-title" data-zoom aria-label="${esc(title)}${view === 'years' ? '' : ', choose ' + (view === 'days' ? 'month' : 'year')}"${view === 'years' ? ' disabled' : ''}><span>${esc(title)}</span>${view === 'years' ? '' : icon('chevronDown')}</button>
        <button type="button" class="dp-nav" data-step="1" aria-label="${nextLabel}">${icon('chevronRight')}</button>
      </div>
      <div class="dp-body dp-${view}">${body}</div>
      <div class="dp-foot">
        <button type="button" class="dp-link" data-today>${yearsOnly ? 'This year' : 'Today'}</button>
        ${yearOnly ? `<button type="button" class="dp-link" data-yearonly>Year only (${y})</button>` : ''}
        <button type="button" class="dp-link muted" data-clear>Clear</button>
      </div>`;
    if (focusGrid) {
      const f = pop.querySelector('.dp-body [tabindex="0"]');
      if (f) f.focus({ preventScroll: true });
    }
  }

  function onClick(e) {
    const b = e.target.closest('button');
    if (!b || !S) return;
    const keep = S.pop.contains(document.activeElement) || e.detail === 0;
    if (b.dataset.date) return pick(b.dataset.date);
    if (b.hasAttribute('data-step')) {
      const k = +b.dataset.step;
      S.cursor = S.view === 'days' ? addMonths(S.cursor, k) : new Date(S.cursor.getFullYear() + k * (S.view === 'years' ? 12 : 1), S.cursor.getMonth(), 1);
      render(false);
      const again = S.pop.querySelector(`[data-step="${k}"]`); if (again && keep) again.focus();
      return;
    }
    if (b.hasAttribute('data-zoom')) { S.view = S.view === 'days' ? 'months' : 'years'; render(true); return; }
    if (b.dataset.month) { S.cursor = new Date(S.cursor.getFullYear(), +b.dataset.month, Math.min(S.cursor.getDate(), 28)); S.view = 'days'; render(true); return; }
    if (b.dataset.year && S.yearsOnly) return pick(b.dataset.year);
    if (b.dataset.year) { S.cursor = new Date(+b.dataset.year, S.cursor.getMonth(), 1); S.view = 'months'; render(true); return; }
    if (b.hasAttribute('data-today')) return pick(S.yearsOnly ? String(new Date().getFullYear()) : iso(new Date()));
    if (b.hasAttribute('data-yearonly')) return pick(String(S.cursor.getFullYear()));
    if (b.hasAttribute('data-clear')) return pick('');
  }

  function onKey(e) {
    if (!S) return;
    const inBody = e.target.closest('.dp-body');
    if (inBody) {
      const c = S.cursor;
      let next = null;
      const step = S.view === 'days' ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 } : { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -3, ArrowDown: 3 };
      if (e.key in step) {
        if (S.view === 'days') next = new Date(c.getFullYear(), c.getMonth(), c.getDate() + step[e.key]);
        else if (S.view === 'months') next = new Date(c.getFullYear(), c.getMonth() + step[e.key], 1);
        else next = new Date(c.getFullYear() + step[e.key], c.getMonth(), 1);
      } else if (S.view === 'days' && (e.key === 'PageUp' || e.key === 'PageDown')) next = addMonths(c, (e.key === 'PageUp' ? -1 : 1) * (e.shiftKey ? 12 : 1));
      else if (S.view === 'days' && e.key === 'Home') next = new Date(c.getFullYear(), c.getMonth(), c.getDate() - c.getDay());
      else if (S.view === 'days' && e.key === 'End') next = new Date(c.getFullYear(), c.getMonth(), c.getDate() + 6 - c.getDay());
      if (next) { e.preventDefault(); S.cursor = next; render(true); return; }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.closest('button')) { e.preventDefault(); e.target.closest('button').click(); }
    }
  }

  document.addEventListener('pointerdown', e => {
    if (S && !S.pop.contains(e.target) && !S.input.closest('.dpick').contains(e.target)) close();
  }, true);
  window.addEventListener('scroll', e => { if (S && !S.pop.contains(e.target)) close(); }, true);
  window.addEventListener('resize', () => close());
  // Escape closes the calendar only, never the dialog around it.
  window.addEventListener('keydown', e => {
    if (!S) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab' && S.pop.contains(document.activeElement)) {
      // Keep focus inside the calendar while it is open (the dialog's own trap is skipped).
      const f = [...S.pop.querySelectorAll('button:not([disabled])')].filter(b => b.tabIndex !== -1);
      const i = f.indexOf(document.activeElement);
      e.preventDefault();
      e.stopPropagation();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    } else if (e.key === 'Tab') close();
  }, true);

  function within(root) {
    if (!root.querySelectorAll) return;
    const fields = 'input[type=date], input[data-datey], input[data-yearpick]';
    if (root.matches && root.matches(fields)) enhance(root);
    root.querySelectorAll(fields).forEach(enhance);
  }
  function start() {
    within(document.body);
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(nd => { if (nd.nodeType === 1) within(nd); }));
      if (S && !document.contains(S.input)) close();
    }).observe(document.body, { childList: true, subtree: true });
  }

  App.views.datepicker = { start, enhance, close };
})(window.App);
