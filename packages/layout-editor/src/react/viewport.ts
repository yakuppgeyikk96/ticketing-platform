import type { LayoutDocument, LayoutElement } from "../core/document.ts";
import { getRectangleCorner } from "../core/geometry.ts";

export interface Viewport {
  x: number;
  y: number;
  zoom: number;
}
export interface ViewportSize {
  width: number;
  height: number;
}

/** Keeps the document point under a viewport-relative CSS pixel stationary. */
export function zoomAt(
  view: Viewport,
  anchor: { x: number; y: number },
  zoom: number,
): Viewport {
  const next = Math.min(8, Math.max(Math.min(0.01, view.zoom), zoom));
  return {
    x: view.x + anchor.x / view.zoom - anchor.x / next,
    y: view.y + anchor.y / view.zoom - anchor.y / next,
    zoom: next,
  };
}

/** Fits the document boundary, centered with a CSS-pixel margin. */
export function fitViewport(
  size: ViewportSize,
  document: ViewportSize & { x?: number; y?: number },
): Viewport {
  const padding = Math.min(24, size.width / 4, size.height / 4);
  const zoom = Math.min(
    8,
    (size.width - padding * 2) / document.width,
    (size.height - padding * 2) / document.height,
  );
  return {
    x: (document.x ?? 0) + (document.width - size.width / zoom) / 2,
    y: (document.y ?? 0) + (document.height - size.height / zoom) / 2,
    zoom,
  };
}

/** WheelEvent deltaMode: pixels, lines or pages. Cap large deltas for predictable zoom. */
export function wheelZoomFactor(
  delta: number,
  mode: number,
  pageHeight: number,
): number {
  const pixels = delta * (mode === 1 ? 16 : mode === 2 ? pageHeight : 1);
  return Math.exp(-Math.max(-240, Math.min(240, pixels)) * 0.002);
}

/**
 * Wheel or two-finger scroll as a pan in CSS pixels. A mouse wheel has one
 * axis, so Shift turns its vertical movement into a horizontal pan.
 */
export function wheelPanDelta(
  event: {
    deltaX: number;
    deltaY: number;
    deltaMode: number;
    shiftKey: boolean;
  },
  pageHeight: number,
): { x: number; y: number } {
  const unit =
    event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? pageHeight : 1;
  const x = event.deltaX * unit;
  const y = event.deltaY * unit;
  return event.shiftKey && x === 0 ? { x: y, y: 0 } : { x, y };
}

/**
 * A trackpad pinch arrives as a Ctrl+wheel with small pixel deltas, far finer
 * than a wheel notch; scale it up so pinching zooms at a usable speed.
 */
export function pinchZoomDelta(delta: number, mode: number): number {
  return mode === 0 && Math.abs(delta) < 50 ? delta * 4 : delta;
}

let measureContext: CanvasRenderingContext2D | null = null;

export function elementGeometry(element: LayoutElement) {
  if (element.type === "rectangle") return element;
  if (!measureContext && typeof document !== "undefined")
    measureContext = document.createElement("canvas").getContext("2d");
  let width = element.text.length * element.fontSize;
  if (measureContext) {
    measureContext.font = `${element.fontSize}px sans-serif`;
    width = measureContext.measureText(element.text).width;
  }
  return {
    x: element.x,
    y: element.y,
    width,
    height: element.fontSize,
    rotation: element.rotation ?? 0,
  };
}

/** Include artwork outside the document boundary, including rotated corners. */
export function documentViewportBounds(document: LayoutDocument) {
  let left = 0,
    top = 0,
    right = document.width,
    bottom = document.height;
  for (const element of document.elements) {
    const geometry = elementGeometry(element);
    const stroke =
      element.type === "rectangle" ? element.style.strokeWidth / 2 : 0;
    for (const corner of ["nw", "ne", "se", "sw"] as const) {
      const point = getRectangleCorner(geometry, corner);
      left = Math.min(left, point.x - stroke);
      top = Math.min(top, point.y - stroke);
      right = Math.max(right, point.x + stroke);
      bottom = Math.max(bottom, point.y + stroke);
    }
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}
