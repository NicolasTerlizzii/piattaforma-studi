import { describe, expect, it } from "vitest";
import { formatDollars, totalCost, usageCost } from "@/lib/assistant/cost";
import { trimHistory } from "@/lib/assistant/history";
import { resolveExam } from "@/lib/assistant/resolve";

const exams = [
  { id: "1", name: "Economia politica", code: "2981" },
  { id: "2", name: "Economia aziendale I", code: "2570" },
  { id: "3", name: "Economia aziendale II", code: "1234" },
  { id: "4", name: "Marketing", code: "2982" },
  { id: "5", name: "Digital marketing", code: "2975" },
  { id: "6", name: "Impresa, diritti umani e sostenibilità", code: "2978" },
];

describe("resolveExam", () => {
  it("nomi parziali, abbreviati e senza accenti", () => {
    expect(resolveExam("eco politica", exams)).toEqual({ exam: exams[0] });
    expect(resolveExam("diritti umani", exams)).toEqual({ exam: exams[5] });
    expect(resolveExam("sostenibilita", exams)).toEqual({ exam: exams[5] });
  });
  it("codice o id", () => {
    expect(resolveExam("2982", exams)).toEqual({ exam: exams[3] });
    expect(resolveExam("5", exams)).toEqual({ exam: exams[4] });
  });
  it("nome esatto vince sui simili", () => {
    expect(resolveExam("Marketing", exams)).toEqual({ exam: exams[3] });
  });
  it("ambiguo: restituisce i candidati", () => {
    const r = resolveExam("economia aziendale", exams);
    expect("candidates" in r && r.candidates.map((e) => e.id)).toEqual(["2", "3"]);
  });
  it("nessuna corrispondenza", () => {
    expect(resolveExam("astrofisica", exams)).toEqual({ none: true });
  });
});

describe("costi", () => {
  it("prezzi di Haiku 5.5", () => {
    expect(usageCost({ input_tokens: 1_000_000, output_tokens: 0, cache_read_tokens: 0, cache_write_tokens: 0 })).toBeCloseTo(0.1);
    expect(usageCost({ input_tokens: 8000, output_tokens: 500, cache_read_tokens: 0, cache_write_tokens: 0 })).toBeCloseTo(0.00105);
    expect(totalCost([])).toBe(0);
  });
  it("formato", () => {
    expect(formatDollars(0.0004)).toBe("< 0,001 $");
    expect(formatDollars(0.0123)).toBe("0,012 $");
    expect(formatDollars(1.5)).toBe("1,50 $");
  });
});

describe("trimHistory", () => {
  it("tiene gli ultimi scambi, inizia e finisce con l'utente", () => {
    const msgs = [
      { role: "assistant" as const, content: "Ciao!" },
      { role: "user" as const, content: "a" },
      { role: "assistant" as const, content: "b" },
      { role: "user" as const, content: "c" },
      { role: "assistant" as const, content: "d" },
      { role: "user" as const, content: "e" },
    ];
    expect(trimHistory(msgs, 2)).toEqual([
      { role: "user", content: "c" },
      { role: "assistant", content: "d" },
      { role: "user", content: "e" },
    ]);
    expect(trimHistory(msgs, 10)[0]).toEqual({ role: "user", content: "a" });
  });
  it("unisce messaggi consecutivi e scarta i vuoti", () => {
    expect(
      trimHistory(
        [
          { role: "user", content: "x" },
          { role: "user", content: "y" },
          { role: "assistant", content: " " },
        ],
        3,
      ),
    ).toEqual([{ role: "user", content: "x\n\ny" }]);
  });
});
