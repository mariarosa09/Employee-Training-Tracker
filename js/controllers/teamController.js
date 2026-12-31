/* Controller: Team Members, and the news a team owner gets: who joined and who asks for edit access (Supabase only). */
(function (App) {
  'use strict';
  const { $, esc } = App.core.utils;
  const V = App.views;
  const Backend = App.models.backend;
  const toast = (...a) => V.components.toast(...a);
  const problem = e => e.userMessage || e.message || 'Something went wrong. Try again.';
  const told = new Set(); // news already shown as a message in this session
  let reload = null; // reads the list again while Team Members is open
  let waiting = 0; // people who joined or asked, and whom the owner has not looked at yet

  /** Names in a sentence: "Ana", "Ana and Ben", "Ana, Ben and 3 others". */
  function names(people) {
    const n = people.map(V.team.called);
    return n.length < 3 ? n.join(' and ') : `${n[0]}, ${n[1]} and ${n.length - 2} other${n.length > 3 ? 's' : ''}`;
  }

  const TeamController = {
    /** How many people are waiting for the owner's attention (the number on the account button). */
    waiting: () => waiting,
    count(members) {
      const n = members.filter(m => m.isNew || m.requested).length;
      if (n === waiting) return;
      waiting = n;
      App.controllers.account.refresh();
    },

    /** Owner: look for people who joined or asked for edit access, and say so once. */
    async checkNews() {
      const team = Backend.team();
      if (!team || team.role !== 'owner') return TeamController.count([]);
      let members;
      try { members = await Backend.members(); } catch (e) { return; } // looked for again in a minute
      TeamController.count(members);
      const fresh = (list, kind) => list.filter(m => { const k = `${kind}:${m.id}:${kind === 'ask' ? m.requested : m.joinedAt}`; return !told.has(k) && told.add(k); });
      const joined = fresh(members.filter(m => m.isNew), 'join'), asks = fresh(members.filter(m => m.requested), 'ask');
      const manage = { label: 'Manage Members', run: TeamController.open };
      if (joined.length) toast(`${names(joined)} joined your team.`, 'info', 12000, manage);
      if (asks.length) toast(`${names(asks)} ${asks.length > 1 ? 'ask' : 'asks'} for edit access.`, 'info', 12000, manage);
    },

    open() {
      document.querySelectorAll('.toast-action').forEach(t => t.remove()); // the list shows the same news
      if (reload) return reload(); // already open: show the newest list
      const m = V.modal.open({ title: 'Team Members', size: 'md', body: V.team.loading(), footer: '<button type="button" class="btn btn-primary" data-close>Done</button>', onClose() { reload = null; } });
      const body = $('.modal-body', m.el);
      let members = [];
      const byId = id => members.find(x => x.id === id);
      const draw = () => { body.innerHTML = V.team.list(members); };
      /** After a redraw the button that had the focus is gone; stay in the dialog. */
      const keepFocus = () => $('.modal', m.el).focus();
      const recount = () => TeamController.count(members.map(x => ({ ...x, isNew: false }))); // everyone new has now been seen
      const load = async () => {
        try { members = await Backend.members(); } catch (e) { body.innerHTML = V.team.failed(problem(e)); return; }
        draw();
        members.forEach(x => { if (x.requested) told.add(`ask:${x.id}:${x.requested}`); if (x.isNew) told.add(`join:${x.id}:${x.joinedAt}`); });
        if (members.some(x => x.isNew)) await Backend.membersSeen(members);
        recount();
      };

      const DONE = { owner: 'is now an owner too.', editor: 'can now change records.', viewer: 'can now only read the records.' };
      const setAccess = async (who, role) => {
        if (!who || role === who.role) return;
        if (role === 'owner' && !await V.modal.confirm({
          title: 'Make an Owner?', confirmLabel: 'Make Owner',
          message: `<p><strong>${esc(V.team.called(who))}</strong> can then do everything you can: change the team code, set everyone's access, and remove people, including you.</p>`
        })) return draw(); // back to what it was
        try {
          await Backend.setMemberRole(who.id, role);
          who.role = role; who.requested = '';
          toast(`${V.team.called(who)} ${DONE[role]}`);
          draw(); recount();
        } catch (e) {
          toast(problem(e), 'error', 8000);
          await load(); // show what the team really looks like
        }
        keepFocus();
      };
      const decline = async who => {
        try { await Backend.declineEdit(who.id); } catch (e) { return toast(problem(e), 'error', 8000); }
        who.requested = '';
        draw(); recount(); keepFocus();
        toast(`Request declined. ${V.team.called(who)} stays a viewer.`);
      };

      const remove = async who => {
        if (!await V.modal.confirm({
          title: 'Remove From Team?', danger: true, confirmLabel: 'Remove',
          message: `<p><strong>${esc(V.team.called(who))}</strong> loses access to this team's records. Their account and the records they entered are kept.</p>`
        })) return;
        try { await Backend.removeMember(who.id); } catch (e) { toast(problem(e), 'error', 8000); return load(); }
        members = members.filter(x => x !== who);
        draw(); recount(); keepFocus();
        toast(`${V.team.called(who)} was removed.`);
        App.controllers.account.changeTeamCode(who);
      };

      body.addEventListener('change', ev => { if (ev.target.matches('[data-team-role]')) setAccess(byId(ev.target.dataset.teamRole), ev.target.value); });
      body.addEventListener('click', ev => {
        const b = ev.target.closest('button');
        if (!b) return;
        const d = b.dataset;
        if (d.teamRemove) remove(byId(d.teamRemove));
        if (d.teamAllow) setAccess(byId(d.teamAllow), 'editor');
        if (d.teamDecline) decline(byId(d.teamDecline));
        if ('teamRetry' in d) { body.innerHTML = V.team.loading(); load(); }
      });
      reload = load;
      load();
    }
  };

  App.controllers.team = TeamController;
})(window.App);
