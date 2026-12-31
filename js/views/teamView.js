/* View: Team Members, where a team owner sets each person's access, answers requests or removes people (Supabase only). */
(function (App) {
  'use strict';
  const { esc, initials, fmtDate, plural } = App.core.utils;
  const { icon, optionList } = App.views.components;
  const ACCESS = [{ value: 'owner', label: 'Owner' }, { value: 'editor', label: 'Editor' }, { value: 'viewer', label: 'Viewer' }];

  const loading = () => App.views.skeleton.people(3);
  const failed = msg => `<div class="team-failed" role="alert"><p>${esc(msg)}</p><button type="button" class="btn btn-secondary" data-team-retry>Try again</button></div>`;

  /** What to call a person: their name, or the email when they have not given one. */
  const called = m => m.name || m.email;
  const member = m => {
    const who = esc(called(m)), id = esc(m.id);
    return `<li class="team-row">
      <span class="acct-face team-face" aria-hidden="true">${esc(initials(called(m)))}</span>
      <div class="team-who"><strong>${who}${m.you ? ' (you)' : ''}${m.isNew ? ' <span class="tag">New</span>' : ''}</strong>${m.name ? `<span>${esc(m.email)}</span>` : ''}<span class="small muted">Joined ${esc(fmtDate(m.joined))}</span></div>
      ${m.you ? '<span class="tag">Owner</span>' : `<div class="team-access"><select data-team-role="${id}" aria-label="Access for ${who}">${optionList(ACCESS, m.role)}</select>
        <button type="button" class="icon-btn outline danger tip tip-left" data-team-remove="${id}" aria-label="Remove ${who}" data-tip="Remove">${icon('trash')}</button></div>`}
      ${m.requested ? `<div class="team-request"><span>Asks for edit access</span><button type="button" class="btn btn-ghost btn-sm" data-team-decline="${id}" aria-label="Decline edit access for ${who}">Decline</button><button type="button" class="btn btn-primary btn-sm" data-team-allow="${id}" aria-label="Allow ${who} to edit">Allow</button></div>` : ''}</li>`;
  };
  const list = members => `<p class="team-intro">${plural(members.length, 'person', 'people')} in this team. <strong>Owners</strong> manage the team and its records. <strong>Editors</strong> can change records. <strong>Viewers</strong> can only read them.</p>
    <ul class="team-list">${members.map(member).join('')}</ul>
    ${members.length === 1 ? '<p class="acct-note">Nobody else has joined yet. Give colleagues the team code from your Account, and they appear here once they join.</p>' : ''}`;

  App.views.team = { loading, failed, list, called };
})(window.App);
