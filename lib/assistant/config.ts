/** Configurazione dell'assistente: modello e limiti */
export const ASSISTANT_MODEL = "claude-haiku-5-5";
export const DAILY_MESSAGE_LIMIT = 100;
export const MAX_USER_CHARS = 2000;
/** Turni (domanda + risposta) di cronologia mandati al modello */
export const HISTORY_TURNS = 6;
export const MAX_ITERATIONS = 6;

/** Prezzi di Claude Haiku 5.5 in dollari per milione di token (prompt fino a 100K) */
export const PRICES = { input: 0.1, output: 0.5, cacheRead: 0.01, cacheWrite: 0.125 } as const;
