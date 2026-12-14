/* View: Apple-style wheel time picker for <input type="time">.
 * Three scroll wheels (hour, minute, AM/PM) with a centred selection band, 3D-curved rows
 * and snap scrolling; hour and minute wheels loop. The input keeps its 24-hour value (HH:MM),
 * so controllers need no changes. The value updates as a wheel settles.
 * Mouse: scroll, drag, or click a row. Keyboard: Alt+Down/F4 opens; Up/Down (PageUp/PageDown
 * for 5) turn the focused wheel; Left/Right move between wheels; Enter or Done closes;
 * Escape closes without leaving the dialog around it. */
(function (App) {
  'use strict';
  const { esc, uid } = App.core.utils;
  const { icon } = App.views.components;
  const pad = v => String(v).padStart(2, '0');
  const ROW = 36;            // row height (px)
  const VISIBLE = 5;         // rows visible in a wheel
  const HOURS = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const MINUTES = Array.from({ length: 60 }, (_, i) => i);
  const LOOPS = 7;           // copies of a looping wheel; the middle copy is "home"

  function parse(v) {
    const m = /^(\d{2}):(\d{2})/.exec(v || '');
    if (!m) return null;
    const H = +m[1];
    return { h: H % 12 || 12, m: +m[2], pm: H >= 12 };
  }
  const toValue = t => `${pad((t.h % 12) + (t.pm ? 12 : 0))}:${pad(t.m)}`;
  const label = t => `${t.h}:${pad(t.m)} ${t.pm ? 'PM' : 'AM'}`;

  let S = null; // { input, btn, pop, t, empty, wheels }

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
    btn.dataset.name = name;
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
    // Typing in the field turns the open wheels to match.
    input.addEventListener('input', () => {
      if (!S || S.input !== input || S.committing) return;
      const t = parse(input.value);
      if (t) { S.t = t; S.empty = false; S.wheels.forEach(w => w.jumpTo(w.indexOfValue(t), false)); }
    });
  }

  /* ---------- One wheel ---------- */
  function makeWheel(el, values, fmt, loop, key, ariaLabel) {
    const n = values.length;
    const copies = loop ? LOOPS : 1;
    const home = loop ? Math.floor(LOOPS / 2) * n : 0;
    el.innerHTML = `<div class="tw-pad"></div>${Array.from({ length: n * copies }, (_, i) =>
      `<div class="tw-item" data-i="${i}">${esc(fmt(values[i % n]))}</div>`).join('')}<div class="tw-pad"></div>`;
    el.setAttribute('role', 'spinbutton');
    el.setAttribute('aria-label', ariaLabel);
    el.tabIndex = 0;
    const items = [...el.querySelectorAll('.tw-item')];
    let raf = 0, settleTimer = 0, current = -1;

    const w = {
      el, key, values,
      indexOfValue: t => home + values.indexOf(key === 'h' ? t.h : key === 'm' ? t.m : (t.pm ? 'PM' : 'AM')),
      index: () => Math.round(el.scrollTop / ROW),
      value: () => values[((w.index() % n) + n) % n],
      jumpTo(i, smooth) { el.scrollTo({ top: i * ROW, behavior: smooth ? 'smooth' : 'auto' }); paint(); },
      step(k) { w.jumpTo(w.index() + k, true); },
      paint
    };

    // Curve rows like a drum: rotate and fade with distance from the centre band.
    function paint() {
      raf = 0;
      const mid = el.scrollTop / ROW;
      const lo = Math.max(0, Math.floor(mid) - 4), hi = Math.min(items.length - 1, Math.ceil(mid) + 4);
      for (let i = lo; i <= hi; i++) {
        const d = i - mid, ad = Math.min(Math.abs(d), 3.2);
        items[i].style.transform = `rotateX(${(-d * 21).toFixed(2)}deg)`;
        items[i].style.opacity = String(Math.max(0.14, 1 - ad * 0.3).toFixed(3));
      }
      const idx = Math.round(mid);
      if (idx !== current) {
        if (items[current]) items[current].classList.remove('on');
        if (items[idx]) items[idx].classList.add('on');
        current = idx;
        el.setAttribute('aria-valuetext', String(fmt(w.value())));
      }
    }
    function settle() {
      settleTimer = 0;
      if (drag) return;
      const i = w.index();
      if (Math.abs(el.scrollTop - i * ROW) > 1) { el.scrollTo({ top: i * ROW, behavior: 'smooth' }); return; }
      // Loop: quietly move back to the middle copy so the wheel never runs out.
      if (loop && (i < n || i >= n * (copies - 1))) { el.scrollTop = (home + (((i % n) + n) % n)) * ROW; paint(); }
      onSettle(w);
    }
    el.addEventListener('scroll', () => {
      if (!raf) raf = requestAnimationFrame(paint);
      clearTimeout(settleTimer);
      settleTimer = setTimeout(settle, 130);
    }, { passive: true });

    // Mouse drag (touch and trackpads scroll natively).
    let drag = null;
    el.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      drag = { y: e.clientY, top: el.scrollTop, moved: false };
      el.classList.add('dragging');
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', e => {
      if (!drag) return;
      const dy = e.clientY - drag.y;
      if (Math.abs(dy) > 3) drag.moved = true;
      el.scrollTop = drag.top - dy;
    });
    const endDrag = e => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      el.classList.remove('dragging');
      if (moved) { settle(); return; }
      // A click (no drag) on a row turns the wheel to it.
      const it = document.elementFromPoint(e.clientX, e.clientY)?.closest('.tw-item');
      if (it && el.contains(it)) w.jumpTo(+it.dataset.i, true);
    };
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);
    el.addEventListener('click', e => {
      // Non-mouse clicks (keyboard-less touch taps)
      if (e.pointerType === 'mouse') return;
      const it = e.target.closest('.tw-item');
      if (it) w.jumpTo(+it.dataset.i, true);
    });
    return w;
  }

  function onSettle() {
    if (!S) return;
    const [hw, mw, pw] = S.wheels;
    S.t = { h: hw.value(), m: mw.value(), pm: pw.value() === 'PM' };
    S.empty = false;
    commit(toValue(S.t));
    S.pop.querySelector('.tw-title').textContent = label(S.t);
  }

  function open(input, btn, focus) {
    close();
    const cur = parse(input.value);
    const pop = document.createElement('div');
    pop.className = 'dp-pop tw-pop';
    pop.id = uid('tp');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', btn.getAttribute('aria-label'));
    document.body.appendChild(pop);
    const t = cur || { h: 9, m: 0, pm: false };
    S = { input, btn, pop, t, empty: !cur, wheels: [] };
    pop.innerHTML = `
      <div class="tw-head">
        <button type="button" class="tw-link muted" data-clear>Clear</button>
        <span class="tw-title" aria-live="polite">${cur ? esc(label(t)) : esc(btn.dataset.name || 'Time')}</span>
        <button type="button" class="tw-link strong" data-done>Done</button>
      </div>
      <div class="tw-body" style="--row:${ROW}px;--rows:${VISIBLE}">
        <div class="tw-band" aria-hidden="true"></div>
        <div class="tw-wheel tw-h"></div><div class="tw-colon" aria-hidden="true">:</div>
        <div class="tw-wheel tw-m"></div>
        <div class="tw-wheel tw-p"></div>
      </div>`;
    const body = pop.querySelector('.tw-body');
    S.wheels = [
      makeWheel(body.querySelector('.tw-h'), HOURS, v => v, true, 'h', 'Hour'),
      makeWheel(body.querySelector('.tw-m'), MINUTES, pad, true, 'm', 'Minute'),
      makeWheel(body.querySelector('.tw-p'), ['AM', 'PM'], v => v, false, 'p', 'AM or PM')
    ];
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-controls', pop.id);
    input.closest('.tpick').classList.add('open');
    S.wheels.forEach(w => w.jumpTo(w.indexOfValue(t), false));
    place();
    if (focus) S.wheels[0].el.focus({ preventScroll: true });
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
    S.committing = true;
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    S.committing = false;
  }

  function done() {
    if (!S) return;
    if (S.empty) commit(toValue(S.t));
    close(true);
  }

  function onClick(e) {
    const b = e.target.closest('button');
    if (!b || !S) return;
    if (b.hasAttribute('data-clear')) { commit(''); return close(true); }
    if (b.hasAttribute('data-done')) return done();
  }

  function onKey(e) {
    if (!S) return;
    const wi = S.wheels.findIndex(w => w.el === e.target);
    if (wi < 0) { if (e.key === 'Enter' && e.target.closest('button')) { e.preventDefault(); e.target.closest('button').click(); } return; }
    const w = S.wheels[wi];
    const steps = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 };
    if (e.key in steps) { e.preventDefault(); w.step(steps[e.key]); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      S.wheels[(wi + (e.key === 'ArrowRight' ? 1 : -1) + S.wheels.length) % S.wheels.length].el.focus();
    } else if (e.key === 'Enter') { e.preventDefault(); done(); }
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
      const f = [...S.pop.querySelectorAll('button, .tw-wheel')];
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
