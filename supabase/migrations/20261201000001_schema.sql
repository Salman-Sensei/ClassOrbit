-- =====================================================================
-- Automatic Timetable Generator - schema
-- Run order: 1) this file  2) ..._rls.sql  3) ..._functions.sql  4) ../seed.sql
--
-- Reading guide (for the team):
--   * "semesters"  = an academic term such as Fall 2026 (kind = fall | spring)
--   * "offerings"  = "in this term, course X is taught to section(s) Y by teacher(s) Z"
--   * "timetable_drafts" = one generated timetable (a version). status: draft -> published -> archived
--   * "timetable_entries" = ONE ROW PER OCCUPIED PERIOD (a 3-period lab = 3 rows)
--   * clash protection lives in UNIQUE constraints (second safety net behind the scheduler)
-- =====================================================================

-- ---------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------
create table public.teachers (
  id         bigint generated always as identity primary key,
  name       text not null unique,
  email      text,
  -- links a teacher record to a login (faculty role). Optional.
  user_id    uuid unique references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Academic structure
-- ---------------------------------------------------------------------
create table public.semesters (
  id         bigint generated always as identity primary key,
  name       text not null unique,                       -- 'Fall 2026'
  kind       text not null check (kind in ('fall', 'spring')),
  year       int  not null,
  is_active  boolean not null default false,
  created_at timestamptz not null default now()
);
-- Only one semester can be active at a time.
create unique index one_active_semester on public.semesters (is_active) where is_active;

create table public.levels (
  id   smallint primary key check (id between 1 and 8),  -- BSE level number
  name text not null,
  -- Fall teaches levels 1,3,5,7 and Spring teaches 2,4,6,8
  kind text generated always as (case when id % 2 = 1 then 'fall' else 'spring' end) stored
);

create table public.rooms (
  id         bigint generated always as identity primary key,
  name       text not null unique,                        -- 'E-208', 'Software Design Lab'
  kind       text not null check (kind in ('classroom', 'lab')),
  capacity   int  not null check (capacity > 0),
  note       text
);

create table public.sections (
  id           bigint generated always as identity primary key,
  level_id     smallint not null references public.levels (id),
  name         text not null,                             -- 'A', 'B', 'C'
  strength     int not null default 50 check (strength > 0),
  home_room_id bigint references public.rooms (id) on delete set null,
  unique (level_id, name)
);

create table public.courses (
  id    bigint generated always as identity primary key,
  code  text,
  title text not null,
  kind  text not null default 'theory' check (kind in ('theory', 'lab')),
  unique (title, kind)
);

-- Period definitions (1..9). Fixed for this university, but editable.
create table public.time_slots (
  period    smallint primary key check (period between 1 and 9),
  label     text not null,                                -- '8:30 - 9:30'
  starts_at time not null,
  ends_at   time not null
);

-- Optional blocked periods for one semester (e.g. Friday prayer break). Default: none.
create table public.blocked_slots (
  semester_id bigint not null references public.semesters (id) on delete cascade,
  day         smallint not null check (day between 1 and 5),   -- 1 = Monday
  period      smallint not null references public.time_slots (period),
  reason      text,
  primary key (semester_id, day, period)
);

-- A row means "this teacher IS available then".
-- A teacher with NO rows at all is treated as available every period.
create table public.teacher_availability (
  teacher_id bigint not null references public.teachers (id) on delete cascade,
  day        smallint not null check (day between 1 and 5),
  period     smallint not null references public.time_slots (period),
  primary key (teacher_id, day, period)
);

-- ---------------------------------------------------------------------
-- What must be scheduled
-- ---------------------------------------------------------------------
-- An elective block groups parallel elective groups (e.g. 'Level 7 electives').
-- All offerings in one block run in the same periods, in different rooms.
create table public.elective_blocks (
  id          bigint generated always as identity primary key,
  semester_id bigint not null references public.semesters (id) on delete cascade,
  name        text not null,
  unique (semester_id, name)
);

create table public.offerings (
  id                bigint generated always as identity primary key,
  semester_id       bigint not null references public.semesters (id) on delete cascade,
  course_id         bigint not null references public.courses (id),
  periods_per_week  int  not null check (periods_per_week between 1 and 9),
  -- Optional explicit block sizes, e.g. {3,3}. The app checks they add up to periods_per_week.
  block_sizes       int[],
  room_kind         text not null default 'classroom' check (room_kind in ('classroom', 'lab')),
  fixed_room_id     bigint references public.rooms (id),          -- e.g. 'Applied Physics Lab'
  elective_block_id bigint references public.elective_blocks (id) on delete set null,
  group_label       text,                                         -- 'Group 1'
  expected_size     int check (expected_size > 0),                -- overrides section strength for room capacity
  note              text
);

-- Which sections attend an offering. Several rows = a combined class.
create table public.offering_sections (
  offering_id bigint not null references public.offerings (id) on delete cascade,
  section_id  bigint not null references public.sections (id),
  primary key (offering_id, section_id)
);

-- Which teachers teach it. Several rows = co-taught lab. Zero rows = no teacher (FYP, Project).
create table public.offering_teachers (
  offering_id bigint not null references public.offerings (id) on delete cascade,
  teacher_id  bigint not null references public.teachers (id),
  primary key (offering_id, teacher_id)
);

-- ---------------------------------------------------------------------
-- Users
-- ---------------------------------------------------------------------
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  full_name  text,
  email      text,
  role       text not null default 'student' check (role in ('coordinator', 'faculty', 'student')),
  teacher_id bigint references public.teachers (id) on delete set null,   -- faculty only
  section_id bigint references public.sections (id) on delete set null,   -- student only
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Timetables
-- ---------------------------------------------------------------------
-- Every generated timetable is one row here. Status: draft -> published -> archived.
create table public.timetable_drafts (
  id           bigint generated always as identity primary key,
  semester_id  bigint not null references public.semesters (id) on delete cascade,
  version      int not null,
  status       text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  -- sessions the scheduler could not place, with reasons (the "Unallocated Sessions" report)
  unplaced     jsonb not null default '[]'::jsonb,
  note         text,
  created_by   uuid references auth.users (id) on delete set null,
  created_at   timestamptz not null default now(),
  published_at timestamptz,
  unique (semester_id, version)
);

-- One row per occupied period of one session.
create table public.timetable_entries (
  id           bigint generated always as identity primary key,
  timetable_id bigint not null references public.timetable_drafts (id) on delete cascade,
  session_key  text not null,       -- the scheduler's session id, e.g. '12#0'
  unit_key     text not null,       -- same value for parallel elective groups
  offering_id  bigint not null references public.offerings (id),
  day          smallint not null check (day between 1 and 5),
  period       smallint not null references public.time_slots (period),
  room_id      bigint not null references public.rooms (id),
  block_start  smallint not null,   -- first period of the block (to draw multi-period cells)
  block_length smallint not null,
  is_locked    boolean not null default false,
  unique (timetable_id, session_key, period),
  -- SAFETY NET 1: a room can only host one class per period
  unique (timetable_id, room_id, day, period)
);
create index timetable_entries_lookup on public.timetable_entries (timetable_id, day, period);

-- SAFETY NET 2: a teacher can only be in one place per period.
-- (Separate table so co-taught labs, with two teachers, are covered.)
create table public.entry_teachers (
  entry_id     bigint not null references public.timetable_entries (id) on delete cascade,
  timetable_id bigint not null references public.timetable_drafts (id) on delete cascade,
  teacher_id   bigint not null references public.teachers (id),
  day          smallint not null,
  period       smallint not null,
  primary key (entry_id, teacher_id),
  unique (timetable_id, teacher_id, day, period)
);

-- SAFETY NET 3: a section can only attend one thing per period.
-- One row per (unit, section, day, period) - NOT per entry - so parallel elective groups
-- (different rooms and teachers, same section, same period) share one row and do not clash.
create table public.section_slots (
  timetable_id bigint not null references public.timetable_drafts (id) on delete cascade,
  section_id   bigint not null references public.sections (id),
  day          smallint not null,
  period       smallint not null,
  unit_key     text not null,
  primary key (timetable_id, section_id, day, period)
);
create index section_slots_unit on public.section_slots (timetable_id, unit_key);

-- Log of publications (drives the "Timetable history" page).
create table public.published_timetables (
  id           bigint generated always as identity primary key,
  timetable_id bigint not null references public.timetable_drafts (id) on delete cascade,
  semester_id  bigint not null references public.semesters (id) on delete cascade,
  version      int not null,
  published_by uuid references auth.users (id) on delete set null,
  published_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Notifications and audit
-- ---------------------------------------------------------------------
create table public.notifications (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references auth.users (id) on delete cascade,
  title        text not null,
  body         text,
  timetable_id bigint references public.timetable_drafts (id) on delete cascade,
  is_read      boolean not null default false,
  created_at   timestamptz not null default now()
);
create index notifications_user on public.notifications (user_id, is_read, created_at desc);

create table public.audit_logs (
  id         bigint generated always as identity primary key,
  user_id    uuid references auth.users (id) on delete set null,
  action     text not null,                 -- 'generate', 'edit', 'publish', ...
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Convenience view: one row per occupied period, with names filled in.
-- security_invoker = true means Row Level Security of the caller still applies.
-- ---------------------------------------------------------------------
create view public.timetable_view with (security_invoker = true) as
select
  e.id,
  e.timetable_id,
  e.session_key,
  e.unit_key,
  e.day,
  e.period,
  e.block_start,
  e.block_length,
  e.is_locked,
  e.room_id,
  r.name  as room_name,
  o.id    as offering_id,
  c.title as course_title,
  c.kind  as course_kind,
  o.group_label,
  coalesce((select array_agg(et.teacher_id order by et.teacher_id)
              from public.entry_teachers et where et.entry_id = e.id), '{}') as teacher_ids,
  coalesce((select string_agg(t.name, ' / ' order by t.name)
              from public.entry_teachers et
              join public.teachers t on t.id = et.teacher_id
             where et.entry_id = e.id), '') as teacher_names,
  coalesce((select array_agg(distinct ss.section_id)
              from public.section_slots ss
             where ss.timetable_id = e.timetable_id and ss.unit_key = e.unit_key), '{}') as section_ids
from public.timetable_entries e
join public.rooms r     on r.id = e.room_id
join public.offerings o on o.id = e.offering_id
join public.courses c   on c.id = o.course_id;
