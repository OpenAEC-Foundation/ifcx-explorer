import { layerTitle } from "./layer-title";
import { role } from "./comparison";
import type { Layer, Model, Row, Item } from "./document";
import { layerVersion, cadUri, schemaUri } from "./document";
import { icon, esc } from "./icons";
import { getLanguage } from "../i18n/language";
import { sectionAt, addressLabel, type Section } from "./sections";

const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
function layerNumber(model: Model, i: number) {
  if (model.layers[i].packageSource?.sections.length === 0) return "Σ";
  let n = i + 1;
  for (let j = 0; j < i; j++)
    if (model.layers[j].packageSource?.sections.length === 0) n--;
  return n;
}
const chip = (model: Model, i: number) =>
  `<span class="layer-number" data-tone="${i % 5}">${layerNumber(model, i)}</span>`;
export const fileLabel = (model: Model, i: number) =>
  `${layerNumber(model, i)} · ${esc(layerTitle(model.layers[i]))}`;

export function versionLabel(layer: Layer) {
  if (layer.packageSource?.sections.length === 0)
    return t("Ingebed schema", "Embedded schema");
  const { versions, source } = layerVersion(layer.doc);
  if (versions.length)
    return (
      versions.map((v) => "v" + v).join(" · ") +
      (source === "header" ? " · header" : "")
    );
  if (layer.doc.imports.includes(cadUri)) return "IFCCAD 0.15.0";
  if (layer.doc.imports.length) return t("Andere imports", "Other imports");
  return Object.keys(layer.doc.schemas).length
    ? t("Lokaal schema", "Local schema")
    : t("Geen schema", "No schema");
}

export function layerList(
  container: HTMLElement,
  model: Model,
  update: (next: Layer[]) => void,
  info: (i?: number) => void,
  inspect: (i: number) => void,
  openSection: (layer: Layer, section: Section) => void,
) {
  const { layers } = model;
  const count = layers.length;
  const active = layers.filter((l) => l.enabled).length;
  const scroll = container.querySelector(".stack")?.scrollTop || 0;
  const archives = new Set(
    layers.flatMap((l) => (l.packageSource ? [l.packageSource.archive] : [])),
  );
  const embedded = new Set(
    layers
      .filter((l) => l.enabled && l.packageSource?.sections.length === 0)
      .map((l) => l.packageSource!.id),
  );
  const heading = [...archives]
    .map(
      (a) =>
        `<button class="layer-package" data-action="package" title="${esc(a.name)} · ${t("Sections bekijken", "View sections")}">${icon("file", 16)}<span>${esc(a.name)}</span>${icon("info", 14)}</button>`,
    )
    .join("");
  container.innerHTML = `${heading}<div class="stack">${layers
    .map((layer, i) => {
      const label = esc(layerTitle(layer));
      const action = (
        key: string,
        title: string,
        img: "down" | "x",
        blocked: boolean,
      ) =>
        `<button data-action="${key}" title="${title}" aria-label="${title} · ${label}" ${blocked ? "disabled" : ""}>${icon(img, 14)}</button>`;
      const locked = layer.enabled && active === 1;
      const { versions, mismatch } = layerVersion(layer.doc);
      const missing =
        layer.enabled &&
        versions.some((v) => model.unavailable.includes(schemaUri(v)));
      const status = missing
        ? t("Niet beschikbaar", "Unavailable")
        : mismatch
          ? t("Versieverschil", "Version mismatch")
          : "";
      const version = esc(versionLabel(layer));
      const fromPackage =
        layer.packageSource &&
        !versions.length &&
        !status &&
        layer.doc.imports.length &&
        layer.doc.imports.every((uri) => embedded.has(uri));
      return `<div class="layer-row" data-index="${i}" data-enabled="${layer.enabled}">
    <input type="checkbox" aria-label="${t("Laag actief", "Layer enabled")} · ${label}" ${layer.enabled ? "checked" : ""} ${locked ? "disabled" : ""}>
    <div class="layer-meta"><button class="layer-file" data-action="info" title="${label}">${chip(model, i)}<span>${label}</span></button>
    ${fromPackage ? "" : `<button class="layer-version" data-action="schema" aria-label="${t("Schema bekijken", "Inspect schema")} · ${label} · ${version} ${status}">${version}${status ? " · " + status : ""}</button>`}
    ${sectionButtons(layer)}</div>
    ${count > 1 ? action("up", t("Omhoog", "Move up"), "down", !i) + action("down", t("Omlaag", "Move down"), "down", i === count - 1) + action("remove", t("Laag verwijderen", "Remove layer"), "x", locked) : ""}
    </div>`;
    })
    .join(
      "",
    )}</div>${count > 1 ? `<div class="hint">${t("De onderste actieve laag heeft voorrang.", "The last enabled layer takes precedence.")}</div>` : ""}`;
  const stack = container.querySelector(".stack")!;
  stack.scrollTop = scroll;
  container.onclick = (e) => {
    const button = (e.target as Element).closest<HTMLElement>("button,input");
    if (!button) return;
    if (button.dataset.action === "package") return info();
    const i = Number(button.closest<HTMLElement>(".layer-row")!.dataset.index);
    const next = [...layers];
    const action = button.dataset.action;
    if (action === "info") return info(i);
    if (action === "schema") return inspect(i);
    if (action === "section") {
      const section = layers[i].packageSource?.sections.find(
        (s) => s.index === Number(button.dataset.section),
      );
      if (section) openSection(layers[i], section);
      return;
    }
    let focus = i;
    if (action === "remove") next.splice(i, 1);
    else if (action === "up" || action === "down") {
      focus = i + (action === "up" ? -1 : 1);
      [next[i], next[focus]] = [next[focus], next[i]];
    } else next[i] = { ...next[i], enabled: !layers[i].enabled };
    update(next);
    const row = container.querySelector<HTMLElement>(
      `[data-index="${Math.min(focus, next.length - 1)}"]`,
    );
    const target = row?.querySelector<HTMLElement>(
      action ? `[data-action="${action}"]:enabled` : "input:enabled",
    );
    (target || row?.querySelector<HTMLElement>(".layer-file"))?.focus({
      preventScroll: true,
    });
    row?.scrollIntoView({ block: "nearest" });
  };
}

function sectionButtons(layer: Layer) {
  const sections = layer.packageSource?.sections;
  if (!sections?.length) return "";
  return `<div class="section-buttons">${sections
    .map((s) => {
      const title = `Section S${s.index} · ${s.count} ${t("bijdragen", "contributions")}`;
      return `<button data-action="section" data-section="${s.index}" aria-label="${title}" title="${title}">S${s.index}<span>${s.count.toLocaleString(getLanguage())}</span></button>`;
    })
    .join("")}</div>`;
}

export function sectionOverview(model: Model) {
  const archives = new Set(
    model.layers.flatMap((l) =>
      l.packageSource ? [l.packageSource.archive] : [],
    ),
  );
  return [...archives]
    .map((archive) => {
      const rows = model.layers
        .map((layer, i) => {
          if (
            layer.packageSource?.archive !== archive ||
            !layer.packageSource.sections.length
          )
            return "";
          return `<div data-package-layer="${i}"><span>${fileLabel(model, i)}</span>${sectionButtons(layer)}</div>`;
        })
        .join("");
      if (!rows) return "";
      return `<div class="section-overview">
      <h3>${esc(archive.name)} · ${t("Experimenteel", "Experimental")}</h3>
      <p>${t("Kies een section om de bijdragen te bekijken.", "Choose a section to inspect its contributions.")}</p>
      ${rows}</div>`;
    })
    .join("");
}

export function packageSummary(layer: Layer) {
  const source = layer.packageSource;
  if (!source) return "";
  const { archive } = source;
  return `<div class="package-summary"><strong>${esc(archive.name)}</strong> · ${t("Experimenteel", "Experimental")}<br>
    ${archive.layers} ${t("lagen", "layers")} · ${archive.sections} sections · ${archive.schemas} ${archive.schemas === 1 ? "schema" : t("schema’s", "schemas")}<br>
    <code>${esc(source.path)}</code> ${source.id === archive.entrypoint ? " · " + t("Startpunt", "Entry point") : ""}</div>`;
}

export function showSection(
  model: Model,
  layer: Layer,
  section: Section,
  modal: (title: string, html: string) => void,
) {
  const { start, count, header, index } = section;
  const search = t(
    "Zoek op naam, pad of attribuut",
    "Search name, path or attribute",
  );
  modal(
    `Section S${index} · ${esc(layerTitle(layer))}`,
    `${packageSummary(layer)}
    <p>${count} ${t("bijdragen", "contributions")} ${count ? `· data[${start}…${start + count - 1}]` : ""}</p>
    <details><summary>${t("Metadata van de section", "Section header")}</summary><pre>${esc(JSON.stringify(header, null, 2))}</pre></details>
    <input id="section-search" type="search" aria-label="${search}" placeholder="${search}">
    <div id="section-items"></div>`,
  );
  const query = document.getElementById("section-search") as HTMLInputElement;
  const list = document.getElementById("section-items")!;
  const items = layer.doc.data.slice(start, start + count).map((raw, i) => {
    const path = String(raw.path);
    const node = layer.enabled && model.nodes.get(path);
    const title = (node && node.title) || path;
    const fields = Object.keys((raw.attributes ?? {}) as object).join(", ");
    const match = [title, path, fields].join(" ").toLowerCase();
    return { i, title, path, fields, match, selectable: !!node };
  });
  const pageSize = 40;
  function render(offset = 0) {
    const term = query.value.trim().toLowerCase();
    const matches = term ? items.filter((n) => n.match.includes(term)) : items;
    list.innerHTML = `<div class="section-page">
      <button id="section-prev" ${offset ? "" : "disabled"}>${t("Vorige", "Previous")}</button>
      <span>${matches.length ? offset + 1 : 0}–${Math.min(matches.length, offset + pageSize)} / ${matches.length}</span>
      <button id="section-next" ${offset + pageSize < matches.length ? "" : "disabled"}>${t("Volgende", "Next")}</button>
    </div><div class="section-results">${matches
      .slice(offset, offset + pageSize)
      .map(
        (n) =>
          `<button ${n.selectable ? `data-path="${esc(n.path)}"` : "disabled"} title="${esc(n.path)}">
      <strong>${esc(n.title)}</strong><small>nodes[${n.i}] · ${esc(n.fields || n.path)}</small></button>`,
      )
      .join("")}</div>`;
    document.getElementById("section-prev")!.onclick = () =>
      render(offset - pageSize);
    document.getElementById("section-next")!.onclick = () =>
      render(offset + pageSize);
  }
  query.oninput = () => render();
  render();
}

export function originButton(
  model: Model,
  node: Item,
  row: Row,
  position: number,
) {
  const history = row.origins;
  if (!history?.length) return "";
  const badge = role(model, node, history[history.length - 1]);
  const { layer, index } = model.entries[history[history.length - 1].entry];
  const section = sectionAt(model.layers[layer], index);
  if (model.layers.length === 1 && !badge && !section) return "";
  const name = esc(layerTitle(model.layers[layer]));
  const address = addressLabel(model.layers[layer], index);
  return `<button class="origin" data-row="${position}" title="${name} · ${address}" aria-label="${t("Herkomst", "Source")} · ${name} · ${address}">${badge}${chip(model, layer)}${section ? `<b>S${section.index}</b>` : ""}<span class="filename">${name}</span>${history.length > 1 ? `<b>+${history.length - 1}</b>` : ""}</button>`;
}

export function originDetails(model: Model, node: Item, row: Row) {
  const history = row.origins!;
  return (
    `<h3>${esc(row.key)}</h3>` +
    history
      .map((o, i) => {
        const { layer, index } = model.entries[o.entry];
        const current = i === history.length - 1;
        return `<div class="origin-value" data-current="${current}">
      <div>${role(model, node, o)}${chip(model, layer)}<strong>${esc(layerTitle(model.layers[layer]))}</strong> <code>${addressLabel(model.layers[layer], index)}</code></div>
      ${model.layers[layer].packageSource ? `<small>${esc(model.layers[layer].packageSource!.archive.name)} · ${esc(model.layers[layer].packageSource!.path)}</small>` : ""}
      <code class="origin-path">${esc(model.entries[o.entry].raw.path)}</code>
      <small>${current ? t("Actuele waarde", "Current value") : t("Overschreven", "Overridden")} · ${esc(versionLabel(model.layers[layer]))}</small>
      <pre>${esc(JSON.stringify(o.value, null, 2))}</pre>
      <button class="ref" data-entry="${o.entry}">${icon("code", 14)}${t("Bekijk bijdrage", "View contribution")}</button>
    </div>`;
      })
      .reverse()
      .join("")
  );
}
