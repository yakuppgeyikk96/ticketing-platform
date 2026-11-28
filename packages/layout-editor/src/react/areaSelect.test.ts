import { assert, test } from "vitest";
import type { LayoutElement } from "../core/document.ts";
import { areaBetween, elementsInArea } from "./areaSelect.ts";

function rectangle(
  id: string,
  x: number,
  y: number,
  rotation = 0,
): LayoutElement {
  return {
    id,
    type: "rectangle",
    x,
    y,
    width: 20,
    height: 20,
    rotation,
    label: id,
    style: {
      fill: "#2563eb",
      stroke: "#334155",
      strokeWidth: 2,
      textColor: "#ffffff",
    },
  };
}

test("an area is the same whichever corner the drag started from", () => {
  const expected = { x: 10, y: 20, width: 30, height: 40 };
  assert.deepEqual(areaBetween({ x: 10, y: 20 }, { x: 40, y: 60 }), expected);
  assert.deepEqual(areaBetween({ x: 40, y: 60 }, { x: 10, y: 20 }), expected);
  assert.deepEqual(areaBetween({ x: 40, y: 20 }, { x: 10, y: 60 }), expected);
});

test("an area selects every element it touches, in drawing order", () => {
  const elements = [
    rectangle("a1", 0, 0),
    rectangle("a2", 30, 0),
    rectangle("a3", 60, 0),
    rectangle("b1", 0, 30),
  ];
  // Covers a1 fully and only clips the corner of a2.
  assert.deepEqual(
    elementsInArea(elements, { x: -5, y: -5, width: 40, height: 10 }),
    ["a1", "a2"],
  );
  assert.deepEqual(
    elementsInArea(elements, { x: -5, y: -5, width: 100, height: 100 }),
    ["a1", "a2", "a3", "b1"],
  );
  // The gap between the columns holds nothing.
  assert.deepEqual(
    elementsInArea(elements, { x: 22, y: 0, width: 6, height: 60 }),
    [],
  );
  // Sharing an edge counts as touching.
  assert.deepEqual(
    elementsInArea(elements, { x: 20, y: 0, width: 5, height: 5 }),
    ["a1"],
  );
});

test("rotated and text elements are matched by their bounds", () => {
  // A 20 by 20 square turned 45 degrees reaches about 4 units past each side.
  const turned = rectangle("turned", 100, 100, 45);
  assert.deepEqual(
    elementsInArea([turned], { x: 90, y: 105, width: 8, height: 10 }),
    ["turned"],
  );
  assert.deepEqual(
    elementsInArea([rectangle("square", 100, 100)], {
      x: 90,
      y: 105,
      width: 8,
      height: 10,
    }),
    [],
  );

  const text: LayoutElement = {
    id: "entry",
    type: "text",
    x: 200,
    y: 200,
    text: "Giriş",
    fontSize: 20,
    color: "#123456",
  };
  assert.deepEqual(
    elementsInArea([text], { x: 195, y: 195, width: 10, height: 10 }),
    ["entry"],
  );
  assert.deepEqual(
    elementsInArea([text], { x: 100, y: 100, width: 10, height: 10 }),
    [],
  );
});
