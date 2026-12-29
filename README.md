# Plant Construction Training Record and Resume Tracker

Employee profiles, resumes, training courses, attendance and reports, as a website.

Built with plain JavaScript (Model–View–Controller in `js/`), bundled by Vite, with TypeScript for new code (`src/`).
Records are kept in one of two places, chosen by `.env`:

| `.env` | Where records are kept | Who sees them |
|---|---|---|
| Supabase settings empty (default) | Encrypted with the password, in that browser | Only someone with that browser and the password or recovery key |
| `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` filled | In your Supabase project | Everyone added to the workspace, each with their own sign-in |

## Run It on Your Computer

Needs Node.js 20 or newer.

```sh
npm install
npm run dev        # opens on http://127.0.0.1:5173
```

In VS Code, **Run > Start Debugging** does the same and opens Chrome.

| Command | What it does |
|---|---|
| `npm run dev` | Development server that reloads on every save |
| `npm run build` | Type-checks, then builds the website into `dist/` |
| `npm run preview` | Serves the built `dist/` folder to check it |
| `npm test` | Playwright test in Chrome (starts its own server, Supabase off) |

## Connect Supabase

1. Create a project at supabase.com.
2. **SQL Editor**: paste [supabase/migrations/20261229000000_init.sql](supabase/migrations/20261229000000_init.sql) and run it once.
3. **Authentication > URL Configuration**: set the Site URL to your website address, and add it (plus `http://127.0.0.1:5173` for development) under Redirect URLs. Password reset and email confirmation links go there.
4. Copy `.env.example` to `.env` (already done once) and fill in the Project URL and the anon / publishable key from **Project Settings > API**.
5. Restart `npm run dev`.

The first person to sign in gets a workspace and is its owner. To let a colleague in, they create an account first, then the owner runs in the SQL Editor:

```sql
-- run as the owner: in the SQL Editor choose "Role: authenticated" and impersonate the owner's account
select public.add_workspace_member('colleague@example.com', 'editor');   -- or 'viewer'
```

Things to decide in Supabase:

- **Who may create an account.** Anyone who finds the site can sign up and gets an empty workspace of their own (they never see yours). To stop that, turn off **Authentication > Sign In / Providers > Allow new users to sign up** after your team has joined.
- **Email confirmation** is on by default. Supabase's built-in email sender is limited to a few messages an hour; add your own SMTP server under **Authentication > Emails** for real use.

Never put the `service_role` / secret key in `.env` or anywhere in this project: every `VITE_` value ends up in the public website.

## Publish the Website

`netlify.toml` is ready for Netlify: connect the GitHub repository, then add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` under **Site configuration > Environment variables** (or leave them out for browser-only records). Vercel and Cloudflare Pages work the same way: build command `npm run build`, output folder `dist`.

## Where Things Are

| Path | What |
|---|---|
| `index.html`, `style.css` | Page shell and all styles |
| `js/core`, `js/models`, `js/views`, `js/controllers` | The app (loaded in order by `src/main.ts`) |
| `js/models/backend.js` | Browser-only storage (encrypted, see `js/models/vault.js`) |
| `src/backend/supabase.ts` | Supabase storage; replaces the one above when `.env` names a project |
| `supabase/migrations` | Database tables and access rules |
| `public/` | Files served as they are (logo, fonts, theme script) |
| `tests/` | Playwright tests |
