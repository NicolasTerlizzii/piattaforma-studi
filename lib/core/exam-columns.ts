/** Colonne configurabili della vista Lista degli esami ("Nome esame" è fissa e sempre prima) */
export const EXAM_COLUMNS = ["anno", "cfu", "stato", "lezioni", "ore"] as const;
export type ExamColumn = (typeof EXAM_COLUMNS)[number];

export const DEFAULT_EXAM_COLUMNS: ExamColumn[] = [...EXAM_COLUMNS];

export const COLUMN_LABEL: Record<ExamColumn, string> = {
  anno: "Anno",
  cfu: "CFU",
  stato: "Stato",
  lezioni: "N° videolezioni",
  ore: "Ore di video",
};

const COLUMN_WIDTH: Record<ExamColumn, string> = {
  anno: "4.5rem",
  cfu: "4rem",
  stato: "10.5rem",
  lezioni: "7.5rem",
  ore: "7rem",
};

export function isExamColumn(v: unknown): v is ExamColumn {
  return typeof v === "string" && (EXAM_COLUMNS as readonly string[]).includes(v);
}

/** Colonne valide, senza doppioni, nell'ordine dato (una lista vuota = solo il nome) */
export function parseExamColumns(v: unknown): ExamColumn[] | null {
  if (!Array.isArray(v) || v.length > EXAM_COLUMNS.length * 2) return null;
  const out: ExamColumn[] = [];
  for (const k of v) {
    if (!isExamColumn(k)) return null;
    if (!out.includes(k)) out.push(k);
  }
  return out;
}

/** Come parseExamColumns ma con ripiego sulle colonne predefinite (per dati dal database) */
export function examColumnsOrDefault(v: unknown): ExamColumn[] {
  return parseExamColumns(v) ?? DEFAULT_EXAM_COLUMNS;
}

/** Ordine completo per il pannello: prima le visibili (nel loro ordine), poi le nascoste */
export function columnPanelOrder(visible: readonly ExamColumn[]): { key: ExamColumn; shown: boolean }[] {
  return [
    ...visible.map((key) => ({ key, shown: true })),
    ...EXAM_COLUMNS.filter((k) => !visible.includes(k)).map((key) => ({ key, shown: false })),
  ];
}

/** grid-template-columns per maniglia (facoltativa) + nome + colonne visibili */
export function gridTemplate(columns: readonly ExamColumn[], handle: boolean): string {
  return [...(handle ? ["1.75rem"] : []), "minmax(0,1fr)", ...columns.map((c) => COLUMN_WIDTH[c])].join(" ");
}
