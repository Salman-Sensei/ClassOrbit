-- =====================================================================
-- Triggers and functions
--   1. new user  -> profile row (role 'student')
--   2. published timetables are read-only (immutability)
--   3. publish_timetable(): the one safe way to publish
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Create a profile whenever someone signs up.
--    Everybody starts as 'student'. Promote the coordinator by hand:
--      update public.profiles set role = 'coordinator' where id = '<user uuid>';
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1)), new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 2. Immutability: only DRAFT timetables can be changed.
-- ---------------------------------------------------------------------
create or replace function public.block_edits_unless_draft() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_timetable bigint;
  v_status text;
begin
  if tg_op = 'DELETE' then v_timetable := old.timetable_id; else v_timetable := new.timetable_id; end if;
  select status into v_status from public.timetable_drafts where id = v_timetable;
  -- A missing parent means the whole draft is being deleted (cascade); that is allowed.
  if v_status is not null and v_status <> 'draft' then
    raise exception 'Timetable % is % and cannot be changed', v_timetable, v_status
      using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

create trigger entries_draft_only
  before insert or update or delete on public.timetable_entries
  for each row execute function public.block_edits_unless_draft();
create trigger entry_teachers_draft_only
  before insert or update or delete on public.entry_teachers
  for each row execute function public.block_edits_unless_draft();
create trigger section_slots_draft_only
  before insert or update or delete on public.section_slots
  for each row execute function public.block_edits_unless_draft();

-- A published or archived timetable can never go back to draft, and cannot be deleted.
create or replace function public.protect_published_timetable() returns trigger
language plpgsql as $$
begin
  if tg_op = 'DELETE' then
    if old.status <> 'draft' then
      raise exception 'Published timetables cannot be deleted';
    end if;
    return old;
  end if;
  if old.status <> 'draft' and new.status = 'draft' then
    raise exception 'A published timetable cannot become a draft again';
  end if;
  return new;
end $$;

create trigger drafts_protect
  before update or delete on public.timetable_drafts
  for each row execute function public.protect_published_timetable();

-- ---------------------------------------------------------------------
-- 3a. Save a timetable (create a new draft, or replace the rows of an existing draft).
--     The browser sends the whole timetable as JSON; this function stores it atomically:
--     all rows are saved or none are. The UNIQUE constraints on the three tables are the
--     last line of defence: a clash raises error 23505 and the whole save is rolled back.
--
--     p_rows is an array of objects, one per occupied period:
--       { sessionKey, unitKey, offeringId, day, period, roomId, blockStart, blockLength,
--         isLocked, teacherIds: [..], sectionIds: [..] }
-- ---------------------------------------------------------------------
create or replace function public.save_timetable(
  p_semester_id  bigint,
  p_timetable_id bigint,
  p_rows         jsonb,
  p_unplaced     jsonb default '[]'::jsonb,
  p_note         text  default null
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id      bigint;
  v_version int;
  v_entry   bigint;
  r         jsonb;
  v_section text;
  v_day     smallint;
  v_period  smallint;
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can save a timetable';
  end if;

  if p_timetable_id is null then
    -- new draft: next version number for this semester
    select coalesce(max(version), 0) + 1 into v_version
      from public.timetable_drafts where semester_id = p_semester_id;
    insert into public.timetable_drafts (semester_id, version, unplaced, note, created_by)
    values (p_semester_id, v_version, coalesce(p_unplaced, '[]'::jsonb), p_note, auth.uid())
    returning id into v_id;
  else
    -- existing draft: wipe its rows and write them again
    select id into v_id from public.timetable_drafts
     where id = p_timetable_id and status = 'draft' for update;
    if v_id is null then
      raise exception 'Only a draft timetable can be changed';
    end if;
    delete from public.section_slots      where timetable_id = v_id;
    delete from public.timetable_entries  where timetable_id = v_id;  -- also removes entry_teachers
    update public.timetable_drafts
       set unplaced = coalesce(p_unplaced, '[]'::jsonb), note = coalesce(p_note, note)
     where id = v_id;
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    v_day    := (r ->> 'day')::smallint;
    v_period := (r ->> 'period')::smallint;

    insert into public.timetable_entries
      (timetable_id, session_key, unit_key, offering_id, day, period, room_id,
       block_start, block_length, is_locked)
    values
      (v_id, r ->> 'sessionKey', r ->> 'unitKey', (r ->> 'offeringId')::bigint, v_day, v_period,
       (r ->> 'roomId')::bigint, (r ->> 'blockStart')::smallint, (r ->> 'blockLength')::smallint,
       coalesce((r ->> 'isLocked')::boolean, false))
    returning id into v_entry;

    -- every teacher of this session (co-taught labs have two)
    insert into public.entry_teachers (entry_id, timetable_id, teacher_id, day, period)
    select v_entry, v_id, t::bigint, v_day, v_period
      from jsonb_array_elements_text(coalesce(r -> 'teacherIds', '[]'::jsonb)) as t;

    -- every section that attends. Parallel elective groups share one unit_key, so they may
    -- share a section slot; two DIFFERENT units in one section slot is a real clash.
    for v_section in select jsonb_array_elements_text(coalesce(r -> 'sectionIds', '[]'::jsonb)) loop
      if exists (select 1 from public.section_slots
                  where timetable_id = v_id and section_id = v_section::bigint
                    and day = v_day and period = v_period and unit_key <> (r ->> 'unitKey')) then
        raise exception 'Section % already has a class on day % period %', v_section, v_day, v_period
          using errcode = '23505';
      end if;
      insert into public.section_slots (timetable_id, section_id, day, period, unit_key)
      values (v_id, v_section::bigint, v_day, v_period, r ->> 'unitKey')
      on conflict (timetable_id, section_id, day, period) do nothing;
    end loop;
  end loop;

  insert into public.audit_logs (user_id, action, details)
  values (auth.uid(), 'save_timetable',
          jsonb_build_object('timetable_id', v_id, 'rows', jsonb_array_length(p_rows)));
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 3c. Save one offering together with its sections and teachers (atomic).
--     p_offering: { id?, semester_id, course_id, periods_per_week, block_sizes?, room_kind,
--                   fixed_room_id?, elective_block_id?, group_label?, expected_size?, note? }
-- ---------------------------------------------------------------------
create or replace function public.save_offering(
  p_offering jsonb, p_section_ids bigint[], p_teacher_ids bigint[]
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id      bigint;
  v_periods int := (p_offering ->> 'periods_per_week')::int;
  v_blocks  int[];
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can change offerings';
  end if;
  if coalesce(array_length(p_section_ids, 1), 0) = 0 then
    raise exception 'An offering needs at least one section';
  end if;

  if jsonb_typeof(p_offering -> 'block_sizes') = 'array' then
    select array_agg(b::int) into v_blocks from jsonb_array_elements_text(p_offering -> 'block_sizes') b;
    if (select sum(b) from unnest(v_blocks) b) <> v_periods then
      raise exception 'Block sizes must add up to the periods per week (%)', v_periods;
    end if;
  end if;

  if p_offering ->> 'id' is null then
    insert into public.offerings
      (semester_id, course_id, periods_per_week, block_sizes, room_kind, fixed_room_id,
       elective_block_id, group_label, expected_size, note)
    values
      ((p_offering ->> 'semester_id')::bigint, (p_offering ->> 'course_id')::bigint, v_periods, v_blocks,
       coalesce(p_offering ->> 'room_kind', 'classroom'), (p_offering ->> 'fixed_room_id')::bigint,
       (p_offering ->> 'elective_block_id')::bigint, p_offering ->> 'group_label',
       (p_offering ->> 'expected_size')::int, p_offering ->> 'note')
    returning id into v_id;
  else
    update public.offerings set
      course_id = (p_offering ->> 'course_id')::bigint, periods_per_week = v_periods, block_sizes = v_blocks,
      room_kind = coalesce(p_offering ->> 'room_kind', 'classroom'),
      fixed_room_id = (p_offering ->> 'fixed_room_id')::bigint,
      elective_block_id = (p_offering ->> 'elective_block_id')::bigint,
      group_label = p_offering ->> 'group_label', expected_size = (p_offering ->> 'expected_size')::int,
      note = p_offering ->> 'note'
    where id = (p_offering ->> 'id')::bigint
    returning id into v_id;
    if v_id is null then raise exception 'Offering % does not exist', p_offering ->> 'id'; end if;
  end if;

  delete from public.offering_sections where offering_id = v_id;
  delete from public.offering_teachers where offering_id = v_id;
  insert into public.offering_sections (offering_id, section_id)
    select v_id, s from unnest(p_section_ids) s;
  insert into public.offering_teachers (offering_id, teacher_id)
    select v_id, t from unnest(coalesce(p_teacher_ids, '{}')) t;
  return v_id;
end $$;

-- ---------------------------------------------------------------------
-- 3d. Make one semester the active one (only one can be active).
-- ---------------------------------------------------------------------
create or replace function public.set_active_semester(p_semester_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can change the active semester';
  end if;
  update public.semesters set is_active = false where is_active;
  update public.semesters set is_active = true where id = p_semester_id;
end $$;

-- ---------------------------------------------------------------------
-- 3b. Publish a draft.
--    Checks (in order): caller is coordinator, timetable is a draft,
--    every offering has all of its periods placed.
--    Then: archive the old published version, publish this one, log it,
--    and notify every affected teacher and student.
--    (Clashes cannot exist: the UNIQUE constraints would have rejected them.)
-- ---------------------------------------------------------------------
create or replace function public.publish_timetable(p_timetable_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_semester bigint;
  v_version  int;
  v_status   text;
  v_missing  int;
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can publish a timetable';
  end if;

  select semester_id, version, status into v_semester, v_version, v_status
    from public.timetable_drafts where id = p_timetable_id for update;
  if v_semester is null then raise exception 'Timetable % does not exist', p_timetable_id; end if;
  if v_status <> 'draft' then raise exception 'Timetable % is already %', p_timetable_id, v_status; end if;

  -- Completeness: every offering must have exactly periods_per_week placed periods.
  select count(*) into v_missing
    from public.offerings o
   where o.semester_id = v_semester
     and (select count(*) from public.timetable_entries e
           where e.timetable_id = p_timetable_id and e.offering_id = o.id) <> o.periods_per_week;
  if v_missing > 0 then
    raise exception 'Cannot publish: % offering(s) are not fully scheduled', v_missing;
  end if;

  update public.timetable_drafts set status = 'archived'
   where semester_id = v_semester and status = 'published';

  update public.timetable_drafts set status = 'published', published_at = now()
   where id = p_timetable_id;

  insert into public.published_timetables (timetable_id, semester_id, version, published_by)
  values (p_timetable_id, v_semester, v_version, auth.uid());

  insert into public.notifications (user_id, title, body, timetable_id)
  select p.id,
         'Timetable published',
         'A new timetable (version ' || v_version || ') has been published.',
         p_timetable_id
    from public.profiles p
   where p.role <> 'coordinator'
     and (
       p.teacher_id in (select et.teacher_id from public.entry_teachers et where et.timetable_id = p_timetable_id)
       or p.section_id in (select ss.section_id from public.section_slots ss where ss.timetable_id = p_timetable_id)
     );

  insert into public.audit_logs (user_id, action, details)
  values (auth.uid(), 'publish', jsonb_build_object('timetable_id', p_timetable_id, 'version', v_version));
end $$;

-- ---------------------------------------------------------------------
-- Realtime: let the browser subscribe to new notifications.
-- (Skipped quietly when the 'supabase_realtime' publication does not exist, e.g. local tests.)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
