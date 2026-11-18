import { useId } from "react";
import { gridLevels } from "./grid.ts";

/** Patterns stay in document coordinates; line weight stays in screen pixels. */
export function Grid({
  width,
  height,
  zoom,
}: {
  width: number;
  height: number;
  zoom: number;
}) {
  const id = useId();
  const { major, minor, minorOpacity } = gridLevels(zoom);
  return (
    <>
      <defs>
        <pattern
          id={`${id}-minor`}
          width={minor}
          height={minor}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M ${minor} 0 H 0 V ${minor}`}
            fill="none"
            stroke="var(--le-grid, #94a3b8)"
            strokeOpacity={minorOpacity}
            strokeWidth={0.6 / zoom}
          />
        </pattern>
        <pattern
          id={id}
          width={major}
          height={major}
          patternUnits="userSpaceOnUse"
        >
          {minorOpacity > 0 && (
            <rect width={major} height={major} fill={`url(#${id}-minor)`} />
          )}
          <path
            d={`M ${major} 0 H 0 V ${major}`}
            fill="none"
            stroke="var(--le-grid, #94a3b8)"
            strokeOpacity={0.65}
            strokeWidth={0.8 / zoom}
          />
        </pattern>
      </defs>
      <rect
        width={width}
        height={height}
        fill={`url(#${id})`}
        pointerEvents="none"
        aria-hidden="true"
        data-editor-grid
      />
    </>
  );
}
