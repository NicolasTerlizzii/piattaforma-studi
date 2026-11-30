import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { todayInZone } from "@/lib/core/dates";
import { addDays } from "@/lib/core/planner";
import { notificationDue, notificationText, type NotificationKind } from "@/lib/core/deadlines";
import { pushConfigured, sendPush } from "@/lib/push";

/**
 * Job giornaliero (Vercel Cron): avvisi push a 30 e 7 giorni dalle scadenze non completate.
 * Ogni avviso parte una volta sola grazie a notifications_sent.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Non autorizzato" }, { status: 401 });
  }
  if (!pushConfigured() || !process.env.SUPABASE_SECRET_KEY) {
    return NextResponse.json({ error: "Variabili VAPID o SUPABASE_SECRET_KEY mancanti" }, { status: 500 });
  }

  const db = createAdminClient();
  const today = todayInZone("Europe/Rome");
  const { data: deadlines, error } = await db
    .from("deadlines")
    .select("id, user_id, title, amount, due_date, completed_on, notifications_sent(kind)")
    .is("completed_on", null)
    .gte("due_date", today)
    .lte("due_date", addDays(today, 30));
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const subsCache = new Map<string, { endpoint: string; p256dh: string; auth: string }[]>();
  let sent = 0;
  let skipped = 0;
  for (const d of deadlines ?? []) {
    const already = new Set((d.notifications_sent ?? []).map((n) => n.kind as NotificationKind));
    const due = notificationDue(d.due_date, today, d.completed_on, already);
    if (!due) continue;

    if (!subsCache.has(d.user_id)) {
      const { data } = await db.from("push_subscriptions").select("endpoint, p256dh, auth").eq("user_id", d.user_id);
      subsCache.set(d.user_id, data ?? []);
    }
    const subs = subsCache.get(d.user_id)!;
    // Si registra prima dell'invio: in caso di doppia esecuzione il vincolo unico evita il doppione
    const { error: insErr } = await db
      .from("notifications_sent")
      .insert(due.record.map((kind) => ({ user_id: d.user_id, deadline_id: d.id, kind })));
    if (insErr) {
      skipped++;
      continue;
    }
    if (!subs.length) continue;
    const text = notificationText(d.title, d.due_date, today, d.amount === null ? null : Number(d.amount));
    const res = await sendPush(subs, { ...text, url: "/amministrazione", tag: `scadenza-${d.id}` });
    sent += res.sent;
    if (res.expired.length) {
      await db.from("push_subscriptions").delete().in("endpoint", res.expired);
      subsCache.set(d.user_id, subs.filter((s) => !res.expired.includes(s.endpoint)));
    }
  }

  return NextResponse.json({ today, checked: deadlines?.length ?? 0, sent, skipped });
}
