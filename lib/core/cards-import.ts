export type ParsedCard = { front: string; back: string };
export type CardParseError = { line: number; text: string; reason: string };

const SEPARATORS = ["\t", ";", "|"] as const;
export type Separator = (typeof SEPARATORS)[number];
export const SEPARATOR_LABEL: Record<Separator, string> = { "\t": "tabulazione", ";": "punto e virgola", "|": "barra verticale" };

const MAX_LEN = 4000;

/** Separatore più usato nelle righe non vuote (TAB vince se presente: è l'export di Quizlet e Anki) */
export function detectSeparator(text: string): Separator | null {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (!lines.length) return null;
  let best: Separator | null = null;
  let bestCount = 0;
  for (const sep of SEPARATORS) {
    const count = lines.filter((l) => l.includes(sep)).length;
    if (count > bestCount) {
      best = sep;
      bestCount = count;
    }
  }
  return best;
}

/** Spezza il testo in record e campi; i campi tra virgolette possono contenere a capo e separatori */
function tokenize(text: string, sep: string): { fields: string[]; line: number }[] {
  const records: { fields: string[]; line: number }[] = [];
  let fields: string[] = [];
  let field = "";
  let line = 1;
  let startLine = 1;
  let i = 0;
  let atFieldStart = true;
  const pushRecord = () => {
    fields.push(field);
    records.push({ fields, line: startLine });
    fields = [];
    field = "";
    atFieldStart = true;
  };
  while (i < text.length) {
    const ch = text[i];
    if (atFieldStart && ch === '"') {
      // campo tra virgolette: "" è una virgoletta
      i++;
      while (i < text.length) {
        if (text[i] === '"' && text[i + 1] === '"') {
          field += '"';
          i += 2;
        } else if (text[i] === '"') {
          i++;
          break;
        } else {
          if (text[i] === "\n") line++;
          field += text[i++];
        }
      }
      atFieldStart = false;
      continue;
    }
    if (ch === sep) {
      fields.push(field);
      field = "";
      atFieldStart = true;
      i++;
      continue;
    }
    if (ch === "\r") {
      i++;
      continue;
    }
    if (ch === "\n") {
      pushRecord();
      line++;
      startLine = line;
      i++;
      continue;
    }
    field += ch;
    atFieldStart = false;
    i++;
  }
  if (field || fields.length) pushRecord();
  return records;
}

/**
 * Converte un elenco incollato in carte: una per riga, "domanda<SEP>risposta".
 * Accetta TAB (Quizlet/Anki), ";" o "|". Campi oltre il secondo (es. tag di Anki) vengono ignorati.
 */
export function parseCardList(text: string): { cards: ParsedCard[]; errors: CardParseError[]; separator: Separator | null } {
  const separator = detectSeparator(text);
  const cards: ParsedCard[] = [];
  const errors: CardParseError[] = [];
  if (!separator) {
    text.split(/\r?\n/).forEach((l, i) => {
      if (l.trim()) errors.push({ line: i + 1, text: l.trim(), reason: "Manca la risposta (separa con TAB, ; oppure |)" });
    });
    return { cards, errors, separator };
  }
  for (const { fields, line } of tokenize(text, separator)) {
    const front = (fields[0] ?? "").trim();
    const back = (fields[1] ?? "").trim();
    const raw = fields.join(separator === "\t" ? " → " : ` ${separator} `).trim();
    if (!front && !back) continue;
    if (!front || !back) {
      errors.push({ line, text: raw, reason: !front ? "Manca la domanda" : "Manca la risposta" });
      continue;
    }
    if (front.length > MAX_LEN || back.length > MAX_LEN) {
      errors.push({ line, text: raw.slice(0, 80), reason: "Testo troppo lungo (max 4000 caratteri)" });
      continue;
    }
    cards.push({ front, back });
  }
  return { cards, errors, separator };
}
