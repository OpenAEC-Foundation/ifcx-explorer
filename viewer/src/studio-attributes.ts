import type { Node } from "./project";

export const studioAttributes = {
  activity: "openaec::planning::activity",
  costItem: "openaec::cost::costItem",
  estimateItem: "openaec::cost::estimateItem",
  pilePlan: "openaec::foundation::pilePlan",
  pilePlanView: "openaec::opps::planView",
} as const;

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
