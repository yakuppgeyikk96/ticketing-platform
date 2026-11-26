import { gridLabel, type GridLetterAxis } from "../core/gridLabels.ts";
import { MAX_GRID_COPIES, type GridDirection } from "../core/operations.ts";

/** Text of a count field as a whole number of at least one, or null. */
export function parseGridCount(text: string): number | null {
  if (!/^\s*\d+\s*$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) && value >= 1 ? value : null;
}

/** Text of a gap field as a finite distance of at least zero, or null. */
export function parseGridGap(text: string): number | null {
  if (!text.trim()) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

export function gridCopies(columns: number, rows: number): number {
  return columns * rows - 1;
}

export function gridFits(columns: number, rows: number): boolean {
  return gridCopies(columns, rows) <= MAX_GRID_COPIES;
}

export interface GridPreview {
  /** Labels as they will appear on screen: rows top to bottom, left to right. */
  cells: { label: string; source: boolean }[][];
  /** The grid continues beyond the cells shown, away from the source. */
  moreColumns: boolean;
  moreRows: boolean;
}

/**
 * The corner of the grid nearest the source, laid out the way it will be
 * drawn: the source sits in the corner the grid grows away from.
 */
export function gridPreview(
  label: string,
  columns: number,
  rows: number,
  direction: GridDirection,
  letterAxis: GridLetterAxis,
  maxColumns = 4,
  maxRows = 3,
): GridPreview {
  const shownColumns = Math.min(columns, maxColumns);
  const shownRows = Math.min(rows, maxRows);
  const east = direction.endsWith("east");
  const south = direction.startsWith("south");
  const cells = Array.from({ length: shownRows }, (_, visualRow) => {
    const row = south ? visualRow : shownRows - 1 - visualRow;
    return Array.from({ length: shownColumns }, (_, visualColumn) => {
      const column = east ? visualColumn : shownColumns - 1 - visualColumn;
      return {
        label: gridLabel(label, column, row, letterAxis),
        source: row === 0 && column === 0,
      };
    });
  });
  return {
    cells,
    moreColumns: columns > shownColumns,
    moreRows: rows > shownRows,
  };
}
