/* Model: Supabase backend. Used instead of the local encrypted vault when .env names a Supabase project.
 *
 * It has the same functions as js/models/backend.js, so controllers and views work with either one.
 * - Accounts: Supabase Auth (email and password; password reset by email link).
 * - Records: one JSON document per workspace (table public.workspaces). Everyone in public.workspace_members
 *   sees the same records; owners and editors can change them, viewers can only read. Row level security in
 *   supabase/migrations enforces this on the server, not here.
 * - Two people saving at once: every save names the version it started from. If someone saved in between,
 *   the save is refused and the page takes over their version, so nobody silently overwrites someone else.
 * - Live updates: a change saved by someone else arrives through Supabase Realtime and is taken over like a
 *   change from another tab.
 * The session is asked for again on every page load (like the local vault), so the password stays available
 * in memory for encrypting backup files and is never stored. */
import { createClient, type RealtimeChannel, type User } from '@supabase/supabase-js';

const URL_ = import.meta.env.VITE_SUPABASE_URL?.trim();
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
/** Set: everyone signs in to this one shared account by typing only its password, the team's access code. */
const SHARED_EMAIL = import.meta.env.VITE_SUPABASE_ACCESS_EMAIL?.trim().toLowerCase() || '';

type Message = 'saved' | 'account' | 'active' | 'signed-out' | 'created' | 'erased';
interface Workspace { id: string; version: number; role: 'owner' | 'editor' | 'viewer' }

/** An Error whose message is written for the person using the app (Store shows it as is). */
const userError = (message: string) => Object.assign(new Error(message), { userMessage: message });

if (URL_ && KEY) install(URL_, KEY);

function install(url: string, key: string) {
  const App = window.App;
  const Local = App.models.backend;
  const Vault = App.models.vault;
  const AuthError = Local.AuthError;

  const sb = createClient(url, key, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'etrt.auth' }
  });
  const home = () => location.origin + location.pathname;

  let user: User | null = null;
  let password = '';
  let workspace: Workspace | null = null;
  let saving = 0;
  let onMessage: ((m: Message) => void) | null = null;
  let live: RealtimeChannel | null = null;

  const profile = (u: User | null) => (u ? { name: String(u.user_metadata?.name || ''), email: u.email || '' } : null);
  const offline = () => userError('The database could not be reached. Check the internet connection and try again.');

  /** Supabase Auth messages, turned into the app's wording and pinned to a form field. */
  function authProblem(e: { message?: string; code?: string } | null, field = 'password'): Error {
    const m = (e?.message || '').toLowerCase();
    if (m.includes('invalid login')) return new AuthError(SHARED_EMAIL ? 'That access code is not correct.' : 'That email and password do not match.', 'password');
    if (m.includes('not confirmed')) return new AuthError('Confirm your email first: open the link we sent you, then sign in.', 'email');
    if (m.includes('already registered') || m.includes('already been registered')) return new AuthError('An account with this email already exists. Sign in instead.', 'email');
    if (m.includes('password')) return new AuthError(e?.message || 'That password is not accepted.', 'password');
    if (m.includes('rate limit') || m.includes('too many')) return new AuthError('Too many attempts. Wait a minute, then try again.', field);
    if (m.includes('fetch') || m.includes('network')) return offline();
    return new AuthError(e?.message || 'Something went wrong. Try again.', field);
  }

  /** Changes saved by someone else arrive here and are taken over like a save from another tab. */
  function listenLive(id: string) {
    if (live) sb.removeChannel(live);
    live = sb.channel('workspace-' + id)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'workspaces', filter: `id=eq.${id}` }, payload => {
        const version = Number((payload.new as { version?: number }).version);
        if (!workspace || !(version > workspace.version)) return;
        if (saving && version === workspace.version + 1) return; // most likely this tab's own save
        if (onMessage) onMessage('saved');
      })
      .subscribe();
  }

  async function createWorkspace(text: string) {
    const { data, error } = await sb.rpc('create_workspace', { p_name: 'Plant Construction', p_data: JSON.parse(text) });
    if (error) throw error;
    workspace = { id: String(data), version: 1, role: 'owner' };
  }

  const SupabaseBackend = {
    AuthError,
    cloud: true,
    /** True when the team shares one access code instead of each person having an email sign-in. */
    accessCode: !!SHARED_EMAIL,

    unavailable: () => (window.crypto && crypto.subtle ? '' : 'insecure'),
    /** Always the sign-in screen, except right after a password reset link (recovering) or email confirmation. */
    async status() {
      const q = new URLSearchParams(location.search);
      const code = q.get('code');
      if (code) {
        history.replaceState(null, '', location.pathname + location.hash);
        const { data, error } = await sb.auth.exchangeCodeForSession(code);
        if (!error && q.get('reset')) { user = data.user; return { exists: true, needsEmail: true, recovering: true }; }
        await sb.auth.signOut({ scope: 'local' });
        return { exists: true, needsEmail: true, note: error ? 'That link has expired or was already used. Sign in, or ask for a new link.' : 'Your email is confirmed. Sign in to continue.' };
      }
      await sb.auth.signOut({ scope: 'local' }); // every visit starts signed out, like the local vault
      return { exists: true, needsEmail: !SHARED_EMAIL };
    },
    isSignedIn: () => !!user,
    account: () => profile(user),
    passwordProblem: (p: string) => Local.passwordProblem(p),
    minPassword: Local.minPassword,

    /* ---------- Account ---------- */
    /** Returns null: Supabase resets passwords by email, so there is no recovery key to show. */
    async signUp({ name, email, password: pw, samples }: { name: string; email: string; password: string; samples?: boolean }, records: string) {
      const { data, error } = await sb.auth.signUp({ email, password: pw, options: { data: { name, samples: !!samples }, emailRedirectTo: home() + '?confirmed=1' } });
      if (error) throw authProblem(error, 'email');
      if (!data.session) return null; // the project asks for email confirmation first
      user = data.user; password = pw;
      await createWorkspace(records);
      return null;
    },
    async signIn({ email, password: pw }: { email?: string; password: string }) {
      const { data, error } = await sb.auth.signInWithPassword({ email: SHARED_EMAIL || email || '', password: pw });
      if (error) throw authProblem(error);
      user = data.user; password = pw;
    },
    /** Send a reset link. It must be opened in this browser (it carries a one-time code made here). */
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
    async updateAccount({ name, email }: { name: string; email: string }) {
      const change = email && user && email.toLowerCase() !== (user.email || '').toLowerCase();
      const { data, error } = await sb.auth.updateUser({ data: { name }, ...(change ? { email } : {}) });
      if (error) throw authProblem(error, change ? 'email' : 'name');
      user = data.user;
    },
    async changePassword(current: string, next: string) {
      const { error } = await sb.auth.signInWithPassword({ email: user?.email || '', password: current });
      if (error) throw new AuthError(SHARED_EMAIL ? 'That access code is not correct.' : 'That password is not correct.', 'current');
      const res = await sb.auth.updateUser({ password: next });
      if (res.error) throw authProblem(res.error, 'next');
      password = next;
    },
    newRecoveryKey: async () => { throw new Error('Recovery keys are not used with Supabase.'); },
    async refreshAccount() { const { data } = await sb.auth.getUser(); if (data.user) user = data.user; },
    erase: async () => { throw new Error('Accounts in Supabase are removed by the workspace owner in the Supabase dashboard.'); },
    async signOut() {
      if (live) await sb.removeChannel(live);
      live = null; user = null; password = ''; workspace = null;
      await sb.auth.signOut({ scope: 'local' });
    },

    /* ---------- Records ---------- */
    async load(): Promise<string> {
      if (!user) throw userError('Sign in first.');
      const { data, error } = await sb.from('workspace_members')
        .select('role, workspaces(id, data, version)').eq('user_id', user.id).limit(1).maybeSingle();
      if (error) throw offline();
      const ws = data && (data.workspaces as unknown as { id: string; data: unknown; version: number } | null);
      if (!data || !ws) {
        // First sign-in after confirming the email: start the workspace with the choice made at sign-up.
        const text = App.models.store.begin(null, !!user.user_metadata?.samples);
        await createWorkspace(text);
        listenLive(workspace!.id);
        return text;
      }
      workspace = { id: ws.id, version: ws.version, role: data.role as Workspace['role'] };
      listenLive(ws.id);
      return JSON.stringify(ws.data);
    },
    async save(text: string) {
      if (!workspace) throw userError('Sign in first.');
      if (workspace.role === 'viewer') throw userError('You can view these records but not change them. Ask the workspace owner for edit access.');
      saving++;
      try {
        const { data, error } = await sb.from('workspaces').update({ data: JSON.parse(text) })
          .eq('id', workspace.id).eq('version', workspace.version).select('version').maybeSingle();
        if (error) throw offline();
        if (!data) {
          setTimeout(() => onMessage && onMessage('saved'), 0); // take over the newer version
          throw userError('Someone else saved changes at the same moment. Their version is shown now; make your change again.');
        }
        workspace.version = data.version;
      } finally { saving--; }
    },

    /* ---------- Backup files: encrypted with the account password, like the local version ---------- */
    makeBackup: (text: string) => Vault.backupWithPassword(text, password),
    isBackup: (file: unknown) => Local.isBackup(file),
    openBackup: (file: unknown, secret: string) => Local.openBackup(file, secret),

    /* ---------- Other tabs (BroadcastChannel) and other people (Realtime) ---------- */
    tell: (m: Message) => Local.tell(m),
    listen(callback: (m: Message) => void) { onMessage = callback; Local.listen(callback); }
  };

  App.models.backend = SupabaseBackend;
}
