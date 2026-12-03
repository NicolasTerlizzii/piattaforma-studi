import { describe, expect, it } from "vitest";
import { parseExamForm, parseLessonDetails, parseLessonForm, parseOutcomeForm, parseProgress, parseSessionForm, parseTaskForm } from "@/lib/core/exam-form";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  Object.entries(o).forEach(([k, v]) => f.set(k, v));
  return f;
};

describe("moduli esami", () => {
  const base = { name: "Marketing", cfu: "10", color: "yellow", speed: "1,5", coefficient: "1.5", year: "2" };
  it("esame valido", () => {
    const r = parseExamForm(fd({ ...base, optional: "on", code: "2982" }));
    expect(r).toMatchObject({ ok: true, value: { cfu: 10, speed: 1.5, optional: true, code: "2982", kind: "esame", year: 2 } });
  });
  it("esame non valido", () => {
    expect(parseExamForm(fd({ ...base, cfu: "0" })).ok).toBe(false);
    expect(parseExamForm(fd({ ...base, color: "red" })).ok).toBe(false);
    expect(parseExamForm(fd({ ...base, name: "" })).ok).toBe(false);
  });
  it("appello: iscrizione prima della data", () => {
    expect(parseSessionForm(fd({ date: "2027-01-20", registrationDeadline: "2027-01-10", isTarget: "on" }))).toMatchObject({
      ok: true,
      value: { isTarget: true },
    });
    expect(parseSessionForm(fd({ date: "2027-01-20", registrationDeadline: "2027-01-25" })).ok).toBe(false);
    expect(parseSessionForm(fd({ date: "2027-01-28", location: "Aula Mendel", startTime: "09:30" }))).toMatchObject({
      ok: true,
      value: { location: "Aula Mendel", startTime: "09:30" },
    });
    expect(parseSessionForm(fd({ date: "2027-01-28", startTime: "25:00" })).ok).toBe(false);
  });
  it("attività in minuti", () => {
    expect(parseTaskForm(fd({ title: "Esercizi cap. 3", duration: "3h" }))).toMatchObject({ ok: true, value: { durationMin: 180 } });
    expect(parseTaskForm(fd({ title: "Esercizi cap. 3", duration: "90m" }))).toMatchObject({ ok: true, value: { durationMin: 90 } });
    // tempo facoltativo
    expect(parseTaskForm(fd({ title: "Ripassare formule", duration: "" }))).toMatchObject({ ok: true, value: { durationMin: null } });
    expect(parseTaskForm(fd({ title: "Ripassare formule" }))).toMatchObject({ ok: true, value: { durationMin: null } });
    expect(parseTaskForm(fd({ title: "Ripassare formule", duration: "abc" })).ok).toBe(false);
  });
  it("esito", () => {
    expect(parseOutcomeForm(fd({ date: "2027-01-20", grade: "30", honors: "on" }), "esame").ok).toBe(true);
    expect(parseOutcomeForm(fd({ date: "2027-01-20", grade: "28", honors: "on" }), "esame").ok).toBe(false);
    expect(parseOutcomeForm(fd({ date: "2027-01-20", grade: "17" }), "esame").ok).toBe(false);
    expect(parseOutcomeForm(fd({ date: "2027-01-20" }), "idoneita")).toMatchObject({ ok: true, value: { passed: true, grade: null } });
    expect(parseOutcomeForm(fd({ date: "2027-01-20", result: "non_superato" }), "esame")).toMatchObject({ ok: true, value: { passed: false } });
  });
  it("lezione: durata facoltativa", () => {
    expect(parseLessonForm(fd({ title: "Il mercato" }))).toMatchObject({ ok: true, value: { durationSec: null } });
    expect(parseLessonForm(fd({ title: "Il mercato", duration: "45m" }))).toMatchObject({ ok: true, value: { durationSec: 2700 } });
    expect(parseLessonForm(fd({ title: "Il mercato", duration: "xx" })).ok).toBe(false);
  });
  it("dettagli lezione: il minuto richiede la durata", () => {
    expect(parseLessonDetails(fd({ duration: "45m", progress: "20" }))).toMatchObject({ ok: true, value: { durationSec: 2700, progressSec: 1200 } });
    expect(parseLessonDetails(fd({ progress: "20" })).ok).toBe(false);
    expect(parseLessonDetails(fd({ duration: "" }))).toMatchObject({ ok: true, value: { durationSec: null, progressSec: 0 } });
  });
  it("minuto raggiunto", () => {
    expect(parseProgress("40", 3600)).toBe(2400);
    expect(parseProgress("0:40:00", 3600)).toBe(2400);
    expect(parseProgress("2h", 3600)).toBe(3600);
    expect(parseProgress("0", 3600)).toBe(0);
    expect(parseProgress("abc", 3600)).toBeNull();
  });
});
