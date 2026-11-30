"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

/** Pulsante submit che chiede conferma prima di inviare il form */
export function ConfirmButton({ message, children }: { message: string; children: ReactNode }) {
  return (
    <Button
      type="submit"
      variant="outline"
      className="border-neon-pink text-neon-pink hover:bg-neon-pink hover:text-black"
      onClick={(e) => {
        if (!window.confirm(message)) e.preventDefault();
      }}
    >
      {children}
    </Button>
  );
}
