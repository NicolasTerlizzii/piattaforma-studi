import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2 } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { isNeonColor } from "@/lib/colors";
import { deleteExam, updateExam } from "../../actions";
import { ExamForm } from "../../_components/exam-form";
import { ConfirmButton } from "../../_components/confirm-button";

export const metadata: Metadata = { title: "Modifica esame" };

export default async function EditExamPage({ params }: PageProps<"/esami/[id]/modifica">) {
  const { id } = await params;
  const { supabase } = await requireUser();
  const { data: exam } = await supabase.from("exams").select("*").eq("id", id).maybeSingle();
  if (!exam) notFound();

  return (
    <>
      <PageHeader title="Modifica esame" backHref={`/esami/${id}`} />
      <ExamForm
        action={updateExam.bind(null, id)}
        submitLabel="Salva modifiche"
        initial={{ ...exam, color: isNeonColor(exam.color) ? exam.color : "yellow" }}
      />
      <form action={deleteExam.bind(null, id)} className="mt-10 max-w-2xl border-t border-line pt-6">
        <p className="mb-3 text-sm text-muted">Elimina l&apos;esame con tutte le sue lezioni, appelli e attività.</p>
        <ConfirmButton message={`Eliminare "${exam.name}"? L'operazione non si può annullare.`}>
          <Trash2 className="size-4" /> Elimina esame
        </ConfirmButton>
      </form>
    </>
  );
}

