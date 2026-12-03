/** Stati di un esame, nell'ordine delle colonne del Kanban */
export const EXAM_STATUSES = ["da_preparare", "in_preparazione", "da_prenotare", "prenotato", "sostenuto"] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

export const STATUS_LABEL: Record<ExamStatus, string> = {
  da_preparare: "Da preparare",
  in_preparazione: "In preparazione",
  da_prenotare: "Da prenotare",
  prenotato: "Prenotato",
  sostenuto: "Sostenuto",
};

export function isExamStatus(v: unknown): v is ExamStatus {
  return typeof v === "string" && (EXAM_STATUSES as readonly string[]).includes(v);
}

export const isPassed = (s: ExamStatus) => s === "sostenuto";
