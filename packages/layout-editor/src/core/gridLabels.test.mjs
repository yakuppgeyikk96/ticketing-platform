import assert from "node:assert/strict";
import { test } from "node:test";
import { gridLabel } from "../index.ts";

test("the source cell keeps its label and neighbours continue the sequence", () => {
  assert.equal(gridLabel("A1", 0, 0, "rows"), "A1");
  assert.equal(gridLabel("A1", 1, 0, "rows"), "A2");
  assert.equal(gridLabel("A1", 0, 1, "rows"), "B1");
  assert.equal(gridLabel("A1", 3, 2, "rows"), "C4");
  assert.equal(gridLabel("C7", 2, 1, "rows"), "D9");
});

test("letters can advance along columns instead of rows", () => {
  assert.equal(gridLabel("A1", 1, 0, "columns"), "B1");
  assert.equal(gridLabel("A1", 0, 1, "columns"), "A2");
  assert.equal(gridLabel("A1", 3, 2, "columns"), "D3");
});

test("letters roll over like spreadsheet columns", () => {
  assert.equal(gridLabel("Z1", 0, 1, "rows"), "AA1");
  assert.equal(gridLabel("Y1", 0, 3, "rows"), "AB1");
  assert.equal(gridLabel("AZ1", 0, 1, "rows"), "BA1");
  assert.equal(gridLabel("ZZ1", 0, 1, "rows"), "AAA1");
});

test("case and zero padding of the source label are kept", () => {
  assert.equal(gridLabel("a1", 1, 1, "rows"), "b2");
  assert.equal(gridLabel("z9", 1, 1, "rows"), "aa10");
  assert.equal(gridLabel("A01", 8, 0, "rows"), "A09");
  assert.equal(gridLabel("A01", 9, 0, "rows"), "A10");
  assert.equal(gridLabel("A09", 91, 0, "rows"), "A100");
});

test("labels that are not letters followed by digits are copied unchanged", () => {
  for (const label of ["", "Sahne", "12", "A", "12-B", "A 1", "A1b", "Ç1"]) {
    assert.equal(gridLabel(label, 4, 3, "rows"), label);
  }
});
