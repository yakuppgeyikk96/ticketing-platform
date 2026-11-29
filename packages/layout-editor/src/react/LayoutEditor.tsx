import {
  useState,
  useRef,
  useImperativeHandle,
  type CSSProperties,
  type Ref,
  type KeyboardEvent,
} from "react";
import type { LayoutDocument, RectangleColor } from "../core/document.ts";
import { Scene, type SceneHandle } from "./Scene.tsx";
import { createDefaultRectangle } from "./newRectangle.ts";
import { useLayoutHistory, type HistoryState } from "./useLayoutHistory.ts";
import { useRectangleDrag } from "./useRectangleDrag.ts";
import {
  MultiSelectionPanel,
  PositionPanel,
  type CustomTypeOption,
  type PositionPanelMessages,
} from "./PositionPanel.tsx";
import {
  CursorPosition,
  type CursorPositionHandle,
} from "./CursorPosition.tsx";
import "./editor.css";
import { useEditorFullscreen } from "./useEditorFullscreen.ts";
import { LayerList } from "./LayerList.tsx";
import { EditorIcon } from "./EditorIcon.tsx";
import type { RectangleBounds } from "../core/geometry.ts";
import type { LayerAction } from "../core/operations.ts";
import type { ElementGrid } from "../core/operations.ts";
import type { DrawnRectangle } from "./useRectangleDraw.ts";
import { GridDialog, type GridDialogMessages } from "./GridDialog.tsx";
import { nextSelection, sameSelection } from "./selection.ts";
import { SizeDialog, type SizeDialogMessages } from "./SizeDialog.tsx";

export interface LayoutEditorHandle {
  reorderRectangle: (id: string, action: LayerAction) => void;
  fitToScreen: () => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  addRectangle: () => void;
  addText: () => void;
  setRectangleColor: (
    id: string,
    property: RectangleColor,
    color: string,
  ) => void;
  setRectangleLabel: (id: string, label: string) => void;
  rotateRectangle: (id: string, degrees: number) => void;
  undo: () => void;
  redo: () => void;
  moveRectangle: (id: string, position: { x: number; y: number }) => void;
  resizeRectangle: (
    id: string,
    size: { width: number; height: number },
  ) => void;
  /** Replaces the whole drawing as one undoable edit, e.g. after an import. */
  replaceDocument: (document: LayoutDocument) => void;
}

export interface LayoutEditorProps {
  /** Initialization only; remount with a new key to open another document. */
  initialDocument: LayoutDocument;
  label: string;
  /** Every selected element, in the order they were chosen; empty for none. */
  onSelectionChange?: (ids: string[]) => void;
  onDocumentChange?: (document: LayoutDocument) => void;
  onHistoryChange?: (state: HistoryState) => void;
  /** Supply localized messages to show the built-in position panel. */
  positionMessages?: PositionPanelMessages;
  /**
   * Tags the user may attach to elements, stored as `customType`. Their meaning
   * belongs to the host. Omit to hide the field.
   */
  customTypes?: readonly CustomTypeOption[];
  /** Localized text of the grid dialog; missing entries fall back to English. */
  gridMessages?: Partial<GridDialogMessages>;
  /** Localized text of the drawing size dialog; falls back to English. */
  sizeMessages?: Partial<SizeDialogMessages>;
  fitToScreenLabel?: string;
  zoomLabel?: string;
  cursorLabel?: string;
  addRectangleLabel?: string;
  addTextLabel?: string;
  newTextLabel?: string;
  newRectangleLabel?: string;
  deleteLabel?: string;
  selectToolLabel?: string;
  drawRectangleLabel?: string;
  gridLabel?: string;
  undoLabel?: string;
  redoLabel?: string;
  fullscreenLabel?: string;
  exitFullscreenLabel?: string;
  ref?: Ref<LayoutEditorHandle>;
  className?: string;
  style?: CSSProperties;
}

export function LayoutEditor({
  initialDocument,
  label,
  onSelectionChange,
  onDocumentChange,
  onHistoryChange,
  positionMessages,
  customTypes,
  gridMessages,
  sizeMessages,
  fitToScreenLabel = "Fit to screen",
  zoomLabel = "Zoom",
  cursorLabel = "Pointer coordinates",
  addRectangleLabel = "Add rectangle",
  addTextLabel = "Add text",
  newTextLabel = "Text",
  newRectangleLabel = "Rectangle",
  deleteLabel = "Delete",
  selectToolLabel = "Select",
  drawRectangleLabel = "Draw rectangle",
  gridLabel = "Grid",
  undoLabel = "Undo",
  redoLabel = "Redo",
  fullscreenLabel = "Full screen",
  exitFullscreenLabel = "Exit full screen",
  ref,
  className,
  style,
}: LayoutEditorProps) {
  const root = useRef<HTMLDivElement>(null);
  const fullscreen = useEditorFullscreen(root);
  const [showGrid, setShowGrid] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [selectedIds, setSelectedIds] = useState<readonly string[]>([]);
  // Editing one element's geometry needs exactly one selected.
  const selectedId = selectedIds.length === 1 ? (selectedIds[0] ?? null) : null;
  const [tool, setTool] = useState<"select" | "rectangle">("select");
  const [gridOpen, setGridOpen] = useState(false);
  const [sizeOpen, setSizeOpen] = useState(false);
  const cursor = useRef<CursorPositionHandle>(null);
  const scene = useRef<SceneHandle>(null);
  function setSelection(next: readonly string[]) {
    if (sameSelection(selectedIds, next)) return;
    setSelectedIds(next);
    onSelectionChange?.([...next]);
  }
  function select(id: string | null, additive = false) {
    setSelection(nextSelection(selectedIds, id, additive));
  }
  const history = useLayoutHistory(
    initialDocument,
    (document) => {
      // Deleting or undoing may remove selected elements.
      if (selectedIds.length > 0) {
        const present = new Set(document.elements.map((element) => element.id));
        setSelection(selectedIds.filter((id) => present.has(id)));
      }
      onDocumentChange?.(document);
    },
    onHistoryChange,
  );
  const drag = useRectangleDrag(
    history.document,
    selectedIds,
    select,
    history.move,
    history.moveMany,
  );
  function selectMany(ids: string[], additive: boolean) {
    if (!additive) return setSelection(ids);
    const current = new Set(selectedIds);
    setSelection([...selectedIds, ...ids.filter((id) => !current.has(id))]);
  }
  function cancelInteractions() {
    drag.cancel();
    scene.current?.cancelGesture();
  }
  function selectLayer(id: string, additive: boolean) {
    cancelInteractions();
    setTool("select");
    select(id, additive);
  }
  function fitToScreen() {
    cancelInteractions();
    scene.current?.fit();
  }
  function add(type: "rectangle" | "text" = "rectangle") {
    cancelInteractions();
    const center = scene.current?.getViewportCenter();
    if (!center) return;
    const id = crypto.randomUUID();
    history.add(
      type === "rectangle"
        ? createDefaultRectangle(id, center, newRectangleLabel)
        : {
            id,
            type,
            ...center,
            text: newTextLabel,
            color: "#202124",
            fontSize: 24,
          },
    );
    select(id);
    setTool("select");
  }
  function chooseTool(next: "select" | "rectangle") {
    cancelInteractions();
    setTool(next);
    scene.current?.focus();
  }
  function completeDrawing(bounds: DrawnRectangle) {
    const id = crypto.randomUUID();
    const rectangle = createDefaultRectangle(
      id,
      { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 },
      newRectangleLabel,
    );
    history.add({ ...rectangle, ...bounds });
    select(id);
    setTool("select");
  }
  function duplicateSelected() {
    if (!selectedId) return;
    cancelInteractions();
    const id = crypto.randomUUID();
    history.duplicate(selectedId, id);
    select(id);
    setTool("select");
    scene.current?.focus();
  }
  function fitAfterRender() {
    // The scene fits the document it was last rendered with.
    requestAnimationFrame(() => scene.current?.fit());
  }
  function replaceDocument(document: LayoutDocument) {
    cancelInteractions();
    history.replace(document);
    setSelection([]);
    setTool("select");
    fitAfterRender();
  }
  function openSize() {
    cancelInteractions();
    setSizeOpen(true);
  }
  function closeSize() {
    setSizeOpen(false);
    scene.current?.focus();
  }
  function resizeDrawing(size: { width: number; height: number }) {
    history.resizeDocument(size);
    closeSize();
    fitAfterRender();
  }
  function openGrid() {
    if (!selectedId) return;
    cancelInteractions();
    setTool("select");
    setGridOpen(true);
  }
  function closeGrid() {
    setGridOpen(false);
    scene.current?.focus();
  }
  function repeatSelectedAsGrid(grid: ElementGrid) {
    if (!selectedId) return;
    const copies: string[] = [];
    history.repeatGrid(selectedId, grid, () => {
      const id = crypto.randomUUID();
      copies.push(id);
      return id;
    });
    // Select the whole grid so it can be moved or tagged straight away.
    setSelection([selectedId, ...copies]);
    closeGrid();
  }
  function setSelectedCustomType(customType: string | undefined) {
    cancelInteractions();
    history.setCustomTypes(selectedIds, customType);
  }
  function deleteSelected() {
    if (selectedIds.length === 0) return;
    cancelInteractions();
    history.remove(selectedIds);
    // Keep keyboard navigation usable after the focused SVG element disappears.
    scene.current?.focus();
  }
  function move(id: string, position: { x: number; y: number }) {
    cancelInteractions();
    history.move(id, position);
  }
  function undo() {
    cancelInteractions();
    history.undo();
  }
  function resize(id: string, size: { width: number; height: number }) {
    cancelInteractions();
    history.resize(id, size);
  }
  function resizeBounds(id: string, bounds: RectangleBounds) {
    cancelInteractions();
    history.setBounds(id, bounds);
  }
  function rotate(id: string, degrees: number) {
    cancelInteractions();
    return history.rotate(id, degrees);
  }
  function setLabel(id: string, label: string) {
    cancelInteractions();
    history.setLabel(id, label);
  }
  function setColor(id: string, property: RectangleColor, color: string) {
    cancelInteractions();
    history.setColor(id, property, color);
  }
  function reorderLayer(id: string, index: number) {
    cancelInteractions();
    history.moveToIndex(id, index);
  }
  function reorder(id: string, action: LayerAction) {
    cancelInteractions();
    history.reorder(id, action);
  }
  function redo() {
    cancelInteractions();
    history.redo();
  }
  useImperativeHandle(ref, () => ({
    reorderRectangle: reorder,
    fitToScreen,
    addRectangle: () => add(),
    addText: () => add("text"),
    duplicateSelected,
    deleteSelected,
    moveRectangle: move,
    resizeRectangle: resize,
    rotateRectangle: rotate,
    setRectangleLabel: setLabel,
    setRectangleColor: setColor,
    replaceDocument,
    undo,
    redo,
  }));
  function key(event: KeyboardEvent<HTMLElement>) {
    const target = event.target;
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      (target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable]"))
    )
      return;
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      !event.shiftKey &&
      event.key.toLowerCase() === "d"
    ) {
      event.preventDefault();
      if (!event.repeat) duplicateSelected();
      return;
    }
    if (
      (event.key === "Delete" || event.key === "Backspace") &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    ) {
      if (selectedIds.length > 0) {
        event.preventDefault();
        deleteSelected();
      }
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      if (scene.current?.cancelGesture() || tool === "rectangle") {
        setTool("select");
        return;
      }
      if (!drag.cancel()) select(null);
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
    }
  }
  const selected = history.document.elements.find(
    (element) => element.id === selectedId,
  );
  const selectedSet = new Set(selectedIds);
  const selectedElements =
    selectedIds.length > 1
      ? history.document.elements.filter((element) =>
          selectedSet.has(element.id),
        )
      : [];
  return (
    <div
      ref={root}
      data-fullscreen={fullscreen.active || undefined}
      className={["le-editor", className].filter(Boolean).join(" ")}
      style={style}
      onKeyDown={key}
    >
      <div className="le-editor__toolbar">
        <button
          className="le-editor__icon-button"
          type="button"
          disabled={!history.canUndo}
          onClick={undo}
          aria-label={undoLabel}
          title={undoLabel}
        >
          <EditorIcon name="undo" />
        </button>
        <button
          className="le-editor__icon-button"
          type="button"
          disabled={!history.canRedo}
          onClick={redo}
          aria-label={redoLabel}
          title={redoLabel}
        >
          <EditorIcon name="redo" />
        </button>
        <span className="le-editor__tool-divider" aria-hidden="true" />
        <button
          type="button"
          aria-pressed={tool === "select"}
          onClick={() => chooseTool("select")}
        >
          <EditorIcon name="selection" />
          {selectToolLabel}
        </button>
        <button
          type="button"
          aria-pressed={tool === "rectangle"}
          onClick={() => chooseTool("rectangle")}
        >
          <EditorIcon name="draw" />
          {drawRectangleLabel}
        </button>
        <span className="le-editor__tool-divider" aria-hidden="true" />
        <button type="button" onClick={() => add()}>
          <EditorIcon name="rectangle" />
          {addRectangleLabel}
        </button>
        <button type="button" onClick={() => add("text")}>
          {addTextLabel}
        </button>
        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={deleteSelected}
        >
          <EditorIcon name="delete" />
          {deleteLabel}
        </button>
        <span className="le-editor__tool-divider" aria-hidden="true" />
        <button
          type="button"
          aria-pressed={showGrid}
          onClick={() => {
            cancelInteractions();
            setShowGrid((value) => !value);
          }}
        >
          {gridLabel}
        </button>
        <button
          className="le-editor__icon-button le-editor__fullscreen"
          data-fullscreen-toggle
          type="button"
          disabled={fullscreen.pending}
          aria-pressed={fullscreen.active}
          aria-label={fullscreen.active ? exitFullscreenLabel : fullscreenLabel}
          title={fullscreen.active ? exitFullscreenLabel : fullscreenLabel}
          onClick={() => {
            cancelInteractions();
            void fullscreen.toggle();
          }}
        >
          <EditorIcon
            name={fullscreen.active ? "exitFullscreen" : "fullscreen"}
          />
        </button>
      </div>
      <div
        className="le-editor__body"
        data-has-panel={Boolean(positionMessages)}
      >
        <div className="le-editor__scene">
          <Scene
            tool={tool}
            showGrid={showGrid}
            onDraw={completeDrawing}
            onResizeBounds={resizeBounds}
            onRotate={rotate}
            onZoomChange={setZoom}
            ref={scene}
            document={history.document}
            label={label}
            selection={{ ids: selectedIds, select, selectMany }}
            interaction={drag.interaction}
            onPointerPosition={(point) => cursor.current?.update(point)}
          />
        </div>
        {positionMessages && (
          <aside
            className="le-editor__inspector"
            aria-label={positionMessages.title}
          >
            <LayerList
              elements={history.document.elements}
              selectedIds={selectedIds}
              onSelect={selectLayer}
              onReorder={reorderLayer}
              title={positionMessages.layerList ?? "Layers"}
              emptyLabel={positionMessages.emptyLayers ?? "No elements yet."}
              unnamedLabel={positionMessages.unnamedElement ?? "Rectangle"}
            />
            {selectedElements.length > 1 ? (
              <MultiSelectionPanel
                elements={selectedElements}
                messages={positionMessages}
                customTypes={customTypes}
                onCustomTypeChange={setSelectedCustomType}
                deleteLabel={deleteLabel}
                onDelete={deleteSelected}
              />
            ) : selected ? (
              <PositionPanel
                element={selected}
                messages={positionMessages}
                onDuplicate={duplicateSelected}
                onRepeatGrid={openGrid}
                layerOrder={{
                  index: history.document.elements.findIndex(
                    (element) => element.id === selected.id,
                  ),
                  count: history.document.elements.length,
                  onReorder: reorder,
                }}
                onTextChange={history.updateText}
                customTypes={customTypes}
                onCustomTypeChange={history.setCustomType}
                onMove={move}
                onResize={resize}
                onRotate={rotate}
                onLabelChange={setLabel}
                onColorChange={setColor}
              />
            ) : (
              <div className="le-editor__empty">
                <span className="le-editor__empty-icon">
                  <EditorIcon name="selection" />
                </span>
                <h2>{positionMessages.title}</h2>
                <p className="le-editor__hint">
                  {positionMessages.emptySelection ??
                    "Select an element to edit its properties."}
                </p>
              </div>
            )}
          </aside>
        )}
      </div>
      <div className="le-editor__status">
        <button
          type="button"
          data-drawing-size
          onClick={openSize}
          aria-label={`${sizeMessages?.title ?? "Drawing size"}: ${history.document.width} × ${history.document.height}`}
          title={sizeMessages?.title ?? "Drawing size"}
        >
          {history.document.width} × {history.document.height}
        </button>
        <button type="button" onClick={fitToScreen}>
          {fitToScreenLabel}
        </button>
        <span aria-label={zoomLabel}>{Math.round(zoom * 1000) / 10}%</span>
        <CursorPosition ref={cursor} label={cursorLabel} />
      </div>
      {sizeOpen && (
        <SizeDialog
          width={history.document.width}
          height={history.document.height}
          messages={sizeMessages}
          onSubmit={resizeDrawing}
          onClose={closeSize}
        />
      )}
      {gridOpen && selected && (
        <GridDialog
          key={selected.id}
          element={selected}
          messages={gridMessages}
          onSubmit={repeatSelectedAsGrid}
          onClose={closeGrid}
        />
      )}
    </div>
  );
}
