import { enterEditorFullscreen } from "./fullscreen.ts";
import { useEffect, useRef, useState, type RefObject } from "react";

/** Native fullscreen when available; viewport overlay if unsupported or rejected. */
export function useEditorFullscreen(ref: RefObject<HTMLDivElement | null>) {
  const [mode, setMode] = useState<"none" | "native" | "overlay">("none");
  const [pending, setPending] = useState(false);
  const wasNative = useRef(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    const root = ref.current;
    if (!root) return;
    const doc = root.ownerDocument;
    const change = () => {
      const native = doc.fullscreenElement === root;
      if (native) setMode("native");
      else setMode((current) => (current === "native" ? "none" : current));
      if (wasNative.current && !native)
        root
          .querySelector<HTMLButtonElement>("[data-fullscreen-toggle]")
          ?.focus();
      wasNative.current = native;
    };
    doc.addEventListener("fullscreenchange", change);
    return () => {
      mounted.current = false;
      doc.removeEventListener("fullscreenchange", change);
    };
  }, [ref]);
  useEffect(() => {
    const root = ref.current;
    if (mode !== "overlay" || !root) return;
    const doc = root.ownerDocument;
    const overflow = doc.body.style.overflow;
    doc.body.style.overflow = "hidden";
    const key = (event: KeyboardEvent) => {
      if (event.key === "Tab") {
        const items = Array.from(
          root.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]',
          ),
        ).filter((item) => item.getClientRects().length > 0);
        const first = items[0],
          last = items.at(-1);
        if (
          event.shiftKey &&
          (doc.activeElement === first || !root.contains(doc.activeElement))
        ) {
          event.preventDefault();
          last?.focus();
        } else if (
          !event.shiftKey &&
          (doc.activeElement === last || !root.contains(doc.activeElement))
        ) {
          event.preventDefault();
          first?.focus();
        }
        return;
      }
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setMode("none");
      root
        .querySelector<HTMLButtonElement>("[data-fullscreen-toggle]")
        ?.focus();
    };
    doc.addEventListener("keydown", key, true);
    return () => {
      doc.body.style.overflow = overflow;
      doc.removeEventListener("keydown", key, true);
    };
  }, [mode, ref]);
  async function toggle() {
    const root = ref.current;
    if (!root || pending) return;
    const doc = root.ownerDocument;
    if (mode === "overlay") {
      setMode("none");
      return;
    }
    setPending(true);
    try {
      if (doc.fullscreenElement === root)
        await doc.exitFullscreen().catch(() => {});
      else if (!(await enterEditorFullscreen(root)) && mounted.current)
        setMode("overlay");
    } finally {
      if (mounted.current) setPending(false);
    }
  }
  return { active: mode !== "none", pending, toggle };
}
