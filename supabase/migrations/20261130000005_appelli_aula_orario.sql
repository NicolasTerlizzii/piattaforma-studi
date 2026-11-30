-- Aula/sede e orario dell'appello (es. "Aula Mendel" alle 09:30)
alter table public.exam_sessions
  add column location text check (location is null or char_length(location) between 1 and 120),
  add column start_time time;
