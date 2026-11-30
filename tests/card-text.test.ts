import { describe, expect, it } from "vitest";
import { renderCardText } from "@/lib/core/card-text";

describe("renderCardText", () => {
  it("escapa l'HTML", () => {
    const html = renderCardText('<script>alert(1)</script> <img src=x onerror="y">');
    expect(html).not.toContain("<script");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;script&gt;");
  });
  it("grassetto, corsivo, elenchi e a capo", () => {
    expect(renderCardText("**PIL** e *PNL*\nseconda riga")).toBe("<p><strong>PIL</strong> e <em>PNL</em><br>seconda riga</p>");
    expect(renderCardText("Fattori:\n- terra\n- lavoro")).toBe("<p>Fattori:</p><ul><li>terra</li><li>lavoro</li></ul>");
  });
  it("formule con KaTeX, anche con errori di sintassi", () => {
    expect(renderCardText("Elasticità $\\varepsilon = \\frac{dQ}{dP}$")).toContain("katex");
    expect(renderCardText("$$\\frac{1}{$$")).toContain("katex");
    expect(renderCardText("Costa 5\\$")).toBe("<p>Costa 5$</p>");
  });
  it("niente comandi pericolosi dentro le formule", () => {
    expect(renderCardText("$\\href{javascript:alert(1)}{x}$")).not.toContain("javascript:");
  });
});
