# Prompt: Automatic Timetable Generator (Bahria University Karachi, BSE Department)

You are a senior full-stack engineer and UI/UX designer. Build a complete, polished web application called **"Automatic Timetable Generator"** for the Department of Software Engineering, Bahria University Karachi Campus. The app is a Software Construction (SEN-311) course project built by a team of four students, so the code must be easy for the whole team to read, explain and defend in a viva.

## 1. Project philosophy (read first)

- **The UI is the main focus.** It should look premium, modern and memorable.
- **The backend must be very, very simple.** There is no custom server. Supabase provides the database, authentication, realtime updates and Row Level Security.
- **The scheduling logic must be clear to every team member.** Prefer plain loops, small named functions and heavy explanatory comments over clever abstractions. No Redux, no complex state libraries, no metaprogramming. Every scheduler function gets a short comment saying what it does and why.
- Do not label the system "AI" unless a real AI/optimization algorithm is implemented. It is a constraint-based scheduler (greedy placement with backtracking).

## 2. Tech stack

**Use JavaScript with JSX, not TypeScript. Use .jsx file extensions and plain JavaScript throughout the project. Do not use TypeScript, tsconfig.json, or .tsx files.** (The team knows React but not TypeScript.) Describe data shapes with JSDoc comments instead of types.

- React + Vite (JSX), React Router
- Tailwind CSS and shadcn/ui (configured for JavaScript/JSX)
- GSAP for page transitions and micro-animations
- React Bits for selected animated components (headings, buttons, cards, backgrounds), JS + Tailwind variants
- React Three Fiber and drei for ONE subtle, lazy-loaded 3D background on the landing/login page only. It must never appear behind the timetable grid.
- Supabase: PostgreSQL, Auth, Realtime, Row Level Security
- **No Supabase Edge Functions and no other backend.** The scheduler is a pure JavaScript module that runs in the browser (optionally inside a Web Worker) and saves its result to Supabase. Only coordinators can run it.
- pdfmake for PDF download
- EmailJS (@emailjs/browser) for a "Contact Advisor" form for students and faculty
- Vitest for unit tests; GitHub Actions to run them
- Git/GitHub, Vercel for deployment
- Do NOT use Docker, Flask, SQLite, Flask-SocketIO, or browser localStorage as the primary database.
- Do not add unnecessary dependencies.

## 3. Real-world context (taken from the department's current timetables)

The attached PDF contains the department's real timetables (exported from aSc Timetables) for BSE 1A to 8C. Use it as the source of truth for seed data and for understanding the rules. Facts about it:

- **Terms:** Fall has levels 1, 3, 5, 7. Spring has levels 2, 4, 6, 8. Each level has sections A, B, C. The coordinator first chooses the academic term and semester type (Fall or Spring). **Never schedule all eight levels together.** One term schedules exactly four levels (12 sections).
- **Week:** Monday to Friday, 9 one-hour periods per day: 1 = 8:30-9:30 up to 9 = 16:30-17:30.
- **Breaks:** the current timetables have no fixed break period (classes run straight through 12:30-13:30). Support optional, configurable blocked periods per day (e.g. a Friday prayer break), **default none**.
- **Classrooms (9):** E-201, E-202, E-203, E-204, E-207, E-208, E-209, E-210, E-222. These are shared by all sections of the term. Sections tend to use a "home" classroom (e.g. 1A mostly E-208, 1B E-209, 1C E-210), so treat a home room as a soft preference, not a rule.
- **Lab rooms:** Software Application Lab, Software Design Lab, Web & Multimedia Lab, DLD Lab, Applied Physics Lab (level 1 only). Labs must only be placed in lab rooms.
- **Labs:** in the current timetables, every lab is **exactly 3 consecutive periods** (so make lab length configurable, default 3). A lab is always its own course (e.g. "Applied Physics Lab"), usually with a different teacher than its theory course.
- **Co-taught labs:** many labs have two instructors (e.g. "Engr Noor / Engr Ramsha"). Both must be free at that time. A session therefore has one or more teachers.
- **Theory sessions:** weekly periods vary by course (about 1 to 6). They are split into blocks of 1, 2 or 3 consecutive periods (e.g. Computer Programming = a 2-period block + a 1-period block). A block is never split across non-consecutive periods.
- **Section-specific teachers:** the same course has different teachers in different sections (e.g. Probability & Statistics in 3A, 3B, 3C). Teachers are shared across sections AND across levels, so clash checking is global for the term.
- **Combined classes:** one session can serve several sections at once (e.g. "Math for Pre Medical" runs for 1A+1B+1C together in E-204, same teacher, same time). Model sessions as attachable to one or more sections.
- **Elective groups:** some courses are split into groups that run in parallel in the same periods, in different rooms with different teachers. Level 5 has Group 1 and Group 2 (Introduction to Media / Accounting & Finance). Level 7 has Groups 1-4 across 7A, 7B, 7C (DevOps, Quantum C, DE&S, MLops). Rules: all groups of one elective block run in the same periods; each group needs its own room and teacher; the block counts as ONE commitment for each section's own clash check; the database constraints must not forbid these legitimate parallel sessions.
- **Sessions without a teacher:** FYP and Project I (level 7) and Final Year Project Lab (level 8) show the section name instead of a teacher. A teacher is optional on a session.
- **Names are inconsistent in the PDF** (e.g. Dr Raazzi / Dr M Raazi / DR. SYED M KHALIQ-UR-RAHMAN RAAZI). The seed script must normalise each real person into a single teacher record.
- Room capacities, teacher availability and course credit hours are NOT in the PDF. Seed them as clearly labelled editable demo values. Do not present them as real data.

## 4. User roles

1. **Coordinator/Admin (the student advisor)**
   - Secure login with Supabase Auth.
   - Create/manage academic terms (Fall 2026, Spring 2027...) and select the active semester type.
   - Manage teachers, courses (theory and lab), levels, sections, classrooms, lab rooms, periods, optional blocked periods and teacher availability.
   - Create "offerings": which course runs for which section(s), taught by which teacher(s), how many periods per week, in what block sizes, in which room type. Also create combined classes and elective groups.
   - Generate a draft timetable automatically. View the clash report and the Unallocated Sessions report with the reason for each.
   - Edit the draft with **click-to-move** (see section 7). Validate every edit before saving.
   - Lock sessions so regeneration will not move them.
   - Publish only when the draft is complete and clash-free. Previous published versions are preserved.
   - View timetables by teacher, section, room and level. Download/print as PDF.
2. **Faculty:** secure login; view only their own weekly timetable (course, section, room, day, time, lab details); realtime notification when a timetable is published or revised.
3. **Student:** secure login; view only their own section's timetable; realtime notification when it changes; a "Contact Advisor" form (EmailJS) to message the coordinator.

## 5. Timetable rules

**Hard constraints (never violated):**
- A teacher cannot be in two places in the same period (this includes co-teachers and teachers shared across levels).
- A section cannot have two classes in the same period (elective groups of one block count once).
- A room or lab cannot host two classes in the same period.
- Labs are placed in consecutive periods (default 3) and only in lab rooms; theory blocks are consecutive periods in a classroom.
- A block must fit inside a single day and must not overlap a blocked period.
- Teacher availability and room capacity must be respected.
- Elective groups and combined classes follow the rules in section 3.

**Soft goals (in priority order):**
1. Schedule every required session.
2. Avoid gaps for sections and teachers.
3. Balance the daily workload across Monday to Friday.
4. Avoid the same course twice on one day when possible.
5. Prefer the section's home room.
6. Respect coordinator preferences and locked sessions.

## 6. Scheduling engine

Write it as a pure JS module (no React, no Supabase) in its own folder, split into small files: `buildSessions`, `constraints` (one `canPlace` function that checks every hard rule), `placement`, `scoring`, `generate`, `explain` (reasons for unallocated sessions).

1. Expand offerings into sessions (blocks).
2. Place fixed/locked sessions first, then elective-group blocks and combined classes, then labs, then theory blocks. Within each step, place the hardest first (fewest valid options, least-available teachers, largest sections).
3. For each session, search (day, start period, room) using `canPlace`; prefer the best-scoring valid spot using the soft goals.
4. If nothing fits, backtrack a limited, bounded number of steps (try moving a recently placed session), then give up.
5. Anything still unplaced goes to the Unallocated report with a plain-language reason (e.g. "Dr X has no free 3-period window on any day").
6. The same `canPlace` function powers the manual-edit validation, so the generator and the editor can never disagree.

The scheduler must be fast enough for 12 sections and about 150 sessions without freezing the UI.

## 7. Draft editor: click-to-move (no drag-and-drop)

- Click a session to select it. All valid target slots highlight (green); slots that would clash are marked red with the reason on hover.
- Click a highlighted slot to move it; the move is validated before saving. Multi-period blocks move as one unit.
- Blue = locked session. Red = clash. Unallocated sessions sit in a side panel; select one, then click a valid slot to place it.
- Also offer "shift to the next available slot/day" for a session.

## 8. Database and security (Supabase)

Provide SQL migrations, RLS policies and seed data. Required tables: profiles, semesters (terms with Fall/Spring type), levels, sections, rooms (type: classroom/lab, capacity), teachers, courses (kind: theory/lab), teacher_course_assignments / offerings (with co-teachers, block pattern, room type), offering_sections (combined classes), elective groups, time_slots, timetable_drafts, timetable_entries, published_timetables, notifications, audit_logs.

- Store timetable entries **one row per occupied period** (a 3-period lab = 3 rows) and give the tables the unique constraints needed so the database itself rejects teacher, room and section clashes (use a per-teacher helper table so co-teachers are covered, and a design that still allows parallel elective groups). This is a second safety layer behind the scheduler.
- Row Level Security: coordinators manage all academic data and are the only ones who can generate, edit and publish; faculty read only their own timetable; students read only their own section's timetable.
- Published timetable entries are immutable (enforce with RLS plus a trigger). Publishing is one atomic database function that archives the previous published version.
- Realtime: when a timetable is published, create notifications and push them to affected faculty and students through Supabase Realtime.
- A trigger creates a `profiles` row on signup (default role: student). Coordinator role is assigned manually in the database.

## 9. UI requirements

- Dark theme by default with a light-theme toggle; clean sidebar navigation; fully responsive (desktop, tablet, mobile).
- Dashboard with useful stats: active term, sections, teachers, rooms, generated sessions, clashes, unallocated sessions.
- Weekly timetable grid: Monday-Friday by 9 periods, color-coded by course, with multi-period blocks drawn as single cells, room and teacher(s) visible, and elective groups shown clearly. **Readability and performance of the grid come first.**
- GSAP for page transitions, card entrances, grid cell reveal, publish success and toast notifications. React Bits tastefully for animated headings, buttons, cards and lists. R3F only on the landing/login background, lazy-loaded, with a static fallback on mobile or reduced-motion.
- Accessible forms, keyboard navigation, loading states, empty states and friendly error states. Handle every Supabase error gracefully.

## 10. Pages

Landing, Login/Register, Coordinator Dashboard, Academic Setup (terms), Teachers, Courses, Sections, Rooms/Labs, Teacher Availability, Offerings (course assignments, combined classes, elective groups), Timetable Generator, Draft Editor, Clash & Unallocated Report, Publish Workflow, Timetable History, Views by Teacher/Section/Room/Level, Faculty Timetable, Student Timetable, Contact Advisor, Notifications, Profile/Settings.

## 11. Deliverables

1. Project folder structure (UI, business logic, data access and scheduler clearly separated).
2. Supabase SQL migrations and RLS policies.
3. JSDoc typedefs for all data shapes.
4. Reusable UI components.
5. Pages and routing.
6. Supabase client setup and auth flow with role-based route guards.
7. The scheduling engine as described in section 6.
8. Realtime notifications.
9. PDF export (pdfmake).
10. Seed data built from the attached PDF: a complete **Fall 2026** term (BSE 1A-1C, 3A-3C, 5A-5C, 7A-7C with the real courses, normalised teachers, classrooms, lab rooms, combined classes and elective groups) and, optionally, a **Spring 2027** term (levels 2, 4, 6, 8) to demonstrate switching terms. Do NOT copy the PDF's existing placements into the generated timetable; the generator must produce its own.
11. Vitest unit tests for: clash detection (teacher, room, section, co-teachers), lab consecutive-period logic, combined classes, elective groups, and manual-edit validation. Add a GitHub Actions workflow that runs them.
12. README: setup, environment variables (Supabase and EmailJS keys), Supabase configuration, how to run the seed, and Vercel deployment.

## 12. Quality rules

- Clean, modular, readable JavaScript. Small files, descriptive names, comments that explain the "why".
- Separate UI, business logic, database access and scheduling logic.
- No fake data in the app itself other than the clearly labelled seed.
- Keep dependencies minimal.

## 13. How to work

Before writing code, show me the project architecture, folder structure and implementation order, then build in these phases:

1. Architecture and project setup
2. Database schema, RLS and seed
3. Auth and roles
4. Academic data management (CRUD pages)
5. Scheduling engine and its tests
6. Timetable grid and draft editor (click-to-move)
7. Publishing and realtime notifications
8. PDF export and Contact Advisor
9. UI polish and animations
10. Deployment

Pause after phases 2, 5 and 7 so the team can review and understand the work before continuing.
