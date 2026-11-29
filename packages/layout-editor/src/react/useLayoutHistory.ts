import { useRef, useState } from "react";
import type {
  LayoutDocument,
  RectangleColor,
  LayoutElement,
} from "../core/document.ts";
import type { RectangleBounds } from "../core/geometry.ts";
import {
  createHistory,
  commitDocument,
  undo,
  redo,
  type DocumentHistory,
} from "../core/history.ts";
import {
  reorderElement,
  moveElementToIndex,
  type LayerAction,
  moveElement,
  resizeRectangle,
  rotateElement,
  updateText,
  type TextChanges,
  setRectangleLabel,
  setRectangleColor,
  addElement,
  duplicateElement,
  setRectangleBounds,
  setElementCustomType,
  setElementsCustomType,
  deleteElements,
  moveElements,
  resizeDocument,
  repeatElementAsGrid,
  type ElementGrid,
} from "../core/operations.ts";

export interface HistoryState {
  canUndo: boolean;
  canRedo: boolean;
}

export function useLayoutHistory(
  initialDocument: LayoutDocument,
  onDocumentChange?: (document: LayoutDocument) => void,
  onHistoryChange?: (state: HistoryState) => void,
) {
  const [history, setHistory] = useState(() => createHistory(initialDocument));
  const current = useRef(history);
  function publish(next: DocumentHistory) {
    if (next === current.current) return;
    current.current = next;
    setHistory(next);
    onDocumentChange?.(next.present);
    onHistoryChange?.({
      canUndo: next.past.length > 0,
      canRedo: next.future.length > 0,
    });
  }
  return {
    document: history.present,
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    duplicate: (id: string, newId: string) =>
      publish(
        commitDocument(
          current.current,
          duplicateElement(current.current.present, id, newId),
        ),
      ),
    moveToIndex: (id: string, index: number) =>
      publish(
        commitDocument(
          current.current,
          moveElementToIndex(current.current.present, id, index),
        ),
      ),
    reorder: (id: string, action: LayerAction) =>
      publish(
        commitDocument(
          current.current,
          reorderElement(current.current.present, id, action),
        ),
      ),
    setBounds: (id: string, bounds: RectangleBounds) =>
      publish(
        commitDocument(
          current.current,
          setRectangleBounds(current.current.present, id, bounds),
        ),
      ),
    remove: (ids: readonly string[]) =>
      publish(
        commitDocument(
          current.current,
          deleteElements(current.current.present, ids),
        ),
      ),
    setCustomTypes: (ids: readonly string[], customType: string | undefined) =>
      publish(
        commitDocument(
          current.current,
          setElementsCustomType(current.current.present, ids, customType),
        ),
      ),
    add: (rectangle: LayoutElement) =>
      publish(
        commitDocument(
          current.current,
          addElement(current.current.present, rectangle),
        ),
      ),
    updateText: (id: string, changes: TextChanges) =>
      publish(
        commitDocument(
          current.current,
          updateText(current.current.present, id, changes),
        ),
      ),
    setColor: (id: string, property: RectangleColor, color: string) =>
      publish(
        commitDocument(
          current.current,
          setRectangleColor(current.current.present, id, property, color),
        ),
      ),
    repeatGrid: (id: string, grid: ElementGrid, newId: () => string) =>
      publish(
        commitDocument(
          current.current,
          repeatElementAsGrid(current.current.present, id, grid, newId),
        ),
      ),
    setCustomType: (id: string, customType: string | undefined) =>
      publish(
        commitDocument(
          current.current,
          setElementCustomType(current.current.present, id, customType),
        ),
      ),
    setLabel: (id: string, label: string) =>
      publish(
        commitDocument(
          current.current,
          setRectangleLabel(current.current.present, id, label),
        ),
      ),
    rotate: (id: string, degrees: number): number => {
      const next = rotateElement(current.current.present, id, degrees);
      publish(commitDocument(current.current, next));
      const element = next.elements.find((item) => item.id === id);
      if (!element) throw new Error(`Rectangle not found: ${id}`);
      return element.rotation ?? 0;
    },
    resize: (id: string, size: { width: number; height: number }) =>
      publish(
        commitDocument(
          current.current,
          resizeRectangle(current.current.present, id, size),
        ),
      ),
    /** Any valid document; commitDocument validates and detaches it. */
    replace: (document: LayoutDocument) =>
      publish(commitDocument(current.current, document)),
    resizeDocument: (size: { width: number; height: number }) =>
      publish(
        commitDocument(
          current.current,
          resizeDocument(current.current.present, size),
        ),
      ),
    moveMany: (ids: readonly string[], delta: { x: number; y: number }) =>
      publish(
        commitDocument(
          current.current,
          moveElements(current.current.present, ids, delta),
        ),
      ),
    move: (id: string, position: { x: number; y: number }) =>
      publish(
        commitDocument(
          current.current,
          moveElement(current.current.present, id, position),
        ),
      ),
    undo: () => publish(undo(current.current)),
    redo: () => publish(redo(current.current)),
  };
}
