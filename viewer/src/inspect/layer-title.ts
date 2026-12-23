import { getLanguage } from "../i18n/language";
import type { Layer } from "./document";

// Existing Beatrix snapshots identify the logical layer but carry no display
// names. Keep these translations independent of paths and section order.
const titles = new Map<string, [string, string]>([
  ["urn:openaec:schema:ontwikkeling", ["OpenAEC-schema", "OpenAEC schema"]],
  ["urn:openaec:beatrix:project", ["Project", "Project"]],
  ["urn:openaec:beatrix:ifc", ["Gebouwmodel", "Building model"]],
  ["urn:beatrix:ground:cad", ["Plattegrond begane grond", "Ground floor plan"]],
  [
    "urn:beatrix:ground:projection",
    ["Projectiekoppelingen", "Projection links"],
  ],
  ["urn:openaec:beatrix:work", ["Werkzaamheden", "Work"]],
  ["urn:openaec:beatrix:planning", ["Planning", "Schedule"]],
  ["urn:openaec:beatrix:quantities", ["Hoeveelheden", "Quantities"]],
  ["urn:openaec:beatrix:budget", ["Begroting", "Budget"]],
  ["urn:openaec:beatrix:piles", ["Palenplan", "Pile plan"]],
]);

export function layerTitle(layer: Pick<Layer, "name" | "packageSource">) {
  const source = layer.packageSource;
  if (!source) return layer.name;
  const title = titles.get(source.id);
  if (title) return title[getLanguage() === "nl" ? 0 : 1];
  const stem = layer.name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .trim();
  return stem ? stem[0].toUpperCase() + stem.slice(1) : layer.name;
}
