/* Controller: Team Members (team owner, Supabase only). */
(function (App) {
  'use strict';
  const { $, esc } = App.core.utils;
  const V = App.views;
  const Backend = App.models.backend;
  const toast = (...a) => V.components.toast(...a);
  const problem = e => e.userMessage || e.message || 'Something went wrong. Try again.';

  App.controllers.team = {
    open() {
      const m = V.modal.open({ title: 'Team Members', size: 'md', body: V.team.loading(), footer: '<button type="button" class="btn btn-primary" data-close>Done</button>' });
      const body = $('.modal-body', m.el);
      let members = [];
      const byId = id => members.find(x => x.id === id);
      const draw = () => { body.innerHTML = V.team.list(members); };
      const load = async () => {
        try { members = await Backend.members(); draw(); } catch (e) { body.innerHTML = V.team.failed(problem(e)); }
      };

      const setAccess = async select => {
        const who = byId(select.dataset.teamRole), role = select.value;
        if (!who || role === who.role) return;
        select.disabled = true;
        try {
          await Backend.setMemberRole(who.id, role);
          who.role = role;
          toast(role === 'viewer' ? `${V.team.called(who)} can now only read the records.` : `${V.team.called(who)} can now change records.`);
        } catch (e) {
          toast(problem(e), 'error', 8000);
          return load(); // show what the team really looks like
        }
        select.disabled = false;
      };

      const remove = who => V.modal.form({
        title: 'Remove From Team?', size: 'sm', submitLabel: 'Remove', danger: true,
        intro: `<p><strong>${esc(V.team.called(who))}</strong> loses access to this team's records. Their account and the records they entered are kept.</p>`,
        fields: [{ key: 'code', type: 'custom', label: 'Team code', full: true, html: V.team.newCode }],
        async onSubmit(d, dialog) {
          const code = $('[data-new-code]', dialog.el).checked ? App.controllers.gate.suggestCode() : '';
          try { await Backend.removeMember(who.id, code); } catch (e) { return problem(e); }
          members = members.filter(x => x !== who);
          draw();
          setTimeout(() => $('.modal', m.el).focus(), 0); // the Remove button that had the focus is gone
          toast(`${V.team.called(who)} was removed.${code ? ` The new team code is ${code}. You can find it under Account.` : ''}`, 'success', code ? 12000 : 5000);
        }
      });

      body.addEventListener('change', ev => { if (ev.target.matches('[data-team-role]')) setAccess(ev.target); });
      body.addEventListener('click', ev => {
        const rm = ev.target.closest('[data-team-remove]');
        if (rm) return remove(byId(rm.dataset.teamRemove));
        if (ev.target.closest('[data-team-retry]')) { body.innerHTML = V.team.loading(); load(); }
      });
      load();
    }
  };
})(window.App);
