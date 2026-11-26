import { useEffect, useId, useRef, useState } from "react";
import type { LayoutElement } from "../core/document.ts";
import type { GridLetterAxis } from "../core/gridLabels.ts";
import {
  MAX_GRID_COPIES,
  type ElementGrid,
  type GridDirection,
} from "../core/operations.ts";
import { elementGeometry } from "./viewport.ts";
import {
  gridCopies,
  gridFits,
  gridPreview,
  parseGridCount,
  parseGridGap,
} from "./gridPreview.ts";

export interface GridDialogMessages {
  title: string;
  columns: string;
  rows: string;
  columnGap: string;
  rowGap: string;
  direction: string;
  southEast: string;
  southWest: string;
  northEast: string;
  northWest: string;
  letterAxis: string;
  lettersInRows: string;
  lettersInColumns: string;
  preview: string;
  /** `{count}` is replaced with the number of elements the grid adds. */
  total: string;
  /** `{max}` is replaced with the largest number a grid may add. */
  tooMany: string;
  submit: string;
  cancel: string;
}

export const defaultGridMessages: GridDialogMessages = {
  title: "Repeat as grid",
  columns: "Columns",
  rows: "Rows",
  columnGap: "Column gap",
  rowGap: "Row gap",
  direction: "Grow towards",
  southEast: "Right and down",
  southWest: "Left and down",
  northEast: "Right and up",
  northWest: "Left and up",
  letterAxis: "Label letters",
  lettersInRows: "Change with each row",
  lettersInColumns: "Change with each column",
  preview: "Preview",
  total: "{count} elements will be added.",
  tooMany: "A grid can add at most {max} elements.",
  submit: "Create grid",
  cancel: "Cancel",
};

const directions: [GridDirection, keyof GridDialogMessages][] = [
  ["south-east", "southEast"],
  ["south-west", "southWest"],
  ["north-east", "northEast"],
  ["north-west", "northWest"],
];

export function GridDialog({
  element,
  messages: overrides,
  onSubmit,
  onClose,
}: {
  /** The element to repeat; it stays in place as the first cell. */
  element: LayoutElement;
  messages?: Partial<GridDialogMessages> | undefined;
  onSubmit: (grid: ElementGrid) => void;
  onClose: () => void;
}) {
  const messages = { ...defaultGridMessages, ...overrides };
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [columnsText, setColumnsText] = useState("5");
  const [rowsText, setRowsText] = useState("2");
  const [columnGapText, setColumnGapText] = useState("10");
  const [rowGapText, setRowGapText] = useState("10");
  const [direction, setDirection] = useState<GridDirection>("south-east");
  const [letterAxis, setLetterAxis] = useState<GridLetterAxis>("rows");

  useEffect(() => {
    // Modal, so the drawing behind cannot change while the grid is described.
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  const columns = parseGridCount(columnsText);
  const rows = parseGridCount(rowsText);
  const columnGap = parseGridGap(columnGapText);
  const rowGap = parseGridGap(rowGapText);
  const counted = columns !== null && rows !== null;
  const fits = counted && gridFits(columns, rows);
  const size = elementGeometry(element);
  const label = element.type === "text" ? element.text : element.label;

  const grid: ElementGrid | null =
    fits && columnGap !== null && rowGap !== null
      ? {
          columns,
          rows,
          // The user thinks in gaps; the document operation takes the distance
          // between neighbouring origins.
          columnStep: size.width + columnGap,
          rowStep: size.height + rowGap,
          direction,
          letterAxis,
        }
      : null;
  const preview = fits
    ? gridPreview(label, columns, rows, direction, letterAxis)
    : null;

  function field(
    name: string,
    text: string,
    setText: (text: string) => void,
    valid: boolean,
    inputMode: "numeric" | "decimal",
  ) {
    return (
      <div className="le-editor__field">
        <label htmlFor={`${id}-${name}`}>
          {messages[name as keyof GridDialogMessages]}
        </label>
        <input
          id={`${id}-${name}`}
          type="text"
          inputMode={inputMode}
          value={text}
          aria-invalid={!valid || undefined}
          onChange={(event) => setText(event.currentTarget.value)}
        />
      </div>
    );
  }

  return (
    <dialog
      ref={dialog}
      className="le-editor__dialog"
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      // Keys typed here must not reach the editor's shortcuts (Delete, undo).
      onKeyDown={(event) => event.stopPropagation()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (grid) onSubmit(grid);
        }}
      >
        <h2 id={`${id}-title`}>{messages.title}</h2>
        <div className="le-editor__fields">
          {field(
            "columns",
            columnsText,
            setColumnsText,
            columns !== null,
            "numeric",
          )}
          {field("rows", rowsText, setRowsText, rows !== null, "numeric")}
          {field(
            "columnGap",
            columnGapText,
            setColumnGapText,
            columnGap !== null,
            "decimal",
          )}
          {field(
            "rowGap",
            rowGapText,
            setRowGapText,
            rowGap !== null,
            "decimal",
          )}
          <div className="le-editor__field le-editor__field--wide">
            <label htmlFor={`${id}-direction`}>{messages.direction}</label>
            <select
              id={`${id}-direction`}
              value={direction}
              onChange={(event) =>
                setDirection(event.currentTarget.value as GridDirection)
              }
            >
              {directions.map(([value, key]) => (
                <option key={value} value={value}>
                  {messages[key]}
                </option>
              ))}
            </select>
          </div>
          <div className="le-editor__field le-editor__field--wide">
            <label htmlFor={`${id}-letters`}>{messages.letterAxis}</label>
            <select
              id={`${id}-letters`}
              value={letterAxis}
              onChange={(event) =>
                setLetterAxis(event.currentTarget.value as GridLetterAxis)
              }
            >
              <option value="rows">{messages.lettersInRows}</option>
              <option value="columns">{messages.lettersInColumns}</option>
            </select>
          </div>
        </div>

        <p className="le-editor__section-label">{messages.preview}</p>
        {preview && (
          <div
            className="le-editor__grid-preview"
            data-more-columns={preview.moreColumns || undefined}
            data-more-rows={preview.moreRows || undefined}
            data-direction={direction}
          >
            <div
              className="le-editor__grid-cells"
              style={{
                gridTemplateColumns: `repeat(${preview.cells[0]?.length ?? 1}, minmax(0, 1fr))`,
              }}
            >
              {preview.cells.flatMap((row, rowIndex) =>
                row.map((cell, columnIndex) => (
                  <span
                    key={`${rowIndex}:${columnIndex}`}
                    className="le-editor__grid-cell"
                    data-source={cell.source || undefined}
                  >
                    {cell.label}
                  </span>
                )),
              )}
            </div>
          </div>
        )}
        {counted && !fits ? (
          <p className="le-editor__error" role="alert">
            {messages.tooMany.replace("{max}", String(MAX_GRID_COPIES))}
          </p>
        ) : (
          counted && (
            <p className="le-editor__hint" role="status">
              {messages.total.replace(
                "{count}",
                String(gridCopies(columns, rows)),
              )}
            </p>
          )
        )}

        <div className="le-editor__dialog-actions">
          <button type="button" onClick={onClose}>
            {messages.cancel}
          </button>
          <button type="submit" disabled={!grid} data-primary="true">
            {messages.submit}
          </button>
        </div>
      </form>
    </dialog>
  );
}
