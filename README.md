<p align="center">
  <img src="public/assets/logo.png" width="96" height="96" alt="Plant Construction logo">
</p>

<h1 align="center">Plant Construction<br>Training Record and Resume Tracker</h1>

<p align="center">One place for every employee's profile, resume, training courses, attendance and reports.</p>

---

## What It Does

The tracker replaces spreadsheets and paper attendance sheets for HR and training staff. You mark attendance once, and the employee's training history, profile and reports update by themselves.

| Area | What you can do |
|---|---|
| **Employee Directory** (Home) | Search and filter employees by name or position, as cards or a list. Add an employee with photo, contact details and emergency contact. |
| **Employee Profile** | Overview, a Professional Development Timeline, and one tab each for Resume, Training Records, Project Experience, Conferences, Certifications, Organizations, Special Projects and Others. Attach one resume file per employee (PDF, Word, RTF or text) and view it in the app. |
| **Training Records** | Schedule training courses (title, category, date, start and end time, venue, provider, status), register employees and mark each person Present, Late, Absent or Excused. |
| **Attendance History** | Every attendance mark in one list, with filters by course, employee, status and date. |
| **Reports** | Attendance results, attendance over time (by month and by year), training records by category, training participation by position, and the Employee Professional Development Summary, each with its own filters. |
| **Export and print** | Reports as tables or graphs in PDF or print, or as Excel and CSV tables. Each employee's resume and full report as a PDF. PDF, print and Excel files carry the Plant Construction header. |
| **Data** | Encrypted backup and restore, light and dark theme. A [test account](#test-account) with sample records for trying things out. |
| **Account** | Profile picture, name, email (confirmed with a 6-digit code) and password, all under **Account**. |

**Rule that keeps records consistent:** an employee marked Present or Late in a course gets exactly one training record for it. Absent, Excused and unmarked employees get none, so changing a mark to Absent removes the record again.

### Accounts and Teams

How sign-in works depends on whether the app is connected to Supabase (see [Connect Supabase](#connect-supabase)):

| | Browser-only (no Supabase) | With Supabase |
|---|---|---|
| Where records are kept | Encrypted (AES-256) in that browser | In your Supabase database |
| Who sees them | Whoever has that browser and the password or recovery key | Everyone in your team, each with their own email and password |
| Forgotten password | Recovery key, shown once at sign-up | 6-digit code by email |
| Several computers or people | No (move records with a backup file) | Yes, changes appear for everyone right away |

With Supabase, people:

1. **Log in**, or choose **Create account** and confirm their email with a 6-digit code. (**Forgot password?** under the password field also works with a 6-digit code.)
2. **Join a team** by typing its team code, or **create a team** and choose its code. A new account and a new team start empty; the [test account](#test-account) has sample records.

Whoever creates a team is its owner. The team code is under **Account**; members can copy it, and the owner can change it.

### Built With

- Plain JavaScript in Model–View–Controller files (`js/`), with TypeScript for new code (`src/`).
- [Vite](https://vite.dev) for the development server and the build.
- [Supabase](https://supabase.com) (PostgreSQL) for accounts, shared records and live updates.
- [Vercel](https://vercel.com) for hosting. [Playwright](https://playwright.dev) for browser tests.
- No outside scripts, fonts or trackers at run time: the page's security policy only lets it talk to its own address and your Supabase project.

---

## Run It on Your Computer

Needs Node.js 20.19 or newer (or 22.12 or newer).

```sh
npm install
npm run dev        # opens on http://127.0.0.1:5173
```

In VS Code, **Run > Start Debugging** does the same and opens Chrome. Only one dev server can run per project: if `npm run dev` says another one is running, open http://127.0.0.1:5173, or stop the old one first.

| Command | What it does |
|---|---|
| `npm run dev` | Development server that reloads on every save |
| `npm run build` | Type-checks, then builds the website into `dist/` |
| `npm run preview` | Serves the built `dist/` folder to check it |
| `npm test` | Playwright test in Chrome (starts its own server, Supabase off) |

Changes to `.env` are read only when the dev server starts: restart it after editing.

---

## Connect Supabase

1. Create a project at supabase.com.
2. **SQL Editor**: run the four files in [supabase/migrations](supabase/migrations) once each, in order:
   - `20261229000000_init.sql`: tables and access rules
   - `20261229010000_team_codes.sql`: teams and team codes
   - `20261229020000_test_account.sql`: the [test account](#test-account)
   - `20261229030000_account_photos.sql`: profile pictures
3. **Authentication > URL Configuration**: set the Site URL to your website address (the Vercel address once it is published), and add it plus `http://127.0.0.1:5173/**` under Redirect URLs.
4. Set up the 6-digit email codes ([next section](#email-codes-6-digits)).
5. In `.env`, fill in the Project URL and the **publishable** key (starts with `sb_publishable_`) from **Project Settings > API Keys**:

   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=sb_publishable_...
   ```

6. Restart `npm run dev`.

> **Never put the secret key** (`sb_secret_...`, formerly `service_role`) in `.env` or anywhere in the project. Every `VITE_` value is built into the public website, and the secret key bypasses every security rule.

### Email Codes (6 Digits)

The app asks for a 6-digit code instead of a link when someone confirms a new account, resets a forgotten password, or changes their email.

1. **Authentication > Sign In / Providers > Email**:
   - **Confirm email**: on.
   - **Secure email change**: off. (When on, Supabase also sends a code to the old address, and the change needs both.)
   - **Email OTP Length**: `6`. **Email OTP Expiration**: `3600` seconds (1 hour) or less.
2. **Authentication > Emails > Templates**: Supabase sends links until you replace these three messages. Open each file in [supabase/templates](supabase/templates), copy all of it, and paste it into the message box (switch the editor to source/HTML if it offers that):

   | Supabase template | File | Subject |
   |---|---|---|
   | Confirm signup | `confirm-signup.html` | `Your Plant Construction confirmation code` |
   | Reset password | `reset-password.html` | `Your Plant Construction password reset code` |
   | Change email address | `change-email.html` | `Confirm your new email address` |

   The emails match the app: navy header with the logo, gold accent line, and the code in large spaced digits. The logo loads from the published site, written as a full address in each template (`https://…vercel.app/assets/logo-mail.png`) so it also shows in Supabase's preview. If your site address changes, replace that address in the three files and paste them again.
3. **Authentication > Emails > SMTP Settings**: Supabase's own sender only delivers a few emails an hour, and only to members of your Supabase project. Before colleagues sign up, connect an email service. The steps for Resend are in [Send Emails Through Resend](#send-emails-through-resend); any other SMTP service (Brevo, SendGrid, your company's mail server) works the same way.
4. Supabase lets each address ask for a new code once every 60 seconds; the app's **Send a new code** button waits 60 seconds to match.

### Send Emails Through Resend

[Resend](https://resend.com) delivers the code emails for Supabase. Nothing in the app changes, and the Resend key never goes in `.env`: it is stored only in Supabase.

1. **Create a Resend account** at resend.com.
2. **Add your domain** (Resend > **Domains** > **Add Domain**): a domain or subdomain you control, for example `mail.yourcompany.com`. Resend lists a few DNS records (TXT and MX). Add them exactly as shown where your domain's DNS is managed (your registrar, Cloudflare, or your IT team), then choose **Verify**. It can take a few minutes, sometimes longer.
   Without your own domain, Resend only delivers to the email address of your Resend account, which is enough to test but not for colleagues.
3. **Create an API key** (Resend > **API Keys** > **Create API Key**, permission **Sending access**). Copy it; Resend shows it once. It starts with `re_`. Treat it like a password: do not put it in `.env`, the code or a chat.
4. **Connect it in Supabase** (**Authentication > Emails > SMTP Settings**, turn on **Enable custom SMTP**):

   | Field | Value |
   |---|---|
   | Sender email | an address on your verified domain, for example `no-reply@mail.yourcompany.com` |
   | Sender name | `Plant Construction` |
   | Host | `smtp.resend.com` |
   | Port | `465` |
   | Username | `resend` |
   | Password | the API key from step 3 |

   Save. (Instead of steps 3 and 4, Resend > **Integrations** > **Supabase** can fill these in for you.)
5. **Raise the email limit** (**Authentication > Rate Limits**, "emails sent per hour"). With custom SMTP it starts at a low number; set it to what your team needs and what your Resend plan allows.
6. **Test it**: on the site, choose **Create account** with your own email. The code should arrive from `Plant Construction`. If it does not, check spam first, then Resend > **Emails** (each send and its status), then Supabase > **Logs** > **Auth**.

### Test Account

A ready-made account for trying the tracker. Its team holds the sample records: 12 fictional employees, 10 training courses with attendance, and their resumes, certifications and projects. Accounts that people create themselves start empty.

| | |
|---|---|
| **Email** | `test@example.com` |
| **Password** | `PlantTest-2026` |

Open the site and log in with these; there is no email code and no team step. It works once the third SQL file (`20261229020000_test_account.sql`) has been run in your Supabase project.

- The test account is an editor of its own **Test Team**. The team has no team code, so nobody can join it, and it never sees other teams.
- Its name, email and password cannot be changed in the app.
- Anyone who knows these details can log in and change the sample records. To put everything back (records, password and name), run the same SQL file again.
- To use a different email or password, change the two lines at the top of that SQL file before running it. If your site is public and you do not want a shared test login, do not run the file, or delete the user under **Authentication > Users**.

In browser-only mode there is no test account, and every account starts empty.

### Managing a Team

- **Change the team code:** the owner, under **Account > Change team code**. People who already joined stay in the team.
- **Wrong codes:** after 5 wrong codes in 15 minutes an account must wait, so codes cannot be guessed by trying many. Use **Suggest a hard-to-guess code** and share it only with colleagues.
- **Remove someone, or make them read-only** (SQL Editor):

  ```sql
  -- remove a person from their team
  delete from public.workspace_members where user_id = (select id from auth.users where email = 'person@example.com');
  -- make a person read-only
  update public.workspace_members set role = 'viewer' where user_id = (select id from auth.users where email = 'person@example.com');
  ```

- **Stop new accounts:** after your colleagues have joined, turn off **Authentication > Sign In / Providers > Allow new users to sign up**. (Without your code, a stranger can only create an empty team of their own and never sees yours.)

---

## Publish the Website (Vercel)

1. On vercel.com choose **Add New > Project** and import the GitHub repository. [vercel.json](vercel.json) already sets the build (`npm run build`, output `dist`) and security headers.
2. Under **Settings > Environment Variables**, add the same two `VITE_` values as in your `.env` (leave them out for browser-only records).
3. Deploy. Vercel gives an address like `https://your-project.vercel.app`: put it in Supabase under **Authentication > URL Configuration** (Site URL, and `https://your-project.vercel.app/**` under Redirect URLs).

After changing an environment variable, redeploy so the website picks it up.

---

## Security and Privacy

- **Browser-only mode:** records, the account and backups are encrypted with AES-256-GCM; the key comes from the password (PBKDF2, 600,000 rounds) or the recovery key. Nothing leaves the browser.
- **Supabase mode:** every table has row level security, so the database itself only shows a team's records to its members, whatever the browser sends. Saves name the version they started from, so two people saving at once cannot overwrite each other unnoticed.
- **Both modes:** the session ends after 15 minutes without activity and on every page reload. Backups are encrypted with the password. Excel, CSV and PDF exports are not encrypted, so keep them private.
- **The page:** a strict Content-Security-Policy (no outside scripts, fonts or frames), and headers against framing and content sniffing on Vercel.
- The sample people are fictional; their photos are from Unsplash (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

---

## Where Things Are

| Path | What |
|---|---|
| `index.html`, `style.css` | Page shell and all styles |
| `js/core` | Shared constants and helpers |
| `js/models` | Records and rules: employees, courses, attendance, reports, sample data, encryption (`vault.js`), browser-only storage (`backend.js`) |
| `js/views` | Screens and building blocks: pages, dialogs, charts, PDF / Excel / print output |
| `js/controllers` | Navigation and what happens on each click |
| `src/main.ts` | Loads the `js/` files in order |
| `src/backend/supabase.ts` | Supabase storage and teams; replaces `backend.js` when `.env` names a project |
| `supabase/migrations` | Database tables, access rules, team codes and the test account |
| `supabase/templates` | The three email templates |
| `public/` | Files served as they are (logo, fonts, theme script) |
| `tests/` | Playwright tests |
