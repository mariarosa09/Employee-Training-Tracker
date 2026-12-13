/* View: custom time popup for <input type="time">, styled like the date picker.
 * The input keeps its 24-hour value (HH:MM), so controllers need no changes.
 * Popup: a large readout, hour / minute / AM-PM columns, quick picks, and Now / Clear / Done.
 * Keyboard: Alt+Down/F4 opens; Up/Down move within a column; Left/Right switch columns;
 * Enter or Done closes; Escape closes without leaving the dialog around it. */
(function (App) {
  'use strict';
  const { esc, uid } = App.core.utils;
  const { icon } = App.views.components;
  const pad = v => String(v).padStart(2, '0');
  const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
  const QUICK = [['08:00', '8:00 AM'], ['09:00', '9:00 AM'], ['13:00', '1:00 PM'], ['17:00', '5:00 PM']];

  function parse(v) {
    const m = /^(\d{2}):(\d{2})/.exec(v || '');
    if (!m) return null;
    const H = +m[1];
    return { h: H % 12 || 12, m: +m[2], pm: H >= 12 };
  }
  const toValue = t => `${pad((t.h % 12) + (t.pm ? 12 : 0))}:${pad(t.m)}`;
  const label = t => `${t.h}:${pad(t.m)} ${t.pm ? 'PM' : 'AM'}`;

  let S = null; // { input, btn, pop, t, empty }

  function labelFor(input) {
    if (input.getAttribute('aria-label')) return input.getAttribute('aria-label');
    const lab = input.id && document.querySelector(`label[for="${CSS.escape(input.id)}"]`);
    if (lab) return lab.textContent.replace('*', '').trim();
    const wrap = input.closest('label');
    return wrap ? (wrap.querySelector('span') || wrap).textContent.trim() : '';
  }

  function enhance(input) {
    if (input.dataset.tp) return;
    input.dataset.tp = '1';
    const wrap = document.createElement('div');
    wrap.className = 'dpick tpick';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'dpick-btn';
    const name = labelFor(input);
    btn.setAttribute('aria-label', name ? `Choose time: ${name}` : 'Choose time');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = icon('clock');
    wrap.appendChild(btn);
    btn.addEventListener('click', e => { e.preventDefault(); if (S && S.input === input) return close(true); open(input, btn, true); });
    input.addEventListener('keydown', e => {
      if ((e.altKey && e.key === 'ArrowDown') || e.key === 'F4') { e.preventDefault(); open(input, btn, true); }
    });
    input.addEventListener('click', () => { if (!S || S.input !== input) open(input, btn, false); });
    // Typing in the field keeps an open popup in step.
    input.addEventListener('input', () => {
      if (!S || S.input !== input) return;
      const t = parse(input.value);
      S.t = t || S.t; S.empty = !t; render(); scrollSelected(false);
    });
  }

  function open(input, btn, focus) {
    close();
    const cur = parse(input.value);
    const pop = document.createElement('div');
    pop.className = 'dp-pop tp-pop';
    pop.id = uid('tp');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', btn.getAttribute('aria-label'));
    document.body.appendChild(pop);
    S = { input, btn, pop, t: cur || { h: 9, m: 0, pm: false }, empty: !cur };
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', pop.id);
    input.closest('.tpick').classList.add('open');
    render();
    place();
    scrollSelected(false);
    if (focus) (pop.querySelector('.tp-col [aria-selected="true"]') || pop.querySelector('.tp-col button')).focus({ preventScroll: true });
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
    const w = input.closest('.tpick'); if (w) w.classList.remove('open');
    pop.classList.add('closing');
    setTimeout(() => pop.remove(), 120);
    if (focusInput && document.contains(input)) input.focus();
  }

  function commit(value) {
    const { input } = S;
    if (input.value === value) return;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const col = (name, aria, items) => `<div class="tp-col" role="listbox" aria-label="${aria}" data-col="${name}">${items.join('')}</div>`;
  const opt = (on, attrs, text, aria) => `<button type="button" role="option" class="tp-opt${on ? ' sel' : ''}" aria-selected="${on}" tabindex="${on ? 0 : -1}" ${attrs} aria-label="${esc(aria)}">${text}</button>`;

  function render() {
    const { pop, t, empty } = S;
    const on = !empty;
    const minutes = MINUTES.includes(t.m) ? MINUTES : [...MINUTES, t.m].sort((a, b) => a - b);
    pop.innerHTML = `
      <div class="tp-readout${empty ? ' empty' : ''}" aria-live="polite">
        <span class="tp-ico">${icon('clock')}</span>
        <span class="tp-time">${empty ? 'No time set' : `${t.h}<i>:</i>${pad(t.m)}`}</span>
        ${empty ? '' : `<span class="tp-mer">${t.pm ? 'PM' : 'AM'}</span>`}
      </div>
      <div class="tp-cols">
        <div class="tp-colwrap"><span class="tp-colhead">Hour</span>${col('h', 'Hour', HOURS.map(h => opt(on && t.h === h, `data-h="${h}"`, h, `${h} o’clock`)))}</div>
        <div class="tp-colwrap"><span class="tp-colhead">Minute</span>${col('m', 'Minute', minutes.map(m => opt(on && t.m === m, `data-m="${m}"`, pad(m), `${m} minutes`)))}</div>
        <div class="tp-colwrap tp-ampm"><span class="tp-colhead">&nbsp;</span>${col('p', 'AM or PM', [opt(on && !t.pm, 'data-p="am"', 'AM', 'AM'), opt(on && t.pm, 'data-p="pm"', 'PM', 'PM')])}</div>
      </div>
      <div class="tp-quick" role="group" aria-label="Common times">${QUICK.map(([v, l]) => `<button type="button" class="tp-chip${!empty && toValue(t) === v ? ' on' : ''}" data-quick="${v}">${l}</button>`).join('')}</div>
      <div class="dp-foot">
        <button type="button" class="dp-link" data-now>Now</button>
        <button type="button" class="dp-link muted" data-clear>Clear</button>
        <button type="button" class="btn btn-primary btn-sm tp-done" data-done>Done</button>
      </div>`;
  }

  function scrollSelected(smooth) {
    S.pop.querySelectorAll('.tp-col').forEach(c => {
      const s = c.querySelector('.sel'); if (!s) return;
      c.scrollTo({ top: s.offsetTop - c.clientHeight / 2 + s.offsetHeight / 2, behavior: smooth ? 'smooth' : 'auto' });
    });
  }

  function set(patch, focusSel) {
    const colName = focusSel && focusSel.closest('.tp-col') && focusSel.closest('.tp-col').dataset.col;
    Object.assign(S.t, patch);
    S.empty = false;
    commit(toValue(S.t));
    const scrolls = [...S.pop.querySelectorAll('.tp-col')].map(c => c.scrollTop);
    render();
    S.pop.querySelectorAll('.tp-col').forEach((c, i) => { c.scrollTop = scrolls[i]; });
    scrollSelected(true);
    if (colName) { const f = S.pop.querySelector(`.tp-col[data-col="${colName}"] .sel`); if (f) f.focus({ preventScroll: true }); }
  }

  function onClick(e) {
    const b = e.target.closest('button');
    if (!b || !S) return;
    if (b.dataset.h) return set({ h: +b.dataset.h }, b);
    if (b.dataset.m) return set({ m: +b.dataset.m }, b);
    if (b.dataset.p) return set({ pm: b.dataset.p === 'pm' }, b);
    if (b.dataset.quick) { set(parse(b.dataset.quick)); return close(true); }
    if (b.hasAttribute('data-now')) { const d = new Date(); set(parse(`${pad(d.getHours())}:${pad(d.getMinutes())}`)); return close(true); }
    if (b.hasAttribute('data-clear')) { commit(''); return close(true); }
    if (b.hasAttribute('data-done')) { if (S.empty) commit(toValue(S.t)); return close(true); }
  }

  function onKey(e) {
    if (!S) return;
    const c = e.target.closest('.tp-col');
    if (!c) { if (e.key === 'Enter' && e.target.closest('button')) { e.preventDefault(); e.target.closest('button').click(); } return; }
    const opts = [...c.querySelectorAll('.tp-opt')];
    const i = opts.indexOf(e.target.closest('.tp-opt'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length];
      n.click();
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const cols = [...S.pop.querySelectorAll('.tp-col')];
      const nc = cols[(cols.indexOf(c) + (e.key === 'ArrowRight' ? 1 : -1) + cols.length) % cols.length];
      (nc.querySelector('.sel') || nc.querySelector('.tp-opt')).focus();
    } else if (e.key === 'Enter') { e.preventDefault(); if (S.empty) commit(toValue(S.t)); close(true); }
    else if (e.key === ' ') { e.preventDefault(); e.target.closest('button').click(); }
  }

  document.addEventListener('pointerdown', e => {
    if (S && !S.pop.contains(e.target) && !S.input.closest('.tpick').contains(e.target)) close();
  }, true);
  window.addEventListener('scroll', e => { if (S && !S.pop.contains(e.target)) close(); }, true);
  window.addEventListener('resize', () => close());
  window.addEventListener('keydown', e => {
    if (!S) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); }
    else if (e.key === 'Tab' && S.pop.contains(document.activeElement)) {
      const f = [...S.pop.querySelectorAll('button')].filter(b => b.tabIndex !== -1);
      const i = f.indexOf(document.activeElement);
      e.preventDefault(); e.stopPropagation();
      f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
    } else if (e.key === 'Tab') close();
  }, true);

  function within(root) {
    if (!root.querySelectorAll) return;
    if (root.matches && root.matches('input[type=time]')) enhance(root);
    root.querySelectorAll('input[type=time]').forEach(enhance);
  }
  function start() {
    within(document.body);
    new MutationObserver(muts => {
      muts.forEach(m => m.addedNodes.forEach(nd => { if (nd.nodeType === 1) within(nd); }));
      if (S && !document.contains(S.input)) close();
    }).observe(document.body, { childList: true, subtree: true });
  }

  App.views.timepicker = { start, enhance, close, label };
})(window.App);
