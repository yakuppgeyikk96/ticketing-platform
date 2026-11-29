import { expect, test } from "vitest";
import { summarizePublishIssues } from "./publishIssues.ts";

test("issues are grouped into one line per problem", () => {
  expect(
    summarizePublishIssues([
      { code: "duplicate-label", elementId: "a", label: "B2" },
      { code: "empty-label", elementId: "b" },
      { code: "duplicate-label", elementId: "c", label: "A1" },
      { code: "duplicate-label", elementId: "d", label: "B2" },
      { code: "empty-label", elementId: "e" },
      { code: "duplicate-label", elementId: "f", label: "A1" },
      { code: "duplicate-label", elementId: "g", label: "B2" },
    ]),
  ).toEqual({
    noSellable: false,
    emptyLabels: 2,
    duplicates: [
      { label: "B2", count: 3 },
      { label: "A1", count: 2 },
    ],
  });
});

test("a drawing with nothing to sell has only that problem", () => {
  expect(summarizePublishIssues([{ code: "no-sellable-elements" }])).toEqual({
    noSellable: true,
    emptyLabels: 0,
    duplicates: [],
  });
});
