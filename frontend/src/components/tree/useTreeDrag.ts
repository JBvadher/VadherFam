"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Opts = { canDrop: (id: string, target: string) => boolean; onDrop: (id: string, target: string) => void; enabled: boolean };

/**
 * Drag any person's box onto another, with a mouse, a pen or a finger. The browser's own drag and drop doesn't work
 * on phones and can't scroll a wide tree, so this follows the pointer itself: a mouse drags the whole box, a finger
 * drags by the ⠿ handle (so the page still scrolls), and the tree scrolls when the pointer nears an edge.
 *
 * Boxes are marked data-drag="<id>" (can be picked up) and data-pid="<id>" (can be dropped on);
 * data-alone marks the "on their own" area, which drops on "".
 */
export function useTreeDrag({ canDrop, onDrop, enabled }: Opts) {
  const [dragging, setDragging] = useState<string | null>(null);
  const opts = useRef({ canDrop, onDrop });
  useEffect(() => {
    opts.current = { canDrop, onDrop };
  }, [canDrop, onDrop]);
  const stop = useRef<(() => void) | null>(null);
  useEffect(() => () => stop.current?.(), []);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    if (!enabled || e.button !== 0 || !e.isPrimary) return;
    const el = e.target as HTMLElement;
    const box = el.closest<HTMLElement>("[data-drag]");
    if (!box || (e.pointerType === "touch" && !el.closest("[data-grip]"))) return;
    const id = box.dataset.drag!;
    const pointer = e.pointerId;
    const from = { x: e.clientX, y: e.clientY };
    let at = { ...from };
    let ghost: HTMLElement | null = null;
    let over: HTMLElement | null = null;
    let scroller: HTMLElement | null = box.closest(".ftree");
    let frame = 0;

    const mark = (next: HTMLElement | null) => {
      if (next === over) return;
      over?.classList.remove("drop-ok", "drop-no");
      over = next;
      if (over) over.classList.add(over.dataset.alone !== undefined || opts.current.canDrop(id, over.dataset.pid!) ? "drop-ok" : "drop-no");
    };
    const look = () => {
      const under = document.elementFromPoint(at.x, at.y) as HTMLElement | null;
      scroller = under?.closest<HTMLElement>(".ftree") ?? scroller;
      mark(under?.closest<HTMLElement>("[data-alone]") ?? under?.closest<HTMLElement>("[data-pid]") ?? null);
    };
    const speed = (v: number, lo: number, hi: number) => (v < lo + 70 ? -Math.min(1, (lo + 70 - v) / 70) : v > hi - 70 ? Math.min(1, (v - hi + 70) / 70) : 0) * 18;
    const tick = () => {
      const dy = over?.dataset.alone !== undefined ? 0 : speed(at.y, 0, window.innerHeight);
      const dx = speed(at.x, 0, window.innerWidth) || (scroller ? speed(at.x, scroller.getBoundingClientRect().left, scroller.getBoundingClientRect().right) : 0);
      if (dy) window.scrollBy(0, dy);
      if (dx && scroller) scroller.scrollLeft += dx;
      if (dx || dy) look();
      frame = requestAnimationFrame(tick);
    };
    const begin = () => {
      ghost = document.createElement("div");
      ghost.className = "tree-ghost";
      ghost.textContent = box.querySelector<HTMLElement>("[data-name]")?.innerText ?? "";
      document.body.appendChild(ghost);
      document.body.classList.add("tree-dragging");
      window.getSelection()?.removeAllRanges();
      setDragging(id);
      frame = requestAnimationFrame(tick);
    };
    const end = () => {
      cancelAnimationFrame(frame);
      mark(null);
      ghost?.remove();
      document.body.classList.remove("tree-dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      stop.current = null;
      if (ghost) setDragging(null);
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return;
      at = { x: ev.clientX, y: ev.clientY };
      if (!ghost) {
        if (Math.hypot(at.x - from.x, at.y - from.y) < 7) return;
        begin();
      }
      ev.preventDefault();
      ghost!.style.transform = `translate(${at.x + 12}px, ${at.y + 12}px)`;
      look();
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== pointer) return;
      const target = over;
      const moved = !!ghost;
      end();
      if (!moved) return;
      // the press that ends a drag isn't a press on the name under it
      const swallow = (c: MouseEvent) => { c.stopPropagation(); c.preventDefault(); };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 50);
      if (!target) return;
      const to = target.dataset.alone !== undefined ? "" : target.dataset.pid!;
      if (!to || opts.current.canDrop(id, to)) opts.current.onDrop(id, to);
    };
    const cancel = (ev: PointerEvent) => { if (ev.pointerId === pointer) end(); };
    const key = (ev: KeyboardEvent) => { if (ev.key === "Escape") end(); };
    stop.current?.();
    stop.current = end;
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
  }, [enabled]);

  return { dragging, onPointerDown };
}
