/* View: the screens before the app opens: welcome with sign-up, sign-in, password reset. */
(function (App) {
  'use strict';
  const { esc, plural } = App.core.utils;
  const { icon } = App.views.components;
  const MIN = App.models.backend.minPassword;

  /* Large filled icons, in the app's blue gradient. */
  const art = (id, shapes) => `<svg class="gate-art" viewBox="0 0 72 72" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs><g fill="url(#${id})">${shapes}</g></svg>`;
  const ART = {
    people: art('ga1', '<path d="M14 8h44a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8Z"/><g fill="#fff"><circle cx="26" cy="29" r="7"/><path d="M14 50c0-7 5-11 12-11s12 4 12 11Z"/><rect x="44" y="25" width="14" height="4" rx="2"/><rect x="44" y="34" width="14" height="4" rx="2"/><rect x="44" y="43" width="9" height="4" rx="2"/></g>'),
    attendance: art('ga2', '<path d="M20 6a3 3 0 0 1 3 3v3h26V9a3 3 0 0 1 6 0v3h3a8 8 0 0 1 8 8v38a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8h3V9a3 3 0 0 1 3-3Z"/><rect x="12" y="26" width="48" height="34" rx="4" fill="#fff"/><path d="m25 43 8 8 15-16" fill="none" stroke="#1d4ed8" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>'),
    reports: art('ga3', '<rect x="8" y="38" width="14" height="26" rx="4"/><rect x="29" y="24" width="14" height="40" rx="4"/><rect x="50" y="8" width="14" height="56" rx="4"/>')
  };
  /** Pictures of "A Look Inside": key, file, title, text. */
  const SCREENS = [
    ['directory', 'Employee Directory', 'Find people by name or position, then open their profile.'],
    ['training', 'Training Records', 'All courses in one table, with a calendar and the attendance that still needs marking.'],
    ['reports', 'Reports', 'Attendance over time, by result, by course and by employee.']
  ];

  const input = (name, label, type, auto, hint = '') => `<div class="gate-field"><label for="g_${name}">${label}</label>
      <div class="gate-input"><input id="g_${name}" name="${name}" type="${type}" autocomplete="${auto}" ${type === 'text' ? '' : 'autocapitalize="off" spellcheck="false" '}aria-required="true" aria-describedby="${hint ? `h_${name} ` : ''}gateError">
        ${type === 'password' ? `<button type="button" class="icon-btn" data-reveal="g_${name}" aria-label="Show ${label.toLowerCase()}" aria-pressed="false">${icon('eye')}</button>` : ''}</div>
      ${hint ? `<p class="gate-hint" id="h_${name}">${hint}</p>` : ''}</div>`;
  const newPassword = input('password', 'Password', 'password', 'new-password', `At least ${MIN} characters. A few unrelated words work well.`) + input('confirm', 'Confirm password', 'password', 'new-password');

  /** The white card with the form of one screen. */
  const card = (mode, title, text, fields, submit, after = '') => `<form class="gate-card" data-gate="${mode}" novalidate>
      <h2>${title}</h2><p class="gate-text">${text}</p>
      ${fields}
      <p class="gate-error" id="gateError" role="alert" hidden></p>
      <button type="submit" class="btn btn-primary gate-submit">${submit}</button>${after}</form>`;

  const hero = (title, text, side, links = '') => `<section class="gate-hero">
      <div class="gate-left">
        <img class="gate-photo" src="assets/welcome.webp" width="1600" height="1067" fetchpriority="high" alt="">
        <div class="gate-copy"><h1>${title}</h1><p>${text}</p></div>
      </div>
      <div class="gate-right">
        <header class="gate-nav">
          <div class="gate-brand"><img src="assets/logo.png" width="42" height="42" alt=""><span><strong>Training Record</strong><span>&amp; Resume Tracker</span></span></div>
          ${links}
          <button type="button" class="icon-btn theme-toggle" data-action="theme">${icon('moon', 'ico-moon')}${icon('sun', 'ico-sun')}</button>
        </header>
        ${side}
      </div></section>`;
  const TITLE = 'Every Training Record, <span>In&nbsp;One&nbsp;Place</span>';
  const SUB = 'Employee profiles, resumes, attendance and reports, kept behind your own password.';

  /** The picture and text of one screen in "A Look Inside". */
  function screen(key) {
    const [k, title, text] = SCREENS.find(s => s[0] === key) || SCREENS[0];
    return `<img src="assets/screen-${k}.webp" width="1320" height="780" loading="lazy" alt="${title} screen with fictional sample records"><p>${text} <span>Shown with fictional sample records.</span></p>`;
  }

  /** vm: { old: { employees, courses } of earlier unencrypted records, or null } */
  function signUp(vm) {
    const start = vm.old
      ? `<p class="gate-keep">${icon('lock')}<span>The ${plural(vm.old.employees, 'employee')} and ${plural(vm.old.courses, 'training course')} already in this browser will be encrypted and kept.</span></p>`
      : '<label class="gate-check"><input type="checkbox" name="samples" checked><span>Start with sample records</span></label>';
    const feature = (a, title, text) => `<li>${ART[a]}<div><h3>${title}</h3><p>${text}</p></div></li>`;
    return `<div class="gate-page">${hero(TITLE, SUB,
      card('signUp', 'Create Your Account', 'It takes one step. You get a recovery key next.',
        input('name', 'Full name', 'text', 'name') + input('email', 'Email', 'email', 'username') + newPassword + start, 'Create Account'),
      '<nav class="gate-links" aria-label="On this page"><button type="button" data-goto="gateFeatures">Features</button><button type="button" data-goto="gatePrivacy">Privacy</button></nav>')}
      <section class="gate-section" id="gateFeatures" tabindex="-1">
        <ul class="gate-features">
          ${feature('people', 'Employee Profiles', 'Resumes, certifications, projects and memberships for each person.')}
          ${feature('attendance', 'Training Attendance', 'Mark who attended. Their training history updates by itself.')}
          ${feature('reports', 'Reports and Exports', 'Attendance by course, month and position, as Excel, CSV or PDF.')}
        </ul></section>
      <section class="gate-section gate-look"><div class="gate-look-head"><h2>A Look Inside</h2>
          <div class="gate-tabs" role="group" aria-label="Screens">${SCREENS.map(([k, title], i) => `<button type="button" data-screen="${k}" aria-pressed="${!i}">${title}</button>`).join('')}</div></div>
        <div class="gate-screen" aria-live="polite">${screen('directory')}</div></section>
      <section class="gate-section gate-privacy" id="gatePrivacy" tabindex="-1"><h2>Where Your Records Are Kept</h2>
        <dl>
          <div><dt>${icon('lock')}Encrypted</dt><dd>Your account and records are locked with your password (AES-256) before they are saved.</dd></div>
          <div><dt>${icon('database')}Only in This Browser</dt><dd>Nothing is sent to a server. To use another device, restore a backup file there.</dd></div>
          <div><dt>${icon('key')}No Password Emails</dt><dd>Your recovery key sets a new password. Without the password or that key, nobody can open the records.</dd></div>
        </dl></section></div>`;
  }

  const solo = side => `<div class="gate-page gate-solo">${hero(TITLE, SUB, side)}</div>`;
  /** vm: { needsEmail, note } */
  const signIn = vm => solo(card('signIn', 'Welcome Back', esc(vm.note || 'Sign in to open your training records.'),
    (vm.needsEmail ? input('email', 'Email', 'email', 'username') : '') + input('password', 'Password', 'password', 'current-password'), 'Sign In',
    '<p class="gate-after"><button type="button" class="link-btn" data-show="reset">Forgot your password?</button></p>'));
  const reset = () => solo(card('reset', 'Reset Your Password', 'Enter the recovery key you saved when you created your account.',
    input('key', 'Recovery key', 'password', 'off') + newPassword, 'Set New Password',
    '<p class="gate-after"><button type="button" class="link-btn" data-show="signIn">Back to sign in</button><button type="button" class="link-btn" data-erase>No recovery key? Erase and start over</button></p>'));
  const unsupported = text => solo(`<div class="gate-card"><h2>Your Records Cannot Be Opened Here</h2><p class="gate-text">${esc(text)}</p></div>`);

  App.views.gate = { signUp, signIn, reset, unsupported, screen };
})(window.App);
