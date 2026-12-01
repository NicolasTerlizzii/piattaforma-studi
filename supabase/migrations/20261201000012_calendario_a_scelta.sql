-- Nel calendario in abbonamento finisce solo ciò che l'utente sceglie (📅):
-- appelli e scadenze con in_calendar, giorni del piano in calendar_plan_days; gli eventi sempre
alter table public.exam_sessions add column in_calendar boolean not null default false;
alter table public.deadlines add column in_calendar boolean not null default false;

create table public.calendar_plan_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  primary key (user_id, date)
);
alter table public.calendar_plan_days enable row level security;
create policy "dati propri" on public.calendar_plan_days for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.calendar_plan_days to authenticated;
grant all on public.calendar_plan_days to service_role;


create or replace function public.calendar_feed(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid;
  prof record;
  today date;
begin
  if p_token is null then
    return null;
  end if;
  select id, timezone, exam_reminder_enabled, exam_reminder_time, exam_reminder_text
    into prof from public.profiles where calendar_token = p_token;
  if prof.id is null then
    return null;
  end if;
  uid := prof.id;
  today := (now() at time zone prof.timezone)::date;

  return jsonb_build_object(
    'timezone', prof.timezone,
    'reminder', jsonb_build_object('enabled', prof.exam_reminder_enabled, 'time', prof.exam_reminder_time, 'text', prof.exam_reminder_text),
    'plan', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', pi.date,
        'position', pi.position,
        'start_time', pi.start_time,
        'kind', pi.kind,
        'minutes', pi.minutes,
        'title', coalesce(l.title, t.title),
        'exam', e.name
      ) order by pi.date, pi.position)
      from public.plan_items pi
      join public.calendar_plan_days cd on cd.user_id = uid and cd.date = pi.date
      join public.plans p on p.id = pi.plan_id
      join public.exams e on e.id = p.exam_id
      left join public.lessons l on l.id = pi.lesson_id
      left join public.tasks t on t.id = pi.task_id
      where pi.user_id = uid and pi.date >= today - 14
    ), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id,
        'date', s.date,
        'start_time', s.start_time,
        'location', s.location,
        'exam', e.name,
        'is_target', s.is_target,
        'in_plan', exists (select 1 from public.plans p where p.exam_id = s.exam_id and p.active)
      ) order by s.date)
      from public.exam_sessions s
      join public.exams e on e.id = s.exam_id
      where s.user_id = uid and s.in_calendar and s.outcome is null and s.date >= today - 30
    ), '[]'::jsonb),
    'deadlines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'title', d.title, 'due_date', d.due_date, 'amount', d.amount, 'note', d.note
      ) order by d.due_date)
      from public.deadlines d
      where d.user_id = uid and d.in_calendar and d.completed_on is null
    ), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', ev.id, 'kind', ev.kind, 'title', ev.title, 'date', ev.date,
        'start_time', ev.start_time, 'end_time', ev.end_time, 'note', ev.note,
        'alarm_minutes', ev.alarm_minutes, 'exam', e.name
      ) order by ev.date, ev.start_time)
      from public.calendar_events ev
      left join public.exams e on e.id = ev.exam_id
      where ev.user_id = uid and ev.date >= today - 30
    ), '[]'::jsonb)
  );
end;
$$;
revoke execute on function public.calendar_feed(uuid) from public, authenticated;
grant execute on function public.calendar_feed(uuid) to anon;
