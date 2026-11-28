import { useRef, useEffect, type PointerEvent } from "react";
import type { LayoutDocument } from "../core/document.ts";
import type { RectangleGeometry } from "../core/geometry.ts";
import { elementGeometry } from "./viewport.ts";
import type { SceneInteraction } from "./Scene.tsx";
import { useAltSnap } from "./useAltSnap.ts";
import {
  alignDraggedRectangle,
  rectangleAlignmentBounds,
  type AlignmentBounds,
  type AlignmentGuide,
} from "./alignment.ts";
import { paintAlignmentGuides } from "./alignmentPreview.ts";
import { clientToDocument } from "./coordinates.ts";
import { isAdditive } from "./selection.ts";

/**
 * Drags the pressed element, or the whole selection when the pressed element
 * is one of several selected. The preview moves SVG nodes directly; the
 * document changes once, on release.
 */
export function useRectangleDrag(
  document: LayoutDocument,
  selectedIds: readonly string[],
  select: (id: string) => void,
  onMove: (id: string, position: { x: number; y: number }) => void,
  onMoveMany: (ids: readonly string[], delta: { x: number; y: number }) => void,
) {
  const drag = useRef<{
    id: string;
    /** Every element that moves; just `id` unless a group is dragged. */
    ids: readonly string[];
    original: RectangleGeometry;
    targets: AlignmentBounds[];
    guides: AlignmentGuide[];
    pointerId: number;
    /** The pressed node holds pointer capture. */
    node: SVGGElement;
    /** Moving nodes with the transform to restore when the preview ends. */
    nodes: { node: Element; transform: string }[];
    svg: SVGSVGElement;
    start: { x: number; y: number };
    origin: { x: number; y: number };
    preview: { x: number; y: number };
    clientX: number;
    clientY: number;
    startClientX: number;
    startClientY: number;
    moved: boolean;
    snap: boolean;
  } | null>(null);
  const frame = useRef<number | null>(null);
  const skipClick = useRef(false);
  function resetPreview() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    const active = drag.current;
    drag.current = null;
    if (!active) return;
    paintAlignmentGuides(active.svg, []);
    for (const { node, transform } of active.nodes)
      node.setAttribute("transform", transform);
    for (const controls of active.svg.querySelectorAll(
      "[data-selection-controls]",
    ))
      controls.removeAttribute("transform");
    if (active.node.hasPointerCapture(active.pointerId))
      active.node.releasePointerCapture(active.pointerId);
  }
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
      drag.current = null;
    },
    [],
  );
  function point(
    svg: SVGSVGElement,
    event: Pick<PointerEvent, "clientX" | "clientY">,
  ) {
    return clientToDocument(svg, event.clientX, event.clientY);
  }
  function updateDrag(
    event: Pick<PointerEvent, "clientX" | "clientY" | "pointerId"> & {
      altKey?: boolean;
    },
  ) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (event.altKey !== undefined) active.snap = event.altKey;
    active.clientX = event.clientX;
    active.clientY = event.clientY;
    active.moved ||=
      Math.hypot(
        event.clientX - active.startClientX,
        event.clientY - active.startClientY,
      ) >= 0.5;
    if (!active.moved) return;
    const current = point(active.svg, event);
    if (!current) return;
    active.preview = {
      x: active.origin.x + current.x - active.start.x,
      y: active.origin.y + current.y - active.start.y,
    };
    active.guides = [];
    if (active.snap) {
      const matrix = active.svg.getScreenCTM();
      const scaleX = matrix ? Math.hypot(matrix.a, matrix.b) : 1;
      const scaleY = matrix ? Math.hypot(matrix.c, matrix.d) : 1;
      // A group snaps by the pressed element; the others keep their offsets.
      const aligned = alignDraggedRectangle(
        active.original,
        active.preview,
        active.targets,
        { x: 6 / (scaleX || 1), y: 6 / (scaleY || 1) },
      );
      active.preview = aligned.position;
      active.guides = aligned.guides;
    }
    if (frame.current !== null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      if (drag.current !== active) return;
      const translate = `translate(${active.preview.x - active.origin.x} ${active.preview.y - active.origin.y})`;
      paintAlignmentGuides(active.svg, active.guides);
      for (const { node, transform } of active.nodes)
        node.setAttribute("transform", `${translate} ${transform}`);
      // Every outline on screen belongs to a moving element.
      for (const controls of active.svg.querySelectorAll(
        "[data-selection-controls]",
      ))
        controls.setAttribute("transform", translate);
    });
  }
  useAltSnap((pressed) => {
    const active = drag.current;
    if (!active) return false;
    active.snap = pressed;
    updateDrag({
      pointerId: active.pointerId,
      clientX: active.clientX,
      clientY: active.clientY,
    });
    return true;
  });
  const interaction: SceneInteraction = {
    isActive: () => drag.current !== null,
    reproject: () => {
      const active = drag.current;
      if (active)
        updateDrag({
          pointerId: active.pointerId,
          clientX: active.clientX,
          clientY: active.clientY,
        });
    },
    clearClick: () => {
      skipClick.current = false;
    },
    consumeClick: () => {
      const skip = skipClick.current;
      skipClick.current = false;
      return skip;
    },
    start: (id, event) => {
      if (event.button !== 0 || drag.current) return;
      // Shift/Ctrl/Cmd-click toggles the element on click instead of moving it.
      // Stop here so the scene does not start an area selection under it.
      if (isAdditive(event)) {
        event.stopPropagation();
        return;
      }
      const svg = event.currentTarget.ownerSVGElement;
      if (!svg) return;
      const start = point(svg, event);
      const element = document.elements.find((item) => item.id === id);
      if (!start || !element) return;
      event.preventDefault();
      event.stopPropagation();
      event.currentTarget.focus();
      // Pressing a member of a group drags the group and keeps the selection;
      // pressing anything else selects it alone.
      const group = selectedIds.length > 1 && selectedIds.includes(id);
      if (!group) select(id);
      const ids = group ? selectedIds : [id];
      const moving = new Set(ids);
      const origin = { x: element.x, y: element.y };
      drag.current = {
        id,
        ids,
        original: elementGeometry(element),
        targets: document.elements
          .filter((item) => !moving.has(item.id))
          .map((item) => rectangleAlignmentBounds(elementGeometry(item))),
        guides: [],
        pointerId: event.pointerId,
        node: event.currentTarget,
        nodes: Array.from(svg.querySelectorAll("[data-element-id]"))
          .filter((node) =>
            moving.has(node.getAttribute("data-element-id") ?? ""),
          )
          .map((node) => ({
            node,
            transform: node.getAttribute("transform") ?? "",
          })),
        svg,
        start,
        origin,
        preview: origin,
        clientX: event.clientX,
        clientY: event.clientY,
        startClientX: event.clientX,
        startClientY: event.clientY,
        moved: false,
        snap: event.altKey,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    move: updateDrag,
    end: (event) => {
      if (drag.current?.pointerId !== event.pointerId) return;
      updateDrag(event);
      const active = drag.current;
      resetPreview();
      if (active.ids.length > 1) {
        // The click that follows a group drag would select the pressed element
        // alone and dissolve the group that was just moved.
        skipClick.current = active.moved;
        if (active.moved)
          onMoveMany(active.ids, {
            x: active.preview.x - active.origin.x,
            y: active.preview.y - active.origin.y,
          });
      } else onMove(active.id, active.preview);
    },
    cancel: (event) => {
      if (drag.current?.pointerId === event.pointerId) resetPreview();
    },
  };
  function cancel() {
    if (!drag.current) return false;
    resetPreview();
    return true;
  }
  return { interaction, cancel };
}
