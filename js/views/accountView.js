/* View: the signed-in account (sidebar button and Account dialog) and the recovery key. */
(function (App) {
  'use strict';
  const { esc, initials } = App.core.utils;
  const { icon } = App.views.components;
  /** The profile picture, or the initials when there is none. */
  const face = (a, cls = '') => (a && a.photo
    ? `<img class="acct-face ${cls}" src="${esc(a.photo)}" alt="" width="52" height="52">`
    : `<span class="acct-face ${cls}" aria-hidden="true">${a && a.name ? esc(initials(a.name)) : icon('user')}</span>`);

  /** Content of the account button; a: { name, email, photo? } or null; news: people waiting for the team owner. */
  const button = (a, news = 0) => `${face(a)}${news ? `<span class="acct-badge" aria-hidden="true">${news > 9 ? '9+' : news}</span>` : ''}<span class="side-label acct-text"><strong>${esc(a ? a.name : 'Your account')}</strong><span>${esc(a ? a.email : 'Add your name and email')}</span></span>`;

  const act = (a, label, ic = '', cls = 'btn-secondary') => `<button type="button" class="btn ${cls}" data-a="${a}">${ic ? icon(ic) : ''}<span>${label}</span></button>`;
  /** Icon-only button; its name shows beside it on hover and keyboard focus. */
  const ico = (a, label, ic, cls = '') => `<button type="button" class="icon-btn outline tip tip-left${cls}" data-a="${a}" aria-label="${label}" data-tip="${label}">${icon(ic)}</button>`;
  /** One line of the dialog: what it is, its value, and what can be done with it. */
  const row = (label, value, actions = '') => `<div class="acct-row"><dt>${label}</dt><dd>${value}</dd>${actions ? `<dd class="acct-row-actions">${actions}</dd>` : ''}</div>`;
  const ROLES = { owner: 'Owner', editor: 'Editor', viewer: 'Viewer' };

  /** Supabase only: the team, its code, and leaving it (editor, viewer) or managing and deleting it (owner).
   *  fixed: the shared test account, which stays in its team. */
  function team(fixed = false) {
    const t = App.models.backend.team();
    if (!t) return '';
    const owner = t.role === 'owner';
    const code = t.code
      ? row('Team code', `<output class="team-code" aria-label="Team code">${esc(t.code)}</output>`, `${ico('copy-code', 'Copy team code', 'copy')}${owner ? ico('team-code', 'Change team code', 'edit') : ''}`)
      : owner ? row('Team code', '<span class="muted">Not set</span>', ico('team-code', 'Set team code', 'edit')) : '';
    const news = owner ? App.controllers.team.waiting() : 0;
    // A viewer asks for edit access here; an owner answers under Manage members.
    const access = t.role !== 'viewer' ? '' : t.requested
      ? row('Access', '<span class="muted">You asked for edit access. An owner has not answered yet.</span>')
      : row('Access', '<span class="muted">You can only read the records</span>', '<button type="button" class="btn btn-secondary btn-sm" data-a="request-edit">Request Edit Access</button>');
    const end = owner
      ? row('Delete team', '<span class="muted">Deletes its records for everyone</span>', ico('delete-team', 'Delete team', 'trash', ' danger'))
      : fixed ? '' : row('Leave team', '<span class="muted">Your account and the team\'s records stay</span>', ico('leave-team', 'Leave team', 'logout', ' danger'));
    return `<section class="acct-section"><h3 class="acct-h">Team</h3><dl class="acct-list">
      ${row('Team', `${esc(t.name)} <span class="tag">${ROLES[t.role] || esc(t.role)}</span>`, owner ? `${news ? `<span class="tag">${news} new</span>` : ''}${ico('members', 'Manage members', 'users')}` : '')}${access}${code}${end}</dl></section>`;
  }

  function body(a) {
    const B = App.models.backend, fixed = !!(a && a.test); // the shared test account keeps its details
    const tip = a && a.photo ? 'Change photo' : 'Upload photo';
    const photo = a && !fixed ? `<div class="acct-row-actions">
        <label class="icon-btn outline tip tip-left file-btn" data-tip="${tip}">${icon('upload')}<input type="file" accept="image/*" data-acct-photo class="visually-hidden-input" aria-label="${tip}"></label>
        ${a.photo ? ico('photo-remove', 'Remove photo', 'trash', ' danger') : ''}</div>` : '';
    const hero = `<div class="acct-hero">${face(a, 'acct-face-lg')}<div class="acct-who">
        <strong>${esc(a ? a.name : 'No name yet')}</strong><span>${esc(a ? a.email : 'Add your name and email to sign in with them.')}</span></div>${photo}</div>`;
    if (!a) return `${hero}<div class="data-actions">${act('profile', 'Add details', 'edit')}</div>`;
    if (fixed) return `${hero}<p class="acct-note">Shared test account with sample records. Its details cannot be changed.</p>${B.cloud ? team(true) : ''}`;
    return `${hero}
      <section class="acct-section"><h3 class="acct-h">Profile</h3><dl class="acct-list">
        ${row('Name', esc(a.name), ico('name', 'Edit name', 'edit'))}
        ${row('Email', esc(a.email), ico('email', 'Change email', 'mail'))}</dl></section>
      <section class="acct-section"><h3 class="acct-h">Security</h3><dl class="acct-list">
        ${a.google ? row('Google', '<span class="muted">You can log in with Google</span>') : ''}
        ${a.hasPassword === false
          ? row('Password', '<span class="muted">Not set</span>', ico('password', 'Set a password', 'lock'))
          : row('Password', '<span aria-label="Hidden">••••••••</span>', ico('password', 'Change password', 'lock'))}
        ${B.cloud ? '' : row('Recovery key', '<span class="muted">Sets a new password if you forget yours</span>', ico('recovery', 'New recovery key', 'key'))}</dl></section>
      ${B.cloud ? team() : ''}
      <section class="acct-section"><dl class="acct-list">
        ${row('Delete account', '<span class="muted">You have 30 days to change your mind</span>', ico('delete-account', 'Delete account', 'trash', ' danger'))}</dl></section>
      <p class="acct-legal"><a href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a><a href="terms.html" target="_blank" rel="noopener">Terms of Service</a><a href="third-party-notices.html" target="_blank" rel="noopener">Third-Party Notices</a></p>`;
  }
  const foot = `${act('signout', 'Sign out', 'logout', 'btn-ghost')}<button type="button" class="btn btn-primary" data-close>Done</button>`;

  /** The recovery key with Copy and Download, shown once. */
  const recoveryKey = key => `<p>This key sets a new password if you forget yours. It is shown only once, so save it in a password manager, or print it and keep it away from this computer.</p>
    <output class="recovery-key" aria-label="Recovery key">${esc(key)}</output>
    <div class="recovery-tools"><button type="button" class="btn btn-secondary" data-key-copy>${icon('file')}<span>Copy key</span></button><button type="button" class="btn btn-secondary" data-key-save>${icon('download')}<span>Download as text</span></button></div>
    <label class="gate-check"><input type="checkbox" data-key-saved><span>I saved this key somewhere safe</span></label>`;

  App.views.account = { button, body, foot, recoveryKey };
})(window.App);
