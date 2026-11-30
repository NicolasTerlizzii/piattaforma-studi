import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { getProfile, requireUser } from "@/lib/auth";
import { signOut } from "@/app/(auth)/actions";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { WEEKDAYS_SHORT } from "@/lib/core/settings";
import { formatMinutes } from "@/lib/core/time";

export const metadata: Metadata = { title: "Impostazioni" };

const fmtX = (n: number) => `${String(n).replace(".", ",")}x`;

export default async function SettingsPage() {
  const profile = await getProfile();
  const { supabase, email } = await requireUser();
  const { data: availability } = await supabase.from("availability").select("weekday, minutes").order("weekday");
  const byDay = new Map((availability ?? []).map((a) => [a.weekday, a.minutes]));

  return (
    <>
      <PageHeader title="Impostazioni" backHref="/" subtitle={email} />
      <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
        <Card tone="outline">
          <CardTitle className="mb-4">Disponibilità settimanale</CardTitle>
          <ul className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAYS_SHORT.map((d, i) => (
              <li key={d} className="rounded-2xl bg-surface-2 px-1 py-2">
                <p className="text-xs text-muted">{d}</p>
                <p className="mt-1 text-xs font-bold">{byDay.get(i) ? formatMinutes(byDay.get(i)!) : "—"}</p>
              </li>
            ))}
          </ul>
        </Card>
        <Card tone="outline">
          <CardTitle className="mb-4">Studio e pomodoro</CardTitle>
          <dl className="grid grid-cols-2 gap-y-2 text-sm">
            <dt className="text-muted">CFU totali</dt>
            <dd className="font-bold">{profile.total_cfu}</dd>
            <dt className="text-muted">Velocità video</dt>
            <dd className="font-bold">{fmtX(profile.default_speed)}</dd>
            <dt className="text-muted">Coefficiente</dt>
            <dd className="font-bold">{fmtX(profile.default_coefficient)}</dd>
            <dt className="text-muted">Giorni di ripasso</dt>
            <dd className="font-bold">{profile.review_days}</dd>
            <dt className="text-muted">Pomodoro</dt>
            <dd className="font-bold">
              {profile.pomodoro_work}/{profile.pomodoro_short_break}/{profile.pomodoro_long_break} min · ogni {profile.pomodoro_long_every}
            </dd>
          </dl>
        </Card>
      </div>
      <p className="mt-4 text-xs text-muted">La modifica di queste impostazioni arriva con le prossime fasi.</p>
      <form action={signOut} className="mt-6">
        <Button type="submit" variant="outline">
          <LogOut className="size-4" /> Esci
        </Button>
      </form>
    </>
  );
}
