# Viva guide: explain the project in five minutes

## The one-paragraph answer
The advisor enters what is taught (offerings), who teaches it, and which rooms exist. A scheduler written in plain JavaScript
places every class in a day and period so that no teacher, room or section is used twice. The result is saved as a draft in
Supabase. The advisor can move classes with two clicks, then publishes. Faculty and students can only read the published version
and only their own classes (Row Level Security).

## The data model (supabase/migrations/..._schema.sql)
- `offerings`: "course X, taught by teachers T, to sections S, N periods a week". Everything the generator needs.
  - several sections on one offering = **combined class**; teachers empty = **session without a teacher**; two teachers = **co-taught lab**.
  - `elective_block_id`: offerings in the same block run **at the same time** (parallel electives).
  - `block_sizes` such as {2,1}: how the weekly periods are cut into blocks. Labs are one block of 3.
- `timetable_drafts`: a version (draft, published, archived). `timetable_entries`: one row **per occupied period**.
- `entry_teachers`, `section_slots`: who is busy when.

## How clashes are impossible (the strongest viva point)
1. The generator and the editor both call one function, `checkUnitAt()` (`src/scheduler/constraints.js`).
2. `findClashes()` (`src/scheduler/audit.js`) checks the result again independently (Clash report page).
3. The database enforces it: UNIQUE constraints on (timetable, room, day, period), (timetable, teacher, day, period),
   (timetable, section, day, period). Even a bug in the app cannot store a clash.

## The algorithm in plain words (`src/scheduler/generate.js`)
1. Turn offerings into **units** (one thing that moves together: a lecture block, a lab block, a combined class).
2. Keep locked units where they are.
3. Order the rest: hardest first (electives, combined, labs, then lectures; busy teachers first).
4. For each unit try every day and period, reject slots that break a rule, pick the one with the lowest **penalty**
   (few gaps for sections and teachers, a course spread over different days, a balanced week, home room if set).
5. If nothing fits, **backtrack** a little: move one earlier unit away and retry (bounded).
6. Still nothing: report it as unplaced with the most common reasons (`explain.js`).

It is a greedy search with bounded backtracking, not an optimal solver. Say that honestly; it finds a complete clash-free
timetable for the real department data in about 0.1 seconds.

## SQL / backend code to know
- `save_timetable(...)`: saves a whole timetable in one transaction (all or nothing).
- `publish_timetable(id)`: checks every offering has all its periods, archives the old version.
- `unpublish_timetable(id)`: coordinator only; a published version goes back to a draft, users stop seeing it.
- Notifications (`..._notifications.sql`): triggers create them in the same transaction as the change; timetable events go to everyone.
  New rows wake the Edge Function `send-push` through `pg_net`, which sends the web push.
- `save_offering(...)`, `set_active_semester(...)`: also atomic.
- RLS policies (`..._rls.sql`): coordinator can do everything; faculty see published entries of their teacher; students see their section.
- No custom server: the browser talks to Supabase directly; `src/api/supabaseApi.js` is the only file that does.

## What if the Supabase keys are missing?
`src/main.jsx` checks the two keys first. Without them it loads `SetupRequired.jsx` (a short how-to) and never starts the app, so there is one backend only.

## Likely questions
- *Why not drag and drop?* Click-to-move shows valid slots and the reason for invalid ones, and works on touch screens.
- *Why one row per period?* It lets plain UNIQUE constraints express "not twice at the same time".
- *Can it fail to find a timetable?* Yes if the input is impossible (too few lab rooms, a teacher with too few free periods). It then lists what it could not place and why.
- *Fall and Spring?* A semester has a kind. Fall uses levels 1, 3, 5, 7 and Spring 2, 4, 6, 8; only those sections take part.
