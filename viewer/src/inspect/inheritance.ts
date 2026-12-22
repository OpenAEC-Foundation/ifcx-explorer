import type { Dict, Origin } from "./document";

export type Group = {
  raw: Dict;
  indices: number[];
  origins: Map<string, Origin[]>;
  occurrence?: string;
  cycle?: boolean;
};

function section(group: Group, name: string): Dict {
  return (group.raw[name] as Dict | undefined) ?? {};
}

// Work on flattened keys. The IFC5 alpha composes definitions first, then
// the local entry, then contributions addressed through the child keys.
export function inherit(groups: Map<string, Group>) {
  let cost = 0;
  const charge = (n = 1) => {
    if ((cost += n) > 1000000) throw Error("limit");
  };
  function combine(
    parts: { source: Group; via?: string; occurrence?: boolean }[],
    path: string,
  ): Group {
    const local = parts[parts.length - 1].source;
    const raw: Dict = { ...local.raw, path };
    const origins = new Map<string, Origin[]>();
    const indices: number[] = [];
    for (const { source, via } of parts)
      if (!via) indices.push(...source.indices);
    for (const name of ["attributes", "children", "inherits"]) {
      const combined: Dict = Object.create(null);
      let present = false;
      for (const { source, via, occurrence } of parts) {
        if (via && name === "inherits") continue;
        if (!source.raw[name]) continue;
        present = true;
        for (const [key, value] of Object.entries(section(source, name))) {
          const field = name + "." + key;
          if (via && name === "children" && value === null) continue;
          combined[key] = value;
          const history = origins.get(field) ?? [];
          const additional = source.origins.get(field) ?? [];
          charge(1 + additional.length);
          for (const origin of additional) {
            history.push(
              via
                ? { ...origin, via }
                : occurrence
                  ? { ...origin, specific: true }
                  : origin,
            );
          }
          origins.set(field, history);
        }
      }
      if (present) raw[name] = combined;
    }
    return { raw, indices, origins };
  }

  const resolved = new Map<string, Group>();
  const visiting = new Set<string>();
  const cyclic = new Set<string>();
  function resolve(path: string): Group | undefined {
    if (resolved.has(path)) return resolved.get(path);
    const own = groups.get(path);
    if (!own) return;
    if (visiting.has(path)) {
      const stack = [...visiting];
      for (const p of stack.slice(stack.indexOf(path))) cyclic.add(p);
      return;
    }
    if (visiting.size >= 128) throw Error("limit");
    visiting.add(path);
    const parents = [];
    for (const id of Object.values(section(own, "inherits"))) {
      if (typeof id !== "string") continue;
      const source = resolve(id);
      if (source && !source.cycle) parents.push({ source, via: id });
    }
    visiting.delete(path);
    const result = cyclic.has(path)
      ? { ...own, cycle: true }
      : parents.length
        ? combine([...parents, { source: own }], path)
        : own;
    resolved.set(path, result);
    return result;
  }

  // Keep the first appearance order in the object list, independent of DFS.
  const effective = new Map<string, Group>();
  for (const path of groups.keys()) effective.set(path, resolve(path)!);
  const aliases = new Map<string, string>();
  const overrides = [...groups.keys()].filter(
    (p) => p.indexOf("/") > 0 && groups.has(p.split("/")[0]),
  );
  if (!overrides.length) return { effective, aliases };

  // If a definition is reused, give just the affected branch its own identity.
  // Never apply a path-specific edit to the sibling occurrence or the shared type.
  const uses = new Map<string, number>();
  const definitions = new Set<string>();
  for (const group of resolved.values()) {
    for (const target of Object.values(section(group, "children"))) {
      if (typeof target === "string")
        uses.set(target, (uses.get(target) ?? 0) + 1);
    }
    for (const base of Object.values(section(group, "inherits"))) {
      if (typeof base === "string") definitions.add(base);
    }
  }
  const forks = new Set<string>();
  for (const full of overrides.sort((a, b) => a.length - b.length)) {
    const [root, ...keys] = full.split("/");
    if (keys.length > 128) throw Error("limit");
    const route: { key: string; target: string; address: string }[] = [];
    let parent = root,
      address = root;
    for (const key of keys) {
      const node = effective.get(parent);
      if (!node) break;
      address += "/" + key;
      const target = section(node, "children")[key];
      if (
        typeof target !== "string" ||
        !effective.has(target) ||
        target === full
      )
        break;
      route.push({ key, target, address });
      parent = target;
    }
    if (route.length !== keys.length) continue;
    let current = root,
      shared = false;
    for (const { key, target, address } of route) {
      const source = effective.get(target)!;
      const prev = effective.get(current)!;
      shared =
        shared ||
        forks.has(current) ||
        definitions.has(target) ||
        (uses.get(target) ?? 0) > 1;
      if (shared && !forks.has(target)) {
        const children = section(prev, "children");
        charge(Object.keys(children).length);
        effective.set(current, {
          ...prev,
          raw: { ...prev.raw, children: { ...children, [key]: address } },
        });
        effective.set(address, {
          ...source,
          raw: { ...source.raw, path: address },
        });
        forks.add(address);
        current = address;
      } else current = target;
    }
    const original = effective.get(current)!;
    const overlay = resolved.get(full)!;
    const merged = combine(
      [{ source: original }, { source: overlay, occurrence: true }],
      current,
    );
    effective.set(current, { ...merged, occurrence: full });
    if (current !== full) {
      effective.delete(full);
      aliases.set(full, current);
    }
  }
  return { effective, aliases };
}
