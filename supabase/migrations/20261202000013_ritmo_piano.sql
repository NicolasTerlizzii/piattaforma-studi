-- Ritmo per esame nel piano: automatico (disponibilità), N lezioni al giorno o N minuti al giorno
alter table public.plans
  add column pace_mode text not null default 'auto' check (pace_mode in ('auto', 'lezioni', 'ore')),
  add column pace_value smallint check (pace_value between 1 and 720);
