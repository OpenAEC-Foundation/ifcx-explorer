import { ProjectLoader } from "./project-loader";
import { studioFile, type Studio } from "./studios/adapters";
import { openStudio, downloadStudio } from "./studios/opener";
import "./style.css";
import "./blueprint.css";
import "./building.css";
import { readPackageResponse } from "./package-response";
import { themes, readTheme, saveTheme, type ThemeName } from "./theme";
import { Scene } from "./scene";
import { CadPanel } from "./cad-panel";
import { StudioPanels } from "./studios/panel";
import {
  physicalObjects,
  relatedObjects,
  costTotal,
  costItems,
  costLinkTarget,
  drawingTargets,
  label,
  physicalTarget,
  selectionFor,
  validateProjection,
  projectIndex,
  filteredObjects,
  selectionAboveCut,
  type Project,
  type Node,
} from "./project";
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
  new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 3 }).format(n);
const euro = (n: number) =>
  new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" }).format(
    n,
  );
const tabs = [
  ["model", "Overzicht"],
  ["drawing", "Tekeningen"],
  ["spaces", "Ruimten"],
  ["systems", "Installaties"],
  ["foundation", "Fundering"],
  ["analysis", "Raamwerk"],
  ["checks", "Berekeningen"],
  ["cost", "Begroting"],
  ["planning", "Planning"],
  ["data", "IFCX-gegevens"],
];
el("app").innerHTML =
  `<header><div class="brand"><span class="app-brand" aria-label="OpenAEC"><svg class="app-mark" viewBox="0 0 1024 1024" aria-hidden="true"><rect x="40" y="40" width="944" height="944" rx="180" fill="var(--oa-accent)"/><text x="512" y="600" text-anchor="middle" dominant-baseline="middle" fill="var(--oa-text-on-accent)" font-size="340" font-family="Space Grotesk, Inter, sans-serif" font-weight="700">OA</text></svg><span class="brand-wordmark">Open<span>AEC</span></span></span><span class="divider"></span><strong>IFCX Project Viewer</strong><span class="badge">ALPHA</span></div><div class="header-actions"><label class="theme-control">Thema<select id="theme" aria-label="Thema">${themes.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</select></label><button id="open" class="oa-button oa-button--primary">Pakket openen</button><input id="file" type="file" accept=".zip" hidden></div></header>
<div id="message" role="status">Gebouw laden en controleren…</div><main><aside class="tree"><div class="eyebrow">PROJECT</div><h1 id="project-title">Referentieschool</h1><button id="reference" class="project-switch">Referentiegebouw laden</button><div class="filters"><label>Zoeken<input id="search" placeholder="Naam of IFC-klasse" type="search"></label><label>Verdieping<select id="level"><option value="">Alle verdiepingen</option></select></label><label>Categorie<select id="category"><option value="">Alle categorieën</option></select></label><label><input id="piles" type="checkbox"> Palen zichtbaar</label><label>Horizontale snede <output id="cut-label">uit</output><input id="cut" type="range" min="-2" max="10" step="0.1" value="10" aria-label="Hoogte horizontale snede"></label></div><div id="object-count" class="object-count"></div><div id="objects"></div><div id="tree-pager" class="pager"></div><div class="tree-info"><span class="dot"></span> Eén verbonden project<p>Alle domeinen verwijzen naar dezelfde bouwdelen.</p></div><div id="stats"></div><a id="download" class="download" href="/reference-school.ifcx.zip" download>↓ Voorbeeldpakket downloaden</a></aside>
<section class="workspace"><div class="viewport-wrap"><div class="view-heading"><div><span class="eyebrow">MODEL CENTRAAL</span><h2 id="view-title">OpenAEC Referentieschool</h2></div><div class="view-actions"><button id="frame">Alles in beeld</button><button id="focus">Focus</button><button id="isolate" aria-pressed="false">Isoleren</button></div></div><div id="viewport"></div><div class="viewport-note">Slepen: draaien · scrollen: zoomen · klik: selecteren</div><span class="axis">Z ↑ &nbsp; X → &nbsp; m</span></div><section class="domain"><nav id="tabs" aria-label="Projectdomeinen">${tabs.map(([id, name]) => `<button data-tab="${id}" aria-selected="${id === "model"}">${name}</button>`).join("")}</nav><div id="domain-content"></div></section></section><aside class="inspector"><div class="eyebrow">SELECTIE</div><div id="inspector"></div></aside></main><footer><span id="footer-status">Rust / WASM · lokaal laden</span><span>OpenAEC IFCX-referentie · experimenteel</span></footer>`;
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
const studioStatus: Partial<Record<Studio, { text: string; error: boolean }>> =
  {};
let cancelStudio: (() => void) | undefined;
const studioReference: Record<Studio, boolean> = {
  calc: false,
  planner: false,
  pile: false,
};
function studioToolbar(app: Studio): string {
  const name = {
    planner: "Open Planner Studio",
    calc: "Open Calc Studio",
    pile: "Open Pile Plan Studio",
  }[app];
  const status = studioStatus[app];
  return `<div class="studio-launch"><button data-studio-view="studio" class="oa-button" aria-pressed="${!studioReference[app]}">Studio</button><button data-studio-view="reference" aria-pressed="${studioReference[app]}">Gekoppelde referentiegegevens</button><button id="studio-open" class="oa-button oa-button--primary" data-studio="${app}">Openen in ${name} ↗</button><button id="studio-download" data-studio="${app}">Projectbestand downloaden</button><span id="studio-status" role="status" class="${status?.error ? "warning" : "small muted"}">${esc(status?.text ?? "Losse webversie · nieuw tabblad")}</span></div>${app === "pile" ? '<p class="warning">TESTPROJECT · 36 bronbelastingen; draagkracht fictief, sonderingsplaatsing indicatief. Paalkopniveau −2 m NAP en kosten aangenomen. Geen funderingsadvies.</p>' : ""}`;
}
let activeLoader: ProjectLoader | undefined;
let pendingLoader: ProjectLoader | undefined;
const scene = new Scene(el("viewport"), select);
const cadHost = document.createElement("div");
cadHost.id = "cad-panel";
cadHost.hidden = true;
el("domain-content").after(cadHost);
const cadPanel = new CadPanel(cadHost, select, (nextSheet) => {
  sheet = nextSheet;
  renderDomain(true);
});
const studioHost = document.createElement("div");
studioHost.id = "studio-panels";
studioHost.hidden = true;
cadHost.after(studioHost);
const studioPanels = new StudioPanels(studioHost);
document
  .querySelectorAll(".view-actions button")
  .forEach((b) => b.classList.add("oa-button", "oa-button--compact"));
const nodes = (key: string) =>
  project ? (projectIndex(project).byAttribute.get(key) ?? []) : [];
const related = (relation: string) =>
  project ? relatedObjects(project, selected, relation) : [];
const empty = (text: string) => `<p class="empty">${esc(text)}</p>`;
function notice(text: string, error = false) {
  el("message").textContent = text;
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
function visible() {
  return project ? filteredObjects(project, filter()) : [];
}
function applyFilters(frame = false) {
  if (!project) return;
  const cut = Number(el<HTMLInputElement>("cut").value);
  el("cut-label").textContent = cut >= 10 ? "uit" : `${num(cut)} m`;
  scene.filter(
    new Set(visible().map((n) => n.path)),
    cut >= 10 ? undefined : cut,
  );
  if (frame) scene.frame();
  renderTree();
}
function select(path: string, skipCad = false) {
  if (!project || !project.nodes[path]) return;
  selected = selectionFor(project, path, selected);
  detail = path;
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
    if (project.nodes[selected]?.attributes["openaec::pile"])
      el<HTMLInputElement>("piles").checked = true;
    applyFilters();
  }
  const n = project.nodes[path];
  const roomLink = project.links.find(
    (l) =>
      l.source === path &&
      l.relation === "annotates" &&
      project!.nodes[l.target]?.attributes["openaec::space"],
  );
  if (roomLink) {
    el<HTMLSelectElement>("level").value =
      project.nodes[roomLink.target].attributes["openaec::space"].storey;
    applyFilters(true);
  }
  if (n.attributes["openaec::space"]) {
    const level = n.attributes["openaec::space"].storey;
    el<HTMLSelectElement>("level").value = level;
    applyFilters(true);
  }
  if (n.attributes["openaec::sounding"]) sounding = path;
  scene.select(selected);
  render(skipCad);
}
function renderTree() {
  if (!project) return;
  const list = visible();
  const max = Math.max(0, Math.ceil(list.length / 60) - 1);
  treePage = Math.min(treePage, max);
  el("object-count").textContent =
    `${list.length} van ${physicalObjects(project).length} bouwdelen · pagina ${treePage + 1}/${max + 1}`;
  el("objects").innerHTML =
    list
      .slice(treePage * 60, treePage * 60 + 60)
      .map(
        (n) =>
          `<button class="object ${n.path === selected ? "selected" : ""}" data-select="${esc(n.path)}"><span class="object-icon">◇</span><span>${esc(label(n))}<small>${esc(n.attributes["bsi::ifc::class"]?.code ?? "Object")} ${n.attributes["openaec::element"]?.role === "assembly" ? "· samenstelling" : ""}</small></span><span class="chevron">›</span></button>`,
      )
      .join("") || empty("Geen bouwdelen bij deze filters.");
  el("tree-pager").innerHTML =
    list.length > 60
      ? `<button data-tree-page="-1" ${treePage === 0 ? "disabled" : ""}>Vorige</button><button data-tree-page="1" ${treePage === max ? "disabled" : ""}>Volgende</button>`
      : "";
}
function jsonSummary(n: Node) {
  const attributes = { ...n.attributes };
  if (attributes["openaec::cadPreview"])
    attributes["openaec::cadPreview"] = {
      ...attributes["openaec::cadPreview"],
      data: "DXF-cache ingekort in inspectie",
      mappings: `${attributes["openaec::cadPreview"].mappings.length} gecontroleerde objectkoppelingen`,
    };
  const mesh = attributes["usd::usdgeom::mesh"];
  if (mesh)
    attributes["usd::usdgeom::mesh"] = {
      points: mesh.points.length,
      triangles: mesh.faceVertexCounts.length,
      note: "Geometrie ingekort in inspectie; volledige waarden in pakket.",
    };
  const s = attributes["openaec::sounding"];
  if (s)
    attributes["openaec::sounding"] = {
      ...s,
      samples: `${s.samples.length} meetregels; zie grafiek of pakket`,
    };
  return JSON.stringify(
    { path: n.path, attributes, children: n.children },
    null,
    2,
  );
}
function drawingChoices() {
  return drawingTargets(project!, selected)
    .map(
      (target) =>
        `<button data-drawing-sheet="${esc(target.sheet)}"><span>${esc(label(project!.nodes[target.sheet]))}</span><small>${target.entities.length} gekoppelde CAD-objecten</small></button>`,
    )
    .join("");
}
function openDrawing(target: string) {
  if (
    !project ||
    !drawingTargets(project, selected).some((t) => t.sheet === target)
  )
    return;
  sheet = target;
  detail = selected;
  tab = "drawing";
  focusCad = true;
  render();
}
function openCost(relation: "quantifies" | "costs") {
  studioReference.calc = true;
  if (!project) return;
  const target = costLinkTarget(project, selected, relation);
  if (!target) return;
  detail = target.detail;
  const rows = costItems(project).filter(
    (n) => !selectedCosts || physicalTarget(project!, n.path) === selected,
  );
  costPage = Math.max(
    0,
    Math.floor(rows.findIndex((n) => n.path === target.row) / 80),
  );
  revealCost = target;
  tab = "cost";
  render();
}
function render(skipCad = false) {
  if (!project) return;
  renderTree();
  const n = project.nodes[selected],
    d = project.nodes[detail] ?? n;
  if (!n) return;
  const a = n.attributes,
    m = a["openaec::member"],
    e = a["openaec::element"];
  const rows: [string, unknown][] = [
    ["IFC-klasse", a["bsi::ifc::class"]?.code],
  ];
  if (m)
    rows.push(
      ["Profiel", m.profile],
      ["Lengte", `${num(m.lengthMm)} mm`],
      ["Profielmassa", `${num(m.massKgPerM)} kg/m`],
    );
  if (e)
    rows.push(
      ["Bronklasse", e.sourceClass],
      ["Categorie", e.category],
      ["Verdieping", label(project.nodes[e.storey])],
      ["Bouwfase", e.phase],
      ["Rol", e.role],
      ["Type", e.type ? label(project.nodes[e.type]) : "Niet beschikbaar"],
      [
        "Materialen",
        (e.materials ?? [])
          .map((r: string) => label(project!.nodes[r]))
          .join(", ") || "Niet beschikbaar",
      ],
    );
  const qty = related("quantifies")[0]?.attributes["openaec::quantity"];
  if (qty) rows.push(["Hoeveelheid", `${num(qty.value)} ${qty.unit}`]);
  el("inspector").innerHTML =
    `<h2>${esc(label(n))}</h2><code class="path">${esc(n.path)}</code><span class="status derived">${esc(a["openaec::provenance"]?.status ?? "Projectgegeven")}</span><dl>${rows.map(([key, value]) => `<dt>${esc(key)}</dt><dd>${esc(value)}</dd>`).join("")}</dl><h3>Verbonden gegevens</h3><div class="connections">${[
      ["depicts", "Tekening", "drawing"],
      ["analyses", "Rekenstaven", "analysis"],
      ["sourceCheck", "Broncontrole", "checks"],
      ["calculates", "Formules", "checks"],
      ["quantifies", "Hoeveelheid", "cost"],
      ["costs", "Kostenpost", "cost"],
      ["schedules", "Activiteiten", "planning"],
    ]
      .map(([r, name, t]) => {
        let count = related(r).length;
        if (r === "sourceCheck") count += related("checks").length;
        if (r === "depicts") {
          const targets = drawingTargets(project!, selected);
          if (targets.length > 1)
            return `<details class="connection-choices"><summary><span>${name}</span><b>${targets.length}</b><span>⌄</span></summary><div>${drawingChoices()}</div></details>`;
          return `<button data-drawing-sheet="${esc(targets[0]?.sheet ?? "")}" ${targets.length ? "" : "disabled"}><span>${name}</span><b>${targets.length}</b><span>↗</span></button>`;
        }
        return `<button data-domain="${t}" ${r === "quantifies" || r === "costs" ? `data-cost-relation="${r}" ${count ? "" : "disabled"}` : ""}><span>${name}</span><b>${count}</b><span>↗</span></button>`;
      })
      .join(
        "",
      )}</div><h3>Herkomst</h3><p class="small muted">${esc(a["openaec::provenance"]?.note)}</p>${a["openaec::provenance"]?.source ? `<button data-select="${esc(a["openaec::provenance"].source)}" data-domain="data">Bronregistratie ↗</button>` : ""}${d.path !== n.path ? `<div class="detail"><h3>${esc(label(d))}</h3><code class="path">${esc(d.path)}</code><pre>${esc(jsonSummary(d))}</pre></div>` : ""}`;
  el("stats").innerHTML =
    `<div><strong>${physicalObjects(project).length}</strong> bouwdelen</div><div><strong>${project.documents.length}</strong> IFCX-documenten</div><div><strong>${project.links.length}</strong> relaties</div>`;
  document
    .querySelectorAll<HTMLElement>("[data-tab]")
    .forEach((b) =>
      b.setAttribute("aria-selected", String(b.dataset.tab === tab)),
    );
  renderDomain(skipCad);
  el("footer-status").textContent =
    `${Object.keys(project.nodes).length} nodes · ${project.warnings.length} laadmeldingen · offline gecontroleerd`;
}
function cards(list: Node[], body: (n: Node) => string) {
  return list.length
    ? list
        .map(
          (n) =>
            `<button class="card" data-select="${esc(n.path)}"><span class="card-title">${esc(label(n))}</span>${body(n)}<span class="small muted">Open gekoppeld gegeven ↗</span></button>`,
        )
        .join("")
    : empty("Geen gekoppelde gegevens voor dit bouwdeel.");
}
function cadDiagram() {
  const lines = [
    ...nodes("ifccad::geom::lineSegment"),
    ...nodes("ifccad::geom::planarPolyline"),
  ].filter((n) => !sheet || n.attributes["openaec::drawingRef"] === sheet);
  if (!lines.length) return empty("Geen snijcontouren op dit blad.");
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
  return `<svg class="diagram cad" viewBox="${minX - margin} ${minY - margin} ${maxX - minX + 2 * margin} ${maxY - minY + 2 * margin}" role="img" aria-label="IFCCAD lijnprojectie">${lines
    .map((n) => {
      const p = points(n);
      const closed = n.attributes["ifccad::geom::planarPolyline"]?.closed;
      if (closed) p.push(p[0]);
      return `<g data-select="${esc(n.path)}" tabindex="0" role="button" aria-label="Snijcontour"><polyline fill="none" points="${p.map((p) => `${p[0]},${-p[1]}`).join(" ")}" class="diagram-line ${physicalTarget(project!, n.path) === selected ? "active" : ""}"/></g>`;
    })
    .join("")}</svg>`;
}
function analysisDiagram() {
  return `<svg class="diagram" viewBox="-500 -650 6700 3800" role="img" aria-label="Analytisch raamwerk">${nodes(
    "openaec::analysisMember",
  )
    .map((n) => {
      const m = n.attributes["openaec::analysisMember"];
      const a =
          project!.nodes[m.start].attributes["openaec::analysisNode"].position,
        b = project!.nodes[m.end].attributes["openaec::analysisNode"].position;
      return `<g data-select="${esc(n.path)}" tabindex="0" role="button" aria-label="${esc(label(n))}"><line x1="${a[0]}" y1="${-a[1]}" x2="${b[0]}" y2="${-b[1]}" class="diagram-line ${physicalTarget(project!, n.path) === selected ? "active" : ""}"/><text x="${(a[0] + b[0]) / 2}" y="${-(a[1] + b[1]) / 2 - 120}">${esc(label(n))} · ${num(m.lengthMm)} mm</text></g>`;
    })
    .join("")}${nodes("openaec::analysisNode")
    .map((n) => {
      const p = n.attributes["openaec::analysisNode"].position;
      return `<circle cx="${p[0]}" cy="${-p[1]}" r="45"/><text x="${p[0] + 90}" y="${-p[1] + 190}">${esc(label(n))}</text>`;
    })
    .join("")}</svg>`;
}
function heading(title: string, status = "") {
  return `<div class="section-heading"><h2>${esc(title)}</h2>${status ? `<span class="status">${esc(status)}</span>` : ""}</div>`;
}
function renderDomain(skipCad = false) {
  if (!project) return;
  let html = "";
  const building = nodes("openaec::element").length > 0;
  if (tab === "model")
    html =
      heading(
        building
          ? "Eén gebouw, verbonden disciplines"
          : "Entree · verbonden voorbeeld",
        `${project.documents.length} documenten`,
      ) +
      `<p class="muted intro">Selecteer een bouwdeel en volg dezelfde identiteit naar tekeningen, hoeveelheden, begroting, planning en berekeningen.</p><div class="coverage-grid">${[
        [physicalObjects(project).length, "Bouwdelen"],
        [nodes("openaec::space").length, "Bronruimten"],
        [nodes("openaec::system").length, "Bronsystemen"],
        [nodes("openaec::pile").length, "Palen"],
      ]
        .map(([v, n]) => `<div><strong>${v}</strong>${n}</div>`)
        .join("")}</div><div class="summary-grid">${[
        [
          "drawing",
          "Tekeningen",
          `${nodes("openaec::drawing").length} IFCCAD-bladen`,
        ],
        ["cost", "Voorbeeldbegroting", euro(costTotal(project))],
        [
          "planning",
          "Planning",
          `${nodes("openaec::activity").length} werkpakketten`,
        ],
        [
          "foundation",
          "Ondergrond",
          `${nodes("openaec::sounding").length} sonderingen`,
        ],
      ]
        .map(
          ([id, name, value]) =>
            `<button data-domain="${id}"><span>${name}</span><strong>${value}</strong><small>Open gekoppelde gegevens ↗</small></button>`,
        )
        .join(
          "",
        )}</div><p class="small muted">${building ? "De volledige beschikbare brongeometrie: architectuur, constructie, installaties en fundering. Ruimten zijn bronannotaties zonder verzonnen grenzen." : "Een gecureerd model uit het geopende pakket."} Tarieven, werkdatums en eigengewichtformules zijn illustratief. Bronraamwerkresultaten zijn geregistreerd, niet herberekend of automatisch geldig verklaard voor het gebouwmodel.</p>`;
  if (tab === "drawing") {
    const sheets = nodes("openaec::drawing");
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
      ? `${label(project.nodes[sheet])}: ${report.technicalViewports} oorspronkelijke tekenvensters, ${report.inventory.linearDimensions} lineaire en ${report.inventory.angularDimensions} hoekmaten; ${report.distinctModelObjects} gekoppelde modelobjecten. Oorspronkelijke technische broninhoud met eigen OpenAEC-bladopmaak. Broncoördinaten in mm; vensters behouden hun eigen schaal. Klik een CAD-object voor brongegevens en bewezen modelkoppelingen.`
      : sheet === "/cad/d1" && report?.inventory?.sourceDimensions === 116
        ? "BP-21: oorspronkelijke maatvoering, stramienen, ruimteteksten en symbolen. Tekening in broncoördinaten (mm), gecontroleerd gekoppeld aan het IFC-model. Papierweergave BG-01 op 1:50. Klik een CAD-object voor brongegevens en beschikbare modelkoppelingen."
        : `${label(project.nodes[sheet])}: native IFCX-tekening in broncoördinaten. Klik een CAD-object voor beschikbare modelkoppelingen.`;
    html =
      heading(
        "Tekeningen · dezelfde bouwdelen",
        rich ? "Brontekening · mm" : "Afgeleid · mm",
      ) +
      (sheets.length
        ? `<div class="domain-tools"><label>Tekenblad<select id="sheet">${sheets.map((n) => `<option value="${esc(n.path)}" ${n.path === sheet ? "selected" : ""}>${esc(label(n))}</option>`).join("")}</select></label>${drawingTargets(project, selected).length > 1 ? `<details class="drawing-choices"><summary>Bladen bij selectie (${drawingTargets(project, selected).length})</summary><div>${drawingChoices()}</div></details>` : `<button id="selection-sheet" ${drawingTargets(project, selected).length ? "" : "disabled"}>Blad bij selectie</button>`}</div>`
        : "") +
      (project.cadSources?.[sheet]?.rich ? "" : cadDiagram()) +
      `<p class="small muted">${rich ? esc(sourceDescription) : building ? "Werkelijke driehoeksdoorsneden uit het gebouwmodel. De horizontale snijhoogten zijn 1,20 / 4,52 / 7,10 / 8,76 m; verticale sneden X=15 m en Y=−30 m. Klik een lijn voor het bouwdeel." : "Lijnprojectie uit het geopende pakket."}</p>`;
  }
  if (tab === "analysis")
    html =
      heading("Entree · analytisch bronraamwerk", "Bron X/Z · mm") +
      analysisDiagram() +
      `<div class="cards">${cards(nodes("openaec::analysisMember"), (n) => `<strong>${num(n.attributes["openaec::analysisMember"].lengthMm)} mm</strong><span>${esc(n.attributes["openaec::analysisMember"].profile)}</span>`)}</div><p class="warning">${esc(nodes("openaec::analysisContext")[0]?.attributes["openaec::analysisContext"].note ?? "Vijf bronknopen en drie bronstaven; geregistreerde brongegevens, geen actieve FEM-solver.")}</p>`;
  if (tab === "checks") {
    const checks = [...related("checks"), ...related("sourceCheck")];
    html =
      heading(
        "Berekeningen en geregistreerde resultaten",
        "Geen actieve normtoets",
      ) +
      `<h3>Bij geselecteerd bouwdeel</h3><div class="cards">${cards(
        checks,
        (n) => {
          const c = n.attributes["openaec::calculation"];
          return `<strong>Bron-UC ${num(c.unityCheck)}</strong><span>${esc(c.method)}</span><span>${esc(n.attributes["openaec::assessment"]?.note ?? "Geregistreerd bronresultaat.")}</span>`;
        },
      )}${cards(related("calculates"), (n) => {
        const f = n.attributes["openaec::formula"];
        return `<strong>${num(f.value)} ${esc(f.unit)}</strong><span>${esc(f.expression)}</span><span>${esc(f.assumption)}</span>`;
      })}</div><h3>Bronraamwerk · dossier</h3><div class="cards">${cards(nodes("openaec::calculation"), (n) => `<strong>Bron-UC ${num(n.attributes["openaec::calculation"].unityCheck)}</strong><span>${esc(n.attributes["openaec::assessment"]?.status ?? "source-result")}</span>`)}${cards(
        nodes("openaec::result"),
        (n) => {
          const r = n.attributes["openaec::result"];
          return `<strong>${num(r.value)} ${esc(r.unit)}</strong><span>Combinatie ${esc(r.combination)}</span>`;
        },
      )}</div><p class="small muted">Eigengewichtformules gebruiken een aangenomen 25 kN/m³. Het bronraamwerk is een 2D-idealisatie met afwijkende lengten en richtingen: de objectkoppeling vraagt controle en bewijst geen geldige gebouwtoets.</p>`;
  }
  if (tab === "cost") {
    const all = costItems(project);
    const rows = selectedCosts
      ? all.filter((n) => physicalTarget(project!, n.path) === selected)
      : all;
    costPage = Math.min(costPage, Math.max(0, Math.ceil(rows.length / 80) - 1));
    html =
      heading("Hoeveelheden en voorbeeldbegroting", "Fictieve tarieven") +
      (project.nodes[detail]?.attributes["openaec::quantity"] &&
      !related("costs").some(
        (n) =>
          (n.attributes["openaec::cost"] ?? n.attributes["openaec::estimate"])
            .quantity === detail,
      )
        ? `<div class="unpriced-quantity" data-quantity-path="${esc(detail)}" tabindex="-1"><strong>${esc(label(project.nodes[selected]))} · hoeveelheid</strong><p>${num(project.nodes[detail].attributes["openaec::quantity"].value)} ${esc(project.nodes[detail].attributes["openaec::quantity"].unit)}</p><p class="small muted">${esc(project.nodes[detail].attributes["openaec::quantity"].formula)} · Geen gekoppelde kostenpost.</p></div>`
        : "") +
      `<div class="domain-tools"><label><input id="selected-costs" type="checkbox" ${selectedCosts ? "checked" : ""}> Alleen geselecteerd bouwdeel</label><span>${rows.length} posten · pagina ${costPage + 1}/${Math.max(1, Math.ceil(rows.length / 80))}</span><button data-cost-page="-1" ${costPage === 0 ? "disabled" : ""}>Vorige</button><button data-cost-page="1" ${(costPage + 1) * 80 >= rows.length ? "disabled" : ""}>Volgende</button></div><div class="table-wrap"><table><thead><tr><th>Bouwdeel</th><th>Hoeveelheid</th><th>Tarief</th><th>Bedrag</th></tr></thead><tbody>${rows
        .slice(costPage * 80, costPage * 80 + 80)
        .map((n) => {
          const c =
              n.attributes["openaec::estimate"] ??
              n.attributes["openaec::cost"],
            q = project!.nodes[c.quantity].attributes["openaec::quantity"],
            target = physicalTarget(project!, n.path)!;
          return `<tr data-select="${esc(n.path)}" data-cost-path="${esc(n.path)}" tabindex="0" class="${target === selected ? "selected-row" : ""}"><td><button data-select="${esc(n.path)}">${esc(label(project!.nodes[target]))} ↗</button></td><td data-quantity-path="${esc(c.quantity)}" tabindex="-1" class="${detail === c.quantity ? "selected-quantity" : ""}">${num(q.value)} ${esc(q.unit)}</td><td>${euro(c.rate ?? c.rateEurPerKg)} / ${esc(q.unit)}</td><td>${euro(c.total ?? c.totalEur)}</td></tr>`;
        })
        .join(
          "",
        )}</tbody><tfoot><tr><th colspan="3">Totaal voorbeeld · hele project</th><td>${euro(costTotal(project))}</td></tr></tfoot></table></div><p class="small muted cost-note">Gesloten vormen leveren een geometrisch volume; installaties, deuren, ramen en niet gesloten vormen een telling. Samenstellingen worden niet bovenop hun kinderen begroot; bekende bestaande delen zijn uitgesloten. Tarieven zijn fictief en verschillen per categorie en eenheid. Dit totaal is geen begroting van de opdrachtgever en bevat geen volledige bouwkostenraming.</p>`;
  }
  if (tab === "planning")
    html =
      heading("Werkpakketten per bouwdeel", "Voorbeelddatums") +
      `<div class="timeline">${(related("schedules").length
        ? related("schedules")
        : nodes("openaec::activity")
      )
        .map((n) => {
          const a = n.attributes["openaec::activity"];
          return `<button data-select="${esc(n.path)}"><span class="timeline-dot"></span><span><strong>${esc(label(n))}</strong><small>${esc(a.start)} → ${esc(a.endExclusive)} (einddatum exclusief)</small>${a.predecessor ? `<small>Na: ${esc(label(project!.nodes[a.predecessor]))}</small>` : ""}</span><b>↗</b></button>`;
        })
        .join(
          "",
        )}</div><p class="small muted">Illustratieve groepering naar bronverdieping en categorie; geen uitvoeringsplanning uit de projectstukken. Bij selectie worden de gekoppelde werkpakketten getoond.</p>`;
  if (tab === "spaces")
    html =
      heading("Ruimteregister", "Bronplattegronden") +
      `<p class="small muted">37 ruimteannotaties uit begane grond en eerste verdieping. Oppervlakten zijn bronwaarden. Exacte ruimtebegrenzingen ontbreken in het IFC: klikken toont het bronrecord en filtert de verdieping.</p><div class="register-grid">${cards(
        nodes("openaec::space"),
        (n) => {
          const s = n.attributes["openaec::space"];
          return `<strong>${num(s.areaM2)} m²</strong><span>${esc(s.use)}</span>`;
        },
      )}</div>`;
  if (tab === "systems")
    html =
      heading("Installaties en bronsystemen", "IFC-systeemlidmaatschap") +
      `<p class="small muted">Bronbenamingen en systeemleden zijn behouden. Klik een systeem en daarna een gekoppeld bouwdeel; de ledenlijst staat onderaan. Er is geen aanvullende installatietechnische topologie verzonnen.</p><div class="register-grid">${cards(nodes("openaec::system"), (n) => `<strong>${n.attributes["openaec::system"].members.length}</strong><span>Gekoppelde bouwdelen</span>`)}</div>${
        project.nodes[detail]?.attributes["openaec::system"]
          ? `<h3>${esc(label(project.nodes[detail]))} · leden</h3><div class="cards">${cards(
              project.nodes[detail].attributes["openaec::system"].members.map(
                (id: string) => project!.nodes[id],
              ),
              (n) =>
                `<span>${esc(n.attributes["bsi::ifc::class"]?.code)}</span>`,
            )}</div>`
          : ""
      }`;
  if (tab === "foundation") {
    const profiles = nodes("openaec::sounding");
    const s = (project.nodes[sounding] ?? profiles[0])?.attributes[
      "openaec::sounding"
    ];
    const piles = nodes("openaec::pile");
    let graph = "";
    if (s?.samples.length) {
      const maxDepth = Math.max(...s.samples.map((p: number[]) => p[0])),
        maxCone = Math.max(...s.samples.map((p: number[]) => p[1]), 1);
      graph = `<svg class="diagram cpt" viewBox="0 0 650 290" role="img" aria-label="Sondering conusweerstand tegen diepte"><text x="30" y="20">Conusweerstand 0–${num(maxCone)} MPa →</text><text x="30" y="280">Diepte 0–${num(maxDepth)} m ↓</text><polyline points="${s.samples.map((p: number[]) => `${40 + (p[1] / maxCone) * 560},${30 + (p[0] / maxDepth) * 220}`).join(" ")}"/></svg>`;
    }
    html =
      heading("Fundering en ondergrond", "Bronvormen en GEF-metingen") +
      `<div class="domain-tools"><button id="show-foundation">Toon palen in 3D</button>${profiles.length ? `<label>Sondering<select id="sounding">${profiles.map((n) => `<option value="${esc(n.path)}" ${n.path === (sounding || profiles[0].path) ? "selected" : ""}>${esc(label(n))}</option>`).join("")}</select></label>` : ""}</div><p class="small">${piles.filter((n) => n.attributes["openaec::pile"].status === "planned").length} nieuwe en ${piles.filter((n) => n.attributes["openaec::pile"].status === "existing").length} bestaande palen · ${profiles.length} sonderingen</p>${graph}${s ? `<p class="small muted">${esc(s.name)} · bronmaaiveld ${num(s.groundElevationM)} m · ${s.samples.length} meetregels. Conusweerstand en wrijving in MPa; diepte in m. ${s.xy ? "XY uit bron beschikbaar." : "Geen XY-coördinaten in deze GEF: geen ruimtelijke koppeling met individuele palen aangenomen."}</p>` : ""}<p class="warning">Sondering 4 bevat bronhoogte +1,94 m, afwijkend van de andere profielen rond −2 m. Dit teken is behouden en vraagt controle. Paalpuntwaarden in NAP en IFC-hoogten worden niet zonder bevestigde datumtransformatie gelijkgesteld.</p><div class="register-grid">${cards(
        piles,
        (n) => {
          const p = n.attributes["openaec::pile"];
          return `<span>${esc(p.status === "planned" ? "Nieuw" : "Bestaand")}</span>${p.tipNapM !== undefined ? `<strong>${num(p.tipNapM)} m NAP</strong><span>Bronlengte ${num(p.scheduledLengthM)} m · Ø ${num(p.diameterMm)} mm</span>` : ""}`;
        },
      )}</div>`;
  }
  if (tab === "data") {
    const d = project.nodes[detail] ?? project.nodes[selected];
    const coverage =
      nodes("openaec::coverage")[0]?.attributes["openaec::coverage"];
    html =
      heading("IFCX · pakket, dekking en herkomst", "Offline gecontroleerd") +
      `<p class="small path">${esc(project.manifest.projectId)}</p><p class="small muted">Imports, checksums en getypeerde verwijzingen worden door de Rust-loader gecontroleerd. De viewer controleert aanvullend de vormen die hij gebruikt. Eigen OpenAEC-uitbreidingen zijn experimenteel; dit is geen definitieve IFC5-specificatie.</p>${(coverage?.issues ?? []).map((i: any) => `<p class="warning">${esc(i.code)} · ${esc(i.note)}</p>`).join("")}${project.warnings.map((w) => `<p class="warning">${esc(w.code)} · ${esc(w.node)} · ${esc(w.message)}</p>`).join("")}<h3>Bronregister</h3><div class="cards">${cards(nodes("openaec::source"), (n) => `<span>${esc(n.attributes["openaec::source"].document)}</span><span>Origineel niet opgenomen</span>`)}</div><h3>${esc(label(d))}</h3><pre>${esc(jsonSummary(d))}</pre>`;
  }
  const studio: Studio | undefined =
    tab === "planning"
      ? "planner"
      : tab === "cost"
        ? "calc"
        : tab === "foundation"
          ? "pile"
          : undefined;
  el("domain-content").innerHTML =
    (studio ? studioToolbar(studio) : "") +
    (studio && !studioReference[studio] ? "" : html);
  if (studio && !studioReference[studio])
    void studioPanels.show(studio, project);
  else studioPanels.hide();
  document.querySelectorAll<HTMLButtonElement>("[data-studio-view]").forEach(
    (button) =>
      (button.onclick = () => {
        if (studio) {
          studioReference[studio] = button.dataset.studioView === "reference";
          renderDomain();
        }
      }),
  );
  const launch = el<HTMLButtonElement>("studio-open"),
    download = el<HTMLButtonElement>("studio-download");
  if (studio && launch && download) {
    const report = (text: string, error = false) => {
      studioStatus[studio] = { text, error };
      const status = el("studio-status");
      if (status && el("studio-open")?.dataset.studio === studio) {
        status.textContent = text;
        status.className = error ? "warning" : "small muted";
      }
    };
    download.onclick = () => {
      try {
        downloadStudio(studioFile(studio, project!));
      } catch (e) {
        report(String(e), true);
      }
    };
    launch.onclick = () => {
      try {
        const file = studioFile(studio, project!);
        cancelStudio?.();
        cancelStudio = openStudio(studio, file, report);
      } catch (e) {
        report(String(e), true);
      }
    };
  }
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
    sheetSelect.onchange = () => {
      sheet = sheetSelect.value;
      renderDomain();
    };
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
    "[data-select],[data-domain],[data-tab],[data-tree-page],[data-cost-page],[data-drawing-sheet]",
  );
  if (!b) return;
  if (b.dataset.drawingSheet) {
    openDrawing(b.dataset.drawingSheet);
    return;
  }
  if (b.dataset.costRelation) {
    openCost(b.dataset.costRelation as "quantifies" | "costs");
    return;
  }
  if (b.dataset.select) select(b.dataset.select);
  if (b.dataset.domain || b.dataset.tab) {
    tab = b.dataset.domain ?? b.dataset.tab!;
    if (b.closest(".connections") && tab === "planning")
      studioReference.planner = true;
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
  const b = (event.target as Element).closest<HTMLElement>(
    "g[data-select],tr[data-select]",
  );
  if (b && (event.key === "Enter" || event.key === " ")) {
    event.preventDefault();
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
el("frame").onclick = () => scene.frame();
el("focus").onclick = () => scene.frame(selected);
el("isolate").onclick = () => {
  scene.isolated = !scene.isolated;
  el("isolate").setAttribute("aria-pressed", String(scene.isolated));
  scene.select(selected);
};
const preferences = {
  getItem: (key: string) => localStorage.getItem(key),
  setItem: (key: string, value: string) => localStorage.setItem(key, value),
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
async function decode(
  bytes: ArrayBuffer,
): Promise<{ project: Project; loader: ProjectLoader }> {
  pendingLoader?.close();
  const loader = new ProjectLoader();
  pendingLoader = loader;
  try {
    return { project: await loader.load(bytes), loader };
  } catch (error) {
    loader.close();
    if (pendingLoader === loader) pendingLoader = undefined;
    throw error;
  }
}
async function load(
  bytes: ArrayBuffer,
  name: string,
  serial: number,
  reference = false,
) {
  let candidate: ProjectLoader | undefined;
  try {
    notice(`${name} · lokaal controleren…`);
    const loaded = await decode(bytes),
      next = loaded.project;
    candidate = loaded.loader;
    if (serial !== loadSerial) {
      candidate.close();
      return;
    }
    validateProjection(next);
    if (!physicalObjects(next).length)
      throw new Error("Geen ondersteunde fysieke objecten in pakket.");
    const errors = scene.load(next);
    const previousLoader = activeLoader;
    activeLoader = candidate;
    if (pendingLoader === candidate) pendingLoader = undefined;
    previousLoader?.close();
    cadPanel.reset();
    studioPanels.reset();
    project = next;
    selected =
      physicalObjects(next).find(
        (n) =>
          n.attributes["usd::usdgeom::mesh"] &&
          n.attributes["bsi::ifc::class"]?.code === "IfcWall",
      )?.path ?? physicalObjects(next)[0].path;
    detail = selected;
    sheet = nodes("openaec::drawing")[0]?.path ?? "";
    sounding = "";
    treePage = 0;
    costPage = 0;
    tab = "model";
    selectedCosts = false;
    revealCost = undefined;
    focusCad = false;
    el("isolate").setAttribute("aria-pressed", "false");
    el<HTMLInputElement>("piles").checked = false;
    el<HTMLInputElement>("search").value = "";
    el<HTMLInputElement>("cut").value = "10";
    el<HTMLSelectElement>("level").innerHTML =
      '<option value="">Alle verdiepingen</option>' +
      nodes("openaec::spatial")
        .filter((n) => n.attributes["openaec::spatial"].kind === "storey")
        .sort(
          (a, b) =>
            a.attributes["openaec::spatial"].elevationM -
            b.attributes["openaec::spatial"].elevationM,
        )
        .map((n) => `<option value="${esc(n.path)}">${esc(label(n))}</option>`)
        .join("");
    el<HTMLSelectElement>("category").innerHTML =
      '<option value="">Alle categorieën</option>' +
      [
        ...new Set(
          physicalObjects(next)
            .map((n) => n.attributes["openaec::element"]?.category)
            .filter(Boolean),
        ),
      ]
        .sort()
        .map((c) => `<option>${esc(c)}</option>`)
        .join("");
    const title = next.nodes["/project"] ? label(next.nodes["/project"]) : name;
    el("project-title").textContent = title;
    el("view-title").textContent = title;
    el("download").hidden = !reference;
    applyFilters(true);
    scene.select(selected);
    render();
    notice(
      `${name} · ${next.documents.length} documenten · ${physicalObjects(next).length} bouwdelen gecontroleerd${errors.length ? " · " + errors.length + " geometrieën niet ondersteund" : ""}${next.warnings.length ? " · " + next.warnings.length + " meldingen" : ""}`,
      errors.length > 0,
    );
  } catch (error) {
    if (candidate && candidate !== activeLoader) {
      candidate.close();
      if (pendingLoader === candidate) pendingLoader = undefined;
    }
    if (serial === loadSerial) {
      notice(
        `Pakket niet geladen: ${String(error)}${project ? " · vorige project blijft zichtbaar" : ""}`,
        true,
      );
    }
  }
}
async function loadReference() {
  cancelStudio?.();
  const serial = ++loadSerial;
  pendingLoader?.close();
  pendingLoader = undefined;
  notice("Referentiegebouw ophalen…");
  try {
    const response = await fetch("/reference-school.ifcx.zip");
    const bytes = await readPackageResponse(response);
    if (serial === loadSerial)
      await load(bytes, "Volledig referentiegebouw", serial, true);
  } catch (error) {
    if (serial === loadSerial) notice(String(error), true);
  }
}
el("reference").onclick = loadReference;
el("open").onclick = () => el<HTMLInputElement>("file").click();
el<HTMLInputElement>("file").onchange = async () => {
  const f = el<HTMLInputElement>("file").files?.[0];
  if (!f) return;
  el<HTMLInputElement>("file").value = "";
  if (f.size > 64 * 1024 * 1024) {
    notice("Pakket niet geladen: maximaal 64 MB.", true);
    return;
  }
  cancelStudio?.();
  const serial = ++loadSerial;
  pendingLoader?.close();
  pendingLoader = undefined;
  const bytes = await f.arrayBuffer();
  if (serial === loadSerial) await load(bytes, f.name, serial);
};
void loadReference();
