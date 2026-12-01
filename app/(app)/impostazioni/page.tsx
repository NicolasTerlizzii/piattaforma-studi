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
import { Exceptions } from "./exceptions";
import { PushManager } from "./push-manager";
import { SettingsForm } from "./settings-form";

export const metadata: Metadata = { title: "Impostazioni" };

export default async function SettingsPage() {
  const profile = await getProfile();
  const { supabase, email } = await requireUser();
  const today = todayInZone(profile.timezone);
  const [availRes, excRes, devicesRes] = await Promise.all([
    supabase.from("availability").select("weekday, minutes").order("weekday"),
    supabase.from("availability_exceptions").select("id, date, minutes, note").gte("date", today).order("date"),
    supabase.from("push_subscriptions").select("id", { count: "exact", head: true }),
  ]);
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
