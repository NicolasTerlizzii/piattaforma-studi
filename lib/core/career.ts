import type { ExamStatus } from "./exam-status";

export type CareerExam = {
  cfu: number;
  status: ExamStatus;
  kind: "esame" | "idoneita";
  grade: number | null;
  honors: boolean;
};

/** Media ponderata sui CFU: solo esami (non idoneità) superati con voto. La lode vale 30. */
export function weightedAverage(exams: CareerExam[]): number | null {
  let weighted = 0;
  let cfu = 0;
  for (const e of exams) {
    if (e.kind !== "esame" || e.status !== "sostenuto" || e.grade === null) continue;
    weighted += e.grade * e.cfu;
    cfu += e.cfu;
  }
  return cfu === 0 ? null : weighted / cfu;
}

/** Base di laurea in centodecimi: media × 110 / 30 */
export function graduationBase(average: number | null): number | null {
  return average === null ? null : (average * 110) / 30;
}

export type CareerSummary = {
  average: number | null;
  base: number | null;
  earnedCfu: number;
  plannedCfu: number;
  totalCfu: number;
  missingCfu: number;
  passedCount: number;
  examCount: number;
  honorsCount: number;
};

export function careerSummary(exams: CareerExam[], totalCfu: number): CareerSummary {
  const passed = exams.filter((e) => e.status === "sostenuto");
  const earnedCfu = passed.reduce((a, e) => a + e.cfu, 0);
  const average = weightedAverage(exams);
  return {
    average,
    base: graduationBase(average),
    earnedCfu,
    plannedCfu: exams.reduce((a, e) => a + e.cfu, 0),
    totalCfu,
    missingCfu: Math.max(0, totalCfu - earnedCfu),
    passedCount: passed.length,
    examCount: exams.length,
    honorsCount: passed.filter((e) => e.honors).length,
  };
}

/** 20.888… → "20,89" */
export function formatDecimal(n: number | null, digits = 2): string {
  if (n === null) return "—";
  return n.toLocaleString("it-IT", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
