import { expect, test } from "vitest";
import { ApiError } from "../../api/client.ts";
import { saveBlock } from "./saveState.ts";

function problem(status: number, type: string) {
  return new ApiError(status, { type, title: "Title", status });
}

test("a changed revision and a version that left draft block further saves", () => {
  expect(saveBlock(problem(409, "/problems/layout-version-changed"))).toBe(
    "changed",
  );
  expect(saveBlock(problem(409, "/problems/layout-version-not-draft"))).toBe(
    "not-draft",
  );
});

test("other failures stay retryable, including an unrelated 409", () => {
  for (const error of [
    null,
    new Error("offline"),
    problem(409, "/problems/slug-taken"),
    problem(400, "/problems/validation"),
    problem(413, "/problems/ctp-body-too-large"),
    problem(500, "/problems/internal"),
  ]) {
    expect(saveBlock(error)).toBeNull();
  }
});
