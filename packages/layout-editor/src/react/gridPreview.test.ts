import { assert, test } from "vitest";
import {
  gridCopies,
  gridFits,
  gridPreview,
  parseGridCount,
  parseGridGap,
} from "./gridPreview.ts";

function labels(preview: ReturnType<typeof gridPreview>) {
  return preview.cells.map((row) => row.map((cell) => cell.label));
}

test("counts are whole numbers from one; gaps are distances from zero", () => {
  assert.equal(parseGridCount("5"), 5);
  assert.equal(parseGridCount(" 12 "), 12);
  for (const text of ["", "0", "-2", "1.5", "2e3", "abc"]) {
    assert.isNull(parseGridCount(text), text);
  }
  assert.equal(parseGridGap("0"), 0);
  assert.equal(parseGridGap("7.5"), 7.5);
  for (const text of ["", " ", "-1", "abc", "Infinity"]) {
    assert.isNull(parseGridGap(text), text);
  }
});

test("a grid counts its copies without the source and respects the limit", () => {
  assert.equal(gridCopies(1, 1), 0);
  assert.equal(gridCopies(5, 2), 9);
  assert.isTrue(gridFits(2001, 1));
  assert.isFalse(gridFits(2002, 1));
  assert.isFalse(gridFits(50, 50));
});

test("the preview puts the source in the corner the grid grows away from", () => {
  assert.deepEqual(labels(gridPreview("A1", 3, 2, "south-east", "rows")), [
    ["A1", "A2", "A3"],
    ["B1", "B2", "B3"],
  ]);
  assert.deepEqual(labels(gridPreview("A1", 3, 2, "south-west", "rows")), [
    ["A3", "A2", "A1"],
    ["B3", "B2", "B1"],
  ]);
  assert.deepEqual(labels(gridPreview("A1", 3, 2, "north-east", "rows")), [
    ["B1", "B2", "B3"],
    ["A1", "A2", "A3"],
  ]);
  assert.deepEqual(labels(gridPreview("A1", 3, 2, "north-west", "rows")), [
    ["B3", "B2", "B1"],
    ["A3", "A2", "A1"],
  ]);
  const northWest = gridPreview("A1", 3, 2, "north-west", "rows");
  assert.isTrue(northWest.cells[1]?.[2]?.source);
  assert.equal(northWest.cells.flat().filter((cell) => cell.source).length, 1);
});

test("a large grid shows only the cells nearest the source", () => {
  const preview = gridPreview("A1", 40, 25, "south-east", "columns");
  assert.deepEqual(labels(preview), [
    ["A1", "B1", "C1", "D1"],
    ["A2", "B2", "C2", "D2"],
    ["A3", "B3", "C3", "D3"],
  ]);
  assert.isTrue(preview.moreColumns);
  assert.isTrue(preview.moreRows);

  const small = gridPreview("Masa", 2, 1, "south-east", "rows");
  assert.deepEqual(labels(small), [["Masa", "Masa"]]);
  assert.isFalse(small.moreColumns);
  assert.isFalse(small.moreRows);
});
