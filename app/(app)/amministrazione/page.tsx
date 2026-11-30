import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ComingSoon } from "@/components/ui/coming-soon";

export const metadata: Metadata = { title: "Scadenze" };

export default function AdminPage() {
  return (
    <>
      <PageHeader title="Scadenze" subtitle="Tasse, ISEE, borse di studio e altro" />
      <ComingSoon tone="green" title="Amministrazione" phase={5}>
        Segna tasse e scadenze con importo e data. Ricevi un avviso 30 e 7 giorni prima se non sono ancora pagate, e
        conserva le ricevute in PDF.
      </ComingSoon>
    </>
  );
}
