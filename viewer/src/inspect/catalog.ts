import {
  collectSchemas,
  dict,
  schemaKey,
  schemaUri,
  string,
  type Libraries,
  type Model,
} from "./document";
import { fileLabel, versionLabel } from "./layers";
import { icon, esc } from "./icons";
import { getLanguage } from "../i18n/language";
import { bundledVersions } from "./releases";

const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
type Catalog = Pick<
  ReturnType<typeof collectSchemas>,
  "schemas" | "inlineLayers" | "schemaVersions" | "unavailable"
>;
export function schemaLink(version: string) {
  return `<a href="${schemaUri(version)}" target="_blank" rel="noopener noreferrer">OpenAEC v${version}</a>`;
}

function source(model: Model, view: Catalog, key: string) {
  const local = view.inlineLayers.get(key);
  if (local !== undefined) return fileLabel(model, local);
  const v = view.schemaVersions.get(key);
  return v
    ? schemaLink(v) +
        " · " +
        (bundledVersions.includes(v) ? t("Meegeleverd", "Bundled") : "GitHub")
    : "—";
}

// Compare complete definitions, including restrictions that don't appear in the summary.
export function compareDefinitions(
  a: Map<string, unknown>,
  b: Map<string, unknown>,
) {
  const changes = new Map<string, "left" | "right" | "changed">();
  for (const [key, value] of a) {
    if (!b.has(key)) changes.set(key, "left");
    else if (schemaKey(value) !== schemaKey(b.get(key)))
      changes.set(key, "changed");
  }
  for (const key of b.keys()) if (!a.has(key)) changes.set(key, "right");
  return changes;
}

function describeField(value: unknown, depth = 0): string {
  if (value === undefined) return "—";
  const spec = dict(value);
  let name = string(spec.dataType) || "?";
  const options = dict(spec.enumRestrictions).options;
  if (Array.isArray(options)) name += " · " + options.map(string).join(", ");
  if (name === "Array" && depth < 8)
    name +=
      " ‹" + describeField(dict(spec.arrayRestrictions).value, depth + 1) + "›";
  return [
    name,
    string(spec.quantityKind),
    string(spec.unit),
    spec.optional === true ? t("optioneel", "optional") : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function fields(definition: unknown) {
  const spec = dict(dict(definition).value ?? definition);
  const item =
    spec.dataType === "Array" ? dict(dict(spec.arrayRestrictions).value) : spec;
  return new Map(Object.entries(dict(dict(item.objectRestrictions).values)));
}

function detail(model: Model, key: string, a: Catalog, b?: Catalog) {
  const left = a.schemas.get(key),
    right = b?.schemas.get(key);
  const x = fields(left),
    y = fields(right);
  const row = (label: string, v: unknown, w: unknown, changed: boolean) => {
    return `<tr class="${changed ? "changed" : ""}"><th scope="row">${esc(label)}</th><td>${esc(describeField(v))}</td>${b ? `<td>${esc(describeField(w))}</td>` : ""}</tr>`;
  };
  const spec = (v: unknown) =>
    v === undefined ? undefined : (dict(v).value ?? v);
  const raw = (v: unknown, title: string) =>
    v === undefined
      ? ""
      : `<details><summary>${title}</summary><pre>${esc(JSON.stringify(v, null, 2))}</pre></details>`;
  const different = b && schemaKey(left) !== schemaKey(right);
  const changedRows: string[] = [],
    unchangedRows: string[] = [];
  for (const name of new Set([...x.keys(), ...y.keys()])) {
    const v = x.get(name),
      w = y.get(name);
    const changed = !!b && schemaKey(v) !== schemaKey(w);
    (changed ? changedRows : unchangedRows).push(row(name, v, w, changed));
  }
  const summary = row(
    t("Waarde", "Value"),
    spec(left),
    spec(right),
    !!b && describeField(spec(left)) !== describeField(spec(right)),
  );
  return `<strong>${esc(key)}</strong>
    <p>${b ? "A · " : ""}${source(model, a, key)}${b ? "<br>B · " + source(model, b, key) : ""}</p>
    ${b ? `<div class="schema-status">${different ? t("Definities verschillen", "Definitions differ") : t("Gelijke definitie", "Identical definition")}</div>` : ""}
    <table><thead><tr><th>${t("Veld", "Field")}</th><th>${b ? "A" : "Type"}</th>${b ? "<th>B</th>" : ""}</tr></thead>
    <tbody>${summary}${changedRows.join("")}${unchangedRows.join("")}</tbody></table>
    ${raw(left, b ? "JSON · A" : "JSON")}${b ? raw(right, "JSON · B") : ""}`;
}

export function catalog(
  container: HTMLElement,
  model: Model,
  libraries: Libraries,
  key: string,
  scope?: number,
  compare?: number | string,
) {
  const by = <T extends HTMLElement = HTMLElement>(id: string) =>
    container.querySelector<T>("#" + id)!;
  const layers = model.layers
    .map(
      (l, i) =>
        `<option value="${i}">${fileLabel(model, i)} · ${esc(versionLabel(l))}${l.enabled ? "" : " · " + t("uit", "off")}</option>`,
    )
    .join("");
  const options =
    `<option value="all">${t("Actieve lagen samen", "Enabled layers combined")}</option>` +
    layers;
  const versions = Object.keys(libraries)
    .map((v) => `<option value="${v}">OpenAEC v${esc(v)}</option>`)
    .join("");
  container.innerHTML = `<div class="schema-pickers">
    <label>${t("A · Schema van", "A · Schema of")}<select id="schema-layer">${options}</select></label>
    <label>${t("B · Vergelijk met", "B · Compare with")}<select id="compare-layer"><option value="">${t("Geen vergelijking", "No comparison")}</option>${options}${versions}</select></label></div>
    <div class="schema-tools"><label class="search">${icon("search")}<input type="search" id="find-schema" placeholder="${t("Zoek attribuut", "Find attribute")}"></label>
    <select id="schema-filter" aria-label="${t("Filter definities", "Filter definitions")}"><option value="all">${t("Alle definities", "All definitions")}</option><option value="used">${t("Gebruikt in A", "Used in A")}</option><option value="local">${t("Lokaal in A", "Local to A")}</option><option value="different">${t("Verschillen", "Differences")}</option></select>
    <output id="schema-count"></output></div><div id="schema-note"></div>
    <div class="catalog"><div id="keys"></div><div id="definition"></div></div>`;
  const input = by<HTMLInputElement>("find-schema"),
    first = by<HTMLSelectElement>("schema-layer"),
    second = by<HTMLSelectElement>("compare-layer"),
    filter = by<HTMLSelectElement>("schema-filter");
  if (scope !== undefined) first.value = String(scope);
  if (compare !== undefined) second.value = String(compare);
  let a: Catalog, b: Catalog | undefined;
  let keys: string[] = [];
  let changes: ReturnType<typeof compareDefinitions>;
  const used = new Set<string>();
  function show(k?: string) {
    if (k !== undefined) key = k;
    for (const button of by("keys").querySelectorAll("button"))
      button.setAttribute("aria-current", String(button.dataset.name === k));
    by("definition").innerHTML = k === undefined ? "" : detail(model, k, a, b);
    by("definition").scrollTop = 0;
  }
  function search() {
    const q = input.value.toLowerCase();
    const matches = keys.filter(
      (k) =>
        k.toLowerCase().includes(q) &&
        (filter.value === "used"
          ? used.has(k)
          : filter.value === "local"
            ? a.inlineLayers.has(k)
            : filter.value === "different"
              ? changes.has(k)
              : true),
    );
    by("schema-count").textContent = matches.length + " / " + keys.length;
    const marks = {
      left: t("Alleen A", "A only"),
      right: t("Alleen B", "B only"),
      changed: t("Anders", "Changed"),
    };
    by("keys").innerHTML =
      matches
        .map((k) => {
          const mark = changes.get(k);
          return `<button data-name="${esc(k)}"><span>${esc(k)}</span>${mark ? `<small>${marks[mark]}</small>` : ""}</button>`;
        })
        .join("") || `<p>${t("Geen definities", "No definitions")}</p>`;
    show(matches.includes(key) ? key : matches[0]);
    by("keys")
      .querySelector("[aria-current=true]")
      ?.scrollIntoView({ block: "nearest" });
  }
  function update() {
    for (const option of second.options)
      option.disabled = option.value === first.value;
    if (second.value === first.value) second.value = "";
    a =
      first.value === "all"
        ? model
        : collectSchemas(model.layers, libraries, Number(first.value));
    if (!second.value) b = undefined;
    else if (second.value === "all") b = model;
    else if (second.value.includes(".")) {
      const version = second.value;
      const schemas = new Map(Object.entries(libraries[version]));
      b = {
        schemas,
        inlineLayers: new Map(),
        schemaVersions: new Map([...schemas.keys()].map((k) => [k, version])),
        unavailable: [],
      };
    } else b = collectSchemas(model.layers, libraries, Number(second.value));
    used.clear();
    for (const [i, l] of model.layers.entries())
      if (first.value === "all" ? l.enabled : i === Number(first.value))
        for (const entry of l.doc.data)
          for (const name of Object.keys(dict(entry.attributes)))
            used.add(name);
    keys = [
      ...new Set([...a.schemas.keys(), ...(b?.schemas.keys() ?? [])]),
    ].sort();
    changes = b ? compareDefinitions(a.schemas, b.schemas) : new Map();
    filter.querySelector<HTMLOptionElement>('[value="different"]')!.disabled =
      !b;
    if (!b && filter.value === "different") filter.value = "all";
    const notes = [];
    if (a.unavailable.length || b?.unavailable.length)
      notes.push(
        t(
          "Een import ontbreekt. De lijst is onvolledig.",
          "Missing import. The list is incomplete.",
        ),
      );
    if (b) {
      const totals = { left: 0, right: 0, changed: 0 };
      for (const kind of changes.values()) totals[kind]++;
      notes.push(
        `${totals.changed} ${t("gewijzigd", "changed")} · ${totals.left} ${t("alleen in A", "only in A")} · ${totals.right} ${t("alleen in B", "only in B")}`,
      );
    }
    by("schema-note").textContent = notes.join(" · ");
    search();
  }
  by("keys").onclick = (e) => {
    const button = (e.target as Element).closest("button");
    if (button) show(button.dataset.name);
  };
  input.oninput = search;
  first.onchange = second.onchange = update;
  filter.onchange = search;
  update();
  if (matchMedia("(pointer:fine)").matches)
    input.focus({ preventScroll: true });
  const keysPanel = by("keys");
  const selected = keysPanel.querySelector<HTMLElement>("[aria-current=true]");
  if (selected)
    keysPanel.scrollTop +=
      selected.getBoundingClientRect().top -
      keysPanel.getBoundingClientRect().top -
      keysPanel.clientHeight / 2;
}
