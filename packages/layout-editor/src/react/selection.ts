import type { LayoutElement } from "../core/document.ts";

/**
 * The selection after choosing `id`. A plain choice replaces the selection; an
 * additive one (Shift, Ctrl or Cmd held) toggles that element and keeps the
 * rest. `null` is a click on empty space: it clears, unless additive.
 */
export function nextSelection(
  current: readonly string[],
  id: string | null,
  additive = false,
): readonly string[] {
  if (id === null) return additive ? current : [];
  if (!additive) return [id];
  return current.includes(id)
    ? current.filter((selected) => selected !== id)
    : [...current, id];
}

export function sameSelection(
  a: readonly string[],
  b: readonly string[],
): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** The modifier keys that add to a selection instead of replacing it. */
export function isAdditive(event: {
  shiftKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}): boolean {
  return event.shiftKey || event.metaKey || event.ctrlKey;
}

/**
 * The custom type shared by every element, `undefined` when none has one, or
 * `"mixed"` when they differ.
 */
export function sharedCustomType(
  elements: readonly LayoutElement[],
): { mixed: true } | { mixed: false; value: string | undefined } {
  const first = elements[0]?.customType;
  return elements.every((element) => element.customType === first)
    ? { mixed: false, value: first }
    : { mixed: true };
}
