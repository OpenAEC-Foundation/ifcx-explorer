import { getLanguage, getLocale } from "./i18n";

/**
 * Read-only display of CalcSheet checks linked to a model object.
 *
 * A CalcSheet project file (`.ifccalculation`, also valid as `.ifcx`) is one IFCX
 * document. Each sheet is a node with `ocss::blad`. `ocss::blad::elementen` lists
 * the IFCX paths of the model objects the sheet checks, and the linked object node
 * carries `ocss::element.toetsingen[].ref` back to the sheet. The saved outcome is
 * `ocss::blad::uitkomst`. The Explorer shows that saved outcome as CalcSheet wrote
 * it: it does not recalculate and never writes back.
 *
 * Only `voldoet` passes. `voldoet_niet` fails. Everything else (`geen_oordeel`,
 * `niet_doorgerekend`, a missing or unknown status) is "not checked" and is never
 * displayed as passing.
 */

export type CalcSheetStatus = "pass" | "fail" | "unchecked";

export type CalcSheetInput = {
  name: string;
  label?: string;
  value: string;
  unit?: string;
  choice?: string;
};

export type CalcSheetUnityCheck = {
  name: string;
  text: string;
  value?: number;
  pass?: boolean;
};

export type CalcSheetCheck = {
  /** IFCX path of the sheet node. */
  sheet: string;
  name: string;
  title: string;
  standard?: string;
  /** Governing unity check; dimensionless. */
  unityCheck?: number;
  /** Only for a governing unity check that is not a finite number ("∞"). */
  unityCheckText?: string;
  status: CalcSheetStatus;
  /** The status exactly as CalcSheet saved it. */
  sourceStatus?: string;
  /** Why CalcSheet could not calculate the sheet. */
  reason?: string;
  inputs: CalcSheetInput[];
  unityChecks: CalcSheetUnityCheck[];
};

type CalcSheetNode = {
  path: string;
  attributes: Record<string, any>;
};

export type CalcSheetDocument = {
  /** Project name from the document. */
  name: string;
  nodes: Map<string, CalcSheetNode>;
};

const PROJECT = "ocss::project";
const SHEET = "ocss::blad";
const ELEMENTS = "ocss::blad::elementen";
const OUTCOME = "ocss::blad::uitkomst";
const ELEMENT = "ocss::element";
const NAME = "bsi::ifc::prop::Name";

const isObject = (v: unknown): v is Record<string, any> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const text = (v: unknown) => (typeof v === "string" ? v : undefined);
const finite = (v: unknown) =>
  typeof v === "number" && Number.isFinite(v) ? v : undefined;

/** Parse a CalcSheet project file; nodes with the same path compose, last attribute wins. */
export function readCalcSheetDocument(source: string): CalcSheetDocument {
  let doc: unknown;
  try {
    doc = JSON.parse(source);
  } catch {
    throw new Error("Geen CalcSheet-project: het bestand is geen JSON.");
  }
  if (
    !isObject(doc) ||
    !isObject(doc.header) ||
    typeof doc.header.ifcxVersion !== "string" ||
    !Array.isArray(doc.data)
  )
    throw new Error("Geen CalcSheet-project: het bestand is geen IFCX.");
  const nodes = new Map<string, CalcSheetNode>();
  for (const entry of doc.data) {
    if (!isObject(entry) || typeof entry.path !== "string") continue;
    const node = nodes.get(entry.path) ?? { path: entry.path, attributes: {} };
    if (isObject(entry.attributes))
      Object.assign(node.attributes, entry.attributes);
    nodes.set(entry.path, node);
  }
  const root = [...nodes.values()].find((n) => isObject(n.attributes[PROJECT]));
  if (!root) throw new Error(`Geen CalcSheet-project: ${PROJECT} ontbreekt.`);
  return { name: text(root.attributes[NAME]) ?? "", nodes };
}

function statusOf(status: unknown): CalcSheetStatus {
  if (status === "voldoet") return "pass";
  if (status === "voldoet_niet") return "fail";
  return "unchecked";
}

function checkOf(sheet: CalcSheetNode): CalcSheetCheck {
  const a = sheet.attributes;
  const u = isObject(a[OUTCOME]) ? a[OUTCOME] : undefined;
  const name = text(a[NAME]) ?? sheet.path;
  const check: CalcSheetCheck = {
    sheet: sheet.path,
    name,
    title: text(u?.titel) ?? name,
    status: statusOf(u?.status),
    inputs: [],
    unityChecks: [],
  };
  if (text(u?.status)) check.sourceStatus = u!.status;
  if (text(u?.norm)) check.standard = u!.norm;
  if (finite(u?.uc) !== undefined) check.unityCheck = u!.uc;
  else if (text(u?.ucTekst)) check.unityCheckText = u!.ucTekst;
  if (text(u?.fout)) check.reason = u!.fout;
  for (const v of Array.isArray(u?.invoervelden) ? u!.invoervelden : []) {
    if (!isObject(v) || typeof v.naam !== "string") continue;
    const input: CalcSheetInput = {
      name: v.naam,
      value: String(v.waarde ?? ""),
    };
    if (text(v.label) && v.label !== v.naam) input.label = v.label;
    if (text(v.eenheid)) input.unit = v.eenheid;
    if (text(v.keuzeTekst)) input.choice = v.keuzeTekst;
    check.inputs.push(input);
  }
  for (const c of Array.isArray(u?.unityChecks) ? u!.unityChecks : []) {
    if (!isObject(c) || typeof c.naam !== "string") continue;
    const unity: CalcSheetUnityCheck = {
      name: c.naam,
      text: String(c.tekst ?? ""),
    };
    if (finite(c.waarde) !== undefined) unity.value = c.waarde;
    if (typeof c.voldoet === "boolean") unity.pass = c.voldoet;
    check.unityChecks.push(unity);
  }
  return check;
}

/** The saved CalcSheet checks that name this model object, in sheet order. */
export function calcSheetChecksFor(
  doc: CalcSheetDocument,
  objectPath: string,
): CalcSheetCheck[] {
  const sheets = new Set<string>();
  for (const n of doc.nodes.values()) {
    const refs = n.attributes[ELEMENTS];
    if (
      isObject(n.attributes[SHEET]) &&
      Array.isArray(refs) &&
      refs.some(
        (r) =>
          isObject(r) && typeof r.id === "string" && r.id.trim() === objectPath,
      )
    )
      sheets.add(n.path);
  }
  const element = doc.nodes.get(objectPath)?.attributes[ELEMENT];
  for (const t of Array.isArray(element?.toetsingen)
    ? element.toetsingen
    : []) {
    if (
      isObject(t) &&
      typeof t.ref === "string" &&
      isObject(doc.nodes.get(t.ref)?.attributes[SHEET])
    )
      sheets.add(t.ref);
  }
  const order = (path: string) =>
    finite(doc.nodes.get(path)!.attributes[SHEET].volgorde) ?? 0;
  return [...sheets]
    .sort((a, b) => order(a) - order(b))
    .map((path) => checkOf(doc.nodes.get(path)!));
}

const t = (nl: string, en: string) => (getLanguage() === "en" ? en : nl);
const h = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
/** CalcSheet units as plain text: `kN*m` → `kN·m`, `mm^2` → `mm²`. */
export function unitText(unit: string): string {
  const powers: Record<string, string> = { "2": "²", "3": "³", "4": "⁴" };
  return unit
    .replace(/\s*\*\s*/g, "·")
    .replace(/\^([234])\b/g, (_, p: string) => powers[p]);
}
const statusLabel = (s: CalcSheetStatus) =>
  s === "pass"
    ? t("Voldoet", "Passes")
    : s === "fail"
      ? t("Voldoet niet", "Fails")
      : t("Niet getoetst", "Not checked");

function value(input: CalcSheetInput): string {
  if (input.choice) return h(input.choice);
  const n = Number(input.value.replace(",", "."));
  const shown =
    input.value.trim() !== "" && Number.isFinite(n)
      ? new Intl.NumberFormat(getLocale(), { maximumFractionDigits: 4 }).format(
          n,
        )
      : input.value;
  return h(shown) + (input.unit ? ` ${h(unitText(input.unit))}` : "");
}

/** The linked CalcSheet checks for the selected object, or a short notice. */
export function renderCalcSheetChecks(
  checks: CalcSheetCheck[],
  fileName: string,
): string {
  const num = new Intl.NumberFormat(getLocale(), {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
  const source = `<p class="small muted">${h(fileName)} · ${t("opgeslagen uitkomst uit CalcSheet, niet herberekend", "saved CalcSheet outcome, not recalculated")}</p>`;
  if (!checks.length)
    return `<section class="calcsheet-checks"><h3>${t("CalcSheet-toetsing", "CalcSheet check")}</h3>${source}<p class="small">${t("Geen CalcSheet-toetsing gekoppeld aan dit bouwdeel.", "No CalcSheet check is linked to this component.")}</p></section>`;
  const cards = checks
    .map((c) => {
      const uc =
        c.unityCheck !== undefined
          ? num.format(c.unityCheck)
          : (c.unityCheckText ?? "—");
      const inputs = c.inputs
        .map((i) => `<li><span>${h(i.label ?? i.name)}</span> ${value(i)}</li>`)
        .join("");
      return `<article class="calcsheet-check" data-calcsheet-sheet="${h(c.sheet)}" data-calcsheet-status="${c.status}"><header><strong>${h(c.name)}</strong><span class="calcsheet-status calcsheet-status--${c.status}">${statusLabel(c.status)}</span></header><dl><div><dt>${t("Norm", "Standard")}</dt><dd>${h(c.standard ?? "—")}</dd></div><div><dt>${t("Maatgevende UC", "Governing UC")}</dt><dd>${h(uc)} <span class="muted">(–)</span></dd></div></dl>${c.reason ? `<p class="warning">${h(c.reason)}</p>` : ""}${inputs ? `<details><summary>${t("Invoer", "Input")}</summary><ul>${inputs}</ul></details>` : ""}</article>`;
    })
    .join("");
  return `<section class="calcsheet-checks"><h3>${t("CalcSheet-toetsing", "CalcSheet check")}</h3>${source}${cards}</section>`;
}
