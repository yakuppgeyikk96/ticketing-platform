export function EditorIcon({
  name,
}: {
  name:
    | "rectangle"
    | "delete"
    | "selection"
    | "draw"
    | "undo"
    | "redo"
    | "fullscreen"
    | "exitFullscreen";
}) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {name === "undo" && <path d="m8 4-5 5 5 5M3 9h11a6 6 0 0 1 0 12" />}
      {name === "redo" && <path d="m16 4 5 5-5 5m5-5H10a6 6 0 0 0 0 12" />}
      {name === "fullscreen" && (
        <path d="M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6" />
      )}
      {name === "exitFullscreen" && (
        <path d="M3 9h6V3m6 0v6h6M9 21v-6H3m18 0h-6v6" />
      )}
      {name === "rectangle" && (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2" />
          <path d="M9 12h6m-3-3v6" />
        </>
      )}
      {name === "delete" && (
        <>
          <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5m4-5v5" />
        </>
      )}
      {name === "selection" && <path d="m5 3 14 10-7 1-3 7-4-18Z" />}
      {name === "draw" && (
        <>
          <rect x="5" y="5" width="14" height="14" rx="1" />
          <path d="M2 5h6M5 2v6m11 11h6m-3-3v6" />
        </>
      )}
    </svg>
  );
}
