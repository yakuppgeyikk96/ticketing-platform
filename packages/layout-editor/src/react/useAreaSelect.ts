import { useEffect, useRef, type PointerEvent, type RefObject } from "react";
import { clientToDocument } from "./coordinates.ts";
import { areaBetween, type Area } from "./areaSelect.ts";
import { isAdditive } from "./selection.ts";

// A press that travels less than this is a click on empty space, not an area.
const MIN_DRAG_PIXELS = 3;

/** Drag on empty space to describe an area; the caller decides what is in it. */
export function useAreaSelect(
  svg: RefObject<SVGSVGElement | null>,
  preview: RefObject<SVGRectElement | null>,
  onComplete: (area: Area, additive: boolean) => void,
) {
  const active = useRef<{
    pointerId: number;
    additive: boolean;
    start: { x: number; y: number };
    end: { x: number; y: number };
    clientX: number;
    clientY: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
  } | null>(null);
  const frame = useRef<number | null>(null);
  const skipClick = useRef(false);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      active.current = null;
    },
    [],
  );
  function paint() {
    const gesture = active.current;
    if (!gesture || !preview.current) return;
    preview.current.setAttribute("display", gesture.moved ? "inline" : "none");
    const area = areaBetween(gesture.start, gesture.end);
    for (const [key, value] of Object.entries(area))
      preview.current.setAttribute(key, String(value));
  }
  function update(
    event: Pick<PointerEvent, "clientX" | "clientY" | "pointerId">,
  ) {
    const gesture = active.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const node = svg.current;
    if (!node) return;
    gesture.clientX = event.clientX;
    gesture.clientY = event.clientY;
    gesture.moved ||=
      Math.hypot(
        event.clientX - gesture.startClientX,
        event.clientY - gesture.startClientY,
      ) >= MIN_DRAG_PIXELS;
    const point = clientToDocument(node, event.clientX, event.clientY);
    if (!point) return;
    gesture.end = point;
    if (frame.current === null)
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        paint();
      });
  }
  function stop() {
    const gesture = active.current;
    if (!gesture) return null;
    active.current = null;
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    preview.current?.setAttribute("display", "none");
    if (svg.current?.hasPointerCapture(gesture.pointerId))
      svg.current.releasePointerCapture(gesture.pointerId);
    return gesture;
  }
  return {
    isActive: () => active.current !== null,
    reproject: () => {
      const gesture = active.current;
      if (gesture)
        update({
          pointerId: gesture.pointerId,
          clientX: gesture.clientX,
          clientY: gesture.clientY,
        });
    },
    cancel: () => {
      const gesture = stop();
      // The click that ends a cancelled drag must not clear the selection.
      if (gesture?.moved) skipClick.current = true;
      return Boolean(gesture?.moved);
    },
    clearClick: () => {
      skipClick.current = false;
    },
    consumeClick: () => {
      const skip = skipClick.current;
      skipClick.current = false;
      return skip;
    },
    start: (event: PointerEvent<SVGSVGElement>) => {
      if (active.current || event.button !== 0) return;
      const point = clientToDocument(
        event.currentTarget,
        event.clientX,
        event.clientY,
      );
      if (!point) return;
      event.preventDefault();
      event.currentTarget.focus();
      active.current = {
        pointerId: event.pointerId,
        additive: isAdditive(event),
        start: point,
        end: point,
        clientX: event.clientX,
        clientY: event.clientY,
        startClientX: event.clientX,
        startClientY: event.clientY,
        moved: false,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    move: update,
    end: (event: PointerEvent<SVGSVGElement>) => {
      if (active.current?.pointerId !== event.pointerId) return;
      update(event);
      const gesture = stop();
      if (!gesture?.moved) return;
      skipClick.current = true;
      onComplete(areaBetween(gesture.start, gesture.end), gesture.additive);
    },
    lost: (event: PointerEvent<SVGSVGElement>) => {
      if (active.current?.pointerId === event.pointerId) stop();
    },
  };
}
