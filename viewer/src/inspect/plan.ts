// Schematic XY preview of the first IFCCAD model space. No paper layouts or editing.
import { dict, string, type Item, type Model } from "./document";
import { esc } from "./icons";

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown, fallback = 0) =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;
const point = (v: unknown, x = 0, y = 0) => [
  num(list(v)[0], x),
  num(list(v)[1], y),
];
const placement = (v: unknown) => {
  const p = dict(v);
  return `matrix(${point(p.xAxis, 1, 0)} ${point(p.yAxis, 0, 1)} ${point(p.origin)})`;
};
function dimension(v: unknown) {
  const d = dict(dict(v).definition);
  if (d.kind !== "linear") return "";
  const a = num(d.directionAngle),
    c = Math.cos(a),
    s = Math.sin(a);
  const local = (v: unknown) => {
    const [x, y] = point(v);
    return [x * c + y * s, y * c - x * s];
  };
  const [x, y] = local(d.firstPoint),
    [u, w] = local(d.secondPoint),
    [, b] = local(d.dimensionLinePoint);
  const size = Math.round(Math.abs(u - x) * 1000) / 1000;
  return `<g transform="rotate(${(a * 180) / Math.PI})" class="dimension">
    <path d="M${x} ${y}V${b}H${u}V${w} M${x - 75} ${b - 75}l150 150 M${u - 75} ${b - 75}l150 150"/>
    <text transform="translate(${(x + u) / 2} ${b + 95}) scale(1,-1)" text-anchor="middle" font-size="235">${size}</text></g>`;
}
export function plan(model: Model) {
  const items = [...model.nodes.values()];
  const layout = items.find(
    (n) => dict(n.attrs["ifccad::layout"]).kind === "Model",
  );
  if (!layout) return;
  const drawing = items.find((n) => n.attrs["ifccad::drawing"]);
  const unit = string(dict(drawing?.attrs["ifccad::drawing"]).lengthUnit);
  const children = (n: Item) => Object.values(dict(n.raw.children));
  // Limit expansion of repeated geometry, including recursive block references.
  let budget = 50000;
  function geometry(n: Item, depth: number): string {
    if (--budget < 0 || depth > 5) return "";
    const a = n.attrs;
    const instance = dict(a["ifccad::blockInstance"]);
    if (instance.definition) {
      const def = model.nodes.get(string(instance.definition));
      if (!def || !def.attrs["ifccad::blockDefinition"] || budget < 0)
        return "";
      const tr = dict(instance.transform);
      const [x, y] = point(
        dict(def.attrs["ifccad::blockDefinition"]).basePoint,
      );
      let body = "";
      for (const path of children(def)) {
        if (--budget < 0) return "";
        const child = model.nodes.get(string(path));
        if (child) body += geometry(child, depth + 1);
      }
      return body
        ? `<g transform="${placement(tr.placement)} rotate(${(num(tr.rotation) * 180) / Math.PI}) scale(${point(tr.scale, 1, 1)}) translate(${-x} ${-y})">${body}</g>`
        : "";
    }
    const poly = dict(a["ifccad::geom::planarPolyline"]),
      line = dict(a["ifccad::geom::lineSegment"]);
    const circle = dict(a["ifccad::geom::circle"]),
      ellipse = dict(a["ifccad::geom::ellipse"]);
    const arc = dict(a["ifccad::geom::arc"]),
      label = dict(a["ifccad::text"]);
    const path = (v: unknown) => {
      const vertices = list(v);
      budget -= vertices.length;
      return vertices.length > 1 && budget >= 0
        ? "M" + vertices.map((v) => point(v)).join(" ")
        : "";
    };
    let body = "";
    if (poly.vertices)
      body = `<path d="${path(poly.vertices)}${poly.closed ? "Z" : ""}"/>`;
    else if (line.start && line.end)
      body = `<path d="M${point(line.start)}L${point(line.end)}"/>`;
    else if (circle.radius) body = `<circle r="${num(circle.radius)}"/>`;
    else if (ellipse.semiMajorRadius)
      body = `<ellipse rx="${num(ellipse.semiMajorRadius)}" ry="${num(ellipse.semiMinorRadius)}"/>`;
    else if (arc.radius) {
      const r = num(arc.radius),
        a = num(arc.startParameter),
        s = num(arc.sweepParameter);
      const xy = (t: number) => [r * Math.cos(t), r * Math.sin(t)];
      body = `<path d="M${xy(a)}A${r} ${r} 0 ${Math.abs(s) > Math.PI ? 1 : 0} ${s > 0 ? 1 : 0} ${xy(a + s)}"/>`;
    } else if (label.content) {
      const text = list(label.content)
        .map((t) => string(dict(t).text))
        .join("")
        .slice(0, 512);
      budget -= text.length;
      body = `<text transform="scale(1,-1)" font-size="${num(dict(label.layout).height, 200)}">${esc(text)}</text>`;
    } else if (a["ifccad::hatch"]) {
      const loops = list(dict(a["ifccad::hatch"]).loops);
      budget -= loops.length;
      if (budget < 0) return "";
      const d = loops
        .map((l) => path(dict(dict(l).boundary).vertices))
        .filter(Boolean)
        .map((p) => p + "Z")
        .join("");
      if (d) body = `<path fill="currentColor" fill-rule="evenodd" d="${d}"/>`;
    } else body = dimension(a["ifccad::dimension"]);
    return body
      ? `<g transform="${placement(a["ifccad::geom::placement"])}">${body}</g>`
      : "";
  }
  let svg = "",
    count = 0;
  const paths = children(layout);
  for (const path of paths) {
    const item = model.nodes.get(string(path));
    if (!item) continue;
    const body = geometry(item, 0);
    if (budget < 0) return;
    if (!body) continue;
    const layer = model.nodes.get(
      string(dict(item.attrs["ifccad::entity"]).layer),
    );
    const appearance = dict(dict(layer?.attrs["ifccad::layer"]).appearance);
    const rgb = list(dict(appearance.color).rgb);
    const color =
      rgb.length === 3
        ? "rgb(" + rgb.map((x) => num(x)).join(",") + ")"
        : "var(--ink)";
    svg += `<g data-path="${esc(item.path)}" style="color:${color}" stroke-width="${Math.max(0.9, num(appearance.lineWeight) * 4)}"><title>${esc(item.title)}</title>${body}</g>`;
    count++;
  }
  if (count)
    return { svg, unit, count, total: paths.length, layout: layout.path };
}
