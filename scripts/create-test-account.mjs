/* Creates (or resets) the test account: a confirmed user whose team holds the sample records.
 *
 *   PowerShell:  $env:SUPABASE_SECRET_KEY = "sb_secret_..."; npm run test-account
 *   Git Bash:    SUPABASE_SECRET_KEY=sb_secret_... npm run test-account
 *
 * The secret key bypasses every security rule, so it is read only from the terminal session, never from a file,
 * and it is only used on your computer by this script (the website never sees it).
 * Optional: TEST_ACCOUNT_EMAIL (default test@example.com) and TEST_ACCOUNT_PASSWORD (default: a new random one).
 * Running it again resets the test team's records to the samples and sets a new password. */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import { webcrypto } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = msg => { console.error('\n' + msg + '\n'); process.exit(1); };

// .env holds the project address; the secret key must come from the terminal instead.
const fileEnv = {};
if (existsSync(join(root, '.env'))) {
  for (const line of readFileSync(join(root, '.env'), 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m) fileEnv[m[1]] = m[2];
  }
}
if (/^sb_secret_|service_role/.test(Object.values(fileEnv).join(' '))) fail('A secret key is written in .env. Remove it from the file and pass it in the terminal instead (see the top of this script).');
const url = (process.env.VITE_SUPABASE_URL || fileEnv.VITE_SUPABASE_URL || '').trim();
const secret = (process.env.SUPABASE_SECRET_KEY || '').trim();
if (!url) fail('VITE_SUPABASE_URL is empty in .env.');
if (!secret) fail('Set SUPABASE_SECRET_KEY in this terminal first:\n  PowerShell:  $env:SUPABASE_SECRET_KEY = "sb_secret_..."; npm run test-account');
if (secret.startsWith('sb_publishable_')) fail('That is the publishable key. This script needs the secret key (Project Settings > API Keys > Secret keys).');

const email = (process.env.TEST_ACCOUNT_EMAIL || 'test@example.com').trim().toLowerCase();
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
const random = n => [...webcrypto.getRandomValues(new Uint8Array(n))].map(x => ABC[x % ABC.length]).join('');
const password = process.env.TEST_ACCOUNT_PASSWORD || `Test-${random(6)}-${random(6)}-${random(4)}`;
const TEAM = 'Test Team (sample records)';

/** The same sample records the app makes, built by the app's own model files. */
function sampleRecords() {
  const ctx = { console, crypto: webcrypto, TextEncoder, TextDecoder, setTimeout, clearTimeout, structuredClone, localStorage: { getItem: () => null, setItem() {}, removeItem() {} } };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['core/constants', 'core/utils', 'models/vault', 'models/backend', 'models/store', 'models/samplePhotos', 'models/sampleData', 'models/employeeModel', 'models/courseModel', 'models/attendanceModel']) {
    vm.runInContext(readFileSync(join(root, 'js', f + '.js'), 'utf8'), ctx, { filename: f + '.js' });
  }
  return JSON.parse(ctx.App.models.store.begin(null, true));
}

const sb = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

// 1. The user, confirmed, so no email code is needed.
let userId;
const made = await sb.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { name: 'Test Account' } });
if (made.error) {
  if (!/already|exists|registered/i.test(made.error.message)) fail('Could not create the user: ' + made.error.message);
  for (let page = 1; !userId; page++) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) fail('Could not list users: ' + error.message);
    userId = data.users.find(u => (u.email || '').toLowerCase() === email)?.id;
    if (data.users.length < 200) break;
  }
  if (!userId) fail('The user exists but could not be found.');
  const upd = await sb.auth.admin.updateUserById(userId, { password, email_confirm: true, user_metadata: { name: 'Test Account' } });
  if (upd.error) fail('Could not reset the test account: ' + upd.error.message);
} else userId = made.data.user.id;

// 2. Its team, filled with the sample records.
const data = sampleRecords();
const member = await sb.from('workspace_members').select('workspace_id, role').eq('user_id', userId).maybeSingle();
if (member.error) fail('Could not read teams. Did you run both SQL files in supabase/migrations? ' + member.error.message);
let code;
if (member.data) {
  const ws = await sb.from('workspaces').select('join_code').eq('id', member.data.workspace_id).single();
  code = ws.data?.join_code || `TEST-${random(4)}-${random(4)}`.toUpperCase();
  const up = await sb.from('workspaces').update({ data, name: TEAM, join_code: code }).eq('id', member.data.workspace_id);
  if (up.error) fail('Could not reset the records: ' + up.error.message);
} else {
  code = `TEST-${random(4)}-${random(4)}`.toUpperCase();
  const ws = await sb.from('workspaces').insert({ name: TEAM, join_code: code, data, updated_by: userId }).select('id').single();
  if (ws.error) fail('Could not create the team. Did you run both SQL files in supabase/migrations? ' + ws.error.message);
  const m = await sb.from('workspace_members').insert({ workspace_id: ws.data.id, user_id: userId, role: 'owner' });
  if (m.error) fail('Could not add the user to the team: ' + m.error.message);
}

console.log(`
Test account ready (${data.employees.length} sample employees, ${data.courses.length} sample courses).
  Email:      ${email}
  Password:   ${password}
  Team code:  ${code}   (others can join the test team with it)

Log in with these at your site. Keep the password private if the site is public.
`);
