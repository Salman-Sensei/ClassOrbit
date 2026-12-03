-- =====================================================================
-- Row Level Security
--   coordinator : manages everything
--   faculty     : reads only entries of the PUBLISHED timetable where they teach
--   student     : reads only entries of the PUBLISHED timetable for their own section
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helper functions. SECURITY DEFINER lets them read "profiles" and the child tables
-- without triggering RLS again (this avoids "infinite recursion in policy" errors).
-- ---------------------------------------------------------------------
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_coordinator() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'coordinator' from public.profiles where id = auth.uid()), false)
$$;

create or replace function public.my_teacher_id() returns bigint
language sql stable security definer set search_path = public as $$
  select teacher_id from public.profiles where id = auth.uid()
$$;

create or replace function public.my_section_id() returns bigint
language sql stable security definer set search_path = public as $$
  select section_id from public.profiles where id = auth.uid()
$$;

-- Does the current student's section attend this unit of this timetable?
create or replace function public.student_sees_unit(p_timetable bigint, p_unit text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.section_slots ss
    where ss.timetable_id = p_timetable
      and ss.unit_key = p_unit
      and ss.section_id = public.my_section_id()
  )
$$;

-- Does the current faculty member teach this entry?
create or replace function public.faculty_teaches_entry(p_entry bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.entry_teachers et
    where et.entry_id = p_entry and et.teacher_id = public.my_teacher_id()
  )
$$;

create or replace function public.timetable_is_published(p_timetable bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.timetable_drafts t where t.id = p_timetable and t.status = 'published')
$$;

-- ---------------------------------------------------------------------
-- Turn RLS on everywhere
-- ---------------------------------------------------------------------
alter table public.profiles             enable row level security;
alter table public.teachers             enable row level security;
alter table public.semesters            enable row level security;
alter table public.levels               enable row level security;
alter table public.rooms                enable row level security;
alter table public.sections             enable row level security;
alter table public.courses              enable row level security;
alter table public.time_slots           enable row level security;
alter table public.blocked_slots        enable row level security;
alter table public.teacher_availability enable row level security;
alter table public.elective_blocks      enable row level security;
alter table public.offerings            enable row level security;
alter table public.offering_sections    enable row level security;
alter table public.offering_teachers    enable row level security;
alter table public.timetable_drafts     enable row level security;
alter table public.timetable_entries    enable row level security;
alter table public.entry_teachers       enable row level security;
alter table public.section_slots        enable row level security;
alter table public.published_timetables enable row level security;
alter table public.notifications        enable row level security;
alter table public.audit_logs           enable row level security;

-- ---------------------------------------------------------------------
-- Reference data: anyone signed in can read, only the coordinator can change.
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'teachers', 'semesters', 'levels', 'rooms', 'sections', 'courses', 'time_slots',
    'blocked_slots', 'elective_blocks', 'offerings', 'offering_sections', 'offering_teachers',
    'published_timetables'
  ] loop
    execute format('create policy "%1$s: read" on public.%1$I for select to authenticated using (true)', t);
    execute format('create policy "%1$s: coordinator writes" on public.%1$I for all to authenticated
                    using (public.is_coordinator()) with check (public.is_coordinator())', t);
  end loop;
end $$;

-- Teacher availability is private to the coordinator and the teacher themselves.
create policy "availability: read" on public.teacher_availability for select to authenticated
  using (public.is_coordinator() or teacher_id = public.my_teacher_id());
create policy "availability: coordinator writes" on public.teacher_availability for all to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

-- ---------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------
create policy "profiles: read own or coordinator" on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_coordinator());

-- Users may edit their own name and (students) their section, but never their role or teacher link.
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and role = public.my_role()
    and teacher_id is not distinct from public.my_teacher_id()
  );

create policy "profiles: coordinator updates" on public.profiles for update to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

-- ---------------------------------------------------------------------
-- Timetables
-- ---------------------------------------------------------------------
create policy "drafts: read" on public.timetable_drafts for select to authenticated
  using (public.is_coordinator() or status = 'published');
create policy "drafts: coordinator writes" on public.timetable_drafts for all to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

create policy "entries: read" on public.timetable_entries for select to authenticated
  using (
    public.is_coordinator()
    or (
      public.timetable_is_published(timetable_id)
      and (public.student_sees_unit(timetable_id, unit_key) or public.faculty_teaches_entry(id))
    )
  );
create policy "entries: coordinator writes" on public.timetable_entries for all to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

-- Teachers and section rows are visible exactly when their entry is visible.
create policy "entry_teachers: read" on public.entry_teachers for select to authenticated
  using (exists (select 1 from public.timetable_entries e where e.id = entry_teachers.entry_id));
create policy "entry_teachers: coordinator writes" on public.entry_teachers for all to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

create policy "section_slots: read" on public.section_slots for select to authenticated
  using (exists (
    select 1 from public.timetable_entries e
    where e.timetable_id = section_slots.timetable_id and e.unit_key = section_slots.unit_key
  ));
create policy "section_slots: coordinator writes" on public.section_slots for all to authenticated
  using (public.is_coordinator()) with check (public.is_coordinator());

-- ---------------------------------------------------------------------
-- Notifications: each user sees and updates only their own. Rows are created by publish_timetable().
-- ---------------------------------------------------------------------
create policy "notifications: read own" on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy "notifications: update own" on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "notifications: delete own" on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------
-- Audit log: coordinator only
-- ---------------------------------------------------------------------
create policy "audit: coordinator reads" on public.audit_logs for select to authenticated
  using (public.is_coordinator());
create policy "audit: coordinator writes" on public.audit_logs for insert to authenticated
  with check (public.is_coordinator());
