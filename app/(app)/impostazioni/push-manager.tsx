"use client";

import { useEffect, useState, useTransition } from "react";
import { Bell, BellOff, Share, SquarePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardTitle } from "@/components/ui/card";
import { removePushSubscription, savePushSubscription, sendTestPush } from "./actions";

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function toUint8(base64: string) {
  const pad = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type Support = "checking" | "ok" | "ios-browser" | "unsupported";

export function PushManager({ devices }: { devices: number }) {
  const [support, setSupport] = useState<Support>("checking");
  const [sub, setSub] = useState<PushSubscription | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  useEffect(() => {
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const standalone = window.matchMedia("(display-mode: standalone)").matches;
    /* eslint-disable react-hooks/set-state-in-effect -- capacità del browser note solo dopo l'idratazione */
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setSupport(ios && !standalone ? "ios-browser" : "unsupported");
      return;
    }
    setSupport(ios && !standalone ? "ios-browser" : "ok");
    /* eslint-enable react-hooks/set-state-in-effect */
    navigator.serviceWorker.ready.then((reg) => reg.pushManager.getSubscription()).then(setSub).catch(() => {});
  }, []);

  function enable() {
    setMsg(null);
    start(async () => {
      try {
        if (!VAPID) return setMsg({ error: "Le notifiche push non sono ancora configurate sul server (chiave pubblica mancante)." });
        const permission = await Notification.requestPermission();
        if (permission !== "granted") return setMsg({ error: "Permesso negato: abilita le notifiche per questo sito dalle impostazioni del browser." });
        const reg = await navigator.serviceWorker.ready;
        const s = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toUint8(VAPID) }));
        const res = await savePushSubscription(JSON.parse(JSON.stringify(s)), navigator.userAgent);
        if (res.error) return setMsg(res);
        setSub(s);
        setMsg({ ok: "Notifiche attive su questo dispositivo." });
      } catch {
        setMsg({ error: "Non sono riuscito ad attivare le notifiche su questo dispositivo." });
      }
    });
  }

  function disable() {
    if (!sub) return;
    start(async () => {
      await removePushSubscription(sub.endpoint);
      await sub.unsubscribe().catch(() => {});
      setSub(null);
      setMsg({ ok: "Notifiche disattivate su questo dispositivo." });
    });
  }

  return (
    <Card tone="outline" className="space-y-4">
      <div>
        <CardTitle>Notifiche</CardTitle>
        <p className="mt-1 text-sm text-muted">
          Avvisi 30 e 7 giorni prima delle scadenze non completate. {devices > 0 ? `Dispositivi iscritti: ${devices}.` : ""}
        </p>
      </div>
      {support === "ios-browser" && (
        <div className="space-y-2 rounded-2xl bg-surface-2 p-4 text-sm">
          <p className="font-bold">Su iPhone serve installare l&apos;app</p>
          <ol className="list-decimal space-y-1 pl-5 text-muted">
            <li>
              Apri il sito in Safari e tocca <Share className="inline size-4 align-text-bottom" /> Condividi
            </li>
            <li>
              Scegli <SquarePlus className="inline size-4 align-text-bottom" /> «Aggiungi alla schermata Home»
            </li>
            <li>Apri l&apos;app dall&apos;icona e torna qui per attivare le notifiche</li>
          </ol>
        </div>
      )}
      {support === "unsupported" && <p className="text-sm text-muted">Questo browser non supporta le notifiche push.</p>}
      {support === "ok" && (
        <div className="flex flex-wrap gap-2">
          {sub ? (
            <>
              <Button variant="outline" onClick={disable} disabled={pending} className="h-10">
                <BellOff className="size-4" /> Disattiva qui
              </Button>
              <Button onClick={() => start(async () => setMsg(await sendTestPush()))} disabled={pending} className="h-10">
                Invia una prova
              </Button>
            </>
          ) : (
            <Button onClick={enable} disabled={pending} className="h-10">
              <Bell className="size-4" /> Attiva su questo dispositivo
            </Button>
          )}
        </div>
      )}
      {msg?.ok && <p className="text-sm font-semibold text-neon-green">{msg.ok}</p>}
      {msg?.error && <p className="text-sm font-semibold text-neon-pink">{msg.error}</p>}
    </Card>
  );
}
