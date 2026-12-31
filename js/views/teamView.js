/* View: Team Members, where the team owner sets each person's access or removes them (Supabase only). */
(function (App) {
  'use strict';
  const { esc, initials, fmtDate, plural } = App.core.utils;
  const { icon, optionList } = App.views.components;
  const ACCESS = [{ value: 'editor', label: 'Editor' }, { value: 'viewer', label: 'Viewer' }];

  const loading = () => App.views.skeleton.people(3);
  const failed = msg => `<div class="team-failed" role="alert"><p>${esc(msg)}</p><button type="button" class="btn btn-secondary" data-team-retry>Try again</button></div>`;

  /** What to call a person: their name, or the email when they have not given one. */
  const called = m => m.name || m.email;
  const member = m => {
    const who = esc(called(m)), owner = m.role === 'owner';
    return `<li class="team-row">
      <span class="acct-face team-face" aria-hidden="true">${esc(initials(called(m)))}</span>
      <div class="team-who"><strong>${who}${m.you ? ' (you)' : ''}</strong>${m.name ? `<span>${esc(m.email)}</span>` : ''}<span class="small muted">Joined ${esc(fmtDate(m.joined))}</span></div>
      ${owner ? '<span class="tag">Owner</span>' : `<div class="team-access"><select data-team-role="${esc(m.id)}" aria-label="Access for ${who}">${optionList(ACCESS, m.role)}</select>
        <button type="button" class="icon-btn outline danger tip tip-left" data-team-remove="${esc(m.id)}" aria-label="Remove ${who}" data-tip="Remove">${icon('trash')}</button></div>`}</li>`;
  };
  const list = members => `<p class="team-intro">${plural(members.length, 'person', 'people')} in this team. <strong>Editors</strong> can change records. <strong>Viewers</strong> can only read them.</p>
    <ul class="team-list">${members.map(member).join('')}</ul>
    ${members.length === 1 ? '<p class="acct-note">Nobody else has joined yet. Give colleagues the team code from your Account, and they appear here once they join.</p>' : ''}`;

  /** Below the removal message: a new team code keeps the person from coming back. */
  const newCode = '<label class="gate-check"><input type="checkbox" data-new-code checked><span>Change the team code too</span></label><p class="help">They know the current code and could join again with it. Colleagues already in the team are not affected.</p>';

  App.views.team = { loading, failed, list, newCode, called };
})(window.App);
