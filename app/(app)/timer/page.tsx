import type { Metadata } from "next";
import { PageHeader } from "@/components/ui/page-header";
import { ComingSoon } from "@/components/ui/coming-soon";

export const metadata: Metadata = { title: "Timer" };

export default function TimerPage() {
  return (
    <>
      <PageHeader title="Timer" subtitle="Pomodoro o cronometro libero" />
      <ComingSoon tone="blue" title="Timer pomodoro" phase={3}>
        Avvia un pomodoro collegato a un esame o a una lezione. Il tempo resta corretto anche se chiudi la pagina, e a fine
        sessione puoi segnare la lezione come vista o il minuto a cui sei arrivato.
      </ComingSoon>
    </>
  );
}
