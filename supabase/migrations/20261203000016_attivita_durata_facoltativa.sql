-- Le attività possono non avere un tempo: restano fuori dal piano, solo da spuntare
alter table public.tasks alter column duration_min drop not null;
