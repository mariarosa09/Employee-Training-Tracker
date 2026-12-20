/* Controller: create, unlock and recover the encrypted records, and lock them again. */
(function (App) {
  'use strict';
  const { $ } = App.core.utils;
  const IDLE_MINUTES = 15, NOTE_KEY = 'etrt.locked';
  const Vault = App.models.vault, Store = App.models.store, V = App.views;
  const toast = (...a) => V.components.toast(...a);

  const root = $('#gate'), appEl = $('.app');
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('etrt') : null;
  const tell = msg => { if (channel) channel.postMessage(msg); };
  let onOpen = null, leaving = false;

  /** A fresh page keeps no records and no key in memory. */
  function reload(note) {
    leaving = true;
    try { if (note) sessionStorage.setItem(NOTE_KEY, note); } catch (e) { /* storage blocked */ }
    location.reload();
  }

  /* ---------- Forms ---------- */
  const problem = (field, msg) => Object.assign(new Error(msg), { field });
  const wrongSecret = (field, msg) => e => { throw e instanceof Vault.WrongSecret ? problem(field, msg) : e; };

  function showError(form, msg, name) {
    const el = $('.gate-error', form);
    el.textContent = msg; el.hidden = !msg;
    form.querySelectorAll('[aria-invalid]').forEach(i => i.removeAttribute('aria-invalid'));
    const input = name && form.elements[name];
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); input.select(); }
  }
  /** Run a form's action with its button disabled; errors that name a field appear in the form. */
  async function submit(form, work) {
    const b = $('[type=submit]', form), label = b.textContent;
    if (b.disabled) return;
    showError(form, '');
    b.disabled = true; b.textContent = 'Please wait'; form.setAttribute('aria-busy', 'true');
    try { await work(form); } catch (e) {
      if (e.field) showError(form, e.message, e.field);
      else showError(form, 'Something went wrong while reading or saving the records. Reload the page and try again.');
    } finally { b.disabled = false; b.textContent = label; form.removeAttribute('aria-busy'); }
  }
  function newPassword(form) {
    const p = form.elements.password.value, bad = Vault.passwordProblem(p);
    if (bad) throw problem('password', bad);
    if (p !== form.elements.confirm.value) throw problem('confirm', 'The two passwords are not the same.');
    return p;
  }

  /* ---------- Screens ---------- */
  function show(html) {
    root.innerHTML = html;
    root.hidden = false; appEl.hidden = true;
    App.controllers.router.syncTheme();
    const first = $('.gate-bar input:not([readonly])', root);
    if (first && matchMedia('(pointer: fine)').matches) first.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function open() {
    root.hidden = true; root.innerHTML = ''; appEl.hidden = false;
    watchIdle();
    onOpen();
  }

  const actions = {
    async create(form) {
      const password = newPassword(form), old = Store.readOld();
      const text = Store.begin(old && old.data, !!form.elements.samples && form.elements.samples.checked);
      let key;
      try { key = await Vault.create(password, text); } catch (e) {
        if (await Vault.exists()) return reload('A password was already created in another tab.');
        throw e;
      }
      if (!old || old.data) Store.dropOld();
      tell('created');
      open();
      GateController.showRecoveryKey(key, true);
      if (old && old.unreadable) toast('Older records in this browser could not be read, so they were left as they are.', 'warn', 8000);
    },
    async unlock(form) {
      const p = form.elements.password.value;
      if (!p) throw problem('password', 'Enter your password.');
      Store.open(await Vault.unlock(p).catch(wrongSecret('password', 'That password is not correct.')));
      open();
    },
    async recover(form) {
      const key = form.elements.key.value;
      if (!key.trim()) throw problem('key', 'Enter your recovery key.');
      const password = newPassword(form);
      const text = await Vault.unlock(key, 'rec').catch(wrongSecret('key', 'That recovery key is not correct.'));
      await Vault.setPassword(key, 'rec', password);
      Store.open(text);
      open();
      toast('Your new password is set. The recovery key still works.', 'success', 6000);
    }
  };

  root.addEventListener('submit', e => { e.preventDefault(); submit(e.target, actions[e.target.dataset.gate]); });
  root.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.action === 'theme') App.controllers.router.toggleTheme();
    if (b.dataset.reveal) {
      const input = document.getElementById(b.dataset.reveal), reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(reveal));
    }
    if (b.dataset.goto) {
      const s = document.getElementById(b.dataset.goto);
      s.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      s.focus({ preventScroll: true });
    }
    if (b.dataset.show) show(V.gate[b.dataset.show]());
    if ('erase' in b.dataset && await V.modal.confirm({
      title: 'Erase all records?', danger: true, confirmLabel: 'Erase everything',
      message: '<p>This permanently deletes every employee, training course and attendance record in this browser.</p><p>If you have a backup file, you can restore it afterwards with the password it was made with.</p>'
    })) { await Vault.erase(); tell('erased'); reload(); }
  });

  /* ---------- Locking ---------- */
  let lastActive = Date.now(), lastTold = 0, warned = false;
  function watchIdle() {
    const active = () => {
      lastActive = Date.now(); warned = false;
      if (lastActive - lastTold > 20000) { lastTold = lastActive; tell('active'); } // working in one tab keeps the others open
    };
    active();
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(t => window.addEventListener(t, active, { passive: true, capture: true }));
    const check = () => {
      const minutes = (Date.now() - lastActive) / 60000;
      if (leaving) return;
      if (minutes >= IDLE_MINUTES) GateController.lock(`Locked after ${IDLE_MINUTES} minutes without activity.`);
      else if (minutes >= IDLE_MINUTES - 1 && !warned) { warned = true; toast('The app locks in one minute. Move the mouse or press a key to stay.', 'warn', 8000); }
    };
    setInterval(check, 10000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  }

  const takeOver = () => App.controllers.state.keepDrafts(() => Store.reload());
  if (channel) channel.onmessage = async ({ data }) => {
    if (leaving) return;
    if (data === 'erased' || (data === 'created' && !Vault.isOpen())) return reload();
    if (!Vault.isOpen() || !Store.db) return;
    if (data === 'active') { lastActive = Date.now(); warned = false; }
    if (data === 'lock') return GateController.lock('', true);
    if (data !== 'saved') return;
    try { await takeOver(); } catch (e) { return; }
    if (leaving) return;
    App.controllers.router.route();
    toast('Data was updated in another tab.', 'info');
  };

  const GateController = {
    /** True while the page reloads on purpose, so it does not ask about unsaved changes. */
    isLeaving: () => leaving,
    tellSaved: () => tell('saved'),

    /** Show the right screen; `started` runs once, when the records are open. */
    async start(started) {
      onOpen = started;
      // Inside another site's page, clicks could be hijacked, so nothing is offered to click there.
      if (window.top !== window.self) return show(V.gate.unsupported('For your safety, this app does not run inside another page. Open it in its own browser tab.'));
      const blocked = 'This browser blocks the storage the app needs. Try a normal window instead of a private one, or another browser.';
      if (!Vault.supported()) return show(V.gate.unsupported(window.isSecureContext ? blocked : 'Encryption only works on a secure address. Open the site with https:// at the start of its address.'));
      let exists;
      try { exists = await Vault.exists(); } catch (e) { return show(V.gate.unsupported(blocked)); }
      if (exists) {
        let note = '';
        try { note = sessionStorage.getItem(NOTE_KEY) || ''; sessionStorage.removeItem(NOTE_KEY); } catch (e) { /* storage blocked */ }
        return show(V.gate.unlock(note));
      }
      const old = Store.readOld();
      show(V.gate.welcome({ old: old && old.data ? { employees: old.data.employees.length, courses: old.data.courses.length } : null }));
    },

    /** Lock every tab. Attendance marks that are not saved yet are kept, encrypted, and come back after unlocking. */
    async lock(note = '', fromOtherTab = false) {
      if (leaving) return;
      leaving = true;
      try {
        if (App.controllers.state.hasUnsavedDrafts()) {
          if (fromOtherTab) await takeOver(); // marks the other tab has just put away
          App.controllers.state.holdDrafts();
          await Store.save(true);
        }
        while (Store.pending) await new Promise(r => setTimeout(r, 50));
      } catch (e) { /* locking matters more than the unsaved marks */ }
      if (!fromOtherTab) tell('lock');
      reload(note);
    },

    /** Show a new recovery key until the user confirms it is saved. */
    showRecoveryKey(key, first) {
      const m = V.modal.open({
        title: 'Save Your Recovery Key', size: 'md', locked: true, body: V.gate.recoveryKey(key),
        footer: `<button type="button" class="btn btn-primary" data-key-done disabled>${first ? 'Open My Records' : 'Done'}</button>`
      });
      const done = $('[data-key-done]', m.el);
      $('[data-key-saved]', m.el).addEventListener('change', e => { done.disabled = !e.target.checked; });
      done.addEventListener('click', () => m.close());
      $('[data-key-copy]', m.el).addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(key); toast('Recovery key copied.'); } catch (e) { toast('The key could not be copied. Select it and copy it yourself.', 'warn'); }
      });
      $('[data-key-save]', m.el).addEventListener('click', () => V.print.download('training-tracker-recovery-key.txt',
        `Training Record and Resume Tracker\nRecovery key: ${key}\n\nAnyone who has this key together with your computer or a backup file can open the records. Keep it somewhere safe.\n`, 'text/plain'));
    },

    changePassword() {
      const field = (key, label, autocomplete, more) => ({ key, label, type: 'password', autocomplete, required: true, full: true, ...more });
      V.modal.form({
        title: 'Change Password', size: 'sm', submitLabel: 'Change Password',
        fields: [field('current', 'Current password', 'current-password'),
          field('next', 'New password', 'new-password', { help: `At least ${Vault.MIN_PASSWORD} characters.`, validate: v => Vault.passwordProblem(v) }),
          field('confirm', 'Confirm new password', 'new-password', { validate: (v, d) => (v !== d.next ? 'The two passwords are not the same.' : '') })],
        async onSubmit(d) {
          try { await Vault.setPassword(d.current, 'pw', d.next); } catch (e) {
            if (e instanceof Vault.WrongSecret) return { key: 'current', msg: 'That password is not correct.' };
            throw e;
          }
          toast('Password changed. Older backup files still open with the old password.', 'success', 6000);
        }
      });
    },
    newRecoveryKey() {
      V.modal.form({
        title: 'New Recovery Key', size: 'sm', submitLabel: 'Create New Key', intro: 'The current recovery key stops working for the records in this browser.',
        fields: [{ key: 'current', label: 'Password', type: 'password', autocomplete: 'current-password', required: true, full: true }],
        async onSubmit(d) {
          let key;
          try { key = await Vault.replaceRecovery(d.current); } catch (e) {
            if (e instanceof Vault.WrongSecret) return { key: 'current', msg: 'That password is not correct.' };
            throw e;
          }
          setTimeout(() => GateController.showRecoveryKey(key), 0);
        }
      });
    },
    /** Ask for the password of an encrypted backup; done(text) receives its records. */
    openBackup(file, done) {
      V.modal.form({
        title: 'Open Encrypted Backup', size: 'sm', submitLabel: 'Open Backup',
        fields: [{ key: 'secret', label: 'Password or recovery key', type: 'password', autocomplete: 'off', required: true, full: true, help: 'Use the one that was set when this backup was made.' }],
        async onSubmit(d) {
          let text;
          try { text = await Vault.openBackup(file, d.secret); } catch (e) {
            return e instanceof Vault.WrongSecret ? { key: 'secret', msg: 'That password or recovery key does not open this backup.' } : 'This backup file is damaged and cannot be opened.';
          }
          setTimeout(() => done(text), 0);
        }
      });
    }
  };

  App.controllers.gate = GateController;
})(window.App);
