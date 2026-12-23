<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:ffb627,100:3fd0c9&height=190&section=header&text=ClassOrbit&fontSize=64&fontColor=1b1303&animation=fadeIn&fontAlignY=38&desc=Automatic%20Timetable%20Generator&descSize=20&descAlignY=62" alt="ClassOrbit banner" />

<img src="public/favicon.svg" width="84" alt="ClassOrbit logo" />

<a href="https://git.io/typing-svg"><img src="https://readme-typing-svg.demolab.com?font=IBM+Plex+Sans&weight=600&size=22&duration=2800&pause=900&color=FFB627&center=true&vCenter=true&width=640&lines=Generate+a+clash-free+timetable+in+a+blink;Move+a+class+with+two+clicks;Publish+to+faculty+and+students" alt="Typing animation" /></a>

<br />

![React](https://img.shields.io/badge/React_19-20232a?style=for-the-badge&logo=react&logoColor=61dafb)
![Vite](https://img.shields.io/badge/Vite-1b1303?style=for-the-badge&logo=vite&logoColor=ffb627)
![Tailwind](https://img.shields.io/badge/Tailwind_v4-0f172a?style=for-the-badge&logo=tailwindcss&logoColor=38bdf8)
![Three.js](https://img.shields.io/badge/three.js-111111?style=for-the-badge&logo=threedotjs&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-0ae448?style=for-the-badge&logo=greensock&logoColor=black)
![Supabase](https://img.shields.io/badge/Supabase-1c1c1c?style=for-the-badge&logo=supabase&logoColor=3ecf8e)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

![Tests](https://img.shields.io/badge/tests-36_passing-3fd0c9?style=flat-square)
[![CI](https://github.com/Salman-Sensei/ClassOrbit/actions/workflows/ci.yml/badge.svg)](https://github.com/Salman-Sensei/ClassOrbit/actions/workflows/ci.yml)
![Units](https://img.shields.io/badge/Fall_2026-174%2F174_units_placed-ffb627?style=flat-square)
![Clashes](https://img.shields.io/badge/clashes-0-2ea043?style=flat-square)
![JS](https://img.shields.io/badge/plain-JavaScript-f7df1e?style=flat-square&logo=javascript&logoColor=black)

**BSE Department, Bahria University Karachi** &nbsp;|&nbsp; Software Construction CEP (SEN-311)

</div>

---

## What it does

The student advisor sets up a term, clicks **Generate**, adjusts the result with clicks, and **publishes**.
Faculty and students then see only their own timetable.

<p align="center">
  <img src="docs/screenshots/landing.png" alt="ClassOrbit landing page: blocks assembling into a weekly timetable" width="92%" />
</p>

| Step | What the advisor does | Where |
| :-: | --- | --- |
| 1 | Check offerings, teachers, rooms, blocked periods | **Offerings**, **Teachers**, **Rooms** |
| 2 | Click **Generate** to get a complete draft | **Generate** |
| 3 | Click a class, then click a green slot to move it | **Edit draft** |
| 4 | Run the independent clash check | **Clash report** |
| 5 | Publish. Everyone is notified | **Publish** |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/dashboard.png" alt="Advisor dashboard" /><br /><sub><b>Dashboard</b>: the path to a published timetable</sub></td>
    <td width="50%"><img src="docs/screenshots/generate.png" alt="Generate page with result" /><br /><sub><b>Generate</b>: placed units, time taken, reasons for anything left</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/editor.png" alt="Click to move editor" /><br /><sub><b>Editor</b>: green slots are allowed, red slots explain why not</sub></td>
    <td width="50%"><img src="docs/screenshots/report.png" alt="Clash report" /><br /><sub><b>Clash report</b>: teacher load, room use, zero clashes</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/publish.png" alt="Publish and unpublish" /><br /><sub><b>Publish</b>: one click to publish, one click to unpublish</sub></td>
    <td width="50%"><img src="docs/screenshots/views.png" alt="Teacher timetable view" /><br /><sub><b>Browse views</b>: one teacher across every section. FYP is a note, not a weekly slot</sub></td>
  </tr>
</table>

## Features

- **No clashes, checked three times.** The generator, the editor and a separate audit all use the same rules, and the database refuses a clash even if the app has a bug.
- **Real department rules.** Labs take 3 consecutive periods, combined classes, parallel electives, co-taught labs, sessions without a teacher, home rooms, 40-student classroom rule.
- **Fall and Spring.** Fall runs levels 1, 3, 5, 7. Spring runs 2, 4, 6, 8. Sections A, B, C.
- **Click to move.** No drag and drop. Valid slots turn green, hover a red slot to read the reason, or use **Shift to next slot**.
- **Lock and regenerate.** Lock the classes you like, generate again, they stay.
- **Versions.** Every run is a new version. Draft, published and archived.
- **PDF and print.** Download any section, teacher, room or level as an A4 landscape PDF.
- **Three roles.** Advisor, faculty, student. Access is enforced by the database (Row Level Security).
- **Notifications.** A live list under the bell, and web push that arrives even when the app is closed.
- **Contact advisor.** Built-in form that sends through EmailJS.
- **Slate and Paper themes.** Dark like a lecture hall board, or light like the printed timetable.

## Quick start

ClassOrbit runs on Supabase only. There is no offline or demo mode.

1. Create a Supabase project and run the files in `supabase/migrations/` in order, then `supabase/seed.sql` (real BSE Fall 2026 data: 108 offerings, 44 teachers, 14 rooms, 12 Fall sections).
2. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`.
3. Sign up in the app, then make yourself the advisor in the SQL editor:
   `update profiles set role = 'coordinator' where email = 'you@example.com';`

```bash
npm install
npm run dev
```

Without the two keys the app shows a "Supabase is not connected" screen instead of starting.

> [!TIP]
> PowerShell blocking `npm`? Run once: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`, or use `npm.cmd`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app locally |
| `npm test` | Run all Vitest tests once |
| `npm run test:watch` | Run Vitest in watch mode while developing |
| `npm run build` | Create the production build |
| `npm run preview` | Serve the production build locally |
| `npm run seed:sql` | Regenerate `supabase/seed.sql` from `src/data/fall2026.js` |

## Testing and CI

### Current automated tests

ClassOrbit currently has **36 automated tests across 4 test files**, using Vitest:

| Test file | Tests | What it covers |
| --- | ---: | --- |
| `src/scheduler/__tests__/scheduler.test.js` | 26 | Scheduling rules, clashes, labs, rooms, combined classes, backtracking and manual edits |
| `src/scheduler/__tests__/quality.test.js` | 4 | Timetable quality score, gaps, long teaching runs and late finishes |
| `src/lib/__tests__/notifications.test.js` | 4 | Notification labels, relative time formatting and push-key decoding |
| `src/api/__tests__/realData.test.js` | 2 | Fall 2026 source dataset and a complete clash-free generated timetable |

Run the suite with:

```bash
npm test
```

> `realData.test.js` tests the repository's local Fall 2026 data and scheduler. It is a useful data/regression test, but it does **not** connect to Supabase and is not a database integration test.

### Continuous integration

GitHub Actions runs the current CI workflow on pushes to `main` and on pull requests. It:

1. Checks out the repository and sets up Node.js 22.
2. Installs the locked dependencies with `npm ci`.
3. Runs `npm test`.
4. Runs `npm run build` to verify that the production app compiles.

A failed test or build causes the workflow to fail. See the [CI workflow](.github/workflows/ci.yml) and [recent workflow runs](https://github.com/Salman-Sensei/ClassOrbit/actions).

### Integration testing: recommended next step

The current suite primarily tests JavaScript functions in isolation and with local timetable data. It does not yet verify the complete Supabase authentication/database boundary. Integration testing is recommended because user roles and timetable visibility depend on PostgreSQL Row Level Security (RLS), triggers and SQL functions.

The next integration-test layer should run against a local Supabase database and cover:

> [!IMPORTANT]
> A security review found that the current `profiles: update own` RLS policy checks that a user cannot change their own `role` or `teacher_id`, but it does not compare `section_id` with the user's existing section. Add that check in a **new migration** before production, then cover it with an integration test. Do not edit an already-applied migration.

- **Sign-up and profile creation:** a new Auth user gets a matching `profiles` row with the default `student` role.
- **Profile permissions:** verify that users cannot promote themselves or change their own faculty/section assignment, while coordinators can manage user-role links. In particular, check that the self-update RLS policy protects `section_id` as well as `role` and `teacher_id`.
- **Timetable privacy:** students see only published entries for their assigned section; faculty see only published entries they teach; coordinators can access drafts.
- **Privileged operations:** non-coordinators cannot save, publish or unpublish timetables.
- **Database constraints:** duplicate room, teacher or section bookings are rejected by PostgreSQL.

Supabase supports database tests with pgTAP. After adding SQL tests under `supabase/tests/`, run them locally with Docker and the Supabase CLI:

```bash
npx supabase start
npx supabase db reset
npx supabase test db
```

These database integration tests are **not part of the current 36-test count yet**. Browser-level end-to-end tests with Playwright can be added later for a complete coordinator-to-student publish workflow.

## Architecture

```mermaid
flowchart LR
    A[Browser: React app] -->|generates in JavaScript| S[Scheduler<br/>src/scheduler]
    A -->|reads and saves| B[(Supabase<br/>Postgres + Auth + RLS)]
    B --> F[SQL functions<br/>save_timetable<br/>publish_timetable<br/>unpublish_timetable]
    A -->|Contact advisor| E[EmailJS]
    B -->|new notification| P[Edge Function<br/>send-push]
    P -->|web push| A
    V[Vercel] -->|hosts the static app| A
```

There is **no custom server**. The browser talks to Supabase directly; one small Edge Function sends push notifications. The scheduler is plain JavaScript and runs in the browser. Atomic logic (saving and publishing a timetable) lives in SQL functions inside the database.

## Authentication and access control

ClassOrbit uses **Supabase Auth** for account registration, login and session management. The application does not store user passwords in its own `profiles` table.

### Sign-up flow

1. The user submits their name, email and password through `src/pages/Login.jsx`.
2. `src/api/supabaseApi.js` sends the registration request to `supabase.auth.signUp()`.
3. A database trigger (`on_auth_user_created`) runs `public.handle_new_user()` after the Auth user is created.
4. The trigger creates a matching row in `public.profiles`, using the Auth user's UUID and submitted name. New profiles default to the `student` role.
5. A coordinator assigns faculty/student links from the **People** page. Coordinator access is granted manually by an administrator through the database; users cannot choose that role during sign-up.

### Login and session flow

1. `Login.jsx` calls `signIn()` from `AuthContext`.
2. `supabaseApi.js` calls `supabase.auth.signInWithPassword()`.
3. Supabase Auth validates the credentials and returns a session.
4. `AuthContext.jsx` restores the session on app startup and listens for authentication changes.
5. `supabaseApi.js` fetches the matching `profiles` row using the authenticated user's UUID. The profile supplies the application role and faculty/student association.
6. `src/App.jsx` uses the session and role to show the appropriate routes.

### Authorization and database security

The application has three roles:

| Role | Access |
| --- | --- |
| `coordinator` | Manages setup data, generates and edits drafts, and publishes timetables |
| `faculty` | Reads published timetable entries assigned to their teacher record |
| `student` | Reads published timetable entries for their assigned section |

React route guards improve the user experience, but they are not the security boundary. PostgreSQL **Row Level Security (RLS)** in `supabase/migrations/20261201000002_rls.sql` checks database access independently. SQL functions such as `save_timetable()` and `publish_timetable()` also check that the caller is a coordinator before performing privileged operations.

### Credentials, tokens and environment variables

- Passwords are submitted to Supabase Auth; ClassOrbit does not store plaintext passwords in its application tables.
- The Supabase JavaScript client manages the login session, including access-token refresh. ClassOrbit does not manually create JWTs or refresh tokens.
- The browser uses `VITE_SUPABASE_PUBLISHABLE_KEY`. Vite variables are included in the client bundle, so this key must be treated as public.
- Never put a Supabase service-role/secret key in a `VITE_*` variable or commit it to Git.
- The push Edge Function uses server-side Supabase/VAPID secrets configured with Supabase secrets. Its private VAPID key must never be exposed to the browser.

For the implementation, see `src/context/AuthContext.jsx`, `src/api/supabaseApi.js`, `src/config/env.js`, `src/App.jsx`, and the `profiles`/RLS SQL migrations.

## Connect the real database (Supabase)

1. Create a Supabase project. In **SQL Editor** run these files in this order:
   `supabase/migrations/20261201000001_schema.sql`, `..._rls.sql`, `..._functions.sql`, `..._unpublish.sql`, `..._notifications.sql`, then `supabase/seed.sql`.
2. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`
   (Project Settings, API). Restart `npm run dev`.
3. For local development only, you can turn off **Authentication, Providers, Email, Confirm email**
   so new accounts can sign in straight away. Configure confirmation and redirect URLs for production.
4. Create your account on the Sign in page, then make yourself the coordinator (SQL Editor):
   ```sql
   update profiles set role = 'coordinator' where email = 'you@example.com';
   ```
5. Faculty: open **People**, set role to faculty and link the account to a teacher. Students: link to a section.
6. Optional email: create an EmailJS service and template (variables `from_name`, `reply_to`, `subject`, `message`, `role`)
   and fill the three `VITE_EMAILJS_*` values.

> [!WARNING]
> `.env` is ignored by Git. Never commit it. `VITE_*` values are visible in the browser, so use only the Supabase **publishable** key, never a service-role key.

`supabase/seed.sql` is generated. To change data, edit `src/data/fall2026.js` and run `npm run seed:sql`.

## Notifications and push

The database creates notifications itself (triggers and functions in `..._notifications.sql`), in the same transaction as the change.

| Event | Who is told |
| --- | --- |
| Timetable generated, updated, published, withdrawn, deleted | Everyone |
| Active semester changed | Everyone |
| Class (offering) added, changed, removed | Its students, its teachers, coordinators |
| Teacher availability | That teacher, coordinators |
| Blocked periods | Faculty, coordinators |
| Home room changed | Students of the section |
| Semester, teacher, room, course or section added, changed, deleted | Coordinators |
| New sign-up, "Contact advisor" email sent | Coordinators |
| Role, teacher or section link changed | That person |

The person who makes a change is not notified about it, except for timetable events. "Timetable updated" is sent at most
once per 30 minutes per version, because the editor saves after every move.

The in-app list only needs the migration. **Push** also needs these steps, once per Supabase project:

1. Make a key pair: `npx web-push generate-vapid-keys`. Put both keys in `supabase/functions/.env`
   (see `.env.example` next to it) and the public one in `.env` as `VITE_VAPID_PUBLIC_KEY`.
2. Upload the keys and the function:
   ```bash
   npx supabase login
   npx supabase secrets set --env-file supabase/functions/.env --remote=<project ref>
   npx supabase functions deploy send-push --remote=<project ref>
   ```
3. Tell the database where the function is (the migration contains the address of our own project):
   ```sql
   update app_settings set value = 'https://<project ref>.supabase.co/functions/v1/send-push' where key = 'send_push_url';
   ```

Push needs HTTPS (or localhost). On iPhone and iPad it only works after **Add to Home Screen**.

## Deploy the front end on Vercel

1. Push to GitHub and import the repo in Vercel (framework: **Vite**).
2. Add the `VITE_*` values from `.env` under **Settings, Environment Variables**.
3. `vercel.json` already makes page refreshes work.
4. In Supabase, **Authentication, URL Configuration**, add your Vercel address as the Site URL.

## Project structure

<details>
<summary><b>Click to open the folder guide</b></summary>

| Folder | What is inside |
| --- | --- |
| `src/main.jsx`, `src/App.jsx` | App start, routes and frontend route guards |
| `src/context/AuthContext.jsx` | Shared Supabase session, profile and role state |
| `src/api/supabaseApi.js` | Supabase Auth and database API calls |
| `src/pages/` | Landing, login, and the advisor, faculty and student pages |
| `src/components/` | Timetable grid, app shell, logo, landing 3D scene |
| `src/scheduler/` | The brain. Plain JavaScript, no React, no Supabase. Has its own tests |
| `src/api/` | The Supabase client (the only file that talks to the database) |
| `src/config/`, `context/`, `data/`, `hooks/`, `lib/`, `styles/` | Settings, shared state, source timetable data, helpers, global styles |
| `supabase/` | Migrations (schema, RLS policies, SQL functions, notifications), the push Edge Function and generated seed |
| `tools/` | Seed SQL generator |
| `docs/` | Viva guide, project prompt, reference PDFs, screenshots |



</details>

## How the scheduler works

1. Turn offerings into **units**: a lecture block, a lab block, a combined class.
2. Keep **locked** units where they are.
3. Order the rest, hardest first: electives, combined classes, labs, then lectures.
4. For each unit, try every day and period, reject slots that break a rule, and pick the one with the lowest penalty.
5. If nothing fits, **backtrack** a little: move one earlier unit and retry.
6. Still stuck: report the unit as unplaced, with the reason.

It is a greedy search with bounded backtracking, not an optimal solver. On the real Fall 2026 data it places **174 of 174 units in well under a second with zero clashes**.

## Honest limits

- Sizes use the advisor's numbers: about 35 students per section (max 40 per class), classrooms 45 seats, labs 50 seats. Combined classes like Math for Pre Medical only include the Pre-Medical subset (40 or fewer). No regular classes are scheduled in halls.
- Only **Fall 2026** is transcribed from the PDF. Spring 2027 exists as an empty semester. Add its offerings in **Offerings**.
- Some teacher names in the PDF were spelled inconsistently and were merged by judgement (see the top of `src/data/fall2026.js`).
- The SQL was verified on a local Postgres engine (PGlite). Run the SQL files once against your live Supabase project before deployment.

## Team

Software Construction CEP (SEN-311), BSE, Bahria University Karachi. Instructor: Engr. Nauman.

<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:3fd0c9,100:ffb627&height=110&section=footer" alt="" />

</div>
