// Read-only inspection of a single JSON contribution. No package composition.
type Dict = Record<string, unknown>;
export const record = (v: unknown): v is Dict =>
  !!v && typeof v === "object" && !Array.isArray(v);
export const string = (v: unknown) => (typeof v === "string" ? v : "");
export const dict = (v: unknown): Dict => (record(v) ? v : {});
export const maxBytes = 32 * 1024 * 1024;
export const release = "2026.52.0";
export const releaseUri = `https://github.com/OpenAEC-Foundation/ifcx-schema/releases/download/v${release}/openaec.ifcx`;
export const cadUri = "urn:example:ifccad:0.15.0";

export type Row = {
  key: string;
  type: string;
  value: unknown;
  unit: string;
  fields: Row[];
  notice?: number;
  issue?: "type" | "missing" | "unknown" | "target" | "unsupported";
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
  title: string;
  kind: string;
  raw: Dict;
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
  const imports = ((d.imports ?? []) as unknown[]).map((i) => {
    if (!record(i) || !string(i.uri)) throw Error("format");
    return string(i.uri);
  });
  return {
    header: d.header,
    imports,
    schemas: dict(d.schemas),
    data: d.data as unknown[],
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
    string(attrs["bsi::ifc::prop::Name"]) ||
    name ||
    path.split("/").pop() ||
    path;
  return { title, kind };
}

function schemaKey(definition: unknown) {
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
export function inspect(doc: Document, library: Dict) {
  const schemas = new Map<string, unknown>();
  const unavailable: string[] = [],
    conflicts = new Set<string>();
  const versions = new Set<string>();
  const headerVersion = string(doc.header.openaecSchema);
  const local = Object.entries(library);
  const add = (key: string, value: unknown) => {
    if (schemas.has(key) && schemaKey(schemas.get(key)) !== schemaKey(value))
      conflicts.add(key);
    schemas.set(key, value);
  };
  for (const uri of new Set(doc.imports)) {
    const version = uri.match(
      /^https:\/\/github\.com\/OpenAEC-Foundation\/ifcx-schema\/releases\/download\/v([0-9]+\.[0-9]+\.[0-9]+)\/openaec\.ifcx$/,
    )?.[1];
    if (version) versions.add(version);
    const prefix =
      uri === cadUri
        ? "ifccad::"
        : uri === "ifc"
          ? "bsi::ifc::"
          : uri === "usd"
            ? "usd::"
            : "";
    if ((!prefix && uri !== releaseUri) || !local.length) {
      unavailable.push(uri);
      continue;
    }
    for (const [k, v] of local) {
      // The four prop definitions in this release are additions to ifc-core-v5a.
      if (uri === "ifc" && k.startsWith("bsi::ifc::prop::")) continue;
      if (k.startsWith(prefix)) add(k, v);
    }
  }
  for (const [k, v] of Object.entries(doc.schemas)) add(k, v);
  const nodes = new Map<string, Item>();
  if (schemas.size > 20000) throw Error("limit");
  const issues: Issue[] = [];
  for (const raw of doc.data) {
    if (
      !record(raw) ||
      !string(raw.path).trim() ||
      ["attributes", "children", "inherits"].some(
        (k) => k in raw && !record(raw[k]),
      )
    )
      throw Error("node");
    const path = string(raw.path),
      attrs = dict(raw.attributes);
    if (nodes.has(path)) throw Error("duplicate");
    nodes.set(path, {
      path,
      raw,
      attrs,
      ...describe(path, attrs),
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
          const target = nodes.get(value);
          row.ref = value;
          const edge = { from: node.path, to: value, field, kind };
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
    for (const [k, v] of Object.entries(node.attrs)) {
      const schema = dict(schemas.get(k));
      node.rows.push(
        visit(k, v, dict(schema.value ?? schema), k, 0, string(schema.unit)),
      );
    }
    for (const kind of ["children", "inherits"] as const) {
      for (const [k, v] of Object.entries(dict(node.raw[kind])))
        node.rows.push(
          visit(
            kind + "." + k,
            v,
            { dataType: "Reference" },
            kind + "." + k,
            0,
            "",
            kind,
          ),
        );
    }
  }
  const version = [...versions].join(", ") || headerVersion;
  const sources = new Map(
    [...schemas.keys()].map(
      (k) => [k, Object.hasOwn(doc.schemas, k) ? "inline" : "release"] as const,
    ),
  );
  return {
    doc,
    nodes,
    schemas,
    sources,
    issues,
    edges,
    unavailable,
    conflicts,
    version,
    mismatch:
      versions.size > 1 || !!(headerVersion && version !== headerVersion),
  };
}
export type Model = ReturnType<typeof inspect>;
