import { describe, expect, it } from "vitest";
import { dropIndex, moveItem } from "@/lib/core/reorder";
import { EXAM_STATUSES, STATUS_LABEL, isExamStatus } from "@/lib/core/exam-status";
import { parseLessonDetails } from "@/lib/core/exam-form";

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe("riordino", () => {
  it("moveItem sposta in avanti e indietro", () => {
    expect(moveItem(["a", "b", "c", "d"], 2, 0)).toEqual(["c", "a", "b", "d"]);
    expect(moveItem(["a", "b", "c", "d"], 0, 3)).toEqual(["b", "c", "d", "a"]);
    expect(moveItem(["a", "b"], 1, 1)).toEqual(["a", "b"]);
    expect(moveItem(["a", "b"], 5, 0)).toEqual(["a", "b"]);
  });
  it("dropIndex segue il centro della riga trascinata", () => {
    const tops = [0, 50, 100, 150];
    const h = [50, 50, 50, 50];
    expect(dropIndex(tops, h, 2, 0)).toBe(2);
    expect(dropIndex(tops, h, 2, -110)).toBe(0); // centro a 15: sopra tutte
    expect(dropIndex(tops, h, 2, -60)).toBe(1); // centro a 65: sotto la prima, sopra la seconda
    expect(dropIndex(tops, h, 0, 160)).toBe(3);
    expect(dropIndex(tops, h, 0, 60)).toBe(1);
  });
});

describe("stati e modifica lezione", () => {
  it("cinque stati nell'ordine del Kanban", () => {
    expect(EXAM_STATUSES.map((s) => STATUS_LABEL[s])).toEqual(["Da preparare", "In preparazione", "Da prenotare", "Prenotato", "Sostenuto"]);
    expect(isExamStatus("prenotato")).toBe(true);
    expect(isExamStatus("superato")).toBe(false);
  });
  it("il titolo si può cambiare, ma non vuoto", () => {
    expect(parseLessonDetails(fd({ title: "Lezione 2 - Il mercato", duration: "45m" }))).toMatchObject({
      ok: true,
      value: { title: "Lezione 2 - Il mercato", durationSec: 2700 },
    });
    expect(parseLessonDetails(fd({ title: "  ", duration: "45m" })).ok).toBe(false);
    expect(parseLessonDetails(fd({ duration: "45m" }))).toMatchObject({ ok: true, value: { title: null } });
  });
});
