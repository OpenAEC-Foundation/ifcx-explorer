import type { Node } from "./project";
import release from "../../crates/ifcx-reference/schemas/studios.json" with { type: "json" };

export const studioSchemaVersion = release.version;

export const studioAttributes = {
  activity: "openaec::planning::activity",
  sequence: "openaec::planning::sequence",
  quantity: "openaec::quantity",
  estimateItem: "openaec::cost::estimateItem",
  pile: "openaec::foundation::pile",
  pilePlan: "openaec::foundation::pilePlan",
  pilePlanView: "openaec::opps::planView",
  pilePlanInput: "openaec::explorer::pilePlanInput",
  cptProfile: "openaec::explorer::cptProfile",
  // Left the shared schema in v2026.52.1; packages still carry it.
  costItem: "openaec::cost::costItem",
} as const satisfies Record<string, keyof typeof release.schemas | "openaec::cost::costItem">;

// Validate the fields consumed by the panels against our trusted offline release.
// Target roles and native constraints are checked on the composed project.
type Field = {
  dataType: string;
  optional?: boolean;
  enumRestrictions?: { options: string[] };
  arrayRestrictions?: { value?: Field; min?: number; max?: number };
  objectRestrictions?: { values: Record<string, Field> };
};
const shapes = new Map<string, Field>(
  Object.entries(release.schemas).map(([key, { value }]) => [key, value as Field]),
);
const fields = (values: Record<string, Field>): Field => ({
  dataType: "Object",
  objectRestrictions: { values },
});
// Fields as published up to v2026.52.0, where the shared name now means something else or is gone.
const publishedActivity = fields({
  start: { dataType: "String" },
  endExclusive: { dataType: "String" },
  status: { dataType: "String" },
  predecessor: { dataType: "Reference", optional: true },
});
shapes.set(studioAttributes.costItem, fields({
  quantity: { dataType: "Reference" },
  rateEurPerKg: { dataType: "Real" },
  totalEur: { dataType: "Real" },
  status: { dataType: "String" },
}));

function check(spec: Field, value: any, where: string, fail: (field: string) => never) {
  switch (spec.dataType) {
    case "Object":
      if (!value || typeof value !== "object" || Array.isArray(value)) fail(where);
      for (const [field, child] of Object.entries(spec.objectRestrictions?.values ?? {}))
        if (!child.optional || Object.hasOwn(value, field))
          check(child, value[field], `${where}.${field}`, fail);
      return;
    case "Array": {
      const { value: child, min = 0, max = Infinity } = spec.arrayRestrictions ?? {};
      if (!Array.isArray(value) || value.length < min || value.length > max) fail(where);
      if (child) value.forEach((item: any, i: number) => check(child, item, `${where}[${i}]`, fail));
      return;
    }
  }
  const valid =
    ((spec.dataType === "String" || spec.dataType === "DateTime") && typeof value === "string") ||
    (spec.dataType === "Reference" && typeof value === "string" && value.trim() !== "") ||
    (spec.dataType === "Real" && Number.isFinite(value)) ||
    (spec.dataType === "Integer" && Number.isInteger(value)) ||
    (spec.dataType === "Boolean" && typeof value === "boolean") ||
    (spec.dataType === "Enum" && !!spec.enumRestrictions?.options.includes(value));
  if (!valid) fail(where);
}

export function validateStudioAttribute(node: Node, key: string, fail: (field: string) => never) {
  let shape = shapes.get(key);
  if (!shape) return;
  const input = readAttribute(node, key);
  if (key === studioAttributes.activity && input && !Object.hasOwn(input, "name") && !Object.hasOwn(input, "predefinedType"))
    shape = publishedActivity;
  // These two were free objects under their old names; the panels check what they use.
  if ((key === studioAttributes.pilePlanInput || key === studioAttributes.cptProfile) && !Object.hasOwn(node.attributes, key))
    shape = { dataType: "Object" };
  check(shape, input, `${node.path}: ${key}`, fail);
}

const legacyKeys = new Map<string, readonly string[]>([
  [studioAttributes.activity, ["openaec::activity"]],
  [studioAttributes.costItem, ["openaec::cost", "openaec::costing::costItem"]],
  [studioAttributes.estimateItem, ["openaec::estimate", "openaec::costing::estimateItem"]],
  [studioAttributes.pilePlanInput, ["openaec::pilePlanInput", "openaec::foundation::pilePlanInput", studioAttributes.pilePlan]],
  [studioAttributes.cptProfile, ["openaec::sounding"]],
]);
const canonicalKeys = new Map(
  [...legacyKeys].flatMap(([canonical, aliases]) =>
    aliases.map((legacy) => [legacy, canonical] as const),
  ),
);

/** v2026.52.0 kept our own input under the name that is Pile Plan Studio's plan variant now. */
export function canonicalAttributeKey(node: Node, key: string): string {
  if (key === studioAttributes.pilePlan && node.attributes[key]?.variantId !== undefined) return key;
  return canonicalKeys.get(key) ?? key;
}

/** Resolve the legacy spelling without changing the original IFCX attributes. */
export function readAttribute(node: Node | undefined, key: string): any {
  if (!node) return undefined;
  const { attributes } = node;
  let spelling: string | undefined;
  for (const candidate of [key, ...(legacyKeys.get(key) ?? [])]) {
    if (!Object.hasOwn(attributes, candidate) || canonicalAttributeKey(node, candidate) !== key) continue;
    if (spelling)
      throw new Error(`${node.path}: gebruik één attribuut voor ${key} (${spelling}, ${candidate})`);
    spelling = candidate;
  }
  return spelling === undefined ? undefined : attributes[spelling];
}
