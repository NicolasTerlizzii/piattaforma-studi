"use client";

import { useEffect } from "react";

/** Ricorda l'ultima vista scelta (Schede / Kanban / Lista) per la prossima apertura */
export function RememberView({ view }: { view: string }) {
  useEffect(() => {
    document.cookie = `esami_vista=${view}; path=/esami; max-age=31536000; samesite=lax`;
  }, [view]);
  return null;
}
