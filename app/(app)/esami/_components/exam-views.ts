import { formatDuration } from "@/lib/core/time";
import type { ExamStatus } from "@/lib/core/exam-status";

/** Dati di un esame per le viste Kanban e Lista */
export type ViewExam = {
  id: string;
  name: string;
  cfu: number;
  color: string;
  status: ExamStatus;
  kind: "esame" | "idoneita";
  year: number | null;
  grade: number | null;
  honors: boolean;
  nextSession: string | null;
  progress: number;
  lessonCount: number;
  /** somma delle durate dei video (secondi) */
  videoSec: number;
};

export const VIEWS = [
  { key: "schede", label: "Schede" },
  { key: "kanban", label: "Kanban" },
  { key: "lista", label: "Lista" },
] as const;
export type ExamView = (typeof VIEWS)[number]["key"];

/** "14h 30m" / "45m" / "—" */
export const formatVideo = (sec: number) => (sec > 0 ? formatDuration(sec) : "—");
