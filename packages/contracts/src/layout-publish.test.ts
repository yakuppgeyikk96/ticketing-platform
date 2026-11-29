import { test } from "node:test";
import assert from "node:assert/strict";
import {
  layoutPublishIssues,
  type LayoutDocument,
  type LayoutVersionCustomType,
} from "./index.ts";

type Element = LayoutDocument["elements"][number];

function rectangle(
  id: string,
  label: string,
  customType?: LayoutVersionCustomType,
): Element {
  return {
    id,
    type: "rectangle",
    x: 0,
    y: 0,
    width: 30,
    height: 30,
    rotation: 0,
    label,
    style: {
      fill: "#2563eb",
      stroke: "#1e3a8a",
      strokeWidth: 1,
      textColor: "#ffffff",
    },
    ...(customType ? { customType } : {}),
  };
}

function text(
  id: string,
  value: string,
  customType?: LayoutVersionCustomType,
): Element {
  return {
    id,
    type: "text",
    x: 0,
    y: 0,
    text: value,
    fontSize: 16,
    color: "#111827",
    ...(customType ? { customType } : {}),
  };
}

function drawing(...elements: Element[]): LayoutDocument {
  return { formatVersion: 1, width: 1200, height: 800, elements };
}

test("a drawing with uniquely labelled seats and areas can be published", () => {
  assert.deepEqual(
    layoutPublishIssues(
      drawing(
        rectangle("stage", "Sahne"),
        rectangle("s1", "A1", "seat"),
        rectangle("s2", "A2", "seat"),
        rectangle("floor", "Saha", "area"),
      ),
    ),
    [],
  );
});

test("a drawing with nothing to sell cannot be published", () => {
  assert.deepEqual(layoutPublishIssues(drawing()), [
    { code: "no-sellable-elements" },
  ]);
  // Decoration alone is not enough, however it is labelled.
  assert.deepEqual(
    layoutPublishIssues(drawing(rectangle("stage", "Sahne"), text("t", "A1"))),
    [{ code: "no-sellable-elements" }],
  );
});

test("every sellable element needs a label; blank counts as empty", () => {
  assert.deepEqual(
    layoutPublishIssues(
      drawing(
        rectangle("s1", "", "seat"),
        rectangle("s2", "   ", "seat"),
        rectangle("floor", "", "area"),
        rectangle("s3", "A3", "seat"),
      ),
    ),
    [
      { code: "empty-label", elementId: "s1" },
      { code: "empty-label", elementId: "s2" },
      { code: "empty-label", elementId: "floor" },
    ],
  );
});

test("a shared label is reported on every element that carries it", () => {
  assert.deepEqual(
    layoutPublishIssues(
      drawing(
        rectangle("s1", "A1", "seat"),
        rectangle("s2", "A2", "seat"),
        rectangle("s3", " A1 ", "seat"),
        rectangle("s4", "A1", "seat"),
      ),
    ),
    [
      { code: "duplicate-label", elementId: "s1", label: "A1" },
      { code: "duplicate-label", elementId: "s3", label: "A1" },
      { code: "duplicate-label", elementId: "s4", label: "A1" },
    ],
  );
});

test("seats and areas share one pool of names; decoration is ignored", () => {
  assert.deepEqual(
    layoutPublishIssues(
      drawing(
        rectangle("sign", "A1"),
        rectangle("seat", "A1", "seat"),
        rectangle("floor", "A1", "area"),
      ),
    ),
    [
      { code: "duplicate-label", elementId: "seat", label: "A1" },
      { code: "duplicate-label", elementId: "floor", label: "A1" },
    ],
  );
  // Labels differing only in case are different names.
  assert.deepEqual(
    layoutPublishIssues(
      drawing(rectangle("s1", "a1", "seat"), rectangle("s2", "A1", "seat")),
    ),
    [],
  );
});

test("a sellable text element is named by its text", () => {
  assert.deepEqual(
    layoutPublishIssues(
      drawing(text("t1", "Loca 1", "seat"), text("t2", " ", "seat")),
    ),
    [{ code: "empty-label", elementId: "t2" }],
  );
});
