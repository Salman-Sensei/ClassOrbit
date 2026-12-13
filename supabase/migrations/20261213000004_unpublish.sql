-- =====================================================================
-- unpublish_timetable(): the safe way to take a published timetable back.
--   * only the coordinator can call it
--   * only a published version can be unpublished
--   * it goes back to 'draft', so it can be edited or deleted again
--   * faculty and students stop seeing it at once (RLS only shows published versions)
--   * affected users get a notification, and the action is logged
-- Run this once in the Supabase SQL editor.
-- =====================================================================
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

  update public.timetable_drafts set status = 'draft', published_at = null where id = p_timetable_id;

  insert into public.notifications (user_id, title, body, timetable_id)
  select p.id,
         'Timetable withdrawn',
         'Version ' || v_version || ' was withdrawn by the advisor. A new one will be published.',
         p_timetable_id
    from public.profiles p
   where p.role <> 'coordinator'
     and (
       p.teacher_id in (select et.teacher_id from public.entry_teachers et where et.timetable_id = p_timetable_id)
       or p.section_id in (select ss.section_id from public.section_slots ss where ss.timetable_id = p_timetable_id)
     );

  insert into public.audit_logs (user_id, action, details)
  values (auth.uid(), 'unpublish', jsonb_build_object('timetable_id', p_timetable_id, 'version', v_version));
end $$;

grant execute on function public.unpublish_timetable(bigint) to authenticated;
