import Link from "next/link";
import { Card } from "@/components/ui/card";
import { ProgressTrack } from "@/components/ui/progress-track";
import { isNeonColor } from "@/lib/colors";
import { formatShortDate } from "@/lib/core/dates";
import { STATUS_LABEL, type ExamStatus } from "@/lib/core/exam-status";

export type ExamCardData = {
  id: string;
  name: string;
  cfu: number;
  color: string;
  status: ExamStatus;
  kind: "esame" | "idoneita";
  year: number | null;
  optional: boolean;
  grade: number | null;
  honors: boolean;
  progress: number;
  lessonCount: number;
  nextSession: string | null;
};


export function ExamCard({ exam }: { exam: ExamCardData }) {
  const passed = exam.status === "sostenuto";
  const tone = passed ? "outline" : isNeonColor(exam.color) ? exam.color : "yellow";
  return (
    <Link href={`/esami/${exam.id}`} className="group block">
      <Card tone={tone} className="flex h-full flex-col gap-3 transition-transform group-hover:-translate-y-0.5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="text-lg font-bold leading-tight">{exam.name}</h3>
          {passed ? (
            <span className="shrink-0 rounded-full bg-neon-green px-3 py-1 text-sm font-extrabold text-black">
              {exam.kind === "idoneita" ? "Idoneo" : `${exam.grade}${exam.honors ? "L" : ""}`}
            </span>
          ) : (
            <span className="shrink-0 rounded-full bg-black px-2.5 py-1 text-xs font-bold text-white">{exam.cfu} CFU</span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
          <span className={passed ? "text-muted" : "opacity-70"}>{passed ? `${exam.cfu} CFU` : STATUS_LABEL[exam.status]}</span>
          {exam.year && <Badge passed={passed}>{exam.year}° anno</Badge>}
          {exam.kind === "idoneita" && <Badge passed={passed}>Idoneità</Badge>}
          {exam.optional && <Badge passed={passed}>Facoltativo</Badge>}
          {!passed && exam.nextSession && <Badge passed={passed}>Appello {formatShortDate(exam.nextSession)}</Badge>}
        </div>
        {!passed && exam.kind === "esame" && (
          <div className="mt-auto">
            <ProgressTrack value={exam.progress} label={`Avanzamento lezioni di ${exam.name}`} />
            <p className="mt-1.5 text-[11px] font-semibold opacity-70">
              {exam.lessonCount ? `${Math.round(exam.progress * 100)}% delle lezioni` : "Nessuna lezione inserita"}
            </p>
          </div>
        )}
      </Card>
    </Link>
  );
}

function Badge({ children, passed }: { children: React.ReactNode; passed: boolean }) {
  return (
    <span className={passed ? "rounded-full border border-line px-2 text-muted" : "rounded-full bg-black/15 px-2"}>{children}</span>
  );
}
