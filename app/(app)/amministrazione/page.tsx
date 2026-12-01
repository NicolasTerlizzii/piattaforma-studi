import type { Metadata } from "next";
import { getProfile, requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardTitle } from "@/components/ui/card";
import { daysBetween, todayInZone } from "@/lib/core/dates";
import { deadlineLevel, formatEuro, type DeadlineLevel } from "@/lib/core/deadlines";
import { createDeadline } from "./actions";
import { DeadlineForm } from "./deadline-form";
import { DeadlineRow, type DeadlineRowData } from "./deadline-row";

export const metadata: Metadata = { title: "Scadenze" };

const GROUPS: { level: DeadlineLevel; title: string }[] = [
  { level: "scaduta", title: "⚫ Scadute" },
  { level: "urgente", title: "🔴 Entro 7 giorni" },
  { level: "vicina", title: "🟡 Entro 30 giorni" },
  { level: "ok", title: "🟢 Più avanti" },
];

export default async function AdminPage() {
  const profile = await getProfile();
  const { supabase, userId } = await requireUser();
  const today = todayInZone(profile.timezone);

  const { data } = await supabase
    .from("deadlines")
    .select("id, title, category, amount, due_date, completed_on, attachment_path, payment_url, note, in_calendar")
    .order("due_date");

  const rows: DeadlineRowData[] = (data ?? []).map((d) => ({
    ...d,
    amount: d.amount === null ? null : Number(d.amount),
    level: deadlineLevel(d.due_date, today, d.completed_on),
    days: daysBetween(today, d.due_date),
  }));
  const open = rows.filter((r) => r.level !== "completata");
  const history = rows.filter((r) => r.level === "completata").sort((a, b) => b.completed_on!.localeCompare(a.completed_on!));
  const toPay = open.reduce((a, r) => a + (r.amount ?? 0), 0);
  const year = today.slice(0, 4);
  const paidYear = history.filter((r) => r.completed_on!.startsWith(year)).reduce((a, r) => a + (r.amount ?? 0), 0);

  return (
    <>
      <PageHeader title="Scadenze" subtitle="Tasse, ISEE, borse di studio e burocrazia" />
      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3">
            <Card tone="yellow">
              <p className="text-sm font-bold">Da pagare</p>
              <p className="mt-1 text-2xl font-extrabold">{formatEuro(toPay)}</p>
              <p className="text-xs opacity-70">{open.length} scadenze aperte</p>
            </Card>
            <Card tone="green">
              <p className="text-sm font-bold">Pagato nel {year}</p>
              <p className="mt-1 text-2xl font-extrabold">{formatEuro(paidYear)}</p>
              <p className="text-xs opacity-70">{history.length} completate in tutto</p>
            </Card>
          </div>

          {open.length === 0 && <p className="rounded-[var(--radius-card)] border border-line p-5 text-sm text-muted">Nessuna scadenza aperta. Aggiungine una con il modulo.</p>}

          {GROUPS.map(({ level, title }) => {
            const list = open.filter((r) => r.level === level);
            if (!list.length) return null;
            return (
              <section key={level}>
                <h2 className="mb-2 text-sm font-bold text-muted">{title}</h2>
                <ul className="space-y-2">
                  {list.map((d) => (
                    <DeadlineRow key={d.id} d={d} userId={userId} />
                  ))}
                </ul>
              </section>
            );
          })}

          {history.length > 0 && (
            <details className="group">
              <summary className="cursor-pointer text-sm font-bold text-muted hover:text-white">Storico ({history.length})</summary>
              <ul className="mt-3 space-y-2">
                {history.map((d) => (
                  <DeadlineRow key={d.id} d={d} userId={userId} />
                ))}
              </ul>
            </details>
          )}
        </div>

        <aside className="space-y-3">
          <Card tone="outline">
            <CardTitle className="mb-4">Nuova scadenza</CardTitle>
            <DeadlineForm action={createDeadline} submitLabel="Aggiungi" />
          </Card>
          <p className="text-xs text-muted">
            Ti avviso con una notifica 30 e 7 giorni prima di ogni scadenza non completata. Le notifiche si attivano in Impostazioni.
          </p>
        </aside>
      </div>
    </>
  );
}
