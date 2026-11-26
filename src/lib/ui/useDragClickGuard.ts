"use client";

import { useRef, type MouseEvent, type PointerEvent, type DragEvent } from "react";

/** Distinguish a drag from a click before links or card actions handle it. */
export function useDragClickGuard() {
  const gestureRef = useRef<{ pointerId: number; x: number; y: number; moved: boolean } | null>(null);

  const trackMovement = (event: PointerEvent<HTMLElement>) => {
    const gesture = gestureRef.current;
    if (gesture?.pointerId === event.pointerId &&
        Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) >= 6) {
      gesture.moved = true;
    }
  };

  return {
    onPointerDownCapture: (event: PointerEvent<HTMLElement>) => {
      gestureRef.current = event.button === 0
        ? { pointerId: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
        : null;
    },
    onPointerMoveCapture: trackMovement,
    onPointerUpCapture: trackMovement,
    onPointerCancelCapture: () => {
      if (gestureRef.current) gestureRef.current.moved = true;
    },
    onClickCapture: (event: MouseEvent<HTMLElement>) => {
      // Preserve until the next pointer down: Swiper can reset allowClick
      // before the browser dispatches the click that follows a drag.
      // Keyboard/assistive clicks have detail=0 and remain usable.
      if (gestureRef.current?.moved && event.detail !== 0) {
        event.preventDefault();
        event.stopPropagation();
      }
    },
    // Native link/image dragging otherwise steals the gesture from Swiper.
    onDragStartCapture: (event: DragEvent<HTMLElement>) => event.preventDefault(),
  };
}
