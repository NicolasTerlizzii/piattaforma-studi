-- Tipo di attività (esame con voto o idoneità), codice d'ateneo e flag "facoltativo"
create type public.exam_kind as enum ('esame', 'idoneita');

alter table public.exams
  add column code text check (code is null or char_length(code) between 1 and 30),
  add column kind public.exam_kind not null default 'esame',
  add column optional boolean not null default false,
  add constraint exams_idoneita_senza_voto check (kind = 'esame' or (grade is null and honors = false));
