import type { Metadata } from "next";
import Link from "next/link";
import { BarChart3, Download, LogOut } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { todayInZone } from "@/lib/core/dates";
import { headers } from "next/headers";
import { CalendarFeed } from "./calendar-feed";
import { aiConfigured } from "@/lib/anthropic";
import { DAILY_MESSAGE_LIMIT } from "@/lib/assistant/config";
import { formatDollars, totalCost } from "@/lib/assistant/cost";
import { startOfDayIso } from "@/lib/flashcards";
import { Exceptions } from "./exceptions";
import { ReminderSettings } from "./reminder-settings";
import { PushManager } from "./push-manager";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Impostazioni" };

export default async function SettingsPage() {
  const profile = await getProfile();
  const { supabase, email } = await requireUser();
  const today = todayInZone(profile.timezone);
  const monthStart = `${today.slice(0, 8)}01`;
  const [availRes, excRes, devicesRes, usageRes] = await Promise.all([
    supabase.from("availability").select("weekday, minutes, start_time").order("weekday"),
    supabase.from("availability_exceptions").select("id, date, minutes, note, start_time").gte("date", today).order("date"),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }),
    supabase
      .from("assistant_usage")
      .select("created_at, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens")
      .gte("created_at", startOfDayIso(monthStart, profile.timezone)),
  ]);
  const usage = usageRes.data ?? [];
  const todayStart = startOfDayIso(today, profile.timezone);
  const usedToday = usage.filter((u) => u.created_at >= todayStart).length;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "piattaforma-studi.vercel.app";
  const byDay = new Map((availRes.data ?? []).map((a) => [a.weekday, a.minutes]));

  return (
    <>
      <PageHeader title="Impostazioni" backHref="/" subtitle={email} />
      <div className="space-y-4">
        <SettingsForm
          initial={{
            displayName: profile.display_name ?? "",
            totalCfu: profile.total_cfu,
            availability: Array.from({ length: 7 }, (_, i) => byDay.get(i) ?? 0),
            startTimes: Array.from({ length: 7 }, (_, i) => (availRes.data?.find((a) => a.weekday === i)?.start_time ?? "15:00").slice(0, 5)),
            speed: Number(profile.default_speed),
            coefficient: Number(profile.default_coefficient),
            reviewDays: profile.review_days,
            lessonMinutes: profile.default_lesson_minutes,
            newCardsPerDay: profile.flashcards_new_per_day,
            pomodoro: { work: profile.pomodoro_work, short: profile.pomodoro_short_break, long: profile.pomodoro_long_break, every: profile.pomodoro_long_every },
          }}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <Exceptions items={excRes.data ?? []} today={today} />
          <PushManager devices={devicesRes.count ?? 0} />
          <CalendarFeed token={profile.calendar_token} host={host} />
          <ReminderSettings enabled={profile.exam_reminder_enabled} time={profile.exam_reminder_time.slice(0, 5)} text={profile.exam_reminder_text} />
          <Card tone="outline" className="space-y-3">
            <CardTitle>Assistente AI</CardTitle>
            {aiConfigured() ? (
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-muted">Messaggi oggi</dt>
                <dd className="font-bold">
                  {usedToday} / {DAILY_MESSAGE_LIMIT}
                </dd>
                <dt className="text-muted">Messaggi questo mese</dt>
                <dd className="font-bold">{usage.length}</dd>
                <dt className="text-muted">Spesa stimata del mese</dt>
                <dd className="font-bold">{formatDollars(totalCost(usage))}</dd>
              </dl>
            ) : (
              <p className="text-sm text-muted">Non attivo: manca la chiave API di Anthropic su Vercel.</p>
            )}
            <p className="text-xs text-muted">
              Usa Claude Haiku (circa 0,001–0,003 $ a messaggio). Per sicurezza imposta un limite di spesa mensile su console.anthropic.com → Limits.
            </p>
          </Card>
          <Card tone="outline" className="space-y-3">
            <CardTitle>I tuoi dati</CardTitle>
            <p className="text-sm text-muted">Scarica una copia di esami, lezioni, piano, sessioni e scadenze in formato JSON.</p>
            <div className="flex flex-wrap gap-2">
              <a href="/impostazioni/backup.json" className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-black hover:bg-white/90">
                <Download className="size-4" /> Scarica backup
              </a>
              <Link href="/statistiche" className="inline-flex h-10 items-center gap-2 rounded-full border border-line px-4 text-sm font-bold hover:bg-surface-2">
                <BarChart3 className="size-4" /> Statistiche
              </Link>
            </div>
          </Card>
        </div>
      </div>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="outline">
          <LogOut className="size-4" /> Esci
        </Button>
      </form>
    </>
  );
}
