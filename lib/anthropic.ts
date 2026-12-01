import "server-only";
import Anthropic from "@anthropic-ai/sdk";

/**
 * Chiave API di Anthropic. Il nome corretto è ANTHROPIC_API_KEY; su Vercel la variabile è stata
 * creata come ANTROPIC_API_KEYS (le variabili "Sensitive" non si possono rinominare), quindi si accettano entrambi.
 */
export function anthropicApiKey(): string | null {
  return process.env.ANTHROPIC_API_KEY || process.env.ANTROPIC_API_KEYS || null;
}

export function aiConfigured() {
  return Boolean(anthropicApiKey());
}

export function createAnthropic() {
  const apiKey = anthropicApiKey();
  if (!apiKey) throw new Error("Chiave API di Anthropic mancante");
  return new Anthropic({ apiKey });
}
