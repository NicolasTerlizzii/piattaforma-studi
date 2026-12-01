export type ChatTurn = { role: "user" | "assistant"; content: string };

/**
 * Cronologia da mandare al modello: ultimi N scambi, solo testo, alternati, che iniziano dall'utente
 * e finiscono con un messaggio dell'utente.
 */
export function trimHistory(messages: ChatTurn[], maxTurns: number, maxChars = 4000): ChatTurn[] {
  const clean = messages
    .filter((m) => (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.slice(0, maxChars) }));
  // unisce messaggi consecutivi dello stesso ruolo
  const merged: ChatTurn[] = [];
  for (const m of clean) {
    const last = merged[merged.length - 1];
    if (last && last.role === m.role) last.content = `${last.content}\n\n${m.content}`;
    else merged.push({ ...m });
  }
  while (merged.length && merged[merged.length - 1].role !== "user") merged.pop();
  let start = Math.max(0, merged.length - (maxTurns * 2 - 1));
  while (start < merged.length && merged[start].role !== "user") start++;
  return merged.slice(start);
}
