-- =====================================================================
-- Notifications: in-app list + web push
--
--   1. tables            notifications (extended), push_subscriptions, app_settings
--   2. helpers           notify_users() and the "who gets it" functions
--   3. timetable events  generated, updated, published, withdrawn, deleted -> EVERYONE
--   4. class events      offering added, changed, removed -> its students, its teachers, coordinators
--   5. set-up events     semesters, teachers, rooms, courses, sections, availability, accounts
--   6. web push          insert on notifications -> pg_net -> Edge Function "send-push"
--
-- Notifications are created inside the database, in the same transaction as the change itself:
-- if the change is rolled back, nobody is told about it.
--
-- Who is NOT notified: the person who made the change (they already saw it happen),
-- except for timetable events, which go to everyone.
--
-- Run this once in the Supabase SQL editor, after the four earlier files.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tables
-- ---------------------------------------------------------------------
alter table public.notifications
  add column type      text not null default 'general',
  add column href      text not null default '/app' check (href ~ '^/([^/]|$)'),  -- a page of this app, never another site
  add column actor_id  uuid references auth.users (id) on delete set null,          -- who caused it
  add column pushed_at timestamptz;                                                -- null = still to be sent as a push

update public.notifications
   set type = case title when 'Timetable published' then 'timetable_published'
                         when 'Timetable withdrawn' then 'timetable_withdrawn'
                         else 'general' end,
       href = '/app/my',
       pushed_at = now();

alter table public.notifications add constraint notifications_type_check check (type in (
  'timetable_generated', 'timetable_updated', 'timetable_published', 'timetable_withdrawn', 'timetable_deleted',
  'class_created', 'class_updated', 'class_deleted',
  'semester', 'teacher', 'room', 'course', 'section', 'availability',
  'account', 'message', 'general'));

create index notifications_timetable on public.notifications (timetable_id);
create index notifications_to_push   on public.notifications (id) where pushed_at is null;

-- A user may only flip "is_read"; the text and link of a notification are not theirs to edit.
revoke insert, update on public.notifications from anon, authenticated;
grant select, delete, update (is_read) on public.notifications to authenticated;

-- One row per browser that switched push on.
create table public.push_subscriptions (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  -- Only the real browser push services. The Edge Function sends a request to this address,
  -- so an arbitrary URL here would let a user aim our server at any host.
  endpoint   text not null unique check (endpoint ~
    '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|android\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'),
  p256dh     text not null,
  auth       text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
create policy "push: read own" on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy "push: delete own" on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());
revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant select, delete on public.push_subscriptions to service_role;

-- Server-side settings. No policies, so the browser can never read it.
create table public.app_settings (
  key   text primary key,
  value text not null
);
alter table public.app_settings enable row level security;
revoke all on public.app_settings from anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Helpers (called by the triggers and functions below, never by the browser)
-- ---------------------------------------------------------------------
create function public.everyone_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.profiles
$$;

create function public.coordinator_ids() returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.profiles where role = 'coordinator'
$$;

-- Students of these sections and faculty linked to these teachers.
create function public.class_member_ids(p_section_ids bigint[], p_teacher_ids bigint[]) returns uuid[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(id), '{}') from public.profiles
   where (role = 'student' and section_id = any (p_section_ids))
      or (role = 'faculty' and teacher_id = any (p_teacher_ids))
$$;

-- "Ammad Mohsin", for texts such as "added by ...".
create function public.actor_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(trim(full_name), '') from public.profiles where id = auth.uid()), 'the coordinator')
$$;

-- "Data Structures (BSE 3A, BSE 3B)"
create function public.class_label(p_course_id bigint, p_section_ids bigint[]) returns text
language sql stable security definer set search_path = public as $$
  select c.title || coalesce(' (' || (
           select string_agg('BSE ' || s.level_id || s.name, ', ' order by s.level_id, s.name)
             from public.sections s where s.id = any (p_section_ids)) || ')', '')
    from public.courses c where c.id = p_course_id
$$;

-- The one place that creates notifications.
create function public.notify_users(
  p_user_ids         uuid[],
  p_type             text,
  p_title            text,
  p_body             text,
  p_href             text,
  p_coordinator_href text    default null,   -- coordinators often need another page than the rest
  p_timetable_id     bigint  default null,
  p_include_actor    boolean default false
) returns void
language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, type, title, body, href, timetable_id, actor_id)
  select p.id, p_type, p_title, p_body,
         case when p.role = 'coordinator' then coalesce(p_coordinator_href, p_href) else p_href end,
         p_timetable_id, auth.uid()
    from public.profiles p
   where p.id = any (p_user_ids)
     and (p_include_actor or p.id is distinct from auth.uid())
$$;

-- ---------------------------------------------------------------------
-- 3. Timetable events: always to everyone
--    The editor saves about a second after every single move, so "updated" is sent at most
--    once per 30 minutes per version. Without this, moving ten classes = ten alerts for everybody.
-- ---------------------------------------------------------------------
create function public.notify_timetable_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  t          public.timetable_drafts;
  v_semester text;
  v_label    text;
  v_type     text;
  v_title    text;
  v_body     text;
  v_page     text := '/app/publish';
begin
  if auth.uid() is null then return null; end if;     -- seed files and SQL editor work are silent
  if tg_op = 'DELETE' then t := old; else t := new; end if;

  select name into v_semester from public.semesters where id = t.semester_id;
  if v_semester is null then return null; end if;     -- the whole semester is being deleted
  v_label := v_semester || ', version ' || t.version;

  if tg_op = 'INSERT' then
    v_type := 'timetable_generated'; v_title := 'New timetable generated';
    v_body := v_label || ' was generated. It is a draft until it is published.';
  elsif tg_op = 'DELETE' then
    v_type := 'timetable_deleted'; v_title := 'Draft timetable deleted';
    v_body := v_label || ' was deleted.';
  elsif old.status = 'draft' and new.status = 'published' then
    v_type := 'timetable_published'; v_title := 'Timetable published';
    v_body := v_label || ' is now live. Open it to see your classes.';
  elsif old.status = 'published' and new.status = 'draft' then
    v_type := 'timetable_withdrawn'; v_title := 'Timetable withdrawn';
    v_body := v_label || ' was withdrawn. A new one will be published.';
  elsif old.status = 'draft' and new.status = 'draft' then
    if exists (select 1 from public.notifications n
                where n.timetable_id = t.id and n.type = 'timetable_updated'
                  and n.created_at > now() - interval '30 minutes') then
      return null;
    end if;
    v_type := 'timetable_updated'; v_title := 'Timetable updated';
    v_body := 'Classes in the draft of ' || v_label || ' are being changed.';
    v_page := '/app/editor';
  else
    return null;                                       -- published -> archived: "published" already says it
  end if;

  perform public.notify_users(public.everyone_ids(), v_type, v_title, v_body, '/app/my', v_page,
                              case when tg_op = 'DELETE' then null else t.id end, true);
  return null;
end $$;

create trigger timetable_notify
  after insert or update or delete on public.timetable_drafts
  for each row execute function public.notify_timetable_change();

-- publish_timetable() and unpublish_timetable() used to insert notifications themselves.
-- The trigger above does it now, so they are replaced by versions without that part.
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

  insert into public.audit_logs (user_id, action, details)
  values (auth.uid(), 'publish', jsonb_build_object('timetable_id', p_timetable_id, 'version', v_version));
end $$;

-- A published timetable may go back to draft, but only through unpublish_timetable().
-- (The live database already had this version; the earlier migration files did not.)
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
    if old.status = 'published' and current_setting('app.unpublishing', true) = 'on' then
      return new;
    end if;
    raise exception 'A published timetable cannot become a draft again';
  end if;
  return new;
end $$;

create or replace function public.unpublish_timetable(p_timetable_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_version int;
  v_status  text;
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can unpublish a timetable';
  end if;

  select version, status into v_version, v_status
    from public.timetable_drafts where id = p_timetable_id for update;
  if v_version is null then raise exception 'Timetable % does not exist', p_timetable_id; end if;
  if v_status <> 'published' then raise exception 'Timetable % is %, only a published one can be unpublished', p_timetable_id, v_status; end if;

  perform set_config('app.unpublishing', 'on', true);   -- true = only for this transaction
  update public.timetable_drafts set status = 'draft', published_at = null where id = p_timetable_id;
  perform set_config('app.unpublishing', 'off', true);

  insert into public.audit_logs (user_id, action, details)
  values (auth.uid(), 'unpublish', jsonb_build_object('timetable_id', p_timetable_id, 'version', v_version));
end $$;

-- ---------------------------------------------------------------------
-- 4. Class (offering) events: the students and teachers of that class, and the coordinators
-- ---------------------------------------------------------------------
create or replace function public.save_offering(
  p_offering jsonb, p_section_ids bigint[], p_teacher_ids bigint[]
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id           bigint;
  v_periods      int := (p_offering ->> 'periods_per_week')::int;
  v_blocks       int[];
  v_is_new       boolean := p_offering ->> 'id' is null;
  v_old_sections bigint[] := '{}';
  v_old_teachers bigint[] := '{}';
  v_label        text;
  v_by           text;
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

  if v_is_new then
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
    -- people who are being taken off the class need to hear about it too
    select coalesce(array_agg(section_id), '{}') into v_old_sections from public.offering_sections where offering_id = v_id;
    select coalesce(array_agg(teacher_id), '{}') into v_old_teachers from public.offering_teachers where offering_id = v_id;
  end if;

  delete from public.offering_sections where offering_id = v_id;
  delete from public.offering_teachers where offering_id = v_id;
  insert into public.offering_sections (offering_id, section_id)
    select v_id, s from unnest(p_section_ids) s;
  insert into public.offering_teachers (offering_id, teacher_id)
    select v_id, t from unnest(coalesce(p_teacher_ids, '{}')) t;

  v_label := public.class_label((p_offering ->> 'course_id')::bigint, p_section_ids);
  select ' Taught by ' || string_agg(name, ' and ' order by name) || '.' into v_by
    from public.teachers where id = any (p_teacher_ids);
  perform public.notify_users(
    public.class_member_ids(p_section_ids || v_old_sections, coalesce(p_teacher_ids, '{}') || v_old_teachers) || public.coordinator_ids(),
    case when v_is_new then 'class_created' else 'class_updated' end,
    case when v_is_new then 'New class added' else 'Class updated' end,
    v_label || ', ' || v_periods || case when v_periods = 1 then ' period' else ' periods' end || ' a week.' || coalesce(v_by, ''),
    '/app/my', '/app/offerings');
  return v_id;
end $$;

-- BEFORE delete: the section and teacher rows are still there, so we know who to tell.
create function public.notify_offering_deleted() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_semester text;
  v_sections bigint[];
  v_teachers bigint[];
begin
  select name into v_semester from public.semesters where id = old.semester_id;
  if auth.uid() is null or v_semester is null then return old; end if;
  select coalesce(array_agg(section_id), '{}') into v_sections from public.offering_sections where offering_id = old.id;
  select coalesce(array_agg(teacher_id), '{}') into v_teachers from public.offering_teachers where offering_id = old.id;
  perform public.notify_users(
    public.class_member_ids(v_sections, v_teachers) || public.coordinator_ids(),
    'class_deleted', 'Class removed',
    public.class_label(old.course_id, v_sections) || ' was removed from ' || v_semester || '.',
    '/app/my', '/app/offerings');
  return old;
end $$;

create trigger offering_deleted_notify
  before delete on public.offerings
  for each row execute function public.notify_offering_deleted();

-- ---------------------------------------------------------------------
-- 5. Set-up events
-- ---------------------------------------------------------------------
-- Semesters, teachers, rooms, courses, sections: the other coordinators.
-- A section's own students also hear when their home room changes.
create function public.notify_reference_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_type text := rtrim(tg_table_name, 's');   -- 'rooms' -> 'room'
  v_verb text := case tg_op when 'INSERT' then 'added' when 'UPDATE' then 'updated' else 'deleted' end;
  v_row  jsonb;
  v_name text;
begin
  if auth.uid() is null then return null; end if;
  v_row := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  if tg_op = 'UPDATE' and to_jsonb(old) - 'is_active' = v_row - 'is_active' then
    return null;                               -- nothing changed, or only "active": set_active_semester() tells everyone
  end if;

  v_name := case tg_table_name
    when 'sections' then 'BSE ' || (v_row ->> 'level_id') || (v_row ->> 'name')
    else coalesce(v_row ->> 'title', v_row ->> 'name') end;

  perform public.notify_users(public.coordinator_ids(), v_type,
    initcap(v_type) || ' ' || v_verb, v_name || ' was ' || v_verb || ' by ' || public.actor_name() || '.',
    '/app/' || tg_table_name);

  if tg_table_name = 'sections' and tg_op = 'UPDATE'
     and (to_jsonb(old) ->> 'home_room_id') is distinct from (v_row ->> 'home_room_id') then
    perform public.notify_users(public.class_member_ids(array[(v_row ->> 'id')::bigint], '{}'), 'section',
      'Home room changed',
      v_name || coalesce(' now has home room ' || (select name from public.rooms where id = (v_row ->> 'home_room_id')::bigint),
                         ' no longer has a home room') || '.',
      '/app/my');
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['semesters', 'teachers', 'rooms', 'courses', 'sections'] loop
    execute format('create trigger %1$s_notify after insert or update or delete on public.%1$I
                    for each row execute function public.notify_reference_change()', t);
  end loop;
end $$;

create or replace function public.set_active_semester(p_semester_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can change the active semester';
  end if;
  update public.semesters set is_active = false where is_active;
  update public.semesters set is_active = true where id = p_semester_id returning name into v_name;
  if v_name is null then raise exception 'Semester % does not exist', p_semester_id; end if;
  perform public.notify_users(public.everyone_ids(), 'semester', 'Active semester changed',
    v_name || ' is now the active semester.', '/app/my', '/app/semesters');
end $$;

-- Availability and blocked periods used to be a delete followed by an insert from the browser.
-- As functions they are all-or-nothing, and one save gives one notification.
-- p_slots: [{ "day": 1, "period": 3 }, ...]
create function public.set_teacher_availability(p_teacher_id bigint, p_slots jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can change availability';
  end if;
  select name into v_name from public.teachers where id = p_teacher_id;
  if v_name is null then raise exception 'Teacher % does not exist', p_teacher_id; end if;

  delete from public.teacher_availability where teacher_id = p_teacher_id;
  insert into public.teacher_availability (teacher_id, day, period)
    select p_teacher_id, (s ->> 'day')::smallint, (s ->> 'period')::smallint from jsonb_array_elements(p_slots) s;

  perform public.notify_users(
    public.class_member_ids('{}', array[p_teacher_id]) || public.coordinator_ids(),
    'availability', 'Teaching availability updated',
    v_name || ': ' || case when jsonb_array_length(p_slots) = 0 then 'available all week.'
                           else 'available in ' || jsonb_array_length(p_slots) || ' periods a week.' end,
    '/app/my', '/app/availability');
end $$;

create function public.set_blocked_slots(p_semester_id bigint, p_slots jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  if not public.is_coordinator() then
    raise exception 'Only the coordinator can change blocked periods';
  end if;
  select name into v_name from public.semesters where id = p_semester_id;
  if v_name is null then raise exception 'Semester % does not exist', p_semester_id; end if;

  delete from public.blocked_slots where semester_id = p_semester_id;
  insert into public.blocked_slots (semester_id, day, period, reason)
    select p_semester_id, (s ->> 'day')::smallint, (s ->> 'period')::smallint, s ->> 'reason' from jsonb_array_elements(p_slots) s;

  perform public.notify_users(
    (select coalesce(array_agg(id), '{}') from public.profiles where role in ('faculty', 'coordinator')),
    'availability', 'Blocked periods updated',
    v_name || ' now has ' || jsonb_array_length(p_slots) || ' blocked period(s) a week, used by no class.',
    '/app/my', '/app/availability');
end $$;

-- Accounts: a new sign-up goes to the coordinators; a role or link change goes to that person.
create function public.notify_profile_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_parts text[] := '{}';
begin
  if tg_op = 'INSERT' then
    perform public.notify_users(public.coordinator_ids(), 'account', 'New account',
      coalesce(new.full_name, 'Someone') || ' signed up. Set their role, and link them to a teacher or section.', '/app/users');
    return null;
  end if;

  if auth.uid() is null then return null; end if;
  if new.role <> old.role then v_parts := v_parts || ('Your role is now ' || new.role || '.'); end if;
  if new.teacher_id is distinct from old.teacher_id and new.role = 'faculty' then
    v_parts := v_parts || coalesce('You are linked to teacher ' || (select name from public.teachers where id = new.teacher_id) || '.',
                                   'You are no longer linked to a teacher.');
  end if;
  if new.section_id is distinct from old.section_id and new.role = 'student' then
    v_parts := v_parts || coalesce((select 'You are now in section BSE ' || level_id || name || '.' from public.sections where id = new.section_id),
                                   'You are no longer linked to a section.');
  end if;
  if v_parts <> '{}' then
    perform public.notify_users(array[new.id], 'account', 'Your account was updated', array_to_string(v_parts, ' '), '/app/settings');
  end if;
  return null;
exception when others then
  raise warning 'notify_profile_change: %', sqlerrm;    -- a notification must never block a sign-up
  return null;
end $$;

create trigger profiles_notify
  after insert or update on public.profiles
  for each row execute function public.notify_profile_change();

-- "Contact advisor": the message itself goes by email, the coordinators get a heads-up here.
create function public.notify_advisor_message(p_subject text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  -- at most 5 an hour per person, so nobody can flood the coordinators
  if (select count(*) from public.audit_logs
       where user_id = auth.uid() and action = 'contact_advisor' and created_at > now() - interval '1 hour') >= 5 then
    return;
  end if;
  insert into public.audit_logs (user_id, action) values (auth.uid(), 'contact_advisor');
  perform public.notify_users(public.coordinator_ids(), 'message', 'Message from ' || public.actor_name(),
    left(coalesce(nullif(trim(p_subject), ''), 'Timetable question'), 120) || '. The full message is in the advisor inbox.', '/app');
end $$;

-- ---------------------------------------------------------------------
-- 6. Web push
-- ---------------------------------------------------------------------
-- Saves this browser for the signed-in user. If someone else used the same browser before,
-- the row moves over, so they stop getting alerts on a computer they no longer use.
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (auth.uid(), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, user_agent = excluded.user_agent;
end $$;

-- The Edge Function calls this to collect its work. Every notification is handed out once
-- (pushed_at + skip locked), so calling the function twice never sends a push twice.
create function public.claim_push_batch(p_limit int default 200) returns jsonb
language sql security definer set search_path = public as $$
  with picked as (
    select id from public.notifications
     where pushed_at is null and created_at > now() - interval '10 minutes'
     order by id limit p_limit for update skip locked
  ), claimed as (
    update public.notifications n set pushed_at = now() from picked where n.id = picked.id
    returning n.id, n.user_id, n.title, n.body, n.href
  )
  select jsonb_build_object(
    'claimed', (select count(*) from claimed),
    'messages', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', c.id, 'title', c.title, 'body', c.body, 'href', c.href,
               'subscription_id', s.id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth))
        from claimed c join public.push_subscriptions s on s.user_id = c.user_id), '[]'::jsonb))
$$;

-- pg_net sends HTTP requests from the database after the transaction commits.
-- (Skipped quietly where it does not exist, e.g. local tests.)
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end $$;

-- One call per statement: publishing to 500 people inserts 500 rows but wakes the function once.
create function public.wake_push_sender() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_url text;
begin
  if not exists (select 1 from new_rows) then return null; end if;
  select value into v_url from public.app_settings where key = 'send_push_url';
  if v_url is not null then
    perform net.http_post(url := v_url, body := '{}'::jsonb);
  end if;
  return null;
exception when others then
  raise warning 'wake_push_sender: %', sqlerrm;         -- push is a bonus; the change itself must succeed
  return null;
end $$;

create trigger notifications_push
  after insert on public.notifications
  referencing new table as new_rows
  for each statement execute function public.wake_push_sender();

-- Address of the Edge Function. Using another Supabase project? Change the first part.
insert into public.app_settings (key, value)
values ('send_push_url', 'https://uovjkpaozmhcjsingory.supabase.co/functions/v1/send-push');

-- ---------------------------------------------------------------------
-- 7. Who may call what. Supabase lets every role call new functions by default, so close that first.
-- ---------------------------------------------------------------------
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p
            where p.pronamespace = 'public'::regnamespace
              and p.proname in ('everyone_ids', 'coordinator_ids', 'class_member_ids', 'actor_name', 'class_label', 'notify_users',
                                'claim_push_batch', 'set_teacher_availability', 'set_blocked_slots',
                                'notify_advisor_message', 'save_push_subscription') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

grant execute on function public.set_teacher_availability(bigint, jsonb)           to authenticated;
grant execute on function public.set_blocked_slots(bigint, jsonb)                  to authenticated;
grant execute on function public.notify_advisor_message(text)                      to authenticated;
grant execute on function public.save_push_subscription(text, text, text, text)    to authenticated;
grant execute on function public.claim_push_batch(int)                             to service_role;
