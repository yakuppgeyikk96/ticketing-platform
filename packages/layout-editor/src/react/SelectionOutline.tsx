import { elementGeometry } from "./viewport.ts";
import type { LayoutElement } from "../core/document.ts";
import { rectangleTransform } from "./SceneElement.tsx";
import type { PointerEvent } from "react";
import { getRectangleCorner, type ResizeCorner } from "../core/geometry.ts";
import { rotationHandleTransform } from "./rotation.ts";
import { resizeCursor } from "./resizePreview.ts";

export function SelectionOutline({
  element,
  controlScale = 1,
  grouped = false,
  onResizeStart,
  onRotateStart,
}: {
  element: LayoutElement;
  controlScale?: number;
  /**
   * One of several selected elements. Without handles, an outline on the
   * element's own border is nearly invisible, so it is drawn a few screen
   * pixels outside the element, over a white halo that shows on any colour.
   */
  grouped?: boolean;
  onRotateStart?: (id: string, event: PointerEvent<SVGGElement>) => void;
  onResizeStart?: (
    id: string,
    corner: ResizeCorner,
    event: PointerEvent<SVGGElement>,
  ) => void;
}) {
  const geometry = elementGeometry(element);
  // Screen pixels converted to document units, so the gap ignores zoom.
  const pad = grouped ? 3 * controlScale : 0;
  const frame = {
    x: geometry.x - pad,
    y: geometry.y - pad,
    width: geometry.width + pad * 2,
    height: geometry.height + pad * 2,
  };
  return (
    <g
      data-selection-controls
      data-control-scale={controlScale}
      aria-hidden="true"
    >
      {grouped && (
        <rect
          {...frame}
          transform={rectangleTransform(geometry)}
          fill="none"
          stroke="white"
          strokeWidth={5}
          vectorEffect="non-scaling-stroke"
          pointerEvents="none"
        />
      )}
      <rect
        {...frame}
        transform={rectangleTransform(geometry)}
        fill="none"
        stroke="var(--le-accent, #4f46e5)"
        strokeWidth={grouped ? 2.5 : 1.5}
        vectorEffect="non-scaling-stroke"
        pointerEvents="none"
        aria-hidden="true"
        data-selection-outline
        data-selection-grouped={grouped || undefined}
      />
      {onRotateStart && (
        <g
          data-rotation-handle
          transform={`${rotationHandleTransform(geometry)}${controlScale === 1 ? "" : ` scale(${controlScale})`}`}
          style={{ cursor: "grab" }}
          onPointerDown={(event) => onRotateStart(element.id, event)}
          onClick={(event) => event.stopPropagation()}
        >
          <line
            x1={0}
            y1={0}
            x2={0}
            y2={-28}
            stroke="var(--le-accent, #4f46e5)"
            vectorEffect="non-scaling-stroke"
            pointerEvents="none"
          />
          <circle cx={0} cy={-28} r={12} fill="transparent" />
          <circle
            cx={0}
            cy={-28}
            r={5}
            fill="white"
            stroke="var(--le-accent, #4f46e5)"
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        </g>
      )}
      {element.type === "rectangle" &&
        onResizeStart &&
        (["nw", "ne", "se", "sw"] as const).map((corner) => {
          const point = getRectangleCorner(geometry, corner);
          return (
            <g
              key={corner}
              data-resize-corner={corner}
              transform={`translate(${point.x} ${point.y})${controlScale === 1 ? "" : ` scale(${controlScale})`}`}
              style={{ cursor: resizeCursor(geometry.rotation, corner) }}
              onPointerDown={(event) =>
                onResizeStart(element.id, corner, event)
              }
              onClick={(event) => event.stopPropagation()}
            >
              <rect x={-10} y={-10} width={20} height={20} fill="transparent" />
              <rect
                x={-4}
                y={-4}
                width={8}
                height={8}
                rx={1}
                fill="white"
                stroke="var(--le-accent, #4f46e5)"
                strokeWidth={1.5}
                vectorEffect="non-scaling-stroke"
              />
            </g>
          );
        })}
    </g>
  );
}
