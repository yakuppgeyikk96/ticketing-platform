import { assert, test } from "vitest";
import type { LayoutElement } from "../core/document.ts";
import {
  isAdditive,
  nextSelection,
  sameSelection,
  sharedCustomType,
} from "./selection.ts";

test("a plain choice replaces the selection and empty space clears it", () => {
  assert.deepEqual(nextSelection([], "a"), ["a"]);
  assert.deepEqual(nextSelection(["a", "b"], "c"), ["c"]);
  assert.deepEqual(nextSelection(["a", "b"], "a"), ["a"]);
  assert.deepEqual(nextSelection(["a", "b"], null), []);
});

test("an additive choice toggles one element and keeps the others in order", () => {
  assert.deepEqual(nextSelection([], "a", true), ["a"]);
  assert.deepEqual(nextSelection(["a"], "b", true), ["a", "b"]);
  assert.deepEqual(nextSelection(["a", "b", "c"], "b", true), ["a", "c"]);
  assert.deepEqual(nextSelection(["a"], "a", true), []);
  // Shift-clicking empty space must not throw the selection away.
  const current = ["a", "b"];
  assert.equal(nextSelection(current, null, true), current);
});

test("selections compare by content and order", () => {
  assert.isTrue(sameSelection([], []));
  assert.isTrue(sameSelection(["a", "b"], ["a", "b"]));
  assert.isFalse(sameSelection(["a", "b"], ["b", "a"]));
  assert.isFalse(sameSelection(["a"], ["a", "b"]));
});

test("shift, ctrl and cmd are additive; alt is not", () => {
  const none = { shiftKey: false, metaKey: false, ctrlKey: false };
  assert.isFalse(isAdditive(none));
  assert.isFalse(isAdditive({ ...none, altKey: true } as typeof none));
  assert.isTrue(isAdditive({ ...none, shiftKey: true }));
  assert.isTrue(isAdditive({ ...none, metaKey: true }));
  assert.isTrue(isAdditive({ ...none, ctrlKey: true }));
});

test("the shared custom type is the common value, none, or mixed", () => {
  const text = (customType?: string): LayoutElement => ({
    id: crypto.randomUUID(),
    type: "text",
    x: 0,
    y: 0,
    text: "A1",
    fontSize: 12,
    color: "#000000",
    ...(customType === undefined ? {} : { customType }),
  });
  assert.deepEqual(sharedCustomType([text("seat"), text("seat")]), {
    mixed: false,
    value: "seat",
  });
  assert.deepEqual(sharedCustomType([text(), text()]), {
    mixed: false,
    value: undefined,
  });
  assert.deepEqual(sharedCustomType([text("seat"), text()]), { mixed: true });
  assert.deepEqual(sharedCustomType([text("seat"), text("standing")]), {
    mixed: true,
  });
});
