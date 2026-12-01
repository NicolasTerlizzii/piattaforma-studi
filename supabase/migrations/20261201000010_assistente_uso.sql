-- Uso dell'assistente AI: una riga per messaggio (limite giornaliero e spesa stimata)
create table public.assistant_usage (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  input_tokens integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cache_read_tokens integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0),
  tool_calls smallint not null default 0 check (tool_calls >= 0)
);
create index assistant_usage_user_idx on public.assistant_usage (user_id, created_at);
alter table public.assistant_usage enable row level security;
create policy "dati propri" on public.assistant_usage for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update, delete on public.assistant_usage to authenticated;
grant all on public.assistant_usage to service_role;
