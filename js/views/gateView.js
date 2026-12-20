/* View: the screens before the app opens: welcome (create a password), unlock, recovery. */
(function (App) {
  'use strict';
  const { esc, plural } = App.core.utils;
  const { icon } = App.views.components;
  const MIN = App.models.vault.MIN_PASSWORD;

  /* Large filled icons of the welcome cards, in the app's blue gradient. */
  const art = (id, shapes) => `<svg class="gate-art" viewBox="0 0 72 72" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#60a5fa"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient></defs><g fill="url(#${id})">${shapes}</g></svg>`;
  const ART = {
    people: art('ga1', '<path d="M14 8h44a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V16a8 8 0 0 1 8-8Z"/><g fill="#fff"><circle cx="26" cy="29" r="7"/><path d="M14 50c0-7 5-11 12-11s12 4 12 11Z"/><rect x="44" y="25" width="14" height="4" rx="2"/><rect x="44" y="34" width="14" height="4" rx="2"/><rect x="44" y="43" width="9" height="4" rx="2"/></g>'),
    attendance: art('ga2', '<path d="M20 6a3 3 0 0 1 3 3v3h26V9a3 3 0 0 1 6 0v3h3a8 8 0 0 1 8 8v38a8 8 0 0 1-8 8H14a8 8 0 0 1-8-8V20a8 8 0 0 1 8-8h3V9a3 3 0 0 1 3-3Z"/><rect x="12" y="26" width="48" height="34" rx="4" fill="#fff"/><path d="m25 43 8 8 15-16" fill="none" stroke="#1d4ed8" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>'),
    reports: art('ga3', '<rect x="8" y="38" width="14" height="26" rx="4"/><rect x="29" y="24" width="14" height="40" rx="4"/><rect x="50" y="8" width="14" height="56" rx="4"/>')
  };

  const field = (name, label, auto) => `<div class="gate-field"><label for="g_${name}">${label}</label>
      <div class="gate-input"><input id="g_${name}" name="${name}" type="password" autocomplete="${auto}" autocapitalize="off" spellcheck="false" aria-required="true" aria-describedby="gateNote gateError">
        <button type="button" class="icon-btn" data-reveal="g_${name}" aria-label="Show ${label.toLowerCase()}" aria-pressed="false">${icon('eye')}</button></div></div>`;
  /** Lets password managers file the password under the app, since there is no user name. */
  const account = '<input type="text" name="username" value="Training Record and Resume Tracker" autocomplete="username" class="visually-hidden-input" tabindex="-1" aria-hidden="true" readonly>';

  const bar = (mode, fields, submit, note) => `<form class="gate-bar gate-bar-${mode}" data-gate="${mode}" novalidate>${account}
      <div class="gate-fields">${fields}<button type="submit" class="btn btn-primary gate-submit">${submit}</button></div>
      <p class="gate-error" id="gateError" role="alert" hidden></p>${note}</form>`;

  const hero = (title, text, content, links = '') => `<section class="gate-hero">
      <img class="gate-photo" src="assets/welcome.webp" width="1600" height="1067" fetchpriority="high" alt="">
      <header class="gate-nav">
        <div class="gate-brand"><img src="assets/logo.png" width="42" height="42" alt=""><span><strong>Training Record</strong><span>&amp; Resume Tracker</span></span></div>
        ${links}
        <button type="button" class="icon-btn theme-toggle" data-action="theme">${icon('moon', 'ico-moon')}${icon('sun', 'ico-sun')}</button>
      </header>
      <div class="gate-copy"><h1>${title}</h1><p>${text}</p></div>
      ${content}</section>`;

  /** vm: { old: { employees, courses } of earlier unencrypted records, or null } */
  function welcome(vm) {
    const start = vm.old
      ? `<p class="gate-note" id="gateNote">Use at least ${MIN} characters. The ${plural(vm.old.employees, 'employee')} and ${plural(vm.old.courses, 'training course')} already in this browser will be encrypted and kept.</p>`
      : `<div class="gate-note"><span id="gateNote">Use at least ${MIN} characters. A few unrelated words work well.</span>
          <label class="gate-check"><input type="checkbox" name="samples" checked><span>Start with sample records</span></label></div>`;
    const card = (a, title, text) => `<li class="gate-card">${ART[a]}<h3>${title}</h3><p>${text}</p></li>`;
    const shot = (file, title, text) => `<li class="gate-shot"><img src="assets/${file}.webp" width="880" height="520" loading="lazy" alt=""><h3>${title}</h3><p>${text}</p></li>`;
    return `<div class="gate-page">${hero('Every Training Record, <span>In&nbsp;One&nbsp;Place</span>', 'Employee profiles, resumes, attendance and reports, protected by your own password.',
      bar('create', field('password', 'Password', 'new-password') + field('confirm', 'Confirm password', 'new-password'), 'Create Password', start),
      '<nav class="gate-links" aria-label="On this page"><button type="button" data-goto="gateFeatures">Features</button><button type="button" data-goto="gateScreens">Screens</button><button type="button" data-goto="gatePrivacy">Privacy</button></nav>')}
      <section class="gate-section" id="gateFeatures" tabindex="-1"><h2>What You Can Keep Track Of</h2>
        <ul class="gate-cards">
          ${card('people', 'Employee Profiles', 'Resumes, certifications, projects and memberships for each person.')}
          ${card('attendance', 'Training Attendance', 'Mark who attended. Their training history updates by itself.')}
          ${card('reports', 'Reports and Exports', 'See attendance by course, month and position. Export to Excel, CSV or PDF.')}
        </ul></section>
      <section class="gate-section gate-tint" id="gateScreens" tabindex="-1"><h2>A Look Inside</h2>
        <ul class="gate-shots">
          ${shot('screen-directory', 'Employee Directory', 'Find people by name or position.')}
          ${shot('screen-training', 'Training Records', 'Courses, calendar and attendance that still needs marking.')}
          ${shot('screen-reports', 'Reports', 'Attendance over time and by result.')}
        </ul><p class="gate-caption">Screens show fictional sample records.</p></section>
      <section class="gate-section" id="gatePrivacy" tabindex="-1"><h2>Where Your Records Are Kept</h2>
        <dl class="gate-facts">
          <div><dt>${icon('lock')}Encrypted</dt><dd>Records are locked with your password (AES-256) before they are saved.</dd></div>
          <div><dt>${icon('database')}Only in This Browser</dt><dd>Nothing is sent to a server. Other people and devices do not see these records.</dd></div>
          <div><dt>${icon('key')}No Password Reset</dt><dd>You get a recovery key next. Without the password or that key, nobody can open the records.</dd></div>
        </dl></section></div>`;
  }

  const solo = html => `<div class="gate-page gate-solo">${html}</div>`;
  const unlock = note => solo(hero('Welcome Back', esc(note || 'Enter your password to open your training records.'),
    bar('unlock', field('password', 'Password', 'current-password'), 'Unlock', '<p class="gate-note" id="gateNote"><button type="button" class="link-btn" data-show="recover">Forgot your password?</button></p>')));
  const recover = () => solo(hero('Use Your Recovery Key', 'Enter the recovery key you saved, then choose a new password.',
    bar('recover', field('key', 'Recovery key', 'off') + field('password', 'New password', 'new-password') + field('confirm', 'Confirm password', 'new-password'), 'Set Password',
      `<div class="gate-note" id="gateNote"><button type="button" class="link-btn" data-show="unlock">Back to unlock</button><button type="button" class="link-btn" data-erase>I have neither: erase and start over</button></div>`)));
  const unsupported = text => solo(hero('Your Records Cannot Be Opened Here', esc(text), ''));

  /** The recovery key with Copy and Download; used after setup and in Data & Sample Records. */
  const recoveryKey = key => `<p>This key opens your records if you forget the password. It is shown only once, so save it in a password manager, or print it and keep it away from this computer.</p>
    <output class="recovery-key" aria-label="Recovery key">${esc(key)}</output>
    <div class="recovery-tools"><button type="button" class="btn btn-secondary" data-key-copy>${icon('file')}<span>Copy key</span></button><button type="button" class="btn btn-secondary" data-key-save>${icon('download')}<span>Download as text</span></button></div>
    <label class="gate-check"><input type="checkbox" data-key-saved><span>I saved this key somewhere safe</span></label>`;

  App.views.gate = { welcome, unlock, recover, unsupported, recoveryKey };
})(window.App);
