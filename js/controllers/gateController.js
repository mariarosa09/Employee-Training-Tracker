/* Controller: sign up, sign in, reset the password and sign out. */
(function (App) {
  'use strict';
  const { $, $$ } = App.core.utils;
  const IDLE_MINUTES = 15, NOTE_KEY = 'etrt.note';
  /** Loading placeholders appear only when the records take longer than this to load. */
  const SLOW_MS = 200;
  const Backend = App.models.backend, Store = App.models.store, V = App.views, C = App.controllers;
  const toast = (...a) => V.components.toast(...a);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  const root = $('#gate'), appEl = $('.app');
  /** Attendance marks of the try-it example; they are never saved. */
  let marks = [];
  let onOpen = null, leaving = false, status = {};

  /** A fresh page keeps no records and no key in memory. */
  function reload(note) {
    leaving = true;
    try { if (note) sessionStorage.setItem(NOTE_KEY, note); } catch (e) { /* storage blocked */ }
    location.reload();
  }

  /* ---------- Forms ---------- */
  const problem = (field, msg) => new Backend.AuthError(msg, field);

  function showError(form, msg, name) {
    const el = $('.gate-error', form);
    el.textContent = msg; el.hidden = !msg;
    $$('[aria-invalid]', form).forEach(i => i.removeAttribute('aria-invalid'));
    const input = name && form.elements[name];
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); input.select(); }
  }
  /** Run a form's action with its button disabled; errors that name a field appear in the form. */
  async function submit(form, work) {
    const b = $('[type=submit]', form);
    if (b.disabled) return;
    showError(form, '');
    b.disabled = true; b.classList.add('is-loading'); form.setAttribute('aria-busy', 'true');
    try { await work(form); } catch (e) {
      if (e.field) showError(form, e.message, e.field);
      else showError(form, e.userMessage || 'Something went wrong while reading or saving the records. Reload the page and try again.');
    } finally { b.disabled = false; b.classList.remove('is-loading'); form.removeAttribute('aria-busy'); }
  }
  const required = (form, name, msg) => {
    const v = form.elements[name].value;
    if (!v.trim()) throw problem(name, msg);
    return v;
  };
  function email(form) {
    const v = required(form, 'email', 'Enter your email.').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) throw problem('email', 'Enter a valid email address.');
    return v;
  }
  function newPassword(form) {
    const p = form.elements.password.value, bad = Backend.passwordProblem(p);
    if (bad) throw problem('password', bad);
    if (p !== form.elements.confirm.value) throw problem('confirm', 'The two passwords are not the same.');
    return p;
  }

  /* ---------- Screens ---------- */
  function show(html) {
    root.innerHTML = html;
    marks = [...V.gate.demoStart];
    root.hidden = false; appEl.hidden = true;
    C.router.syncTheme();
    const first = $('.gate-card input', root);
    if (first && matchMedia('(pointer: fine)').matches) first.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  function enter() {
    root.hidden = true; root.innerHTML = ''; appEl.hidden = false;
    watchIdle();
    onOpen();
  }
  function showPlaceholder() {
    const page = location.hash.replace(/^#\/?/, '').split('/')[0];
    C.router.view().innerHTML = V.skeleton.page(!page || page === 'home' ? 'cards' : 'rows');
    $('#sideNav').innerHTML = V.skeleton.nav(4);
    root.hidden = true; appEl.hidden = false;
  }
  /** Signed in: load the records and open the app as soon as they are ready. */
  async function openRecords() {
    const slow = setTimeout(showPlaceholder, SLOW_MS);
    try { Store.open(await Backend.load()); } catch (e) {
      root.hidden = false; appEl.hidden = true;
      throw e;
    } finally { clearTimeout(slow); }
    enter();
  }

  const actions = {
    async signUp(form) {
      const samples = !!form.elements.samples && form.elements.samples.checked;
      const account = { name: required(form, 'name', 'Enter your full name.').trim(), email: email(form), password: newPassword(form) };
      const old = Store.readOld();
      const text = Store.begin(old && old.data, samples);
      let key;
      try { key = await Backend.signUp(account, text); } catch (e) {
        if (Backend.cloud) throw e;
        if ((await Backend.status()).exists) return reload('An account was already created in another tab.');
        throw e;
      }
      if (Backend.cloud) {
        // With email confirmation turned on in Supabase, the account opens after the link in the email.
        if (!Backend.isSignedIn()) return show(V.gate.signIn({ ...status, note: `Almost done: open the link we sent to ${account.email}, then log in here.` }));
        return show(V.gate.joinTeam());
      }
      if (!old || old.data) Store.dropOld();
      Backend.tell('created');
      enter();
      C.account.showRecoveryKey(key, true);
      if (old && old.unreadable) toast('Older records in this browser could not be read, so they were left as they are.', 'warn', 8000);
    },
    async signIn(form) {
      await Backend.signIn({ email: form.elements.email && email(form), password: required(form, 'password', 'Enter your password.') });
      await afterLogIn();
    },
    async reset(form) {
      if (Backend.cloud) {
        const address = email(form);
        await Backend.sendReset(address);
        return show(V.gate.signIn({ ...status, note: `If an account uses ${address}, a reset link is on its way. Open it in this browser.` }));
      }
      const key = required(form, 'key', 'Enter your recovery key.'), password = newPassword(form);
      await Backend.resetPassword({ key, password });
      await openRecords();
      toast('Your new password is set. The recovery key still works.', 'success', 6000);
    }
  };

  /** After a Supabase reset link: choose the new password, then open the records. */
  actions.newPassword = async form => {
    await Backend.finishReset(newPassword(form));
    toast('Your new password is set.', 'success', 6000);
    await afterLogIn();
  };

  /* ---------- Teams (Supabase only): step 2 after logging in or signing up ---------- */
  /** Open the records, or ask the person to join or create a team first. */
  async function afterLogIn() {
    if (Backend.cloud && !await Backend.findTeam()) return show(V.gate.joinTeam());
    await openRecords();
  }
  const teamCode = form => {
    const code = required(form, 'code', 'Enter the team code.').trim();
    if (code.length < Backend.minTeamCode) throw problem('code', `The team code needs at least ${Backend.minTeamCode} characters.`);
    return code;
  };
  actions.joinTeam = async form => {
    await Backend.joinTeam(required(form, 'code', 'Enter the team code you were given.'));
    await openRecords();
    toast(`You joined ${Backend.team().name}.`, 'success');
  };
  actions.createTeam = async form => {
    const name = required(form, 'team', 'Enter the team name.').trim(), code = teamCode(form);
    await Backend.createTeam({ name, code, samples: !!form.elements.samples && form.elements.samples.checked });
    await openRecords();
    toast(`${name} is ready. Colleagues join with the team code ${code}; you find it under Account.`, 'success', 9000);
  };
  /** A random team code that is hard to guess: 3 groups of 4 letters and digits (60 bits). */
  function suggestCode() {
    const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', n = crypto.getRandomValues(new Uint8Array(12));
    return [0, 4, 8].map(i => [...n.slice(i, i + 4)].map(x => abc[x % abc.length]).join('')).join('-');
  }

  root.addEventListener('submit', e => { e.preventDefault(); submit(e.target, actions[e.target.dataset.gate]); });
  root.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    const d = b.dataset;
    if (d.action === 'theme') C.router.toggleTheme();
    if ('suggest' in d) {
      const input = document.getElementById('g_code');
      input.value = suggestCode(); input.type = 'text';
      const eye = root.querySelector('[data-reveal="g_code"]');
      if (eye) eye.setAttribute('aria-pressed', 'true');
      input.focus(); input.select();
    }
    if ('newAccount' in d) return location.reload(); // every page load starts logged out
    if (d.reveal) {
      const input = document.getElementById(d.reveal), reveal = input.type === 'password';
      input.type = reveal ? 'text' : 'password';
      b.setAttribute('aria-pressed', String(reveal));
    }
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
    if (d.goto) {
      const s = document.getElementById(d.goto);
      s.scrollIntoView({ behavior });
      s.focus({ preventScroll: true });
    }
    if ('toForm' in d) {
      const form = $('.gate-card', root);
      window.scrollTo({ top: Math.max(0, form.getBoundingClientRect().top + window.scrollY - 100), behavior });
      $('input', form).focus({ preventScroll: true });
    }
    if (d.mark) {
      const person = +b.parentElement.dataset.person;
      marks[person] = d.mark;
      [...b.parentElement.children].forEach(x => { x.setAttribute('aria-pressed', String(x === b)); x.classList.toggle('on', x === b); });
      $('[data-demo]', root).innerHTML = V.gate.demo(marks, person);
    }
    if (d.show) show(V.gate[d.show](status));
    if ('erase' in d && await V.modal.confirm({
      title: 'Erase your account?', danger: true, confirmLabel: 'Erase everything',
      message: '<p>This permanently deletes the account and every employee, training course and attendance record in this browser.</p><p>If you have a backup file, you can restore it afterwards with the password it was made with.</p>'
    })) { await Backend.erase(); Backend.tell('erased'); reload(); }
  });

  /* ---------- Staying signed in, other tabs, signing out ---------- */
  let lastActive = Date.now(), lastTold = 0, warned = false;
  function watchIdle() {
    const active = () => {
      lastActive = Date.now(); warned = false;
      if (lastActive - lastTold > 20000) { lastTold = lastActive; Backend.tell('active'); } // working in one tab keeps the others open
    };
    active();
    ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'].forEach(t => window.addEventListener(t, active, { passive: true, capture: true }));
    const check = () => {
      const minutes = (Date.now() - lastActive) / 60000;
      if (leaving) return;
      if (minutes >= IDLE_MINUTES) GateController.signOut(`You were signed out after ${IDLE_MINUTES} minutes without activity.`);
      else if (minutes >= IDLE_MINUTES - 1 && !warned) { warned = true; toast('You will be signed out in one minute. Move the mouse or press a key to stay.', 'warn', 8000); }
    };
    setInterval(check, 10000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  }

  const takeOver = () => C.state.keepDrafts(() => Store.reload());
  Backend.listen(async message => {
    if (leaving) return;
    if (message === 'erased' || (message === 'created' && !Backend.isSignedIn())) return reload();
    if (!Backend.isSignedIn() || !Store.db) return;
    if (message === 'active') { lastActive = Date.now(); warned = false; }
    if (message === 'signed-out') return GateController.signOut('', true);
    if (message === 'account') { await Backend.refreshAccount(); C.account.refresh(); }
    if (message !== 'saved') return;
    try { await takeOver(); } catch (e) { return; }
    if (leaving) return;
    C.router.route();
    toast('Data was updated in another tab.', 'info');
  });

  const GateController = {
    /** True while the page reloads on purpose, so it does not ask about unsaved changes. */
    isLeaving: () => leaving,
    tellSaved: () => Backend.tell('saved'),

    /** Show the right screen; `started` runs once, when the records are open. */
    async start(started) {
      onOpen = started;
      // Inside another site's page, clicks could be hijacked, so nothing is offered to click there.
      if (window.top !== window.self) return show(V.gate.unsupported('For your safety, this app does not run inside another page. Open it in its own browser tab.'));
      const blocked = 'This browser blocks the storage the app needs. Try a normal window instead of a private one, or another browser.';
      const why = Backend.unavailable();
      if (why) return show(V.gate.unsupported(why === 'blocked' ? blocked : 'Encryption only works on a secure address. Open the site with https:// at the start of its address.'));
      try { status = await Backend.status(); } catch (e) { return show(V.gate.unsupported(blocked)); }
      if (status.recovering) { delete status.recovering; return show(V.gate.newPassword()); }
      if (status.exists) {
        let note = status.note || '';
        delete status.note; // shown once, not again after switching screens
        try { note = sessionStorage.getItem(NOTE_KEY) || note; sessionStorage.removeItem(NOTE_KEY); } catch (e) { /* storage blocked */ }
        return show(V.gate.signIn({ ...status, note }));
      }
      const old = Store.readOld();
      show(V.gate.signUp({ old: old && old.data ? { employees: old.data.employees.length, courses: old.data.courses.length } : null }));
    },

    /** Sign out in every tab. Attendance marks that are not saved yet are kept, encrypted, and come back after signing in. */
    async signOut(note = '', fromOtherTab = false) {
      if (leaving) return;
      leaving = true;
      try {
        if (C.state.hasUnsavedDrafts()) {
          if (fromOtherTab) await takeOver(); // marks the other tab has just put away
          C.state.holdDrafts();
          await Store.save(true);
        }
        while (Store.pending) await wait(50);
      } catch (e) { /* signing out matters more than the unsaved marks */ }
      if (!fromOtherTab) Backend.tell('signed-out');
      try { if (Backend.signOut) await Backend.signOut(); } catch (e) { /* the page reload ends the session in this tab anyway */ }
      reload(note);
    }
  };

  C.gate = GateController;
})(window.App);
