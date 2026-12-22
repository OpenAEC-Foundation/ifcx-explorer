import { readAttribute, studioAttributes, studioSchemaVersion } from "./studio-attributes";
import { renderSelectionContext } from "./selection-context";
import { referenceLabel } from "./reference-label";
import { roomContext, roomDisplayPaths } from "./room-links";
import { renderRoomConnections, renderRoomLink } from "./room-view";
import "./room-links.css";
import {
  environmentalReports,
  renderEnvironmentalReports,
  type EnvironmentalKind,
} from "./environmental-report";
import "./environmental-report.css";
import { renderStructuralReport } from "./structural-report";
import {
  calcSheetChecksFor,
  readCalcSheetDocument,
  renderCalcSheetChecks,
  type CalcSheetDocument,
} from "./calcsheet-check";
import "./calcsheet-check.css";
import "./structural-report.css";
import {
  ui,
  uiText,
  tr,
  referenceTitle,
  getLanguage,
  getLanguagePreference,
  getLocale,
  initializeLanguage,
  languageStorageKey,
  onLanguageChange,
  setLanguagePreference,
  type LanguagePreference,
} from "./i18n";
import { ProjectLoader } from "./project-loader";
import { studioFile, type Studio } from "./studios/adapters";
import { downloadStudio } from "./studios/opener";
import { activityPeriod } from "./activity-period";
import { cptChart } from "./cpt-chart";
import "./style.css";
import "./blueprint.css";
import "./building.css";
import "./view-cube.css";
import { readPackageResponse } from "./package-response";
import { themes, readTheme, saveTheme, type ThemeName } from "./theme";
import { Scene } from "./scene";
import { elementCategory, elementDetails, elementPile, elementRole, isStorey, storeyElevation } from "./model-elements";
import { CadPanel } from "./cad-panel";
import { StudioPanels } from "./studios/panel";
import { studioSelection, type StudioDestination } from "./studios/selection";
import {
  physicalObjects,
  relatedObjects,
  costTotal,
  costItems,
  costLinkTarget,
  compareDrawingLabels,
  drawingCorrespondence,
  drawingSheets,
  drawingTargets,
  label as sourceLabel,
  physicalTarget,
  packageContents,
  projectName,
  projectPresentation,
  selectionFor,
  validateProjection,
  projectIndex,
  filteredObjects,
  selectionAboveCut,
  type Project,
  type Node,
  type DrawingCorrespondence,
} from "./project";
const label = (node: Node) => referenceLabel(project, node);
const preferences = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
};
const browserLanguages = () =>
  navigator.languages?.length ? navigator.languages : [navigator.language];
initializeLanguage(preferences, browserLanguages());
document.documentElement.lang = getLanguage();
const el = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;
const esc = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const num = (n: number) =>
  new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 3 }).format(n);
const euro = (n: number) =>
  new Intl.NumberFormat(getLocale(), {
    style: "currency",
    currency: "EUR",
  }).format(n);
const tabs = [
  ["model", "Overzicht"],
  ["drawing", "Tekeningen"],
  ["spaces", "Ruimten"],
  ["systems", "Installaties"],
  ["foundation", "Fundering"],
  ["checks", "Berekeningen"],
  ["cost", "Begroting"],
  ["planning", "Planning"],
  ["data", "IFCX-gegevens"],
];
el("app").innerHTML =
  ui`<header><div class="brand"><span class="app-brand" aria-label="OpenAEC"><img class="app-mark" src="/blueprint/openaec-symbol-transparent-3x.png" alt="" width="36" height="36" /><span class="brand-wordmark">Open<span>AEC</span></span></span><span class="divider"></span><strong>IFCX Explorer</strong><span class="badge">ALPHA</span></div><div class="header-actions"><button id="settings-open" class="oa-button" aria-haspopup="dialog" aria-controls="settings">Instellingen</button><button id="open" class="oa-button oa-button--primary">Pakket openen</button><input id="file" type="file" accept=".zip" hidden><input id="calcsheet-file" type="file" accept=".ifccalculation,.ifcx,.json" hidden></div></header><dialog id="settings" class="settings-panel" aria-labelledby="settings-title"><div class="settings-heading"><h2 id="settings-title">Instellingen</h2><button id="settings-close" type="button">Sluiten</button></div><div class="settings-fields"><label class="setting-control"><span id="language-label">Taal</span><select id="language" aria-label="Taal"><option value="auto">Automatisch</option><option value="nl">Nederlands</option><option value="en">English</option></select></label><label class="setting-control"><span id="theme-label">Thema</span><select id="theme" aria-label="Thema">${themes.map(([v, n]) => ui`<option value="${v}">${tr(n)}</option>`).join("")}</select></label>
    <div class="setting-control"><span id="studio-schema-label">IFCX-schema van Explorer</span><strong>OpenAEC v${studioSchemaVersion}</strong></div>
  </div></dialog>
<div id="message" role="status">Gebouw laden en controleren…</div><main><aside class="tree"><div class="eyebrow">PROJECT</div><h1 id="project-title">Referentieschool</h1><button id="reference" class="project-switch">Referentiegebouw laden</button><div class="filters"><label><span id="search-label">Zoeken</span><input id="search" placeholder="Naam of IFC-klasse" type="search"></label><label><span id="level-label">Verdieping</span><select id="level"><option value="">Alle verdiepingen</option></select></label><label><span id="category-label">Categorie</span><select id="category"><option value="">Alle categorieën</option></select></label><label><input id="piles" type="checkbox"><span id="piles-label"> Palen zichtbaar</span></label><label><span id="cut-field-label">Horizontale snede</span> <output id="cut-label">uit</output><input id="cut" type="range" min="-2" max="10" step="0.1" value="10" aria-label="Hoogte horizontale snede"></label></div><div id="object-count" class="object-count"></div><div id="objects"></div><div id="tree-pager" class="pager"></div><div class="tree-info"><span class="dot"></span> Eén verbonden project<p>Alle domeinen verwijzen naar dezelfde bouwdelen.</p></div><div id="stats"></div><a id="download" class="download" href="/reference-school.ifcx.zip" download>↓ Voorbeeldpakket downloaden</a></aside>
<section class="workspace"><div class="viewport-wrap"><div class="view-heading"><div><span class="eyebrow">MODEL CENTRAAL</span><h2 id="view-title">OpenAEC Referentieschool</h2></div><div class="view-actions"><button id="frame">Alles in beeld</button><button id="focus">Focus</button><button id="isolate" aria-pressed="false">Isoleren</button></div></div><div id="viewport"></div><div class="viewport-note">Slepen: draaien · scrollen: zoomen · klik: selecteren</div><span class="axis">Z ↑ &nbsp; X → &nbsp; m</span></div><section class="domain"><nav id="tabs" aria-label="Projectdomeinen">${tabs.map(([id, name]) => ui`<button data-tab="${id}" aria-selected="${id === "model"}">${tr(name)}</button>`).join("")}</nav><div id="domain-content"></div></section></section><aside class="inspector"><div class="eyebrow">SELECTIE</div><div id="inspector"></div></aside></main><footer><span id="cad-preload-status" role="status" aria-live="polite"></span><span id="footer-status">Rust / WASM · lokaal laden</span><span id="footer-reference">OpenAEC IFCX-referentie · experimenteel</span>${
    (
      import.meta as ImportMeta & {
        env?: Record<string, string>;
      }
    ).env?.MODE === "publication"
      ? uiText('<a href="/legal/">Bronnen en licenties</a>')
      : ""
  }</footer>`;
let projectTitle = "OpenAEC Referentieschool";
let project: Project | undefined,
  selected = "",
  detail = "",
  tab = "model",
  sheet = "",
  sounding = "",
  treePage = 0,
  costPage = 0,
  selectedCosts = false,
  loadSerial = 0;
let revealCost: ReturnType<typeof costLinkTarget>;
let focusCad = false;
let structuralReportPath: string | undefined;
/** A CalcSheet project opened beside the package; read-only, replaced on every open. */
let calcSheet: { document: CalcSheetDocument; fileName: string } | undefined;
let calculationView: "structure" | EnvironmentalKind = "structure";
let environmentalReportPath: string | undefined;
let studioIntent: StudioDestination | undefined;
const studioReference: Record<Studio, boolean> = {
  calc: false,
  planner: false,
  pile: false,
};
const studioOf = (id: string): Studio | undefined =>
  id === "planning" ? "planner" : id === "cost" ? "calc" : id === "foundation" ? "pile" : undefined;
let unreadable: Studio | undefined;
/** Opens a package on its own data when the Studio of its first tab cannot take it. */
function openReadable(next: Project) {
  if (unreadable) studioReference[unreadable] = false;
  unreadable = undefined;
  const app = studioOf(tab);
  if (!app || studioReference[app]) return;
  try {
    studioFile(app, next);
  } catch {
    studioReference[(unreadable = app)] = true;
  }
}
function studioToolbar(app: Studio): string {
  return ui`<div class="studio-launch"><button data-studio-view="studio" class="oa-button" aria-pressed="${!studioReference[app]}">Studio</button><button data-studio-view="reference" aria-pressed="${studioReference[app]}">Gekoppelde referentiegegevens</button><button id="studio-download" data-studio="${app}">Projectbestand downloaden</button><span id="studio-status" role="status" class="small muted"></span></div>${app === "pile" ? uiText('<p class="warning">TESTPROJECT · 36 bronbelastingen; draagkracht fictief, sonderingsplaatsing indicatief. Paalkopniveau −2 m NAP en kosten aangenomen. Geen funderingsadvies.</p>') : ""}`;
}
function openLinkedStudio(relation: string) {
  if (!project) return;
  const target = studioSelection(project, selected, relation);
  if (!target) return;
  studioReference[target.app] = false;
  studioIntent = target;
  tab = { calc: "cost", planner: "planning", pile: "foundation" }[target.app];
  if (relation === "quantifies" || relation === "costs")
    detail = costLinkTarget(project, selected, relation)?.detail ?? selected;
  render();
}
let activeLoader: ProjectLoader | undefined;
let pendingLoader: ProjectLoader | undefined;
const scene = new Scene(el("viewport"), select);
const cadHost = document.createElement("div");
cadHost.id = "cad-panel";
cadHost.hidden = true;
el("domain-content").after(cadHost);
const cadPanel = new CadPanel(
  cadHost,
  (path, fromCad) => {
    select(path, fromCad);
    if (fromCad && project) cadPanel.setContext(project, selected, sheet);
  },
  (nextSheet) => changeSheet(nextSheet, true),
);
const drawingEvidenceHost = document.createElement("details");
drawingEvidenceHost.id = "drawing-evidence";
drawingEvidenceHost.hidden = true;
const drawingEvidenceTitle = document.createElement("summary");
const drawingEvidenceBody = document.createElement("div");
drawingEvidenceHost.append(drawingEvidenceTitle, drawingEvidenceBody);
cadHost.after(drawingEvidenceHost);
const studioHost = document.createElement("div");
studioHost.id = "studio-panels";
studioHost.hidden = true;
drawingEvidenceHost.after(studioHost);
const studioPanels = new StudioPanels(studioHost);
document
  .querySelectorAll(".view-actions button")
  .forEach((b) => b.classList.add("oa-button", "oa-button--compact"));
const nodes = (key: string) =>
  project ? (projectIndex(project).byAttribute.get(key) ?? []) : [];
const related = (relation: string) =>
  project ? relatedObjects(project, selected, relation) : [];
const empty = (text: string) => ui`<p class="empty">${esc(text)}</p>`;
let lastNotice: () => string = () => tr("Gebouw laden en controleren…");
function notice(text: () => string, error = false) {
  lastNotice = text;
  el("message").textContent = text();
  el("message").className = error ? "error" : "";
}
function filter() {
  return {
    storey: el<HTMLSelectElement>("level").value,
    category: el<HTMLSelectElement>("category").value,
    query: el<HTMLInputElement>("search").value,
    foundation: el<HTMLInputElement>("piles").checked,
  };
}
let visibleCache:
  | { project: Project; filter: ReturnType<typeof filter>; locale: string; list: Node[] }
  | undefined;
function visible() {
  if (!project) return [];
  const filters = filter();
  const locale = getLocale();
  if (
    visibleCache?.project === project &&
    visibleCache.locale === locale &&
    visibleCache.filter.storey === filters.storey &&
    visibleCache.filter.category === filters.category &&
    visibleCache.filter.query === filters.query &&
    visibleCache.filter.foundation === filters.foundation
  ) return visibleCache.list;
  const query = filters.query.trim().toLocaleLowerCase(locale);
  const list = drawingOnly()
    ? drawingSheets(project, locale).filter((n) =>
        label(n).toLocaleLowerCase(locale).includes(query),
      )
    : filteredObjects(project, filters);
  visibleCache = { project, filter: filters, locale, list };
  return list;
}
function drawingOnly() {
  return !!project && !physicalObjects(project).length && nodes("openaec::drawing").length > 0;
}
function changeSheet(nextSheet: string, skipCad = false) {
  sheet = nextSheet;
  if (drawingOnly()) {
    selected = detail = sheet;
    render(skipCad);
  } else renderDomain(skipCad);
}
function applyFilters(frame = false) {
  if (!project) return;
  if (drawingOnly()) {
    scene.select(selected);
    renderTree();
    return;
  }
  const cut = Number(el<HTMLInputElement>("cut").value);
  el("cut-label").textContent = cut >= 10 ? tr("uit") : ui`${num(cut)} m`;
  scene.filter(
    roomDisplayPaths(
      project,
      selected,
      visible().map((n) => n.path),
      {
        storey: el<HTMLSelectElement>("level").value,
        category: el<HTMLSelectElement>("category").value,
        query: el<HTMLInputElement>("search").value,
      },
    ),
    cut >= 10 ? undefined : cut,
    selected,
  );
  if (frame) scene.frame();
  renderTree();
}
function clearSelection() {
  if (!project) return;
  selected = "";
  detail = "";
  environmentalReportPath = undefined;
  structuralReportPath = undefined;
  selectedCosts = false;
  revealCost = undefined;
  studioIntent = undefined;
  scene.isolated = false;
  el("isolate").setAttribute("aria-pressed", "false");
  applyFilters();
  render();
}
function select(path: string, skipCad = false, detailPath = path) {
  if (path === "") {
    clearSelection();
    return;
  }
  if (!project || !project.nodes[path]) return;
  if (drawingOnly() && project.nodes[path].attributes["openaec::drawing"]) {
    tab = "drawing";
    changeSheet(path, skipCad);
    return;
  }
  environmentalReportPath = undefined;
  selected = selectionFor(project, path, selected);
  detail = detailPath;
  const cut = Number(el<HTMLInputElement>("cut").value);
  if (cut < 10 && selectionAboveCut(project, selected, cut)) {
    el<HTMLInputElement>("cut").value = "10";
    applyFilters();
  }
  if (
    physicalTarget(project, path) &&
    !visible().some((n) => n.path === selected)
  ) {
    el<HTMLSelectElement>("level").value = "";
    el<HTMLSelectElement>("category").value = "";
    el<HTMLInputElement>("search").value = "";
    if (elementPile(project.nodes[selected]))
      el<HTMLInputElement>("piles").checked = true;
    applyFilters();
  }
  const n = project.nodes[path];
  const roomLink = projectIndex(project).outgoing.get(path)?.find(
    (l) =>
      l.relation === "annotates" &&
      project!.nodes[l.target]?.attributes["openaec::space"],
  );
  if (roomLink) {
    el<HTMLSelectElement>("level").value =
      project.nodes[roomLink.target].attributes["openaec::space"].storey;
    applyFilters(true);
  }
  if (project.nodes[selected]?.attributes["openaec::space"]) {
    const context = roomContext(project, selected);
    if (!context) {
      scene.isolated = false;
      el("isolate").setAttribute("aria-pressed", "false");
    }
    el<HTMLInputElement>("search").value = "";
    el<HTMLSelectElement>("category").value = "";
    const height =
      project.nodes[project.nodes[selected].attributes["openaec::space"].storey]
        ?.attributes["openaec::spatial"]?.elevationM ?? 0;
    el<HTMLInputElement>("cut").value = String(context ? height + 2.4 : 10);
    const level = project.nodes[selected].attributes["openaec::space"].storey;
    el<HTMLSelectElement>("level").value = level;
    applyFilters(!context);
  }
  if (readAttribute(n, studioAttributes.cptProfile)) sounding = path;
  scene.select(selected);
  if (roomContext(project, selected)) scene.frame(selected);
  render(skipCad);
}
function renderTree() {
  if (!project) return;
  const list = visible();
  const max = Math.max(0, Math.ceil(list.length / 60) - 1);
  treePage = Math.min(treePage, max);
  const drawings = drawingOnly();
  el("object-count").textContent = drawings
    ? ui`${list.length} ${tr(list.length === 1 ? "tekenblad" : "tekenbladen")}`
    : ui`${list.length} van ${physicalObjects(project).length} bouwdelen · pagina ${treePage + 1}/${max + 1}`;
  el("objects").innerHTML =
    list
      .slice(treePage * 60, treePage * 60 + 60)
      .map(
        (n) =>
          ui`<button class="object ${n.path === selected ? "selected" : ""}" data-select="${esc(n.path)}"><span class="object-icon">◇</span><span>${esc(label(n))}<small>${esc(drawings ? tr("Tekenblad") : n.attributes["bsi::ifc::class"]?.code ?? "Object")} ${elementRole(n) === "assembly" ? uiText("· samenstelling") : ""}</small></span><span class="chevron">›</span></button>`,
      )
      .join("") || empty(tr(drawings ? "Geen tekenbladen gevonden." : "Geen bouwdelen bij deze filters."));
  el("tree-pager").innerHTML =
    list.length > 60
      ? ui`<button data-tree-page="-1" ${treePage === 0 ? "disabled" : ""}>Vorige</button><button data-tree-page="1" ${treePage === max ? "disabled" : ""}>Volgende</button>`
      : "";
}
function jsonSummary(n: Node) {
  const attributes = { ...n.attributes };
  if (attributes["openaec::cadPreview"])
    attributes["openaec::cadPreview"] = {
      ...attributes["openaec::cadPreview"],
      data: tr("DXF-cache ingekort in inspectie"),
      mappings: ui`${attributes["openaec::cadPreview"].mappings.length} gecontroleerde objectkoppelingen`,
    };
  const mesh = attributes["usd::usdgeom::mesh"];
  if (mesh)
    attributes["usd::usdgeom::mesh"] = {
      points: mesh.points.length,
      triangles: mesh.faceVertexIndices.length / 3,
      note: tr("Geometrie ingekort in inspectie; volledige waarden in pakket."),
    };
  for (const key of [studioAttributes.cptProfile, "openaec::sounding"])
    if (attributes[key])
      attributes[key] = {
        ...attributes[key],
        samples: ui`${attributes[key].samples.length} meetregels; zie grafiek of pakket`,
      };
  return JSON.stringify(
    { path: n.path, attributes, children: n.children, inherits: n.inherits },
    null,
    2,
  );
}
const correspondenceLabels: Record<DrawingCorrespondence["kind"], string> = {
  difference: "Gemeten verschil",
  alternatives: "Meerdere kandidaten",
  "model-parts": "Eén contour, meerdere IFC-delen",
  "drawing-part": "Getekend deel van een IFC-geheel",
};
const correspondenceCounts: Record<
  DrawingCorrespondence["kind"],
  [string, string]
> = {
  "drawing-part": ["getekend deel", "getekende delen"],
  "model-parts": [
    "contour met meerdere IFC-delen",
    "contouren met meerdere IFC-delen",
  ],
  difference: ["gemeten verschil", "gemeten verschillen"],
  alternatives: [
    "contour met meerdere kandidaten",
    "contouren met meerdere kandidaten",
  ],
};
function hasDrawingEvidence(p: Project, entities: string[]) {
  return entities.some((path) => drawingCorrespondence(p, path));
}
function drawingChoices() {
  const current = project!;
  const locale = getLocale();
  return drawingTargets(current, selected)
    .sort((a, b) => compareDrawingLabels(current.nodes[a.sheet], current.nodes[b.sheet], locale))
    .map(
      (target) =>
        ui`<button data-drawing-sheet="${esc(target.sheet)}"><span>${esc(referenceTitle(label(current.nodes[target.sheet])))}</span><small>${target.entities.length} CAD-objecten${hasDrawingEvidence(current, target.entities) ? ` · ${tr("Met toelichting")}` : ""}</small></button>`,
    )
    .join("");
}
function openDrawing(target: string, cad = selected) {
  if (
    !project ||
    !drawingTargets(project, selected).some((t) => t.sheet === target)
  )
    return;
  sheet = target;
  detail = cad;
  tab = "drawing";
  focusCad = true;
  render();
}
function renderDrawingEvidence(p: Project) {
  const exact =
    p.nodes[detail]?.attributes["openaec::drawingRef"] === sheet &&
    drawingCorrespondence(p, detail);
  const entities = exact
    ? [detail]
    : (drawingTargets(p, selected).find((t) => t.sheet === sheet)?.entities ??
      []);
  const entries = entities.flatMap((path) => {
    const evidence = drawingCorrespondence(p, path);
    return evidence ? [{ path, evidence }] : [];
  });
  if (!entries.length || drawingEvidenceHost.dataset.sheet !== sheet)
    drawingEvidenceHost.open = false;
  drawingEvidenceHost.dataset.sheet = sheet;
  drawingEvidenceHost.hidden = !entries.length;
  drawingEvidenceTitle.textContent = tr(
    "Onderdelen, kandidaten en meetdetails",
  );
  drawingEvidenceBody.innerHTML = entries
    .map(
      ({ path, evidence }) =>
        ui`<article><h3>${tr(correspondenceLabels[evidence.kind])}</h3><small>DWG ${evidence.sourceHandle} · ${evidence.candidates.length} ${tr(evidence.candidates.length === 1 ? "bouwdeel" : "bouwdelen")}</small><p>${esc(evidence.reason)}</p>${exact ? "" : ui`<button type="button" data-drawing-sheet="${esc(sheet)}" data-drawing-entity="${esc(path)}">Toon contour op blad ↗</button>`}<ul>${evidence.candidates
          .map(
            ({ target, note }) =>
              ui`<li><button type="button" data-correspondence-model="${esc(target)}" data-drawing-entity="${esc(path)}" ${target === selected ? 'aria-current="true"' : ""}>${esc(label(p.nodes[target]))} ↗</button>${note ? ui`<small>${esc(note)}</small>` : ""}</li>`,
          )
          .join("")}</ul></article>`,
    )
    .join("");
  if (!entries.length) return "";
  const counts = new Map<DrawingCorrespondence["kind"], number>();
  for (const { evidence } of entries)
    counts.set(evidence.kind, (counts.get(evidence.kind) ?? 0) + 1);
  const summary = (
    Object.keys(correspondenceCounts) as DrawingCorrespondence["kind"][]
  )
    .flatMap((kind) => {
      const count = counts.get(kind);
      return count
        ? [`${count} ${tr(correspondenceCounts[kind][count === 1 ? 0 : 1])}`]
        : [];
    })
    .join(" · ");
  return ui`<div class="drawing-evidence-summary"><strong>Tekeningkoppelingen</strong><span>${esc(summary)}</span><button type="button" id="drawing-evidence-jump" aria-controls="drawing-evidence">Bekijk details ↓</button></div>`;
}
function render(skipCad = false, refreshStudio = true) {
  if (!project) return;
  el<HTMLButtonElement>("focus").disabled = !selected;
  el<HTMLButtonElement>("isolate").disabled =
    !selected ||
    (!!project.nodes[selected]?.attributes["openaec::space"] &&
      !roomContext(project, selected));
  renderTree();
  const n = project.nodes[selected],
    d = project.nodes[detail] ?? n;
  if (!n) {
    el("inspector").innerHTML =
      `<p class="muted empty-selection">${getLanguage() === "nl" ? "Geen selectie. Kies een bouwdeel of ruimte." : "No selection. Choose a component or room."}</p>`;
  } else {
    const a = n.attributes,
      m = a["openaec::member"],
      e = elementDetails(project, n);
    const rows: [string, unknown][] = [
      [tr("IFC-klasse"), a["bsi::ifc::class"]?.code],
    ];
    if (m)
      rows.push(
        [tr("Profiel"), m.profile],
        [tr("Lengte"), ui`${num(m.lengthMm)} mm`],
        [tr("Profielmassa"), ui`${num(m.massKgPerM)} kg/m`],
      );
    if (e)
      rows.push(
        [tr("Bronklasse"), e.sourceClass],
        [tr("Categorie"), e.category && tr(e.category)],
        [tr("Verdieping"), e.storey && label(project.nodes[e.storey])],
        [tr("Bouwfase"), e.phase],
        [tr("Rol"), e.role],
        [
          "Type",
          e.type ? label(project.nodes[e.type]) : tr("Niet beschikbaar"),
        ],
        [
          tr("Materialen"),
          (e.materials ?? [])
            .map((r: string) => label(project!.nodes[r]))
            .join(", ") || tr("Niet beschikbaar"),
        ],
      );
    if (a["openaec::space"])
      rows.push(
        [tr("Ruimte"), a["openaec::space"].number],
        [tr("Verdieping"), label(project.nodes[a["openaec::space"].storey])],
        [
          getLanguage() === "nl" ? "Bronoppervlakte" : "Source area",
          `${num(a["openaec::space"].areaM2)} m²`,
        ],
      );
    if (label(n) !== sourceLabel(n))
      rows.push([
        getLanguage() === "nl" ? "Bronnaam" : "Source name",
        sourceLabel(n),
      ]);
    const qty = related("quantifies")[0]?.attributes["openaec::quantity"];
    if (qty) rows.push([tr("Hoeveelheid"), ui`${num(qty.value)} ${qty.unit}`]);
    const primaryKeys = new Set([
      tr("IFC-klasse"),
      tr("Categorie"),
      tr("Verdieping"),
      tr("Profiel"),
      tr("Lengte"),
      tr("Profielmassa"),
      tr("Ruimte"),
      getLanguage() === "nl" ? "Bronoppervlakte" : "Source area",
      tr("Hoeveelheid"),
    ]);
    const primaryRows = rows.filter(([key]) => primaryKeys.has(key));
    const sourceRows = rows.filter(([key]) => !primaryKeys.has(key));
    el("inspector").innerHTML =
      ui`<h2>${esc(label(n))}</h2><span class="status derived">${esc(a["openaec::provenance"]?.status ?? tr("Projectgegeven"))}</span><dl>${primaryRows.map(([key, value]) => ui`<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join("")}</dl><h3>Verbonden gegevens</h3><div class="connections">${[
        ["depicts", tr("Tekening"), "drawing"],
        ["room", tr("Ruimte"), "spaces"],
        ["analyses", tr("Rekenstaven"), "checks"],
        ["sourceCheck", tr("Broncontrole"), "checks"],
        ["reports", tr("Rekenrapport"), "checks"],
        ["calculates", tr("Formules"), "checks"],
        ["quantifies", tr("Hoeveelheid"), "cost"],
        ["costs", tr("Kostenpost"), "cost"],
        ["schedules", tr("Activiteiten"), "planning"],
      ]
        .map(([r, name, t]) => {
          if (r === "room") return renderRoomLink(project!, selected);
          let count = related(r).length;
          if (r === "sourceCheck") count += related("checks").length;
          if (r === "depicts") {
            const targets = drawingTargets(project!, selected);
            if (targets.length > 1)
              return ui`<details class="connection-choices"><summary><span>${tr(name)}</span><b>${targets.length}</b><span>⌄</span></summary><div>${drawingChoices()}</div></details>`;
            return ui`<button data-drawing-sheet="${esc(targets[0]?.sheet ?? "")}" ${targets.length ? "" : "disabled"}><span>${tr(name)}${targets[0] && hasDrawingEvidence(project!, targets[0].entities) ? ` · ${tr("Met toelichting")}` : ""}</span><b>${targets.length}</b><span>↗</span></button>`;
          }
          return ui`<button data-domain="${t}" ${["quantifies", "costs", "schedules"].includes(r) ? ui`data-studio-relation="${r}" ${count ? "" : "disabled"}` : ""}><span>${tr(name)}</span><b>${count}</b><span>↗</span></button>`;
        })
        .join(
          "",
        )}${studioSelection(project!, selected, "pile") ? uiText('<button data-studio-relation="pile"><span>Paal in Pile Plan</span><b>1</b><span>↗</span></button>') : ""}</div><details class="source-details"><summary>${getLanguage() === "nl" ? "Brongegevens en technische details" : "Source data and technical details"}</summary><code class="path">${esc(n.path)}</code><dl>${sourceRows.map(([key, value]) => ui`<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join("")}</dl><h3>Herkomst</h3><p class="small muted">${esc(a["openaec::provenance"]?.note)}</p>${a["openaec::provenance"]?.source ? ui`<button data-select="${esc(a["openaec::provenance"].source)}" data-domain="data">Bronregistratie ↗</button>` : ""}${d.path !== n.path ? ui`<div class="detail"><h3>${esc(label(d))}</h3><code class="path">${esc(d.path)}</code><pre>${esc(jsonSummary(d))}</pre></div>` : ""}</details>`;
    el("inspector").insertAdjacentHTML(
      "beforeend",
      renderRoomConnections(project, selected),
    );
  }
  const drawings = drawingOnly();
  const drawingCount = drawings ? nodes("openaec::drawing").length : 0;
  el("stats").innerHTML = drawings
    ? ui`<div><strong>${drawingCount}</strong> ${tr(drawingCount === 1 ? "tekenblad" : "tekenbladen")}</div><div><strong>${project.documents.length}</strong> IFCX-documenten</div>`
    : ui`<div><strong>${physicalObjects(project).length}</strong> bouwdelen</div><div><strong>${project.documents.length}</strong> IFCX-documenten</div><div><strong>${project.links.length}</strong> relaties</div>`;
  document.querySelector<HTMLElement>(".tree-info")!.innerHTML = drawings
    ? uiText('<span class="dot"></span> Eén verbonden dossier<p>Tekeningen en hun oorspronkelijke bronnen.</p>')
    : uiText('<span class="dot"></span> Eén verbonden project<p>Alle domeinen verwijzen naar dezelfde bouwdelen.</p>');
  document
    .querySelectorAll<HTMLElement>("[data-tab]")
    .forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.tab === tab)),
    );
  renderDomain(skipCad, refreshStudio);
  el("footer-status").textContent =
    ui`${Object.keys(project.nodes).length} nodes · ${project.warnings.length} laadmeldingen · offline gecontroleerd`;
}
function cards(list: Node[], body: (n: Node) => string) {
  return list.length
    ? list
        .map(
          (n) =>
            ui`<button class="card" data-select="${esc(n.path)}"><span class="card-title">${esc(label(n))}</span>${body(n)}<span class="small muted">Open gekoppeld gegeven ↗</span></button>`,
        )
        .join("")
    : empty(tr("Geen gekoppelde gegevens voor dit bouwdeel."));
}
function cadDiagram() {
  const lines = [
    ...nodes("ifccad::geom::lineSegment"),
    ...nodes("ifccad::geom::planarPolyline"),
  ].filter((n) => !sheet || n.attributes["openaec::drawingRef"] === sheet);
  if (!lines.length) return empty(tr("Geen snijcontouren op dit blad."));
  const points = (n: Node): number[][] => {
    const p = n.attributes["ifccad::geom::planarPolyline"];
    return p
      ? [...p.vertices]
      : [
          n.attributes["ifccad::geom::lineSegment"].start,
          n.attributes["ifccad::geom::lineSegment"].end,
        ];
  };
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const n of lines)
    for (const p of points(n)) {
      minX = Math.min(minX, p[0]);
      maxX = Math.max(maxX, p[0]);
      minY = Math.min(minY, -p[1]);
      maxY = Math.max(maxY, -p[1]);
    }
  const margin = Math.max(maxX - minX, maxY - minY, 1) * 0.04;
  return ui`<svg class="diagram cad" viewBox="${minX - margin} ${minY - margin} ${maxX - minX + 2 * margin} ${maxY - minY + 2 * margin}" role="img" aria-label="IFCCAD lijnprojectie">${lines
    .map((n) => {
      const p = points(n);
      const closed = n.attributes["ifccad::geom::planarPolyline"]?.closed;
      if (closed) p.push(p[0]);
      return ui`<g data-select="${esc(n.path)}" tabindex="0" role="button" aria-label="Snijcontour"><polyline fill="none" points="${p.map((p) => ui`${p[0]},${-p[1]}`).join(" ")}" class="diagram-line ${physicalTarget(project!, n.path) === selected ? "active" : ""}"/></g>`;
    })
    .join("")}</svg>`;
}
function heading(title: string, status = "") {
  return ui`<div class="section-heading"><h2>${esc(title)}</h2>${status ? ui`<span class="status">${esc(status)}</span>` : ""}</div>`;
}
/** Open control and the saved CalcSheet checks linked to the selection. */
function calcSheetPanel(): string {
  const nl = getLanguage() !== "en";
  const open = `<div class="domain-tools"><button id="calcsheet-open">${calcSheet ? (nl ? "CalcSheet-berekening opnieuw laden" : "Reload CalcSheet calculation") : nl ? "CalcSheet-berekening openen" : "Open CalcSheet calculation"}</button></div>`;
  if (!calcSheet || !project?.nodes[selected]) return open;
  return (
    open +
    renderCalcSheetChecks(
      calcSheetChecksFor(calcSheet.document, selected),
      calcSheet.fileName,
    )
  );
}
function renderDomain(skipCad = false, refreshStudio = true) {
  if (!project) return;
  let html = "";
  const building = physicalObjects(project).some((n) => elementRole(n));
  if (tab === "model")
    html =
      heading(
        building
          ? tr("Eén gebouw, verbonden disciplines")
          : tr("Entree · verbonden voorbeeld"),
        ui`${project.documents.length} documenten`,
      ) +
      ui`<p class="muted intro">Selecteer een bouwdeel en volg dezelfde identiteit naar tekeningen, hoeveelheden, begroting, planning en berekeningen.</p><div class="coverage-grid">${[
        [physicalObjects(project).length, tr("Bouwdelen")],
        [nodes("openaec::space").length, tr("Bronruimten")],
        [nodes("openaec::system").length, tr("Bronsystemen")],
        [projectIndex(project).piles.length, tr("Palen")],
      ]
        .map(([v, n]) => ui`<div><strong>${v}</strong>${n}</div>`)
        .join("")}</div><div class="summary-grid">${[
        [
          "drawing",
          tr("Tekeningen"),
          ui`${nodes("openaec::drawing").length} IFCCAD-bladen`,
        ],
        ["cost", tr("Voorbeeldbegroting"), euro(costTotal(project))],
        [
          "planning",
          "Planning",
          ui`${nodes(studioAttributes.activity).length} werkpakketten`,
        ],
        [
          "foundation",
          tr("Ondergrond"),
          ui`${nodes(studioAttributes.cptProfile).length} sonderingen`,
        ],
      ]
        .map(
          ([id, name, value]) =>
            ui`<button data-domain="${id}"><span>${tr(name)}</span><strong>${value}</strong><small>Open gekoppelde gegevens ↗</small></button>`,
        )
        .join(
          "",
        )}</div><p class="small muted">${building ? tr("De volledige beschikbare brongeometrie: architectuur, constructie, installaties en fundering. Ruimten zijn bronannotaties zonder verzonnen grenzen.") : tr("Een gecureerd model uit het geopende pakket.")} Tarieven, werkdatums en eigengewichtformules zijn illustratief. Constructieve bronresultaten zijn geregistreerd, niet herberekend of automatisch geldig verklaard voor het gebouwmodel.</p>`;
  if (tab === "drawing") {
    const drawings = drawingOnly();
    const sheets = drawingSheets(project, getLocale());
    const linkedSheets = drawings ? [] : drawingTargets(project, selected);
    const rich = project.cadSources?.[sheet]?.rich;
    const report =
      project.nodes[sheet]?.attributes["openaec::annotation"]?.report;
    const hasSheetCounts = [
      report?.technicalViewports,
      report?.inventory?.linearDimensions,
      report?.inventory?.angularDimensions,
      report?.distinctModelObjects,
    ].every((value) => Number.isSafeInteger(value) && value >= 0);
    const sourceDescription = hasSheetCounts
      ? ui`${referenceTitle(label(project.nodes[sheet]))}: ${report.technicalViewports} oorspronkelijke tekenvensters, ${report.inventory.linearDimensions} lineaire en ${report.inventory.angularDimensions} hoekmaten; ${report.distinctModelObjects} gekoppelde modelobjecten. Oorspronkelijke technische broninhoud met eigen OpenAEC-bladopmaak. Broncoördinaten in mm; vensters behouden hun eigen schaal. Klik een CAD-object voor brongegevens en bewezen modelkoppelingen.`
      : sheet === "/cad/d1" && report?.inventory?.sourceDimensions === 116
        ? tr(
            "BP-21: oorspronkelijke maatvoering, stramienen, ruimteteksten en symbolen. Tekening in broncoördinaten (mm), gecontroleerd gekoppeld aan het IFC-model. Papierweergave BG-01 op 1:50. Klik een CAD-object voor brongegevens en beschikbare modelkoppelingen.",
          )
        : project.nodes[sheet]
          ? ui`${referenceTitle(label(project.nodes[sheet]))}: ${drawings ? tr("IFCX-tekening in broncoördinaten. Klik een CAD-object voor brongegevens.") : tr("native IFCX-tekening in broncoördinaten. Klik een CAD-object voor beschikbare modelkoppelingen.")}`
          : "";
    html =
      heading(
        tr(drawings ? "Tekeningen" : "Tekeningen · dezelfde bouwdelen"),
        rich ? tr("Brontekening · mm") : tr("Afgeleid · mm"),
      ) +
      (sheets.length
        ? ui`<div class="domain-tools"><label>Tekenblad<select id="sheet">${sheets.map((n) => ui`<option value="${esc(n.path)}" ${n.path === sheet ? "selected" : ""}>${esc(referenceTitle(label(n)))}</option>`).join("")}</select></label>${drawings ? "" : linkedSheets.length > 1 ? ui`<details class="drawing-choices"><summary>Bladen bij selectie (${linkedSheets.length})</summary><div>${drawingChoices()}</div></details>` : ui`<button id="selection-sheet" ${linkedSheets.length ? "" : "disabled"}>Blad bij selectie</button>`}</div>`
        : "") +
      (project.cadSources?.[sheet]?.rich ? "" : cadDiagram()) +
      ui`<p class="small muted">${rich ? esc(sourceDescription) : building ? tr("Werkelijke driehoeksdoorsneden uit het gebouwmodel. De horizontale snijhoogten zijn 1,20 / 4,52 / 7,10 / 8,76 m; verticale sneden X=15 m en Y=−30 m. Klik een lijn voor het bouwdeel.") : tr("Lijnprojectie uit het geopende pakket.")}</p>` +
      renderDrawingEvidence(project);
  }
  if (tab === "checks") {
    const checks = [...related("checks"), ...related("sourceCheck")];
    html =
      heading(
        tr("Berekeningen en geregistreerde resultaten"),
        tr("Geen actieve normtoets"),
      ) +
      ui`<h3>Bij geselecteerd bouwdeel</h3><div class="cards">${cards(
        checks,
        (n) => {
          const c = n.attributes["openaec::calculation"];
          return ui`<strong>Bron-UC ${num(c.unityCheck)}</strong><span>${esc(c.method)}</span><span>${esc(n.attributes["openaec::assessment"]?.note ?? tr("Geregistreerd bronresultaat."))}</span>`;
        },
      )}${cards(related("calculates"), (n) => {
        const f = n.attributes["openaec::formula"];
        return ui`<strong>${num(f.value)} ${esc(f.unit)}</strong><span>${esc(f.expression)}</span><span>${esc(f.assumption)}</span>`;
      })}</div><h3>Bronraamwerk · dossier</h3><div class="cards">${cards(nodes("openaec::calculation"), (n) => ui`<strong>Bron-UC ${num(n.attributes["openaec::calculation"].unityCheck)}</strong><span>${esc(n.attributes["openaec::assessment"]?.status ?? "source-result")}</span>`)}${cards(
        nodes("openaec::result"),
        (n) => {
          const r = n.attributes["openaec::result"];
          return ui`<strong>${num(r.value)} ${esc(r.unit)}</strong><span>Combinatie ${esc(r.combination)}</span>`;
        },
      )}</div><p class="small muted">Eigengewichtformules gebruiken een aangenomen 25 kN/m³. Het bronraamwerk is een 2D-idealisatie met afwijkende lengten en richtingen: de objectkoppeling vraagt controle en bewijst geen geldige gebouwtoets.</p>`;
  }
  if (
    tab === "checks" &&
    (nodes("openaec::structuralReport").length ||
      nodes("openaec::structuralSourceReport").length)
  ) {
    html = renderStructuralReport(project, selected, structuralReportPath);
    if (tab === "checks" && related("calculates").length)
      html += `<h3>${tr("Illustratief eigengewicht")}</h3><div class="cards">${cards(
        related("calculates"),
        (n) => {
          const f = n.attributes["openaec::formula"];
          return `<strong>${num(f.value)} ${esc(f.unit)}</strong><span>${esc(f.expression)}</span><span>${esc(f.assumption)}</span>`;
        },
      )}</div>`;
  }
  if (tab === "checks") html = calcSheetPanel() + html;
  if (tab === "checks" && environmentalReports(project).length) {
    const categories = `<nav class="calculation-categories" aria-label="${getLanguage() === "nl" ? "Soort berekening" : "Calculation type"}">${(
      [
        ["structure", getLanguage() === "nl" ? "Constructie" : "Structure"],
        ["daylight", getLanguage() === "nl" ? "Daglicht" : "Daylight"],
        ["ventilation", getLanguage() === "nl" ? "Ventilatie" : "Ventilation"],
      ] as const
    )
      .map(
        ([kind, title]) =>
          `<button data-calculation-view="${kind}" aria-selected="${calculationView === kind}">${title}</button>`,
      )
      .join("")}</nav>`;
    html =
      categories +
      (calculationView === "structure"
        ? html
        : renderEnvironmentalReports(
            project,
            calculationView,
            selected,
            environmentalReportPath,
          ));
  }
  if (tab === "cost") {
    const all = costItems(project);
    const rows = selectedCosts
      ? all.filter((n) => physicalTarget(project!, n.path) === selected)
      : all;
    costPage = Math.min(costPage, Math.max(0, Math.ceil(rows.length / 80) - 1));
    html =
      heading(
        tr("Hoeveelheden en voorbeeldbegroting"),
        tr("Fictieve tarieven"),
      ) +
      (project.nodes[detail]?.attributes["openaec::quantity"] &&
      !related("costs").some(
        (n) =>
          (readAttribute(n, studioAttributes.costItem) ?? readAttribute(n, studioAttributes.estimateItem))
            .quantity === detail,
      )
        ? ui`<div class="unpriced-quantity" data-quantity-path="${esc(detail)}" tabindex="-1"><strong>${esc(label(project.nodes[selected]))} · hoeveelheid</strong><p>${num(project.nodes[detail].attributes["openaec::quantity"].value)} ${esc(project.nodes[detail].attributes["openaec::quantity"].unit)}</p><p class="small muted">${esc(project.nodes[detail].attributes["openaec::quantity"].formula)} · Geen gekoppelde kostenpost.</p></div>`
        : "") +
      ui`<div class="domain-tools"><label><input id="selected-costs" type="checkbox" ${selectedCosts ? "checked" : ""}> Alleen geselecteerd bouwdeel</label><span>${rows.length} posten · pagina ${costPage + 1}/${Math.max(1, Math.ceil(rows.length / 80))}</span><button data-cost-page="-1" ${costPage === 0 ? "disabled" : ""}>Vorige</button><button data-cost-page="1" ${(costPage + 1) * 80 >= rows.length ? "disabled" : ""}>Volgende</button></div><div class="table-wrap"><table><thead><tr><th>Bouwdeel</th><th>Hoeveelheid</th><th>Tarief</th><th>Bedrag</th></tr></thead><tbody>${rows
        .slice(costPage * 80, costPage * 80 + 80)
        .map((n) => {
          const c =
              readAttribute(n, studioAttributes.estimateItem) ??
              readAttribute(n, studioAttributes.costItem),
            q = project!.nodes[c.quantity].attributes["openaec::quantity"],
            target = physicalTarget(project!, n.path);
          return ui`<tr data-select="${esc(n.path)}" data-cost-path="${esc(n.path)}" tabindex="0" class="${(target ?? n.path) === selected ? "selected-row" : ""}"><td><button data-select="${esc(n.path)}">${esc(label(target ? project!.nodes[target] : n))} ↗</button></td><td data-quantity-path="${esc(c.quantity)}" tabindex="-1" class="${detail === c.quantity ? "selected-quantity" : ""}">${num(q.value)} ${esc(q.unit)}</td><td>${euro(c.rate ?? c.rateEurPerKg)} / ${esc(q.unit)}</td><td>${euro(c.total ?? c.totalEur)}</td></tr>`;
        })
        .join(
          "",
        )}</tbody><tfoot><tr><th colspan="3">Totaal voorbeeld · hele project</th><td>${euro(costTotal(project))}</td></tr></tfoot></table></div><p class="small muted cost-note">Gesloten vormen leveren een geometrisch volume; installaties, deuren, ramen en niet gesloten vormen een telling. Samenstellingen worden niet bovenop hun kinderen begroot; bekende bestaande delen zijn uitgesloten. Tarieven zijn fictief en verschillen per categorie en eenheid. Dit totaal is geen begroting van de opdrachtgever en bevat geen volledige bouwkostenraming.</p>`;
  }
  if (tab === "planning")
    html =
      heading(tr("Werkpakketten per bouwdeel"), tr("Voorbeelddatums")) +
      ui`<div class="timeline">${(related("schedules").length
        ? related("schedules")
        : nodes(studioAttributes.activity)
      )
        .map((n) => {
          const { text, exclusiveDate } = activityPeriod(readAttribute(n, studioAttributes.activity));
          return ui`<button data-select="${esc(n.path)}"><span class="timeline-dot"></span><span><strong>${esc(label(n))}</strong><small>${esc(text)}${exclusiveDate ? uiText(" (einddatum exclusief)") : ""}</small>${(projectIndex(project!).predecessors.get(n.path) ?? []).map((d) => ui`<small>Na: ${esc(label(project!.nodes[d.before]))}${d.type === "FINISH_START" ? "" : ` · ${esc(d.type)}`}</small>`).join("")}</span><b>↗</b></button>`;
        })
        .join(
          "",
        )}</div><p class="small muted">Illustratieve groepering naar bronverdieping en categorie; geen uitvoeringsplanning uit de projectstukken. Bij selectie worden de gekoppelde werkpakketten getoond.</p>`;
  if (tab === "spaces")
    html =
      heading(tr("Ruimteregister"), tr("Bronplattegronden")) +
      ui`<p class="small muted">37 ruimteannotaties uit begane grond en eerste verdieping. Oppervlakten zijn bronwaarden. Exacte ruimtebegrenzingen ontbreken in het IFC: klikken toont het bronrecord en filtert de verdieping.</p><div class="register-grid">${cards(
        nodes("openaec::space"),
        (n) => {
          const s = n.attributes["openaec::space"];
          return ui`<strong>${num(s.areaM2)} m²</strong><span>${esc(tr(s.use))}</span>`;
        },
      )}</div>`;
  if (tab === "systems")
    html =
      heading(
        tr("Installaties en bronsystemen"),
        tr("IFC-systeemlidmaatschap"),
      ) +
      ui`<p class="small muted">Bronbenamingen en systeemleden zijn behouden. Klik een systeem en daarna een gekoppeld bouwdeel; de ledenlijst staat onderaan. Er is geen aanvullende installatietechnische topologie verzonnen.</p><div class="register-grid">${cards(nodes("openaec::system"), (n) => ui`<strong>${n.attributes["openaec::system"].members.length}</strong><span>Gekoppelde bouwdelen</span>`)}</div>${
        project.nodes[detail]?.attributes["openaec::system"]
          ? ui`<h3>${esc(label(project.nodes[detail]))} · leden</h3><div class="cards">${cards(
              project.nodes[detail].attributes["openaec::system"].members.map(
                (id: string) => project!.nodes[id],
              ),
              (n) =>
                ui`<span>${esc(n.attributes["bsi::ifc::class"]?.code)}</span>`,
            )}</div>`
          : ""
      }`;
  if (tab === "foundation") {
    const profiles = nodes(studioAttributes.cptProfile);
    const s = readAttribute(project.nodes[sounding] ?? profiles[0], studioAttributes.cptProfile);
    const piles = projectIndex(project).piles;
    let graph = "";
    if (s?.samples.length) {
      const { maxDepth, maxCone, points } = cptChart(s.samples);
      graph = ui`<svg class="diagram cpt" viewBox="0 0 650 290" role="img" aria-label="Sondering conusweerstand tegen diepte"><text x="30" y="20">Conusweerstand 0–${num(maxCone)} ${esc(s.units[1])} →</text><text x="30" y="280">Diepte 0–${num(maxDepth)} ${esc(s.units[0])} ↓</text><polyline points="${points}"/></svg>`;
    }
    html =
      heading(tr("Fundering en ondergrond"), tr("Bronvormen en GEF-metingen")) +
      ui`<div class="domain-tools"><button id="show-foundation">Toon palen in 3D</button>${profiles.length ? ui`<label>Sondering<select id="sounding">${profiles.map((n) => ui`<option value="${esc(n.path)}" ${n.path === (sounding || profiles[0].path) ? "selected" : ""}>${esc(referenceTitle(label(n)))}</option>`).join("")}</select></label>` : ""}</div><p class="small">${piles.filter((n) => elementPile(n)!.status === "planned").length} nieuwe en ${piles.filter((n) => elementPile(n)!.status === "existing").length} bestaande palen · ${profiles.length} sonderingen</p>${graph}${s ? ui`<p class="small muted">${esc(label(project.nodes[sounding] ?? profiles[0]))} · bronmaaiveld ${num(s.groundElevationM)} m · ${s.samples.length} meetregels. Conusweerstand en wrijving in MPa; diepte in m. ${s.xy ? tr("XY uit bron beschikbaar.") : tr("Geen XY-coördinaten in deze GEF: geen ruimtelijke koppeling met individuele palen aangenomen.")}</p>` : ""}<p class="warning">Sondering 4 bevat bronhoogte +1,94 m, afwijkend van de andere profielen rond −2 m. Dit teken is behouden en vraagt controle. Paalpuntwaarden in NAP en IFC-hoogten worden niet zonder bevestigde datumtransformatie gelijkgesteld.</p><div class="register-grid">${cards(
        piles,
        (n) => {
          const p = elementPile(n)!;
          return ui`<span>${esc(p.status === "planned" ? tr("Nieuw") : tr("Bestaand"))}</span>${p.tipNapM !== undefined ? ui`<strong>${num(p.tipNapM)} m NAP</strong><span>Bronlengte ${p.lengthM === undefined ? "–" : num(p.lengthM)} m · Ø ${p.diameterMm === undefined ? "–" : num(p.diameterMm)} mm</span>` : ""}`;
        },
      )}</div>`;
  }
  if (tab === "data") {
    const d =
      project.nodes[detail] ??
      project.nodes[selected] ??
      project.nodes["/project"] ??
      project.nodes[sheet] ??
      physicalObjects(project)[0];
    const coverage =
      nodes("openaec::coverage")[0]?.attributes["openaec::coverage"];
    html =
      heading(
        tr("IFCX · pakket, dekking en herkomst"),
        tr("Offline gecontroleerd"),
      ) +
      ui`<p class="small path">${esc(project.manifest.projectId)}</p><p class="small">OpenAEC-schema van dit pakket: <strong>${esc(project.schemaVersions?.map((v) => "v" + v).join(", ") || tr("niet vermeld"))}</strong></p><p class="small muted">Imports, checksums en getypeerde verwijzingen worden door de Rust-loader gecontroleerd. De viewer controleert aanvullend de vormen die hij gebruikt. Eigen OpenAEC-uitbreidingen zijn experimenteel; dit is geen definitieve IFC5-specificatie.</p>${(coverage?.issues ?? []).map((i: any) => ui`<p class="warning">${esc(i.code)} · ${esc(i.note)}</p>`).join("")}${project.warnings.map((w) => ui`<p class="warning">${esc(w.code)} · ${esc(w.node)} · ${esc(w.message)}</p>`).join("")}<h3>Bronregister</h3><div class="cards">${cards(nodes("openaec::source"), (n) => ui`<span>${esc(n.attributes["openaec::source"].document)}</span><span>Origineel niet opgenomen</span>`)}</div><h3>${esc(label(d))}</h3><pre>${esc(jsonSummary(d))}</pre>`;
  }
  if (tab === "checks" && project.nodes[selected]) {
    const records = related("reports").filter((n) =>
      calculationView === "structure"
        ? n.attributes["openaec::structuralSourceReport"] ||
          n.attributes["openaec::structuralReport"]
        : n.attributes["openaec::environmentalReport"]?.kind ===
          calculationView,
    );
    const preferred = records.find(
      (n) =>
        n.path ===
        (calculationView === "structure"
          ? structuralReportPath
          : environmentalReportPath),
    );
    html =
      renderSelectionContext(project, {
        object: selected,
        records: (preferred ? [preferred] : records.slice(0, 1)).map(
          (n) => n.path,
        ),
        kind: "checks",
      }) + html;
  }
  const studio = studioOf(tab);
  el("domain-content").innerHTML =
    (studio ? studioToolbar(studio) : "") +
    (studio && !studioReference[studio] ? "" : html);
  if (tab !== "drawing") {
    drawingEvidenceHost.hidden = true;
    drawingEvidenceHost.open = false;
  }
  const evidenceJump = el<HTMLButtonElement>("drawing-evidence-jump");
  if (evidenceJump)
    evidenceJump.onclick = () => {
      drawingEvidenceHost.open = true;
      drawingEvidenceTitle.focus({ preventScroll: true });
      drawingEvidenceHost.scrollIntoView({ block: "start" });
    };
  // A language refresh must not cancel a pending native linked selection.
  if (refreshStudio) {
    if (studio && !studioReference[studio]) {
      const selection =
        studioIntent?.app === studio ? studioIntent.selection : undefined;
      studioIntent = undefined;
      void studioPanels.show(
        studio,
        project,
        selection,
        selection ? selected : undefined,
      );
    } else studioPanels.hide();
  }
  document.querySelectorAll<HTMLButtonElement>("[data-studio-view]").forEach(
    (button) =>
      (button.onclick = () => {
        if (studio) {
          studioReference[studio] = button.dataset.studioView === "reference";
          renderDomain();
        }
      }),
  );
  const download = el<HTMLButtonElement>("studio-download");
  if (studio && download)
    download.onclick = () => {
      try {
        downloadStudio(studioFile(studio, project!));
      } catch (e) {
        el("studio-status").textContent = String(e);
      }
    };
  if (tab === "cost" && revealCost) {
    const target = revealCost;
    revealCost = undefined;
    const selector =
      target.detail === target.quantity
        ? "[data-quantity-path]"
        : "[data-cost-path]";
    const element = [
      ...el("domain-content").querySelectorAll<HTMLElement>(selector),
    ].find((n) =>
      target.detail === target.quantity
        ? n.dataset.quantityPath === target.quantity
        : n.dataset.costPath === target.row,
    );
    if (element) {
      element.focus({ preventScroll: true });
      element.scrollIntoView({ block: "center", inline: "nearest" });
    }
  }
  if (tab === "drawing") {
    if (!skipCad) {
      const focus = focusCad;
      focusCad = false;
      void cadPanel.show(project, sheet, selected, detail, focus);
    }
  } else cadPanel.hide();
  const sheetSelect = el<HTMLSelectElement>("sheet");
  if (sheetSelect)
    sheetSelect.onchange = () => changeSheet(sheetSelect.value);
  const sheetButton = el("selection-sheet");
  if (sheetButton)
    sheetButton.onclick = () => {
      const targets = drawingTargets(project!, selected);
      if (targets.length === 1) openDrawing(targets[0].sheet);
    };
  const costs = el<HTMLInputElement>("selected-costs");
  if (costs)
    costs.onchange = () => {
      selectedCosts = costs.checked;
      costPage = 0;
      renderDomain();
    };
  const cpt = el<HTMLSelectElement>("sounding");
  if (cpt)
    cpt.onchange = () => {
      sounding = cpt.value;
      renderDomain();
    };
  const calcSheetOpen = el("calcsheet-open");
  if (calcSheetOpen)
    calcSheetOpen.onclick = () => el<HTMLInputElement>("calcsheet-file").click();
  const foundation = el("show-foundation");
  if (foundation)
    foundation.onclick = () => {
      el<HTMLInputElement>("cut").value = "10";
      el<HTMLInputElement>("piles").checked = true;
      el<HTMLSelectElement>("category").value = "Fundering";
      el<HTMLSelectElement>("level").value = "";
      el<HTMLInputElement>("search").value = "";
      scene.isolated = false;
      el("isolate").setAttribute("aria-pressed", "false");
      applyFilters(true);
    };
}
document.addEventListener("click", (event) => {
  const b = (event.target as Element).closest<HTMLElement>(
    "[data-show-room],[data-room-view],[data-calculation-view],[data-environmental-report],[data-structural-report],[data-studio-relation],[data-select],[data-domain],[data-tab],[data-tree-page],[data-cost-page],[data-drawing-sheet],[data-correspondence-model]",
  );
  if (!b) return;
  if (b.dataset.showRoom || b.dataset.roomView) {
    const room = b.dataset.showRoom ?? b.dataset.roomView!;
    if (project?.nodes[room]?.attributes["openaec::space"]) {
      select(room);
      if (b.dataset.roomView) {
        const available = environmentalReports(project).filter(
          (n) => n.attributes["openaec::environmentalReport"].room === room,
        );
        if (available.length) {
          tab = "checks";
          calculationView =
            available[0].attributes["openaec::environmentalReport"].kind;
        } else tab = "spaces";
        render();
      }
      scene.frame(room);
      el("viewport").scrollIntoView({ block: "center" });
    }
    return;
  }
  if (b.dataset.calculationView) {
    calculationView = b.dataset.calculationView as typeof calculationView;
    environmentalReportPath = undefined;
    renderDomain();
    return;
  }
  if (b.dataset.environmentalReport) {
    const n = project?.nodes[b.dataset.environmentalReport],
      r = n?.attributes["openaec::environmentalReport"];
    if (r) {
      environmentalReportPath = n!.path;
      calculationView = r.kind;
      tab = "checks";
      if (r.room) select(r.room);
      else renderDomain();
      el("domain-content")
        .querySelector("[data-environmental-detail]")
        ?.scrollIntoView({ block: "nearest" });
    }
    return;
  }
  if (b.dataset.structuralReport) {
    const node = project?.nodes[b.dataset.structuralReport];
    const report =
      node?.attributes["openaec::structuralSourceReport"] ??
      node?.attributes["openaec::structuralReport"];
    if (report) {
      structuralReportPath = node!.path;
      if (report.kind) {
        if (!report.modelRefs.length) select(node!.path);
        else if (!report.modelRefs.includes(selected))
          select(report.modelRefs[0]);
        else renderDomain();
      } else if (
        selected !== report.element &&
        !report.supports.some((s: any) => s.element === selected)
      )
        select(report.element);
      else renderDomain();
    }
    return;
  }
  if (b.dataset.structuralContext)
    structuralReportPath = b.dataset.structuralContext;
  if (b.dataset.drawingSheet) {
    openDrawing(b.dataset.drawingSheet, b.dataset.drawingEntity);
    if (b.dataset.drawingEntity) cadHost.scrollIntoView({ block: "start" });
    return;
  }
  if (b.dataset.correspondenceModel && project) {
    select(b.dataset.correspondenceModel, true, b.dataset.drawingEntity);
    cadPanel.setContext(project, selected, sheet);
    return;
  }
  if (b.dataset.studioRelation) {
    openLinkedStudio(b.dataset.studioRelation);
    return;
  }
  if (b.dataset.select) select(b.dataset.select);
  if (b.dataset.domain || b.dataset.tab) {
    tab = b.dataset.domain ?? b.dataset.tab!;
    if (
      tab === "checks" &&
      project?.nodes[selected]?.attributes["openaec::space"]
    ) {
      const available = environmentalReports(project).filter(
        (n) => n.attributes["openaec::environmentalReport"].room === selected,
      );
      if (
        !available.some(
          (n) =>
            n.attributes["openaec::environmentalReport"].kind ===
            calculationView,
        )
      )
        calculationView =
          available[0]?.attributes["openaec::environmentalReport"].kind ??
          "daylight";
    }
    render();
  }
  if (b.dataset.treePage) {
    treePage += Number(b.dataset.treePage);
    renderTree();
  }
  if (b.dataset.costPage) {
    costPage += Number(b.dataset.costPage);
    renderDomain();
  }
});
document.addEventListener("keydown", (event) => {
  const target = event.target instanceof Element ? event.target : undefined;
  if (
    event.key === "Escape" &&
    selected &&
    !event.defaultPrevented &&
    !document.querySelector("dialog[open]") &&
    !target?.closest(
      'input:not([type="range"]):not([type="checkbox"]),textarea,select,[contenteditable="true"]',
    )
  ) {
    event.preventDefault();
    clearSelection();
    return;
  }
  const b = (event.target as Element).closest<HTMLElement>(
    "g[data-select],tr[data-select]",
  );
  if (b && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
    if (b.dataset.structuralContext)
      structuralReportPath = b.dataset.structuralContext;
    select(b.dataset.select!);
  }
});
for (const id of ["search", "level", "category", "piles", "cut"])
  el(id).addEventListener(
    id === "search" || id === "cut" ? "input" : "change",
    () => {
      treePage = 0;
      applyFilters();
    },
  );
el("frame").onclick = () => scene.fitAll();
el("focus").onclick = () => scene.frame(selected);
el("isolate").onclick = () => {
  scene.isolated = !scene.isolated;
  el("isolate").setAttribute("aria-pressed", String(scene.isolated));
  scene.select(selected);
};
function applyTheme(theme: ThemeName) {
  studioPanels.theme(theme);
  document.documentElement.dataset.oaTheme = theme;
  document.documentElement.dataset.oaWorkspace = "theme";
  document.documentElement.dataset.oaStatusbar = "theme";
  el<HTMLSelectElement>("theme").value = theme;
  const css = getComputedStyle(document.documentElement),
    color = (name: string) => css.getPropertyValue("--oa-" + name).trim();
  scene.theme({
    background: color("workspace"),
    grid: color("border"),
    axis: color("border-strong"),
    accent: color("accent"),
    object: color("text-secondary"),
  });
}
el<HTMLSelectElement>("theme").onchange = () => {
  const theme = el<HTMLSelectElement>("theme").value as ThemeName;
  applyTheme(theme);
  saveTheme(preferences, theme);
};
applyTheme(
  readTheme(preferences, matchMedia("(prefers-color-scheme: dark)").matches),
);
async function decode(bytes: ArrayBuffer | null): Promise<{
  project: Project;
  loader: ProjectLoader;
}> {
  pendingLoader?.close();
  const loader = new ProjectLoader();
  pendingLoader = loader;
  try {
    return {
      project:
        bytes === null ? await loader.loadPrepared() : await loader.load(bytes),
      loader,
    };
  } catch (error) {
    loader.close();
    if (pendingLoader === loader) pendingLoader = undefined;
    throw error;
  }
}
async function load(
  bytes: ArrayBuffer | null,
  name: string,
  serial: number,
  reference = false,
) {
  let candidate: ProjectLoader | undefined;
  try {
    notice(
      () =>
        ui`${reference ? tr("Volledig referentiegebouw") : name} · lokaal controleren…`,
    );
    const loaded = await decode(bytes),
      next = loaded.project;
    candidate = loaded.loader;
    if (serial !== loadSerial) {
      candidate.close();
      return false;
    }
    validateProjection(next);
    const presentation = projectPresentation(next, getLocale());
    if (!presentation) {
      const contents = packageContents(next);
      const listed = contents.slice(0, 6).map(([name, count]) => `${name} (${count})`).join(", ");
      throw new Error(
        tr("Geen bouwdelen, tekeningen of andere gegevens om te tonen.") + " " +
          (contents.length
            ? `${tr("Dit pakket bevat:")} ${listed}${contents.length > 6 ? ", …" : ""}`
            : tr("Dit pakket is leeg.")),
      );
    }
    const drawings = presentation.kind === "drawings";
    const errors = scene.load(next, !presentation.shaped);
    const previousLoader = activeLoader;
    activeLoader = candidate;
    if (pendingLoader === candidate) pendingLoader = undefined;
    previousLoader?.close();
    cadPanel.reset();
    studioPanels.reset();
    project = next;
    structuralReportPath = undefined;
    environmentalReportPath = undefined;
    calculationView = "structure";
    selected = presentation.initialSelection;
    detail = selected;
    sheet = presentation.initialSheet;
    sounding = "";
    treePage = 0;
    costPage = 0;
    tab = presentation.tab;
    openReadable(next);
    document.body.classList.toggle("drawing-project", drawings);
    selectedCosts = false;
    revealCost = undefined;
    focusCad = false;
    el("isolate").setAttribute("aria-pressed", "false");
    // Piles are hidden to show the building; without one they are what there is to see.
    el<HTMLInputElement>("piles").checked =
      physicalObjects(next).length > 0 && physicalObjects(next).every(elementPile);
    el<HTMLInputElement>("search").value = "";
    el<HTMLInputElement>("search").placeholder = tr(drawings ? "Bladnaam" : "Naam of IFC-klasse");
    el<HTMLInputElement>("cut").value = "10";
    el<HTMLSelectElement>("level").innerHTML =
      uiText('<option value="">Alle verdiepingen</option>') +
      Object.values(next.nodes)
        .filter(isStorey)
        .sort((a, b) => storeyElevation(a) - storeyElevation(b))
        .map(
          (n) =>
            ui`<option value="${esc(n.path)}">${esc(referenceTitle(label(n)))}</option>`,
        )
        .join("");
    el<HTMLSelectElement>("category").innerHTML =
      uiText('<option value="">Alle categorieën</option>') +
      [
        ...new Set(
          physicalObjects(next)
            .map(elementCategory)
            .filter((category): category is string => !!category),
        ),
      ]
        .sort()
        .map((c) => ui`<option value="${esc(c)}">${esc(tr(c))}</option>`)
        .join("");
    const title = projectName(next) ?? name;
    projectTitle = title;
    el("project-title").textContent = referenceTitle(title);
    el("view-title").textContent = referenceTitle(title);
    el("download").hidden = !reference;
    applyFilters();
    scene.setHomeView();
    render();
    const drawingCount = drawings ? nodes("openaec::drawing").length : 0;
    notice(
      () =>
        ui`${reference ? tr("Volledig referentiegebouw") : name} · ${next.documents.length} documenten · ${drawings ? ui`${drawingCount} ${tr(drawingCount === 1 ? "tekenblad gecontroleerd" : "tekenbladen gecontroleerd")}` : ui`${physicalObjects(next).length} bouwdelen gecontroleerd`}${errors.length ? " · " + errors.length + uiText(" geometrieën niet ondersteund") : ""}${next.warnings.length ? " · " + next.warnings.length + uiText(" meldingen") : ""}`,
      errors.length > 0,
    );
    performance.mark("ifcx:model-ready");
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (serial !== loadSerial) return;
        performance.mark("ifcx:model-painted");
        if (
          reference &&
          new URLSearchParams(location.search).get("cad-preload") === "on"
        ) {
          const start = () => {
            if (serial === loadSerial) void cadPanel.preload(next);
          };
          if ("requestIdleCallback" in window)
            window.requestIdleCallback(start, { timeout: 3000 });
          else setTimeout(start, 1000);
        }
      }),
    );
    return true;
  } catch (error) {
    if (candidate && candidate !== activeLoader) {
      candidate.close();
      if (pendingLoader === candidate) pendingLoader = undefined;
    }
    if (bytes === null)
      console.warn(
        "Prepared reference unavailable; falling back to ZIP",
        error,
      );
    if (serial === loadSerial && bytes !== null) {
      notice(
        () =>
          ui`Pakket niet geladen: ${String(error)}${project ? uiText(" · vorige project blijft zichtbaar") : ""}`,
        true,
      );
    }
    return false;
  }
}
async function loadReference() {
  const serial = ++loadSerial;
  pendingLoader?.close();
  pendingLoader = undefined;
  notice(() => tr("Referentiegebouw ophalen…"));
  try {
    if (new URLSearchParams(location.search).get("startup") !== "legacy") {
      const loaded = await load(
        null,
        tr("Volledig referentiegebouw"),
        serial,
        true,
      );
      if (loaded || serial !== loadSerial) return;
      performance.mark("ifcx:prepared-fallback");
    }
    const response = await fetch("/reference-school.ifcx.zip");
    const bytes = await readPackageResponse(response);
    if (serial === loadSerial)
      await load(bytes, tr("Volledig referentiegebouw"), serial, true);
  } catch (error) {
    if (serial === loadSerial) notice(() => String(error), true);
  }
}
el("reference").onclick = loadReference;
el("open").onclick = () => el<HTMLInputElement>("file").click();
el<HTMLInputElement>("file").onchange = async () => {
  const f = el<HTMLInputElement>("file").files?.[0];
  if (!f) return;
  el<HTMLInputElement>("file").value = "";
  if (f.size > 64 * 1024 * 1024) {
    notice(() => tr("Pakket niet geladen: maximaal 64 MB."), true);
    return;
  }
  const serial = ++loadSerial;
  pendingLoader?.close();
  pendingLoader = undefined;
  const bytes = await f.arrayBuffer();
  if (serial === loadSerial) await load(bytes, f.name, serial);
};
el<HTMLInputElement>("calcsheet-file").onchange = async () => {
  const input = el<HTMLInputElement>("calcsheet-file");
  const f = input.files?.[0];
  if (!f) return;
  input.value = "";
  try {
    calcSheet = {
      document: readCalcSheetDocument(await f.text()),
      fileName: f.name,
    };
  } catch (error) {
    notice(() => String((error as Error).message ?? error), true);
    return;
  }
  renderDomain();
};
function refreshLanguage() {
  document.documentElement.lang = getLanguage();
  scene.refreshLanguage();
  const text: Record<string, string> = {
    "settings-open": tr("Instellingen"),
    "settings-title": tr("Instellingen"),
    "settings-close": tr("Sluiten"),
    "language-label": tr("Taal"),
    "theme-label": tr("Thema"),
    "studio-schema-label": tr("IFCX-schema van Explorer"),
    open: tr("Pakket openen"),
    reference: tr("Referentiegebouw laden"),
    download: tr("↓ Voorbeeldpakket downloaden"),
    frame: tr("Alles in beeld"),
    focus: "Focus",
    isolate: tr("Isoleren"),
    "search-label": tr("Zoeken"),
    "level-label": tr("Verdieping"),
    "category-label": tr("Categorie"),
    "piles-label": tr("Palen zichtbaar"),
    "cut-field-label": tr("Horizontale snede"),
  };
  for (const [id, value] of Object.entries(text))
    el(id).textContent = tr(value);
  const language = el<HTMLSelectElement>("language");
  language.value = getLanguagePreference();
  language.options[0].textContent = tr("Automatisch");
  language.setAttribute("aria-label", tr("Taal"));
  const theme = el<HTMLSelectElement>("theme");
  themes.forEach(([, label], i) => (theme.options[i].textContent = tr(label)));
  theme.setAttribute("aria-label", tr("Thema"));
  el<HTMLInputElement>("search").placeholder = tr(drawingOnly() ? "Bladnaam" : "Naam of IFC-klasse");
  for (const option of el<HTMLSelectElement>("level").options)
    option.textContent =
      option.value && project?.nodes[option.value]
        ? referenceTitle(label(project.nodes[option.value]))
        : tr("Alle verdiepingen");
  for (const option of el<HTMLSelectElement>("category").options)
    option.textContent = option.value
      ? tr(option.value)
      : tr("Alle categorieën");
  el("cut").setAttribute("aria-label", tr("Hoogte horizontale snede"));
  const cut = Number(el<HTMLInputElement>("cut").value);
  el("cut-label").textContent = cut >= 10 ? tr("uit") : `${num(cut)} m`;
  for (const [id, name] of tabs)
    document.querySelector<HTMLElement>(`[data-tab="${id}"]`)!.textContent =
      tr(name);
  el("tabs").setAttribute("aria-label", tr("Projectdomeinen"));
  document.querySelector<HTMLElement>(".inspector > .eyebrow")!.textContent =
    tr("SELECTIE");
  document.querySelector<HTMLElement>(".view-heading .eyebrow")!.textContent =
    tr("MODEL CENTRAAL");
  document.querySelector<HTMLElement>(".viewport-note")!.textContent = tr(
    "Slepen: draaien · scrollen: zoomen · klik: selecteren",
  );
  document.querySelector<HTMLElement>(".tree-info")!.innerHTML =
    ui`<span class="dot"></span> Eén verbonden project<p>Alle domeinen verwijzen naar dezelfde bouwdelen.</p>`;
  el("footer-reference").textContent = tr(
    "OpenAEC IFCX-referentie · experimenteel",
  );
  const legal = document.querySelector<HTMLElement>('footer a[href="/legal/"]');
  if (legal) legal.textContent = tr("Bronnen en licenties");
  el("project-title").textContent = referenceTitle(projectTitle);
  el("view-title").textContent = referenceTitle(projectTitle);
  if (project) render(true, false);
  cadPanel.refreshLanguage();
  studioPanels.refreshLanguage();
  el("message").textContent = lastNotice();
}
el("settings-open").onclick = () =>
  el<HTMLDialogElement>("settings").showModal();
el("settings-close").onclick = () => el<HTMLDialogElement>("settings").close();
el<HTMLSelectElement>("language").onchange = () =>
  setLanguagePreference(
    el<HTMLSelectElement>("language").value as LanguagePreference,
    browserLanguages(),
    preferences,
  );
onLanguageChange(refreshLanguage);
window.addEventListener("languagechange", () => {
  if (getLanguagePreference() === "auto")
    setLanguagePreference("auto", browserLanguages());
});
window.addEventListener("storage", (event) => {
  if (event.key === languageStorageKey || event.key === null)
    initializeLanguage(preferences, browserLanguages());
});
refreshLanguage();
void loadReference();
