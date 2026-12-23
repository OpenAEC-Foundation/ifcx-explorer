/// <reference types="vite/client" />
import "./style.css";
import { packageUrl, readBeatrix } from "./beatrix";
import { meshKey } from "./geometry";
import { createInspector, type Inspector } from "./api";
import { initialize } from "./reader";
import { tableView } from "./table";
import { bundledVersions, loadSchemas } from "./releases";
import { comparison, family } from "./comparison";
import { layerList, fileLabel, originButton, originDetails } from "./layers";
import { catalog, schemaLink } from "./catalog";
import { plan } from "./plan";
import {
  dict,
  composeLayers,
  type Layer,
  parseFile,
  maxBytes,
  type Libraries,
  layerVersion,
  schemaImports,
  schemaKey,
  releaseVersion,
  cadUri,
  type Item,
  type Model,
  type Row,
} from "./document";
import { icon, symbol, esc } from "./icons";
import { themes, readTheme, saveTheme, type ThemeName } from "../theme";
import {
  initializeLanguage,
  getLanguage,
  setLanguagePreference,
} from "../i18n/language";

const languages = navigator.languages;
initializeLanguage(localStorage, languages);
document.documentElement.dataset.oaTheme = readTheme(
  localStorage,
  matchMedia("(prefers-color-scheme: dark)").matches,
);
const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
const by = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const samples = [
  ["voorbeeld.ifcx", new URL("./samples/voorbeeld.ifcx", import.meta.url)],
  ["ifccad-huis.ifcx", new URL("./samples/ifccad-huis.ifcx", import.meta.url)],
] as const;
const offline = bundledVersions.map((v) => "v" + v).join(" · ");
let schemas: Libraries = {};
let model: Model,
  selected = "",
  query = "",
  serial = 0,
  page = 0;
let meshes = false;
let scene: ReturnType<typeof import("./scene").createScene> | undefined;
function closeScene() {
  scene?.dispose();
  scene = undefined;
}
async function showScene(host: HTMLElement, source: Inspector) {
  if (scene) return scene.highlight(selected);
  host.textContent = t("3D-weergave laden…", "Loading 3D view…");
  const current = () =>
    mode === "view3d" && source === inspector && host.isConnected && !scene;
  try {
    const { createScene } = await import("./scene");
    if (!current()) return;
    const data = source.execute("geometry.scene", {});
    if (!data.instances.length) {
      host.textContent = t(
        "Geen zichtbare driehoeksnetten in de actieve lagen.",
        "No visible triangle meshes in the active layers.",
      );
      return;
    }
    scene = createScene(host, data, select, t);
    scene.highlight(selected);
  } catch (e) {
    if (current())
      host.textContent =
        e instanceof Error && e.message === "limit"
          ? t(
              "Het model is te groot voor de 3D-weergave.",
              "Model exceeds 3D view limits.",
            )
          : t(
              "3D-weergave niet beschikbaar. Controleer WebGL 2.",
              "3D unavailable. Check WebGL 2.",
            );
  }
}
let mode: "view3d" | "plan" | "graph" | "code" | "inheritance" | "table" =
  "graph";
let inspector: Inspector;
const ready = initialize().then(
  () => true,
  () => false,
);
let table = tableView();
let preview: ReturnType<typeof plan>;
let camera: { x: number; y: number; scale: number } | undefined;
let previous: string[] = [];
const button = (id: string, title: string, image: Parameters<typeof icon>[0]) =>
  `<button id="${id}" title="${title}" aria-label="${title}">${icon(image)}</button>`;
function shell() {
  closeScene();
  document.documentElement.lang = getLanguage();
  by("app").innerHTML =
    `<header><div class="brand"><img alt="OpenAEC" src="/blueprint/openaec-symbol-transparent-3x.png">IFCX <b>Explorer</b></div>
    <button id="file-info">${icon("file")}<strong id="filename"></strong>${icon("info", 15)}</button>
    <div class="actions"><button id="examples">${t("Voorbeelden", "Examples")} ${icon("down", 14)}</button>
    <button id="open" title="${t("Eén of meer IFCX-bestanden openen", "Open one or more IFCX files")}">${icon("open")}${t("Openen", "Open")}</button>
    ${button("settings", t("Instellingen", "Settings"), "adjust")}</div>
    <input id="file" type="file" multiple hidden><input id="append" type="file" multiple hidden></header>
    <main>
      <aside><div id="layers"><div class="heading">${icon("layer")} ${t("Lagen", "Layers")}<small id="layer-count"></small><span class="space"></span><button id="add-layer" title="${t("Lagen toevoegen", "Add layers")}">${icon("plus", 15)}${t("Toevoegen", "Add")}</button></div><div id="layer-list"></div></div>
      <div class="heading">${icon("box")} ${t("Objecten", "Objects")}<small id="count"></small></div>
        <label class="search">${icon("search")}<input type="search" id="search" placeholder="${t("Zoek naam, type of pad", "Search name, type or path")}"><kbd>/</kbd></label>
        <div id="list"></div><div id="pages"></div>
      </aside>
      <section><nav><div id="tabs"></div><span class="space"></span>${button("back", t("Vorige selectie", "Previous selection"), "back")}</nav>
      <div id="canvas"></div><div id="zoom">${button("out", t("Uitzoomen", "Zoom out"), "minus")}<span id="percent"></span>${button("in", t("Inzoomen", "Zoom in"), "plus")}${button("fit", t("Alles in beeld", "Fit view"), "fit")}</div>
      </section>
      <article id="details"></article>
    </main>
    <footer><button id="summary"></button><span class="space"></span><button id="schema"></button></footer>
    <div id="loading" role="status" hidden></div><dialog id="modal"></dialog><div id="error" role="alert" hidden></div>
    <div id="drop" hidden>${t("Open IFCX-bestanden", "Open IFCX files")}</div>`;
  by("open").onclick = () => by("file").click();
  by("app")
    .querySelector(".brand")!
    .insertAdjacentHTML("beforeend", '<small class="core-badge">WASM</small>');
  by("add-layer").onclick = () => by("append").click();
  for (const id of ["file", "append"]) {
    const input = by<HTMLInputElement>(id);
    input.onchange = () => {
      if (input.files?.length) load(Array.from(input.files), id === "append");
      input.value = "";
    };
  }
  by("examples").onclick = () => showExamples();
  by("file-info").onclick = () => info();
  by("schema").onclick = () => definitions();
  by("summary").onclick = () => diagnostics();
  by("settings").onclick = () => {
    modal(
      t("Instellingen", "Settings"),
      `<label>${t("Taal", "Language")}<select id="lang"><option value="nl">Nederlands</option><option value="en">English</option></select></label>
    <label>${t("Thema", "Theme")}<select id="theme">${themes.map(([k, n]) => `<option value="${k}">${t(n, k.replaceAll("-", " "))}</option>`).join("")}</select></label>
    <p>${t("Meegeleverde schema’s", "Bundled schemas")} · OpenAEC ${offline}</p>
    <p>${t("Voor andere versies haalt Explorer het schema op bij GitHub. Alleen het versienummer gaat mee. Je bestanden blijven lokaal.", "Explorer fetches other OpenAEC schemas from GitHub using only the version number. Your files stay local.")}</p>${import.meta.env.MODE === "publication" ? `<a href="/legal/">${t("Broncode en licenties", "Source and licenses")}</a>` : ""}`,
    );
    const lang = by<HTMLSelectElement>("lang"),
      theme = by<HTMLSelectElement>("theme");
    lang.value = getLanguage();
    theme.value = document.documentElement.dataset.oaTheme!;
    theme.onchange = () => {
      document.documentElement.dataset.oaTheme = theme.value;
      saveTheme(localStorage, theme.value as ThemeName);
    };
    lang.onchange = () => {
      setLanguagePreference(
        lang.value === "nl" ? "nl" : "en",
        languages,
        localStorage,
      );
      shell();
      if (model) render();
    };
  };
  const search = by<HTMLInputElement>("search");
  search.value = query;
  search.oninput = () => {
    query = search.value;
    page = 0;
    if (model) list();
  };
  by("back").onclick = () => {
    const id = previous.pop();
    if (id) select(id, false);
  };
  by("app").onclick = (e) => {
    const origin = (e.target as Element).closest<HTMLElement>("[data-row]");
    if (origin) {
      e.preventDefault();
      const owner = model.nodes.get(origin.dataset.owner ?? selected)!;
      const row = owner.rows[Number(origin.dataset.row)];
      modal(t("Herkomst", "Property source"), originDetails(model, owner, row));
      for (const b of by("modal").querySelectorAll<HTMLButtonElement>(
        "[data-entry]",
      ))
        b.onclick = () => {
          by<HTMLDialogElement>("modal").close();
          mode = "code";
          select(owner.path);
          const picker = by<HTMLSelectElement>("contribution");
          picker.value = b.dataset.entry!;
          picker.dispatchEvent(new Event("change"));
        };
      return;
    }
    const compare = (e.target as Element).closest<HTMLElement>(
      "[data-compare]",
    );
    if (compare) {
      const [a, b] = compare.dataset.compare!.split(",").map(Number);
      definitions(compare.dataset.attribute, a, b);
      return;
    }
    const attr = (e.target as Element).closest<HTMLElement>("[data-key]");
    if (attr) {
      e.preventDefault();
      const key = attr.dataset.key!;
      const layer = model.inlineLayers.get(key);
      if (layer !== undefined && model.conflicts.has(key)) {
        const { versions } = layerVersion(model.layers[layer].doc);
        const version = versions.find(
          (v) =>
            schemas[v] &&
            Object.hasOwn(schemas[v], key) &&
            schemaKey(schemas[v][key]) !== schemaKey(model.schemas.get(key)),
        );
        if (version) return definitions(key, layer, version);
      }
      definitions(key);
      return;
    }
    const el = (e.target as Element).closest<HTMLElement>("[data-path]");
    if (el?.dataset.path) {
      by<HTMLDialogElement>("modal").close();
      select(el.dataset.path);
      if (el.dataset.notice) {
        const marker = by("notice-" + el.dataset.notice);
        if (!marker) return;
        for (let p = marker.parentElement; p; p = p.parentElement)
          if (p instanceof HTMLDetailsElement) p.open = true;
        marker.scrollIntoView({ block: "center" });
        marker.focus({ preventScroll: true });
      }
    }
  };
}
function modal(title: string, html: string) {
  const d = by<HTMLDialogElement>("modal");
  if (d.open) d.close();
  d.classList.remove("wide");
  d.innerHTML = `<div class="heading">${title}<span class="space"></span>${button("close", t("Sluiten", "Close"), "x")}</div><div class="body">${html}</div>`;
  by("close").onclick = () => d.close();
  d.showModal();
}
// The local dev server stages the unmodified upstream examples if available.
const helloFiles = import.meta.env.DEV
  ? import.meta.glob<string>("/generated/hello-wall/*.ifcx", {
      query: "?raw",
      import: "default",
    })
  : {};
const hello = [
  "hello-wall.ifcx",
  "hello-wall-add-specific-fire-rating.ifcx",
].map((name) => ({
  name,
  text: helloFiles["/generated/hello-wall/" + name],
}));
const available = hello.every((file) => typeof file.text === "function");
async function openHello() {
  if ((await load(hello)) && meshes) {
    mode = "view3d";
    render();
  }
}
function openBeatrix() {
  return load([
    {
      name: "beatrix.ifcx.zip",
      async file() {
        const response = await fetch(packageUrl);
        if (!response.ok) throw Error("package");
        return response.blob();
      },
    },
  ]);
}
function showExamples() {
  modal(
    t("Voorbeelden", "Examples"),
    samples
      .map(
        ([n], i) =>
          `<button class="sample" id="demo${i}">${symbol(i ? "drawing" : "wall")}<span><strong>${n}</strong><br>${i ? t("Plattegrond van een huis", "House floor plan") : t("Wand, hoeveelheid en planning", "Wall, quantity and schedule")}</span>${icon("arrow")}</button>`,
      )
      .join("") +
      `<button class="sample" id="demo-layers">${symbol("layer")}<span><strong>${t("Wand in twee lagen", "Wall in two layers")}</strong><br>voorbeeld.ifcx + wijziging.ifcx</span>${icon("arrow")}</button>` +
      `<button class="sample" id="demo-versions">${symbol("layer")}<span><strong>${t("Vergelijk schemaversies", "Compare schema versions")}</strong><br>${t("Wand", "Wall")} · v2026.52.0 / v2026.52.1</span>${icon("arrow")}</button>` +
      (available
        ? `<button class="sample" id="demo-3d">${symbol("box")}<span><strong>Hello Wall · 3D</strong><br>${t("Wand met twee ramen", "Wall with two windows")}</span>${icon("arrow")}</button><button class="sample" id="demo-inheritance">${symbol("layer")}<span><strong>Hello Wall · ${t("Overerving", "Inheritance")}</strong><br>WT01 · R30 / R60</span>${icon("arrow")}</button>`
        : "") +
      `<button class="sample" id="demo-beatrix">${symbol("box")}<span><strong>Beatrix · IFC</strong><br>${t("4 niveaus · 2.848 bouwdelen", "4 levels · 2,848 elements")}</span>${icon("arrow")}</button><a class="ref" href="${packageUrl.href}" download="beatrix.ifcx.zip">${t("IFC-model downloaden", "Download IFC model")} · 12 MB</a>`,
  );
  by("demo-beatrix").onclick = () => {
    by<HTMLDialogElement>("modal").close();
    openBeatrix();
  };
  if (available)
    by("demo-3d").onclick = () => {
      by<HTMLDialogElement>("modal").close();
      openHello();
    };
  if (available)
    by("demo-inheritance").onclick = () => {
      by<HTMLDialogElement>("modal").close();
      load(hello);
    };
  by("demo-versions").onclick = async () => {
    by<HTMLDialogElement>("modal").close();
    const loaded = await load([
      example("wand-2026.52.0.ifcx", samples[0][1]),
      example(
        "wand-2026.52.1.ifcx",
        new URL("./samples/voorbeeld-2026.52.1.ifcx", import.meta.url),
      ),
    ]);
    if (loaded) definitions("openaec::planning::activity", 0, 1);
  };
  by("demo-layers").onclick = () => {
    by<HTMLDialogElement>("modal").close();
    load([
      example(...samples[0]),
      example(
        "wijziging.ifcx",
        new URL("./samples/wijziging.ifcx", import.meta.url),
      ),
    ]);
  };
  samples.forEach(
    (_, i) =>
      (by("demo" + i).onclick = () => {
        by<HTMLDialogElement>("modal").close();
        sample(i);
      }),
  );
}
const json = (v: unknown) => `<pre>${esc(JSON.stringify(v, null, 2))}</pre>`;
function definitions(key = "", scope?: number, compare?: number | string) {
  if (!model) return;
  modal(t("Schemadefinities", "Schema definitions"), "");
  const dialog = by("modal");
  dialog.classList.add("wide");
  catalog(dialog.querySelector(".body")!, model, schemas, key, scope, compare);
}
function layerSchemas(layer: Layer) {
  const { source, mismatch } = layerVersion(layer.doc);
  const note = mismatch
    ? `<p>${t("Schemaversies verschillen", "Schema versions differ")} · header ${esc(layer.doc.header.openaecSchema ?? "—")}</p>`
    : "";
  return (
    note +
    schemaImports(layer.doc)
      .map((uri) => {
        const v = releaseVersion(uri);
        if (!v) return "";
        const status = !layer.enabled
          ? ""
          : model.unavailable.includes(uri)
            ? t("Niet beschikbaar", "Unavailable")
            : !schemas[v]
              ? t("Uit laag", "From layer")
              : bundledVersions.includes(v)
                ? t("Meegeleverd", "Bundled")
                : "GitHub";
        return `<p>${schemaLink(v)} · ${source}${status ? " · " + status : ""}</p>`;
      })
      .join("")
  );
}
function info(index?: number) {
  if (!model) return;
  const details = model.layers
    .map((l, i) =>
      index !== undefined && i !== index
        ? ""
        : `<h3>${fileLabel(model, i)}</h3>
    <p>${l.enabled ? t("Actief", "Enabled") : t("Uitgeschakeld", "Disabled")} · ${l.doc.data.length} ${t("bijdragen", "contributions")}</p>${layerSchemas(l)}
    <button class="ref" data-catalog="${i}">${t("Schema van deze laag", "Schema of this layer")} ${icon("arrow", 14)}</button>
    ${json(l.doc.header)}<h3>Imports</h3>${json(l.doc.imports)}`,
    )
    .join("");
  modal(
    t("Bestandsdetails", "File details"),
    details +
      `${index === undefined ? alerts() : ""}<p>${t("Meegeleverde schema’s", "Bundled schemas")} · OpenAEC ${offline}</p>
    <p>${model.schemas.size} ${t("definities in de actieve lagen", "definitions in enabled layers")}</p>`,
  );
  for (const button of by("modal").querySelectorAll<HTMLButtonElement>(
    "[data-catalog]",
  ))
    button.onclick = () => definitions("", Number(button.dataset.catalog));
}

function report(message: string) {
  by("error").hidden = false;
  by("error").innerHTML =
    `${icon("alert")}<span>${esc(message)}</span>${button("dismiss", t("Sluiten", "Close"), "x")}`;
  by("dismiss").onclick = () => (by("error").hidden = true);
}
type Input = {
  name: string;
  size?: number;
  text?: () => Promise<string>;
  file?: () => Promise<Blob>;
};
function example(name: string, url: URL): Input {
  return {
    name,
    text: async () => {
      const r = await fetch(url);
      if (!r.ok) throw Error("file");
      return r.text();
    },
  };
}
function sample(index: number) {
  const [name, url] = samples[index];
  return load([example(name, url)]);
}

function showError(filename: string, e: unknown) {
  const messages: Record<string, string> = {
    package: t(
      "Kies het IFC-model uit Voorbeelden of een los IFCX-bestand. Andere ZIP-pakketten worden nog niet ondersteund.",
      "Choose the IFC model from Examples or a loose IFCX file. Other ZIP packages are not supported yet.",
    ),
    coreUnavailable: t(
      "De IFCX-lezer kon niet laden. Vernieuw de pagina.",
      "Could not load the IFCX reader. Reload the page.",
    ),
    coreMismatch: t(
      "De samengestelde IFCX-paden of velden wijken af.",
      "The composed IFCX paths or fields differ.",
    ),
    size: t(
      "De lagen zijn samen groter dan 32 MiB.",
      "The layers exceed 32 MiB in total.",
    ),
    limit: t(
      "Te veel of te diep geneste waarden.",
      "Too many or deeply nested values.",
    ),
    node: t(
      "Ongeldig object of ontbrekend pad.",
      "Invalid object or missing path.",
    ),
  };
  report(
    filename +
      " · " +
      ((e instanceof Error && e.message.startsWith("IFCX format:")
        ? e.message
        : messages[(e as Error).message]) ||
        t(
          "Geen leesbaar IFCX-document. Controleer de JSON en de data.",
          "Unable to read IFCX. Check the JSON and data.",
        )),
  );
}

async function load(files: Input[], append = false) {
  const token = ++serial;
  by("error").hidden = true;
  const base = append && model ? [...model.layers] : [];
  let total = base.reduce((sum, l) => sum + l.bytes, 0);
  let name = "";
  let packaged = false;
  let library: Libraries = append ? schemas : {};
  const loading = by("loading");
  loading.hidden = true;
  try {
    if (!(await ready)) throw Error("coreUnavailable");
    // Preserve the supplied order even when reads take different amounts of time.
    for (const input of files) {
      name = input.name;
      if (total + (input.size ?? 0) > maxBytes) throw Error("size");
      const zip =
        input.file ||
        (input instanceof File && /\.zip$/i.test(input.name)
          ? async () => input
          : undefined);
      if (zip) {
        if (packaged) throw Error("package");
        packaged = true;
        loading.textContent = t(
          "Beatrix · IFC-model laden…",
          "Beatrix · Loading IFC model…",
        );
        loading.hidden = false;
        await new Promise((resolve) => setTimeout(resolve, 25));
        const blob = await zip();
        const result = await readBeatrix(blob);
        if (token !== serial) return;
        library = { ...library, ...result.library };
        const doc = parseFile(result.text, true);
        total += blob.size;
        if (total > maxBytes) throw Error("size");
        base.push({ name, doc, bytes: blob.size, enabled: true });
        continue;
      }
      const text = await input.text!();
      if (token !== serial) return;
      const bytes = input.size ?? new TextEncoder().encode(text).length;
      total += bytes;
      if (total > maxBytes) throw Error("size");
      const doc = parseFile(text);
      base.push({ name, doc, bytes, enabled: true });
    }
    const resolved = await loadSchemas(base, library);
    if (token !== serial) return;
    applyLayers(base, append, resolved, packaged);
    schemas = resolved;
    if (!model.nodes.size && model.schemas.size) definitions();
    return true;
  } catch (e) {
    if (token === serial) showError(name, e);
  } finally {
    if (token === serial) loading.hidden = true;
  }
}

function changeLayers(next: Layer[]) {
  ++serial;
  by("loading").hidden = true;
  by("error").hidden = true;
  try {
    applyLayers(next, true);
  } catch (e) {
    render();
    showError(t("Lagen", "Layers"), e);
  }
}

function applyLayers(
  layers: Layer[],
  keep: boolean,
  libraries = schemas,
  open3d = false,
) {
  const scroll = by("details").scrollTop;
  const next = composeLayers(layers, libraries);
  const drawing = plan(next);
  // A qualified change may need its own node after adding a second use of its parent.
  const address = keep && model?.nodes.get(selected)?.occurrence;
  if (address)
    selected =
      [...next.nodes.values()].find((n) => n.occurrence === address)?.path ??
      selected;
  const preserve = keep && next.nodes.has(selected);
  closeScene();
  meshes = [...next.nodes.values()].some((n) => meshKey in n.attrs);
  model = next;
  inspector = createInspector(next);
  if (!keep) table = tableView();
  preview = drawing;
  camera = undefined;
  mode =
    (open3d || (keep && mode === "view3d")) && meshes
      ? "view3d"
      : keep && mode === "table" && model.nodes.size
        ? "table"
        : preserve && mode === "inheritance"
          ? "inheritance"
          : preserve && mode === "code"
            ? "code"
            : preserve && mode === "graph"
              ? "graph"
              : preview
                ? "plan"
                : model.nodes.size
                  ? "graph"
                  : "code";
  previous = keep ? previous.filter((id) => model.nodes.has(id)) : [];
  if (!preserve) {
    let focus: Item | undefined;
    for (const item of model.nodes.values()) {
      if (
        item.kind.startsWith("Ifc") &&
        (!focus || item.indices.length > focus.indices.length)
      )
        focus = item;
    }
    const occurrence = [...model.nodes.values()].find(
      (item) => item.occurrence && family(model, item),
    );
    selected =
      occurrence?.path || focus?.path || model.nodes.keys().next().value || "";
    if (occurrence && mode !== "table" && mode !== "view3d")
      mode = "inheritance";
  }
  if (open3d && next.nodes.has("/project")) selected = "/project";
  followSelection(preserve);
  if (!keep) by("list").scrollTop = 0;
  render();
  if (preserve) by("details").scrollTop = scroll;
  by("list")
    .querySelector("[aria-current=true]")
    ?.scrollIntoView({ block: "nearest" });
}
function select(path: string, remember = true) {
  if (!model.nodes.has(path)) return;
  if (remember && selected && selected !== path) previous.push(selected);
  selected = path;
  followSelection(true);
  render();
  by("list")
    .querySelector("[aria-current=true]")
    ?.scrollIntoView({ block: "nearest" });
}
function followSelection(preserve: boolean) {
  const match = inspector.execute("object.list", {
    search: query,
    focus: selected,
  });
  if (!preserve || (query && !match.items.some((n) => n.path === selected))) {
    query = "";
    by<HTMLInputElement>("search").value = "";
    page = inspector.execute("object.list", { focus: selected }).page;
  } else page = match.page;
}
function list() {
  const nodes = inspector.execute("object.list", { search: query, page });
  by("count").textContent = String(nodes.total);
  by("list").innerHTML =
    nodes.items
      .map(
        (n) =>
          `<button data-path="${esc(n.path)}" aria-current="${selected === n.path}">${symbol(n.kind)}<span><strong>${esc(n.title)}</strong><small>${esc(n.kind === "Object" ? n.path : n.kind)}</small></span>${n.issues ? icon("alert", 14) : ""}</button>`,
      )
      .join("") || `<p>${t("Geen objecten", "No objects")}</p>`;
  by("pages").innerHTML =
    nodes.pages > 1
      ? `<button id="prev" ${page ? "" : "disabled"}>←</button>${page + 1} / ${nodes.pages}<button id="next" ${page + 1 >= nodes.pages ? "disabled" : ""}>→</button>`
      : "";
  for (const [id, delta] of [
    ["prev", -1],
    ["next", 1],
  ] as const)
    if (by(id))
      by(id).onclick = () => {
        page += delta;
        list();
        by("list").scrollTop = 0;
      };
}
function reason(issue: NonNullable<Row["issue"]>) {
  return {
    type: t("Waarde past niet bij type", "Type mismatch"),
    missing: t("Veld ontbreekt", "Missing field"),
    target: t("Doel ontbreekt", "Unresolved target"),
    unknown: t("Onbekend attribuut", "Unknown attribute"),
    unsupported: t("Type niet getoetst", "Type not checked"),
    cycle: t("Cirkel in overerving", "Inheritance cycle"),
  }[issue];
}
function diagnostics(path?: string) {
  if (!model) return;
  modal(
    t("Controle", "Checks"),
    alerts() +
      model.issues
        .filter((i) => !path || i.path === path)
        .slice(0, 200)
        .map(
          (i) =>
            `<button class="issue" data-notice="${i.row.notice}" data-path="${esc(i.path)}">${esc(i.path)} · ${esc(i.field)}<br>${reason(i.reason)} ${esc(i.row.type)}${typeof i.row.value === "string" ? " · " + esc(i.row.value) : ""}</button>`,
        )
        .join("") +
      `<p>${t("Controle van veldtypen en verwijzingen in de actieve lagen.", "Field types and references in the enabled layers.")}</p>`,
  );
}
function alerts() {
  const a = model.layers.findIndex(
    (l) => l.enabled && layerVersion(l.doc).versions.length,
  );
  const b =
    a < 0
      ? -1
      : model.layers.findIndex(
          (l) =>
            l.enabled &&
            layerVersion(l.doc).versions.some(
              (v) => !layerVersion(model.layers[a].doc).versions.includes(v),
            ),
        );
  const count = model.releaseDifferences.size;
  return (
    (model.mismatch || count
      ? `<p>${t("Schemaversies verschillen", "Schema versions differ")}${count ? " · " + count + " " + t("gewijzigde definities", "changed definitions") : ""}</p>
        ${b >= 0 ? `<button class="ref" data-compare="${a},${b}" data-attribute="${esc(model.releaseDifferences.values().next().value ?? "")}">${t("Vergelijk lagen", "Compare layers")} ${a + 1} / ${b + 1} ${icon("arrow", 14)}</button>` : ""}`
      : "") +
    model.unavailable
      .map(
        (u) =>
          `<p>${t("Import niet beschikbaar", "Import unavailable")} · ${esc(u)}${releaseVersion(u) ? `<br>${t("Voeg de juiste versie van openaec.ifcx toe als laag.", "Add the matching openaec.ifcx as a layer.")}` : ""}</p>`,
      )
      .join("") +
    [...model.conflicts]
      .map(
        (k) =>
          `<button class="ref" data-key="${esc(k)}">${t("Afwijkende definitie in bestand", "Different definition in file")} · ${esc(k)}</button>`,
      )
      .join("")
  );
}
function field(r: Row, depth = 0, position = -1): string {
  const key = esc(r.key),
    type =
      !depth && model.schemas.has(r.key)
        ? `<button class="schema-link" data-key="${key}" title="${t("Definitie bekijken", "Inspect definition")}">${esc(r.type || "?")} ${icon("arrow", 11)}</button>`
        : r.type
          ? `<small>${esc(r.type)}</small>`
          : "";
  const issue = r.issue
    ? `<em tabindex="-1" id="notice-${r.notice}">${reason(r.issue)}</em>`
    : "";
  const label = `<span class="key">${key}</span>${type}${issue}${depth === 0 ? originButton(model, model.nodes.get(selected)!, r, position) : ""}`;
  if (
    r.key === meshKey &&
    !r.fields.length &&
    Array.isArray(dict(r.value).points)
  )
    return `<div class="field"><div>${label}</div><strong>${(dict(r.value).points as unknown[]).length} ${t("punten · zie bron", "points · see source")}</strong></div>`;
  if (r.fields.length)
    return `<details ${r.fields.length < 7 && depth < 1 ? "open" : ""}><summary>${label}</summary>${r.fields
      .slice(0, 100)
      .map((c) => field(c, depth + 1))
      .join(
        "",
      )}${r.fields.length > 100 ? `<p>+ ${r.fields.length - 100} · ${t("zie bron", "see source")}</p>` : ""}</details>`;
  const value =
    r.ref && model.nodes.has(r.ref)
      ? `<button class="ref" data-path="${esc(r.ref)}">${esc(r.ref)} ${icon("arrow", 14)}</button>`
      : esc(
          r.value === undefined
            ? "—"
            : typeof r.value === "string"
              ? r.value || '""'
              : JSON.stringify(r.value),
        ) + (r.unit ? " " + esc(r.unit) : "");
  return `<div class="field"><div>${label}</div><strong>${value}</strong></div>`;
}
function sourceIndices(n: Item) {
  const indices = new Set(n.indices);
  for (const row of n.rows)
    for (const o of row.origins ?? []) indices.add(o.entry);
  return [...indices];
}
function source(n?: Item) {
  const indices = n ? sourceIndices(n) : [];
  const canvas = by("canvas");
  if (!n) {
    const docs = model.layers.filter((l) => l.enabled).map((l) => l.doc.raw);
    canvas.innerHTML = json(docs.length === 1 ? docs[0] : docs);
    return;
  }
  canvas.innerHTML = `<div class="sources">
    <select id="contribution" aria-label="${t("Bijdrage", "Contribution")}">
      <option value="">${t("Samengevoegd", "Combined")} · ${indices.length} ${indices.length === 1 ? t("bijdrage", "contribution") : t("bijdragen", "contributions")}</option>
      ${indices
        .map((index) => {
          const { raw: entry, layer, index: localIndex } = model.entries[index];
          const fields = [
            ...Object.keys(dict(entry.attributes)),
            ...Object.keys(entry).filter(
              (k) => k !== "path" && k !== "attributes",
            ),
          ].join(", ");
          return `<option value="${index}">${fileLabel(model, layer)} · data[${localIndex}] · ${esc(fields)}</option>`;
        })
        .join("")}
    </select>
    ${json(n.raw)}
  </div>`;
  const picker = by<HTMLSelectElement>("contribution");
  picker.onchange = () => {
    const pre = canvas.querySelector("pre")!;
    pre.textContent = JSON.stringify(
      picker.value === "" ? n.raw : model.entries[Number(picker.value)].raw,
      null,
      2,
    );
    pre.scrollTop = 0;
  };
}
function details(n: Item) {
  // Put overridden keys in view while retaining stable indices for the source dialog.
  const positions = n.rows.map((_, i) => i);
  const indices = sourceIndices(n);
  const related = family(model, n);
  if (model.layers.length > 1 || related) {
    const repeated = (i: number) => {
      const r = n.rows[i];
      if (r.origins?.some((o) => o.specific)) return 5;
      if (
        related &&
        r.origins?.some((o) => o.via) &&
        typeof r.value !== "object"
      )
        return 4;
      if (related && typeof r.value !== "object" && !r.ref) return 3;
      return Number((r.origins?.length ?? 0) > 1);
    };
    positions.sort((a, b) => repeated(b) - repeated(a));
  }
  by("details").innerHTML =
    `<div class="heading">${t("Eigenschappen", "Properties")}<small>${n.rows.length}</small></div>
    <div class="identity">${symbol(n.kind)}<div><h2>${esc(n.title)}</h2><code>${esc(n.path)}</code>${indices.length > 1 ? `<button class="ref" id="sources">${icon("code", 14)}${indices.length} ${t("bijdragen", "contributions")}</button>` : ""}</div></div>
    <div class="props">${n.issues ? `<button class="issue" id="local">${icon("alert", 14)}${n.issues} ${n.issues === 1 ? t("melding op dit object", "notice for this object") : t("meldingen op dit object", "notices for this object")}</button>` : ""}
    ${
      n.incoming.length
        ? `<details><summary>${t("Verwijzingen naar dit object", "References to this object")} <small>${n.incoming.length}</small></summary>
    ${n.incoming.map((e) => `<button class="ref incoming" data-path="${esc(e.from)}">${esc(e.from)} · ${esc(e.field)}</button>`).join("")}</details>`
        : ""
    }
    ${positions.map((i) => field(n.rows[i], 0, i)).join("")}</div>`;
  if (by("sources"))
    by("sources").onclick = () => {
      mode = "code";
      render();
      by("contribution").focus();
    };
  if (by("local")) by("local").onclick = () => diagnostics(n.path);
  by("details").scrollTop = 0;
}
function render() {
  const name =
    model.layers.length === 1
      ? model.layers[0].name
      : `${model.layers.length} ${t("lagen", "layers")} · ${model.entries.length} ${t("bijdragen", "contributions")}`;
  by("layer-count").textContent = String(model.layers.length);
  layerList(by("layer-list"), model, changeLayers, info, (i) =>
    definitions("", i),
  );
  document.title = name + " · IFCX Explorer";
  by("filename").textContent = name;
  by("filename").title = name;
  by<HTMLButtonElement>("back").disabled = !previous.length;
  list();
  const total =
    model.issues.length +
    model.unavailable.length +
    model.conflicts.size +
    Number(model.mismatch || model.releaseDifferences.size > 0);
  by("summary").classList.toggle("warning", total > 0);
  by("summary").innerHTML = total
    ? `${icon("alert", 15)}${total} ${total === 1 ? t("melding", "notice") : t("meldingen", "notices")}`
    : `${icon("check", 15)}${t("Geen meldingen", "No notices")}`;
  by("schema").textContent =
    `${model.version ? "OpenAEC v" + model.version : model.uris.has(cadUri) ? "IFCCAD 0.15.0" : t("Schema", "Schema")} · ${model.schemas.size} ${t("definities", "definitions")}`;
  const n = model.nodes.get(selected);
  if (n) details(n);
  else
    by("details").innerHTML = json(
      model.layers.filter((l) => l.enabled).map((l) => l.doc.header),
    );
  const related = n && family(model, n);
  if (!related && mode === "inheritance") mode = "graph";
  by("tabs").innerHTML =
    `${preview ? `<button id="plan" aria-pressed="${mode === "plan"}">${icon("plan")}${t("Tekening", "Drawing")}</button>` : ""}<button id="graph" ${n ? "" : "disabled"} aria-pressed="${mode === "graph"}">${icon("graph")}${t("Relaties", "Relations")}</button>${related ? `<button id="inheritance" aria-pressed="${mode === "inheritance"}">${icon("layer")}${t("Overerving", "Inheritance")}</button>` : ""}<button id="code" aria-pressed="${mode === "code"}">${icon("code")}${t("Bron", "Source")}</button>`;
  if (n)
    by("code").insertAdjacentHTML(
      "beforebegin",
      `<button id="table" aria-pressed="${mode === "table"}">${icon("table")}${t("Tabel", "Table")}</button>`,
    );
  if (meshes)
    by("tabs").insertAdjacentHTML(
      "afterbegin",
      `<button id="view3d" aria-pressed="${mode === "view3d"}">${icon("box")}3D</button>`,
    );
  for (const tab of [
    "view3d",
    "plan",
    "graph",
    "inheritance",
    "table",
    "code",
  ] as const)
    if (by(tab))
      by(tab).onclick = () => {
        mode = tab;
        render();
      };
  if (mode !== "view3d") closeScene();
  const flat =
    mode === "view3d" ||
    mode === "code" ||
    mode === "inheritance" ||
    mode === "table" ||
    !n;
  const canvas = by("canvas");
  canvas.classList.toggle("source", flat);
  if (flat) {
    canvas.onpointerdown = null;
    canvas.onpointermove = null;
    canvas.onwheel = null;
  }
  by("zoom").hidden = flat;
  if (mode === "view3d") void showScene(canvas, inspector);
  else if (mode === "code" || !n) source(n);
  else if (mode === "table") table(canvas, selected, inspector);
  else if (mode === "inheritance" && related) {
    canvas.innerHTML = comparison(model, n, related);
    canvas
      .querySelector("thead .current")
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  } else if (mode === "plan" && preview) {
    by("canvas").innerHTML =
      `<div id="board"><svg class="floor" stroke="currentColor" fill="none" stroke-linejoin="round"><g transform="scale(1,-1)">${preview.svg}</g></svg></div>
    <div class="caption">${t("Modelschets", "Model sketch")} · ${preview.count}/${preview.total}${preview.unit ? " · " + esc(preview.unit) : ""}</div>`;
    const svg = document.querySelector<SVGSVGElement>(".floor")!;
    for (const entity of svg.querySelectorAll("[data-path]"))
      if (entity.getAttribute("data-path") === selected)
        entity.classList.add("active");
    const { x, y, width, height } = svg.getBBox();
    svg.setAttribute(
      "viewBox",
      [x - 10, y - 10, width + 20, height + 20].join(" "),
    );
    const h = 690,
      w = Math.max(1, (h * (width + 20)) / (height + 20));
    svg.setAttribute("width", String(w));
    svg.setAttribute("height", String(h));
    panZoom(w, h);
  } else graph(n);
}
function graph(active: Item) {
  const first = model.nodes.values().next().value!;
  const root =
    !active.outgoing.length &&
    active.incoming.length === 1 &&
    first.outgoing.length <= 6 &&
    first.outgoing.some((e) => e.to === active.path)
      ? first
      : active;
  const all = [...root.outgoing, ...root.incoming];
  const links = all.slice(0, 7);
  const height = Math.max(1, links.length) * 116,
    width = links.length ? 620 : 222;
  const card = (path: string, x: number, y: number) => {
    const node = model.nodes.get(path);
    return `<button class="node" data-path="${esc(path)}" style="left:${x}px;top:${y - 38}px" aria-current="${path === active.path}" ${node ? "" : "disabled"}>${symbol(node?.kind || "")}<span><strong>${esc(node?.title || path)}</strong><small>${esc(path)}</small></span></button>`;
  };
  let cards = card(root.path, 0, height / 2),
    lines = "";
  links.forEach((e, i) => {
    const y = i * 116 + 58,
      forward = e.from === root.path;
    cards += card(forward ? e.to : e.from, 398, y);
    lines += `<path d="M222 ${height / 2} C305 ${height / 2} 282 ${y} 398 ${y}"/><path d="${forward ? `M390 ${y - 5}l7 5-7 5` : `M230 ${height / 2 - 5}l-7 5 7 5`}"/>`;
    cards += `<span class="edge" style="top:${y - 24}px">${esc(e.field.split(".").pop())}</span>`;
  });
  const canvas = by("canvas");
  canvas.innerHTML = `<div id="board"><svg width="${width}" height="${height}" fill="none" stroke="currentColor" stroke-width="1.6">${lines}</svg>${cards}</div>${all.length > links.length ? `<button id="all-links">${t("Alle relaties", "All relations")} (${all.length})</button>` : ""}`;
  if (by("all-links"))
    by("all-links").onclick = () =>
      modal(
        t("Relaties", "Relations"),
        all
          .map((e) => {
            const id = e.from === root.path ? e.to : e.from;
            return `<button class="ref incoming" data-path="${esc(id)}" ${model.nodes.has(id) ? "" : "disabled"}>${esc(e.from)} → ${esc(e.to)} · ${esc(e.field)}</button>`;
          })
          .join(""),
      );
  panZoom(width, height);
}
function panZoom(width: number, height: number) {
  const canvas = by("canvas"),
    board = by("board");
  let scale = 1,
    x = 0,
    y = 0;
  function paint() {
    if (mode === "plan") camera = { x, y, scale };
    board.style.transform = `translate(${x - (width * scale) / 2}px,${y - (height * scale) / 2}px) scale(${scale})`;
    by("percent").textContent = Math.round(scale * 100) + "%";
  }
  function fit() {
    x = 0;
    y = canvas.clientHeight < 300 ? -14 : -20;
    scale = Math.max(
      0.01,
      Math.min(
        1.2,
        (canvas.clientWidth - 38) / width,
        (canvas.clientHeight - (canvas.clientHeight < 300 ? 52 : 98)) / height,
      ),
    );
    paint();
  }
  function zoom(n: number, dx = 0, dy = 0) {
    const target = Math.max(0.01, Math.min(8, scale * n));
    x = dx + ((x - dx) * target) / scale;
    y = dy + ((y - dy) * target) / scale;
    scale = target;
    paint();
  }
  by("fit").onclick = fit;
  by("in").onclick = () => zoom(1.2);
  by("out").onclick = () => zoom(1 / 1.2);
  canvas.onwheel = (e) => {
    if (mode !== "code") {
      e.preventDefault();
      const box = canvas.getBoundingClientRect();
      zoom(
        e.deltaY < 0 ? 1.12 : 1 / 1.12,
        e.clientX - box.x - box.width / 2,
        e.clientY - box.y - box.height / 2,
      );
    }
  };
  canvas.onpointerdown = (e) => {
    if (mode === "code" || (e.target as Element).closest("button,[data-path]"))
      return;
    canvas.setPointerCapture(e.pointerId);
    const a = e.clientX - x,
      b = e.clientY - y;
    canvas.onpointermove = (m) => {
      if (canvas.hasPointerCapture(m.pointerId)) {
        x = m.clientX - a;
        y = m.clientY - b;
        paint();
      }
    };
  };
  if (mode === "plan" && camera) {
    ({ x, y, scale } = camera);
    paint();
  } else fit();
}
window.addEventListener("resize", () => {
  if (mode === "graph" || mode === "plan") by("fit")?.click();
});
shell();
document.addEventListener("keydown", (e) => {
  if (by<HTMLDialogElement>("modal").open) return;
  if ((e.ctrlKey || e.metaKey) && e.key === "o") {
    e.preventDefault();
    by("file").click();
  }
  if (e.key === "/" && e.target !== by("search")) {
    e.preventDefault();
    by("search").focus();
  }
});
function appendDrop(e: DragEvent) {
  return !!(e.target as Element)?.closest?.("#layers") || e.shiftKey;
}
window.addEventListener("dragover", (e) => {
  e.preventDefault();
  by("drop").hidden = false;
  by("drop").textContent = appendDrop(e)
    ? t("Lagen toevoegen", "Add layers")
    : t("IFCX-bestanden openen", "Open IFCX files");
});
window.addEventListener("dragleave", (e) => {
  if (!e.relatedTarget) by("drop").hidden = true;
});
window.addEventListener("drop", (e) => {
  e.preventDefault();
  by("drop").hidden = true;
  if (e.dataTransfer?.files.length)
    load(Array.from(e.dataTransfer.files), appendDrop(e));
});
if (new URLSearchParams(location.search).get("example") === "beatrix")
  openBeatrix();
else if (
  available &&
  new URLSearchParams(location.search).get("example") === "hello-wall"
)
  openHello();
else sample(0);
