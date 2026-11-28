import type { LayoutElement } from "../core/document.ts";
import { rectangleAlignmentBounds } from "./alignment.ts";
import { elementGeometry } from "./viewport.ts";

export interface Area {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The rectangle spanned by two corners, whichever way it was dragged. */
export function areaBetween(
  start: { x: number; y: number },
  end: { x: number; y: number },
): Area {
  return {
    x: Math.min(start.x, end.x),
    y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x),
    height: Math.abs(end.y - start.y),
  };
}

/**
 * IDs of the elements the area touches, in drawing order. Touching is enough:
 * an element does not have to be fully inside. Rotated elements are tested by
 * the axis-aligned bounds of their corners.
 */
export function elementsInArea(
  elements: readonly LayoutElement[],
  area: Area,
): string[] {
  const right = area.x + area.width;
  const bottom = area.y + area.height;
  return elements
    .filter((element) => {
      const bounds = rectangleAlignmentBounds(elementGeometry(element));
      return (
        bounds.left <= right &&
        bounds.right >= area.x &&
        bounds.top <= bottom &&
        bounds.bottom >= area.y
      );
    })
    .map((element) => element.id);
}
