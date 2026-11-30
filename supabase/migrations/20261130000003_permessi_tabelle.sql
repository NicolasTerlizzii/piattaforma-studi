-- I nuovi progetti Supabase non concedono più in automatico i privilegi sulle tabelle
-- ai ruoli dell'API: li diamo in modo esplicito. Le policy RLS restano il filtro per utente.
-- Nessun accesso per "anon" (utenti non loggati).

grant select, update on public.profiles to authenticated;

grant select, insert, update, delete on
  public.availability,
  public.availability_exceptions,
  public.exams,
  public.lessons,
  public.exam_sessions,
  public.tasks,
  public.plans,
  public.plan_items,
  public.study_sessions,
  public.deadlines,
  public.push_subscriptions
to authenticated;

grant select on public.notifications_sent to authenticated;

-- Il job delle notifiche (chiave segreta) legge scadenze/iscrizioni e registra gli avvisi
grant select, insert, update, delete on all tables in schema public to service_role;
