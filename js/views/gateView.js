/* View: the screens before the app opens: welcome with sign-up, sign-in, password reset. */
(function (App) {
  'use strict';
  const { esc, plural } = App.core.utils;
  const { icon, avatar, statusBadge } = App.views.components;
  const MIN = App.models.backend.minPassword;
  /** True when records are kept in Supabase (see src/backend/supabase.ts) instead of this browser. */
  const cloud = () => !!App.models.backend.cloud;

  /** One labelled field. live: which helper text follows the typing (email, newPassword, confirm, password, otp, teamCode;
   *  see liveHint in gateController.js). The helper line starts with `hint`. */
  const input = (name, label, type, auto, hint = '', live = '') => `<div class="gate-field"><label for="g_${name}">${label}</label>
      <div class="gate-input"><input id="g_${name}" name="${name}" type="${type}" autocomplete="${auto}" ${type === 'text' ? '' : 'autocapitalize="off" spellcheck="false" '}${auto === 'one-time-code' ? 'inputmode="numeric" ' : ''}${live ? `data-live="${live}" ` : ''}aria-required="true" aria-describedby="${hint || live ? `h_${name} ` : ''}gateError">
        ${type === 'password' ? `<button type="button" class="icon-btn" data-reveal="g_${name}" data-label="${label.toLowerCase()}" aria-label="Show ${label.toLowerCase()}">${icon('eye')}</button>` : ''}</div>
      ${hint || live ? `<p class="gate-hint" id="h_${name}"${hint ? '' : ' hidden'}>${hint}</p>` : ''}</div>`;
  // Helper lines stay empty until the person starts typing (see liveHint in gateController.js).
  const email = () => input('email', 'Email', 'email', 'username', '', 'email');
  const newPassword = input('password', 'Password', 'password', 'new-password', '', 'newPassword')
    + input('confirm', 'Confirm password', 'password', 'new-password', '', 'confirm');
  /** The 6-digit code Supabase emails for confirming an account, resetting a password or changing the email. */
  const otp = () => `<div class="gate-field"><label for="g_code">6-digit code</label>
      ${App.views.components.otpBoxes('g_code', 'data-live="otp" aria-required="true" aria-describedby="h_code gateError"')}
      <p class="gate-hint" id="h_code" hidden></p></div>`;

  /** The white card with the form of one screen. */
  const card = (mode, title, text, fields, submit, after = '', top = '') => `<form class="gate-card" data-gate="${mode}" novalidate>
      ${top}<h2>${title}</h2><p class="gate-text">${text}</p>
      ${fields}
      <p class="gate-error" id="gateError" role="alert" hidden></p>
      <button type="submit" class="btn btn-primary gate-submit">${submit}</button>${after}</form>`;

  const LINKS = [['gateTry', 'Try It'], ['gateSteps', 'How It Works'], ['gateFaq', 'Questions']];
  const brand = `<div class="gate-brand"><img src="assets/logo.png?v=20261229i" width="42" height="42" alt="Plant Construction logo"><span><strong>Plant Construction</strong><span>Training &amp; Resume Tracker</span></span></div>`;
  /** Links to the policies; they open in a new tab so a half-filled form is kept. */
  const legal = `<nav class="gate-legal" aria-label="Legal"><a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a><a href="terms.html" target="_blank" rel="noopener">Terms of Service</a><a href="third-party-notices.html" target="_blank" rel="noopener">Third-Party Notices</a></nav>`;
  /** Required on Create account: the person confirms their age and accepts the terms (no birth date is asked for or kept). */
  const consent = `<label class="gate-check gate-consent"><input type="checkbox" name="consent" aria-required="true"><span>I am 18 or older and agree to the <a href="terms.html" target="_blank" rel="noopener">Terms of Service</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</span></label>`;

  /** "Continue with Google" above the email form (Supabase only). It stays hidden until the project is known to
   *  have Google turned on (see gateController), so a project without it never shows a button that fails.
   *  The G is Google's own mark, as its sign-in branding asks. */
  const G = '<svg class="g-mark" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>';
  const google = mode => {
    if (!cloud()) return '';
    const known = App.models.backend.googleKnown && App.models.backend.googleKnown();
    const note = mode === 'signIn'
      ? '<p class="gate-google-note">New to the tracker? Continuing with Google creates your account, and confirms you are 18 or older and agree to the <a href="terms.html" target="_blank" rel="noopener">Terms of Service</a> and <a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>'
      : '';
    return `<div class="gate-google" data-google-box${known ? '' : ' hidden'}>
        <button type="button" class="btn gate-google-btn" data-google>${G}<span>Continue with Google</span></button>${note}
        <p class="gate-or"><span>or with your email</span></p></div>`;
  };

  const nav = `<header class="gate-wrap gate-nav">${brand}
      <nav class="gate-links" aria-label="On this page">${LINKS.map(([id, label]) => `<button type="button" data-goto="${id}">${label}</button>`).join('')}</nav>
      <button type="button" class="icon-btn theme-toggle" data-action="theme">${icon('moon', 'ico-moon')}${icon('sun', 'ico-sun')}</button></header>`;
  /** The photo fills the first screen: headline at the bottom left, form on the right. */
  const hero = side => `<section class="gate-hero"><div class="gate-photo"><img src="assets/welcome.webp" srcset="assets/welcome-1000.webp 1000w, assets/welcome.webp 2000w" sizes="100vw" width="2000" height="1333" fetchpriority="high" alt=""></div>
      <div class="gate-wrap gate-main"><div class="gate-copy"><h1>Every Training Record in One Place</h1>
        <p>${cloud() ? 'Employee profiles, resumes, attendance and reports, shared with your team. Everyone logs in with their own email.' : 'Employee profiles, resumes, attendance and reports, locked with your password and kept in this browser.'}</p></div>
        ${side}</div></section>`;

  /* The try-it example: [sample photo number, name, position] */
  const PEOPLE = [[1, 'Andrea Villanueva', 'Human Resources Manager'], [2, 'Marco Dela Cruz', 'Senior Software Engineer'], [3, 'Bea Ramos', 'Training Specialist'], [8, 'Daniel Ocampo', 'IT Support Specialist']];
  const MARKS = ['Present', 'Late', 'Absent'];
  const demoStart = ['Present', 'Late', 'Present', ''];
  const face = (i, size) => avatar({ id: String(i), name: PEOPLE[i][1], photo: `assets/people/${PEOPLE[i][0]}.jpg` }, size);
  /** The two cards that follow the marks: history of person `i`, and the report. */
  function demo(marks, i) {
    const count = m => marks.filter(x => x === m).length, marked = marks.filter(Boolean).length, left = marks.length - marked;
    const attended = count('Present') + count('Late');
    return `<article class="gate-profile"><h3>Their Profile Updates</h3>
        <div class="gate-who">${face(i, 'lg')}<p><strong>${PEOPLE[i][1]}</strong><span>${PEOPLE[i][2]}</span></p></div>
        <ul class="gate-history"><li class="is-new"><span>Workplace Safety</span>${statusBadge(marks[i])}</li><li><span>Data Privacy Essentials</span>${statusBadge('Present')}</li></ul></article>
      <article class="gate-report"><h3>So Does Your Report</h3>
        <p class="gate-rate"><strong>${Math.round(attended / marked * 100)}%</strong><span>attended, ${attended} of ${marked} marked</span></p>
        <div class="gate-bar" aria-hidden="true">${[...MARKS, ''].map(m => count(m) ? `<i class="seg-${m ? m.toLowerCase() : 'not-marked'}" style="flex-grow:${count(m)}"></i>` : '').join('')}</div>
        <ul class="gate-legend">${MARKS.map(m => `<li><i class="seg-${m.toLowerCase()}"></i>${m} <strong>${count(m)}</strong></li>`).join('')}${left ? `<li><i class="seg-not-marked"></i>Not marked <strong>${left}</strong></li>` : ''}</ul></article>`;
  }
  const STEPS = () => [
    cloud() ? ['Create Account, Then Join Your Team', 'Use your work email, then enter your team code or create a team.'] : ['Create Account', 'Then save the recovery key you are given.'],
    ['Add Employees', 'Enter their details, resume and certifications.'],
    ['Schedule Courses', 'Set the date, then register employees.'],
    ['Mark Attendance', 'Open a course and mark each person.'],
    ['Download Reports', 'Filter a report, then choose the file type.']
  ];
  const CLOUD_FAQ = [
    ['Who can see my records?', 'Only people who joined your team with its team code, each logging in with their own email. Excel, CSV and PDF files you download are not protected, so keep them somewhere private.'],
    ['How do colleagues join?', 'They choose Create account below the log-in form, sign up with their own email, then enter your team code. The team owner finds the code under Account.'],
    ['What if I forget my password?', 'Choose “Forgot password?” on the log-in form. We email you a 6-digit code to set a new one.'],
    ['Can I delete my account?', 'Yes, under Account. Your account is deleted for good after 30 days; logging in before then brings it back.'],
    ['What if two people change something at once?', 'The second save is stopped and that person sees the newer version, so nobody overwrites someone else without knowing.']
  ];
  const LOCAL_FAQ = [
    ['Who can see my records?', 'Only someone who uses this browser and knows your password or recovery key. Excel, CSV and PDF files you download are not encrypted, so keep them somewhere private.'],
    ['What if I forget my password?', 'Enter your recovery key on the sign-in form to set a new one. Without the password or that key, nobody can open the records.'],
    ['How do I move to another computer?', 'Download a backup under Data &amp; Backup, then restore it on the other computer. The two copies do not update each other.'],
    ['What happens if I clear my browser data?', 'The records in this browser are deleted. Download a backup regularly so you can restore them.']
  ];
  const FAQ = () => (cloud() ? CLOUD_FAQ : LOCAL_FAQ);
  const KEPT = () => (cloud()
    ? [['lock', 'Sent only over an encrypted connection (https)'], ['database', 'Kept in your organization\'s database, visible only to your team'], ['download', 'Backups are encrypted with your password']]
    : [['lock', 'Encrypted before saving, with AES-256'], ['database', 'Kept in this browser, never sent to a server'], ['download', 'Backups are encrypted too']]);
  /** A working example, the steps, and where records are kept: below the form on every screen. cta: label of the button back to the form. */
  const about = cta => `<section class="gate-wrap gate-section" id="gateTry" tabindex="-1">
        <header class="gate-head"><h2>Mark Attendance Once. <span>The Rest Updates Itself.</span></h2><p>Try it: choose a mark for Daniel, then watch the profile and the report. These people are fictional and nothing here is saved.</p></header>
        <div class="gate-try"><article class="gate-sheet"><h3>Workplace Safety</h3><p>Seminar with four registered employees</p>
            <ul>${PEOPLE.map(([, name, position], i) => `<li>${face(i, 'md')}<p><strong>${name}</strong><span>${position}</span></p>
              <div class="att-seg" role="group" aria-label="Attendance of ${name}" data-person="${i}">${MARKS.map(m => `<button type="button" class="att-btn att-${m.toLowerCase()}${demoStart[i] === m ? ' on' : ''}" data-mark="${m}" aria-pressed="${demoStart[i] === m}">${m}</button>`).join('')}</div></li>`).join('')}</ul></article>
          <div class="gate-live" data-demo aria-live="polite">${demo(demoStart, 3)}</div></div></section>
      <section class="gate-section gate-wall" id="gateSteps" tabindex="-1"><div class="gate-wrap"><header class="gate-head"><h2>Five Steps From <span>Sign-Up to Report</span></h2></header>
        <ol class="gate-notes">${STEPS().map(([name, text], i) => `<li><i aria-hidden="true">${i + 1}</i><h3>${name}</h3><p>${text}</p></li>`).join('')}</ol></div></section>
      <section class="gate-wrap gate-section gate-faq" id="gateFaq" tabindex="-1">
        <div class="gate-key"><h2>${cloud() ? 'Your Records, Shared Only With Your Team' : 'Your Records, Locked With Your Password'}</h2>
          <ul>${KEPT().map(([ic, text]) => `<li>${icon(ic)}<span>${text}</span></li>`).join('')}</ul>
          ${cloud() ? '' : `<div class="gate-recovery">${icon('key')}<p><strong>Recovery Key</strong><span aria-hidden="true">••••• ••••• ••••• ••••• •••••</span><span>You get one when you create your account. It sets a new password if you forget yours.</span></p></div>`}</div>
        <div><h2>Questions <span>and Answers</span></h2>
          ${FAQ().map(([q, a]) => `<details><summary>${q}${icon('plus')}</summary><p>${a}</p></details>`).join('')}</div></section>
      <footer class="gate-wrap gate-foot">${brand}${legal}${cta ? `<button type="button" class="btn btn-primary" data-to-form>${cta}</button>` : ''}</footer>`;
  const page = (side, cta) => nav + hero(side) + about(cta);

  /** Two linked screens shown as one switch: [[screen, label]], the current one pressed. */
  const tabs = (label, items, on) => `<div class="gate-switch" role="group" aria-label="${label}">${items.map(([s, text]) =>
    `<button type="button" data-show="${s}" aria-pressed="${s === on}">${text}</button>`).join('')}</div>`;
  /** Below the main button: a quiet line that leads to the other screen (create account / log in). */
  const alt = (text, screen, label) => `<p class="gate-alt">${text} <button type="button" class="link-btn" data-show="${screen}">${label}</button></p>`;

  /** vm: { old: { employees, courses } of earlier unencrypted records, or null } */
  function signUp(vm) {
    if (cloud()) {
      return page(card('signUp', 'Create Your Account', 'Step 1 of 2. Next, you join your team with its code, or create a team.',
        google('signUp') + input('name', 'Full name', 'text', 'name') + email() + newPassword + consent, 'Create Account', alt('Already have an account?', 'signIn', 'Log in')), 'Create Account');
    }
    const start = vm && vm.old
      ? `<p class="gate-keep">${icon('lock')}<span>The ${plural(vm.old.employees, 'employee')} and ${plural(vm.old.courses, 'training course')} already in this browser will be encrypted and kept.</span></p>`
      : ''; // a new account starts empty; only the shared test account has sample records
    return page(card('signUp', 'Create Your Account', 'It takes one step. You get a recovery key next.',
      input('name', 'Full name', 'text', 'name') + email() + newPassword + start + consent, 'Create Account'), 'Create Account');
  }

  /** vm: { needsEmail, note } */
  const signIn = vm => page(card('signIn', 'Welcome Back', esc(vm.note || (cloud() ? 'Log in to open your team\'s training records.' : 'Sign in to open your training records.')),
    (vm.needsEmail ? google('signIn') + email() : '') + input('password', 'Password', 'password', 'current-password', '', 'password')
    + '<p class="gate-forgot"><button type="button" class="link-btn" data-show="reset">Forgot password?</button></p>', cloud() ? 'Log In' : 'Sign In',
    (cloud() ? alt('Don\'t have an account?', 'signUp', 'Create account') : '')), cloud() ? 'Log In' : 'Sign In');

  /* Step 2 (Supabase): join a team with its code, or create one and choose the code. */
  const teamTabs = on => tabs('Join or create a team', [['joinTeam', 'Join a Team'], ['createTeam', 'Create a Team']], on);
  const teamAfter = () => {
    const a = App.models.backend.account();
    return `<p class="gate-after gate-who-am-i">${a ? `Logged in as ${esc(a.email)}.` : ''}<button type="button" class="link-btn" data-new-account>Use a different account</button></p>`;
  };
  const joinTeam = () => page(card('joinTeam', 'Join Your Team', 'Step 2 of 2. Enter the team code you were given.',
    input('code', 'Team code', 'text', 'off', '', 'teamCode'), 'Join Team', teamAfter(), teamTabs('joinTeam')), 'Join Team');
  const createTeam = () => {
    const min = App.models.backend.minTeamCode;
    return page(card('createTeam', 'Create a Team', `Step 2 of 2. You become the team owner, and the team starts empty. Colleagues join with the code you choose here: at least ${min} characters, hard to guess.`,
      input('team', 'Team name', 'text', 'organization')
      + input('code', 'Team code', 'text', 'off', '', 'teamCode')
      + `<button type="button" class="link-btn gate-suggest" data-suggest>Suggest a hard-to-guess code</button>`,
      'Create Team', teamAfter(), teamTabs('createTeam')), 'Create Team');
  };
  const cloudReset = () => page(card('reset', 'Reset Your Password', 'Enter your email. We send you a 6-digit code to set a new password.',
    email(), 'Send Code',
    `<p class="gate-after"><button type="button" class="link-btn" data-show="signIn">Back to ${cloud() ? 'log in' : 'sign in'}</button></p>`), 'Reset Password');
  /* 6-digit codes from Supabase. vm: { email, note } */
  const resend = kind => `<button type="button" class="link-btn" data-resend="${kind}">Send a new code</button>`;
  const verifyEmail = vm => page(card('verifyEmail', 'Check Your Email', esc(vm.note || `We sent a 6-digit code to ${vm.email}. Enter it to confirm your account.`),
    otp(), 'Confirm Email', `<p class="gate-after">${resend('signup')}<button type="button" class="link-btn" data-show="signUp">Use a different email</button></p>`), 'Confirm Email');
  const resetCode = vm => page(card('resetCode', 'Set a New Password', esc(`We sent a 6-digit code to ${vm.email}. Enter it with your new password.`),
    otp() + newPassword, 'Set New Password', `<p class="gate-after">${resend('recovery')}<button type="button" class="link-btn" data-show="signIn">Back to log in</button></p>`), 'Set New Password');
  const newPasswordPage = () => page(card('newPassword', 'Choose a New Password', 'Your reset link worked. Choose the password you will sign in with.',
    newPassword, 'Set New Password'), 'Set New Password');
  const reset = () => cloud() ? cloudReset() : localReset();
  const localReset = () => page(card('reset', 'Reset Your Password', 'Enter the recovery key you saved when you created your account.',
    input('key', 'Recovery key', 'password', 'off') + newPassword, 'Set New Password',
    '<p class="gate-after"><button type="button" class="link-btn" data-show="signIn">Back to sign in</button><button type="button" class="link-btn" data-erase>No recovery key? Erase and start over</button></p>'), 'Reset Password');
  const unsupported = text => page(`<div class="gate-card"><h2>Your Records Cannot Be Opened Here</h2><p class="gate-text">${esc(text)}</p></div>`);

  App.views.gate = { signUp, signIn, reset, newPassword: newPasswordPage, verifyEmail, resetCode, joinTeam, createTeam, unsupported, demo, demoStart };
})(window.App);
