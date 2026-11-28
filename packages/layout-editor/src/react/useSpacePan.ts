import { useEffect, useRef, type RefObject } from "react";

/**
 * Space held over the scene turns a left-button drag into a pan. Tracked on
 * the window so it works whichever scene element has focus, but only while
 * focus is in the scene or nowhere: Space still types in fields and presses
 * buttons elsewhere.
 */
export function useSpacePan(
  svg: RefObject<SVGSVGElement | null>,
  enabled: boolean,
  idleCursor: string,
) {
  const state = useRef({ held: false, used: false });
  const cursor = useRef(idleCursor);
  useEffect(() => {
    cursor.current = idleCursor;
  }, [idleCursor]);
  useEffect(() => {
    const node = svg.current;
    const view = node?.ownerDocument.defaultView;
    if (!enabled || !node || !view) return;
    const release = () => {
      if (!state.current.held) return;
      state.current.held = false;
      node.style.cursor = cursor.current;
    };
    const key = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.isComposing) return;
      if (event.type === "keyup") {
        release();
        return;
      }
      const target = event.target;
      const inScene =
        target === node.ownerDocument.body ||
        (target instanceof Node && node.contains(target));
      if (!inScene) return;
      // Keep the page from scrolling under the editor.
      event.preventDefault();
      if (event.repeat || state.current.held) return;
      state.current = { held: true, used: false };
      node.style.cursor = "grab";
    };
    // Capture: a handler inside the scene must not be able to hide the key.
    view.addEventListener("keydown", key, true);
    view.addEventListener("keyup", key, true);
    view.addEventListener("blur", release);
    return () => {
      view.removeEventListener("keydown", key, true);
      view.removeEventListener("keyup", key, true);
      view.removeEventListener("blur", release);
      state.current.held = false;
    };
  }, [svg, enabled]);
  return {
    isHeld: () => state.current.held,
    /** Call when a pan starts, so the key release is not read as a selection. */
    markUsed: () => {
      state.current.used = true;
    },
    /** True once after Space was used to pan. */
    consumeUsed: () => {
      const used = state.current.used;
      state.current.used = false;
      return used;
    },
    /** The cursor to show when no pan is in progress. */
    cursor: () => (state.current.held ? "grab" : cursor.current),
  };
}
