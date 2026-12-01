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
