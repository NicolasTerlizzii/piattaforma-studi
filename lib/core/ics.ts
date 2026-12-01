import { formatEuro } from "./deadlines";
import { addDays } from "./planner";
import { formatMinutes } from "./time";

/** Calendario iCalendar (RFC 5545): piano di studio, appelli e scadenze */

export type IcsPlanItem = { date: string; kind: string; minutes: number; title: string | null; exam: string };
export type IcsSession = { id: string; date: string; start_time: string | null; location: string | null; exam: string };
export type IcsDeadline = { id: string; title: string; due_date: string; amount: number | null; note: string | null };

const DOMAIN = "piattaforma-studi";

/** Escape del testo (\ ; , e a capo) */
export function escapeText(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
}

/** Spezza le righe oltre 75 byte (UTF-8) senza tagliare un carattere; le continuazioni iniziano con uno spazio */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const ch of line) {
    const size = enc.encode(ch).length;
    const limit = parts.length === 0 ? 75 : 74; // la continuazione ha già lo spazio iniziale
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const compactDate = (iso: string) => iso.replace(/-/g, "");

/** Istante UTC (formato iCalendar "20270128T083000Z") di una data e ora locali nel fuso dato */
export function zonedToUtc(date: string, time: string, timeZone: string): string {
  const [h, m] = time.split(":").map(Number);
  const asUtc = Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h, m);
  // differenza tra l'ora locale e UTC in quell'istante (gestisce ora legale/solare)
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(asUtc));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const localOfAsUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"));
  const offset = localOfAsUtc - asUtc;
  return utcStamp(new Date(asUtc - offset));
}

export function utcStamp(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

function alarm(trigger: string, description: string): string[] {
  return ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${escapeText(description)}`, trigger, "END:VALARM"];
}

export function buildCalendar(input: {
  name: string;
  timeZone: string;
  now: Date;
  plan: IcsPlanItem[];
  sessions: IcsSession[];
  deadlines: IcsDeadline[];
}): string {
  const stamp = utcStamp(input.now);
  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Piattaforma Studi//IT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeText(input.name)}`,
    `X-WR-TIMEZONE:${input.timeZone}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT1H",
    "X-PUBLISHED-TTL:PT1H",
  ];
  const allDay = (date: string) => [`DTSTART;VALUE=DATE:${compactDate(date)}`, `DTEND;VALUE=DATE:${compactDate(addDays(date, 1))}`];

  // Piano: un evento per giorno, senza avvisi
  const byDay = new Map<string, IcsPlanItem[]>();
  for (const it of input.plan) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  for (const [date, items] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
    const total = items.reduce((a, i) => a + i.minutes, 0);
    const description = items
      .map((i) => `• ${i.exam}: ${i.kind === "ripasso" ? "ripasso" : (i.title ?? "attività")} (${formatMinutes(i.minutes)})`)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:piano-${date}@${DOMAIN}`,
      `DTSTAMP:${stamp}`,
      ...allDay(date),
      `SUMMARY:${escapeText(`📚 Studio ${formatMinutes(total)}`)}`,
      `DESCRIPTION:${escapeText(description)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    );
  }

  // Appelli: avviso il giorno prima alle 18 e 1 ora prima
  for (const s of input.sessions) {
    const summary = `🎓 Esame: ${s.exam}`;
    lines.push("BEGIN:VEVENT", `UID:appello-${s.id}@${DOMAIN}`, `DTSTAMP:${stamp}`);
    if (s.start_time) {
      const time = s.start_time.slice(0, 5);
      const start = zonedToUtc(s.date, time, input.timeZone);
      const end = utcStamp(new Date(Date.parse(start.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, "$1-$2-$3T$4:$5:$6Z")) + 2 * 3600_000));
      lines.push(`DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${escapeText(summary)}`);
      if (s.location) lines.push(`LOCATION:${escapeText(s.location)}`);
      lines.push(
        `DESCRIPTION:${escapeText(`Appello di ${s.exam} alle ${time}${s.location ? ` · ${s.location}` : ""}`)}`,
        ...alarm(`TRIGGER;VALUE=DATE-TIME:${zonedToUtc(addDays(s.date, -1), "18:00", input.timeZone)}`, `Domani: esame di ${s.exam}`),
        ...alarm("TRIGGER:-PT1H", `Tra un'ora: esame di ${s.exam}`),
      );
    } else {
      lines.push(...allDay(s.date), `SUMMARY:${escapeText(summary)}`);
      if (s.location) lines.push(`LOCATION:${escapeText(s.location)}`);
      lines.push(...alarm("TRIGGER:-PT6H", `Domani: esame di ${s.exam}`), ...alarm("TRIGGER:PT8H", `Oggi: esame di ${s.exam}`));
    }
    lines.push("END:VEVENT");
  }

  // Scadenze: avviso 7 giorni prima e il giorno stesso, alle 9
  for (const d of input.deadlines) {
    const summary = d.amount !== null ? `💶 ${d.title} · ${formatEuro(d.amount)}` : `📌 ${d.title}`;
    lines.push("BEGIN:VEVENT", `UID:scadenza-${d.id}@${DOMAIN}`, `DTSTAMP:${stamp}`, ...allDay(d.due_date), `SUMMARY:${escapeText(summary)}`);
    if (d.note) lines.push(`DESCRIPTION:${escapeText(d.note)}`);
    lines.push(
      ...alarm("TRIGGER:-P6DT15H", `Tra 7 giorni scade: ${d.title}`),
      ...alarm("TRIGGER:PT9H", `Scade oggi: ${d.title}`),
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
