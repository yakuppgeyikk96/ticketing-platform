import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addRectangle,
  addElement,
  updateText,
  duplicateElement,
  moveElement,
  deleteElement,
  duplicateRectangle,
  reorderRectangle,
  moveRectangleToIndex,
  setRectangleBounds,
  resizeFromCorner,
  moveRectangle,
  resizeRectangle,
  rotateRectangle,
  rotateElement,
  deleteRectangle,
  setRectangleLabel,
  setRectangleColor,
  setElementCustomType,
  setElementsCustomType,
  deleteElements,
  moveElements,
  resizeDocument,
  repeatElementAsGrid,
  MAX_GRID_COPIES,
  createHistory,
  commitDocument,
  undo,
  redo,
} from "../index.ts";

function rectangle(id = "stage") {
  return {
    id,
    type: "rectangle",
    x: 10,
    y: 20,
    width: 400,
    height: 100,
    rotation: 0,
    label: "Stage",
    style: {
      fill: "#444444",
      stroke: "#222222",
      strokeWidth: 1,
      textColor: "#ffffff",
    },
  };
}

test("label edits preserve geometry, order and the original document", () => {
  const document = addRectangle(
    addRectangle(emptyDocument(), rectangle()),
    rectangle("other"),
  );
  const before = structuredClone(document);
  Object.freeze(document.elements[0]);
  Object.freeze(document.elements);
  Object.freeze(document);
  const next = setRectangleLabel(document, "stage", "Ana Sahne — 舞台");
  assert.deepEqual(next.elements[0], {
    ...before.elements[0],
    label: "Ana Sahne — 舞台",
  });
  assert.equal(next.elements[1], document.elements[1]);
  assert.deepEqual(document, before);
  assert.equal(setRectangleLabel(next, "stage", "").elements[0].label, "");
});

test("label edits reject unknown IDs and invalid runtime data", () => {
  const document = addRectangle(emptyDocument(), rectangle());
  assert.throws(
    () => setRectangleLabel(document, "missing", "Label"),
    /Rectangle not found/,
  );
  assert.throws(
    () => setRectangleLabel(document, "stage", null),
    /elements\.0\.label:/,
  );
  assert.equal(document.elements[0].label, "Stage");
});

test("label edits undo and redo in one step; unchanged labels add no history", () => {
  const initial = createHistory(addRectangle(emptyDocument(), rectangle()));
  const edited = commitDocument(
    initial,
    setRectangleLabel(initial.present, "stage", ""),
  );
  assert.equal(edited.past.length, 1);
  assert.equal(
    commitDocument(edited, setRectangleLabel(edited.present, "stage", "")),
    edited,
  );
  assert.equal(undo(edited).present.elements[0].label, "Stage");
  assert.equal(redo(undo(edited)).present.elements[0].label, "");
});

function emptyDocument() {
  return { formatVersion: 1, width: 1200, height: 800, elements: [] };
}

test("deletion is one undoable edit restoring the original identity, styles and stacking order", () => {
  const input = addRectangle(
    addRectangle(emptyDocument(), rectangle("first")),
    rectangle("second"),
  );
  const initial = createHistory(input);
  const deleted = commitDocument(
    initial,
    deleteRectangle(initial.present, "first"),
  );
  assert.equal(deleted.past.length, 1);
  assert.deepEqual(
    deleted.present.elements.map((element) => element.id),
    ["second"],
  );
  assert.deepEqual(undo(deleted).present, input);
  assert.deepEqual(redo(undo(deleted)).present, deleted.present);
});

test("color edits copy the selected style without changing other fields or inputs", () => {
  const document = addRectangle(
    addRectangle(emptyDocument(), rectangle()),
    rectangle("other"),
  );
  const before = structuredClone(document);
  Object.freeze(document.elements[0].style);
  Object.freeze(document.elements[0]);
  for (const property of ["fill", "stroke", "textColor"]) {
    const next = setRectangleColor(document, "stage", property, "#123abc");
    assert.deepEqual(next.elements[0], {
      ...before.elements[0],
      style: { ...before.elements[0].style, [property]: "#123abc" },
    });
    assert.notEqual(next.elements[0].style, document.elements[0].style);
    assert.equal(next.elements[1], document.elements[1]);
  }
  assert.deepEqual(document, before);
});

test("color edits reject unknown IDs and invalid colors", () => {
  const document = addRectangle(emptyDocument(), rectangle());
  assert.throws(
    () => setRectangleColor(document, "missing", "fill", "#123abc"),
    /Rectangle not found/,
  );
  for (const color of ["red", "#fff", "", "url(https://example.com)", null]) {
    assert.throws(
      () => setRectangleColor(document, "stage", "fill", color),
      /elements\.0\.style\.fill:/,
    );
  }
  assert.equal(document.elements[0].style.fill, "#444444");
});

test("color commits undo in one step and unchanged colors preserve history", () => {
  const initial = createHistory(addRectangle(emptyDocument(), rectangle()));
  const edited = commitDocument(
    initial,
    setRectangleColor(initial.present, "stage", "fill", "#123abc"),
  );
  assert.equal(edited.past.length, 1);
  assert.equal(
    commitDocument(
      edited,
      setRectangleColor(edited.present, "stage", "fill", "#123abc"),
    ),
    edited,
  );
  assert.equal(undo(edited).present.elements[0].style.fill, "#444444");
  assert.equal(redo(undo(edited)).present.elements[0].style.fill, "#123abc");
});

test("rotation normalizes absolute angles and preserves other properties", () => {
  const document = addRectangle(
    addRectangle(emptyDocument(), rectangle("first")),
    rectangle("second"),
  );
  const before = structuredClone(document);
  Object.freeze(document.elements[0]);
  Object.freeze(document.elements);
  Object.freeze(document);
  for (const [angle, expected] of [
    [45, 45],
    [450, 90],
    [-90, 270],
    [720, 0],
    [-360, 0],
    [-0, 0],
    [12.5, 12.5],
    [0.1, 0.1],
  ]) {
    const next = rotateRectangle(document, "first", angle);
    assert.deepEqual(next.elements[0], {
      ...before.elements[0],
      rotation: expected,
    });
    assert.equal(next.elements[1], document.elements[1]);
    assert.notEqual(next, document);
    assert.notEqual(next.elements, document.elements);
  }
  assert.deepEqual(document, before);
});

test("rotation rejects missing IDs and nonfinite angles", () => {
  const document = addRectangle(emptyDocument(), rectangle());
  assert.throws(
    () => rotateRectangle(document, "missing", 45),
    /Rectangle not found/,
  );
  for (const value of [NaN, Infinity, -Infinity]) {
    assert.throws(
      () => rotateRectangle(document, "stage", value),
      /finite number/,
    );
  }
  assert.equal(document.elements[0].rotation, 0);
});

test("deletion preserves remaining identities and order without mutating input", () => {
  let document = emptyDocument();
  for (const id of ["first", "middle", "last"])
    document = addRectangle(document, rectangle(id));
  const before = structuredClone(document);
  Object.freeze(document.elements);
  Object.freeze(document);
  const next = deleteRectangle(document, "middle");
  assert.deepEqual(
    next.elements.map((element) => element.id),
    ["first", "last"],
  );
  assert.equal(next.elements[0], document.elements[0]);
  assert.equal(next.elements[1], document.elements[2]);
  assert.deepEqual(document, before);
  assert.notEqual(next, document);
  assert.notEqual(next.elements, document.elements);
  const single = addRectangle(emptyDocument(), rectangle());
  assert.deepEqual(deleteRectangle(single, "stage").elements, []);
});

test("deletion rejects missing IDs and invalid documents", () => {
  const document = addRectangle(emptyDocument(), rectangle());
  assert.throws(
    () => deleteRectangle(document, "missing"),
    /Rectangle not found/,
  );
  assert.throws(
    () => deleteRectangle(emptyDocument(), "missing"),
    /Rectangle not found/,
  );
  const invalid = {
    ...document,
    elements: [{ ...document.elements[0], width: 0 }],
  };
  assert.throws(() => deleteRectangle(invalid, "stage"), /elements\.0\.width:/);
  assert.equal(document.elements.length, 1);
});

test("resizing changes only dimensions and preserves rotated geometry and order", () => {
  const document = addRectangle(
    addRectangle(emptyDocument(), { ...rectangle("first"), rotation: 45 }),
    rectangle("second"),
  );
  const before = structuredClone(document);
  for (const element of document.elements) {
    Object.freeze(element.style);
    Object.freeze(element);
  }
  Object.freeze(document.elements);
  Object.freeze(document);
  const size = { width: 50.5, height: 200.25 };
  const resized = resizeRectangle(document, "first", size);
  assert.deepEqual(resized.elements[0], { ...before.elements[0], ...size });
  assert.equal(resized.elements[1], document.elements[1]);
  assert.deepEqual(document, before);
  assert.notEqual(resized, document);
  assert.notEqual(resized.elements, document.elements);
  size.width = 999;
  assert.equal(resized.elements[0].width, 50.5);
});

test("resizing rejects missing IDs and invalid dimensions without mutating inputs", () => {
  const document = addRectangle(emptyDocument(), rectangle());
  const before = structuredClone(document);
  assert.throws(
    () => resizeRectangle(document, "missing", { width: 1, height: 1 }),
    /Rectangle not found: missing/,
  );
  for (const field of ["width", "height"]) {
    for (const value of [0, -1, NaN, Infinity]) {
      assert.throws(
        () =>
          resizeRectangle(document, "stage", {
            width: 100,
            height: 100,
            [field]: value,
          }),
        new RegExp(`elements\\.0\\.${field}:`),
      );
    }
  }
  assert.deepEqual(document, before);
});

test("moves only the selected rectangle to absolute coordinates without changing order", () => {
  const document = addRectangle(
    addRectangle(emptyDocument(), rectangle("first")),
    rectangle("second"),
  );
  const before = structuredClone(document);
  for (const element of document.elements) {
    Object.freeze(element.style);
    Object.freeze(element);
  }
  Object.freeze(document.elements);
  Object.freeze(document);
  const position = { x: -30.5, y: 0 };
  const moved = moveRectangle(document, "first", position);
  assert.deepEqual(moved.elements[0], {
    ...before.elements[0],
    x: -30.5,
    y: 0,
  });
  assert.equal(moved.elements[1], document.elements[1]);
  assert.deepEqual(
    moved.elements.map((element) => element.id),
    ["first", "second"],
  );
  assert.deepEqual(document, before);
  assert.notEqual(moved, document);
  position.x = 999;
  assert.equal(moved.elements[0].x, -30.5);
});

test("moving rejects missing IDs and nonfinite positions without changing inputs", () => {
  const document = addRectangle(emptyDocument(), rectangle());
  const before = structuredClone(document);
  assert.throws(
    () => moveRectangle(document, "missing", { x: 0, y: 0 }),
    /Rectangle not found: missing/,
  );
  for (const position of [
    { x: NaN, y: 0 },
    { x: 0, y: Infinity },
  ]) {
    assert.throws(
      () => moveRectangle(document, "stage", position),
      /Expected a finite number/,
    );
  }
  assert.deepEqual(document, before);
});

test("adds a rectangle to an empty document, preserving its supplied ID", () => {
  const document = emptyDocument();
  const element = rectangle();
  const next = addRectangle(document, element);
  assert.deepEqual(next, { ...document, elements: [element] });
  assert.notEqual(next, document);
  assert.notEqual(next.elements, document.elements);
  assert.deepEqual(document.elements, []);
});

test("appends above existing elements without mutating frozen inputs", () => {
  const existing = rectangle("existing");
  Object.freeze(existing.style);
  Object.freeze(existing);
  const document = Object.freeze({
    ...emptyDocument(),
    elements: Object.freeze([existing]),
  });
  const element = rectangle("new");
  Object.freeze(element.style);
  Object.freeze(element);
  const next = addRectangle(document, element);
  assert.deepEqual(
    next.elements.map((item) => item.id),
    ["existing", "new"],
  );
  assert.equal(next.elements[0], existing);
  assert.deepEqual(document.elements, [existing]);
});

test("copies the added rectangle and its style", () => {
  const element = rectangle();
  const next = addRectangle(emptyDocument(), element);
  element.x = 999;
  element.style.fill = "#ffffff";
  assert.equal(next.elements[0].x, 10);
  assert.equal(next.elements[0].style.fill, "#444444");
});

test("rejects duplicate IDs without modifying the document", () => {
  const document = addRectangle(emptyDocument(), rectangle());
  const before = structuredClone(document);
  assert.throws(
    () => addRectangle(document, rectangle()),
    /elements\.1\.id: Duplicate element ID/,
  );
  assert.deepEqual(document, before);
});

test("rejects invalid rectangles and invalid existing document data", () => {
  const document = emptyDocument();
  assert.throws(
    () => addRectangle(document, { ...rectangle(), width: 0 }),
    /elements\.0\.width:/,
  );
  assert.throws(
    () => addRectangle({ ...document, height: -1 }, rectangle()),
    /height:/,
  );
  const invalid = {
    ...document,
    elements: [{ ...rectangle("existing"), x: NaN }],
  };
  assert.throws(() => addRectangle(invalid, rectangle()), /elements\.0\.x:/);
  assert.deepEqual(document.elements, []);
});

test("corner resize commits position and dimensions together and undoes in one step", () => {
  const input = addRectangle(emptyDocument(), { ...rectangle(), rotation: 37 });
  const before = structuredClone(input);
  const bounds = resizeFromCorner(input.elements[0], "nw", { x: -100, y: -50 });
  const next = setRectangleBounds(input, "stage", bounds);
  assert.deepEqual(next.elements[0], { ...input.elements[0], ...bounds });
  assert.deepEqual(input, before);
  const history = commitDocument(createHistory(input), next);
  assert.deepEqual(undo(history).present, input);
  assert.deepEqual(redo(undo(history)).present, next);
});

test("atomic bounds updates reject invalid geometry and unknown IDs", () => {
  const input = addRectangle(emptyDocument(), rectangle());
  const bounds = { x: 10, y: 20, width: 100, height: 50 };
  assert.throws(() => setRectangleBounds(input, "missing", bounds));
  assert.throws(() =>
    setRectangleBounds(input, "stage", { ...bounds, width: 0 }),
  );
  assert.throws(() =>
    setRectangleBounds(input, "stage", { ...bounds, x: NaN }),
  );
  assert.equal(input.elements[0].width, 400);
});

function layeredDocument() {
  return ["a", "b", "c", "d"].reduce(
    (doc, id) => addRectangle(doc, rectangle(id)),
    emptyDocument(),
  );
}

test("layer actions reorder paint order while preserving identities, geometry and other elements", () => {
  const input = layeredDocument();
  const before = structuredClone(input);
  input.elements.forEach(Object.freeze);
  Object.freeze(input.elements);
  Object.freeze(input);
  for (const [action, expected] of [
    ["forward", ["a", "c", "b", "d"]],
    ["backward", ["b", "a", "c", "d"]],
    ["front", ["a", "c", "d", "b"]],
    ["back", ["b", "a", "c", "d"]],
  ]) {
    const next = reorderRectangle(input, "b", action);
    assert.deepEqual(
      next.elements.map((item) => item.id),
      expected,
    );
    for (const element of next.elements)
      assert.equal(
        element,
        input.elements.find((item) => item.id === element.id),
      );
  }
  assert.deepEqual(
    reorderRectangle(input, "c", "back").elements.map((item) => item.id),
    ["c", "a", "b", "d"],
  );
  assert.deepEqual(input, before);
});

test("layer boundaries are no-ops and preserve pending redo", () => {
  const input = layeredDocument();
  for (const [id, action] of [
    ["a", "back"],
    ["a", "backward"],
    ["d", "front"],
    ["d", "forward"],
  ])
    assert.equal(reorderRectangle(input, id, action), input);
  const history = undo(
    commitDocument(createHistory(input), reorderRectangle(input, "b", "front")),
  );
  assert.equal(
    commitDocument(history, reorderRectangle(history.present, "a", "back")),
    history,
  );
});

test("reordering undoes in one step, survives serialization, and new edits clear redo", () => {
  const input = layeredDocument();
  const next = reorderRectangle(input, "b", "front");
  const history = commitDocument(createHistory(input), next);
  assert.equal(history.past.length, 1);
  assert.deepEqual(undo(history).present, input);
  assert.deepEqual(redo(undo(history)).present, next);
  assert.equal(
    commitDocument(undo(history), reorderRectangle(input, "c", "back")).future
      .length,
    0,
  );
});

test("layer ordering rejects missing IDs, unknown actions and invalid documents", () => {
  const input = layeredDocument();
  assert.throws(() => reorderRectangle(input, "missing", "front"));
  assert.throws(() => reorderRectangle(input, "b", "invalid"));
  assert.throws(() => reorderRectangle({ ...input, width: 0 }, "d", "front"));
  const single = addRectangle(emptyDocument(), rectangle());
  for (const action of ["front", "back", "forward", "backward"])
    assert.equal(reorderRectangle(single, "stage", action), single);
});

test("dropping at a final layer index is immutable and commits a single undoable edit", () => {
  const input = layeredDocument();
  const original = structuredClone(input);
  Object.freeze(input.elements);
  const next = moveRectangleToIndex(input, "a", 3);
  assert.deepEqual(
    next.elements.map((item) => item.id),
    ["b", "c", "d", "a"],
  );
  assert.deepEqual(moveRectangleToIndex(next, "a", 0), input);
  assert.deepEqual(input, original);
  assert.equal(next.elements[3], input.elements[0]);
  const history = commitDocument(createHistory(input), next);
  assert.equal(history.past.length, 1);
  assert.deepEqual(undo(history).present, input);
  assert.deepEqual(redo(undo(history)).present, next);
  assert.equal(moveRectangleToIndex(input, "b", 1), input);
});

test("invalid layer indices and missing elements cannot alter document order", () => {
  const input = layeredDocument();
  for (const index of [-1, 4, 1.5, NaN, Infinity])
    assert.throws(() => moveRectangleToIndex(input, "a", index));
  assert.throws(() => moveRectangleToIndex(input, "missing", 0));
  assert.throws(() => moveRectangleToIndex({ ...input, width: 0 }, "a", 0));
});

test("duplication creates an independent offset copy at the front without changing the source", () => {
  const input = addRectangle(
    addRectangle(emptyDocument(), { ...rectangle(), rotation: 37 }),
    rectangle("other"),
  );
  const before = structuredClone(input);
  Object.freeze(input.elements[0].style);
  Object.freeze(input.elements[0]);
  Object.freeze(input.elements);
  const next = duplicateRectangle(input, "stage", "copy");
  assert.deepEqual(
    next.elements.map((element) => element.id),
    ["stage", "other", "copy"],
  );
  assert.deepEqual(next.elements[2], {
    ...input.elements[0],
    id: "copy",
    x: 34,
    y: 44,
  });
  assert.notEqual(next.elements[2].style, input.elements[0].style);
  next.elements[2].style.fill = "#ff0000";
  assert.deepEqual(input, before);
  const repeated = duplicateRectangle(next, "copy", "copy2");
  assert.equal(repeated.elements[3].x, 58);
  assert.equal(repeated.elements[3].y, 68);
});

test("duplication is one reversible edit and redo restores the same copy identity", () => {
  const input = addRectangle(emptyDocument(), rectangle());
  const next = duplicateRectangle(input, "stage", "copy");
  const history = commitDocument(createHistory(input), next);
  assert.equal(history.past.length, 1);
  assert.deepEqual(undo(history).present, input);
  assert.deepEqual(redo(undo(history)).present, next);
  assert.equal(
    commitDocument(
      undo(history),
      duplicateRectangle(input, "stage", "different-copy"),
    ).future.length,
    0,
  );
});

test("duplication validates identity and geometry before adding anything", () => {
  const input = addRectangle(emptyDocument(), rectangle());
  assert.throws(() => duplicateRectangle(input, "missing", "copy"));
  assert.throws(() => duplicateRectangle(input, "stage", "stage"));
  assert.throws(() => duplicateRectangle(input, "stage", ""));
  assert.throws(() =>
    duplicateRectangle(input, "stage", "copy", { x: Infinity, y: 0 }),
  );
  assert.throws(() =>
    duplicateRectangle({ ...input, width: 0 }, "stage", "copy"),
  );
  assert.equal(input.elements.length, 1);
  const custom = duplicateRectangle(input, "stage", "copy", { x: -10, y: 0 });
  assert.equal(custom.elements[1].x, 0);
  assert.equal(custom.elements[1].y, 20);
});

test("text can be edited, moved, duplicated and restored from history", () => {
  const text = {
    id: "entry",
    type: "text",
    x: 20,
    y: 30,
    text: "Giriş",
    fontSize: 20,
    color: "#123456",
  };
  const start = addElement(emptyDocument(), text);
  const edited = updateText(start, "entry", {
    text: "Çıkış",
    fontSize: 26,
    color: "#ffffff",
  });
  const turned = rotateElement(edited, "entry", -90);
  assert.equal(turned.elements[0].rotation, 270);
  assert.deepEqual(
    undo(commitDocument(createHistory(edited), turned)).present,
    edited,
  );
  const moved = moveElement(turned, "entry", { x: 40, y: -5 });
  const copy = duplicateElement(moved, "entry", "copy");
  assert.deepEqual(copy.elements[1], {
    ...moved.elements[0],
    id: "copy",
    x: 64,
    y: 19,
  });
  assert.deepEqual(start.elements[0], text);
  assert.deepEqual(
    undo(commitDocument(createHistory(start), edited)).present,
    start,
  );
  assert.deepEqual(deleteElement(copy, "copy"), moved);
  assert.throws(
    () => setRectangleColor(start, "entry", "fill", "#ffffff"),
    /Rectangle not found/,
  );
});

test("a custom type can be set, changed and cleared on any element as one edit", () => {
  const text = {
    id: "entry",
    type: "text",
    x: 20,
    y: 30,
    text: "Giriş",
    fontSize: 20,
    color: "#123456",
  };
  const start = addElement(addRectangle(emptyDocument(), rectangle()), text);

  const seat = setElementCustomType(start, "stage", "seat");
  assert.equal(seat.elements[0].customType, "seat");
  assert.deepEqual(
    { ...seat.elements[0], customType: undefined },
    {
      ...start.elements[0],
      customType: undefined,
    },
  );
  assert.equal(seat.elements[1], start.elements[1]);
  assert.equal("customType" in start.elements[0], false);

  const tagged = setElementCustomType(seat, "entry", "standing");
  assert.equal(tagged.elements[1].customType, "standing");

  // Clearing removes the key instead of storing an empty value.
  const cleared = setElementCustomType(tagged, "stage", undefined);
  assert.equal("customType" in cleared.elements[0], false);
  assert.deepEqual(cleared.elements[0], start.elements[0]);

  const history = commitDocument(createHistory(start), seat);
  assert.deepEqual(undo(history).present, start);
  assert.deepEqual(redo(undo(history)).present, seat);

  const copy = duplicateElement(seat, "stage", "copy");
  assert.equal(copy.elements[2].customType, "seat");
});

test("custom types reject unknown elements and empty values", () => {
  const start = addRectangle(emptyDocument(), rectangle());
  assert.throws(() => setElementCustomType(start, "missing", "seat"));
  assert.throws(() => setElementCustomType(start, "stage", ""));
  assert.throws(() => setElementCustomType(start, "stage", "  "));
  assert.equal("customType" in start.elements[0], false);
});

function counter(prefix = "copy") {
  let next = 0;
  return () => `${prefix}-${++next}`;
}

function seat(overrides = {}) {
  return {
    ...rectangle("a1"),
    x: 100,
    y: 200,
    width: 20,
    height: 20,
    rotation: 0,
    label: "A1",
    customType: "seat",
    ...overrides,
  };
}

function untaggedSeat() {
  // Absent, not `customType: undefined`: saved documents have no such key.
  const { customType: _customType, ...rest } = seat();
  return rest;
}

function grid(overrides = {}) {
  return {
    columns: 3,
    rows: 2,
    columnStep: 30,
    rowStep: 40,
    direction: "south-east",
    letterAxis: "rows",
    ...overrides,
  };
}

test("a grid keeps the source in place and appends numbered copies row by row", () => {
  const start = addRectangle(emptyDocument(), seat());
  const result = repeatElementAsGrid(start, "a1", grid(), counter());

  assert.equal(result.elements[0], start.elements[0]);
  assert.deepEqual(
    result.elements.map(({ id, label, x, y }) => [id, label, x, y]),
    [
      ["a1", "A1", 100, 200],
      ["copy-1", "A2", 130, 200],
      ["copy-2", "A3", 160, 200],
      ["copy-3", "B1", 100, 240],
      ["copy-4", "B2", 130, 240],
      ["copy-5", "B3", 160, 240],
    ],
  );
  for (const copy of result.elements.slice(1)) {
    assert.equal(copy.customType, "seat");
    assert.equal(copy.width, 20);
    assert.deepEqual(copy.style, start.elements[0].style);
    assert.notEqual(copy.style, start.elements[0].style);
  }
  assert.equal(start.elements.length, 1);
});

test("the grid grows away from the source in each of the four directions", () => {
  const start = addRectangle(emptyDocument(), seat());
  for (const [direction, x, y] of [
    ["south-east", 130, 240],
    ["south-west", 70, 240],
    ["north-east", 130, 160],
    ["north-west", 70, 160],
  ]) {
    const result = repeatElementAsGrid(
      start,
      "a1",
      grid({ columns: 2, rows: 2, direction }),
      counter(),
    );
    // The far corner is one column and one row away, always labelled B2.
    const corner = result.elements.at(-1);
    assert.deepEqual([corner.label, corner.x, corner.y], ["B2", x, y]);
  }
});

test("letters can run along columns, and other labels are copied unchanged", () => {
  const start = addRectangle(emptyDocument(), seat());
  const swapped = repeatElementAsGrid(
    start,
    "a1",
    grid({ letterAxis: "columns" }),
    counter(),
  );
  assert.deepEqual(
    swapped.elements.map((element) => element.label),
    ["A1", "B1", "C1", "A2", "B2", "C2"],
  );

  const plain = addRectangle(emptyDocument(), seat({ label: "Masa" }));
  const copied = repeatElementAsGrid(plain, "a1", grid(), counter());
  assert.deepEqual(
    copied.elements.map((element) => element.label),
    Array(6).fill("Masa"),
  );
});

test("text elements repeat with their text numbered and rotation kept", () => {
  const start = addElement(emptyDocument(), {
    id: "row",
    type: "text",
    x: 10,
    y: 10,
    text: "A1",
    fontSize: 14,
    rotation: 90,
    color: "#123456",
  });
  const result = repeatElementAsGrid(
    start,
    "row",
    grid({ columns: 1, rows: 3 }),
    counter(),
  );
  assert.deepEqual(
    result.elements.map(({ text, x, y, rotation }) => [text, x, y, rotation]),
    [
      ["A1", 10, 10, 90],
      ["B1", 10, 50, 90],
      ["C1", 10, 90, 90],
    ],
  );
});

test("a whole grid is one undoable edit", () => {
  const start = addRectangle(emptyDocument(), seat());
  const result = repeatElementAsGrid(start, "a1", grid(), counter());
  const history = commitDocument(createHistory(start), result);
  assert.equal(history.past.length, 1);
  assert.deepEqual(undo(history).present, start);
  assert.deepEqual(redo(undo(history)).present, result);
});

test("a one-cell grid changes nothing and ignores its steps", () => {
  const start = addRectangle(emptyDocument(), seat());
  const result = repeatElementAsGrid(
    start,
    "a1",
    grid({ columns: 1, rows: 1, columnStep: NaN, rowStep: 0 }),
    () => {
      throw new Error("No ID is needed without copies");
    },
  );
  assert.deepEqual(result, start);
  // A single row never uses the row step.
  const row = repeatElementAsGrid(
    start,
    "a1",
    grid({ rows: 1, rowStep: 0 }),
    counter(),
  );
  assert.equal(row.elements.length, 3);
});

test("invalid grids and colliding IDs add nothing", () => {
  const start = addRectangle(emptyDocument(), seat());
  for (const overrides of [
    { columns: 0 },
    { rows: -1 },
    { columns: 1.5 },
    { columnStep: 0 },
    { columnStep: -30 },
    { rowStep: Infinity },
    { rowStep: NaN },
    { columns: MAX_GRID_COPIES + 2, rows: 1 },
    { columns: 50, rows: 50 },
  ]) {
    assert.throws(
      () => repeatElementAsGrid(start, "a1", grid(overrides), counter()),
      JSON.stringify(overrides),
    );
  }
  assert.throws(() => repeatElementAsGrid(start, "missing", grid(), counter()));
  assert.throws(() => repeatElementAsGrid(start, "a1", grid(), () => "same"));
  assert.throws(() => repeatElementAsGrid(start, "a1", grid(), () => "a1"));
  assert.equal(start.elements.length, 1);

  const most = repeatElementAsGrid(
    start,
    "a1",
    grid({ columns: MAX_GRID_COPIES + 1, rows: 1 }),
    counter(),
  );
  assert.equal(most.elements.length, MAX_GRID_COPIES + 1);
});

test("several elements are tagged, cleared and deleted as single edits", () => {
  const start = repeatElementAsGrid(
    addRectangle(emptyDocument(), untaggedSeat()),
    "a1",
    grid({ columns: 4, rows: 1 }),
    counter(),
  );
  assert.deepEqual(
    start.elements.map((element) => element.id),
    ["a1", "copy-1", "copy-2", "copy-3"],
  );

  const tagged = setElementsCustomType(start, ["copy-1", "copy-3"], "seat");
  assert.deepEqual(
    tagged.elements.map((element) => element.customType),
    [undefined, "seat", undefined, "seat"],
  );
  assert.equal(tagged.elements[0], start.elements[0]);
  const history = commitDocument(createHistory(start), tagged);
  assert.equal(history.past.length, 1);
  assert.deepEqual(undo(history).present, start);

  const cleared = setElementsCustomType(
    tagged,
    ["copy-1", "copy-3"],
    undefined,
  );
  assert.equal(
    cleared.elements.some((element) => "customType" in element),
    false,
  );

  const deleted = deleteElements(tagged, ["copy-3", "a1"]);
  assert.deepEqual(
    deleted.elements.map((element) => element.id),
    ["copy-1", "copy-2"],
  );
  assert.equal(tagged.elements.length, 4);
  assert.deepEqual(deleteElements(start, []), start);
});

test("bulk edits naming a missing element change nothing", () => {
  const start = addRectangle(emptyDocument(), seat());
  assert.throws(() => setElementsCustomType(start, ["a1", "gone"], "seat"));
  assert.throws(() => deleteElements(start, ["a1", "gone"]));
  assert.throws(() => setElementsCustomType(start, ["a1"], " "));
  assert.equal(start.elements.length, 1);
  assert.equal(start.elements[0].customType, "seat");
});

test("several elements move by the same distance as one edit", () => {
  const start = repeatElementAsGrid(
    addRectangle(emptyDocument(), seat()),
    "a1",
    grid({ columns: 3, rows: 1 }),
    counter(),
  );
  const moved = moveElements(start, ["a1", "copy-2"], { x: -15, y: 7.5 });
  assert.deepEqual(
    moved.elements.map(({ x, y }) => [x, y]),
    [
      [85, 207.5],
      [130, 200],
      [145, 207.5],
    ],
  );
  assert.equal(moved.elements[1], start.elements[1]);
  const history = commitDocument(createHistory(start), moved);
  assert.equal(history.past.length, 1);
  assert.deepEqual(undo(history).present, start);

  assert.throws(() => moveElements(start, ["a1", "gone"], { x: 1, y: 1 }));
  assert.throws(() => moveElements(start, ["a1"], { x: NaN, y: 0 }));
  assert.throws(() => moveElements(start, ["a1"], { x: 0, y: Infinity }));
  assert.equal(start.elements[0].x, 100);
});

test("resizing the drawing keeps every element where it was, as one edit", () => {
  const start = addRectangle(emptyDocument(), seat({ x: 900, y: 700 }));
  const smaller = resizeDocument(start, { width: 400, height: 300 });
  assert.deepEqual([smaller.width, smaller.height], [400, 300]);
  // The seat is now outside the boundary, untouched.
  assert.equal(smaller.elements[0], start.elements[0]);
  assert.deepEqual([start.width, start.height], [1200, 800]);

  const history = commitDocument(createHistory(start), smaller);
  assert.equal(history.past.length, 1);
  assert.deepEqual(undo(history).present, start);

  for (const size of [
    { width: 0, height: 300 },
    { width: 400, height: -1 },
    { width: 400.5, height: 300 },
    { width: NaN, height: 300 },
    { width: 400, height: Infinity },
  ]) {
    assert.throws(() => resizeDocument(start, size), JSON.stringify(size));
  }
});
