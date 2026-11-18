import { expect, test } from "vitest";
import { enterEditorFullscreen } from "./fullscreen.ts";

test("native fullscreen preserves the element method context", async () => {
  let calls = 0;
  const element = {
    requestFullscreen: function () {
      expect(this).toBe(element);
      calls += 1;
      return Promise.resolve();
    },
  };
  expect(await enterEditorFullscreen(element)).toBe(true);
  expect(calls).toBe(1);
});

test("unsupported and rejected fullscreen requests use the overlay without an unhandled rejection", async () => {
  expect(await enterEditorFullscreen({})).toBe(false);
  expect(
    await enterEditorFullscreen({
      requestFullscreen: () => Promise.reject(new Error("Denied")),
    }),
  ).toBe(false);
});
