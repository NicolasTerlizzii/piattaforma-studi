-- Calendario in abbonamento (Apple/Google Calendar): link segreto per utente
alter table public.profiles add column calendar_token uuid;
create unique index profiles_calendar_token_idx on public.profiles (calendar_token) where calendar_token is not null;

-- Feed: chi conosce il token legge solo i dati di quell'utente (piano, appelli, scadenze aperte).
-- Eseguibile da anon per scelta: i calendari non possono fare login; il token è un UUID casuale e si può rigenerare.
create function public.calendar_feed(p_token uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  uid uuid;
  tz text;
  today date;
begin
  if p_token is null then
    return null;
  end if;
  select id, timezone into uid, tz from public.profiles where calendar_token = p_token;
  if uid is null then
    return null;
  end if;
  today := (now() at time zone tz)::date;

  return jsonb_build_object(
    'timezone', tz,
    'plan', coalesce((
      select jsonb_agg(jsonb_build_object(
        'date', pi.date,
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
        'exam', e.name
      ) order by s.date)
      from public.exam_sessions s
      join public.exams e on e.id = s.exam_id
      where s.user_id = uid and s.outcome is null and s.date >= today - 30
    ), '[]'::jsonb),
    'deadlines', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', d.id,
        'title', d.title,
        'due_date', d.due_date,
        'amount', d.amount,
        'note', d.note
      ) order by d.due_date)
      from public.deadlines d
      where d.user_id = uid and d.completed_on is null
    ), '[]'::jsonb)
  );
end;
$$;

revoke execute on function public.calendar_feed(uuid) from public, authenticated;
grant execute on function public.calendar_feed(uuid) to anon;
