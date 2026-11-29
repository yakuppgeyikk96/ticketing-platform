export type {
  LayoutDocument,
  LayoutElement,
  RectangleElement,
  TextElement,
  RectangleStyle,
  RectangleColor,
} from "./core/document.ts";
export { validateDocument } from "./core/validation.ts";
export { parseDocument, serializeDocument } from "./core/serialization.ts";
export { createHistory, commitDocument, undo, redo } from "./core/history.ts";
export { getRectangleCorner, resizeFromCorner } from "./core/geometry.ts";
export type {
  ResizeCorner,
  RectangleGeometry,
  RectangleBounds,
  DocumentPoint,
} from "./core/geometry.ts";
export type { DocumentHistory } from "./core/history.ts";
export {
  moveElement,
  deleteElement,
  reorderElement,
  moveElementToIndex,
  addElement,
  duplicateElement,
  updateText,
  addRectangle,
  duplicateRectangle,
  moveRectangle,
  resizeRectangle,
  rotateRectangle,
  rotateElement,
  deleteRectangle,
  setRectangleLabel,
  setRectangleColor,
  setRectangleBounds,
  setElementCustomType,
  setElementsCustomType,
  deleteElements,
  moveElements,
  resizeDocument,
  repeatElementAsGrid,
  MAX_GRID_COPIES,
} from "./core/operations.ts";
export type { ElementGrid, GridDirection } from "./core/operations.ts";
export { gridLabel } from "./core/gridLabels.ts";
export type { GridLetterAxis } from "./core/gridLabels.ts";
export type {
  DocumentValidationIssue,
  DocumentValidationResult,
} from "./core/validation.ts";

export { reorderRectangle, moveRectangleToIndex } from "./core/operations.ts";
export type { LayerAction } from "./core/operations.ts";
