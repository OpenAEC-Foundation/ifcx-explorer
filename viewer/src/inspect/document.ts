// Read-only inspection of ordered IFCX documents, independent of the ZIP viewer.
import { inherit, type Group } from "./inheritance";
import { release, schemaUri, releaseNumber } from "./schema-source";
export { release, schemaUri };
export type Dict = Record<string, unknown>;
export const record = (v: unknown): v is Dict =>
  !!v && typeof v === "object" && !Array.isArray(v);
export const string = (v: unknown) => (typeof v === "string" ? v : "");
export const dict = (v: unknown): Dict => (record(v) ? v : {});
export const maxBytes = 32 * 1024 * 1024;

export const releaseUri = schemaUri(release);
export type Libraries = Record<string, Dict>;
export const cadUri = "urn:example:ifccad:0.15.0";

export type Layer = {
  name: string;
  doc: Document;
  enabled: boolean;
  bytes: number;
};
type Contribution = { layer: number; index: number; raw: Dict };
export type Origin = {
  entry: number;
  value: unknown;
  via?: string;
  specific?: boolean;
};
export type Row = {
  origins?: Origin[];
  key: string;
  type: string;
  value: unknown;
  unit: string;
  fields: Row[];
  notice?: number;
  issue?: "type" | "missing" | "unknown" | "target" | "unsupported" | "cycle";
  ref?: string;
};
export type Edge = {
  from: string;
  to: string;
  field: string;
  kind: "children" | "inherits" | "Reference";
};
export type Item = {
  path: string;
  occurrence?: string;
  title: string;
  kind: string;
  raw: Dict;
  indices: number[];
  attrs: Dict;
  rows: Row[];
  incoming: Edge[];
  outgoing: Edge[];
  issues: number;
};
export type Issue = {
  path: string;
  field: string;
  row: Row;
  reason: NonNullable<Row["issue"]>;
};
export function parseFile(text: string) {
  const d: unknown = JSON.parse(text.replace(/^\uFEFF/, ""));
  if (
    !record(d) ||
    !record(d.header) ||
    !Array.isArray(d.data) ||
    (d.schemas !== undefined && !record(d.schemas)) ||
    (d.imports !== undefined && !Array.isArray(d.imports))
  )
    throw Error("format");
  if (
    d.data.length > 100000 ||
    (Array.isArray(d.imports) && d.imports.length > 1000)
  )
    throw Error("limit");
  for (const entry of d.data) {
    if (
      !record(entry) ||
      !string(entry.path).trim() ||
      sections.some((k) => k in entry && !record(entry[k]))
    )
      throw Error("node");
  }
  const imports = ((d.imports ?? []) as unknown[]).map((i) => {
    if (!record(i) || !string(i.uri)) throw Error("format");
    return string(i.uri);
  });
  return {
    header: d.header,
    imports,
    schemas: dict(d.schemas),
    data: d.data as Dict[],
    raw: d,
  };
}
export type Document = ReturnType<typeof parseFile>;

function describe(path: string, attrs: Dict) {
  const kind =
    string(dict(attrs["bsi::ifc::class"]).code) ||
    Object.keys(attrs)
      .find(
        (k) =>
          ![
            "openaec::label",
            "ifccad::entity",
            "ifccad::geom::placement",
          ].includes(k),
      )
      ?.split("::")
      .pop() ||
    "Object";
  const name =
    string(dict(attrs["ifccad::layout"]).kind) === "Model"
      ? "Model"
      : Object.values(attrs)
          .map((v) => string(dict(v).name))
          .find(Boolean);
  const content = dict(attrs["ifccad::text"]).content;
  const text = Array.isArray(content)
    ? content.map((c) => string(dict(c).text)).join("")
    : "";
  const title =
    text ||
    string(attrs["openaec::label"]) ||
    string(attrs["example::name"]) ||
    string(attrs["bsi::ifc::prop::Name"]) ||
    string(attrs["bsi::ifc::prop::TypeName"]) ||
    string(dict(attrs["bsi::ifc::material"]).code) ||
    name ||
    path.split("/").pop() ||
    path;
  return { title, kind };
}

export function schemaKey(definition: unknown) {
  return JSON.stringify(definition, (_, v: unknown) =>
    record(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
const sections = ["attributes", "children", "inherits"] as const;

// Same ordering as ifcx-core compose: later keys replace whole values.
// Keep the original data entries intact, including overridden values and nulls.
export type Composer = (active: readonly Layer[]) => Map<string, Dict>;
function groupEntries(layers: readonly Layer[], compose?: Composer) {
  const resolved = compose?.(layers.filter((l) => l.enabled));
  const groups = new Map<string, Group>();
  const entries: Contribution[] = [];
  let keys = 0;
  for (const [layer, file] of layers.entries()) {
    if (!file.enabled) continue;
    for (const [index, entry] of file.doc.data.entries()) {
      const path = string(entry.path);
      const id = entries.length;
      if (id >= 100000) throw Error("limit");
      entries.push({ layer, index, raw: entry });
      let group = groups.get(path);
      if (!group) {
        group = { raw: { ...entry }, indices: [], origins: new Map() };
        groups.set(path, group);
      }
      group.indices.push(id);
      for (const section of sections) {
        if (!(section in entry)) continue;
        // Use a fresh null-prototype dictionary for arbitrary IFCX keys.
        if (group.indices.length === 1 || !group.raw[section])
          group.raw[section] = Object.create(null);
        const values = dict(group.raw[section]);
        for (const [key, value] of Object.entries(dict(entry[section]))) {
          if (++keys > 300000) throw Error("limit");
          // Rust maps are unordered. Keep source key order (especially for
          // multiple bases), but take each effective value from the core.
          if (resolved) {
            const fields = dict(resolved.get(path)?.[section]);
            if (!Object.hasOwn(fields, key)) throw Error("coreMismatch");
            values[key] = fields[key];
          } else values[key] = value;
          const field = section + "." + key;
          let history = group.origins.get(field);
          if (!history) {
            history = [];
            group.origins.set(field, history);
          }
          history.push({ entry: id, value });
        }
      }
    }
  }
  if (resolved && resolved.size !== groups.size) throw Error("coreMismatch");
  return { groups, entries };
}

const ifcCore = "https://ifcx.dev/@standards.buildingsmart.org/ifc/core/";
const imports = new Map([
  [cadUri, "ifccad::"],
  ["ifc", "bsi::ifc::"],
  [ifcCore + "ifc@v5a.ifcx", "bsi::ifc::"],
  [ifcCore + "prop@v5a.ifcx", "bsi::ifc::prop::"],
  ["usd", "usd::"],
  ["https://ifcx.dev/@openusd.org/usd@v1.ifcx", "usd::"],
]);

export function releaseVersion(uri: string) {
  const version = uri.split("/").at(-2)?.slice(1);
  return version && releaseNumber.test(version) && uri === schemaUri(version)
    ? version
    : undefined;
}

// Older files may specify a version only in the header. An explicit
// OpenAEC release import takes precedence, including when it is unavailable.
export function schemaImports(doc: Document) {
  const header = string(doc.header.openaecSchema);
  if (
    releaseNumber.test(header) &&
    !doc.imports.some(releaseVersion) &&
    doc.header.id !== schemaUri(header)
  )
    return [...doc.imports, schemaUri(header)];
  return doc.imports;
}
export function requiredVersion(uri: string) {
  return imports.has(uri) ? release : releaseVersion(uri);
}

export function inspect(doc: Document, library: Libraries) {
  return {
    ...composeLayers([{ name: "", doc, enabled: true, bytes: 0 }], library),
    doc,
  };
}

export function layerVersion(doc: Document) {
  const declared = doc.imports
    .map(releaseVersion)
    .filter((v): v is string => !!v);
  const header = string(doc.header.openaecSchema);
  const own = !doc.data.length && releaseVersion(string(doc.header.id));
  const versions = [
    ...new Set(
      declared.length
        ? declared
        : own
          ? [own]
          : releaseNumber.test(header)
            ? [header]
            : [],
    ),
  ];
  return {
    versions,
    source: declared.length
      ? "imports"
      : own
        ? "schema"
        : versions.length
          ? "header"
          : "",
    mismatch:
      versions.length > 1 ||
      !!(header && versions.length && header !== versions[0]),
  };
}

// Inspect one input without composing its data or changing the active stack.
// Only a matching, enabled schema document can supply a missing import.
export function collectSchemas(
  layers: readonly Layer[],
  libraries: Libraries,
  scope?: number,
) {
  const included = (i: number) =>
    scope === undefined ? layers[i].enabled : i === scope;
  const active = layers.filter((_, i) => included(i));
  const uris = new Set<string>();
  const supplied = new Map<string, number>();
  for (const [i, { doc, enabled }] of layers.entries()) {
    if (
      enabled &&
      !doc.data.length &&
      Object.keys(doc.schemas).length &&
      string(doc.header.id)
    )
      supplied.set(string(doc.header.id), i);
    if (!included(i)) continue;
    for (const uri of schemaImports(doc)) {
      // A repeated import in a stronger layer must keep its position.
      uris.delete(uri);
      uris.add(uri);
    }
  }
  const inlineLayers = new Map<string, number>();
  const schemas = new Map<string, unknown>();
  const unavailable: string[] = [],
    conflicts = new Set<string>();
  const versions = new Set<string>();
  const headers = new Set(
    active.map((l) => string(l.doc.header.openaecSchema)).filter(Boolean),
  );
  const schemaVersions = new Map<string, string>();
  const releaseDifferences = new Set<string>();
  const add = (key: string, value: unknown, fromRelease = false) => {
    if (schemas.has(key) && schemaKey(schemas.get(key)) !== schemaKey(value))
      (fromRelease && schemaVersions.has(key)
        ? releaseDifferences
        : conflicts
      ).add(key);
    schemas.set(key, value);
  };
  for (const uri of uris) {
    const version = releaseVersion(uri);
    if (version) versions.add(version);
    const requested = requiredVersion(uri);
    const library = requested && libraries[requested];
    if (!requested || !library || !Object.keys(library).length) {
      const provider = supplied.get(uri);
      if (provider === undefined) unavailable.push(uri);
      else if (scope !== undefined) {
        for (const [k, v] of Object.entries(layers[provider].doc.schemas)) {
          add(k, v);
          inlineLayers.set(k, provider);
          schemaVersions.delete(k);
        }
      }
      continue;
    }
    const prefix = imports.get(uri) ?? "";
    for (const [k, v] of Object.entries(library)) {
      if (prefix === "bsi::ifc::" && k.startsWith("bsi::ifc::prop::")) continue;
      if (!k.startsWith(prefix)) continue;
      add(k, v, true);
      inlineLayers.delete(k);
      schemaVersions.set(k, requested);
    }
  }
  for (const [i, layer] of layers.entries()) {
    if (!included(i)) continue;
    for (const [k, v] of Object.entries(layer.doc.schemas)) {
      add(k, v);
      schemaVersions.delete(k);
      inlineLayers.set(k, i);
    }
  }
  if (schemas.size > 20000) throw Error("limit");
  return {
    schemas,
    uris,
    inlineLayers,
    schemaVersions,
    conflicts,
    releaseDifferences,
    unavailable,
    version: [...(versions.size ? versions : headers)].join(", "),
    mismatch: new Set([...versions, ...headers]).size > 1,
  };
}

export function composeLayers(
  layers: readonly Layer[],
  libraries: Libraries,
  compose?: Composer,
) {
  const catalog = collectSchemas(layers, libraries);
  const { schemas, inlineLayers } = catalog;
  const nodes = new Map<string, Item>();
  const issues: Issue[] = [];
  const { groups, entries } = groupEntries(layers, compose);
  const { effective, aliases } = inherit(groups);
  for (const [path, { raw, indices, occurrence, origins }] of effective) {
    const attrs = dict(raw.attributes);
    const description = describe(path, attrs);
    // Keep an instance's own name when an inherited type supplies a name.
    if (raw.inherits || occurrence) {
      const own = Object.fromEntries(
        Object.entries(attrs).filter(
          ([key]) => !origins.get("attributes." + key)?.at(-1)?.via,
        ),
      );
      description.title = describe(occurrence ?? path, own).title;
    }
    nodes.set(path, {
      path,
      raw,
      indices,
      attrs,
      ...description,
      occurrence,
      rows: [],
      incoming: [],
      outgoing: [],
      issues: 0,
    });
  }
  const edges: Edge[] = [];
  let count = 0;
  for (const node of nodes.values()) {
    function problem(row: Row, field: string, reason: Issue["reason"]) {
      row.issue = reason;
      node.issues++;
      row.notice = issues.length;
      issues.push({ path: node.path, field, reason, row });
    }
    function visit(
      key: string,
      value: unknown,
      spec: Dict,
      field: string,
      depth: number,
      unit = "",
      kind: Edge["kind"] = "Reference",
    ): Row {
      if (++count > 300000 || depth > 64) throw Error("limit");
      const type = string(spec.dataType);
      const row: Row = {
        key,
        value,
        type,
        fields: [],
        unit: string(spec.unit) || unit,
      };
      if (value === undefined) {
        problem(row, field, "missing");
        return row;
      }
      if (!type && !depth && kind === "Reference")
        problem(row, field, "unknown");
      if (value === null && kind !== "Reference") return row;
      const restrictions = dict(spec.arrayRestrictions);
      const options = dict(spec.enumRestrictions).options;
      let valid = true;
      switch (type) {
        case "":
          break;
        case "Object":
          valid = record(value);
          break;
        case "String":
        case "DateTime":
        case "Blob":
          valid = typeof value === "string";
          break;
        case "Real":
          valid = Number.isFinite(value);
          break;
        case "Integer":
          valid = Number.isSafeInteger(value);
          break;
        case "Boolean":
          valid = typeof value === "boolean";
          break;
        case "Enum":
          valid = Array.isArray(options) && options.includes(value);
          break;
        case "Array":
          valid =
            Array.isArray(value) &&
            (typeof restrictions.min !== "number" ||
              value.length >= restrictions.min) &&
            (typeof restrictions.max !== "number" ||
              value.length <= restrictions.max);
          break;
        case "Reference": {
          if (typeof value !== "string" || !value.trim()) {
            valid = false;
            break;
          }
          const to = aliases.get(value) ?? value;
          const target = nodes.get(to);
          row.ref = to;
          const edge = { from: node.path, to, field, kind };
          node.outgoing.push(edge);
          edges.push(edge);
          if (target) target.incoming.push(edge);
          else problem(row, field, "target");
          break;
        }
        default:
          problem(row, field, "unsupported");
      }
      if (!valid) problem(row, field, "type");
      if (record(value)) {
        const defs = dict(dict(spec.objectRestrictions).values);
        for (const [k, v] of Object.entries(value)) {
          row.fields.push(
            visit(
              k,
              v,
              dict(defs[k]),
              field + "." + k,
              depth + 1,
              k === "value" ? string(value.unit) : "",
            ),
          );
        }
        for (const [k, v] of Object.entries(defs)) {
          if (!Object.hasOwn(value, k) && dict(v).optional !== true)
            row.fields.push(
              visit(k, undefined, dict(v), field + "." + k, depth + 1),
            );
        }
      } else if (Array.isArray(value)) {
        row.fields = value.map((v, i) =>
          visit(
            String(i),
            v,
            dict(restrictions.value),
            field + "[" + i + "]",
            depth + 1,
            row.unit,
          ),
        );
      }
      return row;
    }
    const group = effective.get(node.path)!;
    const origins = group.origins;
    for (const [k, v] of Object.entries(node.attrs)) {
      const schema = dict(schemas.get(k));
      const row = visit(
        k,
        v,
        dict(schema.value ?? schema),
        k,
        0,
        string(schema.unit),
      );
      row.origins = origins.get("attributes." + k);
      node.rows.push(row);
    }
    for (const kind of ["children", "inherits"] as const) {
      for (const [k, v] of Object.entries(dict(node.raw[kind]))) {
        const row = visit(
          kind + "." + k,
          v,
          { dataType: "Reference" },
          kind + "." + k,
          0,
          "",
          kind,
        );
        if (
          group.cycle &&
          kind === "inherits" &&
          row.ref &&
          effective.get(row.ref)?.cycle
        )
          problem(row, kind + "." + k, "cycle");
        row.origins = origins.get(kind + "." + k);
        node.rows.push(row);
      }
    }
  }
  // Many IFC5 examples use UUIDs as paths and put readable names on the parent.
  for (const node of nodes.values()) {
    if (node.title !== node.path) continue;
    const link = node.incoming.find((e) => e.kind === "children");
    if (link) node.title = link.field.slice("children.".length);
    else if (node.kind !== "Object") node.title = node.kind;
  }
  const sources = new Map(
    [...schemas.keys()].map(
      (k) => [k, inlineLayers.has(k) ? "inline" : "release"] as const,
    ),
  );
  return {
    layers,
    entries,
    ...catalog,
    nodes,
    sources,
    issues,
    edges,
  };
}
export type Model = ReturnType<typeof composeLayers>;
