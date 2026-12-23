import { dict, string, type Edge, type Item, type Model } from "./document";
import { esc, icon, symbol } from "./icons";
import { getLanguage } from "../i18n/language";

type Side = "incoming" | "outgoing";
const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);

// Keep every field, but draw one card per neighbour on each side.
export function neighbours(active: Item, side: Side) {
  const paths = new Map<string, Edge[]>();
  for (const edge of active[side]) {
    const path = side === "incoming" ? edge.from : edge.to;
    const list = paths.get(path);
    if (list) list.push(edge);
    else paths.set(path, [edge]);
  }
  return [...paths].map(([path, fields]) => ({ path, fields }));
}

function label(edge: Edge) {
  if (edge.kind === "children") return t("onderdeel", "child");
  if (edge.kind === "inherits") return t("overerving", "inherits");
  if (edge.field.startsWith("ifccad::dimension.associations["))
    return t("meetpunt", "anchor");
  return edge.field
    .split(".")
    .pop()!
    .split("::")
    .pop()!
    .replace(/\[\d+\]$/, "");
}

export function relationGraph(
  canvas: HTMLElement,
  model: Model,
  active: Item,
  fit: (width: number, height: number) => void,
) {
  const sides = {
    incoming: neighbours(active, "incoming"),
    outgoing: neighbours(active, "outgoing"),
  };
  const page = { incoming: 0, outgoing: 0 };
  const compact = canvas.clientWidth < 540;
  const size = compact ? 3 : 6;
  const step = compact ? 82 : 96;
  const cardWidth = compact ? 160 : 196;
  const gap = compact ? 54 : 108;
  const positions = Math.min(
    size,
    Math.max(1, sides.incoming.length, sides.outgoing.length),
  );
  const height = positions * step;
  const width = 3 * cardWidth + 2 * gap;
  const center = height / 2;
  const middle = cardWidth + gap;
  function card(path: string, side: Side | "active", x: number, y: number) {
    const node = model.nodes.get(path);
    const title = node?.title || path;
    const layer =
      node?.attrs["ifccad::entity::layer"] ??
      dict(node?.attrs["ifccad::entity"]).layer;
    const subtitle =
      model.nodes.get(string(layer))?.title || node?.cadType || path;
    return `<button class="node" data-side="${side}" data-path="${esc(path)}" title="${esc(title)} · ${esc(path)}" style="left:${x}px;top:${y - 38}px;width:${cardWidth}px" aria-current="${side === "active"}" ${node ? "" : "disabled"}>${symbol(node?.kind || "")}<span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></span></button>`;
  }
  function draw() {
    let cards = card(active.path, "active", middle, center);
    let connectors = "",
      controls = "";
    for (const side of ["incoming", "outgoing"] as const) {
      const incoming = side === "incoming";
      const all = sides[side];
      const first = page[side] * size;
      const visible = all.slice(first, first + size);
      const heading = incoming
        ? t("Inkomend", "Incoming")
        : t("Uitgaand", "Outgoing");
      const count =
        all.length > size
          ? `${first + 1}–${first + visible.length} / ${all.length}`
          : String(all.length);
      const action = (move: number, disabled: boolean) =>
        `<button data-side="${side}" data-move="${move}" aria-label="${heading} · ${move < 0 ? t("Vorige", "Previous") : t("Volgende", "Next")}" ${disabled ? "disabled" : ""}>${icon(move < 0 ? "back" : "arrow", 14)}</button>`;
      controls += `<div><span>${heading}</span>${all.length > size ? action(-1, !first) : ""}<b>${count}</b>${all.length > size ? action(1, first + size >= all.length) : ""}</div>`;
      visible.forEach(({ path, fields }, i) => {
        const offset = i - (visible.length - 1) / 2;
        const y = center + offset * step;
        const port = center + offset * 10;
        const x1 = incoming ? cardWidth : middle + cardWidth;
        const x2 = x1 + gap;
        const y1 = incoming ? y : port,
          y2 = incoming ? port : y;
        // Straight tangents at each end keep both sets of arrows left-to-right.
        connectors += `<path d="M${x1} ${y1} C${x1 + gap * 0.62} ${y1} ${x2 - gap * 0.62} ${y2} ${x2} ${y2}"/><path d="M${x2 - 8} ${y2 - 5}l7 5-7 5"/>`;
        cards += card(path, side, incoming ? 0 : middle * 2, y);
        const text =
          label(fields[0]) +
          (fields.length > 1 ? " +" + (fields.length - 1) : "");
        cards += `<span class="edge" title="${esc(fields.map((e) => e.field).join("\n"))}" style="top:${y - 23}px;left:${x1 + 4}px;width:${gap - 8}px">${esc(text)}</span>`;
      });
    }
    canvas.innerHTML = `<div id="board" class="board relations"><svg width="${width}" height="${height}" fill="none" stroke="currentColor" stroke-width="1.7">${connectors}</svg>${cards}</div><div class="directions">${controls}</div>`;
    for (const button of canvas.querySelectorAll<HTMLButtonElement>(
      "[data-move]",
    )) {
      button.onclick = () => {
        const side = button.dataset.side as Side;
        page[side] += Number(button.dataset.move);
        draw();
        canvas
          .querySelector<HTMLButtonElement>(
            `[data-side="${side}"][data-move="${button.dataset.move}"]:enabled`,
          )
          ?.focus({ preventScroll: true });
      };
    }
    fit(width, height);
  }
  draw();
}
