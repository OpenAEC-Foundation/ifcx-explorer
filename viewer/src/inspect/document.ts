import { Source, compose, readModel } from "./reader";
import type { PackageSource } from "./sections";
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
  indexedExample?: boolean;
  packageSource?: PackageSource;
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
  cadType?: string;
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
export function parseFile(text: string, packaged = false) {
  // Preserve the original JSON for inspection and source key order. Only
  // ifcx-core parses IFCX and supplies composed fields.
  const parsed = packaged ? undefined : new Source(text);
  const raw = JSON.parse(text.replace(/^\uFEFF/, "")) as Dict;
  const source = parsed ?? readModel(raw);
  return {
    source,
    packaged,
    header: dict(raw.header),
    imports: ((raw.imports ?? []) as { uri: string }[]).map((i) => i.uri),
    schemas: dict(raw.schemas),
    data: raw.data as Dict[],
    raw,
  };
}
export type Document = ReturnType<typeof parseFile>;

// A layer reference or draw order can precede the actual geometry or layout.
// Both the old object fields and the split IFCCAD attributes occur in files.
function cadKind(attrs: Dict) {
  const keys = Object.keys(attrs).filter((k) => k.startsWith("ifccad::"));
  if (!keys.length) return;
  const geometry = keys.find(
    (k) => k.startsWith("ifccad::geom::") && k !== "ifccad::geom::placement",
  );
  if (geometry) return geometry.slice("ifccad::geom::".length);
  const kinds = keys.map((k) => k.split("::")[1]);
  return (
    [
      "drawing",
      "layout",
      "blockDefinition",
      "blockInstance",
      "layer",
      "text",
      "mText",
      "dimension",
      "hatch",
      "viewport",
    ].find((k) => kinds.includes(k)) ??
    kinds.find(
      (k) =>
        ![
          "drawOrder",
          "attributeOrder",
          "entity",
          "geom",
          "transform",
          "annotation",
        ].includes(k),
    ) ??
    "entity"
  );
}

function cadType(kind: string) {
  if (kind === "lineSegment") return "Line";
  if (kind === "planarPolyline") return "Polyline";
  if (kind === "spatialPolyline") return "3D Polyline";
  if (kind === "mText") return "MText";
  return (
    kind.charAt(0).toUpperCase() +
    kind.slice(1).replace(/([a-z])([A-Z])/g, "$1 $2")
  );
}

function describe(attrs: Dict) {
  const cad = cadKind(attrs);
  const kind =
    string(dict(attrs["bsi::ifc::class"]).code) ||
    cad ||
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
  const content =
    attrs["ifccad::text::content"] ?? dict(attrs["ifccad::text"]).content;
  const paragraphs =
    attrs["ifccad::mText::content"] ?? dict(attrs["ifccad::mText"]).content;
  const runs = Array.isArray(paragraphs)
    ? paragraphs.flatMap((p) => dict(p).inlines)
    : content;
  const text = Array.isArray(runs)
    ? runs
        .map((c) => string(dict(c).text))
        .join("")
        .trim()
    : "";
  const title =
    string(attrs["openaec::label"]) ||
    string(attrs["ifccad::layer::name"]).trim() ||
    text ||
    string(attrs["example::name"]) ||
    string(attrs["bsi::ifc::prop::Name"]) ||
    string(attrs["bsi::ifc::prop::TypeName"]) ||
    string(dict(attrs["bsi::ifc::material"]).code) ||
    name ||
    "";
  return { title, kind, cadType: cad ? cadType(cad) : undefined };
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

function groupEntries(layers: readonly Layer[]) {
  const resolved = compose(layers);
  const groups = new Map<string, Group>();
  const entries: Contribution[] = [];
  let keys = 0;
  for (const [layer, file] of layers.entries()) {
    if (!file.enabled) continue;
    for (const [index, entry] of file.doc.data.entries()) {
      const path = string(entry.path);
      if (!resolved.has(path)) throw Error("coreMismatch");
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
          const fields = dict(resolved.get(path)?.[section]);
          if (!Object.hasOwn(fields, key)) throw Error("coreMismatch");
          values[key] = fields[key];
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
  if (resolved.size !== groups.size) throw Error("coreMismatch");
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

export function composeLayers(layers: readonly Layer[], libraries: Libraries) {
  const catalog = collectSchemas(layers, libraries);
  const { schemas, inlineLayers } = catalog;
  const nodes = new Map<string, Item>();
  const issues: Issue[] = [];
  const { groups, entries } = groupEntries(layers);
  const packedMeshes = new WeakSet<object>();
  for (const layer of layers) {
    if (!layer.enabled || !layer.doc.packaged) continue;
    for (const entry of layer.doc.data) {
      const mesh = dict(entry.attributes)["usd::usdgeom::mesh"];
      if (record(mesh)) packedMeshes.add(mesh);
    }
  }
  const { effective, aliases } = inherit(groups);
  for (const [path, { raw, indices, occurrence, origins }] of effective) {
    const attrs = dict(raw.attributes);
    const description = describe(attrs);
    // Keep an instance's own name when an inherited type supplies a name.
    if (raw.inherits || occurrence) {
      const own = Object.fromEntries(
        Object.entries(attrs).filter(
          ([key]) => !origins.get("attributes." + key)?.at(-1)?.via,
        ),
      );
      description.title = describe(own).title;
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
  // Combined packages can include drawings, quantities and prices.
  const maxRows = layers.every(
    (l) => !l.enabled || l.indexedExample || l.packageSource,
  )
    ? 400_000
    : 300_000;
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
      if (++count > maxRows || depth > 64) throw Error("limit");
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
      // The weekly IFCCAD schema still encodes dimension anchors as strings.
      // Keep that declared type in Properties, and follow only the source path.
      const anchor =
        type === "String" &&
        /^ifccad::dimension\.associations\[\d+\]\.source$/.test(field);
      switch (anchor ? "Reference" : type) {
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
      // Do not create millions of UI rows for a vertex buffer.
      if (
        depth === 0 &&
        key === "usd::usdgeom::mesh" &&
        record(value) &&
        packedMeshes.has(value)
      )
        return row;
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
  // Number unnamed CAD objects once per composition, never per graph page.
  // UUID child slots and numeric draw positions are not object names.
  const counters = new Map<string, number>();
  for (const node of nodes.values()) {
    if (node.title) continue;
    const path = node.occurrence ?? node.path;
    const child = node.incoming
      .find((e) => e.kind === "children")
      ?.field.slice("children.".length);
    if (node.cadType) {
      if (
        child &&
        !/^(?:\d+|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12})$/i.test(child)
      ) {
        node.title = child;
      } else {
        const n = (counters.get(node.cadType) ?? 0) + 1;
        counters.set(node.cadType, n);
        node.title = node.cadType + " " + n;
      }
    } else {
      node.title = path.split("/").pop() || path;
      if (node.title !== node.path) continue;
      if (child) node.title = child;
      else if (node.kind !== "Object") node.title = node.kind;
    }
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
