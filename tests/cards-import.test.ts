import { describe, expect, it } from "vitest";
import { detectSeparator, parseCardList } from "@/lib/core/cards-import";

describe("parseCardList", () => {
  it("TAB (export di Quizlet e Anki), con tag ignorati", () => {
    const r = parseCardList("PIL\tProdotto interno lordo\nInflazione\tAumento generale dei prezzi\ttag1");
    expect(r.separator).toBe("\t");
    expect(r.cards).toEqual([
      { front: "PIL", back: "Prodotto interno lordo" },
      { front: "Inflazione", back: "Aumento generale dei prezzi" },
    ]);
  });
  it("punto e virgola e barra verticale", () => {
    expect(parseCardList("Domanda 1 ; Risposta 1\nDomanda 2 ; Risposta 2").cards).toHaveLength(2);
    expect(parseCardList("A | B").cards).toEqual([{ front: "A", back: "B" }]);
  });
  it("virgolette con a capo e separatori dentro", () => {
    const r = parseCardList('"Elenca i fattori"\t"- terra\n- lavoro; capitale"\nCosto opportunità\tValore della migliore alternativa');
    expect(r.cards[0]).toEqual({ front: "Elenca i fattori", back: "- terra\n- lavoro; capitale" });
    expect(r.cards).toHaveLength(2);
    expect(r.errors).toEqual([]);
  });
  it("segnala le righe senza risposta con il numero di riga", () => {
    const r = parseCardList("A;B\n\nSolo domanda;\nC;D");
    expect(r.cards).toHaveLength(2);
    expect(r.errors).toEqual([{ line: 3, text: "Solo domanda ;", reason: "Manca la risposta" }]);
  });
  it("senza separatore: errore su ogni riga", () => {
    const r = parseCardList("riga senza risposta");
    expect(r.cards).toEqual([]);
    expect(r.errors[0].line).toBe(1);
    expect(detectSeparator("")).toBeNull();
  });
});
