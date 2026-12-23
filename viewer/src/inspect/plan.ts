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
function dimension(item: Item, model: Model) {
  const dim = dict(item.attrs["ifccad::dimension"]);
  const d = dict(dim.definition);
  if (d.kind !== "linear") return "";
  // Resolve anchors in the composed drawing. For other selectors and local
  // coordinate frames use the saved definition until supported.
  function endpoint(role: string) {
    const anchors = list(dim.associations);
    const i = anchors.findIndex((v) => dict(v).role === role);
    const key = dict(dict(anchors[i]).selector).kind;
    if (key !== "start" && key !== "end") return d[role];
    const edge = item.outgoing.find(
      (e) => e.field === `ifccad::dimension.associations[${i}].source`,
    );
    const source = edge && model.nodes.get(edge.to);
    if (
      !source ||
      [source, item].some(
        (n) => n.attrs["usd::xformop"] || n.attrs["ifccad::geom::placement"],
      )
    )
      return d[role];
    return dict(source.attrs["ifccad::geom::lineSegment"])[key] ?? d[role];
  }
  const a = num(d.directionAngle),
    c = Math.cos(a),
    s = Math.sin(a);
  const local = (v: unknown) => {
    const [x, y] = point(v);
    return [x * c + y * s, y * c - x * s];
  };
  const [x, y] = local(endpoint("firstPoint")),
    [u, w] = local(endpoint("secondPoint")),
    [, b] = local(d.dimensionLinePoint);
  const text = dict(dict(dim.overrides).text);
  const height = num(text.height, 235);
  const tick = height * 0.28;
  const size = Math.round(Math.abs(u - x) * 1000) / 1000;
  return `<g transform="rotate(${(a * 180) / Math.PI})" class="dimension">
    ${list(dim.associations).length ? `<circle class="anchor-point" cx="${x}" cy="${y}" r="${tick}"/><circle class="anchor-point" cx="${u}" cy="${w}" r="${tick}"/>` : ""}
    <path d="M${x} ${y}V${b}H${u}V${w} M${x - tick} ${b - tick}l${2 * tick} ${2 * tick} M${u - tick} ${b - tick}l${2 * tick} ${2 * tick}"/>
    <text transform="translate(${(x + u) / 2} ${b + num(text.gap, 95)}) scale(1,-1)" text-anchor="middle" font-size="${height}">${size}</text></g>`;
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
    } else if (label.content || a["ifccad::text::content"]) {
      const text = list(a["ifccad::text::content"] ?? label.content)
        .map((t) => string(dict(t).text))
        .join("")
        .slice(0, 512);
      budget -= text.length;
      const height = num(
        a["ifccad::text::height"] ?? dict(label.layout).height,
        200,
      );
      body = `<text transform="scale(1,-1)" font-size="${height}">${esc(text)}</text>`;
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
    } else body = dimension(n, model);
    const matrix = list(dict(a["usd::xformop"]).transform);
    const frame =
      matrix.length === 4
        ? { xAxis: matrix[0], yAxis: matrix[1], origin: matrix[3] }
        : a["ifccad::geom::placement"];
    return body ? `<g transform="${placement(frame)}">${body}</g>` : "";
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
      string(
        item.attrs["ifccad::entity::layer"] ??
          dict(item.attrs["ifccad::entity"]).layer,
      ),
    );
    const appearance = dict(dict(layer?.attrs["ifccad::layer"]).appearance);
    const rgb = list(
      dict(layer?.attrs["ifccad::layer::color"] ?? appearance.color).rgb,
    );
    const color =
      rgb.length === 3
        ? "rgb(" + rgb.map((x) => num(x)).join(",") + ")"
        : item.kind === "dimension"
          ? "var(--oa-info)"
          : "var(--ink)";
    svg += `<g data-path="${esc(item.path)}" style="color:${color}" stroke-width="${Math.max(0.9, num(appearance.lineWeight) * 4)}"><title>${esc(item.title)}</title>${body}</g>`;
    count++;
  }
  if (count)
    return { svg, unit, count, total: paths.length, layout: layout.path };
}
