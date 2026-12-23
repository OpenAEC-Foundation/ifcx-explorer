import { geometry } from "./geometry";
import { sectionAt } from "./sections";
// The serializable, read-only view of one composed selection of layers.
// No DOM, file access or application-specific attribute names.
import {
  dict,
  layerVersion,
  record,
  string,
  type Model,
  type Item,
  type Origin,
} from "./document";

const pageSize = 100;
const parameters = {
  "geometry.scene": [],
  "document.inspect": [],
  "object.list": ["search", "page", "focus"],
  "object.inspect": ["path"],
  "attribute.history": ["path", "key"],
  "table.list": [],
  "table.read": ["key", "page", "focus"],
} as const;

type Command = keyof typeof parameters;
type Page = { page?: number; focus?: string };
type Args = {
  "geometry.scene": Record<string, never>;
  "document.inspect": Record<string, never>;
  "object.list": Page & { search?: string };
  "object.inspect": { path: string };
  "attribute.history": { path: string; key: string };
  "table.list": Record<string, never>;
  "table.read": Page & { key: string };
};

function summary(node: Item) {
  const { path, title, kind, issues } = node;
  return { path, title, kind, issues };
}

function pageOf(items: Item[], { page = 0, focus }: Page) {
  const index =
    focus === undefined ? -1 : items.findIndex((n) => n.path === focus);
  const pages = Math.ceil(items.length / pageSize);
  const current =
    index >= 0
      ? Math.floor(index / pageSize)
      : Math.max(0, Math.min(page, pages - 1));
  return {
    total: items.length,
    page: current,
    pages,
    items: items.slice(current * pageSize, (current + 1) * pageSize),
  };
}

function cell(v: unknown) {
  if (v === undefined) return { kind: "missing" } as const;
  if (Array.isArray(v)) return { kind: "array", count: v.length } as const;
  if (record(v))
    return { kind: "object", count: Object.keys(v).length } as const;
  return { kind: "value", value: v } as const;
}

export function createInspector(model: Model) {
  const objects = [...model.nodes.values()];
  function get(path: string) {
    const node = model.nodes.get(path);
    if (!node) throw Error("Unknown object path");
    return node;
  }
  function source(o: Origin) {
    const { layer, index, raw } = model.entries[o.entry];
    const section = sectionAt(model.layers[layer], index);
    return {
      layer,
      index,
      ...(section && {
        section: { index: section.index, node: index - section.start },
      }),
      path: string(raw.path),
      via: o.via ?? null,
      specific: !!o.specific,
    };
  }

  // Build this index only when a table is requested. Preserve model order.
  const groups = new Map<string, Item[]>();
  let indexed = false;
  function tables() {
    if (!indexed) {
      for (const node of objects)
        for (const key of Object.keys(node.attrs)) {
          let group = groups.get(key);
          if (!group) groups.set(key, (group = []));
          group.push(node);
        }
      indexed = true;
    }
    return groups;
  }
  const commands = {
    "geometry.scene": () => geometry(model),
    "document.inspect": () => ({
      layers: model.layers.map((l, layer) => ({
        layer,
        name: l.name,
        enabled: l.enabled,
        versions: layerVersion(l.doc).versions,
        entries: l.doc.data.length,
        ...(l.packageSource && {
          packageSource: structuredClone(l.packageSource),
        }),
      })),
      objects: objects.length,
      contributions: model.entries.length,
      definitions: model.schemas.size,
    }),
    "object.list": ({ search = "", ...params }: Args["object.list"]) => {
      const q = search.toLowerCase();
      const matches = q
        ? objects.filter((n) =>
            [n.path, n.title, n.kind, ...Object.keys(n.attrs)]
              .join(" ")
              .toLowerCase()
              .includes(q),
          )
        : objects;
      const { items, ...info } = pageOf(matches, params);
      return { ...info, items: items.map(summary) };
    },
    "object.inspect": ({ path }: Args["object.inspect"]) => {
      const node = get(path);
      return {
        ...summary(node),
        attributes: structuredClone(node.attrs),
        incoming: structuredClone(node.incoming),
        outgoing: structuredClone(node.outgoing),
      };
    },
    "attribute.history": ({ path, key }: Args["attribute.history"]) => {
      const node = get(path);
      if (!Object.hasOwn(node.attrs, key)) throw Error("Unknown attribute");
      const history = node.rows.find((r) => r.key === key)?.origins ?? [];
      return history.map((o, i) => ({
        ...source(o),
        current: i === history.length - 1,
        value: structuredClone(o.value),
      }));
    },
    "table.list": () =>
      [...tables()]
        .map(([key, items]) => ({ key, count: items.length }))
        .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key)),
    "table.read": ({ key, ...params }: Args["table.read"]) => {
      const group = tables().get(key);
      if (!group) throw Error("Unknown table key");
      const definition = dict(model.schemas.get(key));
      const spec = dict(definition.value ?? definition);
      const fields = dict(dict(spec.objectRestrictions).values);
      // Include extension fields. A null column key denotes the entire value,
      // so even an object member literally called "value" stays unambiguous.
      const names = new Set<string>();
      let scalar = false;
      for (const node of group) {
        const val = node.attrs[key];
        if (!record(val)) scalar = true;
        else for (const name of Object.keys(val)) names.add(name);
      }
      const ordered = Object.keys(fields)
        .filter((name) => names.delete(name))
        .concat([...names]);
      const all: (string | null)[] =
        scalar || !ordered.length ? [null, ...ordered] : ordered;
      const columns = all.slice(0, 64).map((name) => {
        const field =
          name === null
            ? spec
            : dict(Object.hasOwn(fields, name) ? fields[name] : undefined);
        return {
          name,
          type: string(field.dataType),
          unit: string(field.unit) || string(field.quantityKind),
        };
      });
      const { items, ...info } = pageOf(group, params);
      return {
        ...info,
        key,
        columns,
        omitted: all.length - columns.length,
        rows: items.map((n) => {
          const value = n.attrs[key];
          const origin = n.rows.find((r) => r.key === key)?.origins?.at(-1);
          return {
            path: n.path,
            title: n.title,
            source: origin ? source(origin) : null,
            cells: columns.map(({ name }) =>
              cell(
                name === null
                  ? value
                  : record(value) && Object.hasOwn(value, name)
                    ? value[name]
                    : undefined,
              ),
            ),
          };
        }),
      };
    },
  };

  type Results = { [K in Command]: ReturnType<(typeof commands)[K]> };
  const registry: { [K in Command]: (args: Args[K]) => Results[K] } = commands;
  function execute<C extends Command>(id: C, params: Args[C]): Results[C] {
    if (!Object.hasOwn(parameters, id))
      throw Error("Unknown inspector command");
    const allowed: readonly string[] = parameters[id];
    if (
      !record(params) ||
      Object.keys(params).some((k) => !allowed.includes(k))
    )
      throw Error(
        `Invalid parameters for ${id}. Allowed: ${allowed.join(", ") || "none"}`,
      );
    for (const k of allowed) {
      const v: unknown = params[k as keyof typeof params];
      if (v === undefined && k !== "key" && k !== "path") continue;
      if (
        k === "page"
          ? typeof v !== "number" || !Number.isSafeInteger(v) || v < 0
          : typeof v !== "string"
      )
        throw Error(`Invalid parameter ${k} for ${id}`);
    }
    return registry[id](params);
  }
  return { execute };
}
export type Inspector = ReturnType<typeof createInspector>;
