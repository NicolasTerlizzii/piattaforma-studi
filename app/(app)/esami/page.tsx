import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ComingSoon } from "@/components/ui/coming-soon";

export const metadata: Metadata = { title: "Esami" };

export default function ExamsPage() {
  return (
    <>
      <PageHeader title="Esami" subtitle="Il tuo piano di studi" />
      <ComingSoon tone="yellow" title="Esami e videolezioni" phase={2}>
        Aggiungi gli esami con CFU e colore, incolla l&apos;elenco delle videolezioni con le durate, inserisci gli appelli e
        registra i voti per calcolare media e base di laurea.
      </ComingSoon>
    </>
  );
}
