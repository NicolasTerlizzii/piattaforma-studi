import { describe, expect, it } from "vitest";
import { examProgress, parseLessonList, studyMinutes } from "@/lib/core/lessons";

describe("parseLessonList", () => {
  it("riconosce i formati più comuni", () => {
    const { lessons, errors } = parseLessonList(
      [
        "Lezione 1 - Introduzione 1:32:10",
        "Lezione 2 – Limiti (45:20)",
        "3. Derivate\t1h 10m",
        "Integrali, 52 min",
        "",
        "   Serie numeriche | 2h",
      ].join("\n"),
    );
    expect(errors).toEqual([]);
    expect(lessons).toEqual([
      { title: "Lezione 1 - Introduzione", durationSec: 5530 },
      { title: "Lezione 2 – Limiti", durationSec: 2720 },
      { title: "3. Derivate", durationSec: 4200 },
      { title: "Integrali", durationSec: 3120 },
      { title: "Serie numeriche", durationSec: 7200 },
    ]);
  });
  it("accetta righe con il solo titolo e segnala le durate non valide", () => {
    const { lessons, errors } = parseLessonList("Lezione 1 1:00:00\nSolo titolo\nLezione 3 0:00");
    expect(lessons).toEqual([
      { title: "Lezione 1", durationSec: 3600 },
      { title: "Solo titolo", durationSec: null },
    ]);
    expect(errors.map((e) => e.line)).toEqual([3]);
  });
  it("usa un titolo di ripiego se la riga è solo una durata", () => {
    expect(parseLessonList("1:15:00").lessons[0].title).toBe("Lezione 1");
  });
});

describe("avanzamento", () => {
  it("conta lezioni completate e minuto raggiunto", () => {
    const p = examProgress([
      { duration_sec: 3600, progress_sec: 0, completed_at: "2026-11-30T10:00:00Z" },
      { duration_sec: 3600, progress_sec: 1800, completed_at: null },
      { duration_sec: 1800, progress_sec: 0, completed_at: null },
    ]);
    expect(p.watchedSec).toBe(5400);
    expect(p.remainingSec).toBe(3600);
    expect(p.ratio).toBeCloseTo(0.6);
    expect(p.completedCount).toBe(1);
  });
  it("senza durate l'avanzamento è sul numero di lezioni", () => {
    const p = examProgress([
      { duration_sec: null, progress_sec: 0, completed_at: "2026-11-30T10:00:00Z" },
      { duration_sec: null, progress_sec: 0, completed_at: null },
      { duration_sec: 1800, progress_sec: 0, completed_at: null },
      { duration_sec: null, progress_sec: 0, completed_at: null },
    ]);
    expect(p.byCount).toBe(true);
    expect(p.ratio).toBe(0.25);
    expect(p.missingDuration).toBe(3);
    expect(p.missingDurationOpen).toBe(2);
    expect(p.remainingSec).toBe(1800);
  });
  it("lezioni vuote → 0", () => {
    expect(examProgress([]).ratio).toBe(0);
  });
  it("studio stimato: 60 min a 1,5x con coefficiente 1,5 → 60 min", () => {
    expect(studyMinutes(3600, 1.5, 1.5)).toBe(60);
    expect(studyMinutes(3600, 1, 2)).toBe(120);
  });
});
