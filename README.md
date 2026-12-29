# Plant Construction Training Record and Resume Tracker

Employee profiles, resumes, training courses, attendance and reports, as a website.

Built with plain JavaScript (Model–View–Controller in `js/`), bundled by Vite, with TypeScript for new code (`src/`).
Records are kept in one of two places, chosen by `.env`:

| `.env` | Where records are kept | Who sees them |
|---|---|---|
| Supabase settings empty (default) | Encrypted with the password, in that browser | Only someone with that browser and the password or recovery key |
| `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` filled | In your Supabase project | Everyone in your team (they join with its team code), each with their own sign-in |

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
2. **SQL Editor**: run the two files in [supabase/migrations](supabase/migrations) once each, in order: `20261229000000_init.sql`, then `20261229010000_team_codes.sql`.
3. **Authentication > URL Configuration**: set the Site URL to your website address, and add it (plus `http://127.0.0.1:5173/**` for development) under Redirect URLs.
4. Switch the emails to 6-digit codes (next section).
5. Copy `.env.example` to `.env` (already done once) and fill in the Project URL and the anon / publishable key from **Project Settings > API**.
6. Restart `npm run dev`.

### Email Codes (6 Digits)

The app asks for a 6-digit code instead of a link when someone confirms a new account, resets a forgotten password, or changes their email. Supabase sends links until you change its email templates:

1. **Authentication > Sign In / Providers > Email**:
   - **Confirm email**: on.
   - **Secure email change**: off. (When on, Supabase sends a code to the old address as well, and the change needs both.)
   - **Email OTP Length**: `6`. **Email OTP Expiration**: `3600` seconds (1 hour) or less.
2. **Authentication > Emails > Templates**: replace the message of these three templates. `{{ .Token }}` is where Supabase puts the code.

   **Confirm signup**, subject `Your Plant Construction confirmation code`:

   ```html
   <h2>Confirm your email</h2>
   <p>Enter this code in the Training Record and Resume Tracker to confirm your account:</p>
   <p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
   <p>The code works for one hour. If you did not create an account, ignore this email.</p>
   ```

   **Reset password**, subject `Your Plant Construction password reset code`:

   ```html
   <h2>Reset your password</h2>
   <p>Enter this code in the Training Record and Resume Tracker, together with your new password:</p>
   <p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
   <p>The code works for one hour. If you did not ask to reset your password, ignore this email; your password stays the same.</p>
   ```

   **Change email address**, subject `Confirm your new email address`:

   ```html
   <h2>Confirm your new email</h2>
   <p>Enter this code in the Training Record and Resume Tracker (Account) to log in with {{ .NewEmail }} from now on:</p>
   <p style="font-size:28px;font-weight:700;letter-spacing:6px">{{ .Token }}</p>
   <p>The code works for one hour. If you did not ask for this, ignore this email; nothing changes.</p>
   ```

3. **Authentication > Emails > SMTP Settings**: Supabase's own sender only delivers a few emails an hour, to addresses of your project's team members. For real use, connect an email service (for example Resend, Brevo, SendGrid or your company's mail server).
4. **Authentication > Rate Limits**: the defaults allow one code per address per minute; the app's "Send a new code" button waits 60 seconds to match.

### Teams and Team Codes

1. The first screen is the log-in form, with **Forgot your password?** below it and **Create account** for new people, who sign up with their own email and password.
2. Step 2 asks them to **join a team** by typing its code, or **create a team** and choose its code. Whoever creates a team is its owner; people who join can view and change the records.
3. The owner finds the code under **Account**, can copy it to share it, and can change it. Changing the code does not remove people who already joined.

Five wrong codes in 15 minutes and that account must wait, so codes cannot be guessed by trying many. Still, anyone who has the code can join: use the "Suggest a hard-to-guess code" button, and share it only with your colleagues.

To remove someone from a team, or make them read-only, use the SQL Editor:

```sql
-- remove a person
delete from public.workspace_members where user_id = (select id from auth.users where email = 'person@example.com');
-- make a person read-only
update public.workspace_members set role = 'viewer' where user_id = (select id from auth.users where email = 'person@example.com');
```

Things to decide in Supabase:

- **Who may create an account.** Anyone who finds the site can sign up, but without your team code they can only create a team of their own and never see yours. To stop new accounts entirely, turn off **Authentication > Sign In / Providers > Allow new users to sign up** after your colleagues have joined.

Never put the `service_role` / secret key in `.env` or anywhere in this project: every `VITE_` value ends up in the public website.

## Publish the Website (Vercel)

1. On vercel.com choose **Add New > Project** and import the GitHub repository. [vercel.json](vercel.json) already sets the build (`npm run build`, output `dist`) and security headers.
2. Under **Settings > Environment Variables**, add the same `VITE_` values as in your `.env` (leave them out for browser-only records).
3. Deploy. Vercel gives an address like `https://your-project.vercel.app`; put it in Supabase under **Authentication > URL Configuration** (Site URL, and `https://your-project.vercel.app/**` under Redirect URLs).

After changing an environment variable, redeploy so the website picks it up.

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
