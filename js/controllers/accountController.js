/* Controller: the Account dialog (name, email, password, recovery key, sign out). */
(function (App) {
  'use strict';
  const { $, $$ } = App.core.utils;
  const Backend = App.models.backend, V = App.views;
  const toast = (...a) => V.components.toast(...a);
  /** Turn a rejected password into a message at its field. */
  const atField = e => { if (e instanceof Backend.AuthError) return { key: e.field, msg: e.message }; throw e; };

  const AccountController = {
    /** Show the signed-in person on the account buttons. */
    refresh() {
      const a = Backend.account(), news = App.controllers.team ? App.controllers.team.waiting() : 0;
      $$('.app [data-action="account"]').forEach(b => {
        b.innerHTML = V.account.button(a, news);
        b.setAttribute('aria-label', (a ? `Account: ${a.name}` : 'Account') + (news ? `, ${news} new in your team` : ''));
      });
    },

    /** Account, with the keyboard focus on Request Edit Access (from the message shown after joining a team). */
    openRequest() {
      AccountController.open();
      const b = $('.modal [data-a="request-edit"]');
      if (b) b.setAttribute('autofocus', ''); // the dialog focuses this one when it opens
    },

    open() {
      $$('.toast-action').forEach(t => t.remove()); // Account offers the same actions as these messages
      const m = V.modal.open({ title: 'Account', size: 'md', body: V.account.body(Backend.account()), footer: V.account.foot });
      const redraw = () => { $('.modal-body', m.el).innerHTML = V.account.body(Backend.account()); };
      /** Save or remove the profile picture, then show it here and on the account buttons. */
      const savePhoto = async photo => {
        try { await Backend.setPhoto(photo); } catch (e) { return toast(e.userMessage || e.message || 'The picture could not be saved.', 'error', 8000); }
        Backend.tell('account');
        AccountController.refresh(); redraw();
        toast(photo ? 'Profile picture saved.' : 'Profile picture removed.');
      };
      m.el.addEventListener('change', async ev => {
        if (!ev.target.matches('[data-acct-photo]')) return;
        const file = ev.target.files[0];
        ev.target.value = '';
        if (!file) return;
        let photo;
        try { photo = await V.modal.readImage(file, { max: 256, square: true }); } catch (e) { return toast(e.message, 'error'); }
        savePhoto(photo);
      });
      m.el.addEventListener('click', ev => {
        const b = ev.target.closest('[data-a]');
        if (!b) return;
        const a = b.dataset.a;
        if (a === 'signout') return App.controllers.gate.signOut();
        if (a === 'photo-remove') return savePhoto('');
        if (a === 'copy-code') {
          return navigator.clipboard.writeText(Backend.team().code).then(() => toast('Team code copied.'), () => toast('The code could not be copied. Select it and copy it yourself.', 'warn'));
        }
        if (a === 'request-edit') {
          b.disabled = true;
          return Backend.requestEdit().then(() => { redraw(); $('.modal', m.el).focus(); toast('Request sent. You get a message here once an owner answers.', 'success', 6000); },
            e => { b.disabled = false; toast(e.userMessage || e.message, 'error', 8000); });
        }
        m.close();
        if (a === 'profile') AccountController.editProfile();
        if (a === 'name') AccountController.editName();
        if (a === 'email') AccountController.changeEmail();
        if (a === 'password') AccountController.changePassword();
        if (a === 'recovery') AccountController.newRecoveryKey();
        if (a === 'team-code') AccountController.changeTeamCode();
        if (a === 'members') App.controllers.team.open();
        if (a === 'delete-account') AccountController.deleteAccount();
        if (a === 'leave-team') AccountController.leaveTeam();
        if (a === 'delete-team') AccountController.deleteTeam();
      });
    },

    /** Editor or viewer: leave the team. The next log-in asks for a team again. */
    leaveTeam() {
      const { name } = Backend.team();
      V.modal.form({
        title: 'Leave Team', size: 'sm', submitLabel: 'Leave Team', danger: true, fields: [],
        intro: `<p>If you leave, you can no longer open the records of <strong>${App.core.utils.esc(name)}</strong>. What you entered stays with the team, and your account stays too.</p>
          <p>You will be signed out. When you log in again, you can join or create a team. To come back to this one, you need its team code, and you start as a viewer.</p>`,
        async onSubmit() {
          await Backend.leaveTeam();
          setTimeout(() => App.controllers.gate.signOut(`You left ${name}. Log in to join or create a team.`), 0);
        }
      });
    },

    /** Owner: delete the team with everything in it, after typing its name. */
    deleteTeam() {
      const { name } = Backend.team(), same = v => v.trim().toLowerCase() === name.trim().toLowerCase();
      V.modal.form({
        title: 'Delete Team', size: 'sm', submitLabel: 'Delete Team', danger: true,
        intro: `<p>This deletes <strong>${App.core.utils.esc(name)}</strong> for everyone in it: all employees, training courses, attendance records, photos and resume files. <strong>It cannot be undone.</strong></p>
          <p>To keep a copy, cancel and download a backup under Data &amp; Backup first. Everyone keeps their account and can join or create another team.</p>`,
        fields: [{ key: 'name', label: 'Type the team name to confirm', autocomplete: 'off', required: true, full: true,
          validate: v => (same(v) ? '' : `Type ${name.trim()} to confirm.`) }],
        async onSubmit(d, m) {
          const b = $('[data-submit]', m.el);
          b.disabled = true; b.textContent = 'Deleting…';
          try { await Backend.deleteTeam(d.name); } catch (e) { b.disabled = false; b.textContent = 'Delete Team'; throw e; }
          setTimeout(() => App.controllers.gate.signOut(`${name} was deleted. Log in to join or create a team.`), 0);
        }
      });
    },

    /** Mark the account for deletion; logging in within 30 days brings it back. */
    deleteAccount() {
      const team = Backend.cloud && Backend.team();
      V.modal.form({
        title: 'Delete Account', size: 'sm', submitLabel: 'Delete Account', danger: true,
        intro: `<p>You are signed out now, and your account is deleted for good after <strong>30 days</strong>: your login${Backend.cloud ? ', profile picture and team membership' : ' and every record in this browser'}. To keep it, just log in again before then.</p>
          ${team && team.role === 'owner' ? '<p>If you are the only owner of your team, it passes to its longest-standing member when your account is deleted, or is deleted with its records if nobody else is in it.</p>' : ''}
          ${team ? '<p>The team\'s records stay with the team.</p>' : '<p>Download a backup first if you want to keep the records.</p>'}`,
        // A Google account without a password confirms by typing DELETE.
        fields: [Backend.account().hasPassword === false
          ? { key: 'password', label: 'Type DELETE to confirm', type: 'text', autocomplete: 'off', required: true, full: true, validate: v => (v.trim().toUpperCase() === 'DELETE' ? '' : 'Type the word DELETE.') }
          : { key: 'password', label: 'Password', type: 'password', autocomplete: 'current-password', required: true, full: true, help: 'To confirm it is you.' }],
        async onSubmit(d) {
          let until;
          try { until = await Backend.deleteAccount(d.password); } catch (e) { return atField(e); }
          const day = until.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
          setTimeout(() => App.controllers.gate.signOut(`Your account will be deleted on ${day}. Log in before then to keep it.`), 0);
        }
      });
    },

    editName() {
      const a = Backend.account();
      V.modal.form({
        title: 'Edit Name', size: 'sm', submitLabel: 'Save', values: a,
        fields: [{ key: 'name', label: 'Full name', autocomplete: 'name', required: true, full: true }],
        async onSubmit(d) {
          await Backend.updateAccount({ ...Backend.account(), name: d.name });
          Backend.tell('account');
          AccountController.refresh();
          toast('Name saved.');
        }
      });
    },

    changeEmail() {
      const a = Backend.account();
      V.modal.form({
        title: 'Change Email', size: 'sm', submitLabel: Backend.cloud ? 'Send Code' : 'Save',
        intro: `You log in with <strong>${App.core.utils.esc(a.email)}</strong> now.${Backend.cloud ? ' We send a 6-digit code to the new address to confirm it.' : ''}`,
        fields: [{ key: 'email', label: 'New email', type: 'email', autocomplete: 'email', required: true, full: true,
          validate: v => (v.toLowerCase() === a.email.toLowerCase() ? 'This is the email you use now. Enter a different one.' : '') }],
        async onSubmit(d) {
          let result;
          try { result = await Backend.updateAccount({ ...Backend.account(), email: d.email }); } catch (e) { return atField(e); }
          Backend.tell('account');
          AccountController.refresh();
          if (result && result.emailPending) setTimeout(() => AccountController.confirmEmail(d.email.trim()), 0);
          else toast(`You now log in with ${d.email}.`, 'success', 6000);
        }
      });
    },

    editProfile() {
      const a = Backend.account();
      V.modal.form({
        title: a ? 'Edit Account' : 'Add Account Details', size: 'sm', submitLabel: 'Save', values: a || {},
        fields: [{ key: 'name', label: 'Full name', autocomplete: 'name', required: true, full: true },
          { key: 'email', label: 'Email', type: 'email', autocomplete: 'username', required: true, full: true, help: 'You sign in with this email from now on.' }],
        async onSubmit(d) {
          const result = await Backend.updateAccount({ ...(Backend.account() || {}), name: d.name, email: d.email });
          Backend.tell('account');
          AccountController.refresh();
          if (result && result.emailPending) setTimeout(() => AccountController.confirmEmail(d.email.trim()), 0);
          else toast('Account details saved.');
        }
      });
    },

    /** Supabase: a new email address counts only after the 6-digit code sent to it. */
    confirmEmail(email) {
      V.modal.form({
        title: 'Check Your Email', size: 'sm', submitLabel: 'Confirm Email',
        intro: `We sent a 6-digit code to <strong>${App.core.utils.esc(email)}</strong>. Until you enter it, you keep logging in with your current email.`,
        fields: [{ key: 'code', type: 'otp', label: '6-digit code', required: true, full: true,
          help: 'No email? Check the spam folder, or <button type="button" class="link-btn" data-resend-change>send a new code</button>.',
          validate: v => (/^\d{6}$/.test(v) ? '' : 'Enter the 6 digits from the email.') }],
        onReady(form) {
          const b = $('[data-resend-change]', form);
          b.addEventListener('click', async () => {
            b.disabled = true;
            try { await Backend.resendCode('email_change', email); toast('A new code is on its way.'); } catch (e) { toast(e.message, 'error'); }
            setTimeout(() => { b.disabled = false; }, 60000); // Supabase sends one code per minute
          });
        },
        async onSubmit(d) {
          try { await Backend.verifyEmailChange(email, d.code.replace(/\s/g, '')); } catch (e) { return atField(e); }
          Backend.tell('account');
          AccountController.refresh();
          toast(`You now log in with ${email}.`, 'success', 6000);
        }
      });
    },

    /** Team owner (Supabase): choose a new team code. removed: the person just removed, who still knows the current code. */
    changeTeamCode(removed) {
      const min = Backend.minTeamCode, suggest = App.controllers.gate.suggestCode;
      V.modal.form({
        title: removed ? 'Create a New Team Code' : 'Change Team Code', size: 'sm', submitLabel: 'Save Code',
        values: removed ? { code: suggest() } : {},
        intro: removed ? `${App.core.utils.esc(V.team.called(removed))} still knows the current code and could join again with it. Save this new code, or type your own. People already in the team stay in it.` : 'New colleagues join with the new code. People already in the team stay in it.',
        fields: [{ key: 'code', label: 'New team code', autocomplete: 'off', required: true, full: true, help: `At least ${min} characters. Anyone with the code can join and read the records, so make it hard to guess. <button type="button" class="link-btn" data-suggest-code>Suggest a code</button>`,
          validate: v => (v.trim().length < min ? `The team code needs at least ${min} characters.` : '') }],
        onReady(form) {
          $('[data-suggest-code]', form).addEventListener('click', () => { form.elements.code.value = suggest(); form.elements.code.select(); });
        },
        async onSubmit(d) {
          try { await Backend.setTeamCode(d.code); } catch (e) { return atField(e); }
          toast(`The team code is now ${d.code.trim()}. You can copy it under Account.`, 'success', 8000);
        }
      });
    },

    changePassword() {
      const field = (key, label, autocomplete, more) => ({ key, label, type: 'password', autocomplete, required: true, full: true, ...more });
      if (Backend.account().hasPassword === false) return AccountController.setPassword();
      V.modal.form({
        title: 'Change Password', size: 'sm', submitLabel: 'Change Password',
        fields: [field('current', 'Current password', 'current-password'),
          field('next', 'New password', 'new-password', { help: `At least ${Backend.minPassword} characters.`, validate: v => Backend.passwordProblem(v) }),
          field('confirm', 'Confirm new password', 'new-password', { validate: (v, d) => (v !== d.next ? 'The two passwords are not the same.' : '') })],
        async onSubmit(d) {
          try { await Backend.changePassword(d.current, d.next); } catch (e) { return atField(e); }
          toast('Password changed. Older backup files still open with the old password.', 'success', 6000);
        }
      });
    },

    /** A Google account sets its first password: then it can also log in with email and password. */
    setPassword() {
      const field = (key, label, more) => ({ key, label, type: 'password', autocomplete: 'new-password', required: true, full: true, ...more });
      V.modal.form({
        title: 'Set a Password', size: 'sm', submitLabel: 'Set Password',
        intro: 'You log in with Google now. With a password you can also log in with your email, and backups open with it.',
        fields: [field('next', 'New password', { help: `At least ${Backend.minPassword} characters.`, validate: v => Backend.passwordProblem(v) }),
          field('confirm', 'Confirm new password', { validate: (v, d) => (v !== d.next ? 'The two passwords are not the same.' : '') })],
        async onSubmit(d) {
          try { await Backend.setPassword(d.next); } catch (e) { return atField(e); }
          toast('Password set. You can now also log in with your email and this password.', 'success', 6000);
        }
      });
    },

    /** Google log-in: no password is known, so the backup file gets its own. done(password) makes the file. */
    backupPassword(done) {
      const field = (key, label, more) => ({ key, label, type: 'password', autocomplete: 'new-password', required: true, full: true, ...more });
      V.modal.form({
        title: 'Backup Password', size: 'sm', submitLabel: 'Download Backup',
        intro: 'The backup file is encrypted. Choose a password for it: you need it to open the file, and it cannot be recovered.',
        fields: [field('next', 'Password for this file', { help: `At least ${Backend.minPassword} characters.`, validate: v => Backend.passwordProblem(v) }),
          field('confirm', 'Confirm password', { validate: (v, d) => (v !== d.next ? 'The two passwords are not the same.' : '') })],
        async onSubmit(d) { setTimeout(() => done(d.next), 0); }
      });
    },

    newRecoveryKey() {
      V.modal.form({
        title: 'New Recovery Key', size: 'sm', submitLabel: 'Create New Key', intro: 'Your current recovery key stops working. Older backup files still open with it.',
        fields: [{ key: 'current', label: 'Password', type: 'password', autocomplete: 'current-password', required: true, full: true }],
        async onSubmit(d) {
          let key;
          try { key = await Backend.newRecoveryKey(d.current); } catch (e) { return atField(e); }
          setTimeout(() => AccountController.showRecoveryKey(key), 0);
        }
      });
    },

    /** Show a new recovery key until the person confirms it is saved. */
    showRecoveryKey(key, first) {
      const m = V.modal.open({
        title: 'Save Your Recovery Key', size: 'md', locked: true, body: V.account.recoveryKey(key),
        footer: `<button type="button" class="btn btn-primary" data-key-done disabled>${first ? 'Open My Records' : 'Done'}</button>`
      });
      const done = $('[data-key-done]', m.el);
      $('[data-key-saved]', m.el).addEventListener('change', e => { done.disabled = !e.target.checked; });
      done.addEventListener('click', () => m.close());
      $('[data-key-copy]', m.el).addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(key); toast('Recovery key copied.'); } catch (e) { toast('The key could not be copied. Select it and copy it yourself.', 'warn'); }
      });
      $('[data-key-save]', m.el).addEventListener('click', () => V.print.download('training-tracker-recovery-key.txt',
        `Plant Construction Training Record and Resume Tracker\nRecovery key: ${key}\n\nAnyone who has this key together with your computer or a backup file can open the records. Keep it somewhere safe.\n`, 'text/plain'));
    },

    /** Ask for the password of an encrypted backup; done(text) receives its records. */
    openBackup(file, done) {
      V.modal.form({
        title: 'Open Encrypted Backup', size: 'sm', submitLabel: 'Open Backup',
        fields: [{ key: 'secret', label: 'Password or recovery key', type: 'password', autocomplete: 'off', required: true, full: true, help: 'Use the one that was set when this backup was made.' }],
        async onSubmit(d) {
          let text;
          try { text = await Backend.openBackup(file, d.secret); } catch (e) {
            if (e instanceof Backend.AuthError) return atField(e);
            return 'This backup file is damaged and cannot be opened.';
          }
          setTimeout(() => done(text), 0);
        }
      });
    }
  };

  App.controllers.account = AccountController;
})(window.App);
