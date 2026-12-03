-- Ordine personale degli esami (Lista e Kanban) e colonne della Lista
alter table public.exams add column position integer not null default 0;

update public.exams e
   set position = o.rn - 1
  from (
    select id, row_number() over (partition by user_id order by year nulls last, created_at) as rn
      from public.exams
  ) o
 where e.id = o.id;

create index exams_user_position_idx on public.exams (user_id, position);

-- Colonne visibili della Lista, nell'ordine scelto (quelle assenti sono nascoste)
alter table public.profiles
  add column exam_list_columns text[] not null default '{anno,stato,lezioni,ore}';

-- Riordino degli esami in un'unica transazione (RLS valida: security invoker)
create or replace function public.reorder_exams(p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.exams e
     set position = o.ord - 1
    from unnest(p_ids) with ordinality as o(id, ord)
   where e.id = o.id;
$$;
revoke all on function public.reorder_exams(uuid[]) from public, anon;
grant execute on function public.reorder_exams(uuid[]) to authenticated;
