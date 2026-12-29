/* View: the signed-in account (sidebar button and Account dialog) and the recovery key. */
(function (App) {
  'use strict';
  const { esc, initials } = App.core.utils;
  const { icon } = App.views.components;
  const face = a => `<span class="acct-face" aria-hidden="true">${a && a.name ? esc(initials(a.name)) : icon('user')}</span>`;

  /** Content of the account button; a: { name, email } or null. */
  const button = a => App.models.backend.accessCode
    ? `${face({ name: 'Team Access' })}<span class="side-label acct-text"><strong>Team Access</strong><span>Shared access code</span></span>`
    : `${face(a)}<span class="side-label acct-text"><strong>${esc(a ? a.name : 'Your account')}</strong><span>${esc(a ? a.email : 'Add your name and email')}</span></span>`;

  const act = (a, label, ic, cls = 'btn-secondary') => `<button type="button" class="btn ${cls}" data-a="${a}">${icon(ic)}<span>${label}</span></button>`;
  const codeBody = () => `<div class="acct-head">${face({ name: 'Team Access' })}<div><strong>Team Access</strong><p>Signed in with the shared access code</p></div></div>
    <h3 class="data-h">Access Code</h3>
    <p class="muted small">Everyone opens the tracker with this code. Change it when someone leaves the team; the others then need the new code the next time they sign in.</p>
    <div class="data-actions">${act('password', 'Change access code', 'lock')}</div>
    <h3 class="data-h">Where Your Records Are</h3>
    <p class="muted small">In your organization's Supabase database. Everyone with the access code sees the same records.</p>`;
  const body = a => App.models.backend.accessCode ? codeBody() : emailBody(a);
  const emailBody = a => `<div class="acct-head">${face(a)}<div><strong>${esc(a ? a.name : 'No name yet')}</strong><p>${esc(a ? a.email : 'Add your name and email to sign in with them.')}</p></div>
      ${act('profile', a ? 'Edit' : 'Add details', 'edit')}</div>
    ${App.models.backend.cloud ? `<h3 class="data-h">Password</h3>
    <p class="muted small">If you forget it, use “Forgot your password?” on the sign-in form to get a reset link by email.</p>
    <div class="data-actions">${act('password', 'Change password', 'lock')}</div>
    <h3 class="data-h">Where Your Records Are</h3>
    <p class="muted small">In your organization's Supabase database. Everyone in your workspace sees the same records. A new email address takes effect after you confirm it from your inbox.</p>`
    : `<h3 class="data-h">Password and Recovery</h3>
    <p class="muted small">The recovery key sets a new password if you forget yours.</p>
    <div class="data-actions">${act('password', 'Change password', 'lock')}${act('recovery', 'New recovery key', 'key')}</div>
    <h3 class="data-h">Where Your Records Are</h3>
    <p class="muted small">This account and its records are encrypted and kept in this browser only. To move to another device, restore a backup there.</p>`}`;
  const foot = `${act('signout', 'Sign out', 'logout', 'btn-ghost')}<button type="button" class="btn btn-primary" data-close>Done</button>`;

  /** The recovery key with Copy and Download, shown once. */
  const recoveryKey = key => `<p>This key sets a new password if you forget yours. It is shown only once, so save it in a password manager, or print it and keep it away from this computer.</p>
    <output class="recovery-key" aria-label="Recovery key">${esc(key)}</output>
    <div class="recovery-tools"><button type="button" class="btn btn-secondary" data-key-copy>${icon('file')}<span>Copy key</span></button><button type="button" class="btn btn-secondary" data-key-save>${icon('download')}<span>Download as text</span></button></div>
    <label class="gate-check"><input type="checkbox" data-key-saved><span>I saved this key somewhere safe</span></label>`;

  App.views.account = { button, body, foot, recoveryKey };
})(window.App);
