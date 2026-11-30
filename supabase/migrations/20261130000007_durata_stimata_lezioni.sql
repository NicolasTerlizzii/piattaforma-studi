-- Durata stimata (minuti di video) per le lezioni senza durata, usata dal pianificatore
alter table public.profiles
  add column default_lesson_minutes smallint not null default 60 check (default_lesson_minutes between 5 and 600);
