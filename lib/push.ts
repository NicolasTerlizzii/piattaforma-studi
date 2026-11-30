import "server-only";
import { sendNotification, setVapidDetails } from "web-push";

export type PushTarget = { endpoint: string; p256dh: string; auth: string };
export type PushPayload = { title: string; body: string; url?: string; tag?: string };

export function pushConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
}

let ready = false;
function setup() {
  if (ready) return;
  setVapidDetails(
    process.env.VAPID_SUBJECT ?? "https://piattaforma-studi.vercel.app",
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  ready = true;
}

/** Invia a tutti i dispositivi; restituisce gli endpoint scaduti (da cancellare) e quanti invii sono riusciti */
export async function sendPush(targets: PushTarget[], payload: PushPayload) {
  setup();
  const expired: string[] = [];
  let sent = 0;
  await Promise.all(
    targets.map(async (t) => {
      try {
        await sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, JSON.stringify(payload), { TTL: 60 * 60 * 24 });
        sent++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) expired.push(t.endpoint);
        else console.error("Invio push non riuscito", status);
      }
    }),
  );
  return { sent, expired };
}
