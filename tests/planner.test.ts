import { describe, expect, it } from "vitest";
import { addDays, buildUnits, capacityFor, planSchedule, weekdayIndex, type PlanExam } from "@/lib/core/planner";

const lesson = (id: string, min: number) => ({ kind: "lezione" as const, lessonId: id, minutes: min, startSec: 0, endSec: min * 60, estimated: false });

describe("planner helpers", () => {
  it("date e giorni della settimana", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(weekdayIndex("2026-11-30")).toBe(0); // lunedì
    const cap = capacityFor([60, 60, 60, 60, 60, 0, 0], new Map([["2026-12-01", 0]]));
    expect(cap("2026-11-30")).toBe(60);
    expect(cap("2026-12-01")).toBe(0);
    expect(cap("2026-12-05")).toBe(0);
  });

  it("buildUnits salta le completate, parte dal minuto raggiunto e stima le durate mancanti", () => {
    const units = buildUnits(
      [
        { id: "a", duration_sec: 3600, progress_sec: 0, completed_at: "x" },
        { id: "b", duration_sec: 3600, progress_sec: 1800, completed_at: null },
        { id: "c", duration_sec: null, progress_sec: 0, completed_at: null },
      ],
      [{ id: "t", duration_min: 30, completed_at: null }],
      1.5,
      1.5,
      60,
    );
    expect(units).toEqual([
      { kind: "lezione", lessonId: "b", minutes: 30, startSec: 1800, endSec: 3600, estimated: false },
      { kind: "lezione", lessonId: "c", minutes: 60, startSec: null, endSec: null, estimated: true },
      { kind: "attivita", taskId: "t", minutes: 30 },
    ]);
  });
});

describe("planSchedule", () => {
  const base = (units: PlanExam["units"], examDate = "2026-12-10", reviewDays = 2): PlanExam => ({
    planId: "p1",
    examId: "e1",
    examDate,
    reviewDays,
    sharePct: null,
    units,
  });

  it("tempo sufficiente: tutto pianificato prima del ripasso, con ripasso finale", () => {
    const { items, feasibility } = planSchedule({ today: "2026-12-01", capacity: () => 60, exams: [base([lesson("a", 60), lesson("b", 90)])] });
    const lessons = items.filter((i) => i.kind === "lezione");
    expect(lessons.map((i) => [i.date, i.lessonId, i.minutes])).toEqual([
      ["2026-12-01", "a", 60],
      ["2026-12-02", "b", 60],
      ["2026-12-03", "b", 30],
    ]);
    // la lezione spezzata riprende dal secondo giusto
    expect(lessons[1].endSec).toBe(lessons[2].startSec);
    expect(items.filter((i) => i.kind === "ripasso").map((i) => i.date)).toEqual(["2026-12-08", "2026-12-09"]);
    expect(feasibility[0].missingMin).toBe(0);
  });

  it("tempo insufficiente: segnala i minuti mancanti e quanti in più al giorno", () => {
    const { feasibility } = planSchedule({ today: "2026-12-01", capacity: () => 60, exams: [base([lesson("a", 600)], "2026-12-05", 1)] });
    // giorni di studio: 1, 2, 3 dicembre → 180 min
    expect(feasibility[0].scheduledMin).toBe(180);
    expect(feasibility[0].missingMin).toBe(420);
    expect(feasibility[0].extraPerDay).toBe(140);
  });

  it("giorni esclusi e minuti già fatti oggi", () => {
    const cap = capacityFor([60, 60, 60, 60, 60, 60, 60], new Map([["2026-12-02", 0]]));
    const { items } = planSchedule({ today: "2026-12-01", capacity: cap, usedToday: 40, exams: [base([lesson("a", 50)], "2026-12-10", 0)] });
    expect(items.map((i) => [i.date, i.minutes])).toEqual([
      ["2026-12-01", 20],
      ["2026-12-03", 30],
    ]);
  });

  it("più esami: precedenza all'appello più vicino", () => {
    const near = { ...base([lesson("n", 60)], "2026-12-05", 0), planId: "near", examId: "near" };
    const far = { ...base([lesson("f", 60)], "2026-12-20", 0), planId: "far", examId: "far" };
    const { items } = planSchedule({ today: "2026-12-01", capacity: () => 60, exams: [far, near] });
    expect(items[0].planId).toBe("near");
    expect(items[1]).toMatchObject({ planId: "far", date: "2026-12-02" });
  });

  it("quote personalizzate dividono la giornata", () => {
    const a = { ...base([lesson("a", 300)], "2026-12-20", 0), planId: "a", sharePct: 75 };
    const b = { ...base([lesson("b", 300)], "2026-12-25", 0), planId: "b" };
    const { items } = planSchedule({ today: "2026-12-01", capacity: () => 120, exams: [a, b] });
    const day1 = items.filter((i) => i.date === "2026-12-01");
    expect(day1.map((i) => [i.planId, i.minutes])).toEqual([
      ["a", 90],
      ["b", 30],
    ]);
  });

  it("ignora gli appelli già passati", () => {
    expect(planSchedule({ today: "2026-12-01", capacity: () => 60, exams: [base([lesson("a", 10)], "2026-12-01")] }).items).toEqual([]);
  });
});

describe("orari e rinvii", () => {
  const lez = (id: string, min: number, notBefore?: string) => ({ kind: "lezione" as const, lessonId: id, minutes: min, startSec: null, endSec: null, estimated: false, notBefore });
  const exam = (units: PlanExam["units"], over: Partial<PlanExam> = {}): PlanExam => ({ planId: "p", examId: "e", examDate: "2026-12-20", reviewDays: 0, sharePct: null, units, ...over });

  it("orari in sequenza dall'orario d'inizio del giorno", () => {
    const { items } = planSchedule({
      today: "2026-12-01",
      capacity: () => 120,
      startTime: (d) => (d === "2026-12-02" ? "09:00" : "15:00"),
      exams: [exam([lez("a", 60), lez("b", 30), lez("c", 60)])],
    });
    expect(items.slice(0, 2).map((i) => [i.date, i.lessonId, i.startTime])).toEqual([
      ["2026-12-01", "a", "15:00"],
      ["2026-12-01", "b", "16:00"],
    ]);
    // la lezione c si spezza: 30 minuti oggi alle 16:30, il resto domani dalle 9
    expect(items[2]).toMatchObject({ date: "2026-12-01", lessonId: "c", startTime: "16:30", minutes: 30 });
    expect(items[3]).toMatchObject({ date: "2026-12-02", lessonId: "c", startTime: "09:00", minutes: 30 });
  });

  it("oggi riparte dopo i minuti già fatti", () => {
    const { items } = planSchedule({ today: "2026-12-01", capacity: () => 120, usedToday: 45, exams: [exam([lez("a", 60)])] });
    expect(items[0].startTime).toBe("15:45");
  });

  it("lezione rinviata a domani: domani è la prima, oggi si passa alla successiva", () => {
    const { items } = planSchedule({
      today: "2026-12-01",
      capacity: () => 60,
      exams: [exam([lez("a", 60, "2026-12-02"), lez("b", 60), lez("c", 60)])],
    });
    expect(items.map((i) => [i.date, i.lessonId])).toEqual([
      ["2026-12-01", "b"],
      ["2026-12-02", "a"],
      ["2026-12-03", "c"],
    ]);
  });

  it("il rinvio vince anche sull'esame con l'appello più vicino", () => {
    const near = exam([lez("n", 60)], { planId: "near", examId: "near", examDate: "2026-12-10" });
    const far = exam([lez("f", 60, "2026-12-01")], { planId: "far", examId: "far", examDate: "2026-12-30" });
    const { items } = planSchedule({ today: "2026-12-01", capacity: () => 60, exams: [near, far] });
    expect(items[0]).toMatchObject({ date: "2026-12-01", lessonId: "f" });
  });

  it("rinvio oltre la fine dello studio: segnalato come mancante", () => {
    const { feasibility } = planSchedule({ today: "2026-12-01", capacity: () => 60, exams: [exam([lez("a", 60, "2026-12-25")])] });
    expect(feasibility[0].missingMin).toBe(60);
  });
});
