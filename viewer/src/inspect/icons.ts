const paths = {
  piles: "M3 4h18v4H3z M5 8v11l2 2 2-2V8 M15 8v11l2 2 2-2V8",
  budget:
    "M5 3h14v18H5z M8 7h8M8 11h1m3 0h1m3 0h.1M8 15h1m3 0h1m3 0h.1M8 18h1m3 0h1m3 0h.1",
  box: "M12 2 3 7v10l9 5 9-5V7z M3 7l9 5 9-5M12 12v10",
  wall: "M3 5h18v14H3z M3 10h18M3 15h18M9 5v5m6 0v5m-6 0v4",
  calendar: "M3 6h18v15H3zM7 3v5m10-5v5M3 11h18M7 15h4m1 3h4",
  measure: "M2 16 16 2l6 6L8 22zM6 12l3 3m0-6 2 2m1-5 3 3",
  file: "M5 2h9l5 5v15H5z M14 2v6h5M9 12h6m-6 4h6",
  open: "M3 19V5h7l2 3h8v3M3 19l3-8h16l-3 8z",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  building:
    "M2 21h20M4 21V5l10-2v18M14 9h6v12M8 8h2M8 12h2M8 16h2M17 13h.5M17 17h.5",
  library: "M3 4v16M7 4v16M11 4v16M15 5l4-1 3 15-4 1z",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6",
  graph: "M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4M5 16v-4h14v4",
  code: "m7 6-6 6 6 6m10-12 6 6-6 6M14 3l-4 18",
  right: "m9 6 6 6-6 6",
  down: "m6 9 6 6 6-6",
  back: "M20 12H4m7-7-7 7 7 7",
  minus: "M5 12h14",
  plus: "M5 12h14m-7-7v14",
  shrink: "M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6",
  frame: "M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6M8 9h8v6H8z",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 11v6m0-10v.3",
  x: "M6 6l12 12M6 18 18 6",
  layer: "m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5",
  check: "M3 12l6 6 12-12",
  alert: "m12 3 10 18H2zM12 9v5m0 3v.2",
  adjust: "M3 7h3m4 0h11M3 17h11m4 0h3M6 5h4v4H6zM14 15h4v4h-4z",
  plan: "M3 3h18v18H3zM3 10h6m4 0h8M13 3v12m0 4v2",
  table: "M3 4h18v16H3zM3 9h18M3 14h18M10 9v11",
  copy: "M8 8h13v13H8zM4 16H3V3h13v1",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  line: "M3 17h4v4H3zM17 3h4v4h-4zM7 17 17 7",
  panes: "M3 3h18v18H3zM3 12h18M12 3v18",
  columns: "M3 3h18v18H3zM12 3v18",
  rows: "M3 3h18v18H3zM3 12h18",
  popout: "M10 5H4v15h15v-6M13 3h8v8M21 3 10 14",
};
export function icon(name: keyof typeof paths, size = 17) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}
export function symbol(kind: string) {
  const name =
    kind === "IfcWall"
      ? "wall"
      : kind === "lineSegment"
        ? "line"
        : kind === "activity"
          ? "calendar"
          : kind === "quantity"
            ? "measure"
            : kind === "layer"
              ? "layer"
              : kind === "drawing"
                ? "plan"
                : "box";
  return `<i class="symbol ${name}">${icon(name, 18)}</i>`;
}
export const esc = (x: unknown) =>
  String(x).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
