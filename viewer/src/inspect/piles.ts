import { dict, string, type Model } from "./document";
import { esc } from "./icons";
import { getLanguage } from "../i18n/language";

type Marker = {
  path: string;
  x: number;
  y: number;
  label: string;
  detail: string;
  load?: string;
};
const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
const measure = (v: unknown, unit: string) =>
  Number.isFinite(v) ? v + " " + unit : "";

export function pileData(model: Model) {
  const loads = new Map<string, Marker>();
  const piles: Marker[] = [],
    cpts: Marker[] = [];
  let missing = 0,
    variant = "";
  for (const n of model.nodes.values()) {
    const a = n.attrs;
    if (a["openaec::foundation::pilePlan"])
      variant = string(dict(a["openaec::foundation::pilePlan"]).variantId);
    const load = a["openaec::foundation::loadPoint"];
    if (!load && !a["openaec::cpt"]) continue;
    const { x, y, number, fed } = dict(load ?? a["openaec::cpt"]);
    if (
      typeof x !== "number" ||
      typeof y !== "number" ||
      !Number.isFinite(x) ||
      !Number.isFinite(y)
    )
      continue;
    const marker = {
      path: n.path,
      x,
      y,
      label:
        typeof number === "number" ? (load ? "L" : "CPT ") + number : n.title,
      detail: measure(fed, "kN"),
    };
    if (load) loads.set(n.path, marker);
    else cpts.push(marker);
  }
  for (const n of model.nodes.values()) {
    const attr = n.attrs["openaec::foundation::pile"];
    if (!attr) continue;
    const { loadPoint, pileNumber, pileSize, tipLevel } = dict(attr);
    const point = loads.get(string(loadPoint));
    if (!point) {
      missing++;
      continue;
    }
    piles.push({
      path: n.path,
      x: point.x,
      y: point.y,
      load: point.path,
      label: string(pileNumber) || n.title,
      detail: [measure(pileSize, "mm"), measure(tipLevel, "m"), point.detail]
        .filter(Boolean)
        .join(" · "),
    });
  }
  if (!piles.length && !loads.size) return;
  return { piles, loads: [...loads.values()], cpts, missing, variant };
}

export function pileView(
  data: NonNullable<ReturnType<typeof pileData>>,
  canvas: HTMLElement,
  zoom: (w: number, h: number) => void,
) {
  const kinds = ["loads", "piles", "cpts"] as const;
  const labels = {
    loads: t("Belastingpunten", "Load points"),
    piles: t("Palen", "Piles"),
    cpts: t("Sonderingen", "CPTs"),
  };
  const all = kinds.flatMap((k) => data[k]);
  let left = Infinity,
    top = -Infinity,
    right = -Infinity,
    bottom = Infinity;
  for (const m of all) {
    left = Math.min(left, m.x);
    right = Math.max(right, m.x);
    top = Math.max(top, m.y);
    bottom = Math.min(bottom, m.y);
  }
  const scale = 680 / Math.max(1, right - left, top - bottom);
  const w = (right - left) * scale + 84,
    h = (top - bottom) * scale + 72;
  const shapes = {
    piles: '<circle r="4.3"/>',
    loads: '<path d="M-5 0H5M0 -5V5" fill="none"/>',
    cpts: '<path d="M0 -6L6 5H-6Z"/>',
  };
  const groups = kinds
    .map(
      (k) =>
        `<g class="${k}">${data[k]
          .map((m) => {
            const title = [m.label, m.detail].filter(Boolean).join(" · ");
            return `<g transform="translate(${32 + (m.x - left) * scale} ${36 + (top - m.y) * scale})"><g data-path="${esc(m.path)}"><title>${esc(title)}</title><circle r="7" class="hit"/>${shapes[k]}</g><text x="7" y="-5">${esc(m.label.slice(0, 20))}</text></g>`;
          })
          .join("")}</g>`,
    )
    .join("");
  const message = [
    data.variant === "beatrix-example"
      ? t(
          "Fictief plan · sonderingen indicatief",
          "Illustrative plan · approximate CPT locations",
        )
      : "",
    data.missing
      ? data.missing + t(" palen zonder positie", " piles without position")
      : "",
  ]
    .filter(Boolean)
    .join(" · ");
  canvas.innerHTML = `<div class="board"><svg class="pile-map" width="${w}" height="${h}">${groups}</svg></div>
  <div class="pile-key">${(["piles", "loads", "cpts"] as const)
    .filter((k) => data[k].length)
    .map(
      (k) =>
        `<button class="${k}" aria-pressed="true" data-kind="${k}"><svg width="16" height="16" viewBox="-8 -8 16 16">${shapes[k]}</svg>${labels[k]} <b>${data[k].length}</b></button>`,
    )
    .join("")}</div>
  <div class="pile-note">${esc(message)}</div>`;
  const svg = canvas.querySelector<SVGSVGElement>(".pile-map")!;
  svg.classList.toggle(
    "dense",
    Math.max(data.loads.length, data.piles.length) > 120,
  );
  for (const button of canvas.querySelectorAll<HTMLButtonElement>(
    "[data-kind]",
  )) {
    button.onclick = () => {
      const hide = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", String(!hide));
      svg.querySelector<SVGGElement>("." + button.dataset.kind)!.style.display =
        hide ? "none" : "";
    };
  }
  zoom(w, h);
  const markers = svg.querySelectorAll<SVGGElement>("[data-path]");
  const labelsByPath = new Map(all.map((m) => [m.path, m]));
  return (selected: string, linked: Set<string>) => {
    const mark = labelsByPath.get(selected);
    const info = canvas.querySelector<HTMLElement>(".pile-note")!;
    info.textContent = [mark?.label, mark?.detail, message]
      .filter(Boolean)
      .join(" · ");
    for (const g of markers) {
      const path = g.dataset.path!;
      g.classList.toggle(
        "active",
        path === selected || mark?.load === path || linked.has(path),
      );
      g.classList.toggle("selected", path === selected);
    }
  };
}
