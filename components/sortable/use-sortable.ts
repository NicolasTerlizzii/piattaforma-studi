"use client";

import { useRef, useState } from "react";
import { dropIndex, moveItem } from "@/lib/core/reorder";

type Drag = { id: string; from: number; to: number; delta: number; start: number; starts: number[]; sizes: number[] };

/**
 * Riordino trascinando una maniglia (mouse e dito, Pointer Events) o con le frecce da tastiera.
 * Le righe si spostano con un transform durante il trascinamento; al rilascio `onReorder` riceve il nuovo ordine.
 */
export function useSortable<T>({
  items,
  getId,
  onReorder,
  axis = "y",
}: {
  items: readonly T[];
  getId: (item: T) => string;
  onReorder: (next: T[]) => void;
  axis?: "x" | "y";
}) {
  const [drag, setDrag] = useState<Drag | null>(null);
  const rows = useRef(new Map<string, HTMLElement>());
  const vertical = axis === "y";
  const pos = (e: { clientX: number; clientY: number }) => (vertical ? e.clientY + window.scrollY : e.clientX);

  function shift(i: number): number {
    if (!drag || i === drag.from) return 0;
    const size = drag.sizes[drag.from];
    if (drag.from < drag.to && i > drag.from && i <= drag.to) return -size;
    if (drag.from > drag.to && i >= drag.to && i < drag.from) return size;
    return 0;
  }

  return {
    draggingId: drag?.id ?? null,

    rowRef: (id: string) => (el: HTMLElement | null) => {
      if (el) rows.current.set(id, el);
      else rows.current.delete(id);
    },

    rowStyle(i: number): React.CSSProperties | undefined {
      if (!drag) return undefined;
      const dragging = i === drag.from;
      const d = dragging ? drag.delta : shift(i);
      return {
        transform: vertical ? `translateY(${d}px)` : `translateX(${d}px)`,
        transition: dragging ? "none" : "transform 150ms",
        position: "relative",
        zIndex: dragging ? 10 : undefined,
      };
    },

    handleProps(i: number) {
      const id = getId(items[i]);
      return {
        "data-handle": true,
        onPointerDown(e: React.PointerEvent<HTMLElement>) {
          if (e.button !== 0) return;
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          const starts: number[] = [];
          const sizes: number[] = [];
          for (const item of items) {
            const r = rows.current.get(getId(item))?.getBoundingClientRect();
            starts.push(vertical ? (r?.top ?? 0) + window.scrollY : (r?.left ?? 0));
            sizes.push(vertical ? (r?.height ?? 0) : (r?.width ?? 0));
          }
          setDrag({ id, from: i, to: i, delta: 0, start: pos(e), starts, sizes });
        },
        onPointerMove(e: React.PointerEvent<HTMLElement>) {
          if (!drag) return;
          if (vertical) {
            // scorrimento automatico vicino ai bordi dello schermo
            if (e.clientY < 90) window.scrollBy(0, -12);
            else if (e.clientY > window.innerHeight - 110) window.scrollBy(0, 12);
          }
          const delta = pos(e) - drag.start;
          setDrag({ ...drag, delta, to: dropIndex(drag.starts, drag.sizes, drag.from, delta) });
        },
        onPointerUp() {
          if (!drag) return;
          const { from, to } = drag;
          setDrag(null);
          if (from !== to) onReorder(moveItem(items, from, to));
        },
        onPointerCancel() {
          setDrag(null);
        },
        onKeyDown(e: React.KeyboardEvent<HTMLElement>) {
          const back = vertical ? "ArrowUp" : "ArrowLeft";
          const fwd = vertical ? "ArrowDown" : "ArrowRight";
          const to = e.key === back ? i - 1 : e.key === fwd ? i + 1 : null;
          if (to === null || to < 0 || to >= items.length) return;
          e.preventDefault();
          onReorder(moveItem(items, i, to));
          requestAnimationFrame(() => rows.current.get(id)?.querySelector<HTMLElement>("[data-handle]")?.focus());
        },
      };
    },
  };
}
