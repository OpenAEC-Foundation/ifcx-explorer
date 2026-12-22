import type { Node } from "./project";
import release from "../../crates/ifcx-reference/schemas/studios.json" with { type: "json" };

export const studioSchemaVersion = release.version;

export const studioAttributes = {
  activity: "openaec::planning::activity",
  quantity: "openaec::quantity",
  costItem: "openaec::cost::costItem",
  estimateItem: "openaec::cost::estimateItem",
  pilePlan: "openaec::foundation::pilePlan",
  pilePlanView: "openaec::opps::planView",
} as const satisfies Record<string, keyof typeof release.schemas>;

// Validate the fields consumed by the panels against our trusted offline release.
// Target roles and native constraints are checked on the composed project.
type Field = { dataType: string; optional?: boolean };
const fields = new Map<string, [string, Field][]>();
for (const [key, { value }] of Object.entries(release.schemas)) {
  if (value.dataType !== "Object") throw new Error(key);
  fields.set(key, "objectRestrictions" in value
    ? Object.entries(value.objectRestrictions.values)
    : []);
}

export function validateStudioAttribute(node: Node, key: string, fail: (field: string) => never) {
  const shape = fields.get(key);
  if (!shape) return;
  const input = readAttribute(node, key);
  const context = `${node.path}: ${key}`;
  if (!input || typeof input !== "object" || Array.isArray(input)) fail(context);
  for (const [field, spec] of shape) {
    if (spec.optional && !Object.hasOwn(input, field)) continue;
    const value = input[field];
    const valid =
      (spec.dataType === "String" && typeof value === "string") ||
      (spec.dataType === "Reference" && typeof value === "string" && value.trim() !== "") ||
      (spec.dataType === "Real" && Number.isFinite(value)) ||
      (spec.dataType === "Boolean" && typeof value === "boolean");
    if (!valid) fail(`${context}.${field}`);
  }
}

const legacyKeys = new Map<string, readonly string[]>([
  [studioAttributes.activity, ["openaec::activity"]],
  [studioAttributes.costItem, ["openaec::cost", "openaec::costing::costItem"]],
  [studioAttributes.estimateItem, ["openaec::estimate", "openaec::costing::estimateItem"]],
  [studioAttributes.pilePlan, ["openaec::pilePlanInput", "openaec::foundation::pilePlanInput"]],
]);
const canonicalKeys = new Map(
  [...legacyKeys].flatMap(([canonical, aliases]) =>
    aliases.map((legacy) => [legacy, canonical] as const),
  ),
);

export function canonicalAttributeKey(key: string): string {
  return canonicalKeys.get(key) ?? key;
}

/** Resolve the legacy spelling without changing the original IFCX attributes. */
export function readAttribute(node: Node | undefined, key: string): any {
  if (!node) return undefined;
  const { attributes } = node;
  let spelling = Object.hasOwn(attributes, key) ? key : undefined;
  for (const legacy of legacyKeys.get(key) ?? []) {
    if (!Object.hasOwn(attributes, legacy)) continue;
    if (spelling)
      throw new Error(`${node.path}: gebruik één attribuut voor ${key} (${spelling}, ${legacy})`);
    spelling = legacy;
  }
  return spelling === undefined ? undefined : attributes[spelling];
}
