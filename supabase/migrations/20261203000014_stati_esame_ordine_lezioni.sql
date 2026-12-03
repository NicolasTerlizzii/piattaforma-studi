-- Nuovi stati degli esami (Kanban): da preparare → in preparazione → da prenotare → prenotato → sostenuto
create type public.exam_status_v2 as enum ('da_preparare', 'in_preparazione', 'da_prenotare', 'prenotato', 'sostenuto');

alter table public.exams alter column status drop default;
alter table public.exams
  alter column status type public.exam_status_v2
  using (
    case status::text
      when 'da_iniziare' then 'da_preparare'
      when 'in_corso' then 'in_preparazione'
      when 'superato' then 'sostenuto'
    end
  )::public.exam_status_v2;
drop type public.exam_status;
alter type public.exam_status_v2 rename to exam_status;
alter table public.exams alter column status set default 'da_preparare';

-- Riordino delle lezioni in un'unica transazione (RLS valida: security invoker)
create or replace function public.reorder_lessons(p_exam uuid, p_ids uuid[])
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.lessons l
     set position = o.ord - 1
    from unnest(p_ids) with ordinality as o(id, ord)
   where l.id = o.id and l.exam_id = p_exam;
$$;
revoke all on function public.reorder_lessons(uuid, uuid[]) from public, anon;
grant execute on function public.reorder_lessons(uuid, uuid[]) to authenticated;
