import { describe, expect, it } from "vitest";
import { daysBetween, formatShortDate, relativeDays, todayInZone } from "@/lib/core/dates";

describe("date", () => {
  it("todayInZone usa il fuso dell'utente", () => {
    // 23:30 UTC del 30/11 è già il 1/12 a Roma
    const now = new Date("2026-11-30T23:30:00Z");
    expect(todayInZone("Europe/Rome", now)).toBe("2026-12-01");
    expect(todayInZone("UTC", now)).toBe("2026-11-30");
  });
  it("daysBetween attraversa mesi e cambio d'ora", () => {
    expect(daysBetween("2026-11-30", "2026-12-03")).toBe(3);
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(daysBetween("2026-12-03", "2026-11-30")).toBe(-3);
  });
  it("formatShortDate e relativeDays", () => {
    expect(formatShortDate("2026-12-03")).toBe("3 dic");
    expect(relativeDays(0)).toBe("oggi");
    expect(relativeDays(1)).toBe("domani");
    expect(relativeDays(18)).toBe("tra 18 giorni");
  });
});
