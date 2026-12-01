import { formatEuro } from "./deadlines";
import { addDays } from "./planner";
import { formatMinutes } from "./time";

/** Calendario iCalendar (RFC 5545): piano di studio, appelli e scadenze */

export type IcsPlanItem = {
  date: string;
  kind: string;
  minutes: number;
  title: string | null;
  exam: string;
  position?: number;
  start_time?: string | null;
};
export type IcsSession = {
  id: string;
  date: string;
  start_time: string | null;
  location: string | null;
  exam: string;
  is_target?: boolean;
  in_plan?: boolean;
};
export type IcsEvent = {
  id: string;
  kind: "studio" | "promemoria" | "impegno";
  title: string;
  date: string;
  start_time: string | null;
  end_time: string | null;
  note: string | null;
  alarm_minutes: number | null;
  exam: string | null;
};
export type IcsReminder = { enabled: boolean; time: string; text: string };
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
  events?: IcsEvent[];
  reminder?: IcsReminder | null;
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

  const toUtc = (date: string, time: string) => zonedToUtc(date, time.slice(0, 5), input.timeZone);
  const plusMinutes = (stamp: string, minutes: number) => utcStamp(new Date(Date.parse(stamp.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, "$1-$2-$3T$4:$5:$6Z")) + minutes * 60_000));
  const itemLabel = (i: IcsPlanItem) => (i.kind === "ripasso" ? "ripasso" : (i.title ?? "attività"));

  // Piano: un evento con orario per ogni attività; se manca l'orario, un riepilogo di tutto il giorno
  const byDay = new Map<string, IcsPlanItem[]>();
  for (const it of input.plan) byDay.set(it.date, [...(byDay.get(it.date) ?? []), it]);
  for (const [date, items] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
    const timed = items.filter((i) => i.start_time);
    timed.forEach((i, idx) => {
      const start = toUtc(date, i.start_time!);
      lines.push(
        "BEGIN:VEVENT",
        `UID:piano-${date}-${i.position ?? idx}@${DOMAIN}`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${start}`,
        `DTEND:${plusMinutes(start, i.minutes)}`,
        `SUMMARY:${escapeText(`📚 ${i.exam} · ${itemLabel(i)}`)}`,
        `DESCRIPTION:${escapeText(`${formatMinutes(i.minutes)} di studio dal piano`)}`,
        "END:VEVENT",
      );
    });
    const untimed = items.filter((i) => !i.start_time);
    if (untimed.length) {
      const total = untimed.reduce((a, i) => a + i.minutes, 0);
      lines.push(
        "BEGIN:VEVENT",
        `UID:piano-${date}@${DOMAIN}`,
        `DTSTAMP:${stamp}`,
        ...allDay(date),
        `SUMMARY:${escapeText(`📚 Studio ${formatMinutes(total)}`)}`,
        `DESCRIPTION:${escapeText(untimed.map((i) => `• ${i.exam}: ${itemLabel(i)} (${formatMinutes(i.minutes)})`).join("\n"))}`,
        "TRANSP:TRANSPARENT",
        "END:VEVENT",
      );
    }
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

  // Eventi creati nell'app o dall'assistente
  const ICON = { studio: "📚", promemoria: "🔔", impegno: "📌" } as const;
  for (const ev of input.events ?? []) {
    lines.push("BEGIN:VEVENT", `UID:evento-${ev.id}@${DOMAIN}`, `DTSTAMP:${stamp}`);
    if (ev.start_time) {
      const start = toUtc(ev.date, ev.start_time);
      const end = ev.end_time ? toUtc(ev.date, ev.end_time) : plusMinutes(start, ev.kind === "promemoria" ? 15 : 60);
      lines.push(`DTSTART:${start}`, `DTEND:${end}`);
    } else {
      lines.push(...allDay(ev.date));
    }
    lines.push(`SUMMARY:${escapeText(`${ICON[ev.kind]} ${ev.title}`)}`);
    const desc = [ev.exam ? `Esame: ${ev.exam}` : null, ev.note].filter(Boolean).join("\n");
    if (desc) lines.push(`DESCRIPTION:${escapeText(desc)}`);
    if (ev.alarm_minutes !== null) {
      // per gli eventi di tutto il giorno l'avviso è riferito alle 9:00
      const trigger = ev.start_time ? `TRIGGER:-PT${ev.alarm_minutes}M` : `TRIGGER:PT${Math.max(0, 9 * 60 - ev.alarm_minutes)}M`;
      lines.push(...alarm(trigger, ev.title));
    }
    lines.push("END:VEVENT");
  }

  // Promemoria automatico il giorno prima dell'appello (obiettivo, o il primo di un esame nel piano)
  if (input.reminder?.enabled) {
    const chosen = new Map<string, IcsSession>();
    for (const s of [...input.sessions].sort((a, b) => a.date.localeCompare(b.date))) {
      const prev = chosen.get(s.exam);
      if (s.is_target) chosen.set(s.exam, s);
      else if (!prev && s.in_plan) chosen.set(s.exam, s);
    }
    const time = input.reminder.time.slice(0, 5);
    for (const s of chosen.values()) {
      const date = addDays(s.date, -1);
      const start = toUtc(date, time);
      lines.push(
        "BEGIN:VEVENT",
        `UID:promemoria-appello-${s.id}@${DOMAIN}`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${start}`,
        `DTEND:${plusMinutes(start, 15)}`,
        `SUMMARY:${escapeText(`🎒 Domani esame di ${s.exam}`)}`,
        `DESCRIPTION:${escapeText(`${input.reminder.text}${s.location ? `\nAula: ${s.location}` : ""}${s.start_time ? `\nOra: ${s.start_time.slice(0, 5)}` : ""}`)}`,
        ...alarm("TRIGGER:PT0M", input.reminder.text),
        "END:VEVENT",
      );
    }
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("\r\n") + "\r\n";
}
