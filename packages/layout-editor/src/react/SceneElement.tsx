import type { KeyboardEvent, PointerEvent } from "react";
import type { LayoutElement } from "../core/document.ts";

import type { RectangleGeometry } from "../core/geometry.ts";
import { elementGeometry } from "./viewport.ts";
import { isAdditive } from "./selection.ts";

export function rectangleTransform(element: RectangleGeometry): string {
  return `rotate(${element.rotation} ${element.x + element.width / 2} ${element.y + element.height / 2})`;
}

interface Props {
  element: LayoutElement;
  selected?: boolean;
  onSelect?: (id: string, additive: boolean) => void;
  onPointerDown?: (id: string, event: PointerEvent<SVGGElement>) => void;
}

export function SceneElement({
  element,
  selected,
  onSelect,
  onPointerDown,
}: Props) {
  function selectWithKeyboard(event: KeyboardEvent<SVGGElement>) {
    // Space selects on release: held, it is the pan modifier, and the scene
    // swallows the release after a pan.
    if (event.key !== (event.type === "keyup" ? " " : "Enter")) return;
    event.preventDefault();
    event.stopPropagation();
    onSelect?.(element.id, isAdditive(event));
  }
  return (
    <g
      data-element-id={element.id}
      transform={
        element.type === "rectangle" || element.rotation
          ? rectangleTransform(elementGeometry(element))
          : undefined
      }
      role={onSelect ? "button" : undefined}
      tabIndex={onSelect ? 0 : undefined}
      aria-label={
        onSelect
          ? (element.type === "text" ? element.text : element.label) ||
            element.id
          : undefined
      }
      aria-pressed={onSelect ? selected : undefined}
      style={onSelect ? { cursor: "pointer" } : undefined}
      onPointerDown={
        onPointerDown ? (event) => onPointerDown(element.id, event) : undefined
      }
      onClick={
        onSelect
          ? (event) => {
              event.stopPropagation();
              event.currentTarget.focus();
              onSelect(element.id, isAdditive(event));
            }
          : undefined
      }
      onKeyDown={onSelect ? selectWithKeyboard : undefined}
      onKeyUp={onSelect ? selectWithKeyboard : undefined}
    >
      {element.type === "text" ? (
        <text
          x={element.x}
          y={element.y}
          dominantBaseline="text-before-edge"
          fontFamily="sans-serif"
          fontSize={element.fontSize}
          fill={element.color}
          style={{
            whiteSpace: "pre",
          }}
        >
          {element.text}
        </text>
      ) : (
        <>
          <rect
            x={element.x}
            y={element.y}
            width={element.width}
            height={element.height}
            fill={element.style.fill}
            stroke={element.style.stroke}
            strokeWidth={element.style.strokeWidth}
          />
          {element.label && (
            <text
              x={element.x + element.width / 2}
              y={element.y + element.height / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="sans-serif"
              fontSize={14}
              fill={element.style.textColor}
              pointerEvents="none"
            >
              {element.label}
            </text>
          )}
        </>
      )}
    </g>
  );
}
