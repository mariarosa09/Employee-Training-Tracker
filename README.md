<p align="center">
  <img src="docs/banner.png" width="100%" alt="Plant Construction: Training Record and Resume Tracker">
</p>

<p align="center">
  <a href="https://employee-training-tracker-rho.vercel.app"><img src="https://img.shields.io/badge/Open_the_app-0e2143?style=for-the-badge&logo=vercel&logoColor=white" alt="Open the app"></a>
  <a href="#test-account"><img src="https://img.shields.io/badge/Test_account-ready_to_use-fdb713?style=for-the-badge&labelColor=0e2143" alt="Test account ready to use"></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/JavaScript-MVC-f7df1e?logo=javascript&logoColor=black" alt="JavaScript">
  <img src="https://img.shields.io/badge/TypeScript-7-3178c6?logo=typescript&logoColor=white" alt="TypeScript 7">
  <img src="https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white" alt="Vite 8">
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ecf8e?logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/Hosted_on-Vercel-000000?logo=vercel&logoColor=white" alt="Hosted on Vercel">
  <img src="https://img.shields.io/badge/Tested_with-Playwright-2ead33?logo=playwright&logoColor=white" alt="Tested with Playwright">
</p>

<p align="center">One place for every employee's profile, resume, training courses, attendance and reports.<br>
Try it without setting anything up: open the app and log in with the <a href="#test-account">test account</a>.</p>

---

## Contents

- [What It Does](#what-it-does)
  - [Accounts and Teams](#accounts-and-teams)
  - [Built With](#built-with)
- [Run It on Your Computer](#run-it-on-your-computer)
- [Connect Supabase](#connect-supabase)
  - [Email Codes (6 Digits)](#email-codes-6-digits)
  - [Send Codes From Your Own Email](#send-codes-from-your-own-email)
  - [Log In With Google](#log-in-with-google)
  - [Test Account](#test-account)
  - [Managing a Team](#managing-a-team)
- [Publish the Website (Vercel)](#publish-the-website-vercel)
- [Security and Privacy](#security-and-privacy)
  - [Privacy Policy, Terms and Cookies](#privacy-policy-terms-and-cookies)
  - [Search Engines and AI Answers](#search-engines-and-ai-answers)
- [Where Things Are](#where-things-are)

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
| **Data & Backup** | Record counts, encrypted backup and restore, and **Delete all records**. Light and dark theme. |
| **Account** | Profile picture, name, email (confirmed with a 6-digit code), password and the team code, each changed with its own icon button. **Delete account**, with 30 days to change your mind: logging in again within 30 days keeps the account. |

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

1. **Log in**, or choose **Create account** (or **Continue with Google**, once [Google is set up](#log-in-with-google)) (ticking that they are 18 or older and agree to the Terms of Service and Privacy Policy) and confirm their email with the 6-digit code we send (one box per digit; pasting the whole code works). **Forgot password?** under the password field works the same way.
2. **Join a team** by typing its team code (they start as viewers, who can only read, and can ask for edit access under **Account**), or **create a team** and choose its code.
3. The tracker opens on the **Employee Directory**, every time they log in.

New accounts and new teams start empty. Sample records exist only in the [test account](#test-account); if a real team still has some from an older version, they are removed the next time an owner or editor opens it.

Whoever creates a team is its owner. The team code is under **Account**; members can copy it, and the owner can change it. The owner also manages the people there ([Managing a Team](#managing-a-team)).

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
2. **SQL Editor**: run the eleven files in [supabase/migrations](supabase/migrations) once each, in order:
   - `20261229000000_init.sql`: tables and access rules
   - `20261229010000_team_codes.sql`: teams and team codes
   - `20261229020000_test_account.sql`: the [test account](#test-account)
   - `20261229030000_account_photos.sql`: profile pictures
   - `20261229040000_account_deletion.sql`: delete account, with 30 days to change your mind. It also schedules a nightly clean-up with pg_cron; if it shows a notice that pg_cron is missing, turn on **Integrations > Cron** and run the file again.
   - `20261231000000_indexes.sql`: extra indexes, so logging in, access checks and the nightly clean-up read less
   - `20261231010000_team_files.sql`: a private Storage bucket for employee photos and resume files, with one folder per team. Team members can open their team's files; owners and editors can add and remove them. Until it has run, files stay inside the records as before; after it has run, they move to Storage the next time an owner or editor opens the team
   - `20261231020000_team_members.sql`: lets the team owner list the members, set their access and remove them
   - `20261231030000_team_requests.sql`: requests for edit access, more than one owner, and news about who joined
   - `20261231040000_join_as_viewer.sql`: people who join with the team code start as viewers
   - `20261231050000_leave_team.sql`: lets editors and viewers leave a team, and owners delete one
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

   The emails match the app: navy header with the logo on a white hexagon, gold accent line, and the code in large spaced digits on a light panel. The logo loads from the published site, written as a full address in each template (`https://…vercel.app/assets/logo-mail.png`) so it also shows in Supabase's preview. If your site address changes, replace that address in the three files and paste them again.
3. **Authentication > Emails > SMTP Settings**: Supabase's own sender only delivers a few emails an hour, and only to members of your Supabase project. Before colleagues sign up, send the codes from your own email ([next section](#send-codes-from-your-own-email)).
4. Supabase lets each address ask for a new code once every 60 seconds; the app's **Send a new code** button waits 60 seconds to match.

### Send Codes From Your Own Email

Supabase can send the code emails through an ordinary Gmail account, so no domain or email service is needed. Colleagues see that address as the sender.

1. **Google Account > Security**: turn on **2-Step Verification**, then search for **App passwords** and create one named `Supabase`. Copy the 16 letters. It only lets Supabase send mail, and you can delete it any time.
2. **Supabase > Authentication > Emails > SMTP Settings**, turn on **Enable custom SMTP**:

   | Field | Value |
   |---|---|
   | Sender email | your Gmail address |
   | Sender name | `Plant Construction` |
   | Host | `smtp.gmail.com` |
   | Port | `465` |
   | Username | your Gmail address |
   | Password | the 16-letter app password, without spaces |

3. **Authentication > Rate Limits**: raise "emails sent per hour" to what your team needs (for example 30 to 100). Gmail itself also limits how many emails it sends a day.
4. **Test it**: choose **Create account** on the site with another email address. If no code arrives, check spam, then **Supabase > Logs > Auth**.

The app password goes only into Supabase: never into `.env`, the code or a chat. A separate Gmail account for the tracker keeps your personal inbox out of it. Other mail servers (Outlook, your company's) work the same way with their own host and port.

### Log In With Google

**Continue with Google** appears on the log-in and Create account cards by itself once Google is turned on in Supabase; until then it stays hidden. On Create account the age and terms box must be ticked first. A Google account has no password, so its backups ask for a password of their own, **Delete account** asks to type DELETE, and **Account > Password > Set a password** lets it log in with email and password too.

1. **Google Cloud** ([console.cloud.google.com](https://console.cloud.google.com)): create a project, then open **Google Auth Platform**.
   - **Branding:** app name, support email, and under App domain the website address, `/privacy.html` and `/terms.html`. Under Authorized domains add your website's address without `https://` (for example `employee-training-tracker-rho.vercel.app`) and `<your-project>.supabase.co`.
   - **Audience:** External, then **Publish app**. The app only asks for name, email and profile picture, which needs no review by Google.
   - **Clients > Create client > Web application.** Authorized JavaScript origins: your website address and `http://127.0.0.1:5173`. Authorized redirect URI: `https://<your-project>.supabase.co/auth/v1/callback` (Supabase shows the exact one on its Google page).
2. **Supabase > Authentication > Sign In / Providers > Google:** turn it on, paste the Client ID and Client secret from step 1, and save.
3. **Authentication > URL Configuration:** the Redirect URLs from [Connect Supabase](#connect-supabase) already cover the return from Google.

> The Google **Client secret** goes only into the Supabase dashboard, never into `.env` or the project.

### Test Account

A ready-made account for trying the tracker. Its team holds the sample records: 12 fictional employees, 10 training courses with attendance, and their resumes, certifications and projects. Accounts that people create themselves start empty.

| | |
|---|---|
| **Email** | `test@example.com` |
| **Password** | `PlantTest-2026` |

Open the site and log in with these; there is no email code and no team step. It works once the third SQL file (`20261229020000_test_account.sql`) has been run in your Supabase project.

- The test account is an editor of its own **Test Team**. The team has no team code, so nobody can join it, and it never sees other teams.
- Its name, email and password cannot be changed in the app.
- Anyone who knows these details can log in and change the sample records. If all of them get deleted, they come back the next time someone logs in. To put everything back exactly (records, password and name), run the same SQL file again.
- To use a different email or password, change the two lines at the top of that SQL file before running it. If your site is public and you do not want a shared test login, do not run the file, or delete the user under **Authentication > Users**.

In browser-only mode there is no test account, and every account starts empty.

### Managing a Team

- **Change the team code:** the owner, under **Account** (pencil next to the team code). People who already joined stay in the team.
- **Wrong codes:** after 5 wrong codes in 15 minutes an account must wait, so codes cannot be guessed by trying many. Use **Suggest a hard-to-guess code** and share it only with colleagues.
- **See and manage the people:** the owner, under **Account > Team** (people button next to the team name). It lists everyone with their email and join date.
  - **Access:** *Owner* (also manages the team), *Editor* (can change records) or *Viewer* (can only read them). People who join with the code start as viewers. Owners can change and remove each other, but not themselves, so a team always has an owner.
  - **Requests:** a viewer can choose **Request Edit Access** under **Account**. Owners allow or decline it in the list, and the viewer gets a message. The message shown after joining a team opens **Account** when selected.
  - **News:** owners get a message in the app, and a number on their Account button, when someone joins or asks for edit access. Selecting the message opens the list. No email is sent.
  - **Remove:** the person loses access; their account and the records they entered stay. The app then asks for a new team code, because they know the current one and could join again with it.
  - The database checks every one of these steps, so only owners can do them. A person who has the app open notices within a minute (a removed person is signed out), and the database refuses their saves right away.

- **Leave a team:** editors and viewers, under **Account > Team**. Their account and the records they entered stay. At the next log-in they can join or create a team. An owner who wants to leave first asks another owner to change their access.
- **Delete a team:** an owner, under **Account > Team**, by typing the team name. This deletes the records, photos and resume files for everyone and cannot be undone, so download a backup first. Everyone keeps their account.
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
- **Both modes:** the session ends after 15 minutes without activity and on every page reload. With Supabase, each browser tab has its own login, so two tabs can use two accounts at once. Backups are encrypted with the password. Excel, CSV and PDF exports are not encrypted, so keep them private.
- **The page:** a strict Content-Security-Policy (no outside scripts, fonts or frames), and headers against framing and content sniffing on Vercel.
- **Files:** with Supabase, employee photos and resume files are kept in Supabase Storage, and each record holds only a short reference, so the records stay small and every save sends less. Photos are shown through links that stop working after 12 hours; a resume file downloads when someone opens it; a file no record uses any more is deleted. Backups still contain the files themselves, so a backup works on its own ([src/backend/supabase.ts](src/backend/supabase.ts)).
- **Speed:** the log-in page downloads about 330 KB (about 285 KB on phones). The sample records and their photos load only for the test account, and the PDF and Excel writers download in the background after login ([src/exports.ts](src/exports.ts)). Images are sized for how large they are shown. The log-in form appears without waiting for the network, and the login reads the team and the profile picture at the same time.
- **Third-party code:** the website runs only the Supabase client (MIT licence) and its helper `tslib` (0BSD). `npm audit` reports no known vulnerabilities. The Outfit font (SIL Open Font License), the Unsplash photos and the icons are credited in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md), which the website also publishes at `/third-party-notices.html`.
- The sample people are fictional; their photos are from Unsplash.

### Privacy Policy, Terms and Cookies

- [public/privacy.html](public/privacy.html) and [public/terms.html](public/terms.html) are linked from the log-in page, the Create account form and the Account dialog. Both name Plant Construction as responsible and send questions to its HR department or Data Protection Officer. Add a real contact email there when you have one, and have them checked by a lawyer before relying on them.
- **No cookie banner or cookie policy:** the tracker sets no cookies and has no analytics, ads or tracking. It keeps only what it needs to work in the browser (a one-time code while logging in, the theme, whether side panels are shown), which needs no consent. If you ever add analytics or tracking, you will need both.
- **Age:** Create account asks people to confirm they are 18 or older. No birth date is asked for or kept.
- **Delete account:** the account is signed out and kept for 30 days, then removed with its profile picture and team memberships. A team it was the only owner of passes to its longest-standing member, or is deleted if nobody else is in it. The test account cannot be deleted.

### Search Engines and AI Answers

The log-in page carries a description, a link preview image ([public/assets/og-image.png](public/assets/og-image.png)) and structured data that describes the app and repeats its questions and answers, so search engines and AI assistants can describe it correctly. [public/robots.txt](public/robots.txt), [public/sitemap.xml](public/sitemap.xml) and [public/llms.txt](public/llms.txt) point them to the public pages. Team records are behind the login and never reachable by search engines.

If the website address changes, replace `https://employee-training-tracker-rho.vercel.app` in `index.html`, those three files, `privacy.html`, `terms.html` and `src/notices-page.html`.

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
| `src/samples.ts` | Loads the sample records only when the test account needs them |
| `src/exports.ts` | Loads the PDF and Excel writers after login |
| `src/notices-page.html` | The page that `THIRD-PARTY-NOTICES.md` is shown in on the website |
| `src/backend/supabase.ts` | Supabase storage and teams; replaces `backend.js` when `.env` names a project |
| `supabase/migrations` | Database tables, access rules, team codes, the test account, profile pictures and account deletion |
| `supabase/templates` | The three email templates |
| `public/` | Files served as they are: logo, fonts, theme script, Privacy Policy, Terms of Service, and the files for search engines |
| `tests/` | Playwright tests |
| `docs/` | Images for this README |
