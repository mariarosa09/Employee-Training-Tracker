/* Controller: sign up, sign in, reset the password and sign out. */
(function (App) {
  'use strict';
  const { $, $$, esc } = App.core.utils;
  const ACCESS_CHECK_MS = 60000; // how soon an open tab notices that the team owner changed this person's access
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
    // "Continue with Google" is drawn hidden until the project is known to have Google turned on.
    const box = $('[data-google-box]', root);
    if (box && Backend.googleEnabled) Backend.googleEnabled().then(on => { box.hidden = !on; });
  }
  function enter() {
    history.replaceState(null, '', location.pathname + location.search + '#/home'); // every log-in opens the Employee Directory
    root.hidden = true; root.innerHTML = ''; appEl.hidden = false;
    watchIdle();
    onOpen();
    if (Backend.cloud) C.team.checkNews();
  }
  function showPlaceholder() {
    const page = location.hash.replace(/^#\/?/, '').split('/')[0];
    C.router.view().innerHTML = V.skeleton.page(!page || page === 'home' ? 'cards' : 'rows');
    $('#sideNav').innerHTML = V.skeleton.nav(4);
    root.hidden = true; appEl.hidden = false;
  }
  /** Signed in: load the records and open the app as soon as they are ready. */
  async function openRecords() {
    history.replaceState(null, '', location.pathname + location.search + '#/home');
    const slow = setTimeout(showPlaceholder, SLOW_MS);
    const tester = Backend.account() && Backend.account().test;
    try {
      const [text] = await Promise.all([Backend.load(), tester ? App.loadSamples() : null]); // only the test account needs the samples
      Store.open(text);
    } catch (e) {
      root.hidden = false; appEl.hidden = true;
      throw e;
    } finally { clearTimeout(slow); }
    // Only the shared test account has the fictional sample records: it always gets them back if they were
    // all deleted, and real accounts never keep them.
    const who = Backend.account(), samples = App.models.employee.sampleCount() + App.models.course.sampleCount();
    if (who && who.test) {
      if (!samples) { Store.restoreSamples(); await Store.save(true); }
    } else if (samples) {
      Store.removeSamples();
      await Store.save(true); // a viewer cannot save; their team keeps the records until an editor opens it
    }
    enter();
  }

  const actions = {
    async signUp(form) {
      const samples = !!form.elements.samples && form.elements.samples.checked;
      const account = { name: required(form, 'name', 'Enter your full name.').trim(), email: email(form), password: newPassword(form) };
      if (!form.elements.consent.checked) throw problem('consent', 'Confirm that you are 18 or older and agree to the Terms of Service and Privacy Policy.');
      const old = Store.readOld();
      if (samples) await App.loadSamples();
      const text = Store.begin(old && old.data, samples);
      let key;
      try { key = await Backend.signUp(account, text); } catch (e) {
        if (Backend.cloud) throw e;
        if ((await Backend.status()).exists) return reload('An account was already created in another tab.');
        throw e;
      }
      if (Backend.cloud) {
        // With email confirmation turned on in Supabase, the account opens after the 6-digit code from the email.
        if (!Backend.isSignedIn()) { pending = { email: account.email, password: account.password }; return show(V.gate.verifyEmail({ email: account.email })); }
        return show(V.gate.joinTeam());
      }
      if (!old || old.data) Store.dropOld();
      Backend.tell('created');
      enter();
      C.account.showRecoveryKey(key, true);
      if (old && old.unreadable) toast('Older records in this browser could not be read, so they were left as they are.', 'warn', 8000);
    },
    async signIn(form) {
      const address = form.elements.email && email(form), password = required(form, 'password', 'Enter your password.');
      let result;
      try { result = await Backend.signIn({ email: address, password }); } catch (e) {
        if (!e.unconfirmed) throw e;
        // Signed up but never entered the code: send a fresh one and ask for it.
        pending = { email: address, password };
        try { await Backend.resendCode('signup', address); } catch (_) { /* the old code may still work */ }
        return show(V.gate.verifyEmail({ email: address, note: `Your email is not confirmed yet. We sent a new 6-digit code to ${address}.` }));
      }
      await afterLogIn();
      if (result && result.restored) toast('Welcome back. Your account is no longer set to be deleted.', 'success', 8000);
    },
    async reset(form) {
      if (Backend.cloud) {
        const address = email(form);
        await Backend.sendReset(address);
        pending = { email: address };
        return show(V.gate.resetCode({ email: address }));
      }
      const key = required(form, 'key', 'Enter your recovery key.'), password = newPassword(form);
      await Backend.resetPassword({ key, password });
      await openRecords();
      toast('Your new password is set. The recovery key still works.', 'success', 6000);
    }
  };

  /* ---------- 6-digit codes from Supabase (confirm account, reset password) ---------- */
  /** { email, password } of the person who is waiting for a code. */
  let pending = null;
  const sixDigits = form => {
    const v = form.elements.code.value.replace(/\D/g, '');
    if (v.length !== 6) throw problem('code', 'Enter the 6 digits from the email.');
    return v;
  };
  actions.verifyEmail = async form => {
    if (!pending) return show(V.gate.signIn(status));
    await Backend.verifySignup(pending.email, sixDigits(form), pending.password);
    pending = null;
    toast('Your email is confirmed.', 'success');
    await afterLogIn();
  };
  actions.resetCode = async form => {
    if (!pending) return show(V.gate.reset(status));
    const code = sixDigits(form), password = newPassword(form);
    await Backend.resetWithCode(pending.email, code, password);
    pending = null;
    toast('Your new password is set.', 'success', 6000);
    await afterLogIn();
  };
  /** "Send a new code": Supabase allows one email a minute, so the button rests for 60 seconds. */
  async function resendCode(button) {
    if (!pending || button.disabled) return;
    button.disabled = true;
    try {
      await Backend.resendCode(button.dataset.resend, pending.email);
      toast(`A new code is on its way to ${pending.email}.`, 'success');
    } catch (e) {
      toast(e.message || 'The code could not be sent. Try again in a minute.', 'warn', 6000);
    }
    const label = button.textContent;
    let left = 60;
    const tick = () => { button.textContent = `New code in ${left} s`; if (left-- <= 0) { clearInterval(timer); button.textContent = label; button.disabled = false; } };
    const timer = setInterval(tick, 1000); tick();
  }

  /* ---------- Helper text under a field, updated on every keystroke ---------- */
  const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const plural = (n, word) => `${n} more ${word}${n === 1 ? '' : 's'}`;
  /** For each kind of field: (value, form) => [state, text]; state '' (plain), 'ok' or 'warn'. An empty field has no helper text. */
  const LIVE = {
    email: v => !v.trim() ? ['', ''] : EMAIL.test(v.trim()) ? ['ok', 'Valid email address.'] : ['warn', 'Invalid email address.'],
    newPassword: v => {
      const min = Backend.minPassword;
      if (!v) return ['', ''];
      if (v.length < min) return ['warn', `${plural(min - v.length, 'character')} needed.`];
      const bad = Backend.passwordProblem(v);
      return bad ? ['warn', bad] : ['ok', 'Strong enough.'];
    },
    confirm: (v, form) => {
      const p = form.elements.password.value;
      if (!v) return ['', ''];
      if (v === p) return ['ok', 'The passwords match.'];
      return p.startsWith(v) ? ['', 'Keep typing.'] : ['warn', 'This does not match the password above.'];
    },
    password: () => ['', ''], // only the Caps Lock warning, below
    otp: v => !v ? ['', ''] : v.length < 6 ? ['', `${plural(6 - v.length, 'digit')} to go.`] : ['ok', 'Ready.'],
    teamCode: v => {
      const min = Backend.minTeamCode || 8, n = v.trim().length;
      if (!n) return ['', ''];
      return n < min ? ['warn', `${plural(min - n, 'character')} needed.`] : ['ok', 'Long enough.'];
    }
  };
  /** The eye button: shown = the text is visible; the icon then has a slash ("hide"), and the label says so. */
  function revealPassword(button, shown) {
    const input = document.getElementById(button.dataset.reveal);
    input.type = shown ? 'text' : 'password';
    button.innerHTML = icon(shown ? 'eyeOff' : 'eye');
    button.setAttribute('aria-label', `${shown ? 'Hide' : 'Show'} ${button.dataset.label || 'password'}`);
  }
  /** Show [state, text] in the helper line of `input`. */
  const icon = name => V.components.icon(name);
  function setHint(input, [state, text]) {
    if (state === 'ok') text = ''; // a correct field needs no message; only problems are shown
    const hint = document.getElementById('h_' + input.name);
    if (!hint) return;
    hint.hidden = !text;
    hint.className = 'gate-hint' + (state ? ' is-' + state : '');
    hint.innerHTML = text ? (state ? icon(state === 'ok' ? 'check' : 'info') : '') + `<span>${esc(text)}</span>` : '';
  }
  function liveHint(input) {
    const kind = input.dataset.live;
    if (!LIVE[kind]) return;
    if (kind === 'otp') input.value = input.value.replace(/\D/g, '').slice(0, 6); // pasted "123 456" works too
    setHint(input, LIVE[kind](input.value, input.form));
  }
  root.addEventListener('input', e => {
    const input = e.target;
    if (!input.dataset) return;
    input.removeAttribute('aria-invalid'); // the red error outline goes once the person edits the field
    if (input.dataset.live) liveHint(input);
  });
  // Caps Lock: a common reason a correct password is refused.
  const capsHint = e => {
    const input = e.target;
    if (!input.dataset || !['password', 'newPassword', 'confirm'].includes(input.dataset.live) || !e.getModifierState) return;
    if (e.getModifierState('CapsLock')) setHint(input, ['warn', 'Caps Lock is on.']);
    else liveHint(input);
  };
  root.addEventListener('keyup', capsHint);
  root.addEventListener('keydown', capsHint);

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
    const team = Backend.team(), viewer = team.role === 'viewer';
    if (!viewer) return toast(`You joined ${team.name}.`);
    toast(`You joined ${team.name}. You can read the records. To change them, open Account and choose Request Edit Access.`, 'success', 12000,
      { label: 'Open Account', run: C.account.openRequest });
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
      input.value = suggestCode(); liveHint(input);
      input.focus(); input.select();
    }
    if ('newAccount' in d) return location.reload(); // every page load starts logged out
    if ('google' in d) return continueWithGoogle(b);
    if (d.resend) return resendCode(b);
    if (d.reveal) revealPassword(b, document.getElementById(d.reveal).type === 'password');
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

  /** Leave for Google's sign-in page. Create account asks for the age and terms box first, like the email form. */
  async function continueWithGoogle(button) {
    const form = button.closest('form');
    showError(form, '');
    if (form.elements.consent && !form.elements.consent.checked) {
      return showError(form, 'Confirm that you are 18 or older and agree to the Terms of Service and Privacy Policy.', 'consent');
    }
    button.disabled = true; button.classList.add('is-loading');
    try { await Backend.signInWithGoogle(); } catch (e) {
      button.disabled = false; button.classList.remove('is-loading');
      showError(form, e.userMessage || e.message || 'Google could not be reached. Try again.');
    }
  }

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
    document.addEventListener('visibilitychange', () => { if (!document.hidden) { check(); checkAccess(); } });
    setInterval(() => { if (!document.hidden) checkAccess(); }, ACCESS_CHECK_MS);
  }

  /** The team owner may have removed this person or changed their access while the app is open. */
  async function checkAccess() {
    if (leaving || !Backend.cloud || !Backend.isSignedIn() || !Store.db) return;
    const now = await Backend.accessChange();
    if (leaving) return;
    if (now === 'removed') return GateController.signOut('You are no longer in this team, or it was deleted. Log in to join or create a team.');
    C.team.checkNews();
    if (!now) return;
    toast({ declined: 'Your request for edit access was declined. You can still read the records.', viewer: 'Your access is now Viewer: you can read the records but not change them.', editor: 'Your access is now Editor: you can change records.', owner: 'You are now an owner of this team. To manage it, open Account.' }[now], 'info', 8000);
  }

  const takeOver = () => C.state.keepDrafts(() => Store.reload());
  Backend.listen(async message => {
    if (leaving) return;
    if (message === 'ended') return reload('Your login has ended. Log in again.');
    if (message === 'erased' || (message === 'created' && !Backend.isSignedIn())) return reload();
    if (!Backend.isSignedIn() || !Store.db) return;
    if (message === 'active') { lastActive = Date.now(); warned = false; }
    if (message === 'access') return checkAccess();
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
    suggestCode,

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
      if (status.signedIn) { // back from Google, signed in: on to the team step or the records
        const restored = status.restored;
        delete status.signedIn; delete status.restored;
        show(V.gate.signIn({ ...status, note: 'Logging you in with Google…' }));
        try {
          await afterLogIn();
          if (restored) toast('Welcome back. Your account is no longer set to be deleted.', 'success', 8000);
        } catch (e) {
          show(V.gate.signIn({ ...status, note: e.userMessage || 'Something went wrong while opening the records. Log in again.' }));
        }
        return;
      }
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
