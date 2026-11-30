import { describe, expect, it } from "vitest";
import { parseOnboarding } from "@/lib/core/settings";

function form(overrides: Record<string, string> = {}) {
  const base: Record<string, string> = {
    displayName: "Nicolas",
    totalCfu: "180",
    defaultSpeed: "1.5",
    defaultCoefficient: "1,5",
    reviewDays: "5",
    pomodoroWork: "25",
    pomodoroShortBreak: "5",
    pomodoroLongBreak: "15",
    pomodoroLongEvery: "4",
    ...Object.fromEntries([120, 90, 120, 90, 60, 240, 0].map((m, i) => [`availability_${i}`, String(m)])),
  };
  const fd = new FormData();
  for (const [k, v] of Object.entries({ ...base, ...overrides })) fd.set(k, v);
  return fd;
}

describe("parseOnboarding", () => {
  it("accetta dati validi (anche con virgola decimale)", () => {
    const r = parseOnboarding(form());
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.availability).toEqual([120, 90, 120, 90, 60, 240, 0]);
      expect(r.value.defaultCoefficient).toBe(1.5);
    }
  });
  it("rifiuta una settimana senza disponibilità", () => {
    const zero = Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`availability_${i}`, "0"]));
    expect(parseOnboarding(form(zero)).ok).toBe(false);
  });
  it("rifiuta valori fuori dai limiti del database", () => {
    expect(parseOnboarding(form({ defaultSpeed: "4" })).ok).toBe(false);
    expect(parseOnboarding(form({ totalCfu: "0" })).ok).toBe(false);
    expect(parseOnboarding(form({ availability_2: "1500" })).ok).toBe(false);
    expect(parseOnboarding(form({ displayName: " " })).ok).toBe(false);
  });
});
