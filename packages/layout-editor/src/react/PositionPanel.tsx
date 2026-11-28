import { useId, useState, type FocusEvent } from "react";
import type { LayoutElement, RectangleColor } from "../core/document.ts";
import type { LayerAction, TextChanges } from "../core/operations.ts";
import { parseFieldNumber } from "./numberField.ts";
import { LabelField } from "./LabelField.tsx";
import { ColorField } from "./ColorField.tsx";
import { sharedCustomType } from "./selection.ts";

export interface PositionPanelMessages {
  title: string;
  hint: string;
  invalidNumber: string;
  fontSize?: string;
  invalidSize?: string;
  emptySelection?: string;
  width?: string;
  height?: string;
  rotation?: string;
  label?: string;
  /** Name of the custom type field; shown only when the host supplies types. */
  customType?: string;
  /** Option that clears the custom type. */
  noCustomType?: string;
  fill?: string;
  stroke?: string;
  textColor?: string;
  invalidColor?: string;
  colorPicker?: string;
  geometry?: string;
  appearance?: string;
  duplicate?: string;
  /** Heading for several selected elements; `{count}` is replaced. */
  multipleSelected?: string;
  /** Shown when the selected elements have different custom types. */
  mixedCustomType?: string;
  /** Button that opens the grid dialog for the selected element. */
  repeatGrid?: string;
  layers?: string;
  layerList?: string;
  emptyLayers?: string;
  unnamedElement?: string;
  bringForward?: string;
  sendBackward?: string;
  bringToFront?: string;
  sendToBack?: string;
}

/** A tag the host lets the user attach to elements, with its display name. */
export interface CustomTypeOption {
  /** Written to the document as `customType`. */
  value: string;
  /** Shown in the inspector, in the host application's language. */
  label: string;
}

// A blank custom type is rejected by validation, so this can never collide
// with a tag a document really carries.
const MIXED = " ";

function CustomTypeField({
  label,
  noneLabel,
  mixedLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  noneLabel: string;
  /** Present when several elements with different types are selected. */
  mixedLabel?: string | undefined;
  options: readonly CustomTypeOption[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
}) {
  const id = useId();
  // A document may carry a tag the host no longer offers. Keep it selectable
  // so that opening the inspector never changes or hides it.
  const unknown =
    value !== undefined && !options.some((option) => option.value === value);
  return (
    <div className="le-editor__field le-editor__field--wide">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={mixedLabel === undefined ? (value ?? "") : MIXED}
        onChange={(event) => onChange(event.currentTarget.value || undefined)}
      >
        {mixedLabel !== undefined && (
          // A state, not a choice: it disappears once one type is applied.
          <option value={MIXED} disabled>
            {mixedLabel}
          </option>
        )}
        <option value="">{noneLabel}</option>
        {unknown && <option value={value}>{value}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

interface FieldProps {
  axis: "x" | "y" | "width" | "height" | "rotation" | "fontSize";
  label: string;
  value: number;
  invalidNumber: string;
  onCommit: (value: number) => number | void;
}

function PositionField({
  axis,
  label,
  value,
  invalidNumber,
  onCommit,
}: FieldProps) {
  const id = useId();
  const [error, setError] = useState(false);
  function commit(event: FocusEvent<HTMLInputElement>) {
    const next = parseFieldNumber(
      event.currentTarget.value,
      axis === "width" || axis === "height" || axis === "fontSize",
    );
    if (next === null) {
      setError(true);
      return;
    }
    setError(false);
    if (next !== value) {
      const committed = onCommit(next);
      // Canonical angles must display even when normalization creates no edit.
      if (typeof committed === "number")
        event.currentTarget.value = String(committed);
    }
  }
  return (
    <div className="le-editor__field">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        defaultValue={String(value)}
        aria-invalid={error || undefined}
        aria-describedby={error ? `${id}-error` : undefined}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.value = String(value);
            setError(false);
            event.currentTarget.blur();
          }
        }}
      />
      {error && (
        <p className="le-editor__error" id={`${id}-error`} role="alert">
          {invalidNumber}
        </p>
      )}
    </div>
  );
}

export function PositionPanel({
  element,
  messages,
  onMove,
  onResize,
  onRotate,
  onLabelChange,
  onTextChange,
  onColorChange,
  customTypes,
  onCustomTypeChange,
  layerOrder,
  onDuplicate,
  onRepeatGrid,
}: {
  onDuplicate?: () => void;
  onRepeatGrid?: () => void;
  customTypes?: readonly CustomTypeOption[] | undefined;
  onCustomTypeChange?: (id: string, customType: string | undefined) => void;
  layerOrder?: {
    index: number;
    count: number;
    onReorder: (id: string, action: LayerAction) => void;
  };
  element: LayoutElement;
  onTextChange?: (id: string, changes: TextChanges) => void;
  messages: PositionPanelMessages;
  onMove: (id: string, position: { x: number; y: number }) => void;
  onResize: (id: string, size: { width: number; height: number }) => void;
  onRotate: (id: string, degrees: number) => number;
  onLabelChange: (id: string, label: string) => void;
  onColorChange: (id: string, property: RectangleColor, color: string) => void;
}) {
  const label = element.type === "text" ? element.text : element.label;
  return (
    <div role="group" aria-label={messages.title}>
      <p className="le-editor__section-title">{messages.title}</p>
      <h2 className="le-editor__element-name">{label || element.id}</h2>
      <p className="le-editor__hint">{messages.hint}</p>
      {onDuplicate && (
        <button
          className="le-editor__duplicate"
          type="button"
          onClick={onDuplicate}
        >
          {messages.duplicate ?? "Duplicate"}
        </button>
      )}
      {onRepeatGrid && (
        <button
          className="le-editor__duplicate"
          type="button"
          onClick={onRepeatGrid}
        >
          {messages.repeatGrid ?? "Repeat as grid"}
        </button>
      )}
      <div className="le-editor__fields">
        <LabelField
          key={`${element.id}:label:${label}`}
          label={messages.label ?? "Label"}
          value={label}
          onCommit={(value) =>
            element.type === "text"
              ? onTextChange?.(element.id, { text: value })
              : onLabelChange(element.id, value)
          }
        />
        {customTypes && customTypes.length > 0 && onCustomTypeChange && (
          <CustomTypeField
            label={messages.customType ?? "Type"}
            noneLabel={messages.noCustomType ?? "None"}
            options={customTypes}
            value={element.customType}
            onChange={(value) => onCustomTypeChange(element.id, value)}
          />
        )}
        <p className="le-editor__section-label">
          {messages.geometry ?? "Geometry"}
        </p>
        {(["x", "y"] as const).map((axis) => (
          <PositionField
            key={`${element.id}:${axis}:${element[axis]}`}
            axis={axis}
            label={axis.toUpperCase()}
            value={element[axis]}
            invalidNumber={messages.invalidNumber}
            onCommit={(value) =>
              onMove(element.id, { x: element.x, y: element.y, [axis]: value })
            }
          />
        ))}
        <PositionField
          key={`${element.id}:rotation:${element.rotation}`}
          axis="rotation"
          label={messages.rotation ?? "Rotation (°)"}
          value={element.rotation ?? 0}
          invalidNumber={messages.invalidNumber}
          onCommit={(value) => onRotate(element.id, value)}
        />
        {element.type === "text" ? (
          <>
            <PositionField
              key={`${element.id}:fontSize:${element.fontSize}`}
              axis="fontSize"
              value={element.fontSize}
              label={messages.fontSize ?? "Font size"}
              invalidNumber={messages.invalidSize ?? messages.invalidNumber}
              onCommit={(fontSize) => onTextChange?.(element.id, { fontSize })}
            />
            <ColorField
              key={`${element.id}:color:${element.color}`}
              label={messages.textColor ?? "Text color"}
              pickerLabel={messages.colorPicker ?? "Color picker"}
              invalidColor={
                messages.invalidColor ?? "Enter a six-digit hex color."
              }
              value={element.color}
              onCommit={(color) => onTextChange?.(element.id, { color })}
            />
          </>
        ) : (
          <>
            {(["width", "height"] as const).map((axis) => (
              <PositionField
                key={`${element.id}:${axis}:${element[axis]}`}
                axis={axis}
                label={
                  messages[axis] ?? (axis === "width" ? "Width" : "Height")
                }
                value={element[axis]}
                invalidNumber={messages.invalidSize ?? messages.invalidNumber}
                onCommit={(value) =>
                  onResize(element.id, {
                    width: element.width,
                    height: element.height,
                    [axis]: value,
                  })
                }
              />
            ))}

            <p className="le-editor__section-label">
              {messages.appearance ?? "Appearance"}
            </p>
            {(["fill", "stroke", "textColor"] as const).map((property) => (
              <ColorField
                key={`${element.id}:${property}:${element.style[property]}`}
                label={
                  messages[property] ??
                  { fill: "Fill", stroke: "Stroke", textColor: "Text color" }[
                    property
                  ]
                }
                pickerLabel={messages.colorPicker ?? "Color picker"}
                value={element.style[property]}
                invalidColor={
                  messages.invalidColor ??
                  "Enter a six-digit hex color, such as #2563eb."
                }
                onCommit={(color) => onColorChange(element.id, property, color)}
              />
            ))}
          </>
        )}
        {layerOrder && (
          <div
            className="le-editor__layers"
            role="group"
            aria-label={messages.layers ?? "Layer order"}
          >
            <p className="le-editor__section-label">
              {messages.layers ?? "Layer order"}
            </p>
            {(
              [
                ["forward", messages.bringForward ?? "Bring forward"],
                ["backward", messages.sendBackward ?? "Send backward"],
                ["front", messages.bringToFront ?? "Bring to front"],
                ["back", messages.sendToBack ?? "Send to back"],
              ] as const
            ).map(([action, label]) => (
              <button
                key={action}
                type="button"
                disabled={
                  action === "front" || action === "forward"
                    ? layerOrder.index >= layerOrder.count - 1
                    : layerOrder.index <= 0
                }
                onClick={() => layerOrder.onReorder(element.id, action)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Shown instead of the single-element panel when several are selected. */
export function MultiSelectionPanel({
  elements,
  messages,
  customTypes,
  onCustomTypeChange,
  deleteLabel,
  onDelete,
}: {
  elements: readonly LayoutElement[];
  messages: PositionPanelMessages;
  customTypes?: readonly CustomTypeOption[] | undefined;
  onCustomTypeChange: (customType: string | undefined) => void;
  deleteLabel: string;
  onDelete: () => void;
}) {
  const shared = sharedCustomType(elements);
  return (
    <div role="group" aria-label={messages.title}>
      <p className="le-editor__section-title">{messages.title}</p>
      <h2 className="le-editor__element-name">
        {(messages.multipleSelected ?? "{count} elements selected").replace(
          "{count}",
          String(elements.length),
        )}
      </h2>
      <div className="le-editor__fields">
        {customTypes && customTypes.length > 0 && (
          <CustomTypeField
            label={messages.customType ?? "Type"}
            noneLabel={messages.noCustomType ?? "None"}
            mixedLabel={
              shared.mixed ? (messages.mixedCustomType ?? "Mixed") : undefined
            }
            options={customTypes}
            value={shared.mixed ? undefined : shared.value}
            onChange={onCustomTypeChange}
          />
        )}
      </div>
      <button
        className="le-editor__duplicate le-editor__delete-selected"
        type="button"
        onClick={onDelete}
      >
        {deleteLabel}
      </button>
    </div>
  );
}
