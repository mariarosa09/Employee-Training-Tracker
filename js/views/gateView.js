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

  const LINKS = [['gateFeatures', 'Features'], ['gateSteps', 'How It Works'], ['gatePrivacy', 'Privacy'], ['gateFaq', 'Questions']];
  const brand = `<div class="gate-brand"><img src="assets/logo.png" width="42" height="42" alt=""><span><strong>Training Record</strong><span>&amp; Resume Tracker</span></span></div>`;
  const nav = cta => `<header class="gate-nav">${brand}
      <nav class="gate-links" aria-label="On this page">${LINKS.map(([id, label]) => `<button type="button" data-goto="${id}">${label}</button>`).join('')}</nav>
      <button type="button" class="icon-btn theme-toggle" data-action="theme">${icon('moon', 'ico-moon')}${icon('sun', 'ico-sun')}</button>
      ${cta ? `<button type="button" class="btn btn-primary" data-to-form>${cta}</button>` : ''}</header>`;
  const chip = (place, ic, title, text) => `<p class="gate-chip ${place}"><strong>${icon(ic)}${title}</strong><span>${text}</span></p>`;
  /** Headline on the left; the form on the right, over a round picture. */
  const hero = side => `<section class="gate-hero"><div class="gate-wrap gate-main">
      <div class="gate-copy"><h1>Every Training Record, <span>In&nbsp;One&nbsp;Place</span></h1>
        <p>Employee profiles, resumes, attendance and reports, kept behind your own password.</p>
        <div class="gate-actions"><button type="button" class="btn btn-secondary" data-goto="gateSteps">See How It Works</button></div>
        <p class="gate-note">Records stay in this browser. Nothing is sent to a server.</p></div>
      <div class="gate-stage"><div class="gate-orb"><img src="assets/welcome.webp" width="1600" height="1067" fetchpriority="high" alt=""></div>
        ${chip('is-top', 'lock', 'Encrypted Records', 'Locked with your password')}${side}${chip('is-bottom', 'download', 'Reports to Keep', 'Excel, CSV or PDF')}</div></div></section>`;

  const fact = (value, text) => `<div><dt>${text}</dt><dd>${value}</dd></div>`;
  /** One feature: text with a checklist beside a picture of the screen. */
  const row = (a, title, text, checks, file, caption) => `<article class="gate-row"><div>${ART[a]}<h3>${title}</h3><p>${text}</p>
        <ul class="gate-checks">${checks.map(c => `<li>${icon('check')}<span>${c}</span></li>`).join('')}</ul></div>
      <figure class="gate-panel"><img src="assets/screen-${file}.webp" width="1320" height="780" loading="lazy" alt=""><figcaption>${caption}</figcaption></figure></article>`;

  /* [icon, name, what you do, what the app does, keep in mind] */
  const STEPS = [
    ['lock', 'Create Account', `Enter your name, your email and a password of at least ${MIN} characters.`, 'Encrypts your records before saving them, and gives you a recovery key.', 'Save the recovery key. Without it or the password, nobody can open the records.'],
    ['users', 'Add Employees', 'Enter contact details, then add the resume, certifications and projects.', 'Builds a profile and a resume you can view, print or download.', 'Each employee can have one uploaded resume file, up to 2 MB.'],
    ['calendar', 'Schedule Courses', 'Set the title, category, date and time, then register employees.', 'Puts the course on the training calendar and in each registered person’s records.', 'Cancelled courses are left out of employee profiles and resumes.'],
    ['check', 'Mark Attendance', 'Open a course and mark each registered person.', 'Updates each person’s training history and the attendance rates.', 'Finished courses that still need marking are listed for you.'],
    ['chart', 'Download Reports', 'Choose a report and filter it, then pick Excel, CSV or PDF.', 'Shows attendance over time, by result, by course and by employee.', 'These files are not encrypted, so keep them somewhere private.']
  ];
  /** The line of steps and the details of step `n`, counted from 0. */
  function steps(n) {
    const [, name, you, app, mind] = STEPS[n];
    return `<ol class="gate-steps">${STEPS.map(([ic, label], i) => `<li><button type="button" data-step="${i}"${i === n ? ' aria-current="step"' : ''}><i>${icon(ic)}</i><span>${label}</span></button></li>`).join('')}</ol>
      <div class="gate-step"><dl><div><dt>What You Do</dt><dd>${you}</dd></div><div><dt>What the App Does</dt><dd>${app}</dd></div><div><dt>Keep in Mind</dt><dd>${mind}</dd></div></dl>
        <div class="gate-step-foot"><p role="status">Step ${n + 1} of ${STEPS.length}: ${name}</p>
          <button type="button" class="gate-outline" data-step="${n - 1}" data-turn="back"${n ? '' : ' disabled'}>Back</button>
          <button type="button" class="gate-outline" data-step="${n + 1}" data-turn="next"${n < STEPS.length - 1 ? '' : ' disabled'}>Next</button></div></div>`;
  }

  const FAQ = [
    ['Who can see my records?', 'Only someone who uses this browser and knows your password or recovery key. Other devices and people cannot see them.'],
    ['What if I forget my password?', 'Choose “Forgot your password?” on the sign-in form and enter your recovery key to set a new one. No password emails are sent.'],
    ['How do I move to another computer?', 'Download a backup under Data &amp; Sample Records, then restore it on the other computer with the password it was made with. The two copies do not update each other.'],
    ['What happens if I clear my browser data?', 'The records in this browser are deleted. Download a backup regularly so you can restore them.'],
    ['Are downloaded files encrypted?', 'Backups are. Excel, CSV and PDF files are not, so that other programs can open them.'],
    ['Are the sample employees real?', 'No, they are fictional. You can remove them under Data &amp; Sample Records before adding real employees.']
  ];
  const head = (title, text) => `<header class="gate-head"><h2>${title}</h2><p class="gate-lead">${text}</p></header>`;
  /** What the app does, how to use it and where records are kept: below the form on every screen. */
  const about = cta => `<div class="gate-zone"><div class="gate-wrap">
      <dl class="gate-facts">${fact('8 Sections', 'of records for each employee')}${fact('3 Formats', 'for reports: Excel, CSV and PDF')}${fact('AES-256', 'encryption for records and backups')}${fact('15 Minutes', 'without activity, then you are signed out')}</dl>
      <section class="gate-section" id="gateFeatures" tabindex="-1">${head('What You Can <span>Keep Track Of</span>', 'These are the app’s own screens, shown with fictional sample records.')}
        ${row('people', 'Employee Profiles', 'Resumes, certifications, projects and memberships for each person.',
          ['Find people by name or position', 'A resume made from the profile, ready to print', 'Training courses each person has not taken yet'], 'directory', 'Employee Directory')}
        ${row('attendance', 'Training Attendance', 'Mark who attended. Their training history updates by itself.',
          ['Courses in a table, with a calendar beside it', 'Attendance that still needs marking', 'Registrants added by name or position'], 'training', 'Training Records')}
        ${row('reports', 'Reports and Exports', 'See attendance by course, month and position. Export to Excel, CSV or PDF.',
          ['Attendance over time and by result', 'Most and least attended courses', 'Filters for year, category and position'], 'reports', 'Reports')}</section>
      <section class="gate-section" id="gateSteps" tabindex="-1">${head('Five Steps From <span>Sign-Up to Report</span>', 'Select a step to see what you do and what the app does for you.')}
        <div data-steps>${steps(0)}</div></section>
      <section class="gate-section" id="gatePrivacy" tabindex="-1">${head('Where Your <span>Records Are Kept</span>', 'In this browser, locked with a password only you know.')}
        <dl class="gate-cols">
          <div><dt>${icon('lock')}Encrypted</dt><dd>Your account and records are locked with your password (AES-256) before they are saved.</dd></div>
          <div><dt>${icon('database')}Only in This Browser</dt><dd>Nothing is sent to a server. To use another device, restore a backup file there.</dd></div>
          <div><dt>${icon('key')}No Password Emails</dt><dd>Your recovery key sets a new password. Without the password or that key, nobody can open the records.</dd></div>
        </dl></section>
      <section class="gate-section gate-faq" id="gateFaq" tabindex="-1">${head('Questions <span>and Answers</span>', 'About your password, your backups and who can see what.')}
        <div>${FAQ.map(([q, a]) => `<details><summary>${q}${icon('plus')}</summary><p>${a}</p></details>`).join('')}</div></section>
      ${cta ? `<section class="gate-end"><h2>Your Records, Behind Your Password</h2><p class="gate-lead">The form is at the top of this page.</p><button type="button" class="gate-outline" data-to-form>${cta}</button></section>` : ''}
      <footer class="gate-foot">${brand}<p>Records are encrypted and kept in this browser only. People shown in the app’s screens are fictional.</p></footer>
    </div></div>`;
  /** cta: label of the buttons that lead back to the form. */
  const page = (side, cta) => nav(cta) + hero(side) + about(cta);

  /** vm: { old: { employees, courses } of earlier unencrypted records, or null } */
  function signUp(vm) {
    const start = vm.old
      ? `<p class="gate-keep">${icon('lock')}<span>The ${plural(vm.old.employees, 'employee')} and ${plural(vm.old.courses, 'training course')} already in this browser will be encrypted and kept.</span></p>`
      : '<label class="gate-check"><input type="checkbox" name="samples" checked><span>Start with sample records</span></label>';
    return page(card('signUp', 'Create Your Account', 'It takes one step. You get a recovery key next.',
      input('name', 'Full name', 'text', 'name') + input('email', 'Email', 'email', 'username') + newPassword + start, 'Create Account'), 'Create Account');
  }

  /** vm: { needsEmail, note } */
  const signIn = vm => page(card('signIn', 'Welcome Back', esc(vm.note || 'Sign in to open your training records.'),
    (vm.needsEmail ? input('email', 'Email', 'email', 'username') : '') + input('password', 'Password', 'password', 'current-password'), 'Sign In',
    '<p class="gate-after"><button type="button" class="link-btn" data-show="reset">Forgot your password?</button></p>'), 'Sign In');
  const reset = () => page(card('reset', 'Reset Your Password', 'Enter the recovery key you saved when you created your account.',
    input('key', 'Recovery key', 'password', 'off') + newPassword, 'Set New Password',
    '<p class="gate-after"><button type="button" class="link-btn" data-show="signIn">Back to sign in</button><button type="button" class="link-btn" data-erase>No recovery key? Erase and start over</button></p>'), 'Reset Password');
  const unsupported = text => page(`<div class="gate-card"><h2>Your Records Cannot Be Opened Here</h2><p class="gate-text">${esc(text)}</p></div>`);

  App.views.gate = { signUp, signIn, reset, unsupported, steps };
})(window.App);
