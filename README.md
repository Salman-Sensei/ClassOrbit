# ClassOrbit: Automatic Timetable Generator

BSE department, Bahria University Karachi. Software Construction CEP (SEN-311).

The student advisor sets up a term, clicks **Generate**, adjusts the result with clicks, and **publishes**.
Faculty and students then see only their own timetable. Plain JavaScript and JSX (no TypeScript),
React + Vite + Tailwind, Supabase for the backend (no custom server), three.js for the landing scene.

## Run it in 2 minutes (demo mode, no Supabase needed)

```bash
npm install
npm run dev
```

Open the address Vite prints, press **Open the app**, and choose a role. With no Supabase keys in `.env`
the app runs in **demo mode**: the real BSE Fall 2026 data (111 offerings, 44 teachers, 14 rooms,
12 active Fall sections, taken from the department PDF) lives in your browser. The demo also includes
12 empty Spring sections. Settings has "Reset demo data".

Windows PowerShell blocking `npm`? Run once: `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`, or use `npm.cmd`.

Other commands: `npm test` (28 tests), `npm run build`, `npm run preview`.

## Connect the real database (Supabase)

1. Create a Supabase project. In **SQL Editor** run these files in this order:
   `supabase/migrations/20261201000001_schema.sql`, `..._rls.sql`, `..._functions.sql`, then `supabase/seed.sql`.
2. Copy `.env.example` to `.env` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`
   (Project Settings, API). Restart `npm run dev`. `.env` is ignored by Git; never commit it.
   `VITE_*` values are included in the browser app, so use only the Supabase publishable key here,
   never a service-role key.
3. For local development only, you can turn off **Authentication, Providers, Email, Confirm email**
   so new accounts can sign in straight away. Configure appropriate confirmation and redirect URLs
   for production.
4. Create your account on the Sign in page, then make yourself the coordinator (SQL Editor):
   ```sql
   update profiles set role = 'coordinator' where email = 'you@example.com';
   ```
5. Faculty: open **People** and set role to faculty and link the account to a teacher. Students: link to a section.
6. Optional email: create an EmailJS service and template (variables `from_name`, `reply_to`, `subject`, `message`, `role`)
   and fill the three `VITE_EMAILJS_*` values.

`supabase/seed.sql` is generated. To change data, edit `src/data/fall2026.js` and run `npm run seed:sql`.

## How the project is organised

- `src/main.jsx` starts the React app; `src/App.jsx` defines routes and access control.
- `src/pages/` contains the landing and login screens plus the timetable app pages.
- `src/components/` contains reusable interface pieces, including the timetable grid and landing scene.
- `src/api/` provides the demo and Supabase data backends. Its `__tests__/` folder tests real-data mapping.
- `src/scheduler/` contains the timetable generation logic (plain JavaScript, separate from React and Supabase).
  Its `__tests__/` folder contains scheduler tests.
- `src/config/`, `src/context/`, `src/data/`, `src/hooks/`, `src/lib/`, and `src/styles/` hold environment
  configuration, shared app state, source timetable data, reusable hooks, helpers, and global styles.
- `supabase/` contains database migrations and the generated `seed.sql`.
- `tools/` contains the seed SQL generator. `docs/` contains the viva guide, project prompt, and reference PDFs.
- `readforsalmanlab10.md` is a plain-language project tree and Git/GitHub guide.

## Honest limits (read before presenting)

- Sizes use the advisor's numbers: ~35 students per section (max 40 per class rule), classrooms 45 seats, labs 50 seats. Combined classes like Math for Pre Medical only include the Pre-Medical subset (≤ 40 students), and no regular classes are scheduled in auditoriums/halls.
- Only **Fall 2026** is transcribed from the PDF. Spring 2027 exists as an empty semester; add its offerings in Offerings.
- Some teacher names in the PDF were spelled inconsistently and were merged by judgement (see the top of `src/data/fall2026.js`).
- The SQL layer was verified against a real Postgres engine (PGlite) in development; run the 4 SQL files once against your live Supabase project before deployment.

## Deploy the front end on Vercel

Push to GitHub, import the repo in Vercel (framework: Vite). Add the `VITE_*` values from `.env` under Settings, Environment Variables. `vercel.json` already makes page refreshes work. In Supabase, Authentication, URL Configuration, add your Vercel address as the Site URL.
