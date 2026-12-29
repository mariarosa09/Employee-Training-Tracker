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
      const a = Backend.account();
      $$('.app [data-action="account"]').forEach(b => {
        b.innerHTML = V.account.button(a);
        b.setAttribute('aria-label', a ? `Account: ${a.name}` : 'Account');
      });
    },

    open() {
      const m = V.modal.open({ title: 'Account', size: 'md', body: V.account.body(Backend.account()), footer: V.account.foot });
      m.el.addEventListener('click', ev => {
        const b = ev.target.closest('[data-a]');
        if (!b) return;
        const a = b.dataset.a;
        if (a === 'signout') return App.controllers.gate.signOut();
        if (a === 'copy-code') {
          return navigator.clipboard.writeText(Backend.team().code).then(() => toast('Team code copied.'), () => toast('The code could not be copied. Select it and copy it yourself.', 'warn'));
        }
        m.close();
        if (a === 'profile') AccountController.editProfile();
        if (a === 'password') AccountController.changePassword();
        if (a === 'recovery') AccountController.newRecoveryKey();
        if (a === 'team-code') AccountController.changeTeamCode();
      });
    },

    editProfile() {
      const a = Backend.account();
      V.modal.form({
        title: a ? 'Edit Account' : 'Add Account Details', size: 'sm', submitLabel: 'Save', values: a || {},
        fields: [{ key: 'name', label: 'Full name', autocomplete: 'name', required: true, full: true },
          { key: 'email', label: 'Email', type: 'email', autocomplete: 'username', required: true, full: true, help: 'You sign in with this email from now on.' }],
        async onSubmit(d) {
          const result = await Backend.updateAccount({ name: d.name, email: d.email });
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
        title: 'Confirm Your New Email', size: 'sm', submitLabel: 'Confirm Email',
        intro: `We sent a 6-digit code to <strong>${App.core.utils.esc(email)}</strong>. You log in with the new address after you enter it. Until then, the old one still works.`,
        fields: [{ key: 'code', label: '6-digit code', autocomplete: 'one-time-code', required: true, full: true, help: 'No email? Check the spam folder, or close this and save the new address again for a new code.',
          validate: v => (/^\d{6}$/.test(v.replace(/\s/g, '')) ? '' : 'Enter the 6 digits from the email.') }],
        async onSubmit(d) {
          try { await Backend.verifyEmailChange(email, d.code.replace(/\s/g, '')); } catch (e) { return atField(e); }
          Backend.tell('account');
          AccountController.refresh();
          toast(`You now log in with ${email}.`, 'success', 6000);
        }
      });
    },

    /** Team owner (Supabase): choose a new team code. */
    changeTeamCode() {
      const min = Backend.minTeamCode;
      V.modal.form({
        title: 'Change Team Code', size: 'sm', submitLabel: 'Save Code',
        intro: 'New colleagues join with the new code. People already in the team stay in it.',
        fields: [{ key: 'code', label: 'New team code', autocomplete: 'off', required: true, full: true, help: `At least ${min} characters. Anyone with the code can join and change records, so make it hard to guess.`,
          validate: v => (v.trim().length < min ? `The team code needs at least ${min} characters.` : '') }],
        async onSubmit(d) {
          try { await Backend.setTeamCode(d.code); } catch (e) { return atField(e); }
          toast(`Team code changed to ${d.code.trim()}.`, 'success', 6000);
        }
      });
    },

    changePassword() {
      const field = (key, label, autocomplete, more) => ({ key, label, type: 'password', autocomplete, required: true, full: true, ...more });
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
