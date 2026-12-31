/* Model: Supabase backend. Used instead of the local encrypted vault when .env names a Supabase project.
 *
 * It has the same functions as js/models/backend.js, so controllers and views work with either one,
 * plus the team functions (team, createTeam, joinTeam, setTeamCode).
 * - Accounts: Supabase Auth. Each person signs up with their own email and password, or with Google (when Google
 *   is turned on under Authentication > Sign In / Providers); password reset with a 6-digit code by email.
 * - Teams: after signing up, a person joins a team by typing its code, or creates a team and chooses its code.
 *   Each team has one JSON document of records (table public.workspaces). Members of the team
 *   (public.workspace_members) see the same records; owners and editors can change them, viewers can only read.
 *   Row level security and the functions in supabase/migrations enforce this on the server, not here.
 * - Two people saving at once: every save names the version it started from. If someone saved in between,
 *   the save is refused and the page takes over their version, so nobody silently overwrites someone else.
 * - Live updates: a change saved by someone else arrives through Supabase Realtime and is taken over like a
 *   change from another tab.
 * - Files: employee photos and resume files are kept in Supabase Storage (bucket team-files, one folder per team),
 *   and the records keep only a reference ("sb:<path>"), so the records stay small. The app still hands over new
 *   files as data inside the records; save() uploads them and swaps in the reference. Photos are shown through
 *   signed links, resume files are downloaded when opened, and a file no record uses any more is deleted.
 *   Until supabase/migrations/20261231010000_team_files.sql has been run, files simply stay inside the records.
 * The session is asked for again on every page load (like the local vault), so the password stays available
 * in memory for encrypting backup files and is never stored. */
import { createClient, type RealtimeChannel, type User } from '@supabase/supabase-js';

const URL_ = import.meta.env.VITE_SUPABASE_URL?.trim();
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

type Message = 'ended' | 'access' | 'saved' | 'account' | 'active' | 'signed-out' | 'created' | 'erased';
type Role = 'owner' | 'editor' | 'viewer';
interface Team { id: string; name: string; code: string; role: Role; version: number; requested: boolean }
interface TeamRow { id: string; name: string; join_code: string | null; data: unknown; version: number }

/** Shortest team code accepted (the database checks the same). */
const MIN_CODE = 8;

/** An Error whose message is written for the person using the app (Store shows it as is). */
const userError = (message: string) => Object.assign(new Error(message), { userMessage: message });

if (URL_ && KEY) install(URL_, KEY);

function install(url: string, key: string) {
  const App = window.App;
  const Local = App.models.backend;
  const Vault = App.models.vault;
  const AuthError = Local.AuthError;

  /* ---------- Files in Supabase Storage ---------- */
  const BUCKET = 'team-files';
  const SIGNED_FOR = 12 * 3600; // seconds a photo link works; a session ends long before (15 minutes without activity)
  const FILE_TYPES: Record<string, string> = {
    pdf: 'application/pdf', doc: 'application/msword', rtf: 'application/rtf', txt: 'text/plain',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  };
  const PHOTO_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };
  type StoredFile = { name?: string; type?: string; data?: string; ref?: string } | null;
  type Person = { id?: string; photo?: string; resume?: { file?: StoredFile } };
  type Doc = { employees?: Person[] };
  /** ref -> what an <img> shows: a signed link, or the photo itself when it was uploaded in this session. */
  const fileUrls = new Map<string, string>();
  let storageOff = false; // the bucket is missing (SQL not run): files stay inside the records this session
  let savedRefs = new Set<string>(); // the files the saved records use, to delete those that drop out
  const isRef = (v: unknown): v is string => typeof v === 'string' && App.core.utils.FILE_REF.test(v);
  const pathOf = (ref: string) => ref.slice(3);
  const people = (doc: Doc | null): Person[] => (doc && Array.isArray(doc.employees) ? doc.employees : []);
  function refsOf(doc: Doc | null): Set<string> {
    const out = new Set<string>();
    for (const e of people(doc)) {
      if (isRef(e.photo)) out.add(e.photo);
      const f = e.resume && e.resume.file;
      if (f && isRef(f.ref)) out.add(f.ref);
    }
    return out;
  }
  const hasInline = (doc: Doc | null) => people(doc).some(e => (e.photo || '').startsWith('data:') || !!(e.resume && e.resume.file && e.resume.file.data));
  function dataToBlob(data: string): Blob {
    const [head, body] = data.split(',', 2);
    const type = /^data:([^;,]+)/.exec(head)?.[1] || 'application/octet-stream';
    const bytes = Uint8Array.from(atob(body || ''), ch => ch.charCodeAt(0));
    return new Blob([bytes], { type });
  }
  const blobToData = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(r.error); r.readAsDataURL(blob);
  });
  /** Upload one file into the team's folder; returns its reference, or '' when Storage is not available. */
  async function uploadFile(data: string, kind: 'photos' | 'files', ext: string, type: string): Promise<string> {
    if (!team || storageOff) return '';
    const path = `${team.id}/${kind}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from(BUCKET).upload(path, dataToBlob(data), { contentType: type, upsert: false });
    if (error) {
      if (/bucket not found|not found/i.test(error.message)) storageOff = true; // the Storage SQL has not been run yet
      return '';
    }
    return 'sb:' + path;
  }
  /** Move the photos and resume files still inside `doc` into Storage (doc is changed in place). The records
   *  open in the app (Store) get the same references, so the next save does not upload them again. */
  async function moveFilesOut(doc: Doc): Promise<boolean> {
    if (storageOff || !team || team.role === 'viewer' || !hasInline(doc)) return false;
    const open = new Map<string, Person>(people(App.models.store.db as Doc).map(e => [String(e.id), e]));
    let moved = false;
    for (const e of people(doc)) {
      const mine = open.get(String(e.id));
      if (e.photo && e.photo.startsWith('data:')) {
        const type = /^data:([^;,]+)/.exec(e.photo)?.[1] || '';
        const ext = PHOTO_EXT[type];
        const ref = ext ? await uploadFile(e.photo, 'photos', ext, type) : '';
        if (ref) {
          fileUrls.set(ref, e.photo);
          if (mine && mine.photo === e.photo) mine.photo = ref;
          e.photo = ref; moved = true;
        }
      }
      const f = e.resume && e.resume.file;
      if (f && f.data) {
        const ext = (/\.([a-z]+)$/i.exec(f.name || '') || [])[1]?.toLowerCase() || '';
        const type = FILE_TYPES[ext];
        const ref = type ? await uploadFile(f.data, 'files', ext, type) : '';
        if (ref) {
          const mf = mine && mine.resume && mine.resume.file;
          if (mf && mf.data === f.data) { delete mf.data; mf.ref = ref; }
          delete f.data; f.ref = ref; moved = true;
        }
      }
      if (storageOff) break;
    }
    return moved;
  }
  /** Signed links for the photos in `doc` that have none yet, asked for in one request. */
  async function signPhotos(doc: Doc | null) {
    const want = people(doc).map(e => e.photo).filter((v): v is string => isRef(v) && !fileUrls.has(v));
    if (!want.length) return;
    const { data } = await sb.storage.from(BUCKET).createSignedUrls(want.map(pathOf), SIGNED_FOR);
    for (const row of data || []) if (row.signedUrl && row.path) fileUrls.set('sb:' + row.path, row.signedUrl);
  }
  /** Delete the files the previous records used and the new ones do not (a photo replaced, an employee deleted). */
  function dropUnused(next: Set<string>) {
    const gone = [...savedRefs].filter(r => !next.has(r));
    savedRefs = next;
    if (gone.length) sb.storage.from(BUCKET).remove(gone.map(pathOf)).then(() => gone.forEach(r => fileUrls.delete(r)), () => undefined);
  }
  /** The records with every stored file put back inside, for a backup that is complete on its own. */
  async function withFilesInside(doc: Doc): Promise<Doc> {
    const get = async (ref: string) => {
      const known = fileUrls.get(ref);
      if (known && known.startsWith('data:')) return known;
      const { data, error } = await sb.storage.from(BUCKET).download(pathOf(ref));
      if (error || !data) throw userError('A stored photo or resume file could not be downloaded for the backup. Check the internet connection and try again.');
      return blobToData(data);
    };
    for (const e of people(doc)) {
      if (isRef(e.photo)) e.photo = await get(e.photo);
      const f = e.resume && e.resume.file;
      if (f && isRef(f.ref)) {
        const type = FILE_TYPES[(/\.([a-z]+)$/i.exec(f.name || '') || [])[1]?.toLowerCase() || ''] || 'application/octet-stream';
        f.data = (await get(f.ref)).replace(/^data:[^,]*,/, `data:${type};base64,`);
        delete f.ref;
      }
    }
    return doc;
  }

  /** Records just read: move files still inside them to Storage (older records, once, by an owner or editor),
   *  then get the photo links, so the pages show the photos straight away. A problem with Storage never stops
   *  the records from opening: the photos then show as initials. */
  async function openFiles(doc: Doc | null) {
    if (!doc) return;
    try {
      if (await moveFilesOut(doc)) {
        const { data } = await sb.from('workspaces').update({ data: doc }).eq('id', team!.id).eq('version', team!.version).select('version').maybeSingle();
        if (data) team!.version = data.version;
      }
    } catch (e) { /* tried again at the next save */ }
    savedRefs = refsOf(doc);
    try { await signPhotos(doc); } catch (e) { /* initials until the next load */ }
  }

  /* Each tab has its own login. The session is kept in this page's memory only, so opening or reloading another tab
   * never ends or replaces it, and a page load always starts logged out. Only the one-time code verifier (PKCE) goes
   * to localStorage: it has to survive the trip to Google, or an email link that opens in a new tab. */
  const VERIFIER = 'etrt.auth-code-verifier';
  const memory = new Map<string, string>();
  const isVerifier = (k: string) => k.endsWith('-code-verifier');
  const storage = {
    getItem: (k: string) => (isVerifier(k) ? localStorage.getItem(VERIFIER) : memory.get(k) ?? null),
    setItem(k: string, v: string) { if (isVerifier(k)) localStorage.setItem(VERIFIER, v); else memory.set(k, v); },
    removeItem(k: string) { if (isVerifier(k)) localStorage.removeItem(VERIFIER); else memory.delete(k); }
  };
  try { localStorage.removeItem('etrt.auth'); } catch (e) { /* storage blocked; the session older versions kept here */ }
  const sb = createClient(url, key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storage,
      storageKey: 'etrt.auth.' + crypto.randomUUID() } // a name of its own, or Supabase passes logins on between tabs
  });
  const home = () => location.origin + location.pathname;

  let user: User | null = null;
  let password = '';
  let team: Team | null = null;
  let records: unknown = null; // the records read with the team, handed to load()
  let saving = 0;
  let onMessage: ((m: Message) => void) | null = null;
  let live: RealtimeChannel | null = null;
  /** Between tabs with the same account: signed out, name changed, records saved, still active. */
  const tabs = 'BroadcastChannel' in window ? new BroadcastChannel('etrt.cloud') : null;
  // The session ended by itself (signing out clears `user` first): the account was deleted, or it could not be renewed.
  sb.auth.onAuthStateChange(event => {
    if (event !== 'SIGNED_OUT' || !user) return;
    user = null;
    setTimeout(() => onMessage && onMessage('ended'), 0);
  });
  let photo = ''; // the signed-in person's profile picture (data URL), or ''

  /** test: the shared test account (supabase/migrations/..._test_account.sql), whose details stay fixed. */
  const providers = (u: User | null): string[] => (u ? (u.app_metadata?.providers || [u.app_metadata?.provider]).filter((x): x is string => !!x) : []);
  /** Whether the account can log in with a password: made with email and password, or a Google account that set one. */
  const hasPassword = (u: User | null) => !!u && (providers(u).includes('email') || u.user_metadata?.has_password === true || !!password);
  const profile = (u: User | null) => (u ? {
    name: String(u.user_metadata?.name || u.user_metadata?.full_name || ''), email: u.email || '', test: u.user_metadata?.test === true, photo,
    google: providers(u).includes('google'), hasPassword: hasPassword(u)
  } : null);
  /** Whether "Continue with Google" works in this project: asked once, then remembered in this browser. */
  const GOOGLE_KEY = 'etrt.google';
  let googleCheck: Promise<boolean> | null = null;
  /** Read the profile picture (public.account_photos). Without that table the account simply has none. */
  async function readPhoto() {
    if (!user) return;
    const { data } = await sb.from('account_photos').select('photo').eq('user_id', user.id).maybeSingle();
    photo = (data && typeof data.photo === 'string') ? data.photo : '';
  }
  const offline = () => userError('The database could not be reached. Check the internet connection and try again.');

  /** Supabase Auth messages, turned into the app's wording and pinned to a form field. */
  function authProblem(e: { message?: string } | null, field = 'password'): Error {
    const m = (e?.message || '').toLowerCase();
    if (m.includes('invalid login')) return new AuthError('That email and password do not match.', 'password');
    if (m.includes('not confirmed')) return Object.assign(new AuthError('Confirm your email first with the 6-digit code we sent you.', 'email'), { unconfirmed: true });
    if (m.includes('already registered') || m.includes('already been registered')) return new AuthError('An account with this email already exists. Log in instead.', 'email');
    if (m.includes('signups not allowed') || m.includes('signup is disabled')) return new AuthError('New accounts are turned off for this tracker. Ask the person who manages it.', 'email');
    if (m.includes('password')) return new AuthError(e?.message || 'That password is not accepted.', 'password');
    if (m.includes('rate limit') || m.includes('too many')) return new AuthError('Too many attempts. Wait a minute, then try again.', field);
    if (m.includes('fetch') || m.includes('network')) return offline();
    return new AuthError(e?.message || 'Something went wrong. Try again.', field);
  }
  /** A 6-digit code that Supabase refused. */
  function codeProblem(e: { message?: string } | null): Error {
    const m = (e?.message || '').toLowerCase();
    if (m.includes('expired') || m.includes('invalid') || m.includes('not found')) return new AuthError('That code is wrong or has expired. Check the newest email, or send a new code.', 'code');
    if (m.includes('rate limit') || m.includes('too many')) return new AuthError('Too many attempts. Wait a minute, then try again.', 'code');
    if (m.includes('fetch') || m.includes('network')) return offline();
    return new AuthError(e?.message || 'That code did not work. Try again.', 'code');
  }
  /** The database refused because nobody is logged in any more, or the account itself is gone; else null. */
  function loginProblem(m: string): Error | null {
    if (/foreign key/i.test(m)) return userError('This account was deleted. Create a new account to use the tracker again.');
    return !user || /jwt|log in first|sign in first/i.test(m) ? userError('Your login has ended. Log in again.') : null;
  }
  /** Messages raised by the team functions in the database, shown at the code field. */
  function teamProblem(e: { message?: string } | null, field = 'code'): Error {
    const m = e?.message || '';
    if (/already taken|at least 8|only the team owner|already belongs/i.test(m)) return new AuthError(m, field);
    if (/fetch|network/i.test(m)) return offline();
    return loginProblem(m) || new AuthError(m || 'Something went wrong. Try again.', field);
  }
  /** After every log-in: a deleted account logged into within 30 days comes back ({ restored: true }); after that it is gone.
   *  Without the account-deletion SQL file there is nothing to check. */
  async function revive(): Promise<{ restored?: boolean }> {
    const { data, error } = await sb.rpc('revive_account');
    if (error) return {};
    if (data === 'deleted') {
      await SupabaseBackend.signOut();
      throw new AuthError('This account was deleted. Create a new account to use the tracker again.', 'email');
    }
    return { restored: data === 'restored' };
  }
  const checkCode = (code: string, field = 'code') => {
    if (code.trim().length < MIN_CODE) throw new AuthError(`The team code needs at least ${MIN_CODE} characters.`, field);
  };

  /** Changes saved by someone else arrive here and are taken over like a save from another tab. */
  function listenLive(id: string) {
    if (live) sb.removeChannel(live);
    live = sb.channel('workspace-' + id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'workspaces', filter: `id=eq.${id}` }, payload => {
        const row = payload.new as Partial<TeamRow>;
        if (team && row.join_code !== undefined) team.code = row.join_code || '';
        const version = Number(row.version);
        if (!team || !(version > team.version)) return;
        if (saving && version === team.version + 1) return; // most likely this tab's own save
        if (onMessage) onMessage('saved');
      })
      .subscribe();
  }

  /** Read the signed-in person's team and its records; null if they have not joined one yet. */
  async function readTeam(): Promise<Team | null> {
    if (!user) throw userError('Log in first.');
    // The picture and the team are read at the same time, so the picture adds no waiting to logging in.
    const [{ data, error }] = await Promise.all([
      sb.from('workspace_members').select('*, workspaces(id, name, join_code, data, version)').eq('user_id', user.id).limit(1).maybeSingle(),
      readPhoto().catch(() => { photo = ''; })
    ]);
    if (error) throw offline();
    const row = data && (data.workspaces as unknown as TeamRow | null);
    if (!data || !row) { team = null; return null; }
    team = { id: row.id, name: row.name, code: row.join_code || '', role: data.role as Role, version: row.version, requested: !!data.edit_requested_at };
    records = row.data;
    return team;
  }

  const NO_LEAVE = 'Leaving and deleting teams is not set up yet. Run supabase/migrations/20261231050000_leave_team.sql in the Supabase SQL Editor.';
  /** Delete every photo and resume file of the team, also those no record uses any more. */
  async function removeTeamFiles(id: string) {
    const failed = () => userError('The team\'s photos and files could not all be deleted, so the team was not deleted. Check the internet connection and try again.');
    for (const kind of ['photos', 'files']) {
      for (;;) {
        const { data, error } = await sb.storage.from(BUCKET).list(`${id}/${kind}`, { limit: 500 });
        if (error) {
          if (/not found/i.test(error.message)) return; // Storage is not set up: the files are inside the records
          throw failed();
        }
        if (!data || !data.length) break;
        const gone = await sb.storage.from(BUCKET).remove(data.map(f => `${id}/${kind}/${f.name}`));
        if (gone.error || !gone.data || !gone.data.length) throw failed();
      }
    }
  }

  /** This person's place in the open team right now; null if they were removed, undefined if it cannot be read. */
  async function readMembership(): Promise<{ role: Role; requested: boolean } | null | undefined> {
    if (!team || !user) return undefined;
    const { data, error } = await sb.from('workspace_members').select('*').eq('workspace_id', team.id).eq('user_id', user.id).maybeSingle();
    return error ? undefined : data ? { role: data.role as Role, requested: !!data.edit_requested_at } : null;
  }
  const VIEW_ONLY = 'You can view these records but not change them. Open Account to ask for edit access.';
  /** Errors of the Team Members functions. */
  function memberProblem(e: { message?: string }, missing = 'Managing members is not set up yet. Run supabase/migrations/20261231020000_team_members.sql, then 20261231030000_team_requests.sql, in the Supabase SQL Editor.'): Error {
    const m = e.message || '';
    if (/schema cache|does not exist/i.test(m)) return userError(missing);
    if (/fetch|network/i.test(m)) return offline();
    return loginProblem(m) || userError(m || 'Something went wrong. Try again.');
  }

  const SupabaseBackend = {
    AuthError,
    cloud: true,
    minTeamCode: MIN_CODE,

    unavailable: () => (window.crypto && crypto.subtle ? '' : 'insecure'),
    /** Always the log-in screen, except right after a password reset link (recovering) or email confirmation. */
    async status() {
      const q = new URLSearchParams(location.search);
      const code = q.get('code');
      if (q.get('google')) {
        // Back from Google: the code in the address is swapped for a session (PKCE). Google, or the person, may also
        // have stopped half way, which comes back as an error instead of a code.
        history.replaceState(null, '', location.pathname + location.hash);
        const failed = { exists: true, needsEmail: true, note: 'Logging in with Google did not work. Try again, or log in with your email and password.' };
        if (!code) return q.get('error') === 'access_denied' ? { exists: true, needsEmail: true } : failed;
        const { data, error } = await sb.auth.exchangeCodeForSession(code);
        if (error || !data.user) return failed;
        user = data.user; password = '';
        try {
          const r = await revive();
          return { exists: true, needsEmail: true, signedIn: true, restored: !!r.restored };
        } catch (e) {
          user = null;
          return { exists: true, needsEmail: true, note: (e as Error).message };
        }
      }
      if (code) {
        history.replaceState(null, '', location.pathname + location.hash);
        const { data, error } = await sb.auth.exchangeCodeForSession(code);
        if (!error && q.get('reset')) { user = data.user; return { exists: true, needsEmail: true, recovering: true }; }
        await sb.auth.signOut({ scope: 'local' });
        return { exists: true, needsEmail: true, note: error ? 'That link has expired or was already used. Log in, or ask for a new link.' : 'Your email is confirmed. Log in to continue.' };
      }
      return { exists: true, needsEmail: true };
    },
    isSignedIn: () => !!user,
    /** Resolves true when Google sign-in is turned on in the Supabase project (Authentication > Sign In / Providers). */
    googleEnabled(): Promise<boolean> {
      googleCheck ||= fetch(url + '/auth/v1/settings', { headers: { apikey: key } })
        .then(r => (r.ok ? r.json() : null))
        .then(j => {
          const on = !!(j && j.external && j.external.google);
          try { localStorage.setItem(GOOGLE_KEY, on ? '1' : '0'); } catch (e) { /* storage blocked */ }
          return on;
        })
        .catch(() => false);
      return googleCheck;
    },
    /** The last answer of googleEnabled() in this browser, so the button is drawn at once on later visits. */
    googleKnown(): boolean { try { return localStorage.getItem(GOOGLE_KEY) === '1'; } catch (e) { return false; } },
    /** Leave for Google's sign-in page; it comes back to status() with ?google=1. A new Google account is created
     *  by Supabase the first time. */
    async signInWithGoogle() {
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home() + '?google=1', queryParams: { prompt: 'select_account' } } });
      if (error) throw authProblem(error, 'google');
    },
    /** Whether a password is known for this session (backup files are encrypted with it). */
    passwordKnown: () => !!password,
    account: () => profile(user),
    passwordProblem: (p: string) => Local.passwordProblem(p),
    minPassword: Local.minPassword,

    /* ---------- Account ---------- */
    /** Returns null: Supabase resets passwords by email, so there is no recovery key to show.
     *  When the project asks for email confirmation, the person is not signed in until they confirm. */
    async signUp({ name, email, password: pw }: { name: string; email: string; password: string }) {
      const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { name }, emailRedirectTo: home() + '?confirmed=1' } });
      if (error) throw authProblem(error, 'email');
      if (data.session) { user = data.user; password = pw; }
      return null;
    },
    async signIn({ email, password: pw }: { email: string; password: string }) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) throw authProblem(error);
      user = data.user; password = pw;
      return revive();
    },
    /** Confirm a new account with the 6-digit code from the sign-up email. */
    async verifySignup(email: string, token: string, pw: string) {
      let res = await sb.auth.verifyOtp({ email, token, type: 'email' });
      if (res.error) { const again = await sb.auth.verifyOtp({ email, token, type: 'signup' }); if (!again.error) res = again; }
      if (res.error || !res.data.user) throw codeProblem(res.error);
      user = res.data.user; password = pw;
    },
    /** Forgotten password: check the 6-digit code from the reset email, then set the new password. */
    async resetWithCode(email: string, token: string, pw: string) {
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'recovery' });
      if (error || !data.user) throw codeProblem(error);
      const res = await sb.auth.updateUser({ password: pw });
      if (res.error) throw authProblem(res.error);
      user = res.data.user; password = pw;
      return revive();
    },
    /** Send another code: kind 'signup', 'recovery' (forgotten password) or 'email_change'. */
    async resendCode(kind: 'signup' | 'recovery' | 'email_change', email: string) {
      const { error } = kind === 'recovery'
        ? await sb.auth.resetPasswordForEmail(email, { redirectTo: home() + '?reset=1' })
        : await sb.auth.resend({ type: kind, email });
      if (error) throw authProblem(error, 'code');
    },
    /** Confirm a new email address with the 6-digit code sent to it (see updateAccount). */
    async verifyEmailChange(email: string, token: string) {
      const { data, error } = await sb.auth.verifyOtp({ email, token, type: 'email_change' });
      if (error || !data.user) throw codeProblem(error);
      user = data.user;
    },
    /** Forgotten password: email a 6-digit code (and, with older email templates, a link). */
    async sendReset(email: string) {
      const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: home() + '?reset=1' });
      if (error) throw authProblem(error, 'email');
    },
    /** After the reset link: set the new password and stay signed in. */
    async finishReset(pw: string) {
      const { data, error } = await sb.auth.updateUser({ password: pw });
      if (error) throw authProblem(error);
      user = data.user; password = pw;
    },
    /** Save the name; a new email waits for the 6-digit code Supabase sends to it ({ emailPending: true }). */
    async updateAccount({ name, email }: { name: string; email: string }) {
      const change = !!(email && user && email.toLowerCase() !== (user.email || '').toLowerCase());
      const { data, error } = await sb.auth.updateUser({ data: { name }, ...(change ? { email } : {}) });
      if (error) throw authProblem(error, change ? 'email' : 'name');
      user = data.user;
      return { emailPending: change && (data.user?.email || '').toLowerCase() !== email.toLowerCase() };
    },
    /** Save or remove ('') the profile picture: a JPEG data URL made by the Account dialog. */
    async setPhoto(next: string) {
      if (!user) throw userError('Log in first.');
      const { error } = next
        ? await sb.from('account_photos').upsert({ user_id: user.id, photo: next, updated_at: new Date().toISOString() })
        : await sb.from('account_photos').delete().eq('user_id', user.id);
      if (error) {
        if (/account_photos|schema cache|does not exist/i.test(error.message)) throw userError('Profile pictures are not set up yet. Run supabase/migrations/20261229030000_account_photos.sql in the Supabase SQL Editor.');
        if (/fetch|network/i.test(error.message)) throw offline();
        throw userError('The picture could not be saved. Try again.');
      }
      photo = next;
    },
    /** A Google account without a password sets its first one (there is no current password to check). */
    async setPassword(next: string) {
      if (!user) throw userError('Log in first.');
      const { data, error } = await sb.auth.updateUser({ password: next, data: { has_password: true } });
      if (error) throw authProblem(error, 'next');
      user = data.user; password = next;
    },
    async changePassword(current: string, next: string) {
      const { error } = await sb.auth.signInWithPassword({ email: user?.email || '', password: current });
      if (error) throw new AuthError('That password is not correct.', 'current');
      const res = await sb.auth.updateUser({ password: next });
      if (res.error) throw authProblem(res.error, 'next');
      password = next;
    },
    /** Mark the account for deletion after checking the password; returns the day it is deleted for good. */
    async deleteAccount(pw: string): Promise<Date> {
      if (hasPassword(user)) { // a Google account without a password confirms by typing DELETE instead (see the Account dialog)
        const check = await sb.auth.signInWithPassword({ email: user?.email || '', password: pw });
        if (check.error) throw new AuthError('That password is not correct.', 'password');
      }
      const { data, error } = await sb.rpc('request_account_deletion');
      if (error) {
        if (/request_account_deletion|schema cache|does not exist/i.test(error.message)) throw userError('Deleting accounts is not set up yet. Run supabase/migrations/20261229040000_account_deletion.sql in the Supabase SQL Editor.');
        if (/fetch|network/i.test(error.message)) throw offline();
        throw userError(error.message);
      }
      return new Date(String(data));
    },
    newRecoveryKey: async () => { throw new Error('Recovery keys are not used with Supabase.'); },
    async refreshAccount() { const { data } = await sb.auth.getUser(); if (data.user) user = data.user; },
    erase: async () => { throw new Error('Accounts in Supabase are removed in the Supabase dashboard.'); },
    async signOut() {
      if (live) await sb.removeChannel(live);
      live = null; user = null; password = ''; team = null; records = null; photo = '';
      await sb.auth.signOut({ scope: 'local' });
    },

    /* ---------- Team ---------- */
    /** The team of the signed-in person, read again from the database; null if they have not joined one. */
    findTeam: () => readTeam(),
    /** The team as last read: { name, code, role, requested (a viewer asked for edit access) }, or null. */
    team: () => (team ? { name: team.name, code: team.code, role: team.role, requested: team.requested } : null),
    /** Start a new team with its first records; the signed-in person becomes its owner. */
    async createTeam({ name, code, samples }: { name: string; code: string; samples: boolean }) {
      checkCode(code);
      if (samples) await App.loadSamples();
      const text = App.models.store.begin(null, samples);
      const { error } = await sb.rpc('create_workspace', { p_name: name, p_code: code.trim(), p_data: JSON.parse(text) });
      if (error) throw teamProblem(error);
      if (!await readTeam()) throw offline();
    },
    /** Join the team that uses this code. New people start as viewers and can ask for edit access. */
    async joinTeam(code: string) {
      const { data, error } = await sb.rpc('join_workspace', { p_code: code.trim() });
      if (error) throw teamProblem(error);
      if (data === 'wrong') throw new AuthError('No team uses that code. Check it with the person who gave it to you; capital letters do not matter.', 'code');
      if (data === 'too-many') throw new AuthError('Too many wrong codes. Wait 15 minutes, then try again.', 'code');
      if (!await readTeam()) throw offline();
    },
    /** Owner only: choose a new team code. People already in the team stay in it. */
    async setTeamCode(code: string) {
      checkCode(code);
      const { error } = await sb.rpc('set_join_code', { p_code: code.trim() });
      if (error) throw teamProblem(error);
      if (team) team.code = code.trim();
    },

    /** Owner only: everyone in the team. */
    async members() {
      const { data, error } = await sb.rpc('team_members');
      if (error) throw memberProblem(error);
      return (data as { user_id: string; name: string; email: string; role: Role; added_at: string; edit_requested_at?: string | null; is_new?: boolean }[])
        .map(m => ({ id: m.user_id, name: m.name, email: m.email, role: m.role, joined: m.added_at.slice(0, 10), joinedAt: m.added_at, requested: m.edit_requested_at || '', isNew: !!m.is_new, you: m.user_id === user?.id }));
    },
    /** Owner only: these people have been looked at, so they no longer count as new. */
    async membersSeen(list: { joinedAt: string }[]) {
      const newest = list.reduce((a, m) => (Date.parse(m.joinedAt) >= Date.parse(a) ? m.joinedAt : a), list[0].joinedAt);
      await sb.rpc('team_seen', { p_until: newest });
    },
    /** Viewer: ask the owners for edit access. */
    async requestEdit() {
      const { error } = await sb.rpc('request_edit_access');
      if (error) throw memberProblem(error);
      if (team) team.requested = true;
    },
    /** Owner only: turn down a request for edit access. */
    async declineEdit(id: string) {
      const { error } = await sb.rpc('decline_edit_access', { p_user: id });
      if (error) throw memberProblem(error);
    },
    /** Owner only: 'owner', 'editor' (can change records) or 'viewer' (can only read them). */
    async setMemberRole(id: string, role: Role) {
      const { error } = await sb.rpc('set_member_role', { p_user: id, p_role: role });
      if (error) throw memberProblem(error);
    },
    /** Owner only: remove a person. The app then asks for a new team code. */
    async removeMember(id: string) {
      const { error } = await sb.rpc('remove_member', { p_user: id });
      if (error) throw memberProblem(error);
    },
    /** Editor or viewer: give up the place in the team. The account stays. */
    async leaveTeam() {
      const { error } = await sb.rpc('leave_team');
      if (error) throw memberProblem(error, NO_LEAVE);
      team = null;
    },
    /** Owner only: delete the team with its records and files, for everyone. name: typed by the owner to confirm. */
    async deleteTeam(name: string) {
      if (!team) throw userError('Log in first.');
      const check = await sb.rpc('delete_team', { p_name: name, p_check: true }); // may it be deleted? Nothing is deleted yet
      if (check.error) throw memberProblem(check.error, NO_LEAVE);
      await removeTeamFiles(team.id); // first, because only members of the team can delete them
      const { error } = await sb.rpc('delete_team', { p_name: name });
      if (error) throw memberProblem(error, NO_LEAVE);
      team = null;
    },
    /** 'removed', the new role if an owner changed it, 'declined' if an owner turned down the request for edit access,
     *  or '' when nothing changed (or it cannot be checked now). */
    async accessChange(): Promise<'removed' | 'declined' | Role | ''> {
      const now = await readMembership();
      if (now === undefined || !team) return '';
      if (!now) return 'removed';
      const { role, requested } = team;
      team.role = now.role; team.requested = now.requested;
      return now.role !== role ? now.role : requested && !now.requested ? 'declined' : '';
    },

    /* ---------- Records ---------- */
    async load(): Promise<string> {
      if (!team || records === null) await readTeam();
      if (!team) throw userError('Join or create a team first.');
      const data = records as ({ seedSamples?: boolean } & Doc) | null; records = null; // the next load reads fresh records
      listenLive(team.id);
      if (data && data.seedSamples) {
        await App.loadSamples();
        // A team made by the test-account SQL: fill it with the app's sample records once.
        const text = App.models.store.begin(null, true);
        if (team.role === 'viewer') return text;
        try { await SupabaseBackend.save(text); } catch (e) {
          // Someone else opened it at the same moment and saved the samples first: use theirs.
          if (!await readTeam()) throw e;
          const fresh = records as Doc | null; records = null;
          await openFiles(fresh);
          return JSON.stringify(fresh);
        }
        return JSON.stringify(App.models.store.db); // with the sample photos now in Storage
      }
      await openFiles(data);
      return JSON.stringify(data);
    },
    async save(text: string) {
      if (!team) throw userError('Log in first.');
      if (team.role === 'viewer') throw userError(VIEW_ONLY);
      saving++;
      try {
        const doc = JSON.parse(text) as Doc;
        await moveFilesOut(doc); // new photos and resume files go to Storage; the records keep a reference
        const { data, error } = await sb.from('workspaces').update({ data: doc })
          .eq('id', team.id).eq('version', team.version).select('version').maybeSingle();
        if (error) throw offline();
        if (!data) {
          // Nothing was saved: this person's access changed, or someone else saved first.
          const now = await readMembership(), role = now && now.role;
          if (now !== undefined && role !== team.role) {
            setTimeout(() => onMessage && onMessage('access'), 0);
            throw userError(role ? VIEW_ONLY : 'You are no longer in this team, so the change was not saved.');
          }
          setTimeout(() => onMessage && onMessage('saved'), 0); // take over the newer version
          throw userError('Someone else saved changes at the same moment. Their version is shown now; make your change again.');
        }
        team.version = data.version;
        dropUnused(refsOf(doc));
      } finally { saving--; }
    },
    /** The signed link of a stored photo ('' until known; see utils.photoSrc). */
    fileUrl: (ref: string) => fileUrls.get(ref) || '',
    /** A stored resume file, downloaded when someone opens it. */
    async fileBlob(ref: string, type: string): Promise<Blob> {
      const known = fileUrls.get(ref);
      if (known && known.startsWith('data:')) return dataToBlob(known);
      const { data, error } = await sb.storage.from(BUCKET).download(pathOf(ref));
      if (error || !data) throw userError('The file could not be downloaded. Check the internet connection and try again.');
      return type && data.type !== type ? new Blob([data], { type }) : data;
    },

    /* ---------- Backup files: encrypted with the account password, like the local version ---------- */
    /** pw: a password chosen for this file, when none is known for the session (Google log-in). */
    async makeBackup(text: string, pw?: string) {
      const doc = await withFilesInside(JSON.parse(text) as Doc);
      return Vault.backupWithPassword(JSON.stringify(doc), pw || password);
    },
    isBackup: (file: unknown) => Local.isBackup(file),
    openBackup: (file: unknown, secret: string) => Local.openBackup(file, secret),

    /* ---------- Other tabs (BroadcastChannel) and other people (Realtime) ---------- */
    tell(m: Message) { if (tabs && user) tabs.postMessage({ m, account: user.id }); },
    listen(callback: (m: Message) => void) {
      onMessage = callback;
      // Another tab can be logged in to another account; its messages are not for this one.
      if (tabs) tabs.onmessage = e => { if (user && e.data && e.data.account === user.id) callback(e.data.m); };
    }
  };

  App.models.backend = SupabaseBackend;
}
