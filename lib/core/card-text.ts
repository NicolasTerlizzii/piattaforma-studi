import katex from "katex";

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

/** Grassetto e corsivo su testo già escapato */
function inline(s: string) {
  return s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*])\*(?!\s)(.+?)\*(?!\*)/g, "$1<em>$2</em>");
}

/**
 * Formattazione leggera e sicura per le carte: **grassetto**, *corsivo*, elenchi "- ", a capo,
 * formule $…$ e $$…$$ con KaTeX. Tutto il resto viene escapato.
 */
export function renderCardText(text: string): string {
  const math: string[] = [];
  const hold = (html: string) => `\u0000${math.push(html) - 1}\u0000`;
  const render = (expr: string, displayMode: boolean) =>
    katex.renderToString(expr, { displayMode, throwOnError: false, trust: false, strict: "ignore", output: "html" });

  let src = text.replace(/\$\$([\s\S]+?)\$\$/g, (_, e: string) => hold(render(e.trim(), true)));
  src = src.replace(/(^|[^\\])\$([^$\n]+?)\$/g, (_, pre: string, e: string) => pre + hold(render(e.trim(), false)));
  src = src.replace(/\\\$/g, "$");

  const lines = escapeHtml(src).split(/\r?\n/);
  const out: string[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flushList = () => {
    if (list.length) out.push(`<ul>${list.map((li) => `<li>${inline(li)}</li>`).join("")}</ul>`);
    list = [];
  };
  const flushPara = () => {
    if (para.length) out.push(`<p>${para.map(inline).join("<br>")}</p>`);
    para = [];
  };
  for (const line of lines) {
    const item = /^\s*[-•]\s+(.*)$/.exec(line);
    if (item) {
      flushPara();
      list.push(item[1]);
    } else if (!line.trim()) {
      flushList();
      flushPara();
    } else {
      flushList();
      para.push(line);
    }
  }
  flushList();
  flushPara();
  return out.join("").replace(/\u0000(\d+)\u0000/g, (_, n: string) => math[Number(n)]);
}
