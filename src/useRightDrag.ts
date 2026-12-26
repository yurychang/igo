import { useRef, type MouseEvent, type PointerEvent } from "react";

type Move = (dx: number, dy: number) => void;

export function useRightDrag<T extends Element>(
  start: (target: T) => Move | undefined,
) {
  const drag = useRef<{ id: number; x: number; y: number; move: Move } | null>(
    null,
  );
  return {
    onContextMenu: (e: MouseEvent<T>) => e.preventDefault(),
    onPointerDownCapture(e: PointerEvent<T>) {
      if (e.button !== 2) return;
      const move = start(e.currentTarget);
      if (!move) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      e.currentTarget.classList.add("panning");
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, move };
    },
    onPointerMoveCapture(e: PointerEvent<T>) {
      const pan = drag.current;
      if (pan?.id !== e.pointerId) return;
      e.stopPropagation();
      pan.move(e.clientX - pan.x, e.clientY - pan.y);
    },
    onLostPointerCapture(e: PointerEvent<T>) {
      if (drag.current?.id !== e.pointerId) return;
      drag.current = null;
      e.currentTarget.classList.remove("panning");
    },
  };
}
