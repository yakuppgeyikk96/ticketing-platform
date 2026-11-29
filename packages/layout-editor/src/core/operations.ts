import type {
  LayoutDocument,
  LayoutElement,
  TextElement,
  RectangleElement,
  RectangleColor,
} from "./document.ts";
import { validateDocument } from "./validation.ts";
import type { RectangleBounds } from "./geometry.ts";
import { gridLabel, type GridLetterAxis } from "./gridLabels.ts";

/** Applies position and dimensions atomically, preserving rotation and styling. */
export function setRectangleBounds(
  document: LayoutDocument,
  id: string,
  bounds: RectangleBounds,
): LayoutDocument {
  if (
    !document.elements.some(
      (element) => element.type === "rectangle" && element.id === id,
    )
  )
    throw new Error(`Rectangle not found: ${id}`);
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) =>
      element.type === "rectangle" && element.id === id
        ? {
            ...element,
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
          }
        : element,
    ),
  });
}

export function setRectangleColor(
  document: LayoutDocument,
  id: string,
  property: RectangleColor,
  color: string,
): LayoutDocument {
  if (
    !document.elements.some(
      (element) => element.type === "rectangle" && element.id === id,
    )
  )
    throw new Error(`Rectangle not found: ${id}`);
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) =>
      element.type === "rectangle" && element.id === id
        ? { ...element, style: { ...element.style, [property]: color } }
        : element,
    ),
  });
}

/** Sets plain label text, including an empty string to hide the label. */
export function setRectangleLabel(
  document: LayoutDocument,
  id: string,
  label: string,
): LayoutDocument {
  if (
    !document.elements.some(
      (element) => element.type === "rectangle" && element.id === id,
    )
  ) {
    throw new Error(`Rectangle not found: ${id}`);
  }
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) =>
      element.type === "rectangle" && element.id === id
        ? { ...element, label }
        : element,
    ),
  });
}

/** Sets an absolute clockwise angle around the center, normalized to [0, 360). */
export function rotateRectangle(
  document: LayoutDocument,
  id: string,
  degrees: number,
): LayoutDocument {
  if (
    !document.elements.some(
      (element) => element.type === "rectangle" && element.id === id,
    )
  ) {
    throw new Error(`Rectangle not found: ${id}`);
  }
  return rotateElement(document, id, degrees);
}

export function rotateElement(
  document: LayoutDocument,
  id: string,
  degrees: number,
): LayoutDocument {
  if (!document.elements.some((element) => element.id === id))
    throw new Error(`Element not found: ${id}`);
  if (!Number.isFinite(degrees)) {
    throw new Error("Rotation must be a finite number");
  }
  const remainder = degrees % 360;
  const rotation =
    remainder < 0 ? remainder + 360 : remainder === 0 ? 0 : remainder;
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) =>
      element.id === id ? { ...element, rotation } : element,
    ),
  });
}

/** Removes one rectangle without changing the order of the remaining elements. */
export function deleteElement(
  document: LayoutDocument,
  id: string,
): LayoutDocument {
  // Validate before removal so deleting an invalid element cannot hide bad input.
  checkedDocument(document);
  if (!document.elements.some((element) => element.id === id)) {
    throw new Error(`Rectangle not found: ${id}`);
  }
  return {
    ...document,
    elements: document.elements.filter((element) => element.id !== id),
  };
}

function checkedDocument(document: LayoutDocument): LayoutDocument {
  const result = validateDocument(document);
  if (!result.success) {
    const details = result.issues
      .map(({ path, message }) => `${path.join(".") || "document"}: ${message}`)
      .join("; ");
    throw new Error(`Invalid layout document: ${details}`);
  }
  return result.document;
}

/** Sets dimensions while preserving the unrotated top-left corner and rotation. */
export function resizeRectangle(
  document: LayoutDocument,
  id: string,
  size: { width: number; height: number },
): LayoutDocument {
  if (
    !document.elements.some(
      (element) => element.type === "rectangle" && element.id === id,
    )
  ) {
    throw new Error(`Rectangle not found: ${id}`);
  }
  const next: LayoutDocument = {
    ...document,
    elements: document.elements.map((element) =>
      element.type === "rectangle" && element.id === id
        ? { ...element, width: size.width, height: size.height }
        : element,
    ),
  };
  const result = validateDocument(next);
  if (!result.success) {
    const details = result.issues
      .map(({ path, message }) => `${path.join(".") || "document"}: ${message}`)
      .join("; ");
    throw new Error(`Invalid layout document: ${details}`);
  }
  return next;
}

/** Moves a rectangle to an absolute document position; drawing order is unchanged. */
export function moveElement(
  document: LayoutDocument,
  id: string,
  position: { x: number; y: number },
): LayoutDocument {
  if (!document.elements.some((element) => element.id === id)) {
    throw new Error(`Rectangle not found: ${id}`);
  }
  const next: LayoutDocument = {
    ...document,
    elements: document.elements.map((element) =>
      element.id === id
        ? { ...element, x: position.x, y: position.y }
        : element,
    ),
  };
  const result = validateDocument(next);
  if (!result.success) {
    const details = result.issues
      .map(({ path, message }) => `${path.join(".") || "document"}: ${message}`)
      .join("; ");
    throw new Error(`Invalid layout document: ${details}`);
  }
  return next;
}

/** Appends a rectangle at the front of the drawing without mutating the input. */
export function addRectangle(
  document: LayoutDocument,
  rectangle: RectangleElement,
): LayoutDocument {
  return addElement(document, rectangle);
}

export function addElement(
  document: LayoutDocument,
  element: LayoutElement,
): LayoutDocument {
  const copy =
    element.type === "rectangle"
      ? { ...element, style: { ...element.style } }
      : { ...element };
  return checkedDocument({
    ...document,
    elements: [...document.elements, copy],
  });
}

/**
 * Sets or clears the host-defined tag of any element. The editor attaches no
 * meaning to the value; `undefined` removes the field from the document.
 */
export function setElementCustomType(
  document: LayoutDocument,
  id: string,
  customType: string | undefined,
): LayoutDocument {
  if (!document.elements.some((element) => element.id === id))
    throw new Error(`Element not found: ${id}`);
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) => {
      if (element.id !== id) return element;
      const next = { ...element };
      // Absent, never `customType: undefined`: the saved JSON has no such key.
      delete next.customType;
      if (customType !== undefined) next.customType = customType;
      return next;
    }),
  });
}

/**
 * Changes the size of the drawing area. Elements keep their coordinates, so
 * shrinking can leave some outside the boundary; nothing is deleted.
 */
export function resizeDocument(
  document: LayoutDocument,
  size: { width: number; height: number },
): LayoutDocument {
  return checkedDocument({
    ...document,
    width: size.width,
    height: size.height,
  });
}

/** Shifts several elements by the same distance as one edit. */
export function moveElements(
  document: LayoutDocument,
  ids: readonly string[],
  delta: { x: number; y: number },
): LayoutDocument {
  const targets = existingIds(document, ids);
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) =>
      targets.has(element.id)
        ? { ...element, x: element.x + delta.x, y: element.y + delta.y }
        : element,
    ),
  });
}

/** Sets or clears the custom type of several elements as one edit. */
export function setElementsCustomType(
  document: LayoutDocument,
  ids: readonly string[],
  customType: string | undefined,
): LayoutDocument {
  const targets = existingIds(document, ids);
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) => {
      if (!targets.has(element.id)) return element;
      const next = { ...element };
      delete next.customType;
      if (customType !== undefined) next.customType = customType;
      return next;
    }),
  });
}

/** Removes several elements as one edit, keeping the order of the rest. */
export function deleteElements(
  document: LayoutDocument,
  ids: readonly string[],
): LayoutDocument {
  // Validate before removal so deleting an invalid element cannot hide bad input.
  checkedDocument(document);
  const targets = existingIds(document, ids);
  return {
    ...document,
    elements: document.elements.filter((element) => !targets.has(element.id)),
  };
}

// A bulk edit that names a missing element is a caller bug, not a partial edit.
function existingIds(
  document: LayoutDocument,
  ids: readonly string[],
): Set<string> {
  const present = new Set(document.elements.map((element) => element.id));
  for (const id of ids) {
    if (!present.has(id)) throw new Error(`Element not found: ${id}`);
  }
  return new Set(ids);
}

export type TextChanges = Partial<
  Pick<TextElement, "text" | "fontSize" | "color">
>;

export function updateText(
  document: LayoutDocument,
  id: string,
  changes: TextChanges,
): LayoutDocument {
  const source = document.elements.find((element) => element.id === id);
  if (source?.type !== "text") throw new Error(`Text not found: ${id}`);
  return checkedDocument({
    ...document,
    elements: document.elements.map((element) =>
      element === source ? { ...source, ...changes } : element,
    ),
  });
}

export type LayerAction = "forward" | "backward" | "front" | "back";

/** Array order is paint order: the last element is in front. */
export function reorderElement(
  document: LayoutDocument,
  id: string,
  action: LayerAction,
): LayoutDocument {
  checkedDocument(document);
  const index = document.elements.findIndex((element) => element.id === id);
  if (index < 0) throw new Error(`Rectangle not found: ${id}`);
  let target: number;
  switch (action) {
    case "forward":
      target = Math.min(index + 1, document.elements.length - 1);
      break;
    case "backward":
      target = Math.max(index - 1, 0);
      break;
    case "front":
      target = document.elements.length - 1;
      break;
    case "back":
      target = 0;
      break;
    default:
      throw new Error(`Unknown layer action: ${String(action)}`);
  }
  return moveElementToIndex(document, id, target);
}

/** Moves to a final paint-order index in one edit; the last index is the front. */
export function moveElementToIndex(
  document: LayoutDocument,
  id: string,
  target: number,
): LayoutDocument {
  checkedDocument(document);
  const index = document.elements.findIndex((element) => element.id === id);
  if (index < 0) throw new Error(`Rectangle not found: ${id}`);
  if (
    !Number.isInteger(target) ||
    target < 0 ||
    target >= document.elements.length
  )
    throw new Error(
      "Layer index must be an integer within the document's element range",
    );
  if (index === target) return document;
  const elements = [...document.elements];
  const [element] = elements.splice(index, 1);
  if (!element) throw new Error(`Rectangle not found: ${id}`);
  elements.splice(target, 0, element);
  return { ...document, elements };
}

/** Creates an independent copy at the front, offset in document coordinates. */
export function duplicateRectangle(
  document: LayoutDocument,
  id: string,
  newId: string,
  offset = { x: 24, y: 24 },
): LayoutDocument {
  const source = document.elements.find((element) => element.id === id);
  if (source?.type !== "rectangle")
    throw new Error(`Rectangle not found: ${id}`);
  return addRectangle(document, {
    ...source,
    id: newId,
    x: source.x + offset.x,
    y: source.y + offset.y,
    style: { ...source.style },
  });
}

export function duplicateElement(
  document: LayoutDocument,
  id: string,
  newId: string,
): LayoutDocument {
  const source = document.elements.find((element) => element.id === id);
  if (source?.type !== "text") return duplicateRectangle(document, id, newId);
  return addElement(document, {
    ...source,
    id: newId,
    x: source.x + 24,
    y: source.y + 24,
  });
}

export type GridDirection =
  "north-east" | "north-west" | "south-east" | "south-west";

export interface ElementGrid {
  /** Cells per row and per column, counting the source element. */
  columns: number;
  rows: number;
  /** Distance between the origins of neighbouring cells, in document units. */
  columnStep: number;
  rowStep: number;
  /** Where the grid grows from the source, which stays in its corner. */
  direction: GridDirection;
  /** Axis along which the letter part of a label such as "A1" advances. */
  letterAxis: GridLetterAxis;
}

/** Copies one repeat may add; the editor is not measured beyond this yet. */
export const MAX_GRID_COPIES = 2000;

/**
 * Repeats one element as a grid. The source keeps its place and identity; the
 * copies are appended in front, row by row, and carry its size, style, rotation
 * and custom type. Labels made of letters and digits continue their sequence
 * away from the source. The grid follows the document axes even when the
 * source is rotated.
 */
export function repeatElementAsGrid(
  document: LayoutDocument,
  id: string,
  grid: ElementGrid,
  newId: () => string,
): LayoutDocument {
  const source = document.elements.find((element) => element.id === id);
  if (!source) throw new Error(`Element not found: ${id}`);
  for (const count of [grid.columns, grid.rows]) {
    if (!Number.isSafeInteger(count) || count < 1)
      throw new Error("Grid columns and rows must be positive integers");
  }
  const copies = grid.columns * grid.rows - 1;
  if (copies > MAX_GRID_COPIES)
    throw new Error(`A grid may add at most ${MAX_GRID_COPIES} elements`);
  for (const [count, step] of [
    [grid.columns, grid.columnStep],
    [grid.rows, grid.rowStep],
  ] as const) {
    // A step is only used, and so only checked, along an axis that repeats.
    if (count > 1 && (!Number.isFinite(step) || step <= 0))
      throw new Error("Grid steps must be positive finite numbers");
  }
  if (copies === 0) return checkedDocument(document);

  const signX = grid.direction.endsWith("east") ? 1 : -1;
  const signY = grid.direction.startsWith("south") ? 1 : -1;
  const added: LayoutElement[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let column = 0; column < grid.columns; column++) {
      if (row === 0 && column === 0) continue;
      const position = {
        id: newId(),
        x: source.x + signX * column * grid.columnStep,
        y: source.y + signY * row * grid.rowStep,
      };
      added.push(
        source.type === "text"
          ? {
              ...source,
              ...position,
              text: gridLabel(source.text, column, row, grid.letterAxis),
            }
          : {
              ...source,
              ...position,
              label: gridLabel(source.label, column, row, grid.letterAxis),
              style: { ...source.style },
            },
      );
    }
  }
  // One validation for the whole grid; it also rejects duplicate new IDs.
  return checkedDocument({
    ...document,
    elements: [...document.elements, ...added],
  });
}

export const moveRectangle = moveElement;

export const deleteRectangle = deleteElement;

export const reorderRectangle = reorderElement;

export const moveRectangleToIndex = moveElementToIndex;
