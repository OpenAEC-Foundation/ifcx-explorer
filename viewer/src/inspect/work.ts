import { dict, record, string, type Model } from "./document";

const day = 86400000;
function localDay(value: unknown) {
  // Project dates are local calendar dates. Do not shift them by browser time zone.
  const date = string(value).split("T")[0];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return;
  const time = Date.parse(date + "T00:00:00Z");
  if (
    Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === date
  )
    return time;
}

function references(values: unknown) {
  return Array.isArray(values) ? values.filter(record) : [];
}

function amount(value: unknown) {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

export function workData(model: Model) {
  const tasks = [];
  const lines = [];
  for (const { attrs, path, title } of model.nodes.values()) {
    const activity = attrs["openaec::planning::activity"];
    const cost = attrs["openaec::cost::estimateItem"];
    if (!record(activity) && !record(cost)) continue;
    const refs = references(attrs["openaec::work::reference"]);
    const works = [...new Set(refs.map((r) => string(r.work)).filter(Boolean))];
    if (record(activity)) {
      const start = localDay(activity.start ?? activity.scheduleStart);
      const end = localDay(activity.endExclusive ?? activity.scheduleFinish);
      const exclusive = string(activity.endExclusive);
      // A time within the finish day still occupies that day.
      const last =
        end === undefined
          ? undefined
          : end -
            (exclusive &&
            (!exclusive.includes("T") ||
              /^\d{4}-\d{2}-\d{2}T00:00(:00)?$/.test(exclusive))
              ? day
              : 0);
      const elements = new Set<string>();
      for (const ref of refs) {
        const ids =
          ref.elements ??
          dict(model.nodes.get(string(ref.work))?.attrs["openaec::work"])
            .elements;
        if (Array.isArray(ids))
          for (const id of ids) if (typeof id === "string") elements.add(id);
      }
      tasks.push({
        path,
        works,
        elements,
        name: string(activity.name) || title,
        example: dict(attrs["openaec::provenance"]).status === "example",
        range:
          start !== undefined && last !== undefined && last >= start
            ? { start, last }
            : undefined,
      });
    }
    // A Calc item can also carry calc::price. Never add chapter/resource totals
    // or a second price for the same IFCX estimate item.
    if (!record(cost)) continue;
    const currency = string(cost.currency);
    const price = amount(cost.total);
    if (price === undefined || !currency) continue;
    const quantity = dict(
      model.nodes.get(string(cost.quantity))?.attrs["openaec::quantity"],
    );
    const calc = dict(attrs["openaec::calc::estimateLine"]);
    const work = works.length === 1 ? works[0] : "";
    const target = string(quantity.element);
    const elements = refs.length === 1 ? refs[0].elements : undefined;
    const element =
      target ||
      (Array.isArray(elements) && elements.length === 1
        ? string(elements[0])
        : "");
    lines.push({
      path,
      work,
      currency,
      element,
      example: cost.status === "example" || cost.status === "voorbeeld",
      name: title.replace(/^Voorbeeldpost · /, ""),
      rate: amount(cost.rate),
      value: amount(quantity.value) ?? amount(calc.quantity),
      unit: string(quantity.unit) || string(calc.unit),
      total: price,
    });
  }
  tasks.sort(
    (a, b) => (a.range?.start ?? Infinity) - (b.range?.start ?? Infinity),
  );
  type Line = (typeof lines)[number];
  const groups = new Map<
    string,
    {
      name: string;
      work: string;
      currency: string;
      lines: Line[];
      cents: number;
    }
  >();
  const totals = new Map<string, number>();
  for (const line of lines) {
    // One row per estimate, even when two tasks share the work.
    const key = JSON.stringify([line.currency, line.work]);
    const group = groups.get(key) ?? {
      name: model.nodes.get(line.work)?.title || line.work,
      work: line.work,
      currency: line.currency,
      lines: [],
      cents: 0,
    };
    const cents = Math.round(line.total * 100);
    group.lines.push(line);
    group.cents += cents;
    groups.set(key, group);
    totals.set(line.currency, (totals.get(line.currency) ?? 0) + cents);
  }
  const dated = tasks.flatMap((t) => (t.range ? [t.range] : []));
  const start = dated[0]?.start;
  const end = dated.reduce((max, r) => Math.max(max, r.last + day), start);
  return {
    tasks,
    start,
    end,
    groups: [...groups.values()].sort((a, b) => b.cents - a.cents),
    totals,
    count: lines.length,
    example: lines.some((l) => l.example),
  };
}

export type WorkData = ReturnType<typeof workData>;

/** Follow explicit links only. Never expand a shared view, layer or task
 * reached in reverse into all of its other objects. */
export function selectionLinks(model: Model, work: WorkData, path: string) {
  const task = work.tasks.find((t) => t.path === path);
  const node = model.nodes.get(path);
  const a = node?.attrs ?? {};
  const result = new Set<string>([path, ...(task?.elements ?? [])]);
  const add = (ids: unknown) => {
    if (Array.isArray(ids))
      for (const id of ids) if (typeof id === "string") result.add(id);
  };
  add(dict(a["openaec::projection::source"]).elements);
  for (const edge of node?.incoming ?? []) {
    if (edge.field === "openaec::foundation::pile.loadPoint")
      result.add(edge.from);
  }
  for (const edge of node?.outgoing ?? []) {
    if (edge.field.startsWith("ifccad::dimension.associations[")) {
      result.add(edge.to);
      add(
        dict(model.nodes.get(edge.to)?.attrs["openaec::projection::source"])
          .elements,
      );
    }
  }
  add(dict(a["openaec::work"]).elements);
  for (const ref of references(a["openaec::work::reference"]))
    add(ref.elements);
  const quantity = string(dict(a["openaec::cost::estimateItem"]).quantity);
  const element = string(
    dict(
      (quantity ? model.nodes.get(quantity)?.attrs : a)?.["openaec::quantity"],
    ).element,
  );
  if (element) result.add(element);
  // Keep the exact picked line or dimension. A wall can have many cuts
  // elsewhere on the plan that are not involved in this measurement.
  if (node?.kind !== "dimension" && !a["openaec::projection::source"]) {
    for (const id of [...result]) {
      for (const edge of model.nodes.get(id)?.incoming ?? []) {
        if (edge.field.startsWith("openaec::projection::source.elements["))
          result.add(edge.from);
      }
    }
  }
  if (node?.kind !== "dimension") {
    for (const id of [...result]) {
      const item = model.nodes.get(id);
      if (item?.kind !== "lineSegment") continue;
      for (const edge of item.incoming)
        if (edge.field.startsWith("ifccad::dimension.associations["))
          result.add(edge.from);
    }
  }
  return result;
}
