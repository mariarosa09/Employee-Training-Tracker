/* Model: Vault, the encrypted copy of all records in this browser (Web Crypto + IndexedDB).
 *
 * The records are encrypted with a random key (AES-256-GCM). That key is stored only in wrapped form, twice:
 * once locked by the password and once by the recovery key (both through PBKDF2). The password, the recovery
 * key and the open key are never stored, so a lost password and recovery key cannot be reset by anyone. */
(function (App) {
  'use strict';
  const DB_NAME = 'etrt', TABLE = 'vault', HEAD = 'head', DATA = 'data';
  const ITERATIONS = 600000; // PBKDF2-SHA-256, OWASP recommendation
  const BACKUP_TYPE = 'etrt-encrypted-backup';
  const subtle = window.crypto && crypto.subtle;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const random = n => crypto.getRandomValues(new Uint8Array(n));

  /** Thrown when a password or recovery key does not open the records. */
  class WrongSecret extends Error {}

  let dataKey = null;

  /* ---------- Storage ---------- */
  let opening = null;
  function database() {
    return opening || (opening = new Promise((resolve, reject) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(TABLE);
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => { opening = null; reject(r.error); };
    }));
  }
  async function run(mode, work) {
    const db = await database();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(TABLE, mode);
      const request = work(tx.objectStore(TABLE));
      tx.oncomplete = () => resolve(request && request.result);
      tx.onabort = tx.onerror = () => reject(tx.error || new Error('Storage failed'));
    });
  }
  const read = key => run('readonly', t => t.get(key));

  /* ---------- Encryption ---------- */
  /** label ties a box to its purpose, so one part of the vault cannot be passed off as another. */
  async function seal(key, bytes, label) {
    const iv = random(12);
    return { iv, data: new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(label) }, key, bytes)) };
  }
  const unseal = async (key, box, label) =>
    new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: box.iv, additionalData: enc.encode(label) }, key, box.data));

  async function secretKey(secret, salt, iterations) {
    const base = await subtle.importKey('raw', enc.encode(secret), 'PBKDF2', false, ['deriveKey']);
    return subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function wrap(raw, secret, label) {
    const salt = random(16);
    return { salt, iterations: ITERATIONS, ...await seal(await secretKey(secret, salt, ITERATIONS), raw, label) };
  }
  async function unwrap(box, secret, label) {
    const key = await secretKey(secret, box.salt, box.iterations);
    try { return await unseal(key, box, label); } catch (e) { throw new WrongSecret(); }
  }
  const importKey = raw => subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

  /* ---------- Password and recovery key ---------- */
  const cleanPassword = p => String(p).normalize('NFKC');
  const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U, which are easy to misread
  /** 25 characters (125 bits) in groups of five. */
  const newRecoveryKey = () => Array.from(random(25), b => ALPHABET[b % 32]).join('').match(/.{5}/g).join('-');
  const cleanRecovery = k => String(k).toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1').replace(/[^0-9A-Z]/g, '');
  const looksLikeRecovery = s => cleanRecovery(s).length === 25 && /^[\s0-9A-Z-]+$/i.test(s);

  /** Random key behind a password ('pw') or recovery key ('rec'). */
  const openHead = (head, kind, secret) => unwrap(head[kind], kind === 'pw' ? cleanPassword(secret) : cleanRecovery(secret), 'etrt-' + kind);

  /* ---------- Backup files (bytes as base64 text) ---------- */
  const toText = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return btoa(s); };
  const toBytes = text => Uint8Array.from(atob(String(text)), c => c.charCodeAt(0));
  const boxToText = b => ({ ...b, ...(b.salt && { salt: toText(b.salt) }), iv: toText(b.iv), data: toText(b.data) });
  function boxFromText(b) {
    const iterations = Number(b.iterations) || 0;
    if (b.salt && (iterations < 100000 || iterations > 5000000)) throw new Error('Unexpected backup settings');
    return { iterations, ...(b.salt && { salt: toBytes(b.salt) }), iv: toBytes(b.iv), data: toBytes(b.data) };
  }

  const Vault = {
    WrongSecret,
    MIN_PASSWORD: 12,
    /** Encryption needs a secure address (https, or this computer) and IndexedDB. */
    supported: () => !!(window.isSecureContext && subtle && window.indexedDB),
    /** { exists, needsEmail }: whether there is a vault, and whether it has an account with an email. */
    async status() { const head = await read(HEAD); return { exists: !!head, needsEmail: !!(head && head.profile), deletedAt: (head && head.deletedAt) || 0 }; },
    /** Account deletion: when it was asked for (ms), or 0 to cancel. Not secret, so it can be read before logging in. */
    async markDeleted(at) {
      const head = { ...(await read(HEAD)) };
      if (at) head.deletedAt = at; else delete head.deletedAt;
      await run('readwrite', t => t.put(head, HEAD));
    },
    isOpen: () => !!dataKey,
    close() { dataKey = null; },

    /** Why a new password is not accepted ('' when it is fine). */
    passwordProblem(p) {
      if (p.length < Vault.MIN_PASSWORD) return `Use at least ${Vault.MIN_PASSWORD} characters. A few unrelated words work well.`;
      if (new Set(p.toLowerCase()).size < 5) return 'That password is too easy to guess. Use more different characters.';
      return '';
    },

    /** Create the vault with its first records. Returns the recovery key, which is shown once and never stored. */
    async create(password, text, profile) {
      const raw = random(32), key = await importKey(raw), recovery = newRecoveryKey();
      const head = { version: 1, pw: await wrap(raw, cleanPassword(password), 'etrt-pw'), rec: await wrap(raw, cleanRecovery(recovery), 'etrt-rec'), profile: await seal(key, enc.encode(profile), 'etrt-profile') };
      const data = await seal(key, enc.encode(text), 'etrt-data');
      // add() fails when another tab created a vault in the meantime, so that one is never replaced.
      await run('readwrite', t => { t.add(head, HEAD); return t.put(data, DATA); });
      dataKey = key;
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); // ask the browser not to clear it on its own
      return recovery;
    },
    /** Open with the password ('pw') or recovery key ('rec'). */
    async unlock(secret, kind = 'pw') {
      dataKey = await importKey(await openHead(await read(HEAD), kind, secret));
    },
    /** The account's name and email as text, encrypted like the records ('' when none was entered). */
    async readProfile() { const { profile } = await read(HEAD); return profile ? dec.decode(await unseal(dataKey, profile, 'etrt-profile')) : ''; },
    async writeProfile(text) {
      const head = await read(HEAD), profile = await seal(dataKey, enc.encode(text), 'etrt-profile');
      await run('readwrite', t => t.put({ ...head, profile }, HEAD));
    },
    async readData() { return dec.decode(await unseal(dataKey, await read(DATA), 'etrt-data')); },
    async writeData(text) {
      const data = await seal(dataKey, enc.encode(text), 'etrt-data');
      await run('readwrite', t => t.put(data, DATA));
    },
    /** Set a new password; `secret` is the current password or the recovery key. */
    async setPassword(secret, kind, password) {
      const head = await read(HEAD), raw = await openHead(head, kind, secret);
      const pw = await wrap(raw, cleanPassword(password), 'etrt-pw');
      await run('readwrite', t => t.put({ ...head, pw }, HEAD));
    },
    /** Replace the recovery key. The old one stops working for this browser's records. */
    async replaceRecovery(password) {
      const head = await read(HEAD), raw = await openHead(head, 'pw', password), recovery = newRecoveryKey();
      const rec = await wrap(raw, cleanRecovery(recovery), 'etrt-rec');
      await run('readwrite', t => t.put({ ...head, rec }, HEAD));
      return recovery;
    },
    /** Delete the records and their keys from this browser. */
    async erase() { await run('readwrite', t => t.clear()); dataKey = null; },

    /** Encrypted backup file content, opened later with the password or recovery key in use today. */
    async backup(text) {
      const head = await read(HEAD);
      return JSON.stringify({ type: BACKUP_TYPE, version: 1, pw: boxToText(head.pw), rec: boxToText(head.rec), data: boxToText(await seal(dataKey, enc.encode(text), 'etrt-data')) });
    },
    /** Encrypted backup that opens with a password only (the Supabase backend has no recovery key). */
    async backupWithPassword(text, password) {
      if (!password) throw new Error('Sign in again to make a backup.');
      const raw = random(32), key = await importKey(raw);
      const pw = await wrap(raw, cleanPassword(password), 'etrt-pw'), rec = await wrap(raw, cleanRecovery(newRecoveryKey()), 'etrt-rec'); // the recovery key is thrown away
      return JSON.stringify({ type: BACKUP_TYPE, version: 1, pw: boxToText(pw), rec: boxToText(rec), data: boxToText(await seal(key, enc.encode(text), 'etrt-data')) });
    },
    isBackup: file => !!file && file.type === BACKUP_TYPE && !!file.pw && !!file.rec && !!file.data,
    async openBackup(file, secret) {
      const kind = looksLikeRecovery(secret) ? 'rec' : 'pw', box = boxFromText(file.data);
      const key = await importKey(await openHead({ [kind]: boxFromText(file[kind]) }, kind, secret));
      return dec.decode(await unseal(key, box, 'etrt-data'));
    }
  };

  App.models.vault = Vault;
})(window.App);
