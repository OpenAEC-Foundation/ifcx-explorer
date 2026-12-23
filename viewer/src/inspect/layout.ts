export type View =
  | "view3d"
  | "plan"
  | "piles"
  | "graph"
  | "code"
  | "inheritance"
  | "table"
  | "schedule"
  | "budget";
export type Group = { tabs: View[]; active: View };
export type Axis = "row" | "column";
export type Split = { axis: Axis; ratio: number; a: Layout; b: Layout };
export type Layout = Group | Split;
export type Zone = "left" | "right" | "top" | "bottom" | "center";

export function groups(tree: Layout): Group[] {
  return "tabs" in tree ? [tree] : [...groups(tree.a), ...groups(tree.b)];
}

function split(axis: Axis, a: Layout, b: Layout): Split {
  return { axis, ratio: 0.5, a, b };
}

export function arrange(
  tabs: View[],
  active: View,
  preset: "single" | "row" | "column" | "four",
): Layout {
  const first: Group = { tabs: [...tabs], active };
  if (preset === "single" || tabs.length < 2) return first;
  const extras = (
    ["schedule", "view3d", "plan", "budget", ...tabs] as View[]
  ).filter(
    (v, i, all) => v !== active && tabs.includes(v) && all.indexOf(v) === i,
  );
  const take = (): Group => {
    const v = extras.shift()!;
    first.tabs.splice(first.tabs.indexOf(v), 1);
    return { tabs: [v], active: v };
  };
  if (preset !== "four") return split(preset, first, take());
  const top = split("row", first, take());
  if (!extras.length) return top;
  const third = take();
  return split(
    "column",
    top,
    extras.length ? split("row", third, take()) : third,
  );
}

// Prune empty branches when a tab moves, a view disappears or a window opens.
export function retain(tree: Layout, keep: Set<View>): Layout | undefined {
  if ("tabs" in tree) {
    tree.tabs = tree.tabs.filter((v) => keep.has(v));
    if (!tree.tabs.length) return;
    if (!tree.tabs.includes(tree.active)) tree.active = tree.tabs[0];
    return tree;
  }
  const a = retain(tree.a, keep),
    b = retain(tree.b, keep);
  return a && b ? { ...tree, a, b } : a || b;
}

export function dock(
  tree: Layout,
  view: View,
  target: Group,
  zone: Zone,
  before?: View,
): Layout {
  if (target.tabs.length === 1 && target.active === view) return tree;
  if (zone === "center" && before === view) return tree;
  const keep = new Set(groups(tree).flatMap((g) => g.tabs));
  keep.delete(view);
  const root = retain(tree, keep)!;
  if (zone === "center") {
    target.tabs.splice(
      before && target.tabs.includes(before)
        ? target.tabs.indexOf(before)
        : target.tabs.length,
      0,
      view,
    );
    target.active = view;
    return root;
  }
  const leaf = { tabs: [view], active: view };
  const axis = zone === "left" || zone === "right" ? "row" : "column";
  function insert(node: Layout): Layout {
    if (node === target)
      return zone === "left" || zone === "top"
        ? split(axis, leaf, node)
        : split(axis, node, leaf);
    return "tabs" in node
      ? node
      : { ...node, a: insert(node.a), b: insert(node.b) };
  }
  return insert(root);
}

export function dropZone(x: number, y: number): Zone {
  const min = Math.min(x, 1 - x, y, 1 - y);
  if (min > 0.28) return "center";
  if (min === x) return "left";
  if (min === 1 - x) return "right";
  return min === y ? "top" : "bottom";
}
