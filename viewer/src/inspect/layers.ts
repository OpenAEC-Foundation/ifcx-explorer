import { role } from "./comparison";
import type { Layer, Model, Row, Item } from "./document";
import { layerVersion, cadUri, schemaUri } from "./document";
import { icon, esc } from "./icons";
import { getLanguage } from "../i18n/language";

const t = (nl: string, en: string) => (getLanguage() === "nl" ? nl : en);
const chip = (i: number) =>
  `<span class="layer-number" data-tone="${i % 5}">${i + 1}</span>`;
export const fileLabel = (model: Model, i: number) =>
  `${i + 1} · ${esc(model.layers[i].name)}`;

export function versionLabel(layer: Layer) {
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
  info: (i: number) => void,
  inspect: (i: number) => void,
) {
  const { layers } = model;
  const count = layers.length;
  const active = layers.filter((l) => l.enabled).length;
  const scroll = container.querySelector(".stack")?.scrollTop || 0;
  container.innerHTML = `<div class="stack">${layers
    .map((layer, i) => {
      const label = esc(layer.name);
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
      return `<div class="layer-row" data-index="${i}" data-enabled="${layer.enabled}">
    <input type="checkbox" aria-label="${t("Laag actief", "Layer enabled")} · ${label}" ${layer.enabled ? "checked" : ""} ${locked ? "disabled" : ""}>
    <div class="layer-meta"><button class="layer-file" data-action="info" title="${label}">${chip(i)}<span>${label}</span></button>
    <button class="layer-version" data-action="schema" aria-label="${t("Schema bekijken", "Inspect schema")} · ${label} · ${version} ${status}">${version}${status ? " · " + status : ""}</button></div>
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
    const i = Number(button.closest<HTMLElement>(".layer-row")!.dataset.index);
    const next = [...layers];
    const action = button.dataset.action;
    if (action === "info") return info(i);
    if (action === "schema") return inspect(i);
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

export function originButton(
  model: Model,
  node: Item,
  row: Row,
  position: number,
) {
  const history = row.origins;
  if (!history?.length) return "";
  const badge = role(model, node, history[history.length - 1]);
  if (model.layers.length === 1 && !badge) return "";
  const { layer, index } = model.entries[history[history.length - 1].entry];
  const name = esc(model.layers[layer].name);
  return `<button class="origin" data-row="${position}" title="${name} · data[${index}]" aria-label="${t("Herkomst", "Source")} · ${name}">${badge}${chip(layer)}<span class="filename">${name}</span>${history.length > 1 ? `<b>+${history.length - 1}</b>` : ""}</button>`;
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
      <div>${role(model, node, o)}${chip(layer)}<strong>${esc(model.layers[layer].name)}</strong> <code>data[${index}]</code></div>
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
