import { getProfile, requireUser } from "@/lib/auth";
import { todayInZone } from "@/lib/core/dates";
import { addDays } from "@/lib/core/planner";
import { formatMinutes } from "@/lib/core/time";

/** Testo sicuro per iCalendar (RFC 5545) */
function esc(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

const compact = (iso: string) => iso.replace(/-/g, "");

/** Piano di studio e appelli come calendario da importare in Google/Apple Calendar */
export async function GET() {
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const today = todayInZone(profile.timezone);

  const [itemsRes, sessionsRes] = await Promise.all([
    supabase
      .from("plan_items")
      .select("date, kind, minutes, lessons(title), tasks(title), plans(exams(name))")
      .gte("date", today)
      .order("date")
      .order("position"),
    supabase.from("exam_sessions").select("id, date, location, start_time, exams(name)").gte("date", today).is("outcome", null),
  ]);

  const stamp = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Piattaforma Studi//IT", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Piano di studio"];

  // Un evento per giorno con l'elenco delle attività
  const byDay = new Map<string, { text: string; minutes: number }[]>();
  for (const i of itemsRes.data ?? []) {
    const title = i.kind === "ripasso" ? "Ripasso" : (i.lessons?.title ?? i.tasks?.title ?? "Attività");
    const list = byDay.get(i.date) ?? [];
    list.push({ text: `${i.plans?.exams?.name ?? ""}: ${title} (${formatMinutes(i.minutes)})`, minutes: i.minutes });
    byDay.set(i.date, list);
  }
  for (const [date, list] of byDay) {
    const total = list.reduce((a, x) => a + x.minutes, 0);
    lines.push(
      "BEGIN:VEVENT",
      `UID:piano-${date}@piattaforma-studi`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${compact(date)}`,
      `DTEND;VALUE=DATE:${compact(addDays(date, 1))}`,
      `SUMMARY:${esc(`📚 Studio ${formatMinutes(total)}`)}`,
      `DESCRIPTION:${esc(list.map((x) => `• ${x.text}`).join("\n"))}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  for (const s of sessionsRes.data ?? []) {
    const name = `🎓 Esame: ${s.exams?.name ?? "appello"}`;
    lines.push("BEGIN:VEVENT", `UID:appello-${s.id}@piattaforma-studi`, `DTSTAMP:${stamp}`);
    if (s.start_time) {
      const [h, m] = s.start_time.split(":");
      const start = `${compact(s.date)}T${h}${m}00`;
      const endH = String(Math.min(23, Number(h) + 2)).padStart(2, "0");
      lines.push(`DTSTART;TZID=Europe/Rome:${start}`, `DTEND;TZID=Europe/Rome:${compact(s.date)}T${endH}${m}00`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compact(s.date)}`, `DTEND;VALUE=DATE:${compact(addDays(s.date, 1))}`);
    }
    lines.push(`SUMMARY:${esc(name)}`);
    if (s.location) lines.push(`LOCATION:${esc(s.location)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");

  return new Response(lines.join("\r\n") + "\r\n", {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="piano-di-studio.ics"',
      "Cache-Control": "no-store",
    },
  });
}
