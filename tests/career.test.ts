import { describe, expect, it } from "vitest";
import { careerSummary, formatDecimal, graduationBase, weightedAverage, type CareerExam } from "@/lib/core/career";

const e = (cfu: number, grade: number | null, extra: Partial<CareerExam> = {}): CareerExam => ({
  cfu,
  grade,
  honors: false,
  kind: "esame",
  status: grade === null ? "da_preparare" : "sostenuto",
  ...extra,
});

describe("carriera", () => {
  it("media ponderata del piano reale (20 × 10 CFU, 22 × 8 CFU)", () => {
    const avg = weightedAverage([e(10, 20), e(8, 22), e(10, null)]);
    expect(formatDecimal(avg)).toBe("20,89");
    expect(formatDecimal(graduationBase(avg), 1)).toBe("76,6");
  });
  it("esclude idoneità e esami non superati", () => {
    const avg = weightedAverage([
      e(6, 30),
      e(3, null, { kind: "idoneita", status: "sostenuto" }),
      e(9, 18, { status: "in_preparazione" }),
    ]);
    expect(avg).toBe(30);
  });
  it("nessun voto → media nulla", () => {
    expect(weightedAverage([e(10, null)])).toBeNull();
    expect(formatDecimal(null)).toBe("—");
  });
  it("riepilogo: le idoneità contano nei CFU acquisiti", () => {
    const s = careerSummary([e(10, 20), e(8, 22), e(3, null, { kind: "idoneita", status: "sostenuto" }), e(12, null)], 180);
    expect(s.earnedCfu).toBe(21);
    expect(s.plannedCfu).toBe(33);
    expect(s.missingCfu).toBe(159);
    expect(s.passedCount).toBe(3);
  });
});
