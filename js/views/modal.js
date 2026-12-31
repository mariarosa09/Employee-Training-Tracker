/* View: modal dialogs, confirmations and generic form dialogs. */
(function (App) {
  'use strict';
  const { $, $$, uid, esc, validDateOrYear, yearOf } = App.core.utils;
  const { PHOTO_MAX_PX } = App.core.constants;
  const { icon, optionList, toast, otpBoxes } = App.views.components;

  /* ---------- Modal ---------- */
  const modalStack = [];
  /** locked: only the dialog's own buttons close it (no X, no Escape). */
  function open({ title, body, footer = '', size = '', onClose, locked = false }) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-backdrop';
    const hid = uid('mh');
    wrap.innerHTML = `
      <div class="modal ${size ? 'modal-' + size : ''}" role="dialog" aria-modal="true" aria-labelledby="${hid}" tabindex="-1">
        <div class="modal-head"><h2 id="${hid}">${esc(title)}</h2>
          ${locked ? '' : `<button type="button" class="icon-btn" data-close aria-label="Close">${icon('x')}</button>`}</div>
        <div class="modal-body">${body}</div>
        ${footer ? `<div class="modal-foot">${footer}</div>` : ''}
      </div>`;
    $('#modalRoot').appendChild(wrap);
    document.body.classList.add('modal-open');
    const prevFocus = document.activeElement;
    let closed = false;
    const m = {
      el: wrap, locked,
      close() {
        if (closed) return;
        closed = true;
        wrap.remove();
        const i = modalStack.indexOf(m);
        if (i >= 0) modalStack.splice(i, 1);
        if (!modalStack.length) document.body.classList.remove('modal-open');
        if (prevFocus && prevFocus.focus && document.contains(prevFocus)) prevFocus.focus();
        if (onClose) onClose();
      }
    };
    $$('[data-close]', wrap).forEach(b => b.addEventListener('click', () => m.close()));
    modalStack.push(m);
    setTimeout(() => {
      const f = wrap.querySelector('[autofocus], .modal-body input:not([type=hidden]):not([type=file]):not([type=checkbox]), .modal-body .cselect-btn, .modal-body textarea, [data-ok], .modal-foot .btn-primary');
      if (f) f.focus();
    }, 30);
    return m;
  }
  // Escape closes the top dialog; Tab stays inside it (modal focus trap, WCAG 2.4.3).
  document.addEventListener('keydown', e => {
    if (!modalStack.length) return;
    const top = modalStack[modalStack.length - 1];
    if (e.key === 'Escape') { if (!top.locked) top.close(); return; }
    if (e.key !== 'Tab') return;
    const dialog = top.el.querySelector('.modal');
    const focusables = $$('a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', dialog)
      .filter(el => el.offsetParent !== null || el === document.activeElement);
    if (!focusables.length) { e.preventDefault(); dialog.focus(); return; }
    const first = focusables[0], last = focusables[focusables.length - 1];
    if (!dialog.contains(document.activeElement)) { e.preventDefault(); (e.shiftKey ? last : first).focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  function confirm({ title = 'Please confirm', message, confirmLabel = 'Confirm', danger = false }) {
    return new Promise(resolve => {
      let answered = false;
      const m = open({
        title, size: 'sm',
        body: `<div class="confirm-msg">${message}</div>`,
        footer: `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
                 <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(confirmLabel)}</button>`,
        onClose() { if (!answered) resolve(false); }
      });
      m.el.querySelector('[data-ok]').addEventListener('click', () => { answered = true; m.close(); resolve(true); });
    });
  }

  /* ---------- Form fields ----------
   * Field schema: { key, label, type?, required?, full?, placeholder?, help?, options?, blank?,
   *                 suggestions?, default?, rows?, showIf?(data), validate?(value, data) }
   * type 'custom' shows ready-made markup (html); its value is handled by the caller in onReady.
   * type 'year' is a four-digit year with a year picker.
   * type 'category' is a text input that suggests `options` (the category list); a new name can be typed.
   */
  const photoPreview = val => App.core.utils.photoSrc(val) ? `<img class="avatar avatar-xl" src="${esc(App.core.utils.photoSrc(val))}" alt="Profile picture preview">` : `<span class="avatar avatar-xl avatar-empty">${icon('user')}</span>`;
  function fieldHTML(f, value) {
    const id = 'f_' + f.key;
    const val = value == null || value === '' ? (f.default ?? '') : value;
    const ph = f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : '';
    const req = f.required ? ' aria-required="true"' : '';
    if (f.type === 'custom') return `<div class="field field-custom${f.full ? ' full' : ''}" data-field="${f.key}"><span class="field-title">${esc(f.label)}</span>${f.html}</div>`;
    let control;
    switch (f.type) {
      case 'textarea':
        control = `<textarea id="${id}" name="${f.key}" rows="${f.rows || 3}"${ph}${req}>${esc(val)}</textarea>`;
        break;
      case 'select': {
        const opts = typeof f.options === 'function' ? f.options() : f.options;
        control = `<select id="${id}" name="${f.key}"${req}>${optionList(opts, val, f.blank)}</select>`;
        break;
      }
      case 'category': {
        control = `<input id="${id}" name="${f.key}" type="text" value="${esc(val)}" placeholder="Choose or type a category"${req} list="${id}_dl">
          <datalist id="${id}_dl">${(f.options || []).map(c => `<option value="${esc(c)}"></option>`).join('')}</datalist>`;
        break;
      }
      case 'photo':
        control = `<div class="photo-field">
            <div class="photo-preview" data-preview>${photoPreview(val)}</div>
            <div class="photo-actions">
              <label class="btn btn-secondary btn-sm file-btn">${icon('upload')}<span>Upload or choose photo</span><input type="file" accept="image/*" data-photo-input class="visually-hidden-input"></label>
              <button type="button" class="btn btn-ghost btn-sm" data-photo-remove ${val ? '' : 'hidden'}>Use initials instead</button>
              <p class="help">${f.help || 'JPG, PNG or WebP. Resized automatically to save storage.'}</p>
            </div>
            <input type="hidden" name="${f.key}" value="${esc(val)}">
          </div>`;
        break;
      case 'otp': // the 6-digit code from an email, one box per digit (same as on the log-in screens)
        control = otpBoxes(id, `${req}${f.help ? ` aria-describedby="${id}_help"` : ''}`);
        break;
      case 'datey':
        control = `<input id="${id}" name="${f.key}" type="text" inputmode="numeric" data-datey autocomplete="off" value="${esc(val)}" placeholder="${esc(f.placeholder || 'YYYY or YYYY-MM-DD')}"${req}>`;
        break;
      case 'year':
        control = `<input id="${id}" name="${f.key}" type="text" inputmode="numeric" maxlength="4" data-yearpick autocomplete="off" value="${esc(yearOf(val))}" placeholder="YYYY"${req}>`;
        break;
      default: {
        const hasList = f.suggestions && f.suggestions.length;
        control = `<input id="${id}" name="${f.key}" type="${f.type || 'text'}"${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''} value="${esc(val)}"${ph}${req}${hasList ? ` list="${id}_dl"` : ''}${f.type === 'password' ? ' autocapitalize="off" spellcheck="false"' : ''}>` +
          (hasList ? `<datalist id="${id}_dl">${f.suggestions.map(s => `<option value="${esc(s)}"></option>`).join('')}</datalist>` : '');
        // Passwords get the same show/hide eye as on the log-in screens.
        if (f.type === 'password') control = `<div class="pw-field">${control}<button type="button" class="icon-btn" data-reveal="${id}" aria-label="Show ${esc(f.label.toLowerCase())}" aria-pressed="false">${icon('eye')}</button></div>`;
      }
    }
    return `<div class="field${f.full ? ' full' : ''}" data-field="${f.key}">
      <label for="${id}">${esc(f.label)}${f.required ? ' <span class="req" aria-hidden="true">*</span>' : ''}</label>
      ${control}${f.help && f.type !== 'photo' ? `<p class="help" id="${id}_help">${f.help}</p>` : ''}</div>`;
  }
  function readFields(form, fields) {
    const d = {};
    fields.forEach(f => {
      const el = form.elements[f.key];
      if (!el) return;
      const v = el.value;
      d[f.key] = typeof v === 'string' && f.type !== 'password' ? v.trim() : v;
    });
    return d;
  }
  function validateFields(fields, d) {
    for (const f of fields) {
      if (f.showIf && !f.showIf(d)) continue;
      const v = d[f.key];
      if (f.required && !v) return { key: f.key, msg: `${f.label} is required.` };
      if (v && f.type === 'datey' && !validDateOrYear(v)) return { key: f.key, msg: `${f.label}: enter a year (e.g. 2025) or a full date (e.g. 2025-03-14).` };
      if (v && f.type === 'year' && !/^(19|20)\d{2}$/.test(v)) return { key: f.key, msg: `${f.label}: enter a four-digit year, e.g. 2016.` };
      if (v && f.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { key: f.key, msg: 'Enter a valid email address.' };
      if (f.validate) { const msg = f.validate(v, d); if (msg) return { key: f.key, msg }; }
    }
    return null;
  }
  /** Read an image file and return a resized JPEG data URL; square: crop the middle to a square (profile pictures). */
  function readImage(file, { max = PHOTO_MAX_PX, square = false } = {}) {
    return new Promise((resolve, reject) => {
      if (!file.type.startsWith('image/')) return reject(new Error('Please choose an image file.'));
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('That image could not be read.'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('That image could not be read.'));
        img.onload = () => {
          const side = Math.min(img.width, img.height);
          const sw = square ? side : img.width, sh = square ? side : img.height;
          const s = Math.min(1, max / Math.max(sw, sh));
          const cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(sw * s));
          cv.height = Math.max(1, Math.round(sh * s));
          const ctx = cv.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, cv.width, cv.height);
          ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, cv.width, cv.height);
          resolve(cv.toDataURL('image/jpeg', 0.84));
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }
  function wireFields(form, fields) {
    form.addEventListener('click', ev => {
      const b = ev.target.closest('[data-reveal]');
      if (!b) return;
      const input = document.getElementById(b.dataset.reveal), shown = input.type === 'password';
      input.type = shown ? 'text' : 'password';
      b.innerHTML = icon(shown ? 'eyeOff' : 'eye');
      b.setAttribute('aria-pressed', String(shown));
      b.setAttribute('aria-label', b.getAttribute('aria-label').replace(/^(Show|Hide)/, shown ? 'Hide' : 'Show'));
    });
    $$('.photo-field', form).forEach(pf => {
      const hidden = pf.querySelector('input[type=hidden]');
      const prev = pf.querySelector('[data-preview]');
      const rm = pf.querySelector('[data-photo-remove]');
      pf.querySelector('[data-photo-input]').addEventListener('change', async ev => {
        const file = ev.target.files[0];
        if (!file) return;
        try {
          const data = await readImage(file);
          hidden.value = data;
          prev.innerHTML = photoPreview(data);
          rm.hidden = false;
        } catch (err) { toast(err.message, 'error'); }
        ev.target.value = '';
      });
      rm.addEventListener('click', () => { hidden.value = ''; prev.innerHTML = photoPreview(''); rm.hidden = true; });
    });
    const toggle = () => {
      const d = readFields(form, fields);
      fields.forEach(f => {
        if (!f.showIf) return;
        const w = form.querySelector(`[data-field="${f.key}"]`);
        if (w) w.hidden = !f.showIf(d);
      });
    };
    form.addEventListener('change', toggle);
    toggle();
  }

  /**
   * Generic form dialog. onSubmit(data, modal) may return an error (string or {key,msg}),
   * false to keep the dialog open, or anything else to close it.
   * `resolveCategory(name)` (optional) maps typed category names to stored ones.
   * `exists()` (optional) is false once the edited record is gone, e.g. deleted in another tab.
   */
  function form({ title, fields, values = {}, submitLabel = 'Save', danger = false, size = '', intro = '', onSubmit, onReady, resolveCategory, exists }) {
    const body = `<form class="form" novalidate>
        ${intro ? `<div class="form-intro">${intro.startsWith('<p') ? intro : `<p>${intro}</p>`}</div>` : ''}
        <div class="form-grid">${fields.map(f => fieldHTML(f, values[f.key])).join('')}</div>
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="visually-hidden-input" tabindex="-1" aria-hidden="true">Submit</button>
      </form>`;
    const footer = `<button type="button" class="btn btn-ghost" data-close>Cancel</button>
      <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-submit>${esc(submitLabel)}</button>`;
    const m = open({ title, body, footer, size });
    const formEl = m.el.querySelector('form');
    const errEl = formEl.querySelector('.form-error');
    wireFields(formEl, fields);
    if (onReady) onReady(formEl, m);
    const showErr = err => {
      const e = typeof err === 'string' ? { msg: err } : err;
      $$('.field.invalid', formEl).forEach(x => x.classList.remove('invalid'));
      errEl.textContent = e.msg;
      errEl.hidden = false;
      if (e.key) {
        const w = formEl.querySelector(`[data-field="${e.key}"]`);
        if (w) { w.classList.add('invalid'); const c = w.querySelector('input:not([type=hidden]),.cselect-btn,select,textarea'); if (c) c.focus(); }
      }
    };
    // The red error outline goes once the person edits that field.
    formEl.addEventListener('input', e => { const w = e.target.closest && e.target.closest('.field.invalid'); if (w) w.classList.remove('invalid'); });
    let busy = false;
    const submit = async () => {
      if (busy) return;
      const data = readFields(formEl, fields);
      const err = validateFields(fields, data);
      if (err) return showErr(err);
      if (exists && !exists()) return showErr('This record was deleted in another tab, so it can no longer be changed.');
      busy = true;
      try {
        if (resolveCategory) fields.forEach(f => { if (f.type === 'category' && data[f.key]) data[f.key] = resolveCategory(data[f.key]); });
        const r = await onSubmit(data, m);
        if (r && (typeof r === 'string' || r.msg)) showErr(r);
        else if (r !== false) m.close();
      } catch (e) { showErr(e.message || String(e)); } finally { busy = false; }
    };
    formEl.addEventListener('submit', e => { e.preventDefault(); submit(); });
    m.el.querySelector('[data-submit]').addEventListener('click', submit);
    return m;
  }

  App.views.modal = { open, confirm, form, readImage };
})(window.App);
