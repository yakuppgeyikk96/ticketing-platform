import {
  useRef,
  useState,
  useCallback,
  useImperativeHandle,
  useMemo,
  type Ref,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import type { LayoutDocument } from "../core/document.ts";
import { SceneElement } from "./SceneElement.tsx";
import { SelectionOutline } from "./SelectionOutline.tsx";
import { clientToDocument } from "./coordinates.ts";
import { useSceneViewport } from "./useSceneViewport.ts";
import { useRectangleDraw, type DrawnRectangle } from "./useRectangleDraw.ts";
import type { RectangleBounds } from "../core/geometry.ts";
import { useRectangleRotate } from "./useRectangleRotate.ts";
import { useRectangleResize } from "./useRectangleResize.ts";
import { Grid } from "./Grid.tsx";
import { documentViewportBounds } from "./viewport.ts";
import { useEdgePan } from "./useEdgePan.ts";
import { isAdditive } from "./selection.ts";
import { useAreaSelect } from "./useAreaSelect.ts";
import { elementsInArea } from "./areaSelect.ts";
import { useSpacePan } from "./useSpacePan.ts";

export interface SceneInteraction {
  isActive: () => boolean;
  reproject: () => void;
  /** A finished gesture may ask for the click that follows it to be ignored. */
  clearClick: () => void;
  consumeClick: () => boolean;
  start: (id: string, event: PointerEvent<SVGGElement>) => void;
  move: (event: PointerEvent<SVGSVGElement>) => void;
  end: (event: PointerEvent<SVGSVGElement>) => void;
  cancel: (event: PointerEvent<SVGSVGElement>) => void;
}

export interface SceneHandle {
  cancelGesture: () => boolean;
  fit: () => void;
  focus: () => void;
  getViewportCenter: () => { x: number; y: number } | null;
}

interface Props {
  ref?: Ref<SceneHandle>;
  document: LayoutDocument;
  label: string;
  className?: string | undefined;
  style?: CSSProperties | undefined;
  selection?: {
    ids: readonly string[];
    select: (id: string | null, additive?: boolean) => void;
    /** Result of an area drag: replaces the selection, or adds to it. */
    selectMany?: (ids: string[], additive: boolean) => void;
  };
  interaction?: SceneInteraction;
  onKeyDown?: (event: KeyboardEvent<SVGSVGElement>) => void;
  onPointerPosition?: (point: { x: number; y: number } | null) => void;
  showGrid?: boolean;
  tool?: "select" | "rectangle";
  onZoomChange?: (zoom: number) => void;
  onRotate?: (id: string, degrees: number) => void;
  onResizeBounds?: (id: string, bounds: RectangleBounds) => void;
  onDraw?: (bounds: DrawnRectangle) => void;
}

export function Scene({
  ref,
  document,
  label,
  className,
  style,
  selection,
  interaction,
  onKeyDown,
  onPointerPosition,
  tool = "select",
  showGrid = false,
  onDraw,
  onResizeBounds,
  onRotate,
  onZoomChange,
}: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const previewRef = useRef<SVGRectElement>(null);
  const areaRef = useRef<SVGRectElement>(null);
  const area = useAreaSelect(svgRef, areaRef, (bounds, additive) =>
    selection?.selectMany?.(
      elementsInArea(document.elements, bounds),
      additive,
    ),
  );
  const idleCursor = tool === "rectangle" ? "crosshair" : "default";
  const space = useSpacePan(svgRef, Boolean(interaction), idleCursor);
  const drawing = useRectangleDraw(svgRef, previewRef, (bounds) =>
    onDraw?.(bounds),
  );
  const resizing = useRectangleResize(document, (id, bounds) =>
    onResizeBounds?.(id, bounds),
  );
  const rotating = useRectangleRotate(document, (id, degrees) =>
    onRotate?.(id, degrees),
  );
  const [zoom, setZoom] = useState(1);
  const reportZoom = useCallback(
    (value: number) => {
      setZoom(value);
      onZoomChange?.(value);
    },
    [onZoomChange],
  );
  const viewport = useSceneViewport(
    svgRef,
    Boolean(interaction),
    reportZoom,
    () =>
      !drawing.isActive() &&
      !resizing.isActive() &&
      !rotating.isActive() &&
      !area.isActive() &&
      !interaction?.isActive(),
    (x, y) => {
      const svg = svgRef.current;
      if (svg) onPointerPosition?.(clientToDocument(svg, x, y));
    },
    space.cursor,
  );
  const edgePan = useEdgePan(
    svgRef,
    () =>
      drawing.isActive() ||
      resizing.isActive() ||
      rotating.isActive() ||
      area.isActive() ||
      Boolean(interaction?.isActive()),
    viewport.panBy,
    (x, y) => {
      drawing.reproject();
      resizing.reproject();
      rotating.reproject();
      area.reproject();
      interaction?.reproject();
      const svg = svgRef.current;
      if (svg) onPointerPosition?.(clientToDocument(svg, x, y));
    },
  );
  useImperativeHandle(ref, () => ({
    cancelGesture: () => {
      edgePan.stop();
      const drew = drawing.cancel();
      const resized = resizing.cancel();
      const rotated = rotating.cancel();
      const selectedArea = area.cancel();
      return drew || resized || rotated || selectedArea;
    },
    fit: () => viewport.fit(documentViewportBounds(document)),
    focus: () => svgRef.current?.focus(),
    getViewportCenter: () => {
      const svg = svgRef.current;
      if (!svg) return null;
      const bounds = svg.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return null;
      return clientToDocument(
        svg,
        bounds.left + bounds.width / 2,
        bounds.top + bounds.height / 2,
      );
    },
  }));
  const selectedIds = selection?.ids;
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selected = document.elements.filter((element) =>
    selectedSet.has(element.id),
  );
  return (
    <svg
      ref={svgRef}
      role={selection ? "group" : "img"}
      aria-label={label}
      viewBox={
        interaction ? undefined : `0 0 ${document.width} ${document.height}`
      }
      preserveAspectRatio="xMidYMid meet"
      width="100%"
      height="100%"
      className={className}
      style={{
        display: "block",
        overflow: "hidden",
        ...(interaction
          ? {
              touchAction: "none",
              cursor: idleCursor,
              background: "var(--le-workspace, #f1f3f7)",
            }
          : {}),
        ...style,
      }}
      xmlns="http://www.w3.org/2000/svg"
      tabIndex={selection ? 0 : undefined}
      onPointerDown={(event) => {
        if (tool === "rectangle") drawing.start(event);
        // Dragging empty space selects an area; panning has its own triggers.
        else if (interaction && event.target === event.currentTarget)
          area.start(event);
        if (event.target === event.currentTarget)
          selection?.select(null, isAdditive(event));
      }}
      onPointerDownCapture={(event) => {
        drawing.clearClick();
        resizing.clearClick();
        rotating.clearClick();
        area.clearClick();
        interaction?.clearClick();
        // Middle button, or Space with the left button, pans from anywhere,
        // including over an element, so it is claimed before any other gesture.
        const spacePan = event.button === 0 && space.isHeld();
        if (interaction && (event.button === 1 || spacePan)) {
          if (viewport.start(event)) {
            if (spacePan) space.markUsed();
            event.stopPropagation();
            return;
          }
        }
        edgePan.start(event);
      }}
      onClickCapture={(event) => {
        const drew = drawing.consumeClick();
        const resized = resizing.consumeClick();
        const rotated = rotating.consumeClick();
        const selectedArea = area.consumeClick();
        const movedGroup = interaction?.consumeClick() ?? false;
        if (drew || resized || rotated || selectedArea || movedGroup) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onPointerMove={(event) => {
        if (viewport.isPanning()) viewport.move(event);
        else if (tool === "rectangle") drawing.move(event);
        else if (rotating.isActive()) rotating.move(event);
        else if (resizing.isActive()) resizing.move(event);
        else if (area.isActive()) area.move(event);
        else interaction?.move(event);
        edgePan.track(event);
        if (!onPointerPosition) return;
        const point = clientToDocument(
          event.currentTarget,
          event.clientX,
          event.clientY,
        );
        onPointerPosition(point);
      }}
      onPointerLeave={() => onPointerPosition?.(null)}
      onPointerUp={(event) => {
        edgePan.stop(event.pointerId);
        if (viewport.isPanning()) viewport.end(event);
        else if (tool === "rectangle") drawing.end(event);
        else if (rotating.isActive()) rotating.end(event);
        else if (resizing.isActive()) resizing.end(event);
        else if (area.isActive()) area.end(event);
        else interaction?.end(event);
      }}
      onPointerCancel={(event) => {
        edgePan.stop(event.pointerId);
        drawing.lost(event);
        resizing.lost(event);
        rotating.lost(event);
        area.lost(event);
        viewport.cancel(event);
        interaction?.cancel(event);
      }}
      onLostPointerCapture={(event) => {
        edgePan.stop(event.pointerId);
        drawing.lost(event);
        resizing.lost(event);
        rotating.lost(event);
        area.lost(event);
        viewport.cancel(event);
        interaction?.cancel(event);
      }}
      onClick={
        selection && tool === "select"
          ? (event) => selection.select(null, isAdditive(event))
          : undefined
      }
      onKeyUpCapture={(event) => {
        // Releasing Space after a pan must not select the focused element.
        if (event.key === " " && space.consumeUsed()) event.stopPropagation();
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") edgePan.stop();
        if (event.key === "Escape" && viewport.escape()) {
          event.preventDefault();
          return;
        }
        onKeyDown?.(event);
      }}
    >
      {interaction && (
        <rect
          x={0}
          y={0}
          width={document.width}
          height={document.height}
          fill="white"
          stroke="#cbd5e1"
          strokeDasharray="6 4"
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
          aria-hidden="true"
        />
      )}
      {interaction && showGrid && (
        <Grid width={document.width} height={document.height} zoom={zoom} />
      )}
      {document.elements.map((element) => (
        <SceneElement
          key={element.id}
          element={element}
          {...(selection && tool === "select"
            ? {
                selected: selectedSet.has(element.id),
                onSelect: selection.select,
              }
            : {})}
          {...(interaction && tool === "select"
            ? { onPointerDown: interaction.start }
            : {})}
        />
      ))}
      {selected.map((element) => (
        <SelectionOutline
          key={element.id}
          element={element}
          controlScale={1 / zoom}
          grouped={selected.length > 1}
          // Resize and rotate act on one element; a group shows outlines only.
          {...(interaction && tool === "select" && selected.length === 1
            ? { onResizeStart: resizing.start, onRotateStart: rotating.start }
            : {})}
        />
      ))}
      {interaction && (
        <g pointerEvents="none" aria-hidden="true">
          {[0, 1].map((index) => (
            <line
              key={index}
              data-alignment-guide
              display="none"
              stroke="var(--le-accent, #4f46e5)"
              strokeWidth={1}
              strokeDasharray="4 3"
              vectorEffect="non-scaling-stroke"
            />
          ))}
        </g>
      )}
      {interaction && (
        <rect
          ref={previewRef}
          x={0}
          y={0}
          width={0}
          height={0}
          fill="var(--le-accent, #4f46e5)"
          fillOpacity={0.12}
          stroke="var(--le-accent, #4f46e5)"
          strokeWidth={1.5}
          strokeDasharray="5 3"
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
          aria-hidden="true"
          display="none"
        />
      )}
      {interaction && (
        <rect
          ref={areaRef}
          x={0}
          y={0}
          width={0}
          height={0}
          fill="var(--le-accent, #4f46e5)"
          fillOpacity={0.08}
          stroke="var(--le-accent, #4f46e5)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
          aria-hidden="true"
          display="none"
          data-area-selection
        />
      )}
    </svg>
  );
}
