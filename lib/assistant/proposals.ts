/** Azioni proposte dall'assistente: mostrate all'utente e salvate solo dopo la sua conferma */

export type Proposal =
  | {
      kind: "segna_lezioni";
      id: string;
      examId: string;
      examName: string;
      lessons: { id: string; title: string }[];
      mode: "vista" | "minuto";
      progressSec?: number;
    }
  | {
      kind: "durate";
      id: string;
      examId: string;
      examName: string;
      items: { id: string; title: string; durationSec: number }[];
    }
  | {
      kind: "appello_obiettivo";
      id: string;
      examId: string;
      examName: string;
      sessionId: string;
      date: string;
      location: string | null;
    }
  | { kind: "aggiungi_piano"; id: string; examId: string; examName: string }
  | {
      kind: "flashcard";
      id: string;
      examId: string;
      examName: string;
      lessonId: string | null;
      lessonTitle: string | null;
      cards: { front: string; back: string }[];
    };

/** Frase breve per la scheda di conferma e per la cronologia */
export function proposalSummary(p: Proposal): string {
  switch (p.kind) {
    case "segna_lezioni":
      return p.mode === "vista"
        ? `Segnare come ${p.lessons.length === 1 ? "vista 1 lezione" : `viste ${p.lessons.length} lezioni`} di ${p.examName}`
        : `Salvare il minuto raggiunto in "${p.lessons[0]?.title}" (${p.examName})`;
    case "durate":
      return `Inserire la durata di ${p.items.length === 1 ? "1 lezione" : `${p.items.length} lezioni`} di ${p.examName}`;
    case "appello_obiettivo":
      return `Scegliere come obiettivo l'appello di ${p.examName} del ${p.date}${p.location ? ` (${p.location})` : ""}`;
    case "aggiungi_piano":
      return `Aggiungere ${p.examName} al piano di studio`;
    case "flashcard":
      return `Salvare ${p.cards.length} flashcard in ${p.examName}${p.lessonTitle ? ` (${p.lessonTitle})` : ""}`;
  }
}
