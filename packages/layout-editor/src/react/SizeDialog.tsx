import { useEffect, useId, useRef, useState } from "react";
import { parseGridCount } from "./gridPreview.ts";

export interface SizeDialogMessages {
  title: string;
  width: string;
  height: string;
  /** Explains what happens to elements outside a smaller drawing. */
  hint: string;
  submit: string;
  cancel: string;
}

export const defaultSizeMessages: SizeDialogMessages = {
  title: "Drawing size",
  width: "Width",
  height: "Height",
  hint: "Elements keep their position. Making the drawing smaller can leave some outside its edge; none are deleted.",
  submit: "Apply",
  cancel: "Cancel",
};

export function SizeDialog({
  width,
  height,
  messages: overrides,
  onSubmit,
  onClose,
}: {
  width: number;
  height: number;
  messages?: Partial<SizeDialogMessages> | undefined;
  onSubmit: (size: { width: number; height: number }) => void;
  onClose: () => void;
}) {
  const messages = { ...defaultSizeMessages, ...overrides };
  const id = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [widthText, setWidthText] = useState(String(width));
  const [heightText, setHeightText] = useState(String(height));

  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);

  // Document dimensions are whole drawing units of at least one.
  const nextWidth = parseGridCount(widthText);
  const nextHeight = parseGridCount(heightText);
  const size =
    nextWidth !== null && nextHeight !== null
      ? { width: nextWidth, height: nextHeight }
      : null;

  function field(
    name: "width" | "height",
    text: string,
    setText: (text: string) => void,
    valid: boolean,
  ) {
    return (
      <div className="le-editor__field">
        <label htmlFor={`${id}-${name}`}>{messages[name]}</label>
        <input
          id={`${id}-${name}`}
          type="text"
          inputMode="numeric"
          value={text}
          aria-invalid={!valid || undefined}
          onChange={(event) => setText(event.currentTarget.value)}
        />
      </div>
    );
  }

  return (
    <dialog
      ref={dialog}
      className="le-editor__dialog"
      aria-labelledby={`${id}-title`}
      onClose={onClose}
      // Keys typed here must not reach the editor's shortcuts (Delete, undo).
      onKeyDown={(event) => event.stopPropagation()}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (size) onSubmit(size);
        }}
      >
        <h2 id={`${id}-title`}>{messages.title}</h2>
        <div className="le-editor__fields">
          {field("width", widthText, setWidthText, nextWidth !== null)}
          {field("height", heightText, setHeightText, nextHeight !== null)}
        </div>
        <p className="le-editor__hint">{messages.hint}</p>
        <div className="le-editor__dialog-actions">
          <button type="button" onClick={onClose}>
            {messages.cancel}
          </button>
          <button type="submit" disabled={!size} data-primary="true">
            {messages.submit}
          </button>
        </div>
      </form>
    </dialog>
  );
}
