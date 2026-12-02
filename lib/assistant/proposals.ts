import { formatMinutes } from "@/lib/core/time";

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
    }
  | {
      kind: "sposta";
      id: string;
      examId: string;
      examName: string;
      lessonId: string | null;
      taskId: string | null;
      title: string;
      date: string;
    }
  | { kind: "giorno_libero"; id: string; date: string; minutes: number; startTime: string | null }
  | {
      kind: "evento";
      id: string;
      eventKind: "studio" | "promemoria" | "impegno";
      title: string;
      date: string;
      startTime: string | null;
      endTime: string | null;
      alarmMinutes: number | null;
      note: string | null;
      examId: string | null;
      examName: string | null;
    }
  | { kind: "appello"; id: string; examId: string; examName: string; date: string; startTime: string | null; location: string | null }
  | { kind: "elimina_evento"; id: string; eventId: string; title: string; date: string }
  | {
      kind: "ritmo";
      id: string;
      examId: string;
      examName: string;
      planId: string;
      paceMode: "auto" | "lezioni" | "ore";
      paceValue: number | null;
    }
  | {
      kind: "in_calendario";
      id: string;
      target: "appello" | "scadenza" | "giorno";
      refId: string | null;
      label: string;
      date: string;
      on: boolean;
    };

/** "2026-12-03" → "mer 3 dic" */
export function shortDate(iso: string): string {
  return new Intl.DateTimeFormat("it-IT", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })
    .format(new Date(`${iso}T12:00:00Z`))
    .replace(/\./g, "");
}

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
    case "sposta":
      return `Spostare "${p.title}" (${p.examName}) a ${shortDate(p.date)}`;
    case "giorno_libero":
      return p.minutes === 0
        ? `Rendere ${shortDate(p.date)} un giorno libero e ripianificare`
        : `Studiare solo ${formatMinutes(p.minutes)} ${shortDate(p.date)}${p.startTime ? ` dalle ${p.startTime}` : ""}`;
    case "evento": {
      const what = { studio: "la sessione di studio", promemoria: "il promemoria", impegno: "l'impegno" }[p.eventKind];
      const when = p.startTime ? ` alle ${p.startTime}${p.endTime ? `–${p.endTime}` : ""}` : "";
      return `Aggiungere al calendario ${what} "${p.title}" ${shortDate(p.date)}${when}`;
    }
    case "appello":
      return `Aggiungere l'appello di ${p.examName} ${shortDate(p.date)}${p.startTime ? ` alle ${p.startTime}` : ""}${p.location ? ` (${p.location})` : ""}`;
    case "elimina_evento":
      return `Eliminare "${p.title}" del ${shortDate(p.date)}`;
    case "ritmo":
      return p.paceMode === "lezioni"
        ? `${p.examName}: ${p.paceValue === 1 ? "1 lezione" : `${p.paceValue} lezioni`} al giorno`
        : p.paceMode === "ore"
          ? `${p.examName}: ${formatMinutes(p.paceValue ?? 0)} di studio al giorno`
          : `${p.examName}: ritmo automatico (ore di disponibilità)`;
    case "in_calendario":
      return `${p.on ? "Mettere in calendario" : "Togliere dal calendario"} ${p.label}`;
  }
}
