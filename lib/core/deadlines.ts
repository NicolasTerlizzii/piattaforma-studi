import { daysBetween } from "./dates";

export const CATEGORIES = ["tassa", "isee", "borsa", "piano_studi", "altro"] as const;
export type DeadlineCategory = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<DeadlineCategory, string> = {
  tassa: "Tassa",
  isee: "ISEE",
  borsa: "Borsa di studio",
  piano_studi: "Piano di studi",
  altro: "Altro",
};

/** 🟢 oltre 30 giorni · 🟡 entro 30 · 🔴 entro 7 · ⚫ scaduta */
export type DeadlineLevel = "completata" | "scaduta" | "urgente" | "vicina" | "ok";

export function deadlineLevel(dueDate: string, today: string, completedOn: string | null): DeadlineLevel {
  if (completedOn) return "completata";
  const days = daysBetween(today, dueDate);
  if (days < 0) return "scaduta";
  if (days <= 7) return "urgente";
  if (days <= 30) return "vicina";
  return "ok";
}

export type NotificationKind = "d30" | "d7";

/**
 * Quale avviso inviare oggi per una scadenza non completata.
 * Si invia al massimo un avviso al giorno; se si entra subito nei 7 giorni, l'avviso dei 30 non arriva più.
 * `record` sono i tipi da segnare come già inviati.
 */
export function notificationDue(
  dueDate: string,
  today: string,
  completedOn: string | null,
  sent: ReadonlySet<NotificationKind>,
): { send: NotificationKind; record: NotificationKind[] } | null {
  if (completedOn) return null;
  const days = daysBetween(today, dueDate);
  if (days < 0) return null;
  if (days <= 7) {
    if (sent.has("d7")) return null;
    return { send: "d7", record: sent.has("d30") ? ["d7"] : ["d7", "d30"] };
  }
  if (days <= 30 && !sent.has("d30")) return { send: "d30", record: ["d30"] };
  return null;
}

export function notificationText(title: string, dueDate: string, today: string, amount: number | null) {
  const days = daysBetween(today, dueDate);
  const when = days === 0 ? "scade oggi" : days === 1 ? "scade domani" : `scade tra ${days} giorni`;
  const money = amount !== null ? ` · ${formatEuro(amount)}` : "";
  return { title: `${title} ${when}`, body: `Non risulta ancora completata${money}. Tocca per aprire le scadenze.` };
}

export function formatEuro(n: number): string {
  return new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" }).format(n);
}

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

export type DeadlineInput = {
  title: string;
  category: DeadlineCategory;
  amount: number | null;
  due_date: string;
  payment_url: string | null;
  note: string | null;
};

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

export function parseDeadlineForm(f: FormData): Result<DeadlineInput> {
  const title = String(f.get("title") ?? "").trim();
  const category = String(f.get("category") ?? "tassa");
  const amountRaw = String(f.get("amount") ?? "").trim().replace(/\./g, "").replace(",", ".");
  const due = String(f.get("due_date") ?? "");
  const url = String(f.get("payment_url") ?? "").trim();
  const note = String(f.get("note") ?? "").trim();

  if (!title || title.length > 200) return { ok: false, error: "Inserisci un titolo (max 200 caratteri)." };
  if (!(CATEGORIES as readonly string[]).includes(category)) return { ok: false, error: "Categoria non valida." };
  let amount: number | null = null;
  if (amountRaw) {
    amount = Number(amountRaw);
    if (!Number.isFinite(amount) || amount < 0 || amount >= 1e8) return { ok: false, error: "Importo non valido." };
    amount = Math.round(amount * 100) / 100;
  }
  if (!ISO_DATE.test(due) || Number.isNaN(Date.parse(due))) return { ok: false, error: "Inserisci la data di scadenza." };
  if (url && !/^https?:\/\/\S+$/i.test(url)) return { ok: false, error: "Il link di pagamento deve iniziare con https://" };
  if (note.length > 1000) return { ok: false, error: "Nota troppo lunga (max 1000 caratteri)." };

  return {
    ok: true,
    value: { title, category: category as DeadlineCategory, amount, due_date: due, payment_url: url || null, note: note || null },
  };
}
