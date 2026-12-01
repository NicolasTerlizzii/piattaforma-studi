-- Orario d'inizio dello studio, rinvii, eventi del calendario e promemoria automatici degli appelli
alter table public.availability add column start_time time not null default '15:00';
alter table public.availability_exceptions add column start_time time;
alter table public.plan_items add column start_time time;

-- Rinvii: una lezione o attività non va pianificata prima di questa data
create table public.plan_pins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lesson_id uuid,
  task_id uuid,
  pinned_on date not null,
  created_at timestamptz not null default now(),
  foreign key (lesson_id, user_id) references public.lessons (id, user_id) on delete cascade,
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  check ((lesson_id is null) <> (task_id is null))
);
create unique index plan_pins_lesson_idx on public.plan_pins (lesson_id) where lesson_id is not null;
create unique index plan_pins_task_idx on public.plan_pins (task_id) where task_id is not null;
create index plan_pins_user_idx on public.plan_pins (user_id);
create index plan_pins_lesson_user_idx on public.plan_pins (lesson_id, user_id);
create index plan_pins_task_user_idx on public.plan_pins (task_id, user_id);

-- Eventi del calendario: sessioni extra, promemoria, impegni
create type public.event_kind as enum ('studio', 'promemoria', 'impegno');
create table public.calendar_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind public.event_kind not null default 'promemoria',
  title text not null check (char_length(title) between 1 and 200),
  date date not null,
  start_time time,
  end_time time,
  exam_id uuid,
  note text check (note is null or char_length(note) <= 1000),
  alarm_minutes integer check (alarm_minutes is null or alarm_minutes between 0 and 20160),
  created_by text not null default 'utente' check (created_by in ('utente', 'assistente')),
  created_at timestamptz not null default now(),
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete set null (exam_id),
  check (end_time is null or (start_time is not null and end_time > start_time))
);
create index calendar_events_user_date_idx on public.calendar_events (user_id, date);
create index calendar_events_exam_idx on public.calendar_events (exam_id, user_id);

-- Promemoria automatico il giorno prima dell'appello
alter table public.profiles
  add column exam_reminder_enabled boolean not null default true,
  add column exam_reminder_time time not null default '20:00',
  add column exam_reminder_text text not null default 'Prepara lo zaino: documento d''identità, libretto o badge, penne, calcolatrice'
    check (char_length(exam_reminder_text) between 1 and 500);

alter table public.plan_pins enable row level security;
alter table public.calendar_events enable row level security;
create policy "dati propri" on public.plan_pins for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dati propri" on public.calendar_events for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.plan_pins, public.calendar_events to authenticated;
grant all on public.plan_pins, public.calendar_events to service_role;

-- Feed del calendario: aggiunge orari del piano, eventi e impostazioni dei promemoria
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
      where s.user_id = uid and s.outcome is null and s.date >= today - 30
    ), '[]'::jsonb),
    'deadlines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id, 'title', d.title, 'due_date', d.due_date, 'amount', d.amount, 'note', d.note
      ) order by d.due_date)
      from public.deadlines d
      where d.user_id = uid and d.completed_on is null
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
