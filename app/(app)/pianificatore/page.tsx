import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ComingSoon } from "@/components/ui/coming-soon";

export const metadata: Metadata = { title: "Pianificatore" };

export default function PlannerPage() {
  return (
    <>
      <PageHeader title="Pianificatore" subtitle="Arriva pronto all'appello" />
      <ComingSoon tone="pink" title="Piano di studio" phase={4}>
        Scegli l&apos;appello obiettivo: l&apos;app distribuisce lezioni e attività sui tuoi giorni liberi, lascia i giorni di
        ripasso finale e ricalcola da sola se resti indietro.
      </ComingSoon>
    </>
  );
}
