/* Model: Backend, the only part of the app that knows where the account and the records are kept.
 *
 * Today this is the encrypted vault in this browser. To move to a server such as Supabase, write an object with
 * the same functions (marked "server:" below) and assign it at the bottom; controllers and views stay the same.
 * Every function that reads or writes is already asynchronous. */
(function (App) {
  'use strict';
  const Vault = App.models.vault;

  /** Thrown when an email, password or recovery key is not accepted; `field` names the form field. */
  class AuthError extends Error {
    constructor(message, field) { super(message); this.field = field; }
  }
  const GRACE_MS = 30 * 24 * 60 * 60 * 1000; // a deleted account can be revived by logging in within 30 days
  const cleanEmail = e => String(e || '').trim().toLowerCase();
  const check = (promise, message, field) => promise.catch(e => { throw e instanceof Vault.WrongSecret ? new AuthError(message, field) : e; });

  const channel = 'BroadcastChannel' in window ? new BroadcastChannel('etrt') : null;
  let account = null; // { name, email } of the signed-in person, or null when none was entered yet

  const LocalBackend = {
    AuthError,

    /** '' when usable, else 'insecure' (needs https) or 'blocked' (storage is off). */
    unavailable: () => (!window.isSecureContext ? 'insecure' : Vault.supported() ? '' : 'blocked'),
    /** What to show first: { exists: an account is there, needsEmail: it was made with an email }. */
    async status() {
      const s = await Vault.status();
      if (s.deletedAt && Date.now() - s.deletedAt > GRACE_MS) { await Vault.erase(); return { exists: false, needsEmail: false }; }
      return s;
    },
    isSignedIn: () => Vault.isOpen(),
    account: () => account,
    passwordProblem: p => Vault.passwordProblem(p),
    minPassword: Vault.MIN_PASSWORD,

    /* ---------- Account (server: sign up, sign in, reset by email) ---------- */
    /** Create the account with its first records. Returns the recovery key to show once. */
    async signUp({ name, email, password }, records) {
      const profile = { name, email };
      const key = await Vault.create(password, records, JSON.stringify(profile));
      account = profile;
      return key;
    },
    async signIn({ email, password }) {
      const { needsEmail } = await Vault.status();
      const message = needsEmail ? 'That email and password do not match.' : 'That password is not correct.';
      await check(Vault.unlock(password), message, 'password');
      await LocalBackend.refreshAccount();
      if (account && cleanEmail(account.email) !== cleanEmail(email)) {
        Vault.close(); account = null;
        throw new AuthError(message, 'password');
      }
      return LocalBackend.revive();
    },
    /** Logging in within 30 days of deleting the account cancels the deletion. */
    async revive() {
      if (!(await Vault.status()).deletedAt) return {};
      await Vault.markDeleted(0);
      return { restored: true };
    },
    /** Mark the account for deletion after checking the password; returns the day it is deleted for good. */
    async deleteAccount(password) {
      await check(Vault.unlock(password), 'That password is not correct.', 'password');
      const at = Date.now();
      await Vault.markDeleted(at);
      return new Date(at + GRACE_MS);
    },
    async resetPassword({ key, password }) {
      await check(Vault.unlock(key, 'rec'), 'That recovery key is not correct.', 'key');
      await Vault.setPassword(key, 'rec', password);
      await LocalBackend.refreshAccount();
      return LocalBackend.revive();
    },
    async updateAccount(profile) {
      await Vault.writeProfile(JSON.stringify(profile));
      account = profile;
    },
    /** Save or remove ('') the profile picture, kept with the encrypted account in this browser. */
    async setPhoto(photo) {
      const next = { ...account };
      if (photo) next.photo = photo; else delete next.photo;
      await LocalBackend.updateAccount(next);
    },
    changePassword: (current, next) => check(Vault.setPassword(current, 'pw', next), 'That password is not correct.', 'current'),
    newRecoveryKey: password => check(Vault.replaceRecovery(password), 'That password is not correct.', 'current'),
    /** Read the account again after another tab changed it. */
    async refreshAccount() { account = JSON.parse(await Vault.readProfile() || 'null'); },
    /** Delete the account and all its records. */
    erase: () => Vault.erase(),

    /* ---------- Records (server: one row per account, or tables) ---------- */
    load: () => Vault.readData(),
    save: text => Vault.writeData(text),

    /* ---------- Backup files (these stay on the person's device with any backend) ---------- */
    makeBackup: text => Vault.backup(text),
    isBackup: file => Vault.isBackup(file),
    openBackup: (file, secret) => check(Vault.openBackup(file, secret), 'That password or recovery key does not open this backup.', 'secret'),

    /* ---------- Other open tabs (server: live updates) ---------- */
    /** Messages: 'saved', 'account', 'active', 'signed-out', 'created', 'erased'. */
    tell(message) { if (channel) channel.postMessage(message); },
    listen(callback) { if (channel) channel.onmessage = e => callback(e.data); }
  };

  App.models.backend = LocalBackend;
})(window.App);
