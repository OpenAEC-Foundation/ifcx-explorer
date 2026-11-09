import { readAttribute, studioAttributes } from "./studio-attributes";
import type { Project } from "./project";
import { referenceLabel } from "./reference-label";
import { getLanguage, getLocale, referenceTitle } from "./i18n";
export type SelectionContext = {
  object: string;
  records: string[];
  kind: "calc" | "planner" | "pile" | "drawing" | "checks";
};
const t = (nl: string, en: string) => (getLanguage() === "en" ? en : nl);
const h = (v: unknown) =>
  String(v ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
/** Display the imported reference, not an assertion about later native edits. */
export function renderSelectionContext(
  p: Project,
  context: SelectionContext,
): string {
  const object = p.nodes[context.object];
  if (!object) return "";
  const records = context.records.map((id) => p.nodes[id]).filter(Boolean);
  const captions = {
    calc: t("Begroting", "Cost estimate"),
    planner: t("Planning", "Planning"),
    pile: t("Palenplan", "Pile plan"),
    drawing: t("Tekening", "Drawing"),
    checks: t("Berekening", "Calculation"),
  };
  const recordName = (node: typeof object) => {
    const a = node.attributes;
    if (readAttribute(node, studioAttributes.costItem) || readAttribute(node, studioAttributes.estimateItem))
      return t("Gekoppelde kostenpost", "Linked cost item");
    const env = a["openaec::environmentalReport"];
    if (env)
      return env.kind === "daylight"
        ? t("Daglicht", "Daylight")
        : t("Ventilatie", "Ventilation");
    const report = a["openaec::structuralSourceReport"];
    if (report?.kind === "foundation-group")
      return (
        t("Bronberekening · balk ", "Source calculation · beam ") +
        report.payload.group.beamNumber
      );
    return referenceTitle(referenceLabel(p, node));
  };
  let metrics = "";
  if (context.kind === "calc") {
    const costNode = records.find(
      (n) => readAttribute(n, studioAttributes.costItem) || readAttribute(n, studioAttributes.estimateItem),
    );
    const cost =
      readAttribute(costNode, studioAttributes.costItem) ??
      readAttribute(costNode, studioAttributes.estimateItem);
    const quantity =
      cost && p.nodes[cost.quantity]?.attributes["openaec::quantity"];
    const rate = cost?.rate ?? cost?.rateEurPerKg,
      total = cost?.total ?? cost?.totalEur;
    if (
      quantity &&
      [quantity.value, rate, total].every(
        (v) => typeof v === "number" && Number.isFinite(v),
      )
    ) {
      const num = new Intl.NumberFormat(getLocale(), {
        maximumFractionDigits: 4,
      });
      const money = new Intl.NumberFormat(getLocale(), {
        style: "currency",
        currency: "EUR",
      });
      const items = [
        [
          t("Bronhoeveelheid", "Source quantity"),
          `${num.format(quantity.value)} ${quantity.unit}`,
        ],
        [
          t("Voorbeeldtarief", "Illustrative rate"),
          `${money.format(rate)} / ${quantity.unit}`,
        ],
        [t("Referentiebedrag", "Reference amount"), money.format(total)],
      ];
      metrics = `<dl class="linked-metrics">${items.map(([key, value]) => `<div><dt>${h(key)}</dt><dd>${h(value)}</dd></div>`).join("")}</dl>`;
    }
  }
  return `<section class="linked-context" data-reference-object="${h(context.object)}" aria-label="${t("Verbonden IFCX-referentie", "Linked IFCX reference")}"><div><small>${t("IFCX-referentie", "IFCX reference")}</small><strong>${h(referenceLabel(p, object))}</strong></div>${records.length ? `<span class="linked-arrow" aria-hidden="true">→</span><div><small>${captions[context.kind]}</small><strong>${records.map((n) => h(recordName(n))).join(" · ")}</strong></div>` : ""}${metrics}${metrics ? `<p class="linked-reference-note">${t("Geïmporteerde referentie · fictieve tarieven. Bewerkingen in de Studio wijzigen deze IFCX-bron niet.", "Imported reference · illustrative rates. Studio edits do not change this IFCX source.")}</p>` : ""}</section>`;
}
