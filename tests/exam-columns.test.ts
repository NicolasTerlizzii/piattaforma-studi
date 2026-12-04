import { describe, expect, it } from "vitest";
import { columnPanelOrder, examColumnsOrDefault, gridTemplate, parseExamColumns } from "@/lib/core/exam-columns";
import { mergeOrder } from "@/lib/core/reorder";

describe("parseExamColumns", () => {
  it("accetta un ordine qualsiasi delle colonne note", () => {
    expect(parseExamColumns(["ore", "lezioni", "stato"])).toEqual(["ore", "lezioni", "stato"]);
  });
  it("permette la lista vuota (solo il nome)", () => {
    expect(parseExamColumns([])).toEqual([]);
  });
  it("toglie i doppioni", () => {
    expect(parseExamColumns(["anno", "anno", "ore"])).toEqual(["anno", "ore"]);
  });
  it("rifiuta chiavi sconosciute o valori non validi", () => {
    expect(parseExamColumns(["anno", "voto"])).toBeNull();
    expect(parseExamColumns("anno")).toBeNull();
    expect(parseExamColumns([1])).toBeNull();
  });
  it("ripiega sulle colonne predefinite", () => {
    expect(examColumnsOrDefault(null)).toEqual(["anno", "cfu", "stato", "lezioni", "ore"]);
  });
  it("accetta la colonna CFU", () => {
    expect(parseExamColumns(["cfu"])).toEqual(["cfu"]);
  });
});

describe("columnPanelOrder", () => {
  it("mette le visibili prima e le nascoste dopo", () => {
    expect(columnPanelOrder(["ore", "stato"])).toEqual([
      { key: "ore", shown: true },
      { key: "stato", shown: true },
      { key: "anno", shown: false },
      { key: "cfu", shown: false },
      { key: "lezioni", shown: false },
    ]);
  });
});

describe("gridTemplate", () => {
  it("costruisce le colonne nell'ordine scelto", () => {
    expect(gridTemplate(["ore", "anno"], false)).toBe("minmax(0,1fr) 7rem 4.5rem");
    expect(gridTemplate([], true)).toBe("1.75rem minmax(0,1fr)");
    expect(gridTemplate(["anno", "cfu"], false)).toBe("minmax(0,1fr) 4.5rem 4rem");
  });
});

describe("mergeOrder", () => {
  it("riordina i visibili lasciando i nascosti al loro posto", () => {
    // a b c d e, visibili b d e → riordinati e b d
    expect(mergeOrder(["a", "b", "c", "d", "e"], ["e", "b", "d"])).toEqual(["a", "e", "c", "b", "d"]);
  });
  it("senza filtro restituisce il nuovo ordine", () => {
    expect(mergeOrder(["a", "b", "c"], ["c", "a", "b"])).toEqual(["c", "a", "b"]);
  });
});
