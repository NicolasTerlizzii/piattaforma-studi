-- Flashcard con ripetizione spaziata (SM-2) e storico dei ripassi
create type public.card_state as enum ('nuova', 'in_apprendimento', 'ripasso');
create type public.card_source as enum ('manuale', 'importata', 'ai');

create table public.flashcards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null,
  lesson_id uuid,
  front text not null check (char_length(front) between 1 and 4000),
  back text not null check (char_length(back) between 1 and 4000),
  front_image text check (front_image is null or char_length(front_image) <= 500),
  back_image text check (back_image is null or char_length(back_image) <= 500),
  source public.card_source not null default 'manuale',
  state public.card_state not null default 'nuova',
  due_on date,
  interval_days integer not null default 0 check (interval_days between 0 and 3650),
  ease numeric(4,2) not null default 2.50 check (ease between 1.30 and 5.00),
  reps integer not null default 0 check (reps >= 0),
  lapses integer not null default 0 check (lapses >= 0),
  last_reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, user_id),
  foreign key (exam_id, user_id) references public.exams (id, user_id) on delete cascade,
  foreign key (lesson_id, user_id) references public.lessons (id, user_id) on delete set null (lesson_id)
);
create index flashcards_user_due_idx on public.flashcards (user_id, due_on);
create index flashcards_exam_idx on public.flashcards (exam_id, user_id);
create index flashcards_lesson_idx on public.flashcards (lesson_id, user_id);

create table public.flashcard_reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  card_id uuid not null,
  rating smallint not null check (rating between 1 and 4),
  interval_days integer not null default 0,
  reviewed_at timestamptz not null default now(),
  foreign key (card_id, user_id) references public.flashcards (id, user_id) on delete cascade
);
create index flashcard_reviews_user_idx on public.flashcard_reviews (user_id, reviewed_at);
create index flashcard_reviews_card_idx on public.flashcard_reviews (card_id, user_id);

alter table public.profiles
  add column flashcards_new_per_day smallint not null default 20 check (flashcards_new_per_day between 0 and 500);

alter table public.flashcards enable row level security;
alter table public.flashcard_reviews enable row level security;
create policy "dati propri" on public.flashcards for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dati propri" on public.flashcard_reviews for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.flashcards, public.flashcard_reviews to authenticated;
grant all on public.flashcards, public.flashcard_reviews to service_role;
