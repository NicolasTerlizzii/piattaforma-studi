-- Piattaforma Studi: schema iniziale
-- Ogni tabella appartiene a un utente (user_id) e ha RLS attiva.

-- ───────────────────────── Tipi ─────────────────────────
create type public.exam_status as enum ('da_iniziare', 'in_corso', 'superato');
create type public.session_outcome as enum ('superato', 'non_superato', 'ritirato');
create type public.plan_item_kind as enum ('lezione', 'attivita', 'ripasso');
create type public.timer_mode as enum ('pomodoro', 'libero');
create type public.deadline_category as enum ('tassa', 'isee', 'borsa', 'piano_studi', 'altro');
create type public.notification_kind as enum ('d30', 'd7');

-- ───────────────────────── Profilo ─────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  total_cfu smallint not null default 180 check (total_cfu between 1 and 600),
  default_speed numeric(3,2) not null default 1.00 check (default_speed between 0.5 and 3),
  default_coefficient numeric(3,2) not null default 1.50 check (default_coefficient between 0.5 and 5),
  pomodoro_work smallint not null default 25 check (pomodoro_work between 1 and 180),
  pomodoro_short_break smallint not null default 5 check (pomodoro_short_break between 1 and 60),
  pomodoro_long_break smallint not null default 15 check (pomodoro_long_break between 1 and 120),
  pomodoro_long_every smallint not null default 4 check (pomodoro_long_every between 1 and 12),
  review_days smallint not null default 5 check (review_days between 0 and 60),
  timezone text not null default 'Europe/Rome',
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

-- Crea il profilo alla registrazione
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1)));
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ───────────────────────── Disponibilità ─────────────────────────
-- weekday: 0 = lunedì … 6 = domenica
create table public.availability (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  minutes smallint not null default 0 check (minutes between 0 and 1440),
  primary key (user_id, weekday)
);

create table public.availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  minutes smallint not null default 0 check (minutes between 0 and 1440),
  note text,
  unique (user_id, date)
);

-- ───────────────────────── Esami ─────────────────────────
create table public.exams (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 200),
  cfu smallint not null check (cfu between 1 and 60),
  color text not null default 'yellow' check (color in ('yellow', 'pink', 'green', 'blue')),
  status public.exam_status not null default 'da_iniziare',
  grade smallint check (grade between 18 and 30),
  honors boolean not null default false,
  passed_on date,
  speed numeric(3,2) not null default 1.00 check (speed between 0.5 and 3),
  coefficient numeric(3,2) not null default 1.50 check (coefficient between 0.5 and 5),
  year smallint check (year between 1 and 10),
  semester smallint check (semester between 1 and 3),
  created_at timestamptz not null default now(),
  unique (id, user_id),
  check (honors = false or grade = 30)
);
create index exams_user_id_idx on public.exams (user_id);

create table public.lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null,
  title text not null check (char_length(title) between 1 and 300),
  duration_sec integer not null check (duration_sec between 1 and 86400),
  position integer not null default 0,
  progress_sec integer not null default 0 check (progress_sec >= 0),
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete cascade,
  check (progress_sec <= duration_sec)
);
create index lessons_exam_idx on public.lessons (exam_id, user_id, position);
create index lessons_user_id_idx on public.lessons (user_id);

-- Appelli
create table public.exam_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null,
  date date not null,
  registration_deadline date,
  is_target boolean not null default false,
  outcome public.session_outcome,
  note text,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete cascade
);
create index exam_sessions_exam_idx on public.exam_sessions (exam_id, user_id, date);
create index exam_sessions_user_id_idx on public.exam_sessions (user_id);
create unique index exam_sessions_one_target on public.exam_sessions (exam_id) where is_target;

-- Attività extra (esercizi, letture…)
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null,
  title text not null check (char_length(title) between 1 and 300),
  duration_min integer not null check (duration_min between 1 and 6000),
  position integer not null default 0,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete cascade
);
create index tasks_exam_idx on public.tasks (exam_id, user_id, position);
create index tasks_user_id_idx on public.tasks (user_id);

-- ───────────────────────── Pianificatore ─────────────────────────
create table public.plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null,
  target_session_id uuid,
  review_days smallint not null default 5 check (review_days between 0 and 60),
  study_day_before boolean not null default false,
  share_pct smallint check (share_pct between 1 and 100),
  active boolean not null default true,
  last_recalculated_on date,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete cascade,
  foreign key (target_session_id, user_id) references public.exam_sessions (id, user_id) on delete set null (target_session_id)
);
create unique index plans_one_active_per_exam on public.plans (exam_id) where active;
create index plans_user_id_idx on public.plans (user_id);
create index plans_target_session_idx on public.plans (target_session_id, user_id);

create table public.plan_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  plan_id uuid not null,
  date date not null,
  kind public.plan_item_kind not null,
  lesson_id uuid,
  task_id uuid,
  minutes integer not null check (minutes between 1 and 1440),
  start_sec integer check (start_sec >= 0),
  end_sec integer check (end_sec >= 0),
  position smallint not null default 0,
  completed_at timestamptz,
  foreign key (plan_id, user_id) references public.plans (id, user_id) on delete cascade,
  foreign key (lesson_id, user_id) references public.lessons (id, user_id) on delete cascade,
  foreign key (task_id, user_id) references public.tasks (id, user_id) on delete cascade,
  check (
    (kind = 'lezione' and lesson_id is not null and task_id is null) or
    (kind = 'attivita' and task_id is not null and lesson_id is null) or
    (kind = 'ripasso' and lesson_id is null and task_id is null)
  )
);
create index plan_items_user_date_idx on public.plan_items (user_id, date);
create index plan_items_plan_idx on public.plan_items (plan_id, user_id);
create index plan_items_lesson_idx on public.plan_items (lesson_id, user_id);
create index plan_items_task_idx on public.plan_items (task_id, user_id);

-- ───────────────────────── Timer ─────────────────────────
create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid,
  lesson_id uuid,
  mode public.timer_mode not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_sec integer not null check (duration_sec >= 0),
  pomodoros smallint not null default 0,
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete set null (exam_id),
  foreign key (lesson_id, user_id) references public.lessons (id, user_id) on delete set null (lesson_id),
  check (ended_at >= started_at)
);
create index study_sessions_user_started_idx on public.study_sessions (user_id, started_at desc);
create index study_sessions_exam_idx on public.study_sessions (exam_id, user_id);
create index study_sessions_lesson_idx on public.study_sessions (lesson_id, user_id);

-- ───────────────────────── Amministrazione ─────────────────────────
create table public.deadlines (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  category public.deadline_category not null default 'tassa',
  amount numeric(10,2) check (amount >= 0),
  due_date date not null,
  completed_on date,
  attachment_path text,
  payment_url text,
  note text,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);
create index deadlines_user_due_idx on public.deadlines (user_id, due_date);

-- Scritta solo dal job server (service role): evita avvisi doppi
create table public.notifications_sent (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  deadline_id uuid not null,
  kind public.notification_kind not null,
  sent_at timestamptz not null default now(),
  unique (deadline_id, kind),
  foreign key (deadline_id, user_id) references public.deadlines (id, user_id) on delete cascade
);
create index notifications_sent_user_idx on public.notifications_sent (user_id);
create index notifications_sent_deadline_idx on public.notifications_sent (deadline_id, user_id);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ───────────────────────── RLS ─────────────────────────
alter table public.profiles enable row level security;
alter table public.availability enable row level security;
alter table public.availability_exceptions enable row level security;
alter table public.exams enable row level security;
alter table public.lessons enable row level security;
alter table public.exam_sessions enable row level security;
alter table public.tasks enable row level security;
alter table public.plans enable row level security;
alter table public.plan_items enable row level security;
alter table public.study_sessions enable row level security;
alter table public.deadlines enable row level security;
alter table public.notifications_sent enable row level security;
alter table public.push_subscriptions enable row level security;

create policy "profilo: lettura propria" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profilo: modifica propria" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Stessa policy completa per tutte le tabelle con user_id
do $$
declare t text;
begin
  foreach t in array array[
    'availability', 'availability_exceptions', 'exams', 'lessons', 'exam_sessions',
    'tasks', 'plans', 'plan_items', 'study_sessions', 'deadlines', 'push_subscriptions'
  ] loop
    execute format(
      'create policy "dati propri" on public.%I for all to authenticated
         using (user_id = (select auth.uid()))
         with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

create policy "avvisi: sola lettura propri" on public.notifications_sent
  for select to authenticated using (user_id = (select auth.uid()));

-- ───────────────────────── Storage allegati ─────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('allegati', 'allegati', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy "allegati: lettura propri" on storage.objects
  for select to authenticated
  using (bucket_id = 'allegati' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "allegati: caricamento propri" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'allegati' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "allegati: modifica propri" on storage.objects
  for update to authenticated
  using (bucket_id = 'allegati' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "allegati: eliminazione propri" on storage.objects
  for delete to authenticated
  using (bucket_id = 'allegati' and (storage.foldername(name))[1] = (select auth.uid())::text);
