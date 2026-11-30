-- La durata di una videolezione può essere inserita in un secondo momento
alter table public.lessons alter column duration_sec drop not null;
