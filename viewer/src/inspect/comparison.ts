import type { Item, Model, Origin, Row } from "./document";
import { esc, icon } from "./icons";
import { getLanguage } from "../i18n/language";

const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
const parents = (n: Item) => n.outgoing.filter((e) => e.kind === "inherits");
const instances = (n: Item) => n.incoming.filter((e) => e.kind === "inherits");
export function family(model: Model, n: Item) {
  const bases = parents(n)
    .map((e) => model.nodes.get(e.to))
    .filter((v): v is Item => !!v);
  const base =
    bases.find((b) => isType(model, b.path)) ??
    bases[0] ??
    (instances(n).length ? n : undefined);
  if (!base) return;
  const members = [...new Set(instances(base).map((e) => e.from))].filter(
    (id) => id !== base.path,
  );
  if (!members.length) return;
  return { base, members };
}

function isType(model: Model, id: string) {
  const base = model.nodes.get(id);
  return (
    !!base &&
    (!!base.attrs["bsi::ifc::prop::TypeName"] ||
      instances(base).some((e) => e.field.toLowerCase().endsWith("type")))
  );
}
export function role(model: Model, node: Item, origin: Origin) {
  if (origin.via) {
    const base = model.nodes.get(origin.via);
    const label = isType(model, origin.via) ? "Type" : t("Geërfd", "Inherited");
    return `<span class="role inherited">${label} · ${esc(base?.title ?? origin.via)}</span>`;
  }
  if (origin.specific || parents(node).length)
    return `<span class="role direct">${t("Instantie", "Instance")}</span>`;
  if (instances(node).length)
    return `<span class="role base">${isType(model, node.path) ? "Type" : t("Definitie", "Definition")}</span>`;
  return "";
}

function short(value: unknown) {
  if (value === undefined) return "—";
  if (value === null) return "null";
  if (Array.isArray(value)) return `[${value.length}]`;
  if (typeof value === "object") {
    const obj = value as Record<string, unknown>;
    for (const key of ["code", "name", "value"])
      if (["boolean", "string", "number"].includes(typeof obj[key]))
        return String(obj[key]);
    return `{ ${Object.keys(obj).slice(0, 3).join(", ")} }`;
  }
  return String(value);
}

export function comparison(
  model: Model,
  active: Item,
  group: NonNullable<ReturnType<typeof family>>,
) {
  const { base, members } = group;
  const typed = isType(model, base.path);
  const show = members.slice(0, 12);
  if (active !== base && !show.includes(active.path))
    show[show.length - 1] = active.path;
  const nodes = [base, ...show.map((id) => model.nodes.get(id)!)];
  const keys = new Map<string, number>();
  const columns = nodes.map((n) => {
    const values = new Map<string, { row: Row; i: number }>();
    n.rows.forEach((row, i) => {
      if (!Object.hasOwn(n.attrs, row.key)) return;
      values.set(row.key, { row, i });
      const history = row.origins!;
      const rank = history.some((o) => o.specific)
        ? 4
        : history.some((o) => o.via) && !history.at(-1)?.via
          ? 2
          : 1;
      const scalar = typeof row.value !== "object";
      keys.set(
        row.key,
        Math.max(keys.get(row.key) ?? 0, rank + (scalar ? 2 : 0)),
      );
    });
    return values;
  });
  const ordered = [...keys.keys()].sort((a, b) => keys.get(b)! - keys.get(a)!);
  const heading = nodes
    .map(
      (n, i) =>
        `<th scope="col" class="${active === n ? "current" : ""}"><button title="${esc(n.occurrence ?? n.path)}" data-path="${esc(n.path)}"><small>${i ? t("Instantie", "Instance") : typed ? "Type" : t("Definitie", "Definition")}</small>${esc(n.title)}${n.occurrence && nodes.some((other) => other !== n && other.title === n.title) ? `<small>${esc(n.occurrence.split("/").slice(1, -1).slice(-2).join(" / ") || n.occurrence)}</small>` : ""}</button></th>`,
    )
    .join("");
  const rows = ordered
    .map(
      (k) =>
        `<tr><th scope="row" title="${esc(k)}">${esc(k.split("::").pop())}</th>${columns
          .map((col, i) => {
            const cell = col.get(k);
            if (!cell) return "<td>—</td>";
            const { row, i: position } = cell;
            const winner = row.origins!.at(-1)!;
            const inherited = !!winner.via;
            const source = inherited
              ? isType(model, winner.via!)
                ? t("Van type", "From type")
                : t("Geërfd", "Inherited")
              : t("Eigen", "Own");
            return `<td class="${active === nodes[i] ? "current" : ""}"><button data-owner="${esc(nodes[i].path)}" data-row="${position}" title="${esc(k)}"><strong>${esc(short(row.value))}${row.unit ? " " + esc(row.unit) : ""}</strong>${i ? `<span class="role ${inherited ? "inherited" : "direct"}">${source}</span>` : ""}</button></td>`;
          })
          .join("")}</tr>`,
    )
    .join("");
  return `<div class="compare"><div class="compare-title">${icon("layer", 20)}<h2>${esc(base.title)}</h2><small>${members.length} ${members.length === 1 ? t("instantie", "instance") : t("instanties", "instances")}</small></div>
    <p>${t("Kies een kolom om het object te bekijken. Klik op een waarde voor de bron.", "Select a column heading to inspect an object. Click a value for its source.")}</p>
    <div class="table-wrap"><table style="--columns:${nodes.length + 1}"><thead><tr><th scope="col">${t("Eigenschap", "Property")}</th>${heading}</tr></thead><tbody>${rows}</tbody></table></div>
    ${show.length < members.length ? `<p>${t("Getoond", "Shown")} · ${show.length} / ${members.length}</p>` : ""}</div>`;
}
