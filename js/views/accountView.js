/* View: the signed-in account (sidebar button and Account dialog) and the recovery key. */
(function (App) {
  'use strict';
  const { esc, initials } = App.core.utils;
  const { icon } = App.views.components;
  /** The profile picture, or the initials when there is none. */
  const face = (a, cls = '') => (a && a.photo
    ? `<img class="acct-face ${cls}" src="${esc(a.photo)}" alt="" width="52" height="52">`
    : `<span class="acct-face ${cls}" aria-hidden="true">${a && a.name ? esc(initials(a.name)) : icon('user')}</span>`);

  /** Content of the account button; a: { name, email, photo? } or null. */
  const button = a => `${face(a)}<span class="side-label acct-text"><strong>${esc(a ? a.name : 'Your account')}</strong><span>${esc(a ? a.email : 'Add your name and email')}</span></span>`;

  const act = (a, label, ic = '', cls = 'btn-secondary') => `<button type="button" class="btn ${cls}" data-a="${a}">${ic ? icon(ic) : ''}<span>${label}</span></button>`;
  /** One line of the dialog: what it is, its value, and what can be done with it. */
  const row = (label, value, actions = '') => `<div class="acct-row"><dt>${label}</dt><dd>${value}</dd>${actions ? `<dd class="acct-row-actions">${actions}</dd>` : ''}</div>`;
  const ROLES = { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' };

  /** Supabase only: the team, its code and (for the owner) changing the code. */
  function team() {
    const t = App.models.backend.team();
    if (!t) return '';
    const owner = t.role === 'owner';
    const code = t.code
      ? row('Team code', `<output class="team-code" aria-label="Team code">${esc(t.code)}</output>`, `${act('copy-code', 'Copy')}${owner ? act('team-code', 'Change') : ''}`)
      : owner ? row('Team code', '<span class="muted">Not set</span>', act('team-code', 'Set code')) : '';
    return `<section class="acct-section"><h3 class="acct-h">Team</h3><dl class="acct-list">
      ${row('Team', `${esc(t.name)} <span class="tag">${ROLES[t.role] || esc(t.role)}</span>`)}${code}</dl></section>`;
  }

  function body(a) {
    const B = App.models.backend, fixed = !!(a && a.test); // the shared test account keeps its details
    const photo = a && !fixed ? `<div class="acct-photo-actions">
        <label class="btn btn-secondary file-btn">${icon('upload')}<span>${a.photo ? 'Change photo' : 'Upload photo'}</span><input type="file" accept="image/*" data-acct-photo class="visually-hidden-input"></label>
        ${a.photo ? act('photo-remove', 'Remove', '', 'btn-ghost') : ''}</div>` : '';
    const hero = `<div class="acct-hero">${face(a, 'acct-face-lg')}<div class="acct-who">
        <strong>${esc(a ? a.name : 'No name yet')}</strong><span>${esc(a ? a.email : 'Add your name and email to sign in with them.')}</span>${photo}</div></div>`;
    if (!a) return `${hero}<div class="data-actions">${act('profile', 'Add details', 'edit')}</div>`;
    if (fixed) return `${hero}<p class="acct-note">Shared test account with sample records. Its details cannot be changed.</p>${B.cloud ? team() : ''}`;
    return `${hero}
      <section class="acct-section"><h3 class="acct-h">Profile</h3><dl class="acct-list">
        ${row('Name', esc(a.name), act('name', 'Edit'))}
        ${row('Email', esc(a.email), act('email', 'Change'))}</dl></section>
      <section class="acct-section"><h3 class="acct-h">Security</h3><dl class="acct-list">
        ${row('Password', '<span aria-label="Hidden">••••••••</span>', act('password', 'Change'))}
        ${B.cloud ? '' : row('Recovery key', '<span class="muted">Sets a new password if you forget yours</span>', act('recovery', 'New key'))}</dl></section>
      ${B.cloud ? team() : ''}`;
  }
  const foot = `${act('signout', 'Sign out', 'logout', 'btn-ghost')}<button type="button" class="btn btn-primary" data-close>Done</button>`;

  /** The recovery key with Copy and Download, shown once. */
  const recoveryKey = key => `<p>This key sets a new password if you forget yours. It is shown only once, so save it in a password manager, or print it and keep it away from this computer.</p>
    <output class="recovery-key" aria-label="Recovery key">${esc(key)}</output>
    <div class="recovery-tools"><button type="button" class="btn btn-secondary" data-key-copy>${icon('file')}<span>Copy key</span></button><button type="button" class="btn btn-secondary" data-key-save>${icon('download')}<span>Download as text</span></button></div>
    <label class="gate-check"><input type="checkbox" data-key-saved><span>I saved this key somewhere safe</span></label>`;

  App.views.account = { button, body, foot, recoveryKey };
})(window.App);
