import { describe, expect, it } from "vitest";
import { buildCalendar, escapeText, foldLine, zonedToUtc } from "@/lib/core/ics";

const base = { name: "Piattaforma Studi", timeZone: "Europe/Rome", now: new Date("2026-12-01T10:00:00Z") };
const unfold = (s: string) => s.replace(/\r\n /g, "");

describe("ics: utilità", () => {
  it("escape del testo", () => {
    expect(escapeText("a,b;c\\d\ne")).toBe("a\\,b\\;c\\\\d\\ne");
  });
  it("righe lunghe spezzate a 75 byte senza tagliare i caratteri", () => {
    const line = "DESCRIPTION:" + "è".repeat(60);
    const folded = foldLine(line);
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(unfold(folded)).toBe(line);
    expect(foldLine("SUMMARY:corto")).toBe("SUMMARY:corto");
  });
  it("ora di Roma in UTC, con ora solare e legale", () => {
    expect(zonedToUtc("2027-01-27", "18:00", "Europe/Rome")).toBe("20270127T170000Z");
    expect(zonedToUtc("2027-06-30", "18:00", "Europe/Rome")).toBe("20270630T160000Z");
  });
});

describe("buildCalendar", () => {
  const ics = buildCalendar({
    ...base,
    plan: [
      { date: "2026-12-02", kind: "lezione", minutes: 60, title: "Lezione 1", exam: "Economia politica" },
      { date: "2026-12-02", kind: "ripasso", minutes: 30, title: null, exam: "Marketing" },
    ],
    sessions: [
      { id: "s1", date: "2027-01-28", start_time: "09:30:00", location: "Aula Mendel", exam: "Economia politica" },
      { id: "s2", date: "2027-06-15", start_time: null, location: null, exam: "Marketing" },
    ],
    deadlines: [{ id: "d1", title: "Seconda rata", due_date: "2026-12-04", amount: 450, note: null }],
  });
  const text = unfold(ics);

  it("intestazione e aggiornamento orario", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(text).toContain("REFRESH-INTERVAL;VALUE=DURATION:PT1H");
    expect(text).toContain("X-WR-CALNAME:Piattaforma Studi");
  });
  it("piano: un evento al giorno, senza avvisi", () => {
    expect(text).toContain("UID:piano-2026-12-02@piattaforma-studi");
    expect(text).toContain("SUMMARY:📚 Studio 1h 30m");
    expect(text).toContain("• Economia politica: Lezione 1 (1h)\\n• Marketing: ripasso (30m)");
    const piano = text.split("BEGIN:VEVENT")[1];
    expect(piano).not.toContain("VALARM");
  });
  it("appello con ora: UTC, aula e due avvisi", () => {
    const ev = text.split("BEGIN:VEVENT").find((e) => e.includes("appello-s1"))!;
    expect(ev).toContain("DTSTART:20270128T083000Z");
    expect(ev).toContain("DTEND:20270128T103000Z");
    expect(ev).toContain("LOCATION:Aula Mendel");
    expect(ev).toContain("TRIGGER;VALUE=DATE-TIME:20270127T170000Z");
    expect(ev).toContain("TRIGGER:-PT1H");
  });
  it("appello senza ora: tutto il giorno", () => {
    const ev = text.split("BEGIN:VEVENT").find((e) => e.includes("appello-s2"))!;
    expect(ev).toContain("DTSTART;VALUE=DATE:20270615");
    expect(ev).toContain("TRIGGER:-PT6H");
  });
  it("scadenza: importo e avvisi a 7 giorni e il giorno stesso", () => {
    const ev = text.split("BEGIN:VEVENT").find((e) => e.includes("scadenza-d1"))!;
    // la virgola dei decimali va escapata nel formato iCalendar
    expect(ev).toMatch(/SUMMARY:💶 Seconda rata · 450\\,00\s€/);
    expect(ev).toContain("DTSTART;VALUE=DATE:20261204");
    expect(ev).toContain("TRIGGER:-P6DT15H");
    expect(ev).toContain("TRIGGER:PT9H");
  });
  it("ogni riga rispetta i 75 byte", () => {
    for (const l of ics.split("\r\n")) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});

describe("buildCalendar: orari, eventi e promemoria", () => {
  const ics = buildCalendar({
    ...base,
    plan: [
      { date: "2026-12-02", kind: "lezione", minutes: 60, title: "Lezione 3", exam: "Marketing", position: 0, start_time: "15:00:00" },
      { date: "2026-12-02", kind: "lezione", minutes: 30, title: "Lezione 4", exam: "Marketing", position: 1, start_time: "16:00:00" },
    ],
    sessions: [
      { id: "s1", date: "2027-01-28", start_time: "09:30:00", location: "Aula Mendel", exam: "Economia politica", is_target: true },
      { id: "s2", date: "2027-02-20", start_time: null, location: null, exam: "Economia politica", is_target: false, in_plan: true },
      { id: "s3", date: "2027-01-15", start_time: null, location: null, exam: "Marketing", in_plan: true },
      { id: "s4", date: "2027-01-10", start_time: null, location: null, exam: "Diritto", in_plan: false },
    ],
    deadlines: [],
    events: [
      { id: "e1", kind: "studio", title: "Sessione extra Statistica", date: "2026-12-05", start_time: "10:00:00", end_time: "12:00:00", note: null, alarm_minutes: 30, exam: "Statistica" },
      { id: "e2", kind: "promemoria", title: "Stampa la ricevuta", date: "2026-12-04", start_time: null, end_time: null, note: "pagoPA", alarm_minutes: 0, exam: null },
    ],
    reminder: { enabled: true, time: "20:00:00", text: "Prepara lo zaino: documento e libretto" },
  });
  const text = unfold(ics);
  const ev = (uid: string) => text.split("BEGIN:VEVENT").find((e) => e.includes(uid))!;

  it("piano con orari: un evento per attività, in UTC", () => {
    expect(ev("piano-2026-12-02-0")).toContain("DTSTART:20261202T140000Z");
    expect(ev("piano-2026-12-02-0")).toContain("DTEND:20261202T150000Z");
    expect(ev("piano-2026-12-02-1")).toContain("SUMMARY:📚 Marketing · Lezione 4");
    expect(text).not.toContain("UID:piano-2026-12-02@");
  });
  it("evento con orario e avviso", () => {
    expect(ev("evento-e1")).toContain("DTSTART:20261205T090000Z");
    expect(ev("evento-e1")).toContain("DTEND:20261205T110000Z");
    expect(ev("evento-e1")).toContain("TRIGGER:-PT30M");
    expect(ev("evento-e1")).toContain("Esame: Statistica");
  });
  it("promemoria di tutto il giorno: avviso alle 9", () => {
    expect(ev("evento-e2")).toContain("DTSTART;VALUE=DATE:20261204");
    expect(ev("evento-e2")).toContain("TRIGGER:PT540M");
    expect(ev("evento-e2")).toContain("SUMMARY:🔔 Stampa la ricevuta");
  });
  it("promemoria automatico: appello obiettivo, o il primo degli esami nel piano", () => {
    expect(ev("promemoria-appello-s1")).toContain("DTSTART:20270127T190000Z");
    expect(ev("promemoria-appello-s1")).toContain("Prepara lo zaino: documento e libretto");
    expect(ev("promemoria-appello-s1")).toContain("Aula: Aula Mendel");
    expect(text).not.toContain("promemoria-appello-s2"); // l'obiettivo è s1
    expect(text).toContain("promemoria-appello-s3");
    expect(text).not.toContain("promemoria-appello-s4"); // esame non nel piano e senza obiettivo
  });
  it("promemoria disattivati", () => {
    const off = buildCalendar({ ...base, plan: [], sessions: [{ id: "s1", date: "2027-01-28", start_time: null, location: null, exam: "X", is_target: true }], deadlines: [], reminder: { enabled: false, time: "20:00", text: "x" } });
    expect(off).not.toContain("promemoria-appello");
  });
});
