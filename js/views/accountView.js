/* View: the signed-in account (sidebar button and Account dialog) and the recovery key. */
(function (App) {
  'use strict';
  const { esc, initials } = App.core.utils;
  const { icon } = App.views.components;
  const face = a => `<span class="acct-face" aria-hidden="true">${a && a.name ? esc(initials(a.name)) : icon('user')}</span>`;

  /** Content of the account button; a: { name, email } or null. */
  const button = a => `${face(a)}<span class="side-label acct-text"><strong>${esc(a ? a.name : 'Your account')}</strong><span>${esc(a ? a.email : 'Add your name and email')}</span></span>`;

  const act = (a, label, ic, cls = 'btn-secondary') => `<button type="button" class="btn ${cls}" data-a="${a}">${icon(ic)}<span>${label}</span></button>`;
  const ROLES = { owner: 'the owner', editor: 'an editor', viewer: 'a viewer (read only)' };
  /** Supabase only: the team, its code to share, and (for the owner) a way to change the code. */
  function team() {
    const t = App.models.backend.team();
    if (!t) return '';
    const head = `<h3 class="data-h">Team</h3>
    <p class="muted small">${esc(t.name)}. You are ${ROLES[t.role] || t.role}.</p>`;
    if (!t.code && t.role !== 'owner') return head; // e.g. the test team, which nobody can join
    return `${head}
    ${t.code ? `<p class="team-code-row"><span class="muted small">Team code</span><output class="team-code" aria-label="Team code">${esc(t.code)}</output></p>` : '<p class="muted small">This team has no code yet.</p>'}
    <div class="data-actions">${t.code ? act('copy-code', 'Copy team code', 'file') : ''}${t.role === 'owner' ? act('team-code', t.code ? 'Change team code' : 'Set team code', 'key') : ''}</div>
    <p class="muted small">Colleagues sign up with their own email, then enter this code to join. Changing the code does not remove people who already joined.</p>`;
  }
  const body = a => `<div class="acct-head">${face(a)}<div><strong>${esc(a ? a.name : 'No name yet')}</strong><p>${esc(a ? a.email : 'Add your name and email to sign in with them.')}</p></div>
      ${a && a.test ? '' : act('profile', a ? 'Edit' : 'Add details', 'edit')}</div>
    ${App.models.backend.cloud ? `${team()}${a && a.test ? `<h3 class="data-h">Test Account</h3>
    <p class="muted small">This shared account is for trying the tracker with sample records, so its name, email and password cannot be changed here. Create your own account to keep real records.</p>` : `<h3 class="data-h">Password</h3>
    <p class="muted small">If you forget it, choose “Forgot password?” on the log-in form. We email you a 6-digit code to set a new one.</p>
    <div class="data-actions">${act('password', 'Change password', 'lock')}</div>`}
    <h3 class="data-h">Where Your Records Are</h3>
    <p class="muted small">In your organization's Supabase database. Everyone in your team sees the same records.${a && a.test ? '' : ' A new email address counts after you enter the 6-digit code we send to it.'}</p>`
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
