import type { Metadata } from "next";
import { getProfile } from "@/lib/auth";
import { PageHeader } from "@/components/ui/page-header";
import { createExam } from "../actions";
import { ExamForm } from "../_components/exam-form";

export const metadata: Metadata = { title: "Nuovo esame" };

export default async function NewExamPage() {
  const profile = await getProfile();
  return (
    <>
      <PageHeader title="Nuovo esame" backHref="/esami" />
      <ExamForm
        action={createExam}
        submitLabel="Crea esame"
        initial={{
          name: "",
          code: null,
          cfu: null,
          year: null,
          semester: null,
          kind: "esame",
          optional: false,
          color: "yellow",
          speed: profile.default_speed,
          coefficient: profile.default_coefficient,
        }}
      />
    </>
  );
}
